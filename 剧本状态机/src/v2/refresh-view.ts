import type {CanvasView,Project} from './model';

const key=(projectId:string)=>'storyRefreshViewV1:'+projectId;

interface RefreshView {
 projectId:string;
 view:CanvasView;
 tab:string;
 query:string;
 issue:string|null;
 issueFilter:string;
}

export function readRefreshView(project:Project):RefreshView|undefined {
 let saved:RefreshView|null;
 try {
  saved=JSON.parse(window.sessionStorage.getItem(key(project.projectId))||'null');
 } catch {
  return;
 }
 if(saved?.projectId!==project.projectId)return;
 const {view}=saved;
 if(!view?.viewport||typeof view.selected!=='string'||!Array.isArray(view.expanded)||!view.offsets)return;
 const scenes=new Map(project.story.scenes.map(scene=>[scene.id,scene]));
 const scene=scenes.get(view.sceneId);
 if(!scene)return;

 const events=new Map(project.story.events.map(event=>[event.id,event]));
 const eventFor=(nodeId:string)=>events.get(nodeId.split(':',2)[1]);
 const filterNodes=(view:Pick<CanvasView,'sceneId'|'expanded'|'offsets'|'selected'>)=>{
  const target=eventFor(view.selected);
  const inScope=target&&(saved.view.scope==='episode'
   ?scenes.get(target.sceneId)?.episodeId===scenes.get(view.sceneId)?.episodeId
   :target.sceneId===view.sceneId);
  return {
   expanded:view.expanded.filter(eventFor),
   offsets:Object.fromEntries(Object.entries(view.offsets).filter(([id])=>eventFor(id))),
   selected:inScope?view.selected:'',
  };
 };
 const nodes=filterNodes(view);
 const bookmark=view.bookmark;
 return {
  ...saved,
  issue:nodes.selected?saved.issue:null,
  view:{...view,...nodes,bookmark:bookmark&&scenes.has(bookmark.sceneId)
   ?{...bookmark,...filterNodes(bookmark)}
   :undefined},
 };
}

export function rememberRefreshView(state:RefreshView) {
 try {
  window.sessionStorage.setItem(key(state.projectId),JSON.stringify(state));
 } catch {
  // Browser storage can be disabled or full.
 }
}
