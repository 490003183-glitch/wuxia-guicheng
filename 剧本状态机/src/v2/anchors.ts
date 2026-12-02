import type {UserAnchor,Story,Fact,AnchorApplication} from './model';
export function validateUserAnchors(story:any):string[]{
 const errors:string[]=[],ids=new Set<string>(),active=new Set<string>();
 if(story.userAnchors===undefined)return errors;
 if(!Array.isArray(story.userAnchors))return ['用户锚定必须为列表'];
 if(story.userAnchors.length>4000)return ['用户锚定超过 4000 项上限'];
 for(const a of story.userAnchors){
  if(!a||typeof a!=='object'){errors.push('用户锚定不是对象');continue;}
  if(typeof a.id!=='string'||!a.id||a.id.length>100||ids.has(a.id))errors.push('锚定 ID 无效或重复');ids.add(a.id);
  if(!story.events.some(e=>e.id===a.eventId))errors.push(a.id+' 锚定事件不存在');
  if(!story.entities.some(e=>e.id===a.entityId))errors.push(a.id+' 锚定对象不存在');
  if(typeof a.field!=='string'||!a.field.trim()||a.field.length>200)errors.push(a.id+' 锚定字段无效');
  if(!Object.hasOwn(a,'value'))errors.push(a.id+' 必须指定锚定值，未知用 null');
  if(typeof a.reason!=='string'||!a.reason.trim())errors.push(a.id+' 锚定需要作者理由');
  if(typeof a.active!=='boolean'||typeof a.createdAt!=='string'||!Number.isFinite(Date.parse(a.createdAt)))errors.push(a.id+' 锚定启用状态或日期无效');
  if(!Array.isArray(a.history)||!a.history.length||a.history.some(h=>!h||!['created','revoked','restored','source-matched'].includes(h.action)||typeof h.reason!=='string'||!h.reason.trim()||!Number.isFinite(Date.parse(h.at))))errors.push(a.id+' 锚定历史无效');
  if(!a.manuscript||!['pending','matched'].includes(a.manuscript.status))errors.push(a.id+' 原稿同步状态无效');
  if(a.manuscript?.status==='matched'){
   const x=a.manuscript.anchor,s=story.sources.find(s=>s.id===x?.sourceId);
   if(!s||!Number.isInteger(x?.start)||!Number.isInteger(x?.end)||x.start<1||x.end<x.start||x.end>s.text.split('\n').length||typeof x.quote!=='string')errors.push(a.id+' 原稿已核对需要有效原句锚点');
  }
  if(a.active){const k=a.eventId+'::'+a.entityId+'::'+a.field;if(active.has(k))errors.push(a.id+' 同一事件同一字段存在多个有效锚定');active.add(k);}
 }
 return errors;
}
export function currentSourceForEvent(story:Story,eventId:string):string|undefined{
 const event=story.events.find(e=>e.id===eventId),scene=story.scenes.find(s=>s.id===event?.sceneId),episode=story.episodes?.find(e=>e.id===scene?.episodeId);
 return episode?.currentSourceId||((story.episodes?.length||1)===1?story.currentSourceId:undefined);
}
export function anchorSourcePending(story:Story,a:UserAnchor,badSources:Set<string>):boolean{
 const x=a.manuscript.anchor,s=story.sources.find(s=>s.id===x?.sourceId),e=story.events.find(e=>e.id===a.eventId);
 return a.manuscript.status!=='matched'||!x||!s||badSources.has(x.sourceId)||!!e?.sourceNeedsReview||!!currentSourceForEvent(story,a.eventId)&&currentSourceForEvent(story,a.eventId)!==x.sourceId||s.text.split('\n').slice(x.start-1,x.end).join('\n')!==x.quote;
}
export function anchorFact(a:UserAnchor):Fact{return {status:a.value===null?'unknown':'known',value:a.value,evidence:['@anchor:'+a.id],blockedBy:[]};}
export function anchorApplication(a:UserAnchor,previous:Fact,pending:boolean):AnchorApplication{
 return {anchorId:a.id,eventId:a.eventId,entityId:a.entityId,field:a.field,previous:JSON.parse(JSON.stringify(previous)),current:anchorFact(a),sourcePending:pending};
}
