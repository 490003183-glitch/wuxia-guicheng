import type {Project,Anchor} from './model';
export interface CoverageUnit {unitId:string;start:number;end:number;eventIds:string[];status:'registered'|'needs-review';note:string}
export interface SourceCoverage {episodeId:string;sourceId:string;sourceHash:string;method:string;authorCoverageConfirmed:boolean;primaryUnits:CoverageUnit[];supportingParagraphs:{start:number;end:number;role:string;note:string}[];status:string;notice:string}
/** Registration is auditable and version bound; never equates to author sign-off. */
export function coverageReport(p:Project){
 const sources=new Map(p.story.sources.map(s=>[s.id,s])),events=new Map(p.story.events.map(e=>[e.id,e]));
 return (p.story.coverage||[]).map(c=>{
  const src=sources.get(c.sourceId),staleSource=!src||src.sha256!==c.sourceHash;
  const units=c.primaryUnits.map(u=>{const missing=u.eventIds.filter(id=>!events.has(id)),stale=staleSource||!!missing.length||u.eventIds.some(id=>events.get(id)?.sourceNeedsReview);return {...u,stale,missing,anchor:src?{sourceId:src.id,start:u.start,end:u.end,quote:src.text.split('\n').slice(u.start-1,u.end).join('\n')} as Anchor:null};});
  return {...c,units,total:units.length,registered:units.filter(u=>!u.stale).length,questions:units.filter(u=>u.status==='needs-review').length,stale:units.filter(u=>u.stale).length};
 });
}
