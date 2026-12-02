import {deadlineCheck} from './deadline';
import type {Project,State,Fact,Result,Snapshot} from './model';
import {migrate,validate} from './engine';
import {copy,sha256,read,runCore} from './core';
import {temporalPlan} from './temporal';
import {accesses,rulesIndex,temporalUncertainty,attachDownstream} from './dependencies';
import {createFactAnnotator} from './provenance';
import {factHash,ruleHash} from './series';
export const ENGINE_VERSION='global-replay-3';
type RecordEntry={id:string;signature:string;input:string;delta:State;shots:Snapshot[];findings:any[]};
const equal=(a:any,b:any)=>JSON.stringify(a)===JSON.stringify(b);
export class ReplaySession{
 project!:Project;records:RecordEntry[]=[];state:State={};checkpoints:{index:number;state:State;facts:string;rules:string}[]=[];stats:any={};
 private loadedCache:any=null;private resultBase!:Result;private decorate!:(state:State,eventId:string)=>void;private eventIndex=new Map<string,number>();private history=new Map<string,{index:number;fact:Fact}[]>();private initial:State={};private byEntity=new Map<string,string[]>();
 update(input:any){
  const start=performance.now(),p=migrate(input),errors=validate(p);if(errors.length)throw Error(errors.join('\n'));
  const plan=temporalPlan(p.story.events),ruleFor=rulesIndex(p.story),uncertain=temporalUncertainty(p.story,plan),sources=new Map(p.story.sources.map(s=>[s.id,s])),sourceInfo=new Map(p.story.sources.map(s=>[s.id,{hash:sha256(s.text),registered:s.sha256}])),bad=[...sourceInfo].filter(([id,x])=>x.hash!==x.registered).map(([id])=>id);
  const sceneEpisode=new Map(p.story.scenes.map(s=>[s.id,s.episodeId])),episodeSource=new Map(p.story.episodes.map(e=>[e.id,e.currentSourceId]));
  const entityIds=new Set(p.story.entities.map(e=>e.id));const sourceMap=new Map(p.story.sources.map(s=>[s.id,s])),allOrder=new Map<string,number>();let n=0;for(const g of plan.ordered)for(const e of [...plan.groups.get(g)!].sort((a,b)=>a.order-b.order))allOrder.set(e.id,n++);
  const hadPrevious=this.project?.projectId===p.projectId,previous=hadPrevious?new Map(this.records.map(r=>[r.id,r])):new Map<string,RecordEntry>(),anchors=new Map<string,any[]>();
  for(const a of p.story.userAnchors||[])if(a.active){const g=plan.groupFor(a.eventId);if(!anchors.has(g))anchors.set(g,[]);anchors.get(g)!.push(a);}
  this.initial={};for(const f of p.story.initialFacts)this.initial[f.entityId+'::'+f.field]={status:f.value==null?'unknown':f.status||'known',value:f.value??null,evidence:[f.evidence||'项目初始条件'],blockedBy:[]};
  let state:State={...this.initial},records:RecordEntry[]=[],checkpoints:typeof this.checkpoints=[];let executed=0,reused=0;const changedEventIds:string[]=[],affectedEventIds:string[]=[];const facts=factHash(p),rulesHash=ruleHash(p);
  const warm=this.loadedCache;this.loadedCache=null;
  if(warm?.facts===facts&&warm?.rules===rulesHash&&warm.state&&Array.isArray(warm.checkpoints)){records=this.records;state=copy(warm.state);checkpoints=copy(warm.checkpoints);reused=records.length;}
  else for(const group of plan.ordered){
   deadlineCheck(start);
   const es=[...plan.groups.get(group)!].sort((a,b)=>a.order-b.order),groupRules=[...new Map(es.flatMap(e=>ruleFor(e.id)).map(c=>[c.id,c])).values()],readKeys=new Set<string>(),writeKeys=new Set<string>();
   for(const e of es){const a=accesses(e,ruleFor(e.id));a.reads.forEach(k=>readKeys.add(k));a.writes.forEach(k=>writeKeys.add(k));for(const f of e.effects)if(f.op==='move'&&f.mode==='whole'){const bound=state[f.entityId+'::'+(f.bindingField||'attachedTo')];if(typeof bound?.value==='string')writeKeys.add(bound.value+'::'+f.field);}}
   for(const a of anchors.get(group)||[]){readKeys.add(a.entityId+'::'+a.field);writeKeys.add(a.entityId+'::'+a.field);}
   // Old values are retained only for touched/read fields, not a full global snapshot per event.
   const selected=[...new Set([...readKeys,...writeKeys])].sort(),entry:State={};for(const k of selected)if(state[k])entry[k]=state[k];
   const signature=JSON.stringify([ENGINE_VERSION,es,groupRules,(anchors.get(group)||[]).map(a=>[a,a.manuscript.anchor?sourceInfo.get(a.manuscript.anchor.sourceId):null]),es.flatMap(e=>e.effects.filter(f=>f.op==='move').map(f=>{const x=state[f.entityId+'::'+(f.bindingField||'attachedTo')]?.value;return [x,entityIds.has(String(x))]})),es.map(e=>[e.id,uncertain[e.id]||[],e.anchor?sourceInfo.get(e.anchor.sourceId):null,episodeSource.get(sceneEpisode.get(e.sceneId)!)||null]),p.story.currentSourceId,es.some(e=>e.effects.some(f=>f.op==='move'))?p.story.relations:null,groupRules.some(c=>c.type==='order')?groupRules.filter(c=>c.type==='order').map(c=>[c.id,(c.sequence||[]).map(id=>allOrder.get(id))]):null]);
   const inputKey=JSON.stringify(entry),old=previous.get(group);let record:RecordEntry;
   if(old&&old.signature===signature&&old.input===inputKey){record=old;reused++;}
   else {
    const run=runCore({...p.story,events:es.map(e=>({...e,_simGroup:group})),constraints:groupRules,userAnchors:anchors.get(group)||[],manualFindings:[]},{prevalidated:true,initialState:entry,badSources:bad,sourceMap,orderIndex:allOrder,skipDownstream:true,uncertain});
    if(run.errors.length)throw Error(run.errors.join('\n'));
    const delta:State={};for(const [k,v] of Object.entries(run.state) as [string,Fact][])if(!equal(entry[k],v))delta[k]=v;
    record={id:group,signature,input:inputKey,delta,shots:run.snapshots,findings:run.findings};executed++;
   }
   if(!old&&hadPrevious)changedEventIds.push(...es.map(e=>e.id));else if(old&&record!==old)(old.signature!==signature?changedEventIds:affectedEventIds).push(...es.map(e=>e.id));records.push(record);Object.assign(state,record.delta);
   if(records.length%256===0){checkpoints.push({index:records.length-1,state:copy(state),facts,rules:rulesHash});if(checkpoints.length>8)checkpoints.shift();}
  }
  deadlineCheck(start);this.project=p;this.records=records;this.state=state;this.checkpoints=checkpoints;this.eventIndex.clear();this.history.clear();this.byEntity.clear();
  const allKeys=new Set(Object.keys(this.initial));records.forEach((r,index)=>{for(const s of r.shots)this.eventIndex.set(s.eventId,index);for(const [k,fact] of Object.entries(r.delta)){allKeys.add(k);if(!this.history.has(k))this.history.set(k,[]);this.history.get(k)!.push({index,fact});}});
  for(const k of allKeys){const id=k.slice(0,k.indexOf('::'));if(!this.byEntity.has(id))this.byEntity.set(id,[]);this.byEntity.get(id)!.push(k);}
  const findings=copy(records.flatMap(r=>r.findings));attachDownstream(findings);
  const snapshots=records.flatMap(r=>r.shots);this.resultBase={errors:[],events:p.story.events,snapshots,findings,manual:p.story.manualFindings.map(q=>({...q,origin:'manual',eventId:q.eventIds?.[0],triage:p.story.triage[q.id]||{status:'open',reason:''}})),state:{},sourceChecks:[...sourceInfo].map(([id,x])=>({id,valid:x.hash===x.registered})),executionNote:p.story.timePolicy==='partial-order'?'明确时间关系优先；同字段存在未定顺序时保留未知。呈现序号不等于故事时间。':'沿用呈现顺序工作假设；尚未登记的故事先后不是确定结论。'};
  // Triage changes never require recalculation, but must update the visible result.
  for(const f of findings)f.triage=p.story.triage[f.id]||{status:'open',reason:''};
  this.decorate=createFactAnnotator(p,this.resultBase);for(const s of snapshots){this.decorate(s.before,s.eventId);this.decorate(s.after,s.eventId);}
  this.stats={changedEventIds:changedEventIds.slice(0,200),affectedEventIds:affectedEventIds.slice(0,200),impactTruncated:changedEventIds.length>200||affectedEventIds.length>200,mode:'field-dependency-replay',groups:records.length,executedGroups:executed,reusedGroups:reused,checkpoints:checkpoints.length,milliseconds:performance.now()-start,factVersion:facts,ruleVersion:rulesHash,engineVersion:ENGINE_VERSION,notice:'扫描事件与依赖索引；仅重新执行输入或定义变化的组。检查点最多保留八个，事实与规则版本改变后重新生成。'};deadlineCheck(start);return this.stats;
 }
 private valueAt(k:string,index:number){const h=this.history.get(k)||[];let l=0,r=h.length;while(l<r){const m=(l+r)>>1;if(h[m].index<=index)l=m+1;else r=m;}return l?h[l-1].fact:this.initial[k];}
 snapshotAt(eventId:string,entityIds?:string[]):Snapshot{
  const index=this.eventIndex.get(eventId);if(index===undefined)throw Error('事件不存在：'+eventId);const shot=this.records[index].shots.find(s=>s.eventId===eventId)!;
  const keys=entityIds?[...new Set(entityIds.flatMap(id=>this.byEntity.get(id)||[]))]:[...this.byEntity.values()].flat();const before:State={},after:State={};
  for(const k of keys){const a=this.valueAt(k,index-1),b=this.valueAt(k,index);if(a)before[k]=copy(a);if(b)after[k]=copy(b);}
  // Entry anchors / simultaneous entry / unknown ordering are event-local overlays.
  for(const [k,v] of Object.entries(shot.before))if(!entityIds||keys.includes(k))before[k]=copy(v);
  this.decorate(before,eventId);this.decorate(after,eventId);return {...copy(shot),before,after};
 }
 result(scope:{sceneId?:string;episodeId?:string;eventId?:string;entityId?:string}={}):Result{
  if(scope.sceneId&&!this.project.story.scenes.some(s=>s.id===scope.sceneId))throw Error('场次不存在');if(scope.eventId&&!this.project.story.events.some(e=>e.id===scope.eventId))throw Error('事件不存在');if(scope.episodeId&&!this.project.story.episodes.some(e=>e.id===scope.episodeId))throw Error('集不存在');const episodeScenes=new Set(this.project.story.scenes.filter(s=>s.episodeId===scope.episodeId).map(s=>s.id));const selected=this.project.story.events.filter(e=>(!scope.episodeId||episodeScenes.has(e.sceneId))&&(!scope.sceneId||e.sceneId===scope.sceneId)&&(!scope.eventId||e.id===scope.eventId)&&(!scope.entityId||[...e.participants,...e.conditions.map(c=>c.entityId),...e.effects.map(f=>f.entityId)].includes(scope.entityId)));
  const entities=new Set(selected.flatMap(e=>[...e.participants,...e.conditions.map(c=>c.entityId),...e.effects.map(f=>f.entityId),...(this.project.story.userAnchors||[]).filter(a=>a.eventId===e.id).map(a=>a.entityId)]));
  const ruleFor=rulesIndex(this.project.story);for(const e of selected)for(const c of ruleFor(e.id))for(const x of [...c.when||[],...c.checks||[],...(c.duration?[c.duration]:[])])entities.add(x.entityId);
  const snapshots=scope.sceneId||scope.episodeId||scope.eventId?selected.map(e=>this.snapshotAt(e.id,[...entities])):[];
  const state:State={};for(const [k,f] of Object.entries(this.state))if((!scope.entityId||k.startsWith(scope.entityId+'::'))&&(!(scope.sceneId||scope.episodeId||scope.eventId)||entities.has(k.slice(0,k.indexOf('::')))))state[k]=copy(f);this.decorate(state,this.records.at(-1)?.shots.at(-1)?.eventId||'');
  return {...this.resultBase,snapshots,state,calculation:this.stats};
 }
 stateAt(eventId:string){const index=this.eventIndex.get(eventId);if(index===undefined)throw Error('事件不存在');const cp=[...this.checkpoints].reverse().find(c=>c.index<=index&&c.facts===this.stats.factVersion&&c.rules===this.stats.ruleVersion);const state=copy(cp?.state||this.initial);for(let i=(cp?.index??-1)+1;i<=index;i++)Object.assign(state,copy(this.records[i].delta));return state;}
 trace(entityId:string,offset=0,limit=100){if(!Number.isInteger(offset)||offset<0||!Number.isInteger(limit)||limit<1||limit>200)throw Error('分页需非负整数 offset 与 1—200 的 limit');if(!this.project.story.entities.some(e=>e.id===entityId))throw Error('对象不存在');const rows:any[]=[];for(const r of this.records)for(const s of r.shots){const fields=Object.entries(r.delta).filter(([k])=>k.startsWith(entityId+'::'));if(fields.length)rows.push({eventId:s.eventId,changes:Object.fromEntries(fields),anchors:s.anchorApplications?.filter(a=>a.entityId===entityId)||[]});}return {entityId,total:rows.length,offset,limit,rows:rows.slice(offset,offset+limit)};}
 exportCache(){const payload={engine:ENGINE_VERSION,projectId:this.project.projectId,facts:this.stats.factVersion,rules:this.stats.ruleVersion,records:this.records,state:this.state,checkpoints:this.checkpoints};return {payload,sha256:sha256(JSON.stringify(payload))};}
 importCache(value:any){if(value?.payload?.engine!==ENGINE_VERSION||value.sha256!==sha256(JSON.stringify(value.payload)))return false;this.project={projectId:value.payload.projectId} as Project;this.records=value.payload.records;this.loadedCache=value.payload;return true;}
}
