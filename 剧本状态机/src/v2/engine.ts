import {subjectErrors} from './subjects';
import {temporalUncertainty} from './dependencies';
import {upgradeSeries,validateSeries} from './series';
import type {Project,Story,Result,CanvasView,Metric} from './model';
import {copy,runCore,validateCore,sha256,parseScript} from './core';
import {temporalPlan} from './temporal';
import {annotateResult} from './provenance';
export {audienceIds,timelineEventType,planEditTimeline,queryLoops,visibleEvent} from './edit-timeline';
export {copy,sha256,parseScript,read,key,condition,OPS,EFFECTS} from './core';
export const defaultView=(story:Story):CanvasView=>({sceneId:story.scenes.find(s=>s.id==='SC08')?.id||story.scenes[0]?.id||'',basis:'presentation',expanded:[],offsets:{},selected:'',viewport:{x:70,y:150,zoom:.85},showCausal:false});
export function migrate(input:any):Project{
 if(input?.schemaVersion===4)return copy(input);
 if(input?.schemaVersion===3)return upgradeSeries(input);
 if(input?.schemaVersion===2){const next=copy(input);next.schemaVersion=3;next.story.userAnchors=next.story.userAnchors||[];next.migration={...next.migration,from:2};return upgradeSeries(next);}
 if(input?.schemaVersion!==1)throw Error('不支持的项目版本');const errs=validateCore(input);if(errs.length)throw Error(errs.join('\n'));
 const {schemaVersion,layout,...story}=copy(input);
 return upgradeSeries({schemaVersion:3,story:{...story,userAnchors:story.userAnchors||[]},view:defaultView(story),creative:{},metrics:[],migration:{from:1,legacyLayout:layout}});
}
export function validate(input:any):string[]{
 try{
 if(input?.schemaVersion===1)return validateCore(input);
 if(![2,3,4].includes(input?.schemaVersion))return ['不支持的项目版本，仅支持 1、2、3 或 4'];
 const errors=validateCore({...input.story,schemaVersion:1,layout:{}}),v=input.view;if(input.schemaVersion===4)errors.push(...validateSeries(input));
 if(!v||!Array.isArray(v.expanded)||v.expanded.some(id=>typeof id!=='string')||!v.offsets||Object.values(v.offsets).some(n=>typeof n!=='number'||!Number.isFinite(n)))errors.push('画布展开状态或纵向偏移无效');
 const viewport=v?.viewport;if(!viewport||![viewport.x,viewport.y,viewport.zoom].every(Number.isFinite)||viewport.zoom<.02||viewport.zoom>2.5)errors.push('视口坐标 / 缩放无效');
 if(v?.scope!==undefined&&!['scene','episode'].includes(v.scope))errors.push('画布范围无效');
 if(!['presentation','story'].includes(v?.basis))errors.push('时间坐标方式无效');
 if(v?.timeline!==undefined&&!['edit','tree'].includes(v.timeline))errors.push('画布时间线模式无效');
 if(v?.editView&&(![v.editView.zoom,v.editView.scrollX,v.editView.position].every(Number.isFinite)||
    v.editView.zoom<.015||v.editView.zoom>8||v.editView.scrollX<0||v.editView.position<0))errors.push('剪辑时间线视图无效');
 if(v?.editView?.scrollY!==undefined&&(!Number.isFinite(v.editView.scrollY)||v.editView.scrollY<0))errors.push('剪辑时间线纵向位置无效');
 if(v?.editView?.hidden!==undefined&&(!Array.isArray(v.editView.hidden)||
    v.editView.hidden.some(type=>!['fact','dialogue','audience'].includes(type))))errors.push('剪辑时间线轨道显示状态无效');
 if(v?.panels&&(['navigation','inspector','issues'].some(k=>typeof v.panels[k]!=='boolean')))errors.push('面板显示状态无效');
 if(v?.sceneId&&!input.story.scenes.some(s=>s.id===v.sceneId))errors.push('画布引用不存在的场次');
 if(!input.creative||typeof input.creative!=='object'||!Array.isArray(input.metrics))errors.push('创作内容或使用记录无效');
 for(const m of input.metrics||[])if(![m.tokens,m.reworkRounds,m.maintenanceMinutes,m.missedIssues].every(x=>Number.isFinite(x)&&x>=0))errors.push('使用记录必须是非负数值');
 for(const review of input.story.reviews||[]){if(!review||typeof review.id!=='string'||!Array.isArray(review.eventIds)||review.eventIds.some(id=>!input.story.events.some(e=>e.id===id))||!['author','ai'].includes(review.reviewer)||!['compatible','needs-review'].includes(review.verdict)||!review.reason?.trim()||typeof review.signature!=='string')errors.push('审阅记录无效');}
 for(const e of input.story.events){if(e.subjectIds!==undefined||e.subjectStatus!==undefined)errors.push(...subjectErrors(input,e));if(e.authorConfirmation?.confirmed&&!e.authorConfirmation.reason?.trim())errors.push(e.id+' 作者确认需要记录依据');if(e.temporal&&(!Array.isArray(e.temporal.after)||!Array.isArray(e.temporal.simultaneous)))errors.push(e.id+' 时间关系须为列表');if(e.origin==='ai'&&e.confidence!=='candidate'&&!e.authorConfirmation?.confirmed)errors.push(e.id+' AI 候选未经作者确认');}
 if(!errors.length){const plan=temporalPlan(input.story.events);errors.push(...plan.errors);const anchored=new Set();for(const a of input.story.userAnchors||[])if(a.active){const k=plan.groupFor(a.eventId)+'::'+a.entityId+'::'+a.field;if(anchored.has(k))errors.push('同时组内同一字段存在多个有效锚定');anchored.add(k);}}
 return errors;
 }catch(err){return ['项目结构无效：'+err.message];}
}
export function run(input:any):Result{return execute(input,[]);}
// Isolated what-if calculation: candidate facts remain candidates in the input
// and returned events. Only the private replay copy executes the selected IDs.
export function simulateCandidates(input:any,eventIds:string[]):Result{
 const p=migrate(input);
 if(!eventIds.length||eventIds.some(id=>!p.story.events.some(e=>e.id===id&&e.confidence==='candidate')))throw Error('预演仅接受明确选定的候选事件');
 const r=execute(p,eventIds);
 return {...r,simulation:{eventIds:[...eventIds],notice:'假设候选成立时的结果；不是作者确认，未写入有效项目。'}};
}
function execute(input:any,hypotheses:string[]):Result{
 const errors=validate(input);if(errors.length)return {errors,events:[],snapshots:[],findings:[],manual:[],state:{},sourceChecks:[]};
 const p=migrate(input),story=copy(p.story),plan=temporalPlan(story.events);
 if(plan.errors.length)return {errors:plan.errors,events:[],snapshots:[],findings:[],manual:[],state:{},sourceChecks:[]};
 let order=0;const events=plan.ordered.flatMap(group=>plan.groups.get(group)!.sort((a,b)=>a.order-b.order).map(e=>({...e,order:++order,_simGroup:group,confidence:hypotheses.includes(e.id)?'annotated':e.origin==='ai'&&!e.authorConfirmation?.confirmed?'candidate':e.confidence})));
 const result=runCore({...story,schemaVersion:1,layout:{},events},{uncertain:temporalUncertainty(story,plan)}) as Result;
 result.events=story.events;
 result.executionNote=p.story.timePolicy==='partial-order'?'明确时间关系优先；同字段存在未定顺序时保留未知。呈现序号不等于故事时间。':'沿用呈现顺序工作假设；尚未登记的故事先后不是确定结论。';
 return annotateResult(p,result);
}
export function contextPack(p:Project,sceneId:string,r:Result=run(p)){
 const events=p.story.events.filter(e=>e.sceneId===sceneId).sort((a,b)=>a.order-b.order),ids=new Set(events.map(e=>e.id)),entities=new Set(events.flatMap(e=>[...e.participants,...e.conditions.map(c=>c.entityId),...e.effects.map(f=>f.entityId),...(p.story.userAnchors||[]).filter(a=>a.active&&a.eventId===e.id).map(a=>a.entityId)]));
 const rules=p.story.constraints.filter(c=>!c.eventIds?.length||c.eventIds.some(id=>ids.has(id)));for(const c of rules)for(const x of [...c.when||[],...c.checks||[],...(c.duration?[c.duration]:[])])entities.add(x.entityId);
 const plan=temporalPlan(p.story.events),ordered=plan.ordered.flatMap(g=>[...plan.groups.get(g)!].sort((a,b)=>a.order-b.order)),first=ordered.find(e=>ids.has(e.id)),enter=r.snapshots.find(s=>s.eventId===first?.id)?.before||{},relevantState=Object.fromEntries(Object.entries(enter).filter(([k])=>entities.has(k.split('::')[0])));
 const firstIndex=first?ordered.findIndex(e=>e.id===first.id):0,recent=ordered.slice(0,firstIndex).filter(e=>plan.groupFor(e.id)!==plan.groupFor(first!.id)).slice(-3);

 return {schemaVersion:1,kind:'scene-context',project:p.story.title,scene:p.story.scenes.find(s=>s.id===sceneId),creative:p.creative[sceneId]||{},enteringState:relevantState,enteringEventId:first?.id,rules,recentEvents:recent.map(e=>({id:e.id,title:e.title,effects:e.effects})),userAnchors:(p.story.userAnchors||[]).filter(a=>ids.has(a.eventId)||Object.values(relevantState).some(f=>f.provenance?.anchorIds.includes(a.id))),events:events.map(e=>({id:e.id,title:e.title,...(e.eventType==='dialogue'?{eventType:e.eventType,dialogue:e.dialogue}:{}),subjectIds:e.subjectIds||[],subjectStatus:e.subjectStatus||'legacy-unregistered',conditions:e.conditions,effects:e.effects,layer:e.layer,confirmation:e.authorConfirmation,source:e.anchor})),findings:[...r.findings,...r.manual].filter(f=>ids.has(f.eventId)||(f.eventIds||[]).some(id=>ids.has(id))),notice:'候选不等于作者确认；核查相容不等于作品定稿。未使用外部 AI，也未预设成本节省比例。'};
}
export function changedImpact(before:Project,after:Project){
 return impactFromResults(before,after,run(before),run(after));
}
export function impactFromResults(before:Project,after:Project,a:Result,b:Result){
 const anchorChanged=new Set([...(before.story.userAnchors||[]),...(after.story.userAnchors||[])].filter(a=>JSON.stringify(a)!==JSON.stringify((before.story.userAnchors||[]).find(x=>x.id===a.id))||JSON.stringify(a)!==JSON.stringify((after.story.userAnchors||[]).find(x=>x.id===a.id))).map(a=>a.eventId));
 const changed=after.story.events.filter(e=>anchorChanged.has(e.id)||JSON.stringify(e)!==JSON.stringify(before.story.events.find(x=>x.id===e.id))).map(e=>e.id);
 const affected=after.story.events.filter(e=>{
  const oldShot=a.snapshots.find(s=>s.eventId===e.id),newShot=b.snapshots.find(s=>s.eventId===e.id);if(!oldShot||!newShot)return true;
  const reads=new Set(e.conditions.map(c=>c.entityId+'::'+c.field));
  for(const f of e.effects){if(f.op==='assert'||f.op==='move')reads.add(f.entityId+'::'+f.field);if(f.op==='move')reads.add(f.entityId+'::'+(f.bindingField||'attachedTo'));}
  for(const c of after.story.constraints){if(c.eventIds?.length&&!c.eventIds.includes(e.id))continue;for(const x of [...(c.when||[]),...(c.checks||[])])reads.add(x.entityId+'::'+x.field);if(c.duration)reads.add(c.duration.entityId+'::'+c.duration.field);}
  const outputs=new Set(e.effects.map(f=>f.entityId+'::'+f.field));
  return [...reads].some(k=>JSON.stringify(oldShot.before[k])!==JSON.stringify(newShot.before[k]))||[...outputs].some(k=>JSON.stringify(oldShot.after[k])!==JSON.stringify(newShot.after[k]))||JSON.stringify(a.findings.filter(f=>f.eventId===e.id))!==JSON.stringify(b.findings.filter(f=>f.eventId===e.id));
 }).map(e=>e.id);
 return {changed,affected:affected.filter(id=>!changed.includes(id))};
}
