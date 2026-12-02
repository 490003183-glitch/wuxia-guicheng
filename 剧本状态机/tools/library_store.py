"""Local SQLite repository. No network, no external packages, all writes in project."""
from pathlib import Path
from datetime import datetime, timezone
from contextlib import nullcontext
import sqlite3, json, hashlib, zlib, secrets, subprocess, sys, os
if __package__:
    from .screenplay_reading import anchor_source, baseline, publish_files
else:
    from screenplay_reading import anchor_source, baseline, publish_files

ROOT=Path(__file__).resolve().parents[1]
DEFAULT_DB=ROOT/'saved/global-library.sqlite'
MAX_BYTES=64*1024*1024

def safe_db(path):
    p=Path(path);p=p if p.is_absolute() else ROOT/p
    if '..' in p.parts:raise ValueError('库路径不接受上级目录')
    rel=p.relative_to(ROOT)
    if p != DEFAULT_DB and (
        os.environ.get('STORY_LIBRARY_FIXTURES') != '1'
        or len(rel.parts) < 2 or rel.parts[0] not in ('artifacts', 'tmp')
    ):
        raise ValueError('本项目只维护 saved/global-library.sqlite 一个正式库，不能指定另一份库')
    cursor=ROOT
    for part in rel.parts:
        cursor=cursor/part
        if cursor.is_symlink():raise ValueError('数据库路径不允许符号链接')
    if p.suffix!='.sqlite':raise ValueError('数据库须使用 .sqlite 后缀')
    if p == DEFAULT_DB:
        if not p.is_file():raise ValueError('正式全剧库缺失，请恢复 saved/global-library.sqlite')
    else:
        p.parent.mkdir(parents=True,exist_ok=True)
    for suffix in ('-wal','-shm','-journal'):
        if Path(str(p)+suffix).is_symlink():raise ValueError('数据库附属文件不允许符号链接')
    return p

def validate(project):
    env={**os.environ,'TMPDIR':str(ROOT/'tmp'),'PYTHONDONTWRITEBYTECODE':'1'}
    r=subprocess.run(['node',str(ROOT/'tools/validate-project.cjs')],input=json.dumps(project,ensure_ascii=False),text=True,capture_output=True,cwd=ROOT,env=env,timeout=120)
    if r.returncode:raise ValueError(r.stderr or '项目无效')
    return json.loads(r.stdout)

def validate_subject_changes(before,after):
    env={**os.environ,'TMPDIR':str(ROOT/'tmp'),'PYTHONDONTWRITEBYTECODE':'1'}
    r=subprocess.run(['node',str(ROOT/'tools/validate-subject-changes.cjs')],input=json.dumps({'before':before,'after':after},ensure_ascii=False),text=True,capture_output=True,cwd=ROOT,env=env,timeout=120)
    if r.returncode:raise ValueError(r.stderr or '事件主体校验失败')

def calculate(project,cache=None):
    env={**os.environ,'TMPDIR':str(ROOT/'tmp'),'PYTHONDONTWRITEBYTECODE':'1'}
    import time
    started=time.monotonic()
    try:
        r=subprocess.run(['node',str(ROOT/'tools/recalculate-project.cjs')],input=json.dumps({'project':project,'cache':cache},ensure_ascii=False),text=True,capture_output=True,cwd=ROOT,env=env,timeout=10)
        if r.returncode:raise ValueError(r.stderr or '后台演算失败')
        return json.loads(r.stdout)
    except subprocess.TimeoutExpired:
        return {'status':'timeout','limitMs':10000,'milliseconds':(time.monotonic()-started)*1000,'error':'自动演算超过10秒，修改已保存，结果未完成；需要优化程序。'}
    except Exception as e:return {'status':'error','limitMs':10000,'error':str(e)}

