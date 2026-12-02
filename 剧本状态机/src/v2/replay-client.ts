import {useEffect,useRef,useState} from 'react';
import type {Project,Result} from './model';
import {REPLAY_TIMEOUT_MS,timeoutMessage} from './deadline';
declare const __STORY_WORKER_SOURCE__:string;
const empty:Result={errors:[],events:[],snapshots:[],findings:[],manual:[],state:{},sourceChecks:[]};
export function useReplay(p:Project,nonce:number){
 const worker=useRef<Worker|null>(null),seq=useRef(0),last=useRef<any>(null),latest=useRef(0),url=useRef(''),pending=useRef(new Map<number,any>()),audits=useRef<any[]>([]),pRef=useRef(p);pRef.current=p;
 const episodeId=p.story.scenes.find(s=>s.id===p.view.sceneId)?.episodeId;const scope=p.view.scope==='episode'?'episode':'scene';const scopeKey=scope==='episode'?'episode:'+episodeId:'scene:'+p.view.sceneId;
 const [state,setState]=useState<{result:Result;story:any;scene:string;busy:boolean;error:string}>({result:empty,story:null,scene:'',busy:true,error:''});
 function stop(reason:string){worker.current?.terminate();worker.current=null;last.current=null;if(url.current)URL.revokeObjectURL(url.current);url.current='';for(const q of pending.current.values()){clearTimeout(q.timer);q.reject?.(Error(reason));}pending.current.clear();}
 function start(){if(worker.current)return worker.current;url.current=URL.createObjectURL(new Blob([__STORY_WORKER_SOURCE__],{type:'application/javascript'}));const w=new Worker(url.current);worker.current=w;
  w.onmessage=e=>{if(url.current){URL.revokeObjectURL(url.current);url.current='';}const x=e.data,q=pending.current.get(x.id);if(!q)return;clearTimeout(q.timer);pending.current.delete(x.id);const milliseconds=performance.now()-q.started;audits.current=[...audits.current,{at:new Date().toISOString(),kind:q.kind,status:x.error?'error':'completed',milliseconds,limitMs:REPLAY_TIMEOUT_MS,projectId:pRef.current.projectId}].slice(-30);
   if(q.kind!=='replay'){x.error?q.reject(Error(x.error)):q.resolve(x.payload??x.trace);return;}if(x.id!==latest.current)return;
   if(x.result?.calculation)x.result.calculation={...x.result.calculation,wallMilliseconds:milliseconds,timeoutMs:REPLAY_TIMEOUT_MS};setState(s=>({...s,busy:false,result:x.result||empty,error:x.error||''}));};
  w.onerror=e=>{stop(e.message||'后台计算失败');setState(s=>({...s,busy:false,result:empty,error:e.message||'后台计算失败'}));};return w;
 }
 function send(kind:string,data:any,resolve?:any,reject?:any){const id=++seq.current,started=performance.now(),w=start();if(kind==='replay')latest.current=id;
  const timer=setTimeout(()=>{if(!pending.current.has(id))return;audits.current=[...audits.current,{at:new Date().toISOString(),kind,status:'timeout',milliseconds:performance.now()-started,limitMs:REPLAY_TIMEOUT_MS,projectId:pRef.current.projectId,eventCount:pRef.current.story.events.length}].slice(-30);stop(timeoutMessage);setState(s=>({...s,busy:false,result:empty,error:timeoutMessage}));},REPLAY_TIMEOUT_MS);
  pending.current.set(id,{kind,timer,started,resolve,reject});w.postMessage({id,kind,...data});return id;
 }
 useEffect(()=>()=>stop('后台计算已结束'),[]);
 useEffect(()=>{const changed=last.current?.story!==p.story||last.current?.nonce!==nonce;
  if(changed&&[...pending.current.values()].some(x=>x.kind==='replay'))stop('已由较新的修改替代');
  send('replay',{project:changed||!last.current?p:undefined,...(scope==='episode'?{episodeId}:{sceneId:p.view.sceneId})});last.current={story:p.story,nonce};setState(s=>({...s,result:empty,story:p.story,scene:scopeKey,busy:true,error:''}));
 },[p.story,scopeKey,nonce]);
 const ask=(kind:string,data:any)=>new Promise<any>((resolve,reject)=>{if(!last.current){reject(Error('请先重新核查当前项目'));return;}send(kind,data,resolve,reject)});
 return {result:state.story===p.story&&state.scene===scopeKey?state.result:empty,busy:state.busy||state.story!==p.story||state.scene!==scopeKey,error:state.error,trace:(entityId:string,offset=0)=>ask('trace',{entityId,offset}),question:(query:string,eventIds:string[],budget=12000)=>ask('question',{query,eventIds,budget}),audit:()=>audits.current};
}
