import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import './state-chat.css';

type Focus={episode?:string;scene?:string;eventId?:string;title?:string;field?:string;entityId?:string};
type Evidence={eventId:string;episode:string;scene:string;title:string;quote:string;speaker?:string;detail?:string;closedBy?:string;source?:{id:string;start:number;end:number}};
const localModel='qwen3.6-35b-a3b-4bit';
type Catalog={local:string;openai:string[];openaiConfigured:boolean;qwenConfigured:boolean};
function serviceOf(model:string){return model===localModel?'Qwen':'OpenAI'}
function label(model:string){return model===localModel?'本地 Qwen':model}
type Answer={retryable?:boolean;notice?:string;answeredBy?:string;text:string;clarification?:boolean;records:Evidence[];head?:string;plan?:Record<string,string>;total?:number};
type Turn={model?:string;id:string;at:number;question:string;focus:Focus;requestHead:string;answer?:Answer;error?:string};
type WindowSize={width:number;height:number};
type View={size?:WindowSize;model:string;open:boolean;draft:string;scroll:number;unread:boolean};
const defaults:View={model:localModel,open:false,draft:'',scroll:0,unread:false};
async function post(path:string,body:unknown,signal?:AbortSignal){
  const res=await fetch('/api/chat/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Story-Local':'1'},body:JSON.stringify(body),signal});
  const data=await res.json();
  if(!res.ok)throw Error(data.error||'本地服务未完成请求。');
  return data;
}
function readTurns(prefix:string):Turn[]{
  try{return Object.keys(localStorage).filter(k=>k.startsWith(prefix+'turn.')).flatMap(k=>{
    try{
      const turn=JSON.parse(localStorage.getItem(k)||'null') as Turn|null;
      if(!turn?.id||typeof turn.question!=='string'||!turn.focus)return [];
      const oldFailure=/^(?:Qwen|OpenAI) 服务返回 HTTP \d{3}。/;
      if(oldFailure.test(turn.answer?.text||'')||oldFailure.test(turn.error||'')){
        return [{...turn,answer:undefined,error:'上次未能回答这个问题，可以重新查询。'}];
      }
      return [turn];
    }catch{return []}
  }).sort((a,b)=>a.at-b.at)}catch{return []}
}
export function StateChat({projectId,head,focus,onJump,dirty}:{projectId:string;head:string;focus:Focus;onJump:(id:string)=>void;dirty:boolean}){
  const prefix='wxgc.chat.v1.'+projectId+'.';
  const [turns,setTurns]=useState<Turn[]>(()=>readTurns(prefix));
  const [view,setView]=useState<View>(()=>{try{return {...defaults,...JSON.parse(localStorage.getItem(prefix+'view')||'{}')}}catch{return defaults}});
  const latest=useRef(view);latest.current=view;
  const [menu,setMenu]=useState(false),[active,setActive]=useState(''),[notice,setNotice]=useState(''),[connecting,setConnecting]=useState(false);
  const request=useRef<AbortController|null>(null),log=useRef<HTMLDivElement>(null),textarea=useRef<HTMLTextAreaElement>(null);
  const [catalog,setCatalog]=useState<Catalog>({local:localModel,openai:[],openaiConfigured:false,qwenConfigured:false});
  useEffect(()=>{
    const abort=new AbortController();
    fetch('/api/chat/models',{signal:abort.signal}).then(async r=>{
      if(!r.ok)throw Error();const data=await r.json();
      if(!Array.isArray(data.openai))throw Error();setCatalog(data);
    }).catch(()=>{if(!abort.signal.aborted)setNotice('模型列表读取失败，请刷新工作台。')});
    return()=>abort.abort();
  },[]);
  const cloud=view.model!==localModel;
  const unavailable=cloud&&!catalog.openai.includes(view.model);
  const nearBottom=useRef(true);
  function put(k:string,value:unknown){
    try{localStorage.setItem(prefix+k,JSON.stringify(value))}catch{setNotice('浏览器本机存储空间不足或不可用，本次记录可能无法恢复。')}
  }
  function update(patch:Partial<View>){
    const next={...latest.current,...patch};latest.current=next;put('view',next);setView(next);
  }
  function putTurn(turn:Turn){
    put('turn.'+turn.id,turn);setTurns(list=>[...list.filter(t=>t.id!==turn.id),turn].sort((a,b)=>a.at-b.at));
  }
  useEffect(()=>{
    const sync=(event:StorageEvent)=>{if(event.key?.startsWith(prefix+'turn.')||event.key===null)setTurns(readTurns(prefix))};
    window.addEventListener('storage',sync);
    return()=>{window.removeEventListener('storage',sync);request.current?.abort()};
  },[prefix]);
  useLayoutEffect(()=>{if(view.open && log.current){log.current.scrollTop=latest.current.scroll;textarea.current?.focus()}},[view.open]);
  useLayoutEffect(()=>{if(view.open && log.current && nearBottom.current && active)log.current.scrollTop=log.current.scrollHeight},[turns]);
  const chatWindow=useRef<HTMLElement>(null);
  const drag=useRef<{pointer:number;x:number;y:number;start:WindowSize}|null>(null);
  function beginResize(e:React.PointerEvent<HTMLButtonElement>){
    if(e.button!==0||!e.isPrimary||!chatWindow.current)return;
    const {width,height}=chatWindow.current.getBoundingClientRect();
    e.preventDefault();
    drag.current={pointer:e.pointerId,x:e.clientX,y:e.clientY,start:{width,height}};
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function resize(e:React.PointerEvent<HTMLButtonElement>){
    const origin=drag.current,el=chatWindow.current;
    if(!origin||e.pointerId!==origin.pointer||!el)return;
    el.style.width=Math.max(1,origin.start.width+origin.x-e.clientX)+'px';
    el.style.height=Math.max(1,origin.start.height+origin.y-e.clientY)+'px';
  }
  function saveSize(){
    if(!chatWindow.current)return;
    const {width,height}=chatWindow.current.getBoundingClientRect();
    update({size:{width,height}});
  }
  function resizeByKey(e:React.KeyboardEvent<HTMLButtonElement>){
    const el=chatWindow.current;
    if(!el||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();e.stopPropagation();
    const {width,height}=el.getBoundingClientRect();
    if(e.key==='ArrowLeft'||e.key==='ArrowRight')el.style.width=width+(e.key==='ArrowLeft'?16:-16)+'px';
    else el.style.height=height+(e.key==='ArrowUp'?16:-16)+'px';
    saveSize();
  }
  function collapse(){update({open:false,scroll:log.current?.scrollTop||0});setMenu(false)}
  async function submit(retry?:Turn){
    if(request.current||unavailable)return;
    const question=retry?.question??latest.current.draft.trim();if(!question)return;
    const turn:Turn=retry?{...retry,model:view.model,error:undefined,answer:undefined,requestHead:head}:
      {model:view.model,id:crypto.randomUUID(),at:Date.now(),question,focus:{...focus},requestHead:head};
    const controller=new AbortController();request.current=controller;
    const history=turns.filter(t=>t.at<turn.at).slice(-3).map(t=>({question:t.question,episode:t.focus.episode,head:t.answer?.head,plan:t.answer?.plan,clarification:t.answer?.clarification?t.answer.text:undefined,
      refs:{first:t.answer?.records[0]?.eventId,last:t.answer?.records.at(-1)?.eventId}}));
    setActive(turn.id);setNotice('');nearBottom.current=true;
    if(!retry)update({draft:''});
    putTurn(turn);
    try {
      const answer=await post('ask',{projectId,question,model:turn.model,focus:turn.focus,history},controller.signal);
      if(!controller.signal.aborted)putTurn({...turn,answer});
    }catch(e){if(!controller.signal.aborted)putTurn({...turn,error:e.message||'回答中断'})}
    finally{if(!controller.signal.aborted){request.current=null;setActive('');if(!latest.current.open)update({unread:true})}}
  }
  async function connect(model=view.model){
    const service=serviceOf(model);
    setMenu(false);setConnecting(true);setNotice('请在 Mac 的隐藏输入框中填入 '+service+' API Key。');
    try{
      const result=await post('connect',{model});
      setCatalog(result);
      setNotice(service==='OpenAI'&&!result.openai.includes(model)?'OpenAI 已连接，请在列表中选择模型。':service+' 已连接。');
    }catch(e){setNotice(e.message)}finally{setConnecting(false)}
  }
  function errorText(t:Turn){
    const previousAuthError=(t.model||localModel)===localModel && t.error?.includes('菜单中选择「连接 Qwen」');
    if(previousAuthError&&catalog.qwenConfigured)return '上次发送时尚未配置 Qwen，现在可以直接重试。';
    return t.error||'回答中断';
  }
  function clear(){
    setMenu(false);if(!confirm('清空本机这个项目的全部问答和草稿？'))return;
    request.current?.abort();request.current=null;setActive('');
    try{for(const k of Object.keys(localStorage))if(k.startsWith(prefix))localStorage.removeItem(k)}
    catch{setNotice('浏览器拒绝清除本机记录。');return}
    setTurns([]);setNotice('');update({...defaults,open:true,model:view.model,size:view.size});
  }
  return <><button type="button" className={'ask-launch'+(view.open?' active':'')} aria-expanded={view.open} aria-haspopup="dialog"
    onClick={()=>view.open?collapse():update({open:true,unread:false})}>
    <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M5 3.5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8l-6 4v-4a2 2 0 0 1-2-2v-10a2 2 0 0 1 2-2Z"/></svg>
    问状态机{view.unread&&<i aria-label="有新回复"/>}</button>
    {view.open&&createPortal(<section className="ask-window" ref={chatWindow} style={view.size} role="dialog" aria-label="问状态机" onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();collapse()}}}>
    <button type="button" className="ask-resize" title="拖动左上角调整聊天窗大小，也可使用方向键" aria-label="调整聊天窗大小"
      onPointerDown={beginResize} onPointerMove={resize} onPointerUp={resize} onLostPointerCapture={e=>{
        if(drag.current?.pointer===e.pointerId){drag.current=null;saveSize()}
      }} onKeyDown={resizeByKey}>
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M2 8V2h6M2 2l8 8"/></svg>
    </button>
    <header><strong><span>✦</span> 问状态机</strong><select className="ask-model" aria-label="对话模型" value={view.model} disabled={connecting} onChange={e=>{update({model:e.target.value});setNotice('')}}>
      <option value={localModel}>本地 Qwen</option>
      {unavailable&&<option value={view.model} disabled>{view.model}（不可用）</option>}
      {!!catalog.openai.length&&<optgroup label="OpenAI · 云端">{catalog.openai.map(id=><option value={id} key={id}>{id}</option>)}</optgroup>}
    </select>
      <button aria-label="对话菜单" aria-expanded={menu} onClick={()=>setMenu(!menu)}>···</button>
      <button aria-label="收起对话" onClick={collapse}>×</button></header>
    {menu&&<div className="ask-menu"><button disabled={connecting} onClick={()=>connect()}>{!cloud&&catalog.qwenConfigured?'更换 Qwen 密钥':'连接 '+serviceOf(view.model)}</button>{!cloud&&!catalog.openaiConfigured&&<button disabled={connecting} onClick={()=>connect('OpenAI')}>连接 OpenAI</button>}<button onClick={clear}>清空对话</button></div>}
    <div className="ask-log" ref={log} onScroll={e=>{const el=e.currentTarget;nearBottom.current=el.scrollHeight-el.scrollTop-el.clientHeight<48;
      if(el.scrollTop!==latest.current.scroll)update({scroll:el.scrollTop})}}>
      {!turns.length&&<div className="ask-empty">想核实哪段剧情？<small>可以问当前节点的依据，也可以跨集查台词和事件。</small></div>}
      {turns.map(t=><article key={t.id}>
        <div className="ask-question"><small>{t.answer?.plan?.episode?'查询范围 · '+[t.answer.plan.episode,t.answer.plan.scene].filter(Boolean).join(' · '):[t.focus.episode,t.focus.title||t.focus.scene,t.focus.field].filter(Boolean).join(' · ')||'全剧'}</small>{t.question}</div>
        {t.answer?<><small className="ask-answer-model">{t.answer.answeredBy==='local-query'?'本地直接查询':label(t.model||localModel)}</small><p>{t.answer.text}</p>{t.answer.retryable&&<div className="ask-error">{t.answer.notice} <button disabled={!!active||unavailable} onClick={()=>submit(t)}>用 {label(view.model)} 重试</button></div>}{t.answer.head && t.answer.head!==head&&<small>这条回答依据另一个库版本，见节点当前记录。</small>}
          {t.answer.records.map((r,i)=><details key={r.eventId+i} open={t.answer?.plan?.kind==='dialogue'||undefined}><summary>{i+1}. {r.episode} · {r.speaker||r.title}</summary>
            {r.detail&&<p>{r.detail}</p>}{r.quote&&<blockquote>{r.quote}</blockquote>}{r.source&&<small>{r.source.id} · 第 {r.source.start}–{r.source.end} 行</small>}
            <button onClick={()=>onJump(r.eventId)}>定位节点 ↗</button>{r.closedBy&&<button onClick={()=>onJump(r.closedBy!)}>定位闭环 ↗</button>}</details>)}</>:
          active===t.id?<p role="status">正在查状态机…</p>:<div className="ask-error">{errorText(t)} {cloud&&(t.error?.includes('密钥')||t.error?.includes('API Key'))?<button disabled={connecting} onClick={()=>connect()}>连接 {serviceOf(view.model)}</button>:null} <button disabled={!!active||unavailable} onClick={()=>submit(t)}>用 {label(view.model)} 重试</button></div>}
      </article>)}
    </div>
    <form onSubmit={e=>{e.preventDefault();submit()}}>
      <small title={focus.eventId}>当前引用 · {[focus.episode,focus.title||focus.scene,focus.field].filter(Boolean).join(' · ')||'全剧'}{dirty?' · 按已保存版本查询':''}</small>
      {cloud&&<div className="ask-cloud-note">调用 OpenAI 时会发送问题、近期追问线索和相关证据。
        {!catalog.openaiConfigured&&<button type="button" disabled={connecting} onClick={()=>connect()}>连接 OpenAI</button>}</div>}
      <textarea ref={textarea} aria-label="向状态机提问" placeholder="问一个剧情问题…" maxLength={3000} rows={2} value={view.draft}
        onChange={e=>update({draft:e.target.value})} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&e.keyCode!==229){e.preventDefault();submit()}}}/>
      <footer><span role="status">{notice}</span><button className="ask-send" disabled={!!active||unavailable||!view.draft.trim()}>发送 ↑</button></footer>
    </form>
  </section>,document.body)}</>;
}
