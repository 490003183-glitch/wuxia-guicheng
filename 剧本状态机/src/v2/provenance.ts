import type {Project,Result,State,Fact,Provenance,Assessment} from './model';
import {anchorSourcePending} from './anchors';
// Metadata is derived after replay: it never changes the effective facts or
// feeds a UI interpretation back into the rules engine.
export function createFactAnnotator(p:Project,r:Result){
 const events=new Map(p.story.events.map(e=>[e.id,e])),shots=new Map(r.snapshots.map(s=>[s.eventId,s])),anchors=new Map((p.story.userAnchors||[]).map(a=>[a.id,a]));
 const bad=new Set(r.sourceChecks.filter(s=>!s.valid).map(s=>s.id)),cache=new Map<string,Provenance>(),visiting=new Set<string>();
 const findingIndex=new Map<string,typeof r.findings>();for(const f of r.findings)if(f.entityId&&f.field&&f.kind!=='review'){const k=f.eventId+'|'+f.entityId+'::'+f.field;findingIndex.set(k,[...(findingIndex.get(k)||[]),f]);}
 const sourcePending=new Map([...anchors].map(([id,a])=>[id,anchorSourcePending(p.story,a,bad)]));
 const unique=(xs:string[])=>[...new Set(xs)];
 function resolve(f:Fact,k:string):Provenance{
  const cacheKey=k+'|'+JSON.stringify(f.evidence);if(cache.has(cacheKey))return cache.get(cacheKey)!;
  if(visiting.has(cacheKey))return {kind:'unresolved',anchorIds:[],eventIds:[]};visiting.add(cacheKey);
  const directAnchors=f.evidence.filter(id=>id.startsWith('@anchor:')).map(id=>id.slice(8)).filter(id=>anchors.has(id));
  const eventIds=f.evidence.filter(id=>events.has(id));let kind:Provenance['kind']=directAnchors.length?'anchor':f.evidence.length?'evidence':'unresolved',anchorIds=[...directAnchors];
  for(const id of eventIds){const e=events.get(id)!,s=shots.get(id),fx=e.effects.find(x=>x.entityId+'::'+x.field===k);
   const evidenceAvailable=!!e.anchor||!!fx?.reason?.trim()||!!e.authorConfirmation?.confirmed;
   const derived=fx?.basis==='derived'||!fx||fx.basis!=='evidence'&&((fx.dependsOn?.length||0)>0||['推断','创作方案'].includes(e.layer)||!evidenceAvailable);
   if(derived)kind='derived';
   const inputs=(fx?.dependsOn||[]).map(i=>e.conditions[i]).filter(Boolean).map(c=>c.entityId+'::'+c.field);
   if(fx?.op==='assert'||fx?.op==='move')inputs.push(k);
   if(fx?.op==='move')inputs.push(fx.entityId+'::'+(fx.bindingField||'attachedTo'));
   if(!fx)for(const x of e.effects.filter(x=>x.op==='move'))inputs.push(x.entityId+'::'+(x.bindingField||'attachedTo'));
   for(const input of inputs){const previous=s?.before[input];if(previous)anchorIds.push(...resolve(previous,input).anchorIds);}
  }
  if(f.evidence.length>1&&eventIds.length)kind='derived';
  const value={kind,anchorIds:unique(anchorIds),eventIds:unique(eventIds)};cache.set(cacheKey,value);visiting.delete(cacheKey);return value;
 }
 function decorate(state:State,eventId:string){for(const [k,f] of Object.entries(state)){
  const provenance=resolve(f,k),fieldFindings=findingIndex.get(eventId+'|'+k)||[];
  const status:Assessment['status']=f.status==='conflict'||fieldFindings.some(x=>x.kind==='conflict')?'conflict':f.status==='unknown'||fieldFindings.some(x=>['unknown','affected'].includes(x.kind))?'pending':'compatible';
  f.provenance=provenance;f.assessment={status,findingIds:unique([...f.blockedBy,...fieldFindings.map(x=>x.id)]),sourcePending:provenance.anchorIds.some(id=>sourcePending.get(id))};
 }}
 return decorate;
}
export function annotateResult(p:Project,r:Result):Result{const decorate=createFactAnnotator(p,r);for(const s of r.snapshots){decorate(s.before,s.eventId);decorate(s.after,s.eventId);}decorate(r.state,r.snapshots.at(-1)?.eventId||'');return r;}
