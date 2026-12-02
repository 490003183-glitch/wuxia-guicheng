from contextlib import closing
from pathlib import Path
import json
import os
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from tools.screenplay_reading import ARCHIVE, baseline, publish_files


class ScreenplayReading(unittest.TestCase):
    def test_both_reading_views_follow_all_episodes_and_live_dialogue(self):
        script = '# 第一集\n\n## 01 门厅\n\n甲推开门。\n\n**乙：** 我回来了。\n'
        source = {'id':'SRC', 'sha256':'fixture', 'text':script}
        action = {'id':'E1', 'title':'甲推开门。', 'order':1, 'sceneId':'S1',
                  'anchor':{'sourceId':'SRC','start':5,'end':5,'quote':'甲推开门。'}}
        line = {'id':'D1', 'title':'乙说话', 'order':2, 'sceneId':'S1', 'eventType':'dialogue',
                'anchor':{'sourceId':'SRC','start':7,'end':7,'quote':'**乙：** 我回来了。'},
                'dialogue':{'speakerId':'B','text':'我回来了。','addresseeIds':['A'],'heardByIds':['A']}}
        candidate = {'id':'D2', 'title':'候选发话', 'order':3, 'sceneId':'S1',
                     'eventType':'dialogue', 'confidence':'candidate',
                     'dialogue':{'speakerId':'B','text':'待核对的原话。'}}
        story = {
            'scenes':[{'id':'S1','episodeId':'EP01','title':'门厅'}],
            'episodes':[{'id':'EP01','title':'第一集','currentSourceId':'SRC'}],
            'events':[action,line], 'sources':[source],
            'entities':[{'id':'A','name':'甲'},{'id':'B','name':'乙'}], 'constraints':[],
        }
        bases = {event['id']:baseline(event) for event in [action,line,candidate]}
        with tempfile.TemporaryDirectory(dir=ROOT/'tmp', prefix='reading-views-') as temp:
            folder = Path(temp)/'reading'
            project = {'projectId':'PTEST','story':story}
            first = publish_files(folder,project,'R01',bases)
            current = Path(first['entries'][0]['path'])
            human = Path(first['entries'][0]['screenplayPath'])
            self.assertEqual(human.read_text(),script)
            self.assertIn('实际听见 甲',current.read_text())

            story['episodes'].append({'id':'EP02','title':'第二集'})
            story['events'].append(candidate)
            line['dialogue']['text'] = '我回来了，你在吗？'
            second = publish_files(folder,project,'R02',bases)
            self.assertEqual(second['updatedEpisodeIds'],['EP01','EP02'])
            self.assertEqual(human.read_text().split('\n\n')[2:],
                             ['## 门厅','甲推开门。','**乙：** 我回来了，你在吗？\n'])
            self.assertIn('待核对的原话。',current.read_text())
            self.assertIn('本集还没有可顺读的剧情。',Path(second['entries'][1]['screenplayPath']).read_text())
            human_modified = human.stat().st_mtime_ns
            same = publish_files(folder,project,'R03',bases)
            self.assertEqual(same['updatedEpisodeIds'],[])
            self.assertEqual(human.stat().st_mtime_ns,human_modified)

    def test_retain_current_plus_twenty_nine_and_reuse_unchanged(self):
        source = {'id':'SRC', 'sha256':'fixture', 'text':'场 1\n甲：原文保留。\r\n'}
        event = {'id':'E1', 'title':'甲交代原因', 'order':1, 'sceneId':'S1',
                 'anchor':{'sourceId':'SRC','start':2,'end':2,'quote':'甲：原文保留。'}}
        episode = {'id':'EP01','title':'第一集','currentSourceId':'SRC'}
        project = {'projectId':'PTEST', 'story':{
            'scenes':[{'id':'S1','episodeId':'EP01','title':'第一场'}], 'episodes':[episode],
            'events':[event], 'sources':[source], 'entities':[], 'constraints':[],
        }}
        bases = {'E1':baseline(event)}
        with tempfile.TemporaryDirectory(dir=ROOT/'tmp', prefix='reading-version-') as temp:
            folder = Path(temp)/'reading'
            for i in range(35):
                event['title'] = f'甲交代第 {i} 个原因'
                head = f'R{i:024x}'
                result = publish_files(folder,project,head,bases)
                self.assertEqual(result['updatedEpisodeIds'],['EP01'])
            self.assertEqual(result['entries'][0]['versions'],30)
            latest = folder/'EP01'/'当前.md'
            self.assertIn('第 34 个原因',latest.read_text())
            self.assertTrue(latest.read_bytes().endswith(source['text'].encode()))
            previews = sorted(p for p in latest.parent.iterdir() if ARCHIVE.fullmatch(p.name))
            self.assertEqual(len(previews),29)
            self.assertIn('第 5 个原因',previews[0].read_text())
            self.assertIn('第 33 个原因',previews[-1].read_text())
            again = publish_files(folder,project,'Rabcde',bases)
            self.assertEqual(again['updatedEpisodeIds'],[])
            self.assertEqual(again['entries'][0]['contentHead'],head)
            self.assertEqual(again['head'],'Rabcde')

    def test_web_save_and_export_failure_are_separate(self):
        env = {**os.environ, 'STORY_LIBRARY_FIXTURES':'1', 'TMPDIR':str(ROOT/'tmp'),
               'PYTHONDONTWRITEBYTECODE':'1'}
        project = json.loads(subprocess.check_output(['node','-e',"""
const {migrate}=require('./build/engine.cjs');
const p=migrate(require('./samples/key.json'));
p.story.episodes[0].currentSourceId=p.story.sources[0].id;
for (const e of p.story.events) {
  e.subjectIds=[e.id==='K01'?'A':'B'];
  e.subjectStatus='known';
}
process.stdout.write(JSON.stringify(p));
"""],cwd=ROOT,env=env,text=True))
        with tempfile.TemporaryDirectory(dir=ROOT/'tmp', prefix='reading-http-') as temp:
            database=Path(temp)/'fixture.sqlite'
            server=subprocess.Popen([sys.executable,'-B','server.py','--port','0','--library-db',str(database)],
                                    cwd=ROOT,env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
            try:
                base=server.stdout.readline().split('：',1)[1].strip()

                def save(expected):
                    data=json.dumps({'project':project,'expectedHead':expected,'reason':'网页验证'},ensure_ascii=False)
                    request=Request(base+'/api/library/save',data=data.encode(),
                                    headers={'Content-Type':'application/json','Origin':base,'X-Story-Local':'1'})
                    with urlopen(request,timeout=15) as res:
                        return json.load(res)

                initial=save(None)
                self.assertEqual(initial['screenplayReading']['status'],'completed')
                index=Path(initial['screenplayReading']['index'])
                episode_dir=index.parent/project['story']['episodes'][0]['id']
                reading=episode_dir/'当前.md'
                human=episode_dir/'顺读版.md'
                source=project['story']['sources'][0]['text']
                self.assertTrue(reading.read_bytes().endswith(source.encode()))
                self.assertTrue(human.is_file())
                project['story']['events'][0]['title']='阿宁递出钥匙'
                result=save(initial['head'])
                self.assertEqual(result['screenplayReading']['status'],'completed')
                self.assertIn('阿宁递出钥匙',reading.read_text())
                self.assertIn('阿宁递出钥匙',human.read_text())
                self.assertEqual(save(result['head'])['unchanged'],True)
                self.assertEqual(len(list(episode_dir.glob('版本-*.md'))),1)

                saved_index=index.with_name('temporary-index.json')
                index.rename(saved_index)
                index.mkdir()
                project['story']['events'][0]['title']='阿宁把钥匙交还小禾'
                error=save(result['head'])
                self.assertEqual(error['automaticCalculation']['status'],'completed')
                self.assertEqual(error['screenplayReading']['status'],'error')
                with closing(sqlite3.connect(database)) as db:
                    self.assertEqual(db.execute('select head from projects').fetchone(),(error['head'],))
                index.rmdir()
                saved_index.rename(index)
                retry=json.loads(subprocess.check_output(
                    ['node','tools/continuity.cjs','library','screenplay','--db',str(database),
                     '--id',project['projectId']],cwd=ROOT,env=env,text=True))
                self.assertEqual(retry['status'],'completed')
                self.assertEqual(json.loads(index.read_text())['checkedHead'],error['head'])
                self.assertIn('阿宁把钥匙交还小禾',reading.read_text())
                self.assertIn('阿宁把钥匙交还小禾',human.read_text())
                self.assertEqual(len(list(episode_dir.glob('版本-*.md'))),2)
            finally:
                server.terminate()
                server.communicate(timeout=5)


if __name__ == '__main__':
    unittest.main()
