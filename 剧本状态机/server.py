#!/usr/bin/env python3
"""项目内静态页面与唯一全剧库；仅 Python 标准库。"""
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlsplit, parse_qs, unquote
import json, mimetypes, argparse, sys
sys.dont_write_bytecode=True
from tools.library_store import dispatch as library_dispatch, DEFAULT_DB, safe_db
from tools import state_chat
ROOT=Path(__file__).resolve().parent
MAX_BYTES=64*1024*1024

def safe_path(base,name):
    candidate=base/name
    if candidate.is_symlink() or base.is_symlink(): raise ValueError('不允许符号链接')
    resolved=candidate.resolve()
    if not resolved.is_relative_to(base.resolve()): raise ValueError('路径超出项目目录')
    relative=candidate.relative_to(base)
    at=base
    for part in relative.parts:
        at=at/part
        if at.is_symlink(): raise ValueError('不允许符号链接')
    return resolved

class Handler(BaseHTTPRequestHandler):
    server_version='StoryLocal/1'
    def reply(self,status,data,ctype='application/json; charset=utf-8'):
        raw=json.dumps(data,ensure_ascii=False).encode() if isinstance(data,(dict,list)) else data
        self.send_response(status);self.send_header('Content-Type',ctype);self.send_header('Content-Length',str(len(raw)));self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.send_header('Cross-Origin-Resource-Policy','same-origin');self.end_headers();self.wfile.write(raw)
    def host_ok(self):
        return self.headers.get('Host')=='127.0.0.1:'+str(self.server.server_port)
    def do_GET(self):
        if not self.host_ok():return self.reply(403,{'error':'仅接受 127.0.0.1 本地来源'})
        try:
            url=urlsplit(self.path);path=unquote(url.path)
            if path=='/api/chat/models':return self.reply(200,state_chat.catalog())
            if path=='/api/health':return self.reply(200,{'service':'story-local-v1','officialLibrary':self.server.library_db==DEFAULT_DB})
            if path.startswith('/api/library/'):
                query=parse_qs(url.query);arg=lambda k,default=None:query.get(k,[default])[0]
                action=path.rsplit('/',1)[-1]
                data={'projectId':arg('id'),'revision':arg('revision'),'episode':arg('episode'),'entity':arg('entity'),'offset':arg('offset',0),'limit':arg('limit',100),'query':arg('query',''),'eventId':arg('event')}
                if action not in ('list','load','history','events','search','event-history'):raise ValueError('未知全剧库读取')
                return self.reply(200,library_dispatch(self.server.library_db,action,data))
            if path in ('/api/saved','/api/load'):return self.reply(410,{'error':'旧项目文件入口已停用；请载入唯一全剧库'})
            rel=path.lstrip('/') or 'index.html'
            if rel!='index.html' and not rel.startswith(('src/','samples/','build/')):return self.reply(404,{'error':'未开放此路径'})
            if rel=='index.html':
                f=safe_path(ROOT,rel)
            else:
                public_dir,filename=rel.split('/',1)
                f=safe_path(ROOT/public_dir,filename)
            if not f.is_file():return self.reply(404,{'error':'文件不存在'})
            ctype=mimetypes.guess_type(str(f))[0] or 'application/octet-stream'
            if ctype.startswith('text/') or ctype in ('application/javascript','application/json'):ctype+='; charset=utf-8'
            return self.reply(200,f.read_bytes(),ctype)
        except (ValueError,OSError,KeyError,TypeError) as e:return self.reply(400,{'error':str(e)})
    def do_POST(self):
        expected='http://127.0.0.1:'+str(self.server.server_port)
        if not self.host_ok() or self.headers.get('Origin')!=expected or self.headers.get('X-Story-Local')!='1':return self.reply(403,{'error':'拒绝跨来源或非页面写入'})
        if self.path not in ('/api/save','/api/library/save','/api/chat/ask','/api/chat/connect'):return self.reply(404,{'error':'未知写入路径'})
        if self.headers.get('Content-Type','').split(';')[0]!='application/json':return self.reply(415,{'error':'仅接受 JSON'})
        if self.path=='/api/save':return self.reply(410,{'error':'旧版单独文件保存已停用；请使用唯一全剧库保存'})
        try:
            size=int(self.headers.get('Content-Length','0'))
            if not 0<size<=MAX_BYTES:return self.reply(413,{'error':'项目大小须在 1 字节至 64 MB 之间'})
            if self.path.startswith('/api/chat/') and size>32768:return self.reply(413,{'error':'对话请求过大'})
            data=json.loads(self.rfile.read(size).decode('utf-8'))
            if self.path=='/api/chat/connect':
                if not isinstance(data,dict):raise ValueError('连接参数无效')
                return self.reply(200,state_chat.connect(data.get('model',state_chat.MODEL)))
            if self.path=='/api/chat/ask':return self.reply(200,state_chat.ask(self.server.library_db,data))
            return self.reply(201,library_dispatch(self.server.library_db,'save',data))
        except (ValueError,OSError,UnicodeError,KeyError,TypeError) as e:return self.reply(400,{'error':str(e)})
    def do_OPTIONS(self):return self.reply(403,{'error':'不开放跨来源访问'})

if __name__=='__main__':
    (ROOT/'tmp').mkdir(exist_ok=True)
    parser=argparse.ArgumentParser();parser.add_argument('--port',type=int,default=8765);parser.add_argument('--library-db',default=str(DEFAULT_DB));args=parser.parse_args()
    try: database=safe_db(args.library_db)
    except ValueError as e: parser.error(str(e))
    server=ThreadingHTTPServer(('127.0.0.1',args.port),Handler);server.library_db=database
    print('剧本状态机：http://127.0.0.1:%s\n数据库：%s\n按 Ctrl+C 停止。'%(server.server_port,database),flush=True)
    try:server.serve_forever()
    except KeyboardInterrupt:server.server_close()
