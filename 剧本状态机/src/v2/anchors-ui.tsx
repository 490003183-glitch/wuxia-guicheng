import React,{useState} from 'react';
import type {Project,Result,UserAnchor,Fact,StoryEvent} from './model';
import {copy,read} from './engine';
import {fields,name,fieldLabel,valueLabel,factLabel,parseValue,provenanceLabel,assessmentLabel} from './labels';
export function FactBadges({fact}:{fact:Fact}){return <div className="fact-badges"><span>{provenanceLabel(fact)}</span><span className={fact.assessment?.status==='conflict'?'conflict':fact.assessment?.status==='pending'?'unknown':''}>{assessmentLabel(fact)}</span>{fact.assessment?.sourcePending&&<span className="unknown">原稿待同步</span>}</div>}
export function AnchorSummary({p,result,eventId}:{p:Project;result:Result;eventId:string}){
 const applied=result.snapshots.find(s=>s.eventId===eventId)?.anchorApplications||[];
 if(!applied.length)return null;
 return <section className="anchor-summary"><h3>本事件进入前的用户锚定</h3>{applied.map(x=>{const a=p.story.userAnchors?.find(a=>a.id===x.anchorId);return <div key={x.anchorId}><b>{name(p,x.entityId)} · {fieldLabel(p,x.field)}</b><p>此前：{factLabel(p,x.previous)} → 锚定：{valueLabel(p,x.current.value)}</p><small>{a?.reason}<br/>{x.sourcePending?'原稿待同步；不会自动补写过程':'作者已核对原句'}{x.previous.blockedBy.length?'；此前受阻已在此字段隔断':''}</small></div>})}</section>
}
export function AnchorReferences({p,fact,eventId,onJump}:{p:Project;fact:Fact;eventId:string;onJump:(id:string)=>void}){
 const refs=(p.story.userAnchors||[]).filter(a=>fact.provenance?.anchorIds.includes(a.id)&&a.eventId!==eventId);
 if(!refs.length)return null;
 return <section className="anchor-summary"><h3>此状态引用的用户锚定</h3>{refs.map(a=><div key={a.id}><b>{name(p,a.entityId)} · {fieldLabel(p,a.field)}：{valueLabel(p,a.value)}</b><p>{a.reason}</p><button onClick={()=>onJump(a.eventId)}>查看 {a.eventId} 的锚定与历史</button></div>)}</section>;
}
export function AnchorsEditor({p,result,event,entityId,field,onApply}:{p:Project;result:Result;event:StoryEvent;entityId?:string;field?:string;onApply:(p:Project,message:string)=>void}){
 const [eventId,setEvent]=useState(event.id),[entity,setEntity]=useState(entityId||event.participants[0]||p.story.entities[0]?.id||''),[fieldText,setField]=useState(field?fieldLabel(p,field):''),[value,setValue]=useState(''),[reason,setReason]=useState(''),[matched,setMatched]=useState(false),[error,setError]=useState('');
 const target=p.story.events.find(e=>e.id===eventId)!,knownFields=[...new Set([...Object.keys(fields),...p.story.events.flatMap(e=>[...e.conditions,...e.effects].map(f=>f.field)),...(p.story.userAnchors||[]).map(a=>a.field)])],fieldId=knownFields.find(k=>fieldLabel(p,k)===fieldText)||fieldText.trim();
 const entered=result.snapshots.find(s=>s.eventId===eventId)?.before,old=entered&&entity&&fieldId?read(entered,entity,fieldId):null;
 const save=(next:Project,message:string)=>{try{onApply(next,message)}catch(e){setError(e.message)}};
 function create(){setError('');if(!entity||!fieldId||!value.trim()||!reason.trim()){setError('请填写对象、字段、锚定值和作者理由；未知值填“未知”。');return;}
  const next=copy(p),at=new Date().toISOString(),a:UserAnchor={id:'A'+crypto.randomUUID(),eventId,entityId:entity,field:fieldId,value:parseValue(p,value),reason:reason.trim(),active:true,createdAt:at,manuscript:matched&&target.anchor?{status:'matched',anchor:copy(target.anchor)}:{status:'pending'},history:[{action:'created',at,reason:reason.trim()}]};
  next.story.userAnchors=[...(next.story.userAnchors||[]),a];save(next,'已按用户锚定重算；原稿保持原样');
 }
 function toggle(a:UserAnchor){const next=copy(p),item=next.story.userAnchors!.find(x=>x.id===a.id)!;item.active=!item.active;item.history.push({action:item.active?'restored':'revoked',at:new Date().toISOString(),reason:item.active?'作者恢复此锚定':'作者撤销此锚定，恢复按历史事实演算'});save(next,item.active?'已恢复锚定并重算':'已撤销锚定；历史记录保留');}
 function sync(a:UserAnchor){if(!target.anchor)return;const next=copy(p),item=next.story.userAnchors!.find(x=>x.id===a.id)!;item.manuscript={status:'matched',anchor:copy(target.anchor)};item.history.push({action:'source-matched',at:new Date().toISOString(),reason:'作者在界面明确核对本事件原句与锚定一致'});save(next,'已记录作者核对；后续原稿变化会重新提示复核');}
 return <><p className="notice">锚定在指定事件开始前生效，只覆盖一个字段的历史值与受阻原因。后续事件仍可改变它；同时组共享锚定后的进入状态。原稿和其他字段不随锚定改动。</p>
 <div className="form-grid"><label className="span2">生效事件<select id="anchorEvent" value={eventId} onChange={e=>{setEvent(e.target.value);setMatched(false)}}>{p.story.events.map(e=><option key={e.id} value={e.id}>{e.id} · {e.title}</option>)}</select></label><label>对象<select id="anchorEntity" value={entity} onChange={e=>setEntity(e.target.value)}>{p.story.entities.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select></label><label>状态字段<input id="anchorField" list="anchorFields" value={fieldText} onChange={e=>setField(e.target.value)} placeholder="例如：手持工具"/></label><label>锚定值<input id="anchorValue" value={value} onChange={e=>setValue(e.target.value)} placeholder="对象名 / 是 / 否 / 数字 / 未知"/></label><div className="anchor-before">当前进入值：{old?factLabel(p,old):'先选择对象和字段'}</div><label className="span2">作者理由<textarea id="anchorReason" value={reason} onChange={e=>setReason(e.target.value)} placeholder="明确从这里以什么状态继续；不需要编造此前发生的过程。"/></label></div>
 <datalist id="anchorFields">{knownFields.map(k=><option key={k} value={fieldLabel(p,k)}/>)}</datalist>
 {target.anchor&&<label className="checkbox"><input id="anchorMatched" type="checkbox" checked={matched} onChange={e=>setMatched(e.target.checked)}/>我已核对下面原句，与这个锚定一致</label>}
 {target.anchor&&<details className="anchor-source"><summary>核对本事件原句</summary><blockquote>{target.anchor.quote}</blockquote></details>}
 <p className="muted">未勾选核对时标记“原稿待同步”，但锚定仍立即参与计算。已登记的相反正文或约束仍会显示冲突；锚定不等于作品定稿。</p>
 <button className="primary" id="createAnchor" onClick={create}>创建锚定并重算</button>{error&&<p className="modal-error" role="alert" id="anchorError">{error}</p>}
 <h3>本事件锚定与撤销记录</h3>{!(p.story.userAnchors||[]).some(a=>a.eventId===eventId)&&<p className="muted">还没有用户锚定。</p>}
 {(p.story.userAnchors||[]).filter(a=>a.eventId===eventId).map(a=><article className="anchor-record" key={a.id} data-anchor-record={a.id}><b>{name(p,a.entityId)} · {fieldLabel(p,a.field)}：{valueLabel(p,a.value)}</b><span className="anchor-record-state">{a.active?'生效中':'已撤销，保留历史'}</span><p>{a.reason}</p><div className="button-row"><button data-anchor-toggle={a.id} onClick={()=>toggle(a)}>{a.active?'撤销此锚定':'恢复此锚定'}</button>{a.active&&target.anchor&&<button data-anchor-sync={a.id} onClick={()=>sync(a)}>已核对原句一致</button>}</div><details><summary>查看历史</summary>{a.history.map((h,i)=><p key={i}>{h.at} · {h.reason}</p>)}</details></article>)}
 </>;
}
