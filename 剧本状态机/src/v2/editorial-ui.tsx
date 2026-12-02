import React,{useMemo,useState} from 'react';
import type {AudienceLoop,EditTimeBasis,EditTiming,EventType,Project,Scene,SceneDuration,StoryEvent} from './model';
import {audienceIds,eventTypeLabels,queryLoops,timeBasisLabels,timelineEventType,visibleEvent} from './edit-timeline';

type EditorialPatch=Pick<StoryEvent,'editTiming'|'openLoops'>;
const basisOptions=Object.entries(timeBasisLabels).filter(([key])=>['cut','authored','estimate'].includes(key));
const numeric=(value:string)=>value.trim()===''?undefined:Number(value);
const statusText=(loop:AudienceLoop)=>loop.closedBy?'已闭环':'开环中';
const independent=':independent';

export function EventEditorialEditor({p,event,onSave}:{p:Project;event:StoryEvent;onSave:(value:EditorialPatch)=>void}){
 const time=event.editTiming;
 const [start,setStart]=useState(String(time?.start??'')),[duration,setDuration]=useState(String(time?.duration??''));
 const [basis,setBasis]=useState<EditTimeBasis>(time?.basis||'estimate'),[note,setNote]=useState(time?.note||'');
 const [alignTo,setAlign]=useState(time?.alignTo||(time?.independent?independent:'')),[loops,setLoops]=useState(event.openLoops||[]),[targetQuery,setTargetQuery]=useState('');
 const [followDialogue,setFollowDialogue]=useState(!!time?.dialogueSpan?.length),[span,setSpan]=useState(time?.dialogueSpan||[]),[spanQuery,setSpanQuery]=useState('');
 const [error,setError]=useState('');
 const viewers=audienceIds(p.story);
 const isFact=timelineEventType(event,viewers)==='fact';
 const objectNames=useMemo(()=>new Map(p.story.entities.map(entity=>[entity.id,entity.name])),[p.story.entities]);
 const speaker=(line:StoryEvent)=>objectNames.get(line.dialogue?.speakerId||'')||'说话人待核对';
 const anchors=p.story.events.filter(e=>e.sceneId===event.sceneId&&e.id!==event.id&&visibleEvent(e)&&timelineEventType(e,viewers)==='fact');
 const related=(line:StoryEvent)=>!!(event.anchor&&line.anchor&&event.anchor.sourceId===line.anchor.sourceId&&
  event.anchor.start<=line.anchor.start&&event.anchor.end>=line.anchor.end);
 const keyword=spanQuery.trim().toLowerCase();
 const lines=followDialogue?p.story.events.filter(line=>line.sceneId===event.sceneId&&line.eventType==='dialogue'&&visibleEvent(line)&&
  (span.includes(line.id)||[line.id,line.dialogue?.text||'',speaker(line)].some(text=>text.toLowerCase().includes(keyword))))
  .sort((a,b)=>Number(related(b))-Number(related(a))||a.order-b.order):[];
 const stableTargets=p.story.events.filter(e=>e.order>event.order&&e.confidence!=='candidate'&&visibleEvent(e)).sort((a,b)=>a.order-b.order);
 const scenes=new Map(p.story.scenes.map(scene=>[scene.id,scene]));
 const selectedTargets=new Set(loops.map(loop=>loop.closedBy));
 const q=targetQuery.trim().toLowerCase();
 const targetMatches=stableTargets.filter(e=>[e.id,e.title,scenes.get(e.sceneId)?.episodeId||''].some(text=>text.toLowerCase().includes(q)));
 const targetOptions=[...new Map([...stableTargets.filter(e=>selectedTargets.has(e.id)),...targetMatches.slice(0,80)].map(e=>[e.id,e])).values()];
 const updateLoop=(id:string,change:Partial<AudienceLoop>)=>setLoops(current=>current.map(loop=>loop.id===id?{...loop,...change}:loop));
 function save(){
  const time:EditTiming|undefined=followDialogue?{basis:'estimate',dialogueSpan:span,note:note.trim()||undefined}
   :start!==''||duration!==''||alignTo
   ?{start:numeric(start),duration:numeric(duration),basis,note:note.trim()||undefined,
    ...(alignTo===independent?{independent:true}:alignTo?{alignTo}:{})}:undefined;
  try{onSave({editTiming:time,openLoops:loops.length?loops.map(loop=>({...loop,question:loop.question.trim()})):undefined});}
  catch(err){setError(err.message);}
 }
 return <div className="editorial-form">
  <p className="notice">{event.id} · {event.title}</p>
  <h3>剪辑时间</h3>
  {isFact&&<label className="checkbox"><input id="followDialogue" type="checkbox" checked={followDialogue} onChange={e=>setFollowDialogue(e.target.checked)}/>时长跟随关联台词</label>}
  <div className="form-grid">
   {!followDialogue&&<><label>场内开始秒<input id="editorialStart" type="number" min={0} step=".1" value={start} onChange={e=>setStart(e.target.value)} placeholder="留空由程序排布"/></label>
   <label>时长（秒）<input id="editorialDuration" type="number" min={0} step=".1" value={duration} onChange={e=>setDuration(e.target.value)} placeholder="0 为时间点，留空为估时"/></label>
   <label>时码依据<select id="editorialBasis" value={basis} onChange={e=>setBasis(e.target.value as EditTimeBasis)}>{basisOptions.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label></>}
   {!isFact&&<label>同场事实节点<select id="editorialAlign" value={alignTo} onChange={e=>setAlign(e.target.value)}>
    <option value="">{event.eventType==='dialogue'?'按原句自动对齐':'独立排布'}</option>
    {event.eventType==='dialogue'&&<option value={independent}>独立排布</option>}
    {anchors.map(e=><option key={e.id} value={e.id}>{e.title} · {e.id}</option>)}
   </select></label>}
   <label className="span2">时码说明<input value={note} onChange={e=>setNote(e.target.value)} placeholder="实剪出处、作者指定或估时依据"/></label>
   {followDialogue&&<fieldset className="editorial-loop span2">
    <legend>关联台词 · 已选 {span.length} 句</legend>
    <input aria-label="搜索同场台词" type="search" value={spanQuery} onChange={e=>setSpanQuery(e.target.value)} placeholder="搜索台词、说话人或事件 ID"/>
    <div className="dialogue-span-options">{lines.map(line=><label key={line.id}>
     <input type="checkbox" checked={span.includes(line.id)} data-span-line={line.id}
      onChange={e=>setSpan(current=>e.target.checked?[...current,line.id]:current.filter(id=>id!==line.id))}/>
     <span>{speaker(line)} · {line.dialogue?.text}{related(line)&&<small> · 原句候选</small>}</span>
    </label>)}{lines.length===0&&<p className="muted">没有匹配的同场台词。</p>}</div>
   </fieldset>}
  </div>
  <h3>重要开环</h3>
  {loops.length===0&&<p className="muted">未标记</p>}
  {loops.length>0&&stableTargets.length>80&&<label>搜索闭环节点<input value={targetQuery} onChange={e=>setTargetQuery(e.target.value)} placeholder="输入集、事件标题或 ID"/></label>}
  {loops.map((loop,i)=><fieldset className="editorial-loop" key={loop.id}>
   <legend>{statusText(loop)}</legend>
   <label>观众在等什么<input aria-label={'观众在等什么 '+(i+1)} value={loop.question} onChange={e=>updateLoop(loop.id,{question:e.target.value})}/></label>
   <label>闭环节点<select aria-label={'闭环节点 '+(i+1)} value={loop.closedBy||''} onChange={e=>updateLoop(loop.id,{closedBy:e.target.value||undefined})}>
    <option value="">仍在开环</option>{targetOptions.map(e=><option key={e.id} value={e.id}>{scenes.get(e.sceneId)?.episodeId} · {e.title} · {e.id}</option>)}
   </select></label>
   <button onClick={()=>setLoops(loops.filter(row=>row.id!==loop.id))}>移除这条标记</button>
  </fieldset>)}
  <div className="button-row"><button id="markLoop" onClick={()=>setLoops([...loops,{id:'loop-'+crypto.randomUUID(),question:''}])}>＋ 标记重要开环</button></div>
  {error&&<p className="modal-error" role="alert">{error}</p>}
  <div className="modal-footer"><button id="saveEditorial" className="primary" onClick={save}>应用时间与开环</button></div>
 </div>;
}

export function SceneTimingEditor({scene,onSave}:{scene:Scene;onSave:(value:SceneDuration|undefined)=>void}){
 const [seconds,setSeconds]=useState(String(scene.editDuration?.seconds??''));
 const [basis,setBasis]=useState<EditTimeBasis>(scene.editDuration?.basis||'estimate');
 const [note,setNote]=useState(scene.editDuration?.note||''),[error,setError]=useState('');
 return <div className="editorial-form"><p className="notice">{scene.title}</p><div className="form-grid">
  <label>本场时长（秒）<input id="sceneDuration" type="number" min=".1" step=".1" value={seconds} onChange={e=>setSeconds(e.target.value)} placeholder="留空由程序估计"/></label>
  <label>时长依据<select value={basis} onChange={e=>setBasis(e.target.value as EditTimeBasis)}>{basisOptions.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
  <label className="span2">依据说明<input value={note} onChange={e=>setNote(e.target.value)}/></label>
 </div>{error&&<p className="modal-error" role="alert">{error}</p>}
 <div className="modal-footer"><button id="saveSceneTiming" className="primary" onClick={()=>{try{
  onSave(seconds===''?undefined:{seconds:Number(seconds),basis,note:note.trim()||undefined});
 }catch(err){setError(err.message);}}}>应用场次时长</button></div></div>;
}

export function EditorialDetails({p,event,onJump,onEdit}:{p:Project;event:StoryEvent;onJump:(id:string)=>void;onEdit:()=>void}){
 const related=useMemo(()=>queryLoops(p,{event:event.id}),[p.story,event.id]);
 const sceneTitle=(id:string)=>p.story.scenes.find(scene=>scene.id===id)?.title||id;
 const timing=event.editTiming;
 return <section className="editorial-details">
  <div className="editorial-heading"><h3>剪辑时间与开环</h3><button id="editEditorial" onClick={onEdit}>编辑</button></div>
  {event.audience&&<p>{event.audience.reveal}</p>}
  {timing&&<p className="muted">{timing.dialogueSpan?.length?'时长跟随 '+timing.dialogueSpan.length+' 句台词':<>
   {timing.independent?'独立排布 · ':''}{timeBasisLabels[timing.basis]}{timing.start!==undefined?' · 场内 '+timing.start+' 秒':''}{timing.duration!==undefined?' · 时长 '+timing.duration+' 秒':''}</>}{timing.note?' · '+timing.note:''}</p>}
  {!!timing?.dialogueSpan?.length&&<div className="editorial-link">{p.story.events.filter(line=>timing.dialogueSpan!.includes(line.id)).sort((a,b)=>a.order-b.order).map(line=>
   <button data-span-jump={line.id} key={line.id} onClick={()=>onJump(line.id)}>{line.title}</button>
  )}</div>}
  {related.length===0?<p className="muted">未标记开环</p>:related.map(row=><article className="editorial-link" key={row.eventId+':'+row.id}>
   <b>{row.eventId===event.id?statusText(row):'兑现了开环'}</b><span>{row.question}</span>
   {row.eventId!==event.id&&<button data-loop-jump={row.eventId} onClick={()=>onJump(row.eventId)}>{row.episodeId} · {sceneTitle(row.sceneId)} · {row.title}</button>}
   {row.eventId===event.id&&row.closure&&<button data-loop-jump={row.closure.eventId} onClick={()=>onJump(row.closure!.eventId)}>{row.closure.episodeId} · {sceneTitle(row.closure.sceneId)} · {row.closure.title}</button>}
  </article>)}
 </section>;
}

export function EditorialSearch({p,onJump}:{p:Project;onJump:(id:string)=>void}){
 const [filter,setFilter]=useState<'open'|'closed'|EventType>('open'),[episode,setEpisode]=useState(''),[scene,setScene]=useState('');
 const [query,setQuery]=useState(''),[offset,setOffset]=useState(0);
 const rows=useMemo(()=>{
  const scenes=new Map(p.story.scenes.map(scene=>[scene.id,scene]));
  if(filter==='open'||filter==='closed')return queryLoops(p,{status:filter,episode,scene}).map(row=>({...row,detail:row.question}));
  const viewers=audienceIds(p.story);
  return p.story.events.filter(event=>visibleEvent(event)&&timelineEventType(event,viewers)===filter&&
   (!scene||event.sceneId===scene)&&(!episode||scenes.get(event.sceneId)?.episodeId===episode)).sort((a,b)=>a.order-b.order)
   .map(event=>({eventId:event.id,id:event.id,title:event.title,sceneId:event.sceneId,
    episodeId:scenes.get(event.sceneId)?.episodeId,detail:event.audience?.reveal||event.dialogue?.text||'',closure:undefined}));
 },[p.story,filter,episode,scene]);
 const matching=rows.filter(row=>[row.title,row.detail,row.eventId].some(value=>value.includes(query.trim())));
 return <><div className="form-grid">
  <label>查询范围<select id="editorialFilter" value={filter} onChange={e=>{setFilter(e.target.value as typeof filter);setOffset(0);}}>
   <option value="open">重要开环 · 未兑现</option><option value="closed">重要开环 · 已兑现</option>
   {Object.entries(eventTypeLabels).map(([k,v])=><option key={k} value={k}>{v}事件</option>)}
  </select></label>
  <label>集<select value={episode} onChange={e=>{setEpisode(e.target.value);setScene('');setOffset(0);}}><option value="">全剧</option>{p.story.episodes.map(e=><option key={e.id} value={e.id}>{e.title}</option>)}</select></label>
  <label>场次<select value={scene} onChange={e=>{setScene(e.target.value);setOffset(0);}}><option value="">全部场次</option>{p.story.scenes.filter(s=>!episode||s.episodeId===episode).map(s=><option key={s.id} value={s.id}>{s.title}</option>)}</select></label>
  <label>关键词<input value={query} onChange={e=>{setQuery(e.target.value);setOffset(0);}}/></label>
 </div><p className="muted">{matching.length} 条</p>{matching.slice(offset,offset+30).map(row=><article className="editorial-link" key={row.eventId+':'+row.id}>
  <button data-editorial-jump={row.eventId} onClick={()=>onJump(row.eventId)}>{row.episodeId} · {row.title} · {row.eventId}</button>
  {row.detail&&<span>{row.detail}</span>}
  {row.closure&&<button data-loop-jump={row.closure.eventId} onClick={()=>onJump(row.closure!.eventId)}>闭环 · {row.closure.episodeId} · {row.closure.title}</button>}
 </article>)}<div className="button-row"><button disabled={!offset} onClick={()=>setOffset(offset-30)}>上一页</button><button disabled={offset+30>=matching.length} onClick={()=>setOffset(offset+30)}>下一页</button></div></>;
}
