import type {Dialogue} from "./dialogue";

export type Value = null | boolean | number | string | Value[] | {[key:string]:Value};
export type StateStatus='known'|'unknown'|'conflict';
export interface Provenance {kind:"evidence"|"derived"|"anchor"|"unresolved";anchorIds:string[];eventIds:string[]}
export interface Assessment {status:"compatible"|"pending"|"conflict";findingIds:string[];sourcePending:boolean}
export interface Fact {provenance?:Provenance;assessment?:Assessment;status:StateStatus; value:Value; blockedBy:string[]; evidence:string[]; claimed?:Value}
export type State=Record<string,Fact>;
export interface Anchor{sourceId:string;start:number;end:number;quote:string}
export interface Source{path?:string;sourceType?:string;acceptance?:string;edition?:string;id:string;name:string;text:string;sha256:string;importedAt?:string}
export interface Entity{id:string;name:string;type:string;parentId?:string;aliases?:unknown[]}
export interface Condition{entityId:string;field:string;op:'eq'|'neq'|'gte'|'lte'|'in'|'known';value:Value;label?:string;gap?:boolean}
export interface Effect{basis?:'evidence'|'derived';entityId:string;field:string;op:'set'|'unset'|'assert'|'move';value:Value;dependsOn?:number[];reason?:string;mode?:'whole'|'independent'|'unspecified'|'omitted'|'route';bindingField?:string}
export interface Temporal{after:string[];simultaneous:string[]}
export type EventType='fact'|'dialogue'|'audience';
export type EditTimeBasis='cut'|'authored'|'estimate';
export interface EditTiming{start?:number;duration?:number;basis:EditTimeBasis;note?:string;alignTo?:string;independent?:true;dialogueSpan?:string[]}
export interface SceneDuration{seconds:number;basis:EditTimeBasis;note?:string}
export interface AudienceLoop{id:string;question:string;closedBy?:string}
export interface EditTimelineView{zoom:number;scrollX:number;position:number;scrollY?:number;hidden?:EventType[]}
export interface StoryEvent{eventType?:EventType;dialogue?:Dialogue|null;audience?:{entityId:string;reveal:string};editTiming?:EditTiming;openLoops?:AudienceLoop[];subjectIds?:string[];subjectStatus?:'known'|'unknown';action?:any;extraction?:{method:string;authorization:string;provisional?:boolean};id:string;title:string;sceneId:string;order:number;participants:string[];conditions:Condition[];effects:Effect[];layer:string;confidence:string;anchor?:Anchor|null;after?:string[];storyTime?:string;notes?:string;temporal?:Temporal;sourceNeedsReview?:boolean;origin?:'manual'|'ai';authorConfirmation?:{confirmed:boolean;reason:string}}
export interface Episode{sourceStatus?:string;edition?:string;currentSourceId?:string;id:string;title:string;order:number}
export interface Scene{episodeId:string;registration?:{status:'unreviewed'|'partial'|'reviewed';reason:string};id:string;title:string;order:number;timeRelation?:string;editDuration?:SceneDuration}
export interface Triage{status:'open'|'resolved'|'accepted'|'falsePositive';reason:string}
export interface Finding{id:string;eventId:string;eventIds?:string[];entityId?:string;field?:string;kind:'unknown'|'conflict'|'affected'|'review';title:string;detail:string;origin:'machine'|'manual';anchor?:Anchor;triage:Triage;blockedBy?:string[];affectedEvents?:string[];affectedTruncated?:boolean;claims?:any[]}
export interface UserAnchor{id:string;eventId:string;entityId:string;field:string;value:Value;reason:string;active:boolean;createdAt:string;manuscript:{status:"pending"|"matched";anchor?:Anchor};history:{action:"created"|"revoked"|"restored"|"source-matched";at:string;reason:string}[]}
export interface AnchorApplication{anchorId:string;eventId:string;entityId:string;field:string;previous:Fact;current:Fact;sourcePending:boolean}
export interface Snapshot{anchorApplications?:AnchorApplication[];eventId:string;before:State;after:State;changes:string[];checks:any[];findingIds:string[];simultaneousGroup?:string[]}
export interface Result{calculation?:any;errors:string[];events:StoryEvent[];snapshots:Snapshot[];findings:Finding[];manual:Finding[];state:State;sourceChecks:{id:string;valid:boolean}[];executionNote?:string;simulation?:{eventIds:string[];notice:string}}
export interface Story {coverage?:import("./coverage").SourceCoverage[];reviews?:import("./reviews").ReviewReceipt[];timePolicy?:'presentation-assumption'|'partial-order';episodes:Episode[];baselineNotes?:any[];imports?:{episodeId:string;projectId:string;factHash:string;at:string;reason:string;revisions:Project["revisions"]}[];userAnchors?:UserAnchor[];title:string;version:string;sources:Source[];entities:Entity[];scenes:Scene[];events:StoryEvent[];initialFacts:any[];relations:{from:string;to:string;type:string}[];constraints:any[];manualFindings:any[];triage:Record<string,Triage>;currentSourceId?:string}
export interface Viewport{x:number;y:number;zoom:number}
export interface CanvasView{timeline?:'edit'|'tree';editView?:EditTimelineView;scope?:'scene'|'episode';panels?:{navigation:boolean;inspector:boolean;issues:boolean};sceneId:string;basis:'presentation'|'story';expanded:string[];offsets:Record<string,number>;selected:string;viewport:Viewport;showCausal:boolean;bookmark?:{expanded:string[];offsets:Record<string,number>;viewport:Viewport;selected:string;sceneId:string;basis:'presentation'|'story'}}
export interface SceneCreative{intent:string;emotion:string;dialogue:string;rhythm:string;suspense:string;foreshadowing:string;draft:string;stage:string}
export interface Metric{id:string;sceneId:string;date:string;tokens:number;reworkRounds:number;maintenanceMinutes:number;missedIssues:number;note:string}
export interface Project{schemaVersion:4;projectId:string;revisions:{id:string;parent:string|null;at:string;reason:string;factHash:string;ruleHash:string}[];story:Story;view:CanvasView;creative:Record<string,SceneCreative>;metrics:Metric[];migration?:{from:number;legacyLayout?:unknown}}
export interface NodeData extends Record<string,unknown>{kind:'event'|'entity'|'group'|'field'|'evidence';title:string;subtitle:string;eventId:string;entityId?:string;field?:string;provenanceLabel?:string;assessmentLabel?:string;status:string;findings:Finding[];expandable:boolean;expanded:boolean;depth:number;detail?:string;onToggle?:(id:string)=>void;onSelect?:(id:string)=>void;onIssue?:(id:string)=>void}
export const emptyCreative=():SceneCreative=>({intent:'',emotion:'',dialogue:'',rhythm:'',suspense:'',foreshadowing:'',draft:'',stage:'确定意图'});
