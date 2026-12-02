import type {Project,Snapshot,Result,StoryEvent} from './model';
import {read,sha256} from './core';
import {rulesIndex,accesses} from './dependencies';
const grams=(s:string)=>{const t=s.toLowerCase().replace(/\s+/g,'');return [...new Set([...t.matchAll(/[a-z0-9_-]{2,}/g)].map(m=>m[0]).concat(Array.from({length:Math.max(0,t.length-1)},(_,i)=>t.slice(i,i+2))))]};
export function searchPassages(p:Project,query:string,limit=8){
 const terms=grams(query);if(!terms.length)return [];const passages:any[]=[];
 for(const source of p.story.sources){const lines=source.text.split('\n');let start=0,buffer:string[]=[];const flush=()=>{if(buffer.join('').trim()){const text=buffer.join('\n'),tokens=grams(text);passages.push({sourceId:source.id,start:start+1,end:start+buffer.length,quote:text,tokens});}buffer=[];};for(let i=0;i<lines.length;i++){if(!buffer.length)start=i;buffer.push(lines[i]);if(!lines[i].trim()||buffer.join('').length>=350)flush();}flush();}
 const df=new Map(terms.map(t=>[t,passages.reduce((n,x)=>n+Number(x.tokens.includes(t)),0)])),avg=passages.reduce((n,x)=>n+x.tokens.length,0)/(passages.length||1);
 return passages.map(({tokens,...a})=>({...a,score:terms.reduce((n,t)=>n+(tokens.includes(t)?Math.log(1+(passages.length-df.get(t)!+.5)/(df.get(t)!+.5))*2.2/(1+1.2*(.25+.75*tokens.length/(avg||1))):0),0)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,limit);
}
export function questionPack(p:Project,query:string,targetEventIds:string[],result:Result,snapshot:(id:string)=>Snapshot,budget=12000){
 if(!Number.isFinite(budget)||budget<1)throw Error('字符预算必须为正数');
 if(!query.trim())throw Error('请填写要核查的问题');if(!targetEventIds.length)throw Error('需明确问题对应事件');
 const eventMap=new Map(p.story.events.map(e=>[e.id,e])),ruleFor=rulesIndex(p.story),required=new Set<string>(),queue=[...targetEventIds],facts:any[]=[],rules=new Map(),sources=new Map(),anchors=new Map();
 const source=(a:any)=>{if(!a)return;const s=p.story.sources.find(s=>s.id===a.sourceId);sources.set(JSON.stringify([a.sourceId,a.start,a.end]),{...a,sourceSHA256:s?.sha256,currentSHA256:s?sha256(s.text):null});};
 while(queue.length){const id=queue.pop()!;if(required.has(id))continue;const e=eventMap.get(id);if(!e)throw Error('问题引用不存在事件：'+id);required.add(id);source(e.anchor);const shot=snapshot(id),cs=ruleFor(id);for(const c of cs){rules.set(c.id,c);for(const claim of c.claims||[])source(claim.anchor);}
  const keys=accesses(e,cs).reads;for(const k of keys){const sep=k.indexOf('::'),f=read(shot.before,k.slice(0,sep),k.slice(sep+2));facts.push({eventId:id,field:k,fact:f});for(const origin of f.evidence){if(eventMap.has(origin))queue.push(origin);if(origin.startsWith('@anchor:')){const a=p.story.userAnchors?.find(a=>a.id===origin.slice(8));if(a){anchors.set(a.id,a);source(a.manuscript.anchor);}}}for(const block of f.blockedBy){const finding=result.findings.find(x=>x.id===block);if(finding)queue.push(finding.eventId);}}
  for(const a of shot.anchorApplications||[]){const data=p.story.userAnchors?.find(x=>x.id===a.anchorId);if(data){anchors.set(data.id,data);source(data.manuscript.anchor);}}
 }
 const entities=p.story.entities.map(e=>{const aliases=(e.aliases||[]).filter(x=>typeof x==='string') as string[];return {...e,score:(query.includes(e.name)?3:0)+aliases.reduce((n,a)=>n+(query.includes(a)?2:0),0)+(targetEventIds.some(id=>eventMap.get(id)?.participants.includes(e.id))?10:0)}}).filter(e=>e.score>0).sort((a,b)=>b.score-a.score);
 const seeds=new Set(entities.slice(0,8).map(e=>e.id)),matched=new Set(seeds);for(const rel of p.story.relations)if(seeds.has(rel.from)||seeds.has(rel.to)){matched.add(rel.from);matched.add(rel.to);}
 const mandatory={targetEventIds,events:[...required].map(id=>eventMap.get(id)),enteringFacts:facts,rules:[...rules.values()],anchors:[...anchors.values()],findings:[...result.findings,...result.manual].filter(f=>required.has(f.eventId)),evidence:[...sources.values()]};
 const mandatoryCharacters=Array.from(JSON.stringify(mandatory)).length,optional:any[]=[];let left=Math.max(0,budget-mandatoryCharacters);
 for(const passage of searchPassages(p,query,30)){if([...sources.values()].some((a:any)=>a.sourceId===passage.sourceId&&passage.start>=a.start&&passage.end<=a.end))continue;const size=Array.from(JSON.stringify(passage)).length;if(size<=left){optional.push(passage);left-=size;}if(optional.length>=8)break;}
 const pack={kind:'question-context',version:1,projectId:p.projectId,query,budgetUnit:'Unicode characters, NOT tokens',budget,mandatoryCharacters,overBudget:mandatoryCharacters>budget,notice:mandatoryCharacters>budget?'必要证据超过预算，已完整保留；可缩小问题范围。':'必要依赖不按词法分数裁掉；补充检索不是已确认事实。',mandatory,relatedEntities:p.story.entities.filter(e=>matched.has(e.id)),optionalPassages:optional};
 return {...pack,text:`问题：${query}\n${pack.notice}\n\n必要事实、规则与原句：\n${JSON.stringify(mandatory,null,2)}\n\n可选检索片段（待判相关性）：\n${JSON.stringify(optional,null,2)}`};
}