class Library:
    def __init__(self,path=DEFAULT_DB,read_only=False):
        self.path=safe_db(path)
        if read_only:
            self.db=sqlite3.connect(self.path.as_uri()+'?mode=ro',uri=True,timeout=5)
            return
        if self.path == DEFAULT_DB:
            self.db=sqlite3.connect(self.path.as_uri()+'?mode=rw',uri=True,timeout=30)
        else:
            self.db=sqlite3.connect(self.path,timeout=30)
        version=self.db.execute('PRAGMA user_version').fetchone()[0]
        if version not in (0,1,2):raise ValueError('不支持的全局库版本')
        self.db.execute('PRAGMA foreign_keys=ON');self.db.execute('PRAGMA temp_store=MEMORY');self.db.execute('PRAGMA journal_mode=WAL')
        self.db.executescript('''
CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY,title TEXT NOT NULL,head TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS revisions(id TEXT PRIMARY KEY,project_id TEXT NOT NULL,parent TEXT,created_at TEXT NOT NULL,reason TEXT NOT NULL,fact_hash TEXT NOT NULL,rule_hash TEXT NOT NULL,payload BLOB NOT NULL);
CREATE INDEX IF NOT EXISTS revisions_project ON revisions(project_id,created_at);
CREATE TABLE IF NOT EXISTS objects(project_id TEXT,id TEXT,name TEXT,type TEXT,payload TEXT,PRIMARY KEY(project_id,id));
CREATE TABLE IF NOT EXISTS episodes(project_id TEXT,id TEXT,title TEXT,ord REAL,payload TEXT,PRIMARY KEY(project_id,id));
CREATE TABLE IF NOT EXISTS scenes(project_id TEXT,id TEXT,episode_id TEXT,title TEXT,payload TEXT,PRIMARY KEY(project_id,id));
CREATE TABLE IF NOT EXISTS events(project_id TEXT,id TEXT,scene_id TEXT,episode_id TEXT,ord REAL,title TEXT,payload TEXT,PRIMARY KEY(project_id,id));
CREATE INDEX IF NOT EXISTS events_episode ON events(project_id,episode_id,ord);
CREATE INDEX IF NOT EXISTS events_dialogue ON events(project_id,ord) WHERE json_extract(payload,'$.eventType')='dialogue';
CREATE INDEX IF NOT EXISTS events_dialogue_speaker ON events(project_id,json_extract(payload,'$.dialogue.speakerId'),ord) WHERE json_extract(payload,'$.eventType')='dialogue';
CREATE TABLE IF NOT EXISTS event_objects(project_id TEXT,event_id TEXT,entity_id TEXT,PRIMARY KEY(project_id,event_id,entity_id));
CREATE INDEX IF NOT EXISTS object_events ON event_objects(project_id,entity_id,event_id);
CREATE TABLE IF NOT EXISTS sources(project_id TEXT,id TEXT,name TEXT,sha TEXT,payload TEXT,PRIMARY KEY(project_id,id));
CREATE TABLE IF NOT EXISTS rules(project_id TEXT,id TEXT,payload TEXT,PRIMARY KEY(project_id,id));
CREATE VIRTUAL TABLE IF NOT EXISTS evidence_fts USING fts5(project_id UNINDEXED,source_id UNINDEXED,line UNINDEXED,text,tokenize='trigram');
CREATE TABLE IF NOT EXISTS calculation_runs(revision_id TEXT PRIMARY KEY,project_id TEXT NOT NULL,payload TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS compute_cache(project_id TEXT PRIMARY KEY,revision_id TEXT NOT NULL,checksum TEXT NOT NULL,payload BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS project_data(project_id TEXT PRIMARY KEY,payload TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS event_versions(seq INTEGER PRIMARY KEY AUTOINCREMENT,project_id TEXT NOT NULL,event_id TEXT NOT NULL,revision_id TEXT NOT NULL,created_at TEXT NOT NULL,reason TEXT NOT NULL,payload TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS event_versions_lookup ON event_versions(project_id,event_id,seq DESC);
CREATE TABLE IF NOT EXISTS reading_baselines(
    project_id TEXT NOT NULL,
    event_id TEXT NOT NULL,
    source_id TEXT NOT NULL,
    payload TEXT NOT NULL,
    PRIMARY KEY(project_id,event_id,source_id)
);
''')
        if version<2:self._migrate_v1()
    @staticmethod
    def _dump(x):return json.dumps(x,ensure_ascii=False,separators=(',',':'))
    def _record_event(self,pid,eid,rid,at,reason,value):
        payload=self._dump(value)
        last=self.db.execute('SELECT payload FROM event_versions WHERE project_id=? AND event_id=? ORDER BY seq DESC LIMIT 1',(pid,eid)).fetchone()
        if last and last[0]==payload:return False
        self.db.execute('INSERT INTO event_versions(project_id,event_id,revision_id,created_at,reason,payload) VALUES(?,?,?,?,?,?)',(pid,eid,rid,at,reason,payload))
        self.db.execute('DELETE FROM event_versions WHERE project_id=? AND event_id=? AND seq NOT IN (SELECT seq FROM event_versions WHERE project_id=? AND event_id=? ORDER BY seq DESC LIMIT 5)',(pid,eid,pid,eid))
        return True
    def _write_metadata(self,p):
        # Order is explicit: reconstruct byte-equivalent JSON order without retaining sources/events twice.
        q=json.loads(self._dump(p));story=q['story'];order={}
        for key in ('episodes','scenes','entities','events','sources','constraints'):
            order[key]=[v['id'] for v in story[key]];story[key]=[]
        self.db.execute('INSERT INTO project_data VALUES(?,?) ON CONFLICT(project_id) DO UPDATE SET payload=excluded.payload WHERE payload<>excluded.payload',(p['projectId'],self._dump({'project':q,'order':order})))
    def _assemble(self,pid):
        row=self.db.execute('SELECT payload FROM project_data WHERE project_id=?',(pid,)).fetchone()
        if not row:raise ValueError('全库正文数据不存在')
        data=json.loads(row[0]);p=data['project'];story=p['story']
        for key,table in (('episodes','episodes'),('scenes','scenes'),('entities','objects'),('events','events'),('sources','sources'),('constraints','rules')):
            entries={id:json.loads(payload) for id,payload in self.db.execute('SELECT id,payload FROM '+table+' WHERE project_id=?',(pid,))}
            if set(entries)!=set(data['order'][key]):raise ValueError('全库索引与正文不一致：'+key)
            story[key]=[entries[id] for id in data['order'][key]]
        return p
    def _migrate_v1(self):
        # An immediate transaction protects the existing head throughout conversion.
        self.db.execute('BEGIN IMMEDIATE')
        try:
            for pid,head in self.db.execute('SELECT id,head FROM projects').fetchall():
                revs=self.db.execute('SELECT id,created_at,reason,payload FROM revisions WHERE project_id=? ORDER BY created_at,rowid',(pid,)).fetchall()
                previous={};current=None
                for rid,at,reason,blob in revs:
                    if not blob:raise ValueError('旧修订缺少项目快照，停止迁移')
                    project=json.loads(zlib.decompress(blob));events={e['id']:e for e in project['story']['events']}
                    for eid in previous.keys()|events.keys():
                        if previous.get(eid)!=events.get(eid):self._record_event(pid,eid,rid,at,reason,events.get(eid))
                    previous=events
                    if rid==head:current=project
                if current is None:raise ValueError('找不到当前全库修订，停止迁移')
                self._write_metadata(current)
                if self._assemble(pid)!=current:raise ValueError('迁移核对失败：当前项目与源数据不一致')
            # Revision metadata remains; large historical whole-project payloads are intentionally removed.
            self.db.execute("UPDATE revisions SET payload=X''")
            self.db.execute('DELETE FROM calculation_runs WHERE revision_id NOT IN (SELECT head FROM projects)')
            self.db.execute('PRAGMA user_version=2');self.db.commit()
        except BaseException:self.db.rollback();raise
    def close(self):self.db.close()
    def list(self):
        return [dict(zip(('id','title','head','episodes','events'),r)) for r in self.db.execute('SELECT p.id,p.title,p.head,(SELECT count(*) FROM episodes e WHERE e.project_id=p.id),(SELECT count(*) FROM events e WHERE e.project_id=p.id) FROM projects p ORDER BY p.title')]
    def load(self,project_id,revision=None):
        head=self.db.execute('SELECT head FROM projects WHERE id=?',(project_id,)).fetchone()
        if not head:raise ValueError('项目不存在')
        if revision and revision!=head[0]:raise ValueError('不再保存整库历史快照；请使用节点版本历史恢复单个节点')
        audit=self.db.execute('SELECT payload FROM calculation_runs WHERE revision_id=?',(head[0],)).fetchone()
        return {'head':head[0],'revision':head[0],'project':self._assemble(project_id),'automaticCalculation':json.loads(audit[0]) if audit else None}
    def _sync_collection(self,pid,table,items,columns,values):
        old={id:payload for id,payload in self.db.execute('SELECT id,payload FROM '+table+' WHERE project_id=?',(pid,))}
        incoming={x['id']:x for x in items}; changed=[]
        for id in old.keys()-incoming.keys():
            self.db.execute('DELETE FROM '+table+' WHERE project_id=? AND id=?',(pid,id));changed.append(id)
        for id,item in incoming.items():
            payload=self._dump(item)
            if old.get(id)==payload:continue
            vals=values(item,payload);names=['project_id']+columns+['payload']; placeholders=','.join('?' for _ in names)
            update=','.join(k+'=excluded.'+k for k in names if k not in ('project_id','id'))
            self.db.execute('INSERT INTO '+table+'('+','.join(names)+') VALUES('+placeholders+') ON CONFLICT(project_id,id) DO UPDATE SET '+update,[pid]+vals+[payload]);changed.append(id)
        return old,incoming,changed
    def save(self,project,expected_head,reason):
        if not isinstance(reason,str) or not reason.strip():raise ValueError('写入需要修订理由')
        checked=validate(project);p=checked['project'];pid=p['projectId'];story=p['story'];raw=self._dump(p).encode()
        if len(raw)>MAX_BYTES:raise ValueError('项目超过 64 MiB')
        with self.db:
            self.db.execute('BEGIN IMMEDIATE');old=self.db.execute('SELECT head FROM projects WHERE id=?',(pid,)).fetchone();head=old[0] if old else None
            if self.path == DEFAULT_DB and not head:
                raise ValueError('正式库只维护现有全剧项目；请把新集或变更合并到当前全剧')
            if head!=expected_head:raise ValueError('全局库已变化，拒绝覆盖；请重新载入当前修订')
            if self.db.execute('SELECT 1 FROM projects WHERE id<>? LIMIT 1',(pid,)).fetchone():raise ValueError('此库只维护一个全剧项目；请先将内容合并入现有全库')
            seen_sources={}
            for source in story['sources']:
                sha=source['sha256']
                if sha in seen_sources:raise ValueError('原稿内容已存在，请复用来源 ID：'+seen_sources[sha])
                seen_sources[sha]=source['id']
            previous=self._assemble(pid) if head else None
            if previous:
                old_sources={x['id']:x for x in previous['story']['sources']};new_sources={x['id']:x for x in story['sources']}
                for sid,source in old_sources.items():
                    if sid in new_sources and source['text']!=new_sources[sid]['text']:raise ValueError('原稿版本不能覆盖旧来源，请登记新来源 ID：'+sid)
                    if sid not in new_sources:
                        for (payload,) in self.db.execute('SELECT payload FROM event_versions WHERE project_id=?',(pid,)):
                            ev=json.loads(payload)
                            if ev and (ev.get('anchor') or {}).get('sourceId')==sid:raise ValueError('节点历史仍引用该原稿，不能删除：'+sid)
            validate_subject_changes(previous,p)
            if previous==p:return {'projectId':pid,'head':head,'previousHead':head,'database':str(self.path),'unchanged':True,'automaticCalculation':{'status':'unchanged'}}
            rid='R'+secrets.token_hex(12);now=datetime.now(timezone.utc).isoformat()
            self.db.execute('INSERT INTO revisions VALUES(?,?,?,?,?,?,?,?)',(rid,pid,head,now,reason.strip(),checked['factHash'],checked['ruleHash'],b''))
            self.db.execute('INSERT INTO projects VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,head=excluded.head',(pid,story['title'],rid))
            self._sync_collection(pid,'objects',story['entities'],['id','name','type'],lambda x,v:[x['id'],x['name'],x.get('type','')])
            self._sync_collection(pid,'episodes',story['episodes'],['id','title','ord'],lambda x,v:[x['id'],x['title'],x['order']])
            self._sync_collection(pid,'scenes',story['scenes'],['id','episode_id','title'],lambda x,v:[x['id'],x['episodeId'],x['title']])
            scene_map={s['id']:s['episodeId'] for s in story['scenes']}
            old_events,incoming,changed=self._sync_collection(pid,'events',story['events'],['id','scene_id','episode_id','ord','title'],lambda x,v:[x['id'],x['sceneId'],scene_map[x['sceneId']],x['order'],x['title']])
            # Scene reassignment changes the event's episode index even if event payload is unchanged.
            for e in story['events']:
                self.db.execute('UPDATE events SET episode_id=? WHERE project_id=? AND id=? AND episode_id<>?',(scene_map[e['sceneId']],pid,e['id'],scene_map[e['sceneId']]))
            anchor_by_event={}
            for a in story.get('userAnchors',[]):anchor_by_event.setdefault(a['eventId'],set()).add(a['entityId'])
            old_links={}
            for eid,obj in self.db.execute('SELECT event_id,entity_id FROM event_objects WHERE project_id=?',(pid,)):old_links.setdefault(eid,set()).add(obj)
            for eid in set(old_links)|set(incoming):
                e=incoming.get(eid);new_ids=set() if not e else set(e['participants']+[f['entityId'] for f in e['conditions']+e['effects']])|anchor_by_event.get(eid,set())
                for obj in old_links.get(eid,set())-new_ids:self.db.execute('DELETE FROM event_objects WHERE project_id=? AND event_id=? AND entity_id=?',(pid,eid,obj))
                for obj in new_ids-old_links.get(eid,set()):self.db.execute('INSERT INTO event_objects VALUES(?,?,?)',(pid,eid,obj))
            for eid in changed:self._record_event(pid,eid,rid,now,reason.strip(),incoming.get(eid))
            old_sources,new_sources,changed_sources=self._sync_collection(pid,'sources',story['sources'],['id','name','sha'],lambda x,v:[x['id'],x['name'],x['sha256']])
            for sid in changed_sources:
                before=json.loads(old_sources[sid]) if sid in old_sources else None;after=new_sources.get(sid)
                if before and after and before['text']==after['text']:continue
                self.db.execute('DELETE FROM evidence_fts WHERE project_id=? AND source_id=?',(pid,sid))
                if after:self.db.executemany('INSERT INTO evidence_fts VALUES(?,?,?,?)',[(pid,sid,i+1,line) for i,line in enumerate(after['text'].split('\n')) if line.strip()])
            self._sync_collection(pid,'rules',story['constraints'],['id'],lambda x,v:[x['id']])
            self._write_metadata(p)
            if self._assemble(pid)!=p:raise ValueError('保存后数据不一致，已回滚')
        try:
            reading = self.publish_reading(pid, expected_head=rid)
            reading.pop('entries', None)
        except Exception as exc:
            reading = {'status':'error', 'head':rid, 'error':str(exc)}
        old_cache=self.cache(pid);computation=calculate(p,old_cache['cache'] if old_cache else None);cached=computation.pop('cache',None)
        if cached:
            try:self.save_cache(pid,rid,cached)
            except ValueError:computation['superseded']=True
        with self.db:
            latest=self.db.execute('SELECT head FROM projects WHERE id=?',(pid,)).fetchone()
            if latest and latest[0]==rid:
                self.db.execute('DELETE FROM calculation_runs WHERE project_id=?',(pid,))
                self.db.execute('INSERT INTO calculation_runs VALUES(?,?,?)',(rid,pid,self._dump(computation)))
            else:computation['superseded']=True
        return {'projectId':pid,'head':rid,'previousHead':head,'database':str(self.path),'changedEvents':len(changed),'changedSources':len(changed_sources),'screenplayReading':reading,'automaticCalculation':computation}
    def _reading_baselines(self, project):
        pid = project['projectId']
        events = project['story']['events']
        existing = {
            (event_id, source_id): json.loads(payload) for event_id, source_id, payload in self.db.execute(
                'SELECT event_id,source_id,payload FROM reading_baselines WHERE project_id=?',(pid,)
            )
        }
        missing = {(event['id'], anchor_source(event)):event for event in events
                   if (event['id'], anchor_source(event)) not in existing}
        prior = {}
        if missing:
            for event_id, payload in self.db.execute(
                'SELECT event_id,payload FROM event_versions WHERE project_id=? ORDER BY seq', (pid,)
            ):
                saved_event = json.loads(payload)
                if saved_event:
                    key = (event_id, anchor_source(saved_event))
                    if key in missing and key not in prior:
                        prior[key] = saved_event
        initial_export = not existing
        known_events = {event_id for event_id, _ in existing}
        known_sources = {source_id for _, source_id in existing}
        for (event_id, source_id), event in missing.items():
            historic = prior.get((event_id, source_id), event)
            reference = baseline(historic)
            if initial_export:
                # The first export ignores pre-existing title-only cleanup. The source contains the narrative.
                reference['details']['title'] = baseline(event)['details']['title']
            if source_id in known_sources and event_id not in known_events:
                reference['added'] = True
            self.db.execute('INSERT INTO reading_baselines VALUES(?,?,?,?)',
                            (pid, event_id, source_id, self._dump(reference)))
            existing[(event_id, source_id)] = reference
        return {event['id']:existing[(event['id'], anchor_source(event))] for event in events}

    def publish_reading(self, pid, episode_id=None, expected_head=None):
        with self.db:
            # Serialize publication with formal saves, so a slower writer cannot replace the latest Markdown.
            self.db.execute('BEGIN IMMEDIATE')
            row = self.db.execute('SELECT head FROM projects WHERE id=?',(pid,)).fetchone()
            if not row:
                raise ValueError('项目不存在')
            head = row[0]
            if expected_head and head != expected_head:
                return {'status':'superseded', 'head':head}
            project = self._assemble(pid)
            if episode_id and all(e['id'] != episode_id for e in project['story']['episodes']):
                raise ValueError('集不存在：'+episode_id)
            folder = ROOT/'exports'/'剧本阅读件' if self.path == DEFAULT_DB else self.path.parent/(self.path.stem+'-剧本阅读件')
            result = publish_files(folder, project, head, self._reading_baselines(project))
            if episode_id:
                result['entries'] = [e for e in result['entries'] if e['episodeId'] == episode_id]
            return result

    def history(self,pid):
        return [dict(zip(('id','parent','at','reason','factHash','ruleHash'),r)) for r in self.db.execute('SELECT id,parent,created_at,reason,fact_hash,rule_hash FROM revisions WHERE project_id=? ORDER BY created_at DESC',(pid,))]
    def event_history(self,pid,eid):
        if not self.db.execute('SELECT 1 FROM projects WHERE id=?',(pid,)).fetchone():raise ValueError('项目不存在')
        return [dict(seq=r[0],revision=r[1],at=r[2],reason=r[3],event=json.loads(r[4])) for r in self.db.execute('SELECT seq,revision_id,created_at,reason,payload FROM event_versions WHERE project_id=? AND event_id=? ORDER BY seq DESC',(pid,eid))]
    def page(self,pid,episode=None,entity=None,offset=0,limit=100):
        if not self.db.execute('SELECT 1 FROM projects WHERE id=?',(pid,)).fetchone():raise ValueError('项目不存在')
        offset=max(0,int(offset));limit=min(200,max(1,int(limit)));where=['e.project_id=?'];args=[pid]
        if episode:where.append('e.episode_id=?');args.append(episode)
        if entity:where.append('EXISTS(SELECT 1 FROM event_objects x WHERE x.project_id=e.project_id AND x.event_id=e.id AND x.entity_id=?)');args.append(entity)
        condition=' AND '.join(where);total=self.db.execute('SELECT count(*) FROM events e WHERE '+condition,args).fetchone()[0]
        rows=[json.loads(r[0]) for r in self.db.execute('SELECT e.payload FROM events e WHERE '+condition+' ORDER BY e.ord,e.id LIMIT ? OFFSET ?',args+[limit,offset])]
        return {'total':total,'offset':offset,'limit':limit,'events':rows}
    def list_dialogue(self, project_id, episode=None, scene=None, speaker=None,
                      query=None, offset=0, limit=100):
        if not self.db.execute('SELECT 1 FROM projects WHERE id=?', (project_id,)).fetchone():
            raise ValueError('项目不存在')
        offset = max(0, int(offset))
        limit = min(200, max(1, int(limit)))
        filters = ["e.project_id=?", "json_extract(e.payload,'$.eventType')='dialogue'"]
        args = [project_id]
        for column, value in (('e.episode_id', episode), ('e.scene_id', scene),
                              ("json_extract(e.payload,'$.dialogue.speakerId')", speaker)):
            if value:
                filters.append(column+'=?')
                args.append(value)
        if query and query.strip():
            filters.append("instr(json_extract(e.payload,'$.dialogue.text'),?)>0")
            args.append(query.strip())
        where = ' WHERE '+' AND '.join(filters)
        with (nullcontext() if self.db.in_transaction else self.db):
            if not self.db.in_transaction:self.db.execute('BEGIN')
            total, = self.db.execute('SELECT count(*) FROM events e'+where, args).fetchone()
            rows = self.db.execute(
                """SELECT e.id,e.episode_id,e.scene_id,e.ord,e.title,
                          json_extract(e.payload,'$.confidence'),
                          json_extract(e.payload,'$.dialogue'),o.name
                   FROM events e LEFT JOIN objects o
                   ON o.project_id=e.project_id AND o.id=json_extract(e.payload,'$.dialogue.speakerId')"""
                +where+' ORDER BY e.ord,e.id LIMIT ? OFFSET ?', args+[limit, offset]
            )
            events = [
                {'id':eid, 'eventType':'dialogue', 'episodeId':ep, 'sceneId':sc, 'order':order,
                 'title':title, 'confidence':confidence, 'dialogue':json.loads(line), 'speakerName':name}
                for eid, ep, sc, order, title, confidence, line, name in rows
            ]
        return {'total':total, 'offset':offset, 'limit':limit, 'events':events}

    def read_source(self, project_id, episode_id=None, source_id=None):
        if bool(episode_id) == bool(source_id):
            raise ValueError('请选择 --episode 或 --source-id')
        with self.db:
            self.db.execute('BEGIN')
            project = self.db.execute('SELECT head FROM projects WHERE id=?', (project_id,)).fetchone()
            if not project:
                raise ValueError('项目不存在')
            episode = None
            if episode_id:
                row = self.db.execute(
                    'SELECT payload FROM episodes WHERE project_id=? AND id=?', (project_id, episode_id)
                ).fetchone()
                if not row:
                    raise ValueError('集不存在：'+episode_id)
                episode = json.loads(row[0])
                source_id = episode.get('currentSourceId')
                if not source_id:
                    raise ValueError('该集尚未登记当前来源：'+episode_id)
            row = self.db.execute(
                'SELECT payload FROM sources WHERE project_id=? AND id=?', (project_id, source_id)
            ).fetchone()
            if not row:
                raise ValueError('来源不存在：'+source_id)
            return {'projectId':project_id, 'head':project[0], 'episode':episode, 'source':json.loads(row[0])}

    def search(self,pid,query,limit=30):
        if not isinstance(query,str) or not query.strip():return []
        # LIKE keeps Chinese one/two-character queries useful; >=3 chars uses trigram index.
        if len(query)>=3:
            rows=self.db.execute('SELECT source_id,line,text FROM evidence_fts WHERE project_id=? AND evidence_fts MATCH ? ORDER BY bm25(evidence_fts) LIMIT ?',(pid,'"'+query.replace('"','""')+'"',min(100,int(limit))))
        else:rows=self.db.execute("SELECT source_id,line,text FROM evidence_fts WHERE project_id=? AND text LIKE ? ESCAPE '\\' LIMIT ?",(pid,'%'+query.replace('\\','\\\\').replace('%','\\%').replace('_','\\_')+'%',min(100,int(limit))))
        return [dict(zip(('sourceId','line','text'),r)) for r in rows]
    def cache(self,pid):
        row=self.db.execute('SELECT checksum,payload,revision_id FROM compute_cache WHERE project_id=?',(pid,)).fetchone()
        if not row:return None
        raw=zlib.decompress(row[1]);return {'revision':row[2],'cache':json.loads(raw)} if hashlib.sha256(raw).hexdigest()==row[0] else None
    def save_cache(self,pid,revision,cache):
        head=self.db.execute('SELECT head FROM projects WHERE id=?',(pid,)).fetchone()
        if not head or head[0]!=revision:raise ValueError('缓存对应修订已失效')
        raw=json.dumps(cache,ensure_ascii=False,separators=(',',':')).encode()
        with self.db:self.db.execute('INSERT INTO compute_cache VALUES(?,?,?,?) ON CONFLICT(project_id) DO UPDATE SET revision_id=excluded.revision_id,checksum=excluded.checksum,payload=excluded.payload',(pid,revision,hashlib.sha256(raw).hexdigest(),zlib.compress(raw)))
        return {'cached':True}

