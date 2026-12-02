import {deadlineCheck} from './deadline';
import {dialogueErrors} from './dialogue';
import {validateEditorial} from './edit-timeline';
import {attachDownstream} from './dependencies';
/* 剧本状态机 · 原生、有限规则解释器。无网络、无 eval。 */
import type {State, Fact,AnchorApplication} from './model';
import {validateUserAnchors,anchorSourcePending,anchorApplication} from './anchors';
export const copy=<T>(x:T):T=>JSON.parse(JSON.stringify(x));
export const key=(e:string,f:string):string=>`${e}::${f}`;
const unknown=():Fact=>({status:'unknown',value:null,blockedBy:[],evidence:[]});
export const read=(s:State,e:string,f:string):Fact=>s[key(e,f)]||unknown();
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export const OPS=['eq','neq','gte','lte','in','known'];
export const EFFECTS=['set','assert','unset','move'];
export function sha256(text:string):string{
 const bytes=new TextEncoder().encode(text), n=bytes.length, len=Math.ceil((n+9)/64)*64;
 const b=new Uint8Array(len); b.set(bytes); b[n]=128;
 const dv=new DataView(b.buffer); dv.setUint32(len-8,Math.floor(n/0x20000000));dv.setUint32(len-4,(n*8)>>>0);
 const k:number[]=[],h:number[]=[];let p=2;while(k.length<64){let prime=true;for(let d=2;d*d<=p;d++)if(p%d===0){prime=false;break;}if(prime){if(h.length<8)h.push((Math.sqrt(p)%1*4294967296)|0);k.push((Math.cbrt(p)%1*4294967296)|0);}p++;}
 const rr=(v,n)=>(v>>>n)|(v<<(32-n)),w=new Int32Array(64);
 for(let o=0;o<len;o+=64){for(let i=0;i<16;i++)w[i]=dv.getInt32(o+i*4);for(let i=16;i<64;i++){let a=w[i-15],b=w[i-2];w[i]=(w[i-16]+(rr(a,7)^rr(a,18)^(a>>>3))+w[i-7]+(rr(b,17)^rr(b,19)^(b>>>10)))|0;}
 let [a,b,c,d,e,f,g,z]=h;for(let i=0;i<64;i++){let t=(z+(rr(e,6)^rr(e,11)^rr(e,25))+((e&f)^(~e&g))+k[i]+w[i])|0,u=((rr(a,2)^rr(a,13)^rr(a,22))+((a&b)^(a&c)^(b&c)))|0;z=g;g=f;f=e;e=(d+t)|0;d=c;c=b;b=a;a=(t+u)|0;}[a,b,c,d,e,f,g,z].forEach((v,i)=>h[i]=(h[i]+v)|0);
 }return h.map(v=>(v>>>0).toString(16).padStart(8,'0')).join('');
}
function validateData(p:any):string[]{
 const errors:string[]=[];const fail=m=>{if(errors.length<40)errors.push(m);};
 if(!p||typeof p!=='object'||Array.isArray(p))return ['项目必须是 JSON 对象'];
 function safe(x,depth=0){if(depth>35){fail('数据嵌套过深');return;}if(x&&typeof x==='object')for(const k of Object.keys(x)){if(['__proto__','prototype','constructor'].includes(k))fail('含不允许的属性：'+k);safe(x[k],depth+1);}}safe(p);
 if(p.schemaVersion!==1)fail('不支持的 schemaVersion；当前支持 1');
 if(typeof p.title!=='string'||!p.title.trim())fail('缺少项目名称');
 const sets:Record<string,Set<any>>={};for(const name of ['sources','entities','scenes','events','constraints','manualFindings']){if(!Array.isArray(p[name])){fail(name+' 必须是列表');sets[name]=new Set();continue;}sets[name]=new Set();if(p[name].length>(name==='events'?200000:20000))fail(name+' 超过当前项目上限');for(const x of p[name]){if(!x||typeof x!=='object'){fail(name+' 含无效项');continue;}if(typeof x.id!=='string'||!x.id||x.id.length>100||sets[name].has(x.id))fail(name+' 含空或重复 ID：'+x.id);sets[name].add(x.id);}}
 if(errors.length)return errors;
 errors.push(...validateUserAnchors(p));
 errors.push(...validateEditorial(p));
 if(p.layout){for(const group of Object.values<any>(p.layout)){if(!group||typeof group!=='object'||Array.isArray(group)){fail('图布局须为对象');continue;}for(const point of Object.values<any>(group))if(!point||typeof point!=='object'||Object.keys(point).some(k=>!['x','y'].includes(k))||!Number.isFinite(point.x)||!Number.isFinite(point.y))fail('图布局坐标须为有限数字，仅允许 x/y');}}
 const ref=(name,id,where)=>{if(!sets[name].has(id))fail(where+' 引用了不存在的 '+name+'：'+id);};
 const fact=(x,where)=>{if(!x||typeof x!=='object'){fail(where+' 不是对象');return;}ref('entities',x.entityId,where);if(typeof x.field!=='string'||!x.field||x.field.length>200)fail(where+' 缺少有效字段');};
 const anchor=(a,where)=>{if(!a)return;ref('sources',a.sourceId,where);if(!Number.isInteger(a.start)||!Number.isInteger(a.end)||a.start<1||a.end<a.start)fail(where+' 行号无效');if(typeof a.quote!=='string')fail(where+' 缺少原句快照');const source=p.sources.find(s=>s.id===a.sourceId);if(typeof source?.text==='string'&&a.end>source.text.split('\n').length)fail(where+' 行号超出来源范围');};
 for(const s of p.sources)if(typeof s.text!=='string'||typeof s.sha256!=='string')fail('来源 '+s.id+' 缺少正文或哈希');
 for(const e of p.entities){if(typeof e.name!=='string')fail(e.id+' 缺少名称');if(e.parentId)ref('entities',e.parentId,e.id);}
 for(const f of p.initialFacts||[]){fact(f,'初始事实');if(f.status&&!['known','unknown','conflict'].includes(f.status))fail('事实状态无效');}
 const orders=new Set();for(const e of p.events){dialogueErrors(e,sets.entities).forEach(fail);if(typeof e.title!=='string'||!e.title.trim())fail(e.id+' 需要事件名称，请概括发生的动作或结果');ref('scenes',e.sceneId,e.id);if(!Number.isFinite(e.order)||orders.has(e.order))fail('呈现序号无效或重复：'+e.id);orders.add(e.order);anchor(e.anchor,e.id);for(const id of e.participants||[])ref('entities',id,e.id);for(const id of e.after||[])ref('events',id,e.id+' 的先后关系');if(!Array.isArray(e.conditions)||!Array.isArray(e.effects)){fail(e.id+' 前提与效果必须是列表');continue;}for(const c of e.conditions){fact(c,e.id+' 前提');if(!OPS.includes(c.op))fail(e.id+' 不支持的条件运算符');}for(const f of e.effects){fact(f,e.id+' 效果');if(!EFFECTS.includes(f.op))fail(e.id+' 不支持的效果运算符');if(f.basis!==undefined&&!['evidence','derived'].includes(f.basis))fail(e.id+' 状态来源只支持已有依据或程序推演');if(f.basis==='evidence'&&!e.anchor&&!f.reason?.trim()&&!e.authorConfirmation?.confirmed)fail(e.id+' 已有依据须绑定原句或填写依据');if(f.op==='move'&&!['whole','independent','unspecified','omitted','route'].includes(f.mode))fail(e.id+' 移动方式无效');if(f.op==='move'&&f.mode==='omitted'&&!f.reason?.trim())fail(e.id+' 画外省略必须附作者依据');if(f.dependsOn&&!Array.isArray(f.dependsOn))fail(e.id+' 依赖必须是列表');for(const n of f.dependsOn||[])if(!Number.isInteger(n)||n<0||n>=e.conditions.length)fail(e.id+' 效果依赖前提索引无效');}}
 for(const c of p.constraints){if(!['policy','require','order','claims','movement'].includes(c.type))fail(c.id+' 约束类型不支持');for(const id of c.eventIds||[])ref('events',id,c.id);if(c.type==='require'){for(const x of [...(c.when||[]),...(c.checks||[])]){fact(x,c.id);if(!OPS.includes(x.op))fail(c.id+' 条件运算符无效');}}if(c.type==='order'){for(const id of c.sequence||[])ref('events',id,c.id);if(c.duration){fact(c.duration,c.id);if(!Number.isFinite(c.duration.min)||(c.duration.max!==undefined&&(!Number.isFinite(c.duration.max)||c.duration.max<c.duration.min)))fail(c.id+' 时长边界无效');}}if(c.type==='claims'){for(const x of c.claims||[]){anchor(x.anchor,c.id);if(x.eventId)ref('events',x.eventId,c.id);}}}
 for(const r of p.relations||[]){ref('entities',r.from,'关系');ref('entities',r.to,'关系');}
 for(const q of p.manualFindings){for(const id of q.eventIds||[])ref('events',id,q.id);anchor(q.anchor,q.id);}
 const degrees=new Map(p.events.map(e=>[e.id,0])),children=new Map<string,string[]>();for(const e of p.events)for(const id of e.after||[])if(degrees.has(id)){degrees.set(e.id,Number(degrees.get(e.id))+1);if(!children.has(id))children.set(id,[]);children.get(id)!.push(e.id);}const queue:string[]=[...degrees].filter(([,d])=>d===0).map(([id])=>String(id));let visited=0;for(let i=0;i<queue.length;i++){visited++;for(const id of children.get(queue[i])||[]){degrees.set(id,Number(degrees.get(id))-1);if(degrees.get(id)===0)queue.push(id);}}if(visited!==p.events.length)fail('故事先后关系存在循环');
 for(const [id,t] of Object.entries<any>(p.triage||{})){if(!['open','resolved','accepted','falsePositive'].includes(t.status))fail(id+' 处理状态无效');if(t.status!=='open'&&!t.reason?.trim())fail(id+' 处理需要理由');}
 return errors;
}
export function validateCore(p:any):string[]{try{return validateData(p);}catch(err){return ["数据结构无效："+err.message];}}
export function condition(state:State,c:any):any{const f=read(state,c.entityId,c.field);if(f.status!=='known'||f.blockedBy?.length)return {result:'unknown',fact:f};let yes;switch(c.op){case 'eq':yes=eq(f.value,c.value);break;case 'neq':yes=!eq(f.value,c.value);break;case 'gte':yes=typeof f.value==='number'&&f.value>=c.value;break;case 'lte':yes=typeof f.value==='number'&&f.value<=c.value;break;case 'in':yes=Array.isArray(c.value)&&c.value.some(v=>eq(v,f.value));break;case 'known':yes=true;break;default:yes=false;}return {result:yes?'pass':'conflict',fact:f};}
export function runCore(p:any,options:any={}):any{
 const errors=options.prevalidated?[]:validateCore(p);if(errors.length)return {errors,findings:[],snapshots:[],events:[]};
 let state:State=options.initialState?copy(options.initialState):{};for(const f of options.initialState?[]:p.initialFacts||[])state[key(f.entityId,f.field)]={status:f.value==null?'unknown':(f.status||'known'),value:f.value??null,blockedBy:[],evidence:[f.evidence||'项目初始条件']};
 const findings:any[]=[],snapshots:any[]=[],events=[...p.events].sort((a,b)=>a.order-b.order),sources:Map<string,any>=options.sourceMap||new Map<string,any>(p.sources.map(s=>[s.id,s])),bad=new Set<string>(options.badSources||[]);
 for(const s of options.badSources?[]:p.sources)if(sha256(s.text)!==s.sha256)bad.add(s.id);
 const add=(eventId,code,kind,title,detail,extra={})=>{const f:any={id:`${eventId}:${code}`,eventId,kind,title,detail,origin:'machine',blockedBy:[],...extra};f.triage=p.triage?.[f.id]||{status:'open',reason:''};findings.push(f);return f.id;};
 const replayStart=performance.now();
 const groupFor=new Map(events.map(e=>[e.id,e._simGroup||e.id]));
 const anchorsByGroup=new Map<string,any[]>();for(const a of p.userAnchors||[])if(a.active){const g=groupFor.get(a.eventId)!;anchorsByGroup.set(g,[...(anchorsByGroup.get(g)||[]),a]);}
 for(const list of anchorsByGroup.values()){const keys=list.map(a=>key(a.entityId,a.field));if(new Set(keys).size!==keys.length)return {errors:['同时组内同一字段存在多个有效锚定'],events:[],snapshots:[],findings:[],manual:[],state:{},sourceChecks:[]};}
 let shared:State={},currentGroup='',groupSnapshots:any[]=[],groupAnchors:AnchorApplication[]=[];
 for(const [eventIndex,e] of events.entries()){
 if(eventIndex%128===0)deadlineCheck(replayStart);
 const group=e._simGroup||e.id;if(group!==currentGroup){
  groupAnchors=[];for(const a of anchorsByGroup.get(group)||[]){const applied=anchorApplication(a,read(state,a.entityId,a.field),anchorSourcePending(p,a,bad));state[key(a.entityId,a.field)]=copy(applied.current);groupAnchors.push(applied);}
  shared=copy(state);currentGroup=group;groupSnapshots=[];
 }else state=copy(shared);
 const timeBlocks:string[]=[];for(const k of options.uncertain?.[e.id]||[]){const split=k.indexOf('::'),entityId=k.slice(0,split),field=k.slice(split+2);const id=add(e.id,'time-'+k,'unknown','故事顺序未定：'+field,'同一字段存在未明确先后的读写；当前呈现次序不能当作全剧确定结论。',{entityId,field});timeBlocks.push(id);const old=read(state,entityId,field);state[k]={...old,status:'unknown',blockedBy:[...old.blockedBy,id]};}
 const before=copy(state),start=findings.length,checks:any[]=[],globalBlocks:string[]=[];
 for(const a of groupAnchors.filter(a=>a.eventId===e.id))if(a.sourcePending)add(e.id,'anchor-source-'+a.anchorId,'review','用户锚定：原稿待同步','此字段已从锚定值继续计算；历史依据保留，原稿中的过渡不会自动补写。',{entityId:a.entityId,field:a.field,userAnchorId:a.anchorId});
 if(e.sourceNeedsReview)globalBlocks.push(add(e.id,'new-version','unknown','新原稿已导入，旧标注待复核','保留旧来源引用；请在编辑事件中选择新来源并重新定位原句。'));
 if(e.anchor){const s=sources.get(e.anchor.sourceId),actual=s.text.split('\n').slice(e.anchor.start-1,e.anchor.end).join('\n');if(bad.has(s.id)||actual!==e.anchor.quote){globalBlocks.push(add(e.id,'source','unknown','来源已变化，旧标注失效','原文 SHA 或行号原句不匹配；请重新定位标注。',{anchor:e.anchor}));}}
 if(e.confidence==='candidate')globalBlocks.push(add(e.id,'candidate','unknown','候选事件待标注','仅识别到文本段落，尚未确认语义。'));
 e.conditions.forEach((c,i)=>{const r=condition(state,c);let block:string[]=[];if(r.result!=='pass'){const upstream=r.fact.blockedBy||[],kind=upstream.length?'affected':r.result==='unknown'?'unknown':c.gap?'unknown':'conflict';block=[add(e.id,'pre'+i,kind,c.label||'动作前提未满足',`${c.entityId} · ${c.field}：期望 ${JSON.stringify(c.value)}；当前 ${r.fact.status==='known'?JSON.stringify(r.fact.value):'未定'}。`,{entityId:c.entityId,field:c.field,blockedBy:upstream,expected:c.value,actual:r.fact,anchor:e.anchor})];}checks.push({condition:c,...r,blockedBy:block});});
 for(const [i,f] of e.effects.entries()){
 if(e.confidence==='candidate')continue;
 let blocks=[...globalBlocks,...((options.uncertain?.[e.id]||[]).includes(key(f.entityId,f.field))?timeBlocks:[]),...(f.dependsOn||[]).flatMap(n=>checks[n]?.blockedBy||[])],prev=read(state,f.entityId,f.field),status:Fact['status']='known',value=f.value;
 if(f.op==='move'){
 const attachment=read(state,f.entityId,f.bindingField||'attachedTo');
 if(f.mode==='whole'&&attachment.status==='known'&&p.entities.some(x=>x.id===attachment.value)){state[key(String(attachment.value),f.field)]={status:blocks.length?'unknown':'known',value:f.value,blockedBy:[...blocks],evidence:[e.id]};}
 if(f.mode==='whole'&&attachment.status!=='known'){blocks.push(add(e.id,'move'+i,'unknown','整体移动的连接前提未定','先确认组合体关系，不能仅修改移动标签消除既有不确定。',{entityId:f.entityId,blockedBy:attachment.blockedBy}));}
 if(['independent','unspecified'].includes(f.mode)&&attachment.status==='known'&&attachment.value&&attachment.value!=='none'){
 const id=add(e.id,'move'+i,f.mode==='independent'?'conflict':'unknown',f.mode==='independent'?'夹持中发生独立移动':'夹持与位移缺少过渡','已登记连接仍在；需明确释放或组合体整体移动。',{entityId:f.entityId,field:f.bindingField||'attachedTo',anchor:e.anchor});
 state[key(f.entityId,f.bindingField||'attachedTo')]={...attachment,status:f.mode==='independent'?'conflict':'unknown',blockedBy:[id],evidence:[e.id],claimed:attachment.value};blocks.push(id);
 }
 if(f.mode==='route'){
 const from=prev.value,to=f.value,queue=[from],seen=new Set(queue);while(queue.length){const at=queue.shift();for(const r of p.relations||[])if(r.type==='通路'&&(r.from===at||r.to===at)){const next=r.from===at?r.to:r.from;if(!seen.has(next)){seen.add(next);queue.push(next);}}}if(prev.status!=='known'||!seen.has(to))blocks.push(add(e.id,'route'+i,'unknown','路线尚未登记','现有空间连接不能验证这次到达；未判定瞬移。',{entityId:f.entityId}));
 }
 }
 if(f.op==='unset'){status='unknown';value=null;if(f.reason)blocks.push(add(e.id,'gap'+i,'unknown',f.reason,'该字段在此处失去连续依据，保持未知；后文重申不能补回过程。',{entityId:f.entityId,field:f.field,anchor:e.anchor}));}
 if(f.op==='assert'){
 if(prev.status!=='known'||prev.blockedBy.length){status='unknown';blocks.push(...prev.blockedBy);blocks.push(add(e.id,'assert'+i,prev.blockedBy.length?'affected':'unknown','重申结果仍缺过渡',`${f.entityId} · ${f.field} 被重申为 ${JSON.stringify(f.value)}，此前证据链仍未闭合。`,{entityId:f.entityId,field:f.field,blockedBy:prev.blockedBy,anchor:e.anchor}));}
 else if(!eq(prev.value,f.value)){status='conflict';blocks.push(add(e.id,'assert'+i,'conflict','无转移却出现相反状态',`${f.field}：${JSON.stringify(prev.value)} → ${JSON.stringify(f.value)}；请录入真实过渡。`,{entityId:f.entityId,field:f.field}));}
 }
 if((blocks.length||value==null)&&status==='known')status='unknown';
 state[key(f.entityId,f.field)]={status,value:value??null,blockedBy:[...new Set(blocks)],evidence:[e.id],...(f.op==='assert'&&status!=='known'?{claimed:f.value}:{})};
 }
 for(const c of p.constraints){if(c.eventIds?.length&&!c.eventIds.includes(e.id))continue;
 if(c.type==='require'){
 const w=(c.when||[]).map(x=>condition(state,x));if(w.some(x=>x.result==='conflict'))continue;if(w.some(x=>x.result==='unknown')){add(e.id,c.id+'-scope','unknown',c.title+'：适用条件未定','未把未知条件当作 false 跳过。');continue;}
 for(const [i,x]of(c.checks||[]).entries()){const r=condition(state,x);if(r.result!=='pass')add(e.id,c.id+'-'+i,r.fact.blockedBy.length?'affected':r.result==='unknown'?'unknown':'conflict',c.title,c.description||'约束未满足',{entityId:x.entityId,field:x.field,blockedBy:r.fact.blockedBy});}
 }else if(c.type==='claims'){
 const claims=(c.claims||[]).filter(x=>x.active!==false);if(claims.length>1&&claims.some(x=>!eq(x.value,claims[0].value)))add(e.id,c.id,'conflict',c.title,c.description||'来源给出了相反要求',{claims,anchor:claims[0].anchor});
 }else if(c.type==='order'){
 const seq=c.sequence||[],pos=seq.map(id=>options.orderIndex?options.orderIndex.get(id):events.findIndex(x=>x.id===id));if(pos.some((v,i)=>i>0&&v<=pos[i-1]))add(e.id,c.id+'-order','conflict',c.title,'所声明的顺序不成立。');
 if(c.duration){const lower=condition(state,{...c.duration,op:'gte',value:c.duration.min}),upper:any=c.duration.max!==undefined?condition(state,{...c.duration,op:'lte',value:c.duration.max}):{result:'pass'},r=lower.result!=='pass'?lower:upper;if(r.result!=='pass')add(e.id,c.id+'-duration',r.result==='unknown'?'unknown':'conflict',c.title,'明确持续时长未满足登记的区间边界。',{entityId:c.duration.entityId,blockedBy:r.fact.blockedBy});}
 }
 }
 const changes=Object.keys(state).filter(k=>!eq(before[k],state[k]));const shot={eventId:e.id,before,after:copy(state),checks,changes,findingIds:findings.slice(start).map(f=>f.id),...(groupAnchors.length?{anchorApplications:copy(groupAnchors)}:{})};snapshots.push(shot);groupSnapshots.push(shot);
 if(eventIndex===events.length-1||(events[eventIndex+1]._simGroup||events[eventIndex+1].id)!==group){
  if(groupSnapshots.length>1){const merged=copy(shared),writers:Record<string,string>={};for(const shot of groupSnapshots)for(const k of shot.changes){const value=shot.after[k];if(writers[k]){
   const previous=merged[k],evidence=[...new Set([...previous.evidence,...value.evidence])],blocked=[...new Set([...previous.blockedBy,...value.blockedBy])],different=!eq(previous.value,value.value);
   if(previous.status==='conflict'||value.status==='conflict'){merged[k]={status:'conflict',value:null,evidence,blockedBy:blocked};}
   else if(previous.status==='known'&&value.status==='known'&&different){const [entityId,field]=k.split('::');const id=add(shot.eventId,'simultaneous-'+k,'conflict','同刻状态变化互相冲突','同时事件对同一字段给出不同已知结果，不能按呈现顺序覆盖。',{entityId,field,blockedBy:blocked});merged[k]={status:'conflict',value:null,evidence,blockedBy:[...blocked,id]};}
   else if(previous.status!=='known'||value.status!=='known'){const [entityId,field]=k.split('::');const id=add(shot.eventId,'simultaneous-unknown-'+k,'unknown','同刻变化包含未定状态','无法确定同一时刻的合并结果；未知不作为明确相反事实。',{entityId,field,blockedBy:blocked});merged[k]={status:'unknown',value:null,evidence,blockedBy:[...blocked,id]};}
   else merged[k]={...value,evidence,blockedBy:blocked};
  }else{merged[k]=copy(value);writers[k]=shot.eventId;}}
  state=merged;for(const shot of groupSnapshots){shot.after=copy(merged);shot.changes=Object.keys(merged).filter(k=>!eq(shot.before[k],merged[k]));shot.findingIds=findings.filter(f=>f.eventId===shot.eventId).map(f=>f.id);shot.simultaneousGroup=groupSnapshots.map(s=>s.eventId);}}
 }

 }
 if(!options.skipDownstream)attachDownstream(findings);
 const manual=p.manualFindings.map(q=>({...q,origin:'manual',eventId:q.eventIds?.[0],triage:p.triage?.[q.id]||{status:'open',reason:''}}));
 return {errors:[],events,snapshots,findings,manual,state,sourceChecks:p.sources.map(s=>({id:s.id,valid:!bad.has(s.id)}))};
}
export function parseScript(text:string,name='新原稿.md'):any{
 const lines=text.split('\n'),id='S-'+sha256(text).slice(0,12),scenes:any[]=[],events:any[]=[];let scene:any;
 lines.forEach((line,i)=>{if(/^\s*(?:#{1,6}\s*)?(?:场\s*\d+|第[一二三四五六七八九十百\d]+场)/.test(line)){scene={id:'SC'+(scenes.length+1),title:line.replace(/^#+\s*/,''),order:scenes.length+1,timeRelation:'未定'};scenes.push(scene);}else if(scene&&line.trim()&&!/^(人物[：:]|---)/.test(line)){events.push({id:'E'+String(events.length+1).padStart(3,'0'),title:'待核对主体：'+line.replace(/[*#]/g,'').slice(0,42),subjectIds:[],subjectStatus:'unknown',sceneId:scene.id,order:events.length+1,participants:[],kind:/【|「/.test(line)?'批注候选':'文本候选',layer:/【|「/.test(line)?'作者批注':'正文',confidence:'candidate',conditions:[],effects:[],anchor:{sourceId:id,start:i+1,end:i+1,quote:line},storyTime:'未定'});}});
 if(!scenes.length){scenes.push({id:'SC1',title:'未识别场次 · 待标注',order:1,timeRelation:'未定'});lines.forEach((line,i)=>{if(line.trim())events.push({id:'E'+String(events.length+1).padStart(3,'0'),title:'待核对主体：'+line.slice(0,42),subjectIds:[],subjectStatus:'unknown',sceneId:'SC1',order:events.length+1,participants:[],kind:'文本候选',layer:'正文',confidence:'candidate',conditions:[],effects:[],anchor:{sourceId:id,start:i+1,end:i+1,quote:line},storyTime:'未定'});});}
 return {schemaVersion:1,title:name.replace(/\.(md|txt)$/i,''),version:'待标注',sources:[{id,name,text,sha256:sha256(text),importedAt:new Date().toISOString()}],entities:[],scenes,events,constraints:[],manualFindings:[],initialFacts:[],relations:[],triage:{},layout:{}};
}
