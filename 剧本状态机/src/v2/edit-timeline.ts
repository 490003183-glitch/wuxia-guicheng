import type {AudienceLoop,EditTimeBasis,EventType,Project,Scene,Story,StoryEvent} from './model';

export const trackOrder:EventType[]=['dialogue','fact','audience'];
export const eventTypeLabels:Record<EventType,string>={dialogue:'台词',fact:'事实',audience:'观众知晓'};
export const timeBasisLabels={cut:'实剪',authored:'已指定',estimate:'估计',pending:'待定',recorded:'已有时长依据',dialogue:'随台词'};
const maxSeconds=24*60*60;
const isSeconds=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=maxSeconds;
const isObject=(value:unknown)=>!!value&&typeof value==='object'&&!Array.isArray(value);
const isText=(value:unknown)=>typeof value==='string'&&!!value.trim();
const isBasis=(value:unknown)=>['cut','authored','estimate'].includes(value as string);

export function visibleEvent(e:StoryEvent) {
 return !(e.layer==='作者授权的核对决定'&&e.effects.length===0);
}

export function audienceIds(story:Pick<Story,'entities'>) {
 return new Set(story.entities.filter(e=>e.id==='VIEWER'||e.name==='观众'||e.type==='观众').map(e=>e.id));
}

export function timelineEventType(event:StoryEvent,viewers:ReadonlySet<string>):EventType {
 if(event.eventType)return event.eventType;
 // Legacy standalone viewer records already carry the viewer as their subject.
 if(event.subjectIds?.length===1&&viewers.has(event.subjectIds[0])&&event.effects.length&&
    event.effects.every(effect=>effect.entityId===event.subjectIds![0]))return 'audience';
 return 'fact';
}