def dispatch(db,op,data):
    if not isinstance(data,dict):raise ValueError('请求必须为对象')
    lib=Library(db)
    try:
        if op=='list':return lib.list()
        if op=='load':
            pid=data.get('projectId')
            if not pid:
                projects=lib.list()
                if len(projects)!=1:raise ValueError('无法确认唯一全剧项目')
                pid=projects[0]['id']
            return lib.load(pid,data.get('revision'))
        if op=='save':return lib.save(data['project'],data.get('expectedHead'),data.get('reason'))
        if op=='history':return lib.history(data['projectId'])
        if op=='event-history':return lib.event_history(data['projectId'],data['eventId'])
        if op=='events':return lib.page(data['projectId'],data.get('episode'),data.get('entity'),data.get('offset',0),data.get('limit',100))
        if op=='source':return lib.read_source(data['projectId'],data.get('episode'),data.get('sourceId'))
        if op=='dialogue':return lib.list_dialogue(data['projectId'],data.get('episode'),data.get('scene'),data.get('speaker'),data.get('query'),data.get('offset',0),data.get('limit',100))
        if op=='screenplay':return lib.publish_reading(data['projectId'],data.get('episode'))
        if op=='search':return lib.search(data['projectId'],data['query'],data.get('limit',30))
        if op=='cache':return lib.cache(data['projectId'])
        if op=='save-cache':return lib.save_cache(data['projectId'],data['revision'],data['cache'])
        raise ValueError('未知全局库操作')
    finally:lib.close()
if __name__=='__main__':
    try:
        data=json.load(sys.stdin);print(json.dumps(dispatch(sys.argv[1],sys.argv[2],data),ensure_ascii=False,separators=(',',':')))
    except Exception as e:print(json.dumps({'error':str(e)},ensure_ascii=False),file=sys.stderr);sys.exit(2)
