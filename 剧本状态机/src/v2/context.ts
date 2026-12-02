import type {Project,Anchor,Result} from './model';
import {contextPack,run} from './engine';

// A deterministic reading format. Facts are not summarized or promoted; only
// repeated source anchors are interned and JSON whitespace is removed.
export function contextExport(p:Project,sceneId:string,computed?:Result){
 const result=computed||run(p),full=contextPack(p,sceneId,result),anchors:{id:string;anchor:Anchor}[]=[],anchorIds=new Map<string,string>();
 const intern=(value:any):any=>{
  if(Array.isArray(value))return value.map(intern);
  if(!value||typeof value!=='object')return value;
  if(typeof value.sourceId==='string'&&Number.isInteger(value.start)&&Number.isInteger(value.end)&&typeof value.quote==='string'){
   const key=JSON.stringify([value.sourceId,value.start,value.end,value.quote]);let id=anchorIds.get(key);
   if(!id){id='证据'+String(anchors.length+1).padStart(2,'0');anchorIds.set(key,id);anchors.push({id,anchor:{...value}})}
   return {$evidence:id};
  }
  return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,intern(v)]));
 };
 const sceneEvents=p.story.events.filter(e=>e.sceneId===sceneId),sceneIds=new Set(sceneEvents.map(e=>e.id));
 const upstream=new Map<string,any>(),findingById=new Map(result.findings.map(f=>[f.id,f]));
 const todo=[...full.findings.flatMap(f=>f.blockedBy||[]),...Object.values(full.enteringState).flatMap(f=>f.blockedBy)];
 while(todo.length){const id=todo.pop()!;if(upstream.has(id))continue;const f=findingById.get(id);if(!f||sceneIds.has(f.eventId))continue;upstream.set(id,f);todo.push(...f.blockedBy||[]);}
 const originIds=new Set([...Object.values(full.enteringState).flatMap(f=>f.evidence),...Array.from(upstream.values()).map(f=>f.eventId)]);
 const raw={...full,events:full.events.map(e=>{const origin=sceneEvents.find(x=>x.id===e.id)!;return {...e,confidence:origin.confidence,origin:origin.origin||'manual',sourceNeedsReview:!!origin.sourceNeedsReview,temporal:origin.temporal||{after:origin.after||[],simultaneous:[]},storyTime:origin.storyTime}}),upstreamFindings:Array.from(upstream.values()),stateOrigins:p.story.events.filter(e=>originIds.has(e.id)&&!sceneIds.has(e.id)).map(e=>({id:e.id,title:e.title,layer:e.layer,confidence:e.confidence,source:e.anchor}))};
 const normalized=intern(raw),used=JSON.stringify(raw),entities=p.story.entities.filter(e=>used.includes(JSON.stringify(e.id))),sources=p.story.sources.filter(s=>anchors.some(a=>a.anchor.sourceId===s.id)).map(s=>({id:s.id,name:s.name,sha256:s.sha256,valid:result.sourceChecks.find(c=>c.id===s.id)?.valid??false}));
 const sections:string[]=[`# ${p.story.title} / ${full.scene?.title||sceneId}`,`这是本场范围的核查资料，不是全剧事实索引。保留未知、受阻和候选；未覆盖内容不能据此判定不存在。\n${result.executionNote}\n${full.notice}`,'## 对象 ID 对照',entities.map(e=>`${e.id}=${e.name}（${e.type}）`).join('；'),'## 来源版本',...sources.map(s=>JSON.stringify(s)),'## 创作意图',JSON.stringify(normalized.creative),'## 进入状态','每行格式：对象::字段 | status（known 已知 / unknown 未知 / conflict 冲突） | value | evidence | blockedBy | 来源 provenance | 核查 assessment | claimed（仅在有重申时出现）。null 不是 false。'];
 for(const [k,f] of Object.entries(normalized.enteringState) as [string,any][])sections.push(`${k} | ${f.status} | ${JSON.stringify(f.value)} | ${JSON.stringify(f.evidence)} | ${JSON.stringify(f.blockedBy)} | ${JSON.stringify(f.provenance)} | ${JSON.stringify(f.assessment)}${Object.hasOwn(f,'claimed')?' | '+JSON.stringify(f.claimed):''}`);
 for(const [field,title] of [['userAnchors','作者锚定与历史（不补写原稿）'],['rules','相关规则'],['recentEvents','近期事件'],['stateOrigins','进入状态的来源事件'],['events','本场事件'],['findings','本场核查问题'],['upstreamFindings','实际依赖的前置问题']])sections.push('## '+title,...normalized[field].map((record:any)=>JSON.stringify(record)));
 sections.push('## 原句证据（相同片段只列一次）');
 for(const {id,anchor} of anchors)sections.push(`### ${id} · ${anchor.sourceId} · L${anchor.start}–${anchor.end}`,anchor.quote);
 return {text:sections.join('\n\n'),characters:Array.from(sections.join('\n\n')).length,jsonCharacters:Array.from(JSON.stringify(full,null,2)).length,normalized,evidence:anchors,entities,sources};
}
