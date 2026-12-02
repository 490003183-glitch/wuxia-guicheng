import type {Project,StoryEvent,Entity} from './model';
/** Stable subjects are separately recorded; participants and affected objects are not inferred as actors. */
export function subjectLabel(entity:Entity):string {
 return entity.name.replace(/^(模拟中的|童年回忆中的)/,'').replace(/（[^）]*）$/,'').trim();
}
export function subjectErrors(p:Project,e:StoryEvent):string[] {
 const problems:string[]=[],ids=e.subjectIds,status=e.subjectStatus;
 if(!Array.isArray(ids)||ids.some(x=>typeof x!=='string'||!x.trim())||new Set(ids).size!==ids.length)return [e.id+' 事件主体须为不重复的对象 ID 列表（未知填空列表）'];
 if(status!=='known'&&status!=='unknown')return [e.id+' 必须明确主体状态：known 或 unknown'];
 if(status==='unknown'){
  if(e.confidence!=='candidate')problems.push(e.id+' 主体未知只能保存为待核对候选，不能成为已确认事件');
  if(ids.length)problems.push(e.id+' 主体未知时不能填已知主体 ID');
  if(!/待核对主体[：:]\s*\S+/.test(e.title))problems.push(e.id+' 主体未知的候选标题须以“待核对主体：具体内容”标注');
  return problems;
 }
 if(!ids.length)return [e.id+' 已知主体不能为空，请填写稳定对象 ID'];
 const entities=new Map(p.story.entities.map(x=>[x.id,x]));
 for(const id of ids){
  const subject=entities.get(id);
  if(!e.participants.includes(id))problems.push(e.id+' 主体 '+id+' 必须同时登记为参与对象');
  if(!subject){problems.push(e.id+' 事件主体 ID 不存在：'+id);continue;}
  const label=subjectLabel(subject);
  if(!label||!e.title.includes(label))problems.push(e.id+' 标题须包含主体名称“'+label+'”（'+id+'）');
 }
 let description=e.title;for(const id of ids){const entity=entities.get(id);if(entity)description=description.split(subjectLabel(entity)).join('');}
 if(description.replace(/[\s\p{P}\p{S}]/gu,'').length<2)problems.push(e.id+' 标题除主体名称外还须说明动作或结果');
 return problems;
}
/** Only material edits require upgrading legacy nodes. View, ordering and source staleness flags do not alter subject. */
export function validateSubjectChanges(before:Project|null,after:Project):string[]{
 const old=new Map((before?.story.events||[]).map(e=>[e.id,e])), errors:string[]=[];
 const content=(e:StoryEvent)=>{const {order,sourceNeedsReview,editTiming,openLoops,...rest}=e;return JSON.stringify(rest)};
 for(const event of after.story.events){
  const previous=old.get(event.id);
  if(!previous||content(previous)!==content(event))errors.push(...subjectErrors(after,event));
  else if(event.subjectIds!==undefined||event.subjectStatus!==undefined)errors.push(...subjectErrors(after,event));
 }
 return errors;
}
