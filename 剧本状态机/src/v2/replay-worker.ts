import {ReplaySession} from './global-engine';
import {questionPack} from './retrieval';
const session=new ReplaySession();let project:any;
self.onmessage=(message:MessageEvent)=>{const {id,kind}=message.data;try{
 if(kind==='trace'){self.postMessage({id,trace:session.trace(message.data.entityId,message.data.offset||0,100)});return;}
 if(kind==='question'){self.postMessage({id,payload:questionPack(project,message.data.query,message.data.eventIds,session.result(),eid=>session.snapshotAt(eid),message.data.budget)});return;}
 if(message.data.project){project=message.data.project;session.update(project);}
 if(!project)throw Error('尚未载入项目');const result=session.result({sceneId:message.data.sceneId,episodeId:message.data.episodeId});result.events=[];
 self.postMessage({id,result});
}catch(e){self.postMessage({id,error:e.message});}};
