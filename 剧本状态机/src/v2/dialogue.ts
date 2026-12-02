import type {StoryEvent} from './model';

export const dialogueChannels = {
 'in-person':'当面',
 comms:'通讯',
 broadcast:'广播',
 voiceover:'旁白',
 other:'其他',
} as const;

export type DialogueChannel = keyof typeof dialogueChannels;

export interface Dialogue {
 speakerId:string|null;
 text:string;
 addresseeIds?:string[];
 heardByIds?:string[];
 channel?:DialogueChannel;
}

export function dialogueErrors(event:StoryEvent, entityIds:ReadonlySet<string>):string[] {
 const prefix = event.id+' 台词事件：';
 if (event.eventType!==undefined && !['fact','dialogue','audience'].includes(event.eventType)) {
  return [event.id+' 事件分类无效'];
 }
 const line = event.dialogue;
 if (event.eventType!=='dialogue') {
  return line==null ? [] : [event.id+' 独立台词内容须使用台词事件分类'];
 }
 if (!line || typeof line!=='object' || Array.isArray(line))return [prefix+'请登记台词'];
 const errors:string[]=[];
 if (typeof line.text!=='string' || !line.text.trim() || line.text.includes('\0'))errors.push(prefix+'逐字台词不能为空或包含空字符');
 const speaker = line.speakerId;
 if (speaker===null) {
  if (event.confidence!=='candidate' || event.subjectStatus!=='unknown')errors.push(prefix+'说话人未知，只能登记为主体待核对的候选');
 } else if (typeof speaker!=='string' || !entityIds.has(speaker)) {
  errors.push(prefix+'说话人必须使用有效对象 ID');
 } else if (event.subjectStatus!=='known' || event.subjectIds?.length!==1 || event.subjectIds[0]!==speaker
            || !event.participants?.includes(speaker)) {
  errors.push(prefix+'每次发话有一名说话人，须登记为唯一主体并列入参与对象');
 }
 for (const [label, ids] of [['接收对象',line.addresseeIds], ['实际听见',line.heardByIds]] as const) {
  if (ids!==undefined && (!Array.isArray(ids) || ids.some(id=>typeof id!=='string'||!entityIds.has(id))
     || new Set(ids).size!==ids.length)) {
   errors.push(prefix+label+'须使用不重复的有效对象 ID');
  }
 }
 if (line.channel!==undefined && !Object.hasOwn(dialogueChannels,line.channel))errors.push(prefix+'传达方式无效');
 return errors;
}
