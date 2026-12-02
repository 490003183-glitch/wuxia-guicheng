import type {Project,StoryEvent,Anchor,Condition,Effect} from './model';
import {copy} from './core';
export type ActionSpec={type:'transfer'|'place'|'stow'|'power'|'connection'|'knowledge';entityId:string;fromId?:string;toId?:string;connection?:'driving'|'loadBearing'|'clamping'|'power';enabled?:boolean;topicId?:string;level?:'heard'|'suspected'|'believed'|'confirmed';method?:'seen'|'heard'|'told'|'document'|'inferred';reason:string};
export const actionNames={transfer:'转交物品',place:'放下物品',stow:'收起物品',power:'工具开关',connection:'建立 / 解除连接',knowledge:'获得信息'};
export function compileAction(p:Project,spec:ActionSpec,evidence?:Anchor|null){
 if(!spec||!Object.hasOwn(actionNames,spec.type)||!spec.reason?.trim())throw Error('动作模板需要有效类型及依据说明');
 const entity=(id?:string)=>{if(!id||!p.story.entities.some(e=>e.id===id))throw Error('动作引用未登记对象：'+id);return id;};entity(spec.entityId);
 const conditions:Condition[]=[],effects:Effect[]=[],participants=new Set([spec.entityId]);const c=(field:string,value:any)=>{conditions.push({entityId:spec.entityId,field,op:'eq',value,label:'动作进入条件：'+field});};const effect=(field:string,value:any)=>effects.push({entityId:spec.entityId,field,op:'set',value,dependsOn:conditions.map((_,i)=>i),reason:spec.reason,basis:conditions.length?'derived':'evidence'});
 if(['transfer','place','stow'].includes(spec.type)){
  const from=entity(spec.fromId),to=entity(spec.toId);participants.add(from);participants.add(to);if(spec.type==='transfer'&&from===to)throw Error('转交的双方不能相同');c('holder',from);
  if(spec.type==='transfer'){effect('holder',to);effect('directLocation','none');}
  else {effect('holder','none');effect('directLocation',to);if(spec.type==='stow')effect('stowed',true);}
  if(spec.type!=='stow')effect('stowed',false);
 }else if(spec.type==='power'){if(typeof spec.enabled!=='boolean')throw Error('开关需要明确是或否');effect('powered',spec.enabled);}
 else if(spec.type==='connection'){
  const fields={driving:'drivingConnection',loadBearing:'loadBearingConnection',clamping:'attachedTo',power:'powerConnection'};if(!Object.hasOwn(fields,spec.connection||'')||typeof spec.enabled!=='boolean')throw Error('连接需要独立类型及建立/解除状态');
  const to=entity(spec.toId);participants.add(to);if(!spec.enabled)c(fields[spec.connection!],to);effect(fields[spec.connection!],spec.enabled?to:'none');
 }else{
  const topic=entity(spec.topicId);participants.add(topic);if(!['heard','suspected','believed','confirmed'].includes(spec.level||'')||!['seen','heard','told','document','inferred'].includes(spec.method||''))throw Error('认知需明确获知程度与途径');
  if(!evidence)throw Error('认知变化必须绑定正文证据；原句存在不等于语义已证实');const src=p.story.sources.find(x=>x.id===evidence.sourceId);if(!src||src.text.split('\n').slice(evidence.start-1,evidence.end).join('\n')!==evidence.quote)throw Error('认知证据与原句不一致');
  effect('awareness:'+topic,spec.level);effect('awarenessMethod:'+topic,spec.method);
 }
 return {participants:[...participants],conditions,effects,action:{version:1,spec:copy(spec)}};
}
export function applyActionTemplate(p:Project,event:StoryEvent,spec:ActionSpec,anchor?:Anchor|null):StoryEvent{return {...copy(event),...compileAction(p,spec,anchor??event.anchor)};}
