"""Provider isolation and read-only chat routing. Run from the project root."""
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from tools import state_chat as chat
from tools.library_store import DEFAULT_DB

PROJECT='WXGC_PUBLIC'
CLOUD='gpt-999-mini'


def response(text):
    return {'status':'completed','output':[{'type':'reasoning'},
            {'type':'message','content':[{'type':'output_text','text':text}]}]}


class ChatModelsTest(unittest.TestCase):
    def setUp(self):
        folder=tempfile.TemporaryDirectory(dir=chat.ROOT/'tmp')
        self.addCleanup(folder.cleanup)
        config=patch.object(chat,'OPENAI_CONFIG',Path(folder.name)/'private/openai.json')
        config.start();self.addCleanup(config.stop)
        connections=patch.dict(chat._connections,{'Qwen':('mock-local-key',(chat.MODEL,)),
            'OpenAI':('mock-cloud-key',(CLOUD,))},clear=True)
        connections.start();self.addCleanup(connections.stop)

    def ask(self,model,question):
        return chat.ask(DEFAULT_DB,{'projectId':PROJECT,'model':model,'question':question})

    @patch.object(chat,'api')
    def test_episode_occurrence_ignores_highlighted_card(self,api):
        for question in ('这一集有脱衣服么','我问你有没有人脱衣服','这一集有没有人脱衣服'):
            result=chat.ask(DEFAULT_DB,{'projectId':PROJECT,'question':question,
                            'focus':{'episode':'EP37','scene':'EP37_SC01','eventId':'EP37_T01'}})
            self.assertEqual(result['answeredBy'],'local-query')
            self.assertEqual({r['eventId'] for r in result['records'][:2]},
                             {'EP37_FIRST_CHANGE','EP37_COSTUME_AFTER_TURN'})
            self.assertNotIn('HTTP',result['text'])
        api.assert_not_called()

    @patch.object(chat,'api')
    def test_why_and_previous_episode(self,api):
        api.return_value=response('根据换装节点回答。')
        request={'projectId':PROJECT,'model':CLOUD,'focus':{'episode':'EP37','scene':'EP37_SC01','eventId':'EP37_T01'}}
        topic='顾宁为何脱衣服'
        result=chat.ask(DEFAULT_DB,{**request,'question':topic})
        frame=json.loads(api.call_args.args[3]['input'])
        self.assertEqual(frame['question'],topic)
        self.assertEqual({row['eventId'] for row in frame['evidence'][:2]},
                         {'EP37_FIRST_CHANGE','EP37_COSTUME_AFTER_TURN'})
        self.assertIn('EP37_T05A',[row['eventId'] for row in frame['evidence']])
        self.assertNotIn('EP37_T01',[row['eventId'] for row in frame['evidence']])
        # An old answer in localStorage might already be attached to the wrong node.
        for previous in (result['plan'],{'kind':'node','event':'EP37_T01'}):
            history=[{'question':topic,'plan':previous,'episode':'EP37'}]
            follow=chat.ask(DEFAULT_DB,{**request,'history':history,'question':'查上一集'})
            self.assertEqual((follow['plan']['episode'],follow['plan']['entity'],follow['plan']['term']),
                             ('EP36','GN','脱衣服'))
            self.assertIn('EP36',follow['text'])
            self.assertFalse(follow['records'])
            again=chat.ask(DEFAULT_DB,{**request,'history':history+[{'question':'查上一集','plan':follow['plan']}],
                                       'question':'查上一集'})
            self.assertEqual(again['plan']['episode'],'EP35')
        self.assertEqual(chat.ask(DEFAULT_DB,{**request,'question':'查上一集'})['clarification'],True)

    @patch.object(chat,'api')
    def test_failed_summary_preserves_evidence_and_retry(self,api):
        api.side_effect=[response(json.dumps({'kind':'node','event':'EP37_T17'})),chat.ChatError('模型暂时无法回答。')]
        result=self.ask(CLOUD,'当前为什么有未交代状态？')
        self.assertTrue(result['records'] and result['retryable'])
        self.assertNotIn('HTTP',result['text'])
        self.assertEqual(result['answeredBy'],'local-query')

    def test_qwen_survives_restart(self):
        with tempfile.TemporaryDirectory(dir=chat.ROOT/'tmp') as folder:
            path=Path(folder)/'private/qwen.key'
            with patch.object(chat,'QWEN_KEY_FILE',path), patch.dict(chat.os.environ,{'UF_API_KEY':''}):
                chat.save_qwen_key('example-only')
                with patch.dict(chat._connections,{},clear=True):
                    self.assertEqual(chat.key_value('Qwen'),'example-only')
                    self.assertTrue(chat.catalog()['qwenConfigured'])
                    self.assertEqual(path.stat().st_mode & 0o777,0o600)

    @patch.object(chat,'api')
    def test_two_calls_same_selected_cloud_model(self,api):
        api.side_effect=[response(json.dumps({'kind':'node','event':'EP37_T17'})),response('依据见节点')]
        result=self.ask(CLOUD,'当前为什么有未交代状态？')
        self.assertTrue(result['records'])
        self.assertEqual(result['text'],'依据见节点')
        self.assertEqual(len(api.call_args_list),2)
        for call in api.call_args_list:
            service,route,key,payload=call.args
            self.assertEqual((service,route,key),('OpenAI','/responses','mock-cloud-key'))
            self.assertEqual(payload['model'],CLOUD)
            self.assertIs(payload['store'],False)
            self.assertNotIn('story',json.loads(payload['input']))

    @patch.object(chat,'api')
    def test_local_route_and_zero_call_dialogue(self,api):
        api.return_value={'choices':[{'message':{'content':'{"clarify":"哪一集？"}'}}]}
        self.assertTrue(self.ask(chat.MODEL,'她在说什么？')['clarification'])
        self.assertEqual(api.call_args.args[:3],('Qwen','/chat/completions','mock-local-key'))
        api.reset_mock()
        self.assertEqual(self.ask(CLOUD,'列出 EP36 叶澄提到核心舱的台词')['answeredBy'],'local-query')
        with self.assertRaises(chat.ChatError):self.ask('bad','事件')
        with self.assertRaises(chat.ChatError):self.ask('gpt-998','事件')
        api.assert_not_called()

    @patch.object(chat,'api')
    def test_catalog_has_no_preset_or_completion_calls(self,api):
        with patch.dict(chat._connections,{},clear=True), patch.dict(chat.os.environ,{'OPENAI_API_KEY':''}):
            self.assertEqual(chat.catalog()['openai'],())
            api.assert_not_called()
            with patch.dict(chat.os.environ,{'OPENAI_API_KEY':'test-catalog-only'}):
                api.return_value={'data':[{'id':CLOUD},{'id':'gpt-999'},{'id':'gpt-image-1'}]}
                self.assertEqual(chat.catalog()['openai'],('gpt-999',CLOUD))
                self.assertEqual(chat.catalog()['openai'],('gpt-999',CLOUD))
                api.assert_called_once_with('OpenAI','/models','test-catalog-only')
                chat.models_for_key.cache_clear()

    @patch.object(chat,'api',side_effect=chat.ChatError('OpenAI 额度不足'))
    def test_no_fallback(self,api):
        with self.assertRaisesRegex(chat.ChatError,'额度不足'):self.ask(CLOUD,'讲讲这个事件')
        self.assertEqual(api.call_count,1)

    @patch.object(chat.subprocess,'run',return_value=SimpleNamespace(returncode=0,stdout=b'test-only'))
    @patch.object(chat,'api',return_value={'data':[{'id':CLOUD},{'id':'gpt-image-1'}]})
    def test_separate_credentials_and_model_list(self,api,dialog):
        result=chat.connect('OpenAI')
        self.assertEqual(result['openai'],(CLOUD,))
        self.assertNotIn('test-only',str(result))
        self.assertIn('OpenAI',dialog.call_args.args[0][-1])
        self.assertEqual(chat.key_value('Qwen'),'mock-local-key')
        self.assertEqual(api.call_args.args,('OpenAI','/models','test-only'))
        with patch.dict(chat._connections,{},clear=True), patch.dict(chat.os.environ,{'OPENAI_API_KEY':''}):
            self.assertEqual(chat.openai_connection(),('test-only',(CLOUD,)))
            self.assertEqual(chat.OPENAI_CONFIG.stat().st_mode & 0o777,0o600)


if __name__=='__main__':unittest.main()
