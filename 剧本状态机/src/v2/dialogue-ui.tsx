import React,{useMemo,useState} from 'react';
import {type Dialogue, type DialogueChannel, dialogueChannels} from './dialogue';
import {name} from './labels';
import type {Project} from './model';

export function DialogueFields({p,line,onChange}:{p:Project;line:Dialogue;onChange:(line:Dialogue)=>void}){
 const objects = p.story.entities;
 return <section className="dialogue-editor">
  <h3>逐字台词</h3>
  <div className="form-grid">
   <label className="span2">台词原话<textarea id="edDialogueText" value={line.text} onChange={event=>onChange({...line,text:event.target.value})}/></label>
   <label>传达方式<select id="edDialogueChannel" value={line.channel||''} onChange={event=>onChange({...line,channel:event.target.value as DialogueChannel||undefined})}>
    <option value="">未登记</option>
    {Object.entries(dialogueChannels).map(([key,label])=><option value={key} key={key}>{label}</option>)}
   </select></label>
  </div>
  {([['addresseeIds','对谁说'],['heardByIds','谁实际听见']] as const).map(([field,title])=>
   <details key={field} className="dialogue-people">
    <summary>{title} · {line[field]===undefined?'未登记':line[field]!.length?line[field]!.map(id=>name(p,id)).join('、'):'明确无人'}</summary>
    <label className="checkbox"><input type="checkbox" checked={line[field]!==undefined}
     onChange={event=>onChange({...line,[field]:event.target.checked?[]:undefined})}/>已确认这一项</label>
    {line[field]!==undefined&&<div className="participants">{objects.map(entity=>
     <label key={entity.id}><input type="checkbox" checked={line[field]!.includes(entity.id)} onChange={event=>{
      const ids=line[field]!;
      onChange({...line,[field]:event.target.checked?[...ids,entity.id]:ids.filter(id=>id!==entity.id)});
     }}/>{entity.name}</label>
    )}</div>}
   </details>
  )}
 </section>;
}

export function DialogueRecord({p,line}:{p:Project;line:Dialogue}){
 const list=(ids?:string[])=>ids===undefined?'未登记':ids.length?ids.map(id=>name(p,id)).join('、'):'明确无人';
 return <>
  <p className="dialogue-meta"><b>{line.speakerId?name(p,line.speakerId):'说话人待核对'}</b>{line.channel&&' · '+dialogueChannels[line.channel]}</p>
  <p className="dialogue-text">{line.text}</p>
  <small>对谁说 {list(line.addresseeIds)} · 实际听见 {list(line.heardByIds)}</small>
 </>;
}

export function DialogueSearch({p,onJump}:{p:Project;onJump:(id:string)=>void}){
 const [episode,setEpisode]=useState('');
 const [scene,setScene]=useState('');
 const [speaker,setSpeaker]=useState('');
 const [query,setQuery]=useState('');
 const [page,setPage]=useState(0);
 const size=50;
 const sceneById=useMemo(()=>new Map(p.story.scenes.map(item=>[item.id,item])),[p.story.scenes]);
 const dialogues=useMemo(()=>p.story.events.filter(event=>event.eventType==='dialogue'&&event.dialogue).sort((a,b)=>a.order-b.order),[p.story.events]);
 const speakers=useMemo(()=>new Set(dialogues.map(event=>event.dialogue!.speakerId)),[dialogues]);
 const results=useMemo(()=>dialogues.filter(event=>
  (!episode||sceneById.get(event.sceneId)?.episodeId===episode)&&
  (!scene||event.sceneId===scene)&&
  (!speaker||event.dialogue!.speakerId===speaker)&&
  (!query.trim()||event.dialogue!.text.includes(query.trim()))
 ),[dialogues,episode,scene,speaker,query,sceneById]);
 const maxPage=Math.max(0,Math.ceil(results.length/size)-1);
 const current=Math.min(page,maxPage);
 return <>
  <div className="form-grid">
   <label>集<select id="dialogueEpisode" value={episode} onChange={event=>{setEpisode(event.target.value);setScene('');setPage(0)}}>
    <option value="">全部集</option>{p.story.episodes.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}
   </select></label>
   <label>场次<select id="dialogueScene" value={scene} onChange={event=>{setScene(event.target.value);setPage(0)}}>
    <option value="">全部场次</option>{p.story.scenes.filter(item=>!episode||item.episodeId===episode).map(item=><option key={item.id} value={item.id}>{item.title} · {item.id}</option>)}
   </select></label>
   <label>说话人<select id="dialogueSpeaker" value={speaker} onChange={event=>{setSpeaker(event.target.value);setPage(0)}}>
    <option value="">全部说话人</option>{p.story.entities.filter(item=>speakers.has(item.id)).map(item=><option key={item.id} value={item.id}>{item.name} · {item.id}</option>)}
   </select></label>
   <label>台词关键词<input id="dialogueQuery" value={query} onChange={event=>{setQuery(event.target.value);setPage(0)}}/></label>
  </div>
  <p className="muted" role="status">共 {results.length} 条 · 按呈现顺序</p>
  {results.length===0&&<p className="muted">{dialogues.length?'没有符合条件的台词。':'本项目尚未登记独立台词事件。'}</p>}
  {results.slice(current*size,(current+1)*size).map(event=>{
   const entry=sceneById.get(event.sceneId);
   return <article className="trace-row" key={event.id} data-dialogue-event={event.id}>
    <button onClick={()=>onJump(event.id)}>{entry?.episodeId} · {entry?.title} · {event.id}{event.confidence==='candidate'?' · 待核对候选':''}</button>
    <DialogueRecord p={p} line={event.dialogue!}/>
   </article>;
  })}
  {maxPage>0&&<div className="button-row">
   <button disabled={current===0} onClick={()=>setPage(current-1)}>上一页</button>
   <span>第 {current+1} 页</span>
   <button disabled={current===maxPage} onClick={()=>setPage(current+1)}>下一页</button>
  </div>}
 </>;
}
