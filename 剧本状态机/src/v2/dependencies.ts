import type {Story,StoryEvent} from './model';
import {temporalPlan} from './temporal';
export function rulesIndex(story:Story){const global:any[]=[],byEvent=new Map<string,any[]>();for(const c of story.constraints){if(!c.eventIds?.length)global.push(c);else for(const id of c.eventIds){if(!byEvent.has(id))byEvent.set(id,[]);byEvent.get(id)!.push(c);}}return (id:string)=>[...global,...byEvent.get(id)||[]];}
export function accesses(e:StoryEvent,rules:any[]){
 const reads=new Set(e.conditions.map(c=>c.entityId+'::'+c.field)),writes=new Set(e.effects.map(f=>f.entityId+'::'+f.field));
 for(const f of e.effects){if(['assert','move'].includes(f.op))reads.add(f.entityId+'::'+f.field);if(f.op==='move'){reads.add(f.entityId+'::'+(f.bindingField||'attachedTo'));writes.add(f.entityId+'::'+(f.bindingField||'attachedTo'));}}
 for(const c of rules){for(const x of [...c.when||[],...c.checks||[]])reads.add(x.entityId+'::'+x.field);if(c.duration)reads.add(c.duration.entityId+'::'+c.duration.field);}
 return {reads,writes};
}
export function temporalUncertainty(story:Story,plan:ReturnType<typeof temporalPlan>){
 const output:Record<string,string[]>={};if(story.timePolicy!=='partial-order')return output;
 const rules=rulesIndex(story),used=new Map<string,{groups:string[];writers:Set<string>;events:string[]}>();
 for(const group of plan.ordered)for(const e of plan.groups.get(group)!){const a=accesses(e,rules(e.id));for(const x of story.userAnchors||[])if(x.active&&x.eventId===e.id)a.writes.add(x.entityId+'::'+x.field);for(const k of new Set([...a.reads,...a.writes])){if(!used.has(k))used.set(k,{groups:[],writers:new Set(),events:[]});const u=used.get(k)!;if(u.groups.at(-1)!==group)u.groups.push(group);u.events.push(e.id);if(a.writes.has(k))u.writers.add(group);}}
 function precedes(a:string,b:string){const todo=[b],seen=new Set<string>();while(todo.length){const id=todo.pop()!;if(id===a)return true;if(seen.has(id))continue;seen.add(id);todo.push(...plan.parents.get(id)||[]);}return false;}
 const positions=new Map(plan.ordered.map((id,i)=>[id,i]));
 for(const [k,u] of used){if(!u.writers.size)continue;const writers=u.groups.filter(g=>u.writers.has(g));let uncertain=false;
  for(let i=1;i<writers.length;i++)if(!precedes(writers[i-1],writers[i])){uncertain=true;break;}
  if(!uncertain){let j=0;for(const g of u.groups){while(j<writers.length&&positions.get(writers[j])!<positions.get(g)!)j++;if(u.writers.has(g))continue;if((j>0&&!precedes(writers[j-1],g))||(j<writers.length&&!precedes(g,writers[j]))){uncertain=true;break;}}}
  if(uncertain)for(const id of u.events)(output[id]??=[]).push(k);
 }
 return output;
}
export function attachDownstream(findings:any[],limit=200){const children=new Map<string,any[]>();for(const f of findings)for(const id of f.blockedBy||[]){if(!children.has(id))children.set(id,[]);children.get(id)!.push(f);}for(const f of findings){delete f.affectedTruncated;const todo=[f.id],seen=new Set([f.id]),events=new Set<string>();while(todo.length&&events.size<limit){for(const g of children.get(todo.pop()!)||[])if(!seen.has(g.id)){seen.add(g.id);events.add(g.eventId);todo.push(g.id);if(events.size>=limit)break;}}f.affectedEvents=[...events];if(todo.length)f.affectedTruncated=true;}}
