import type {Node,Edge} from '@xyflow/react';
import type {Project,Result,Finding,NodeData,StoryEvent} from './model';
import {temporalPlan} from './temporal';
import {read} from './engine';
import {name,fieldLabel,factLabel,findingStatus,evidenceLabel,provenanceLabel,assessmentLabel} from './labels';
export const WIDTH=328,GAP=120,COLUMN=460,INDENT=24;
export const eventNode=(id:string)=>'event:'+id;
// Decisions are audit records linked to real events, not new moments on the story timeline.
export const visibleOnTimeline=(e:StoryEvent)=>!(e.layer==='作者授权的核对决定'&&e.effects.length===0);
export function layoutTree(p:Project,r:Result):{nodes:Node<NodeData>[];edges:Edge[];ranks:Record<string,number>}{
 const scene=p.story.scenes.find(s=>s.id===p.view.sceneId),sceneIds=new Set(p.story.scenes.filter(s=>s.episodeId===scene?.episodeId).map(s=>s.id));
 const events=p.story.events.filter(e=>visibleOnTimeline(e)&&(p.view.scope==='episode'?sceneIds.has(e.sceneId):e.sceneId===p.view.sceneId)).sort((a,b)=>a.order-b.order),expanded=new Set(p.view.expanded),all=[...r.findings,...r.manual],plan=temporalPlan(p.story.events),nodes:Node<NodeData>[]=[],edges:Edge[]=[],ranks:Record<string,number>={};
 const findings=(e:string,en?:string,field?:string)=>all.filter(f=>(f.eventId===e||f.eventIds?.includes(e))&&(!en||f.entityId===en)&&(!field||f.field===field));
 const addEdge=(source:string,target:string,kind:string,label?:string)=>edges.push({id:kind+':'+source+'>'+target,source,target,sourceHandle:kind==='hierarchy'?'bottom':'right',targetHandle:kind==='hierarchy'?'top':'left',type:kind==='hierarchy'?'step':'smoothstep',label,className:'edge-'+kind,style:{stroke:kind==='time'?'var(--edge-time)':kind==='causal'?'var(--affected)':'var(--edge-tree)',strokeWidth:kind==='time'?2:1.4,strokeDasharray:kind==='causal'?'6 5':kind==='uncertain'?'3 7':undefined},zIndex:kind==='causal'?5:0});
 const xMap=new Map<string,number>();let unknown=0;const knownRanks=events.filter(e=>plan.known[plan.groupFor(e.id)]).map(e=>plan.rank[plan.groupFor(e.id)]),maxRank=Math.max(-1,...knownRanks);
 events.forEach((e,i)=>{const group=plan.groupFor(e.id),rank=p.view.basis==='presentation'?i:plan.known[group]?plan.rank[group]:maxRank+1+unknown++;ranks[e.id]=rank;xMap.set(e.id,rank*COLUMN);});
 const laneBottom=new Map<number,number>();
 for(const e of events){
 const x=xMap.get(e.id)!,baseY=Math.max(0,p.view.offsets[eventNode(e.id)]||0,laneBottom.get(x)||0),snapshot=r.snapshots.find(s=>s.eventId===e.id);let y=baseY;
 const add=(id:string,data:NodeData,parent?:string)=>{const node:Node<NodeData>={id,type:'story',data,position:{x:x+data.depth*INDENT,y:y+Math.max(0,p.view.offsets[id]||0)},width:WIDTH,height:data.kind==='event'?108:88,draggable:true,selectable:true};nodes.push(node);y=node.position.y+GAP;if(parent)addEdge(parent,id,'hierarchy');return id;};
 const ef=findings(e.id),root=eventNode(e.id),group=plan.groupFor(e.id),timing=p.view.basis==='story'?(plan.known[group]?(plan.groups.get(group)!.length>1?'明确同时 · ':'明确关系 · '):'时间未定 · '):'呈现 '+e.order+' · ';
 add(root,{kind:'event',title:e.title,subtitle:(p.view.scope==='episode'?(p.story.scenes.find(s=>s.id===e.sceneId)?.title||'场次')+' · ':'')+timing+e.id+(e.eventType==='dialogue'?' · 台词事件':''),eventId:e.id,status:findingStatus(ef),findings:ef,expandable:true,expanded:expanded.has(root),depth:0,detail:e.storyTime||'时间未定'});
 if(expanded.has(root)&&snapshot){
 const entities=[...new Set([...e.participants,...e.conditions.map(c=>c.entityId),...e.effects.map(f=>f.entityId),...(snapshot?.anchorApplications||[]).map(a=>a.entityId)])];
 for(const entityId of entities){const entity='entity:'+e.id+':'+entityId,fs=findings(e.id,entityId),stateFields=[...new Set([...Object.keys(snapshot.after).filter(k=>k.startsWith(entityId+'::')).map(k=>k.slice(entityId.length+2)),...e.conditions.filter(c=>c.entityId===entityId).map(c=>c.field)])],changed=stateFields.filter(f=>snapshot.changes.includes(entityId+'::'+f));
 add(entity,{kind:'entity',title:name(p,entityId),subtitle:`${changed.length} 项变化 · ${stateFields.length} 个字段`,eventId:e.id,entityId,status:findingStatus(fs),findings:fs,expandable:stateFields.length>0,expanded:expanded.has(entity),depth:1},root);
 if(!expanded.has(entity))continue;
 const hands=stateFields.filter(f=>/hand|toolHeld|grip|limb|左手|右手|支撑占手/i.test(f)),regular=stateFields.filter(f=>!hands.includes(f));
 const addField=(field:string,parent:string,depth:number)=>{const id='field:'+e.id+':'+entityId+':'+field,f=read(snapshot.after,entityId,field),ff=findings(e.id,entityId,field),inherited=!snapshot.changes.includes(entityId+'::'+field)&&!snapshot.anchorApplications?.some(a=>a.entityId===entityId&&a.field===field),fallback=f.status==='conflict'?'conflict':f.status==='known'?'known':f.blockedBy.length?'affected':f.status;
 add(id,{kind:'field',title:fieldLabel(p,field)+'：'+factLabel(p,f),subtitle:provenanceLabel(f)+(inherited?' · 继承':''),provenanceLabel:provenanceLabel(f),assessmentLabel:assessmentLabel(f)+(f.assessment?.sourcePending?' · 原稿待同步':''),eventId:e.id,entityId,field,status:f.assessment?.status==='conflict'?'conflict':findingStatus(ff,fallback),findings:ff,expandable:true,expanded:expanded.has(id),depth},parent);
 if(expanded.has(id)){const anchor=e.anchor,userAnchors=(p.story.userAnchors||[]).filter(a=>f.provenance?.anchorIds.includes(a.id)),conditions=e.conditions.filter(c=>c.entityId===entityId&&c.field===field);add('evidence:'+e.id+':'+entityId+':'+field,{kind:'evidence',title:userAnchors.length?'锚定、前提与依据':'原句、前提与依据',subtitle:userAnchors.length?userAnchors.map(a=>a.eventId+' 用户锚定').join(' · '):anchor?'原稿 L'+anchor.start+'–'+anchor.end:'未绑定原句',eventId:e.id,entityId,field,status:findingStatus(ff,fallback),findings:ff,expandable:false,expanded:false,depth:depth+1,detail:conditions.map(c=>c.label||fieldLabel(p,c.field)).join('；')||'证据：'+f.evidence.map(id=>evidenceLabel(p,id)).join('、')},id);}
 };
 regular.filter(f=>f==='location').forEach(f=>addField(f,entity,2));
 if(hands.length){const hand='group:'+e.id+':'+entityId+':hands',hf=fs.filter(f=>f.field&&hands.includes(f.field));add(hand,{kind:'group',title:'手部与支撑状态',subtitle: hands.length+' 个局部字段',eventId:e.id,entityId,status:findingStatus(hf),findings:hf,expandable:true,expanded:expanded.has(hand),depth:2},entity);if(expanded.has(hand))hands.forEach(f=>addField(f,hand,3));}
 regular.filter(f=>f!=='location').forEach(f=>addField(f,entity,2));
 }
 }
 laneBottom.set(x,y+55);
 }
 if(p.view.basis==='presentation'){for(let i=1;i<events.length;i++)addEdge(eventNode(events[i-1].id),eventNode(events[i].id),'time','呈现 →');}
 else for(const e of events)for(const id of e.temporal?.after||e.after||[])if(events.some(x=>x.id===id))addEdge(eventNode(id),eventNode(e.id),'time','明确先后');
 // 状态下一次变化沿横向延续，不因树的展开深度改变时间坐标。
 const fieldNodes=nodes.filter(n=>n.data.kind==='field');for(const n of fieldNodes){const e=events.find(e=>e.id===n.data.eventId)!;const next=[...events].sort((a,b)=>xMap.get(a.id)!-xMap.get(b.id)!).find(other=>xMap.get(other.id)!>xMap.get(e.id)!&&(other.effects.some(f=>f.entityId===n.data.entityId&&f.field===n.data.field)||(p.story.userAnchors||[]).some(a=>a.active&&a.eventId===other.id&&a.entityId===n.data.entityId&&a.field===n.data.field)));if(next){const id='field:'+next.id+':'+n.data.entityId+':'+n.data.field;if(nodes.some(n=>n.id===id)&&xMap.get(next.id)!>xMap.get(e.id)!)addEdge(n.id,id,'time','下次变化');}}
 if(p.view.showCausal){const selected=nodes.find(n=>n.id===p.view.selected)?.data.eventId;const pairs=new Set<string>();for(const f of r.findings){for(const cause of f.blockedBy||[]){const origin=r.findings.find(x=>x.id===cause);if(origin&&origin.eventId!==f.eventId&&(!selected||[origin.eventId,f.eventId].includes(selected))&&events.some(e=>e.id===origin.eventId)&&events.some(e=>e.id===f.eventId))pairs.add(origin.eventId+'|'+f.eventId);}}for(const pair of pairs){const [a,b]=pair.split('|');addEdge(eventNode(a),eventNode(b),'causal','前提影响');}}
 return {nodes,edges,ranks};
}
export function ancestors(id:string):string[]{const [kind,e,en,...rest]=id.split(':'),field=rest.join(':');if(kind==='event')return [];const ids=[eventNode(e)];if(en)ids.push('entity:'+e+':'+en);if((kind==='field'||kind==='evidence')&&/hand|toolHeld|grip|limb|左手|右手|支撑占手/i.test(field||''))ids.push('group:'+e+':'+en+':hands');if(kind==='evidence')ids.push('field:'+e+':'+en+':'+field);return ids;}
