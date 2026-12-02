import type {StoryEvent} from './model';
export function temporalPlan(events:StoryEvent[]){
 const map=new Map(events.map(e=>[e.id,e])),parent=new Map(events.map(e=>[e.id,e.id])),errors:string[]=[];
 const root=(id:string):string=>{let at=id;while(parent.has(at)&&parent.get(at)!==at)at=parent.get(at)!;let cursor=id;while(parent.has(cursor)&&parent.get(cursor)!==at){const next=parent.get(cursor)!;parent.set(cursor,at);cursor=next;}return at;};
 for(const e of events)for(const id of e.temporal?.simultaneous||[]){if(!map.has(id)){errors.push(`${e.id} 同时关系引用不存在事件 ${id}`);continue;}parent.set(root(id),root(e.id));}
 const groups=new Map<string,StoryEvent[]>();for(const e of events){const id=root(e.id);if(!groups.has(id))groups.set(id,[]);groups.get(id)!.push(e);}
 const parents=new Map([...groups.keys()].map(id=>[id,new Set<string>()])),children=new Map([...groups.keys()].map(id=>[id,new Set<string>()]));
 for(const e of events)for(const id of e.temporal?.after||e.after||[]){if(!map.has(id)){errors.push(`${e.id} 先后关系引用不存在事件 ${id}`);continue;}const a=root(id),b=root(e.id);if(a===b)errors.push(`${e.id} 同时与先后关系冲突`);else {parents.get(b)!.add(a);children.get(a)!.add(b);}}
 const ordered:string[]=[],rank:Record<string,number>={},known:Record<string,boolean>={},degree=new Map([...parents].map(([id,ps])=>[id,ps.size])),order=new Map([...groups].map(([id,es])=>[id,Math.min(...es.map(e=>e.order))]));
 const heap:string[]=[];const less=(a:string,b:string)=>order.get(a)!<order.get(b)!;
 function push(id:string){heap.push(id);let i=heap.length-1;while(i){const j=(i-1)>>1;if(!less(heap[i],heap[j]))break;[heap[i],heap[j]]=[heap[j],heap[i]];i=j;}}
 function pop(){const first=heap[0],last=heap.pop()!;if(heap.length){heap[0]=last;let i=0;while(i*2+1<heap.length){let j=i*2+1;if(j+1<heap.length&&less(heap[j+1],heap[j]))j++;if(!less(heap[j],heap[i]))break;[heap[i],heap[j]]=[heap[j],heap[i]];i=j;}}return first;}
 for(const [id,n] of degree)if(!n)push(id);
 while(heap.length){const id=pop();ordered.push(id);rank[id]=Math.max(0,...[...parents.get(id)!].map(p=>rank[p]+1));for(const child of children.get(id)!){degree.set(child,degree.get(child)!-1);if(!degree.get(child))push(child);}}
 if(ordered.length!==groups.size)errors.push('故事时间关系存在循环');
 for(const id of groups.keys())known[id]=groups.get(id)!.length>1||parents.get(id)!.size>0||children.get(id)!.size>0;
 return {errors,groups,parents,ordered,rank,known,groupFor:root};
}
