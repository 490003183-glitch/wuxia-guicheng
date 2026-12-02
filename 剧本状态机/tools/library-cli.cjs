'use strict';const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');const ROOT=path.resolve(__dirname,'..'),MAX=64*1024*1024;
const help=`全剧库 CLI（本地 SQLite + TypeScript 状态计算）
正式库固定为 saved/global-library.sqlite
node tools/continuity.cjs library <命令> [参数]
  list
  import --file 项目.json --reason 理由 [--expected-head 当前修订]
  export --id 项目ID --out exports/新文件.json [--revision 修订]
  history --id 项目ID
  event-history --id 项目ID --event 事件ID
  title-audit --id 项目ID
  subject-audit --id 项目ID
  restore-event --id 项目ID --event 事件ID --revision 节点版本修订ID --expected-head 当前修订 --reason 理由
  events --id 项目ID [--episode 集ID] [--scene 场次ID] [--entity 对象ID] [--type fact|dialogue|audience] [--offset 0] [--limit 100]
  timeline --id 项目ID (--episode 集ID | --scene 场次ID)
  open-loops --id 项目ID [--status open|closed|all] [--episode 集ID] [--scene 场次ID] [--event 事件ID] [--offset 0] [--limit 100]
  search --id 项目ID --query 原句
  dialogue --id 项目ID [--episode 集ID] [--scene 场次ID] [--speaker 说话人ID] [--query 台词关键词] [--offset 0] [--limit 100]
  source --id 项目ID (--episode 集ID | --source-id 来源ID)
  screenplay --id 项目ID [--episode 集ID]
  overview --id 项目ID
  trace --id 项目ID --entity 对象ID [--offset 0] [--limit 100]
  replay --id 项目ID [--scene 场ID | --event 事件ID] [--verify true]
  question --id 项目ID --event 事件ID --query 核查问题 [--budget 12000]
  context --id 项目ID --scene 场ID
  merge --id 项目ID --file 单集项目.json --mapping 映射.json --expected-head 修订 --reason 理由
  plan --id 项目ID --changes 管理变更.json
  apply --id 项目ID --changes 管理变更.json --expected-head 修订
管理变更支持 storyTitle、addRelation、addEvent（主体 subjectIds / subjectStatus 必填）、addSource、addSourceCoverage、addFinding、updateFinding、addEpisode、updateEpisode（标题、来源说明及当前来源）、retireDraftScene（撤下已有替代场次的无生效规划段）、场次归属、对象、规则、事件、覆盖确认、用户锚定及撤销；需记录作者确认与出处。
事件名称需结合原句和完整变化概括剧情动作或结果；不可用首条位置/持有人字段替代；人物已知时写出姓名，避免单独用两人、姐妹或她等指代。新建或修改的事件必须明确主体，标题必须包含主体名称；主体不明只可保留为待核对候选。程序无法验证语义真伪，需核对原句。
每个事件节点最多保留5版（含当前）；整库历史仅保留操作记录，不能按整库快照恢复。写入使用 expected-head 防止覆盖并行修改。
未指定 id/file 时不自动选样本。文档：docs/全剧管理与CLI.md。
`;
function store(db,command,data={}){const r=spawnSync(process.env.STORY_PYTHON || (process.platform === 'win32' ? 'python' : 'python3'),['-B',path.join(ROOT,'tools/library_store.py'),db,command],{cwd:ROOT,input:JSON.stringify(data),encoding:'utf8',maxBuffer:256*1024*1024,timeout:180000,env:{...process.env,TMPDIR:path.join(ROOT,'tmp'),PYTHONDONTWRITEBYTECODE:'1'}});if(r.status!==0)throw Error(r.stderr||String(r.error));return JSON.parse(r.stdout);}
function read(file){if(!file)throw Error('缺少输入文件');const f=path.resolve(ROOT,file);if(fs.statSync(f).size>MAX)throw Error('输入超过64 MiB');return JSON.parse(fs.readFileSync(f,'utf8'));}
function write(file,data){if(!file)throw Error('缺少 --out');const target=path.resolve(ROOT,file),rel=path.relative(ROOT,target),parts=rel.split(path.sep);if(rel.startsWith('..')||parts.length<2||!['exports','artifacts','tmp','saved'].includes(parts[0]))throw Error('输出仅限项目目录');let cursor=ROOT;for(const part of parts){cursor=path.join(cursor,part);try{if(fs.lstatSync(cursor).isSymbolicLink())throw Error('输出不允许符号链接');}catch(e){if(e.code!=='ENOENT')throw e;}}fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,typeof data==='string'?data:JSON.stringify(data,null,2)+'\n',{flag:'wx'});return {outputPath:target};}
function paginate(rows,opts){
 const offset=Number(opts.offset||0),requested=Number(opts.limit||100);
 if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(requested)||requested<1)throw Error('分页参数无效');
 const limit=Math.min(200,requested);
 return {total:rows.length,offset,limit,rows:rows.slice(offset,offset+limit)};
}
function main(argv){const command=argv[0];if(!command||['--help','help'].includes(command)){process.stdout.write(help);return;}
 const opts={};const allowed=['db','file','reason','expected-head','id','out','revision','episode','entity','offset','limit','query','scene','event','verify','mapping','changes','budget','source-id','speaker','type','status'];for(let i=1;i<argv.length;i+=2){const k=argv[i].replace(/^--/,'');if(!allowed.includes(k)||opts[k]!==undefined||!argv[i+1])throw Error('参数无效：'+argv[i]);opts[k]=argv[i+1];}
 const db=opts.db||'saved/global-library.sqlite',E=require('../build/engine.cjs'),G=require('../build/global-engine.cjs'),S=require('../build/series.cjs'),M=require('../build/management.cjs');let out;
 if(command==='list')out=store(db,'list');
 else if(command==='import')out=store(db,'save',{project:E.migrate(read(opts.file)),expectedHead:opts['expected-head']||null,reason:opts.reason});
 else {if(!opts.id)throw Error('必须显式指定 --id');
  if(command==='history')out=store(db,'history',{projectId:opts.id});
  else if(command==='event-history'){if(!opts.event)throw Error('需 --event');out=store(db,'event-history',{projectId:opts.id,eventId:opts.event});}
  else if(command==='events'&&!opts.type&&!opts.scene)out=store(db,'events',{projectId:opts.id,episode:opts.episode,entity:opts.entity,offset:opts.offset,limit:opts.limit});
  else if(command==='search')out=store(db,'search',{projectId:opts.id,query:opts.query});
  else if(command==='dialogue')out=store(db,'dialogue',{projectId:opts.id,episode:opts.episode,scene:opts.scene,speaker:opts.speaker,query:opts.query,offset:opts.offset,limit:opts.limit});
  else if(command==='source')out=store(db,'source',{projectId:opts.id,episode:opts.episode,sourceId:opts['source-id']});
  else if(command==='screenplay')out=store(db,'screenplay',{projectId:opts.id,episode:opts.episode});
  else {
   const loaded=store(db,'load',{projectId:opts.id,revision:command==='export'?opts.revision:undefined}),p=loaded.project;
   if(command==='export'){out=write(opts.out,p);delete opts.out;}
   else if(command==='events'){
    if(opts.type&&!['fact','dialogue','audience'].includes(opts.type))throw Error('事件分类仅支持 fact、dialogue、audience');
    const viewers=E.audienceIds(p.story),scenes=new Map(p.story.scenes.map(scene=>[scene.id,scene.episodeId]));
    const events=p.story.events.filter(e=>(!opts.type||E.timelineEventType(e,viewers)===opts.type)&&
     (!opts.scene||e.sceneId===opts.scene)&&(!opts.episode||scenes.get(e.sceneId)===opts.episode)&&
     (!opts.entity||[...e.participants,...e.conditions.map(c=>c.entityId),...e.effects.map(f=>f.entityId),...(e.dialogue?.addresseeIds||[]),...(e.dialogue?.heardByIds||[])].includes(opts.entity)))
     .sort((a,b)=>a.order-b.order);
    const page=paginate(events,opts);out={total:page.total,offset:page.offset,limit:page.limit,events:page.rows};
   }
   else if(command==='open-loops'){
    const status=opts.status||'open';
    if(!['open','closed','all'].includes(status))throw Error('开环状态仅支持 open、closed、all');
    const rows=E.queryLoops(p,{episode:opts.episode,scene:opts.scene,event:opts.event,status:status==='all'?undefined:status});
    out=paginate(rows,opts);
   }
   else if(command==='timeline'){
    if(Boolean(opts.episode)===Boolean(opts.scene))throw Error('剪辑时间线需要 --episode 或 --scene，二选一');
    const scene=opts.scene?p.story.scenes.find(s=>s.id===opts.scene):p.story.scenes.find(s=>s.episodeId===opts.episode);
    if(!scene)throw Error('所选范围没有登记场次');
    p.view.scope=opts.scene?'scene':'episode';p.view.sceneId=scene.id;
    const plan=E.planEditTimeline(p);
    out={...plan,clips:plan.clips.sort((a,b)=>a.event.order-b.event.order).map(({event,...clip})=>({
     ...clip,eventId:event.id,sceneId:event.sceneId,title:event.title,
     ...(event.dialogue?{dialogue:event.dialogue}:{}),...(event.audience?{audience:event.audience}:{}),
     ...(event.openLoops?.length?{openLoops:event.openLoops}:{})
    }))};
   }
   else if(command==='subject-audit'){const rows=p.story.events.filter(e=>!e.subjectIds&&!e.subjectStatus).map(e=>({eventId:e.id,title:e.title,sceneId:e.sceneId}));out={projectId:p.projectId,total:p.story.events.length,legacyUnregistered:rows.length,items:rows,notice:'历史事件未登记主体，修改时须依据原句明确；系统不会把参与者自动当主体。'};}
   else if(command==='title-audit'){const items=require('../build/title-audit.cjs').auditTitles(p);out={projectId:p.projectId,total:p.story.events.length,possibleMissing:items.length,items,notice:'仅提示可能漏写姓名，不能自动识别动作主体；请结合原句人工核对。'};}
   else if(command==='merge'){const n=S.mergeEpisode(p,E.migrate(read(opts.file)),{...read(opts.mapping),reason:opts.reason});out=store(db,'save',{project:n,expectedHead:opts['expected-head'],reason:opts.reason});}
   else if(command==='restore-event'){if(!opts.event||!opts.revision||!opts.reason)throw Error('需 --event、--revision 与 --reason');const history=store(db,'event-history',{projectId:opts.id,eventId:opts.event}),v=history.find(x=>x.revision===opts.revision);if(!v||!v.event)throw Error('节点版本不存在或是删除记录');const n=JSON.parse(JSON.stringify(p)),idx=n.story.events.findIndex(x=>x.id===opts.event);if(idx<0)throw Error('当前节点不存在，不能直接恢复');n.story.events[idx]=v.event;const errors=E.validate(n);if(errors.length)throw Error('恢复无效：'+errors.join('；'));out=store(db,'save',{project:S.revise(p,n,opts.reason),expectedHead:opts['expected-head'],reason:opts.reason});}
   else if(command==='restore')throw Error('整库快照已停用，请使用 event-history 与 restore-event 恢复单个节点');
   else {
    const session=new G.ReplaySession(),cached=store(db,'cache',{projectId:opts.id});if(cached)session.importCache(cached.cache);session.update(p);
    if(['plan','apply'].includes(command)){const changes=read(opts.changes),n=M.manage(p,changes),before=session.result();session.update(n);const after=session.result();out={projectId:p.projectId,head:loaded.head,preview:true,calculation:session.stats,before:before.findings,after:after.findings};if(command==='apply')out={...out,preview:false,...store(db,'save',{project:n,expectedHead:opts['expected-head'],reason:changes.reason})};}
    else if(command==='question'){if(!opts.event||!opts.query)throw Error('需 --event 与 --query');out=require('../build/retrieval.cjs').questionPack(p,opts.query,[opts.event],session.result(),id=>session.snapshotAt(id),Number(opts.budget||12000));}
    else if(command==='trace')out={...session.trace(opts.entity,Number(opts.offset||0),Math.min(200,Number(opts.limit||100))),calculation:session.stats};
    else if(command==='overview')out={...S.seriesOverview(p,session.result()),calculation:session.stats,head:loaded.head};
    else if(command==='context'){if(!opts.scene)throw Error('需要 --scene');out=require('../build/context.cjs').contextExport(p,opts.scene,session.result({sceneId:opts.scene})).text;}
    else if(command==='replay'){const r=session.result({sceneId:opts.scene,eventId:opts.event});if(opts.verify==='true'){if(p.story.events.length>2000)throw Error('完整快照基准验证限2000事件；大规模分批压测');const assert=require('node:assert/strict'),ref=E.run(p),clean=x=>JSON.parse(JSON.stringify(x,(k,v)=>['provenance','assessment'].includes(k)?undefined:k==='changes'?[...v].sort():v));assert.deepEqual(session.result().state,ref.state,'最终状态与来源应一致');assert.deepEqual(clean(session.result().findings),clean(ref.findings),'机器问题应一致');for(const shot of ref.snapshots){const actual=session.snapshotAt(shot.eventId);assert.deepEqual(clean(actual),clean(shot),'事件回放应一致');assert.deepEqual(actual.before,shot.before);assert.deepEqual(actual.after,shot.after);}}
     const selected=new Set(p.story.events.filter(e=>(!opts.scene||e.sceneId===opts.scene)&&(!opts.event||e.id===opts.event)).map(e=>e.id));out={projectId:p.projectId,head:loaded.head,calculation:r.calculation,findings:r.findings.filter(f=>selected.has(f.eventId)),snapshots:r.snapshots,executionNote:r.executionNote};}
    else throw Error('未知全剧库命令');
    if(!['plan','apply'].includes(command))store(db,'save-cache',{projectId:p.projectId,revision:loaded.head,cache:session.exportCache()});
   }
  }
 }
 if(opts.out)out=write(opts.out,out);process.stdout.write(typeof out==='string'?out+'\n':JSON.stringify(out,null,2)+'\n');
}
module.exports={main,store};
