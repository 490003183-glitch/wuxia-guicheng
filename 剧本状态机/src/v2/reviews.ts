import type {Project,Result} from './model';
import {sha256,read} from './core';
import {accesses,rulesIndex} from './dependencies';
export interface ReviewReceipt{id:string;eventIds:string[];reviewer:'author'|'ai';verdict:'compatible'|'needs-review';reason:string;createdAt:string;signature:string;revoked?:boolean;history?:{at:string;reason:string;action:string}[]}
export function reviewSignature(p:Project,eventIds:string[],r:Result){
 if(!eventIds.length)throw Error('请选择审阅事件');const rules=rulesIndex(p.story),evidenceEvents=new Set(eventIds),sourceIds=new Set<string>();
 const payload=eventIds.map(id=>{const e=p.story.events.find(e=>e.id===id),s=r.snapshots.find(s=>s.eventId===id);if(!e||!s)throw Error('当前审阅范围尚未完成核查');if(e.anchor)sourceIds.add(e.anchor.sourceId);const cs=rules(id),keys=accesses(e,cs).reads;const inputs=[...keys].sort().map(k=>{const [entityId,...parts]=k.split('::'),f=read(s.before,entityId,parts.join('::'));for(const origin of f.evidence)if(!origin.startsWith('@anchor:'))evidenceEvents.add(origin);return [k,f]});return {event:e,rules:cs,inputs,anchors:s.anchorApplications||[]};});
 for(const e of p.story.events)if(evidenceEvents.has(e.id)&&e.anchor)sourceIds.add(e.anchor.sourceId);
 return sha256(JSON.stringify({payload,sources:p.story.sources.filter(s=>sourceIds.has(s.id)).map(s=>[s.id,s.sha256,sha256(s.text)]),relations:p.story.relations}));
}
export function reviewStatus(p:Project,receipt:ReviewReceipt,r:Result){if(receipt.revoked)return 'revoked';try{return reviewSignature(p,receipt.eventIds,r)===receipt.signature?'current':'stale'}catch{return 'pending'}}
export function createReview(p:Project,eventIds:string[],r:Result,reviewer:'author'|'ai',verdict:'compatible'|'needs-review',reason:string):ReviewReceipt{if(!reason.trim())throw Error('审阅需要理由');if(!['author','ai'].includes(reviewer)||!['compatible','needs-review'].includes(verdict))throw Error('审阅类型无效');const signature=reviewSignature(p,eventIds,r),at=new Date().toISOString();return {id:'REVIEW_'+sha256(at+signature).slice(0,16),eventIds:[...eventIds],reviewer,verdict,reason,createdAt:at,signature,history:[{at,reason,action:'created'}]};}
