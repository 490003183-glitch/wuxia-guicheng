import type {Project,Fact,Finding,Value} from './model';
export const fields:Record<string,string>={relativePlacement:'相对摆放位置',directLocation:'直接放置处',owner:'所有者',stowed:'已收起',hands:'双手任务',rightWrist:'右腕状态',rightKnee:'右膝状态',locked:'锁定',drivingConnection:'驾驶连接',loadBearingConnection:'承重连接',powerConnection:'供能连接',location:'位置',attachedTo:'夹持连接',support:'承重支撑',powered:'有效供能',toolHeld:'手持工具',active:'活动 / 开机',supportHands:'支撑占手数',posture:'姿态',conscious:'意识',breathing:'呼吸',masked:'蒙面',holder:'持有人',open:'开放',connected:'接口连接',driverConnected:'驾驶连接',loadBearing:'承重',loadLocked:'承重锁止',intact:'完整',blackSeconds:'全黑秒数',emergencyHoursMax:'应急最长小时',debrisNearby:'附近残骸',shockwaveRestriction:'冲击波受限条件',limbAssignment:'肢体分工',firstCutoffVerified:'首次断供成立',networkVoice:'网络文字配音',billboardTime:'大屏呈现时间',cuttingContinuity:'切割承接',aidGripVerified:'援手承接',tacticViable:'牵制成立',landingRelativeToCore:'相对核心舱落点',upperStable:'上身稳定',moving:'移动中',costume:'服装',atDoor:'在门边',stored:'已收起',investigating:'追查中',discussionAllowed:'允许讨论',billboardsInvaded:'大屏已入侵',lighting:'照明','capability:shockwave':'冲击波能力',rightHand:'右手',leftHand:'左手'};
export const name=(p:Project,id:string)=>p.story.entities.find(e=>e.id===id)?.name||id;
export const fieldLabel=(p:Project,f:string)=>fields[f]||(f.startsWith('awareness:')?'认知 · '+name(p,f.slice(10)):f.startsWith('awarenessMethod:')?'获知途径 · '+name(p,f.slice(16)):f.startsWith('knows:')?'知道 · '+({totem:'图腾对应',broadcast:'广播声明'}[f.slice(6)]||name(p,f.slice(6))):f);
export const labels:Record<string,string>={known:'已知',unknown:'未知 / 未交代',conflict:'明确冲突',affected:'受前置影响',review:'人工审阅'};
export const valueLabel=(p:Project,v:Value):string=>v===true?'是':v===false?'否':v==null?'未知':typeof v==='string'?({none:'无',heard:'听说',suspected:'怀疑',believed:'相信',confirmed:'已确认',unresolved:'尚未获知 / 未定',seen:'亲眼看到',told:'被告知',document:'文件',inferred:'推断'}[v]||name(p,v)):JSON.stringify(v);
export const factLabel=(p:Project,f:Fact)=>f.status==='known'?valueLabel(p,f.value):labels[f.status]+(f.claimed!==undefined?'（重申 '+valueLabel(p,f.claimed)+'）':'');
export function findingStatus(fs:Finding[],fallback='known'){return fs.some(f=>f.kind==='conflict')?'conflict':fs.some(f=>f.kind==='unknown')?'unknown':fs.some(f=>f.kind==='affected')?'affected':fs.some(f=>f.kind==='review')?'review':fallback}
export const parseValue=(p:Project,s:string):Value=>{if(s==='是')return true;if(s==='否')return false;if(s==='未知')return null;const en=p.story.entities.find(e=>e.name===s);if(en)return en.id;try{return JSON.parse(s)}catch{return s}};

export function findingDetail(p:Project,text:string):string{
 const words:Record<string,string>={...fields,...Object.fromEntries(p.story.entities.map(e=>[e.id,e.name])),true:'是',false:'否',null:'未知值'};
 return text.replace(/\b[A-Za-z_][A-Za-z0-9_:.-]*\b/g,word=>words[word]||word);
}

export const provenanceLabel=(f:Fact)=>({evidence:'已有依据',derived:'程序推演',anchor:'用户锚定',unresolved:'暂无依据'}[f.provenance?.kind||'unresolved']);
export const assessmentLabel=(f:Fact)=>({compatible:'相容',pending:'待定',conflict:'与依据冲突'}[f.assessment?.status||(f.status==='known'?'compatible':f.status==='conflict'?'conflict':'pending')]);

export function evidenceLabel(p:Project,id:string):string{
 if(id.startsWith('@anchor:')){const a=p.story.userAnchors?.find(a=>a.id===id.slice(8));return a?`${a.eventId} 用户锚定（${a.reason}）`:'用户锚定引用待复核';}
 const e=p.story.events.find(e=>e.id===id);return e?`${id} · ${e.layer}`:id;
}
