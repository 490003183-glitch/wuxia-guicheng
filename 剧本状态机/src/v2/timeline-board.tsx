import React,{useCallback,useLayoutEffect,useMemo,useRef,useState} from 'react';
import type {Node} from '@xyflow/react';
import type {EditTimelineView,EventType,NodeData,Project} from './model';
import {eventTypeLabels,planEditTimeline,queryLoops,timeBasisLabels,trackOrder} from './edit-timeline';
import {name} from './labels';

const labelWidth=112,baseScale=62,clipHeight=43,clipRow=51;
const arrows=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'];
const defaultView:EditTimelineView={zoom:1,scrollX:0,position:0};
const clampZoom=(value:number)=>Math.min(8,Math.max(.015,value));
const timeText=(seconds:number,decimals=false)=>{
 const tenths=Math.max(0,Math.round(seconds*10)),full=Math.floor(tenths/10);
 return String(Math.floor(full/60)).padStart(2,'0')+':'+String(full%60).padStart(2,'0')+(decimals?'.'+(tenths%10):'');
};
type Focus={id:string;count:number}|null;

interface Props {
 p:Project;
 nodes:Node<NodeData>[];
 focus:Focus;
 onView:(change:Partial<EditTimelineView>)=>void;
 onSelect:(id:string,showDetails?:boolean)=>void;
 onToggle:(id:string)=>void;
 onMenu:(event:React.MouseEvent,id:string)=>void;
 onTiming:()=>void;
 onJump:(id:string)=>void;
}

