import type {Project,StoryEvent} from './model';
/** Advisory only: participants may be affected observers, not the actor. Source context still needs reading. */
export function titleNameSuggestion(p:Project,e:StoryEvent):string[]{
 const personNames=p.story.entities.filter(x=>x.type==='人物'&&/^[\u3400-\u9fff]{2,5}$/.test(x.name)&&!['观众','匿名者','未知人物'].includes(x.name)).map(x=>x.name);
 if(personNames.some(n=>e.title.includes(n)))return [];
 const ids=new Set([...e.participants,...e.effects.map(x=>x.entityId),...e.conditions.map(x=>x.entityId)]);
 return [...new Set(p.story.entities.filter(x=>ids.has(x.id)&&personNames.includes(x.name)).map(x=>x.name))];
}
export function auditTitles(p:Project){return p.story.events.flatMap(e=>{const names=titleNameSuggestion(p,e);return names.length?[{eventId:e.id,title:e.title,possiblePeople:names,notice:'请结合原句核对动作主体；人物可能只是受影响者，不能自动加名。'}]:[]})}