export function validateEditorial(story:Story):string[] {
 const errors:string[]=[];
 const events=new Map(story.events.map(event=>[event.id,event]));
 const viewers=audienceIds(story);
 const sections=new Map<string,number>();
 if(story.events.some(event=>event.editTiming?.alignTo||event.editTiming?.dialogueSpan)){
  const episodeOf=new Map(story.scenes.map(scene=>[scene.id,scene.episodeId]));
  const previousByEpisode=new Map<string,string>(),sectionByEpisode=new Map<string,number>();
  for(const event of [...story.events].sort((a,b)=>a.order-b.order)){
   if(!Array.isArray(event.effects)||!visibleEvent(event))continue;
   const episode=episodeOf.get(event.sceneId)||'';
   const previous=previousByEpisode.get(episode)||'';
   let section=sectionByEpisode.get(episode)||0;
   if(previous!==event.sceneId)sectionByEpisode.set(episode,++section);
   previousByEpisode.set(episode,event.sceneId);sections.set(event.id,section);
  }
 }
 for(const scene of story.scenes) {
  const time=scene.editDuration;
  if(time!==undefined&&(!isObject(time)||!isSeconds(time?.seconds)||time.seconds===0||!isBasis(time.basis)||
     (time.note!==undefined&&!isText(time.note))))errors.push(scene.id+' 场次时长须为正秒数并登记来源');
 }
 for(const event of story.events) {
  const {id,audience,editTiming:time,openLoops}=event;
  if(event.eventType==='audience'){
   if(!isObject(audience)||!isText(audience?.reveal)||!viewers.has(audience!.entityId))
    errors.push(id+' 观众知晓事件须登记观众 ID 和本次揭示内容');
   else if(event.subjectIds?.length!==1||event.subjectIds[0]!==audience!.entityId||event.subjectStatus!=='known'||
     !event.participants?.includes(audience!.entityId)||event.effects?.some(effect=>effect.entityId!==audience!.entityId))
    errors.push(id+' 观众知晓事件仅以观众为主体，状态变化限于观众');
  }else if(audience!==undefined)errors.push(id+' 揭示内容须使用观众知晓事件分类');
  if(time!==undefined){
   if(!isObject(time)||!isBasis(time?.basis)||(time.start!==undefined&&!isSeconds(time.start))||
      (time.duration!==undefined&&!isSeconds(time.duration))||(time.note!==undefined&&!isText(time.note))||
      (time.start===undefined&&time.duration===undefined&&time.alignTo===undefined&&time.independent!==true&&time.dialogueSpan===undefined))
    errors.push(id+' 剪辑时间须登记非负秒数或对齐节点及来源');
   if(time?.dialogueSpan!==undefined){
    const linked=time.dialogueSpan;
    if(timelineEventType(event,viewers)!=='fact'||!visibleEvent(event)||time.start!==undefined||time.duration!==undefined||
       recordedDuration(event)!==undefined||!Array.isArray(linked)||
       !linked.length||new Set(linked).size!==linked.length){
     errors.push(id+' 随台词计时仅用于事实事件，须选择不重复的关联台词，并清空手填起止');
    }else if(linked.some(lineId=>{
     const line=events.get(lineId);
     return !line||line.eventType!=='dialogue'||!visibleEvent(line)||line.sceneId!==event.sceneId||sections.get(lineId)!==sections.get(id);
    }))errors.push(id+' 随时长关联的台词须在同场的同一次呈现中');
   }
   if(time?.independent!==undefined&&(time.independent!==true||event.eventType!=='dialogue'||time.alignTo!==undefined))
    errors.push(id+' 独立排布仅用于未指定对齐节点的台词');
   if(time?.alignTo!==undefined){
    const target=events.get(time.alignTo);
    if(!target||target.id===id||target.sceneId!==event.sceneId||!visibleEvent(target)||
       timelineEventType(event,viewers)==='fact'||timelineEventType(target,viewers)!=='fact')
     errors.push(id+' 台词或观众知晓须对齐到同场的事实事件');
    else if(sections.get(target.id)!==sections.get(id))errors.push(id+' 对齐事件须在场次同一次呈现中，交叉剪辑后的片段请单独登记时码');
    else if(target.editTiming?.dialogueSpan?.length&&time.start===undefined)
     errors.push(id+' 随台词生成的事实区间不能反过来决定事件起点，请填写开始秒或取消对齐');
   }
  }
  if(openLoops===undefined)continue;
  if(!Array.isArray(openLoops)||openLoops.length>100){errors.push(id+' 开环须为最多 100 项的列表');continue;}
  const ids=new Set<string>();
  for(const loop of openLoops){
   if(!isObject(loop)||!isText(loop?.id)||ids.has(loop.id)||!isText(loop.question)){
    errors.push(id+' 开环须有不重复的 ID 和观众期待的问题');continue;
   }
   ids.add(loop.id);
   if(loop.closedBy!==undefined){
    const target=events.get(loop.closedBy);
    if(!target||!visibleEvent(target)||target.confidence==='candidate'||target.order<=event.order)
     errors.push(id+' 闭环节点须为呈现顺序更晚的有效事件：'+loop.closedBy);
   }
  }
 }
 return errors.slice(0,40);
}

export function queryLoops(p:Project,filter:{episode?:string;scene?:string;status?:'open'|'closed';event?:string}={}) {
 const events=new Map(p.story.events.map(event=>[event.id,event]));
 const scenes=new Map(p.story.scenes.map(scene=>[scene.id,scene]));
 return p.story.events.flatMap(event=>{
  const episodeId=scenes.get(event.sceneId)?.episodeId;
  if((filter.episode&&filter.episode!==episodeId)||(filter.scene&&filter.scene!==event.sceneId))return [];
  return (event.openLoops||[]).flatMap(loop=>{
   const status=loop.closedBy?'closed':'open';
   if((filter.status&&filter.status!==status)||(filter.event&&![event.id,loop.closedBy].includes(filter.event)))return [];
   const close=loop.closedBy?events.get(loop.closedBy):undefined;
   return [{...loop,status,eventId:event.id,title:event.title,question:loop.question,order:event.order,sceneId:event.sceneId,episodeId,
    closure:close?{eventId:close.id,title:close.title,sceneId:close.sceneId,episodeId:scenes.get(close.sceneId)?.episodeId}:undefined}];
  });
 }).sort((a,b)=>a.order-b.order);
}

export interface Clip {
 event:StoryEvent;
 type:EventType;
 start:number;
 duration:number;
 startBasis:EditTimeBasis|'recorded'|'pending';
 durationBasis:EditTimeBasis|'recorded'|'pending'|'dialogue';
 aligned:boolean;
 sourceAligned?:true;
}
interface Segment {scene:Scene;key:string;start:number;duration:number;overBudget:boolean}
export interface EditTimeline {clips:Clip[];segments:Segment[];duration:number;estimated:boolean;pending:number}