export function TimelineBoard({p,nodes,focus,onView,onSelect,onToggle,onMenu,onTiming,onJump}:Props){
 const {zoom,scrollX,position,scrollY=0,hidden=[]}=p.view.editView||defaultView;
 const scroll=useRef<HTMLDivElement>(null),ruler=useRef<HTMLDivElement>(null);
 const pendingFocus=useRef<Focus>(null),drag=useRef(false);
 const keyboardFocus=useRef<string|null>(null);
 const [width,setWidth]=useState(0);
 const plan=useMemo(()=>planEditTimeline(p),[p.story,p.view.scope,p.view.sceneId]);
 const pps=baseScale*zoom;
 const totalWidth=Math.max(width,labelWidth+plan.duration*pps+25);
 const tree=useMemo(()=>{
  const grouped=new Map<string,Node<NodeData>[]>();
  for(const node of nodes){
   const key=node.data.eventId;
   const group=grouped.get(key);
   if(group)group.push(node);else grouped.set(key,[node]);
  }
  return grouped;
 },[nodes]);
 const packed=useMemo(()=>trackOrder.map(type=>{
  const ends:number[]=[];
  const items=plan.clips.filter(c=>c.type===type).sort((a,b)=>a.start-b.start||a.event.order-b.event.order).map(clip=>{
   const x=clip.start*pps;
   const actual=clip.duration*pps;
   const width=clip.duration===0?(pps>=24?Math.min(150,pps*2):13):Math.max(1,actual);
   let row=ends.findIndex(right=>right<=x+.05);
   if(row<0)row=ends.length;
   ends[row]=x+width;
   return {clip,x,width,row};
  });
  return {type,items,rows:Math.max(1,ends.length)};
 }),[plan,pps]);
 const byEvent=useMemo(()=>new Map(packed.flatMap(track=>track.items.map(item=>[item.clip.event.id,{item,track}] as const))),[packed]);
 const selected=p.view.selected.split(':')[1];
 const highlightedDialogue=new Set(byEvent.get(selected)?.item.clip.event.editTiming?.dialogueSpan||[]);
 const selectedLinks=useMemo(()=>selected?queryLoops(p,{event:selected}):[],[p.story,selected]);
 const allClosed=useMemo(()=>new Set(p.story.events.flatMap(event=>(event.openLoops||[]).flatMap(loop=>loop.closedBy?[loop.closedBy]:[]))),[p.story]);
 const visibleLeft=Math.max(0,scrollX-150);
 const visibleRight=scrollX+width+150;
 useLayoutEffect(()=>{
  const box=scroll.current;
  if(!box)return;
  const update=()=>setWidth(box.clientWidth);
  update();
  const observer=new ResizeObserver(update);
  observer.observe(box);
  return ()=>observer.disconnect();
 },[]);
 useLayoutEffect(()=>{
  if(p.view.editView||width<=labelWidth+30||!plan.duration)return;
  onView({zoom:Math.min(1,clampZoom((width-labelWidth-28)/(plan.duration*baseScale))),scrollX:0});
 },[p.view.editView,width,plan.duration,onView]);
 useLayoutEffect(()=>{
  const box=scroll.current;
  if(!box)return;
  if(Math.abs(box.scrollLeft-scrollX)>=1)box.scrollLeft=scrollX;
  if(Math.abs(box.scrollTop-scrollY)>=1)box.scrollTop=scrollY;
 },[scrollX,scrollY,totalWidth]);
 useLayoutEffect(()=>{
  const id=keyboardFocus.current,box=scroll.current;
  if(!id||id!==p.view.selected||!box)return;
  keyboardFocus.current=null;
  const button=box.querySelector<HTMLButtonElement>('[data-nodeid="'+CSS.escape(id)+'"] button');
  if(!button){box.focus({preventScroll:true});return;}
  const bounds=box.getBoundingClientRect(),target=button.getBoundingClientRect();
  const top=bounds.top+(ruler.current?.offsetHeight||0);
  const bottom=bounds.top+box.clientHeight;
  if(target.top<top)box.scrollTop+=target.top-top-4;
  else if(target.bottom>bottom)box.scrollTop+=target.bottom-bottom+4;
  button.focus({preventScroll:true});
 },[p.view.selected,scrollX]);
 useLayoutEffect(()=>{
  if(!focus||focus===pendingFocus.current)return;
  const found=byEvent.get(focus.id);
  if(!found)return;
  pendingFocus.current=focus;
  const x=Math.max(0,Math.min(totalWidth-width,found.item.x-(width-labelWidth)*.28));
  onView({position:found.item.clip.start,scrollX:x});
  const lane=scroll.current?.querySelector<HTMLElement>('[data-timeline-track="'+found.track.type+'"]');
  if(lane&&scroll.current&&(lane.offsetTop<scroll.current.scrollTop||lane.offsetTop>scroll.current.scrollTop+scroll.current.clientHeight-100))
   scroll.current.scrollTop=Math.max(0,lane.offsetTop-48);
 },[focus,byEvent,width,totalWidth,onView]);
 const setPosition=useCallback((clientX:number)=>{
  const rect=ruler.current?.getBoundingClientRect();
  if(rect)onView({position:Math.min(plan.duration,Math.max(0,(clientX-rect.left-labelWidth)/pps))});
 },[onView,plan.duration,pps]);
 const ticks=[.25,.5,1,2,5,10,15,30,60,120,300,600,1800,3600];
 const step=ticks.find(value=>value*pps>=70)||3600;
 const firstTick=Math.max(0,Math.floor(visibleLeft/pps/step))*step;
 const finalTick=Math.min(Math.ceil(plan.duration/step)*step,visibleRight/pps);
 const marks=Array.from({length:Math.max(0,Math.floor((finalTick-firstTick)/step)+1)},(_,i)=>firstTick+i*step);
 const playPosition=Math.min(plan.duration,position);

 const zoomBy=useCallback((factor:number,anchor=Math.max(0,(width-labelWidth)/2),current={zoom,scrollX})=>{
  const next=clampZoom(current.zoom*factor);
  if(next===current.zoom)return current;
  const x=(current.scrollX+anchor)*(next/current.zoom)-anchor;
  const maxX=Math.max(0,labelWidth+plan.duration*baseScale*next+25-width);
  const view={zoom:next,scrollX:Math.max(0,Math.min(x,maxX))};
  onView(view);
  return view;
 },[zoom,scrollX,width,plan.duration,onView]);
 useLayoutEffect(()=>{
  const box=scroll.current;
  if(!box)return;
  let current={zoom,scrollX:box.scrollLeft};
  const wheel=(event:WheelEvent)=>{
   if(!event.metaKey)return;
   event.preventDefault();
   const delta=(event.deltaY||event.deltaX)*(event.deltaMode===1?16:event.deltaMode===2?box.clientHeight:1);
   const anchor=Math.max(0,event.clientX-box.getBoundingClientRect().left-labelWidth);
   current=zoomBy(Math.exp(-Math.max(-250,Math.min(250,delta))*.0025),anchor,current);
  };
  box.addEventListener('wheel',wheel,{passive:false});
  return ()=>box.removeEventListener('wheel',wheel);
 },[zoom,zoomBy]);
 function fit() {
  const scale=plan.duration?clampZoom((width-labelWidth-28)/(plan.duration*baseScale)):1;
  onView({zoom:scale,scrollX:0});
 }

 function selectByArrow(e:React.KeyboardEvent<HTMLDivElement>){
  const target=e.target as HTMLElement,key=e.key;
  if(!arrows.includes(key)||e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey||
     target.closest('.etl-ruler,input,select,textarea,[contenteditable]'))return;
  e.preventDefault();

  const currentId=target.closest<HTMLElement>('[data-nodeid]')?.dataset.nodeid||p.view.selected;
  const eventId=currentId.split(':')[1],current=byEvent.get(eventId);
  const lanes=packed.filter(track=>track.items.length&&!hidden.includes(track.type));
  function nearest(track:typeof packed[number]|undefined,time:number){
   const distance=(item:typeof packed[number]['items'][number])=>Math.max(item.clip.start-time,time-item.clip.start-item.clip.duration,0);
   const item=track?.items.reduce((best,item)=>{
    const delta=distance(item)-distance(best);
    return delta<0||(delta===0&&Math.abs(item.clip.start-time)<Math.abs(best.clip.start-time))?item:best;
   });
   return item?'event:'+item.clip.event.id:undefined;
  }
  const lane=current?lanes.indexOf(current.track):-1;
  const root='event:'+eventId;
  const branch=p.view.expanded.includes(root)?tree.get(eventId)||[]:[];
  const row=branch.findIndex(node=>node.id===currentId);
  let next:string|undefined;
  if(!current||lane<0){
   next=nearest(lanes.find(track=>track.type==='fact')||lanes[0],playPosition);
  }else if(row>0){
   const depth=branch[row].data.depth;
   if(key==='ArrowLeft')next=branch.slice(0,row).reverse().find(node=>node.data.depth<depth)?.id;
   if(key==='ArrowRight'&&branch[row+1]?.data.depth>depth)next=branch[row+1].id;
   if(key==='ArrowUp')next=branch[row-1].id;
   if(key==='ArrowDown')next=branch[row+1]?.id||nearest(lanes[lane+1],current.item.clip.start);
  }else if(key==='ArrowLeft'||key==='ArrowRight'){
   const index=current.track.items.indexOf(current.item);
   const item=current.track.items[index+(key==='ArrowLeft'?-1:1)];
   if(item)next='event:'+item.clip.event.id;
  }else{
   next=key==='ArrowDown'&&branch[1]?branch[1].id:nearest(lanes[lane+(key==='ArrowUp'?-1:1)],current.item.clip.start);
  }
  if(!next)return;
  const found=byEvent.get(next.split(':')[1]);
  const box=scroll.current;
  if(!found||!box)return;
  const {x,width:itemWidth,clip}=found.item,left=box.scrollLeft,available=Math.max(1,box.clientWidth-labelWidth);
  const right=x+Math.min(itemWidth,available);
  const scrollX=x<left?Math.max(0,x-16):right>left+available?right-available:left;
  keyboardFocus.current=next;
  onView({position:clip.start,scrollX});
  onSelect(next);
 }

 return <div className="etl" aria-label="三轨剪辑时间线">
  <div className="etl-bar">
   <output id="timelineLength"><b>{plan.estimated?'预计':'总时长'} {timeText(plan.duration)}</b>{plan.pending>0&&<span> · {plan.pending} 项估排／待定</span>}</output>
   <div className="etl-actions">
    <button onClick={()=>zoomBy(.7)} aria-label="剪辑时间线缩小">−</button>
    <button onClick={()=>zoomBy(1.43)} aria-label="剪辑时间线放大">＋</button>
    <button id="fitEditTimeline" onClick={fit}>适应{p.view.scope==='episode'?'整集':'本场'}</button>
    <button id="editSceneTiming" onClick={onTiming}>场次时长</button>
   </div>
  </div>
  <div ref={scroll} className="etl-scroll" tabIndex={0} aria-label="时间线节点" onKeyDown={selectByArrow}
   onPointerDown={e=>{if(!(e.target as HTMLElement).closest('button,.etl-ruler'))e.currentTarget.focus({preventScroll:true});}} onScroll={e=>{
   const x=e.currentTarget.scrollLeft,y=e.currentTarget.scrollTop;
   if(Math.abs(x-scrollX)>=1||Math.abs(y-scrollY)>=1)onView({scrollX:x,scrollY:y});
  }}>
   <div className="etl-paper" style={{width:totalWidth,'--etl-tick-step':step*pps+'px'} as React.CSSProperties}>
    <div className="etl-ruler" ref={ruler} role="slider" tabIndex={0} aria-label="剪辑播放头"
     aria-valuemin={0} aria-valuemax={plan.duration} aria-valuenow={playPosition}
     onKeyDown={e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();
      onView({position:Math.min(plan.duration,Math.max(0,e.key==='Home'?0:e.key==='End'?plan.duration:playPosition+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?5:1)))});}}
     onPointerDown={e=>{if(e.clientX-(scroll.current?.getBoundingClientRect().left||0)<labelWidth)return;
      drag.current=true;e.currentTarget.setPointerCapture(e.pointerId);setPosition(e.clientX);}}
     onPointerMove={e=>{if(drag.current)setPosition(e.clientX);}} onLostPointerCapture={()=>{drag.current=false;}}>
     <div className="etl-label etl-clock" style={{width:labelWidth}}>{timeText(playPosition,true)}</div>
     {marks.map(value=><span className="etl-tick" key={value} style={{left:labelWidth+value*pps}}>{timeText(value,step<1)}</span>)}
     {selectedLinks.map(row=>{
      const start=byEvent.get(row.eventId)?.item.clip.start;
      const end=row.closure&&byEvent.get(row.closure.eventId)?.item.clip.start;
      return start!==undefined&&end!==undefined&&end>=start?<span key={row.eventId+':'+row.id} className="etl-loop-range"
       style={{left:labelWidth+start*pps,width:Math.max(2,(end-start)*pps)}} title={row.question}/>:null;
     })}
    </div>
    <div className="etl-scenes">
     <div className="etl-label" style={{width:labelWidth}}>场次</div>
     {plan.segments.filter(s=>s.start*pps<=visibleRight&&(s.start+s.duration)*pps>=visibleLeft).map(segment=><div className={'etl-scene'+(segment.overBudget?' over':'')} key={segment.key}
      title={segment.scene.title+' · '+(segment.scene.editDuration?timeBasisLabels[segment.scene.editDuration.basis]+' '+segment.scene.editDuration.seconds+'秒':'估时 '+timeText(segment.duration))+(segment.overBudget?' · 超出预算':'')}
      style={{left:labelWidth+segment.start*pps,width:Math.max(3,segment.duration*pps)}}>
      {segment.scene.title}{segment.overBudget?' · 超出预算':''}
     </div>)}
    </div>
    {packed.map(track=>{
     const isHidden=hidden.includes(track.type);
     const inView=track.items.filter(item=>item.x+item.width>=visibleLeft&&item.x<=visibleRight);
     const expanded=track.items.filter(item=>p.view.expanded.includes('event:'+item.clip.event.id));
     return <section key={track.type} className={'etl-track '+track.type} data-timeline-track={track.type}>
      <div className="etl-track-head etl-label" style={{width:labelWidth}}>
       <button aria-pressed={!isHidden} aria-label={(isHidden?'显示':'隐藏')+eventTypeLabels[track.type]+'轨'} onClick={()=>onView({hidden:isHidden?hidden.filter(type=>type!==track.type):[...hidden,track.type]})}>
        <b>{eventTypeLabels[track.type]}</b><small>{isHidden?'已隐藏':track.items.length}</small>
       </button>
      </div>
      {!isHidden&&<div className="etl-track-content">
       <div className="etl-clips" style={{height:track.rows*clipRow+14}}>
        {inView.map(({clip,x,width,row})=>{
         const event=clip.event,id='event:'+event.id,root=tree.get(event.id)?.[0];
         const active=selected===event.id,open=event.openLoops?.filter(loop=>!loop.closedBy).length||0;
         const linked=event.editTiming?.dialogueSpan?.length||0;
         const line=event.dialogue;
         const title=track.type==='dialogue'&&line?(line.speakerId?name(p,line.speakerId):'说话人待核对')+' · '+line.text:event.title;
         const timing=(linked?'关联 '+linked+' 句台词 · ':clip.sourceAligned?'原句对齐 · ':'')+timeBasisLabels[clip.startBasis]+' '+timeText(clip.start,true)+' · '+timeBasisLabels[clip.durationBasis]+' '+Number(clip.duration.toFixed(2))+' 秒';
         return <div style={{left:labelWidth+x,width,top:7+row*clipRow,height:clipHeight}} key={id}
          className={['etl-clip',active?'active':'',highlightedDialogue.has(event.id)?'related-dialogue':'',clip.duration===0?'marker':'',clip.durationBasis==='pending'?'pending':'',root?.data.status||''].join(' ')}
          data-nodeid={id} data-start={clip.start} data-duration={clip.duration} data-timing={clip.durationBasis}
          onContextMenu={e=>onMenu(e,id)}>
          <button className="etl-clip-main" title={title+'\n'+timing} aria-label={title} aria-pressed={active} onClick={()=>{onView({position:clip.start});onSelect(id);}} onDoubleClick={()=>{onSelect(id,true);onToggle(id);}}>
           {clip.duration===0?<><i/>{width>40&&<strong>{title}</strong>}</>:<><strong>{title}</strong>{width>83&&<small>{linked?'关联 '+linked+' 句台词':clip.durationBasis==='pending'?'暂排':timeBasisLabels[clip.durationBasis]} · {Number(clip.duration.toFixed(1))} 秒{event.confidence==='candidate'?' · 候选':''}</small>}</>}
          </button>
          {width>79&&<button className="etl-expand" aria-label={(p.view.expanded.includes(id)?'折叠':'展开')+event.title} data-toggle={id} onClick={()=>onToggle(id)}>{p.view.expanded.includes(id)?'▾':'▸'}</button>}
          {(open>0||event.openLoops?.length||allClosed.has(event.id)||root?.data.findings.length)?<span className="etl-flags" aria-hidden="true">{open?'开 '+open:event.openLoops?.length||allClosed.has(event.id)?'闭':''}{root?.data.findings.length?' · '+root.data.findings.length:''}</span>:null}
         </div>;
        })}
       </div>
       {expanded.map(({clip,x})=>{
        const root='event:'+clip.event.id;
        return <div key={root} className="etl-branch-row">
         <div className="etl-branch" style={{marginLeft:labelWidth+Math.max(0,Math.min(x,totalWidth-labelWidth-375)),width:350}}>
          <button className="etl-branch-title" onClick={()=>onToggle(root)}>▾ {clip.event.title}</button>
          {(tree.get(clip.event.id)||[]).slice(1).map(node=><div key={node.id} data-nodeid={node.id} className={'etl-branch-node '+node.data.status} style={{paddingLeft:node.data.depth*12}}>
           <button aria-pressed={p.view.selected===node.id} onClick={()=>onSelect(node.id)} onDoubleClick={()=>{onSelect(node.id,true);if(node.data.expandable)onToggle(node.id);}}>{node.data.expandable?(node.data.expanded?'▾ ':'▸ '):''}{node.data.title}</button>
           <small>{node.data.subtitle}</small>
          </div>)}
         </div>
        </div>;
       })}
      </div>}
     </section>;
    })}
    <div className="etl-playhead" style={{left:labelWidth+playPosition*pps}} aria-hidden="true"/>
   </div>
  </div>
  {selectedLinks.length>0&&<div className="etl-link-strip">{selectedLinks.map(row=>{
   const destination=row.eventId===selected?row.closure:{eventId:row.eventId,episodeId:row.episodeId,title:row.title};
   const from=byEvent.get(row.eventId)?.item.clip.start;
   const to=row.closure&&byEvent.get(row.closure.eventId)?.item.clip.start;
   const interval=from!==undefined&&to!==undefined&&to>=from?' · 相隔约 '+timeText(to-from):'';
   return <span key={row.eventId+':'+row.id}>{row.status==='open'?'开环':'闭环'} · {row.question}{interval}{destination&&
    <button data-timeline-link={destination.eventId} title={destination.title} onClick={()=>onJump(destination.eventId)}>→ {destination.episodeId}</button>}</span>;
  })}</div>}
 </div>;
}
