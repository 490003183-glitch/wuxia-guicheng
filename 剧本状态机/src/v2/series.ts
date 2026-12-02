import type {Project,Result,Story} from './model';
import {copy,sha256} from './core';
export const factHash=(p:Project)=>sha256(JSON.stringify(p.story));
export const ruleHash=(p:Project)=>sha256(JSON.stringify([p.story.constraints,p.story.relations]));
export function upgradeSeries(input:any):Project{
 const p=copy(input),id=p.story.title.match(/EP\s*(\d+)/i)?.[1];
 p.schemaVersion=4;p.story.timePolicy=p.story.timePolicy||'presentation-assumption';p.projectId=p.projectId||'P'+sha256(p.story.title+JSON.stringify(p.story.sources.map(s=>s.sha256))).slice(0,20);
 p.story.episodes=p.story.episodes||[{id:id?'EP'+id:'EP01',title:p.story.title,order:1}];
 for(const s of p.story.scenes){s.episodeId=s.episodeId||p.story.episodes[0].id;s.registration=s.registration||{status:'partial',reason:'旧项目迁移；尚未确认整场标注覆盖完整'};}
 p.revisions=p.revisions||[];return p;
}
export function validateSeries(p:any):string[]{
 const errors:string[]=[];if(!['partial-order','presentation-assumption'].includes(p.story.timePolicy))errors.push('故事时间核查政策无效');if(typeof p.projectId!=='string'||!p.projectId.trim())errors.push('全剧项目需要稳定 projectId');
 if(!Array.isArray(p.story.episodes)||!p.story.episodes.length)return [...errors,'至少登记一集'];
 const ids=new Set(),orders=new Set();for(const e of p.story.episodes){if(!e||typeof e.id!=='string'||!e.id||ids.has(e.id)||typeof e.title!=='string'||!e.title.trim()||!Number.isFinite(e.order)||orders.has(e.order))errors.push('集登记的 ID、名称或呈现序号无效');ids.add(e?.id);orders.add(e?.order);}
 for(const s of p.story.scenes){if(typeof s.title!=='string'||!s.title.trim()||!Number.isFinite(s.order))errors.push(s.id+' 场次名称或呈现序号无效');if(!ids.has(s.episodeId))errors.push(s.id+' 引用未登记集');if(!s.registration||!['unreviewed','partial','reviewed'].includes(s.registration.status)||(s.registration.status==='reviewed'&&!s.registration.reason?.trim()))errors.push(s.id+' 覆盖确认需要明确状态及作者理由');}
 for(const x of [...p.story.events,...p.story.entities])if(x.id.includes(':'))errors.push('事件与对象 ID 不能含冒号，字段名可含冒号：'+x.id);
 if(!Array.isArray(p.revisions))errors.push('修订历史必须为列表');return errors;
}
export function revise(before:Project,next:Project,reason:string):Project{
 if(JSON.stringify(before.story)===JSON.stringify(next.story))return next;
 const p=copy(next),hash=factHash(p),at=new Date().toISOString();p.revisions=[...(before.revisions||[]),{id:'R'+sha256(hash+at).slice(0,20),parent:before.revisions?.at(-1)?.id||null,at,reason,factHash:hash,ruleHash:ruleHash(p)}];return p;
}
export function seriesOverview(p:Project,r?:Result){
 const calculated=!!r&&!r.errors.length&&!!(r.calculation||r.snapshots.length);const eventMap=new Map(p.story.events.map(e=>[e.id,e])),byScene=new Map(p.story.scenes.map(s=>[s.id,s])),counts=new Map<string,any>();
 for(const ep of p.story.episodes)counts.set(ep.id,{...ep,scenes:0,events:0,candidates:0,annotated:0,authorConfirmed:0,sourceBound:0,sourceNeedsReview:0,reviewedScenes:0,checkedEvents:calculated?0:null,problems:calculated?0:null});
 for(const s of p.story.scenes){const c=counts.get(s.episodeId);c.scenes++;if(s.registration?.status==='reviewed')c.reviewedScenes++;}
 for(const e of p.story.events){const c=counts.get(byScene.get(e.sceneId)!.episodeId);c.events++;if(e.confidence==='candidate')c.candidates++;else c.annotated++;if(e.authorConfirmation?.confirmed)c.authorConfirmed++;if(e.anchor)c.sourceBound++;if(e.sourceNeedsReview)c.sourceNeedsReview++;if(calculated&&e.confidence!=='candidate')c.checkedEvents++;}
 for(const f of r?.findings||[]){const e=eventMap.get(f.eventId);if(e)counts.get(byScene.get(e.sceneId)!.episodeId).problems++;}
 return {projectId:p.projectId,title:p.story.title,episodes:[...counts.values()].sort((a,b)=>a.order-b.order),objects:p.story.entities.length,revisions:p.revisions.length,notice:'仅核查已登记事实；原稿已导入、候选、作者确认、覆盖确认与规则核查分别统计，未登记内容不能判通过。'};
}
export function mergeEpisode(base:Project,incoming:Project,options:{id:string;title:string;entityMap:Record<string,string>;reason:string}):Project{
 if(!options.id?.trim()||!options.title?.trim()||!options.reason?.trim()||!/^[\w-]+$/.test(options.id))throw Error('新集需要稳定 ID（英文、数字、下划线）、名称与导入理由');
 if(base.story.episodes.some(e=>e.id===options.id))throw Error('集 ID 已存在');
 if(incoming.story.episodes.length!==1)throw Error('导入一集仅接受单集包；多集项目请整体载入，避免混合所属集');
 const p=copy(base);p.story.timePolicy='partial-order';const prefix=options.id+'__',entityMap=new Map<string,string>(),oldEntities=new Map(p.story.entities.map(e=>[e.id,e]));
 for(const e of incoming.story.entities){const mapped=options.entityMap?.[e.id];if(mapped&&mapped!=='@new'&&!oldEntities.has(mapped))throw Error('对象映射目标不存在：'+mapped);if(!mapped&&oldEntities.has(e.id))throw Error('同 ID 对象必须显式映射，不能按名称自动合并：'+e.id);entityMap.set(e.id,mapped&&mapped!=='@new'?mapped:prefix+e.id);}
 const em=(id:string)=>entityMap.get(id)||id,field=(s:string)=>{for(const prefix of ['knows:','awareness:','awarenessMethod:'])if(s.startsWith(prefix))return prefix+em(s.slice(prefix.length));return s;};
 const val=(v:any):any=>typeof v==='string'?em(v):Array.isArray(v)?v.map(val):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,val(x)])):v;
 const sourceMap=new Map<string,string>();for(const source of incoming.story.sources){const same=p.story.sources.find(x=>x.sha256===source.sha256);if(same&&same.text!==source.text)throw Error('原稿校验值相同但内容不一致');const id=same?same.id:prefix+source.id;sourceMap.set(source.id,id);if(!same)p.story.sources.push({...source,id});}
 const anchor=(a:any)=>a?{...a,sourceId:sourceMap.get(a.sourceId)||prefix+a.sourceId}:a;
 const fact=(f:any)=>({...f,entityId:em(f.entityId),field:field(f.field),value:val(f.value)});
 const eventId=(id:string)=>prefix+id;
 for(const e of incoming.story.entities)if(!options.entityMap?.[e.id]||options.entityMap[e.id]==='@new')p.story.entities.push({...e,id:em(e.id),...(e.parentId?{parentId:em(e.parentId)}:{})});
 const sharedInitial=incoming.story.initialFacts.filter(f=>options.entityMap?.[f.entityId]&&options.entityMap[f.entityId]!=='@new');
 p.story.initialFacts.push(...incoming.story.initialFacts.filter(f=>!options.entityMap?.[f.entityId]||options.entityMap[f.entityId]==='@new').map(fact));
 p.story.baselineNotes=[...(p.story.baselineNotes||[]),...sharedInitial.map(f=>({episodeId:options.id,entityId:em(f.entityId),field:field(f.field),value:val(f.value),reason:'导入包的共享对象初始值仅作待复核记录；不覆盖全剧历史',evidence:f.evidence||''}))];
 let order=Math.max(0,...p.story.events.map(e=>e.order));for(const e of [...incoming.story.events].sort((a,b)=>a.order-b.order))p.story.events.push({...e,id:eventId(e.id),sceneId:prefix+e.sceneId,order:++order,participants:e.participants.map(em),...(e.subjectIds?{subjectIds:e.subjectIds.map(em)}:{}),...(e.dialogue?{dialogue:{...e.dialogue,speakerId:e.dialogue.speakerId===null?null:em(e.dialogue.speakerId),...(e.dialogue.addresseeIds?{addresseeIds:e.dialogue.addresseeIds.map(em)}:{}),...(e.dialogue.heardByIds?{heardByIds:e.dialogue.heardByIds.map(em)}:{})}}:{}),...(e.audience?{audience:{...e.audience,entityId:em(e.audience.entityId)}}:{}),
  ...(e.editTiming?{editTiming:{...e.editTiming,
   ...(e.editTiming.alignTo?{alignTo:eventId(e.editTiming.alignTo)}:{}),
   ...(e.editTiming.dialogueSpan?{dialogueSpan:e.editTiming.dialogueSpan.map(eventId)}:{})}}:{}),
  ...(e.openLoops?{openLoops:e.openLoops.map(loop=>({...loop,...(loop.closedBy?{closedBy:eventId(loop.closedBy)}:{})}))}:{}),
  conditions:e.conditions.map(fact),effects:e.effects.map(fact),anchor:anchor(e.anchor),after:(e.after||[]).map(eventId),...(e.temporal?{temporal:{after:e.temporal.after.map(eventId),simultaneous:e.temporal.simultaneous.map(eventId)}}:{})});
 const sceneOrder=Math.max(0,...p.story.scenes.map(s=>s.order));p.story.scenes.push(...incoming.story.scenes.map((s,i)=>({...s,id:prefix+s.id,episodeId:options.id,order:sceneOrder+i+1})));
 p.story.relations.push(...incoming.story.relations.map(r=>({...r,from:em(r.from),to:em(r.to)})));
 p.story.constraints.push(...incoming.story.constraints.map(c=>({...c,id:prefix+c.id,eventIds:(c.eventIds?.length?c.eventIds:incoming.story.events.map(e=>e.id)).map(eventId),...(c.when?{when:c.when.map(fact)}:{}),...(c.checks?{checks:c.checks.map(fact)}:{}),...(c.duration?{duration:fact(c.duration)}:{}),...(c.sequence?{sequence:c.sequence.map(eventId)}:{}),...(c.claims?{claims:c.claims.map(x=>({...x,value:val(x.value),eventId:x.eventId?eventId(x.eventId):undefined,anchor:anchor(x.anchor)}))}:{})})));
 p.story.manualFindings.push(...incoming.story.manualFindings.map(f=>({...f,id:prefix+f.id,eventIds:(f.eventIds||[]).map(eventId),entityId:f.entityId?em(f.entityId):undefined,anchor:anchor(f.anchor)})));
 p.story.reviews=[...(p.story.reviews||[]),...(incoming.story.reviews||[]).map(r=>({...r,id:prefix+r.id,eventIds:r.eventIds.map(eventId),reason:r.reason+'；导入后身份及来源ID改变，需重新复核'}))];
 p.story.userAnchors!.push(...(incoming.story.userAnchors||[]).map(a=>({...a,id:prefix+a.id,eventId:eventId(a.eventId),entityId:em(a.entityId),field:field(a.field),value:val(a.value),manuscript:{...a.manuscript,anchor:anchor(a.manuscript.anchor)}})));
 const findingId=(id:string)=>{
  if(incoming.story.manualFindings.some(f=>f.id===id))return prefix+id;
  const split=id.indexOf(':');if(split<0)return prefix+id;let code=id.slice(split+1);
  const rule=[...incoming.story.constraints].sort((a,b)=>b.id.length-a.id.length).find(c=>code===c.id||code.startsWith(c.id+'-'));if(rule)code=prefix+code;
  else if(code.startsWith('anchor-source-'))code='anchor-source-'+prefix+code.slice(14);
  else for(const lead of ['simultaneous-unknown-','simultaneous-','time-'])if(code.startsWith(lead)){const k=code.slice(lead.length),sep=k.indexOf('::');if(sep>=0)code=lead+em(k.slice(0,sep))+'::'+field(k.slice(sep+2));break;}
  return eventId(id.slice(0,split))+':'+code;
 };
 for(const [id,record] of Object.entries(incoming.story.triage))p.story.triage[findingId(id)]=copy(record);
 p.metrics.push(...incoming.metrics.map(m=>({...m,id:prefix+m.id,sceneId:prefix+m.sceneId})));
 p.story.baselineNotes.push(...(incoming.story.baselineNotes||[]).map(n=>({...n,episodeId:options.id,...(n.entityId?{entityId:em(n.entityId)}:{}),...(n.field?{field:field(n.field)}:{})})));
 p.story.imports=[...(p.story.imports||[]),{episodeId:options.id,projectId:incoming.projectId,factHash:factHash(incoming),at:new Date().toISOString(),reason:options.reason,revisions:copy(incoming.revisions)}];
 for(const [id,c] of Object.entries(incoming.creative))p.creative[prefix+id]=c;
 p.story.episodes.push({id:options.id,title:options.title,...((incoming.story.episodes[0].currentSourceId||incoming.story.currentSourceId)?{currentSourceId:sourceMap.get((incoming.story.episodes[0].currentSourceId||incoming.story.currentSourceId)!)||prefix+(incoming.story.episodes[0].currentSourceId||incoming.story.currentSourceId)}:{}),order:Math.max(...p.story.episodes.map(e=>e.order))+1});return revise(base,p,options.reason);
}