const estimateDialogue=(text:string)=>{
 const words=(text.match(/[A-Za-z0-9]+/g)||[]).length;
 const syllables=(text.match(/[\p{Script=Han}]/gu)||[]).length;
 const other=(text.match(/[\p{L}]/gu)||[]).length-syllables-(text.match(/[A-Za-z]/g)||[]).length;
 const pauses=(text.match(/[，、。；！？…,.!?]/g)||[]).length;
 return Math.max(.5,Math.round((syllables/4+other/8+words/2.6+pauses*.20)*2)/2);
};
const recordedDuration=(event:StoryEvent)=>{
 const effect=event.effects.find(f=>f.field==='blackSeconds'&&f.op==='set'&&isSeconds(f.value)&&f.value>0);
 return event.confidence==='candidate'?undefined:effect?.value as number|undefined;
};

export function planEditTimeline(p:Project):EditTimeline {
 const viewers=audienceIds(p.story);
 const selected=p.story.scenes.find(scene=>scene.id===p.view.sceneId);
 const wholeEpisode=p.view.scope==='episode';
 const scenes=new Map(p.story.scenes.filter(scene=>scene.episodeId===selected?.episodeId).map(scene=>[scene.id,scene]));
 const events=p.story.events.filter(event=>scenes.has(event.sceneId)&&visibleEvent(event)).sort((a,b)=>a.order-b.order);
 const groups:{scene:Scene;events:StoryEvent[]}[]=[];
 for(const event of events){
  if(groups.at(-1)?.scene.id!==event.sceneId)groups.push({scene:scenes.get(event.sceneId)!,events:[]});
  groups.at(-1)!.events.push(event);
 }
 const shown=new Set(groups.map(group=>group.scene.id));
 for(const scene of [...scenes.values()].sort((a,b)=>a.order-b.order)){
  if(shown.has(scene.id))continue;
  const index=groups.findIndex(group=>group.scene.order>scene.order);
  groups.splice(index<0?groups.length:index,0,{scene,events:[]});
 }
 const runs=new Map<string,number>();
 for(const {scene} of groups)runs.set(scene.id,(runs.get(scene.id)||0)+1);
 const used=new Map<string,number>(),clips:Clip[]=[],segments:Segment[]=[];
 let elapsed=0,elapsedProvisional=false;
 for(const {scene,events:section} of groups){
  if(!wholeEpisode&&scene.id!==selected?.id)continue;
  const sectionIds=new Set(section.map(event=>event.id));
  const sceneUsed=used.get(scene.id)||0;
  const remaining=runs.get(scene.id)!-1;
  runs.set(scene.id,remaining);
  const aligned=new Map<string,StoryEvent[]>(),anchors=new Map<string,string>();
  const sourceAligned=new Set<string>(),sourceFacts=new Map<string,StoryEvent[]>();
  const spanLines=new Set(section.flatMap(event=>event.editTiming?.dialogueSpan||[]));
  for(const event of section){
   if(!event.anchor||event.confidence==='candidate'||event.editTiming?.dialogueSpan?.length||
      timelineEventType(event,viewers)!=='fact')continue;
   const matches=sourceFacts.get(event.anchor.sourceId);
   if(matches)matches.push(event);else sourceFacts.set(event.anchor.sourceId,[event]);
  }
  for(const event of section){
   const explicit=event.editTiming?.alignTo;
   const quote=event.anchor,speaker=event.dialogue?.speakerId;
   let id=explicit&&sectionIds.has(explicit)?explicit:undefined;
   if(!explicit&&event.editTiming?.start===undefined&&!event.editTiming?.independent&&!spanLines.has(event.id)&&
      event.eventType==='dialogue'&&event.confidence!=='candidate'&&quote&&speaker){
    const matches=sourceFacts.get(quote.sourceId)?.filter(f=>f.participants.includes(speaker)&&
     f.anchor!.start<=quote.start&&f.anchor!.end>=quote.end);
    if(matches?.length===1){id=matches[0].id;sourceAligned.add(event.id);}
   }
   if(id){
    anchors.set(event.id,id);
    const members=aligned.get(id);
    if(members)members.push(event);else aligned.set(id,[event]);
   }
  }
  const budget=remaining===0&&scene.editDuration?{...scene.editDuration,seconds:Math.max(0,scene.editDuration.seconds-sceneUsed)}:undefined;
  const place=(factor:number)=>{
   let cursor=0;
   const result:Clip[]=[];
   const add=(event:StoryEvent,fallback:number,alignment?:Clip)=>{
    const type=timelineEventType(event,viewers),time=event.editTiming,recorded=recordedDuration(event);
    const followsDialogue=!!time?.dialogueSpan?.length;
    const duration=followsDialogue?0:time?.duration??recorded??(type==='dialogue'?estimateDialogue(event.dialogue?.text||'')*factor:type==='audience'?0:2*factor);
    const durationBasis=followsDialogue?'dialogue':time?.duration!==undefined?time.basis:recorded!==undefined?'recorded':type==='dialogue'?'estimate':'pending';
    const within= time?.start===undefined?fallback:Math.max(0,time.start-sceneUsed);
    const fromSource=sourceAligned.has(event.id);
    const startBasis=time?.start!==undefined?time.basis:fromSource?'estimate':alignment&&alignment.start===fallback?alignment.startBasis:alignment?'estimate':'pending';
    result.push({event,type,start:within,duration,startBasis,durationBasis,aligned:!!alignment,...(fromSource?{sourceAligned:true}:{})});
    cursor=Math.max(cursor,within+duration);
    return within+duration;
   };
   for(const event of section){
    if(anchors.has(event.id))continue;
    const prior=cursor;
    const finish=add(event,prior);
    const anchor=result.at(-1)!,base=anchor.start;
    const laneEnd:Partial<Record<EventType,number>>={};
    for(const member of aligned.get(event.id)||[]){
     const type=timelineEventType(member,viewers);
     const end=add(member,laneEnd[type]??base,anchor);
     laneEnd[type]=type==='audience'?base:Math.max(laneEnd[type]??base,end);
    }
    cursor=Math.max(cursor,finish);
   }
   return {result,cursor};
  };
  let {result,cursor}=place(1);
  if(budget&&cursor){
   const factor=Math.max(.65,Math.min(1.5,budget.seconds/cursor));
   if(Math.abs(factor-1)>.001)({result,cursor}=place(factor));
  }
  if(spanLines.size){
   const byId=new Map(result.map(clip=>[clip.event.id,clip]));
   result=result.map(clip=>{
    const ids=clip.event.editTiming?.dialogueSpan;
    if(!ids?.length)return clip;
    const lines=ids.map(id=>byId.get(id)).filter((line):line is Clip=>!!line);
    const first=lines.reduce<Clip|undefined>((earliest,line)=>!earliest||line.start<earliest.start?line:earliest,undefined);
    if(!first)return clip;
    return {...clip,start:first.start,startBasis:first.startBasis,
     duration:Math.max(...lines.map(line=>line.start+line.duration))-first.start};
   });
  }
  const duration=Math.max(cursor,budget?.seconds||0);
  clips.push(...result.map(clip=>({...clip,start:clip.start+elapsed,
   startBasis:elapsedProvisional&&['cut','authored'].includes(clip.startBasis)?'estimate' as const:clip.startBasis})));
  const overBudget=!!budget&&cursor+sceneUsed>scene.editDuration!.seconds+.01;
  segments.push({scene,key:scene.id+':'+segments.length,start:elapsed,duration,overBudget});
  used.set(scene.id,sceneUsed+duration);
  elapsed+=duration;
  elapsedProvisional||=budget?budget.basis==='estimate'||overBudget:!result.length||
   result.some(c=>['pending','estimate'].includes(c.startBasis)||['pending','estimate'].includes(c.durationBasis));
 }
 const pending=clips.filter(c=>c.startBasis==='pending'||c.durationBasis==='pending').length;
 const estimated=elapsedProvisional||pending>0||clips.some(c=>c.durationBasis==='estimate'||c.startBasis==='estimate');
 return {clips,segments,duration:elapsed,estimated,pending};
}
