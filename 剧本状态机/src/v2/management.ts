import {validateSubjectChanges} from './subjects';
import type {Project,UserAnchor} from './model';
import {copy} from './core';
import {validate} from './engine';
import {compileAction} from './actions';
import {createReview} from './reviews';
import {ReplaySession} from './global-engine';
import {revise} from './series';
export function manage(p:Project,request:any):Project{
 if(request?.authorConfirmed!==true||!request.reason?.trim()||!request.evidence?.trim()||!Array.isArray(request.operations)||!request.operations.length)throw Error('管理变更需要明确作者确认、理由、出处与 operations；候选仍用 propose/preview');
 const n=copy(p),at=new Date().toISOString();
 for(const op of request.operations){
  if(op.op==='storyTitle'){if(typeof op.title!=='string'||!op.title.trim())throw Error('全剧标题不能为空');n.story.title=op.title.trim();}
  else if(op.op==='addEpisode'){if(n.story.episodes.some(e=>e.id===op.episode.id))throw Error('集 ID 已存在');n.story.episodes.push(copy(op.episode));}
  else if(op.op==='updateEpisode'){
   const episode=n.story.episodes.find(e=>e.id===op.episodeId);
   if(!episode||!op.changes||!Object.keys(op.changes).length||Object.keys(op.changes).some(k=>!['title','sourceStatus','currentSourceId'].includes(k))||Object.values(op.changes).some(v=>typeof v!=='string'||!v.trim()))throw Error('修改集信息需要有效集 ID 和非空标题、来源说明或来源 ID');
   if(op.changes.currentSourceId&&!n.story.sources.some(s=>s.id===op.changes.currentSourceId))throw Error('新的当前来源必须先登记');
   Object.assign(episode,copy(op.changes));
  }
  else if(op.op==='retireDraftScene'){
   const scene=n.story.scenes.find(s=>s.id===op.sceneId&&s.episodeId===op.episodeId);
   if(!scene||n.story.scenes.filter(s=>s.episodeId===op.episodeId).length<2)throw Error('退役规划段前须在同一集登记替代场次');
   const events=n.story.events.filter(e=>e.sceneId===scene.id);
   if(!events.length||events.some(e=>e.confidence!=='candidate'||e.effects.length||e.authorConfirmation?.confirmed))throw Error('只能退役无生效状态的规划候选场次');
   const ids=new Set(events.map(e=>e.id));
   const references=(record:{eventId?:string;eventIds?:string[]})=>[...(record.eventIds||[]),...(record.eventId?[record.eventId]:[])];
   if(n.story.events.some(e=>!ids.has(e.id)&&[...(e.after||[]),...(e.temporal?.after||[]),...(e.temporal?.simultaneous||[]),...(e.openLoops||[]).map(loop=>loop.closedBy)].some(id=>id&&ids.has(id)))||
      (n.story.userAnchors||[]).some(a=>ids.has(a.eventId))||
      (n.story.coverage||[]).some(c=>c.primaryUnits.some(u=>u.eventIds.some(id=>ids.has(id))))||
      (n.story.reviews||[]).some(r=>r.eventIds.some(id=>ids.has(id)))||
      n.story.constraints.some(c=>[...(c.eventIds||[]),...(c.sequence||[])].some(id=>ids.has(id)))||
      n.story.manualFindings.some(f=>references(f).some(id=>ids.has(id))&&references(f).some(id=>!ids.has(id)))||
      n.creative[scene.id]||n.metrics.some(m=>m.sceneId===scene.id)||
      n.view.sceneId===scene.id||n.view.bookmark?.sceneId===scene.id)throw Error('规划候选仍被其他内容引用，请先核对');
   n.story.manualFindings=n.story.manualFindings.filter(f=>!references(f).some(id=>ids.has(id)));
   n.story.events=n.story.events.filter(e=>!ids.has(e.id));
   n.story.scenes=n.story.scenes.filter(s=>s.id!==scene.id);
  }
  else if(op.op==='retireEvents'){
   // 作者明确删除已登记事件：节点历史由存储层记录删除版本，旧来源保留；只删除指定集内且无外部引用的事件。
   const ids=new Set<string>(Array.isArray(op.eventIds)?op.eventIds.filter((id:unknown)=>typeof id==='string'&&id):[]);
   if(!op.episodeId||!ids.size)throw Error('作者删除事件需要集 ID 与事件 ID 列表');
   const sceneIds=new Set(n.story.scenes.filter(s=>s.episodeId===op.episodeId).map(s=>s.id));
   const targets=n.story.events.filter(e=>ids.has(e.id));
   if(targets.length!==ids.size||targets.some(e=>!sceneIds.has(e.sceneId)))throw Error('删除的事件须全部存在且属于指定集');
   const references=(record:{eventId?:string;eventIds?:string[]})=>[...(record.eventIds||[]),...(record.eventId?[record.eventId]:[])];
   const outside=n.story.events.filter(e=>!ids.has(e.id));
   if(outside.some(e=>[...(e.after||[]),...(e.temporal?.after||[]),...(e.temporal?.simultaneous||[]),...(e.openLoops||[]).map(loop=>loop.closedBy),...(e.editTiming?.dialogueSpan||[]),e.editTiming?.alignTo].some(id=>id&&ids.has(id)))||
      (n.story.userAnchors||[]).some(a=>ids.has(a.eventId))||
      (n.story.coverage||[]).some(c=>c.primaryUnits.some(u=>u.eventIds.some(id=>ids.has(id))))||
      (n.story.reviews||[]).some(r=>r.eventIds.some(id=>ids.has(id)))||
      n.story.constraints.some(c=>[...(c.eventIds||[]),...(c.sequence||[])].some(id=>ids.has(id)))||
      n.story.manualFindings.some(f=>references(f).some(id=>ids.has(id))&&references(f).some(id=>!ids.has(id))))throw Error('待删除事件仍被其他内容引用，请先核对');
   n.story.manualFindings=n.story.manualFindings.filter(f=>!references(f).some(id=>ids.has(id)));
   n.story.events=outside;
   const entityIds=new Set<string>(Array.isArray(op.entityIds)?op.entityIds:[]);
   for(const entityId of entityIds){
    const used=n.story.events.some(e=>[...e.participants,...(e.subjectIds||[]),...e.conditions.map(c=>c.entityId),...e.effects.map(f=>f.entityId),e.dialogue?.speakerId,...(e.dialogue?.addresseeIds||[]),...(e.dialogue?.heardByIds||[]),e.audience?.entityId].includes(entityId))||
     (n.story.userAnchors||[]).some(a=>a.entityId===entityId)||(n.story.initialFacts||[]).some(f=>f.entityId===entityId)||
     n.story.relations.some(r=>r.from===entityId||r.to===entityId)||JSON.stringify(n.story.constraints).includes('"'+entityId+'"');
    if(used||!n.story.entities.some(e=>e.id===entityId))throw Error('对象不存在或仍被引用，不能随事件删除：'+entityId);
   }
   n.story.entities=n.story.entities.filter(e=>!entityIds.has(e.id));
  }
  else if(op.op==='updateScene'){
   const scene=n.story.scenes.find(s=>s.id===op.sceneId);
   if(!scene||!op.changes||!Object.keys(op.changes).length||Object.keys(op.changes).some(k=>!['title','timeRelation'].includes(k))||Object.values(op.changes).some(v=>typeof v!=='string'||!v.trim()))throw Error('修改场次需要有效场次 ID 和非空标题或时间关系');
   Object.assign(scene,copy(op.changes));
  }
  else if(op.op==='assignScene'){const s=n.story.scenes.find(s=>s.id===op.sceneId);if(!s)throw Error('场次不存在');s.episodeId=op.episodeId;}
  else if(op.op==='coverage'){const s=n.story.scenes.find(s=>s.id===op.sceneId);if(!s)throw Error('场次不存在');s.registration={status:op.status,reason:request.reason};}
  else if(op.op==='sceneTiming'){const s=n.story.scenes.find(s=>s.id===op.sceneId);if(!s)throw Error('场次不存在');if(op.timing===null)delete s.editDuration;else if(op.timing)s.editDuration=copy(op.timing);else throw Error('请填写场次时长或用 null 清除');}
  else if(op.op==='addSource'){if(!op.source?.id||n.story.sources.some(s=>s.id===op.source.id))throw Error('来源 ID 已存在或无效');n.story.sources.push(copy(op.source));}
  else if(op.op==='addSourceCoverage'){n.story.coverage=[...(n.story.coverage||[]),copy(op.coverage)];}
  else if(op.op==='addRelation'){if(!op.relation?.from||!op.relation?.to||!op.relation?.type)throw Error('关系缺少对象或类型');if(!n.story.relations.some(r=>r.from===op.relation.from&&r.to===op.relation.to&&r.type===op.relation.type))n.story.relations.push(copy(op.relation));}
  else if(op.op==='addFinding'){if(!op.finding?.id||n.story.manualFindings.some(f=>f.id===op.finding.id))throw Error('人工核查 ID 已存在或无效');n.story.manualFindings.push(copy(op.finding));}
  else if(op.op==='updateFinding'){const f=n.story.manualFindings.find(f=>f.id===op.id);if(!f||!op.changes||Object.keys(op.changes).some(k=>!['title','detail'].includes(k))||Object.values(op.changes).some(v=>typeof v!=='string'||!v.trim()))throw Error('人工问题修正需要有效 ID 与非空标题或详情');Object.assign(f,copy(op.changes));if(op.status){if(!['open','resolved'].includes(op.status)||!op.statusReason?.trim())throw Error('问题状态变更需要明确状态和理由');n.story.triage[f.id]={status:op.status,reason:op.statusReason+'；出处：'+request.evidence};}}
  else if(op.op==='addScene'){if(n.story.scenes.some(s=>s.id===op.scene.id))throw Error('场次 ID 已存在');n.story.scenes.push({...copy(op.scene),registration:{status:'unreviewed',reason:'新场次未确认标注覆盖'}});}
  else if(op.op==='entity'){const old=n.story.entities.findIndex(e=>e.id===op.entity.id);if(old<0)n.story.entities.push(copy(op.entity));else n.story.entities[old]=copy(op.entity);}
  else if(op.op==='rule'){const old=n.story.constraints.findIndex(e=>e.id===op.rule.id);if(old<0)n.story.constraints.push(copy(op.rule));else n.story.constraints[old]=copy(op.rule);}
  else if(op.op==='addEvent'){if(!op.event?.id||n.story.events.some(e=>e.id===op.event.id))throw Error('新增事件须有唯一 ID');n.story.events.push(copy(op.event));}
  else if(op.op==='event'){const e=n.story.events.find(e=>e.id===op.eventId);if(!e)throw Error('事件不存在');const allowed=['title','eventType','dialogue','audience','editTiming','openLoops','subjectIds','subjectStatus','sceneId','order','participants','conditions','effects','layer','anchor','after','storyTime','notes','temporal'];if(!op.changes||Object.keys(op.changes).some(k=>!allowed.includes(k)))throw Error('事件变更含未开放字段');Object.assign(e,copy(op.changes));for(const key of ['audience','editTiming'] as const)if(op.changes[key]===null)delete e[key];}
  else if(op.op==='addAnchor'){const a:UserAnchor={...copy(op.anchor),active:true,createdAt:at,reason:request.reason,manuscript:{status:'pending'},history:[{action:'created',at,reason:request.reason+'；出处：'+request.evidence}]};n.story.userAnchors!.push(a);}
  else if(['revokeAnchor','restoreAnchor'].includes(op.op)){const a=n.story.userAnchors!.find(a=>a.id===op.id);if(!a)throw Error('锚定不存在');a.active=op.op==='restoreAnchor';a.history.push({action:a.active?'restored':'revoked',at,reason:request.reason+'；出处：'+request.evidence});}
  else if(op.op==='action'){const e=n.story.events.find(e=>e.id===op.eventId);if(!e)throw Error('事件不存在');Object.assign(e,compileAction(n,op.spec,e.anchor));}
  else if(op.op==='review'){const session=new ReplaySession();session.update(n);const result=session.result({eventId:op.eventId});n.story.reviews=[...(n.story.reviews||[]),createReview(n,[op.eventId],result,'author',op.verdict,request.reason)];}
  else if(op.op==='resolveCandidate'){
   const e=n.story.events.find(e=>e.id===op.eventId),q=n.story.manualFindings.find(q=>q.id===op.findingId);
   if(!e||e.confidence!=='candidate'||!q||!q.eventIds?.includes(e.id)||!op.decision?.trim())throw Error('候选处理需要关联的候选事件、人工问题和具体理由');
   e.confidence='annotated';e.layer='作者授权的核对决定';e.authorConfirmation={confirmed:true,reason:op.decision+'；出处：'+request.evidence};e.notes=(e.notes||'')+'\n核对决定：'+op.decision+'；出处：'+request.evidence;
   n.story.triage[q.id]={status:'resolved',reason:op.decision+'；出处：'+request.evidence};
   for(const c of n.story.coverage||[])for(const u of c.primaryUnits)if(u.eventIds.includes(e.id)){
    const unresolved=u.eventIds.some(id=>n.story.events.find(x=>x.id===id)?.confidence==='candidate');
    if(!unresolved){u.status=op.sourcePending?'needs-review':'registered';u.note=op.sourcePending?'作者已选定口径，原稿冲突仍待同步；原句和历史保留。':'待核对事项已记录作者授权决定；原句及历史保留。';}
   }
  }
  else if(op.op==='timePolicy'){if(!['partial-order','presentation-assumption'].includes(op.value))throw Error('未知时间政策');n.story.timePolicy=op.value;}
  else throw Error('不支持的管理操作：'+op.op);
 }
 const errors=[...validate(n),...validateSubjectChanges(p,n)];if(errors.length)throw Error(errors.join('\n'));return revise(p,n,request.reason+'；出处：'+request.evidence);
}
