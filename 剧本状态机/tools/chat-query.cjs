'use strict';

// Inputs come from one read transaction. This process has no persistence API.
const fs = require('node:fs');
const { ReplaySession } = require('../build/global-engine.cjs');
const { timelineEventType, audienceIds, queryLoops } = require('../build/engine.cjs');

function query({ project, automaticCalculation, plan, focus }) {
  const { story } = project;
  const events = new Map(story.events.map(event => [event.id, event]));
  const scenes = new Map(story.scenes.map(scene => [scene.id, scene]));
  const viewers = audienceIds(story);
  const names = new Map(story.entities.map(entity => [entity.id, entity.name]));
  const term = plan.term || '';
  const inScope = e => (!plan.episode || scenes.get(e.sceneId)?.episodeId === plan.episode)
    && (!plan.scene || e.sceneId === plan.scene);
  const byOrder = (a, b) => a.order - b.order;
  function card(event) {
    const anchor = event.anchor;
    return {
      eventId: event.id, title: event.title, episode: scenes.get(event.sceneId)?.episodeId,
      scene: event.sceneId, quote: event.dialogue?.text ?? anchor?.quote ?? '',
      source: anchor ? {id:anchor.sourceId, start:anchor.start, end:anchor.end} : undefined,
      confidence: event.confidence, sourceNeedsReview: !!event.sourceNeedsReview,
      speaker: names.get(event.dialogue?.speakerId)
    };
  }
  function resolveEntity(value) {
    if (!value) return '';
    const matches = story.entities.filter(e => [e.id, e.name, ...(e.aliases || [])].includes(value));
    if (matches.length !== 1) throw Error(matches.length ? '对象名称有歧义，请指定对象 ID。' : '未找到这个登记对象：' + value);
    return matches[0].id;
  }
  const entity = resolveEntity(plan.entity);
  const eventId = plan.event || focus.eventId;
  if (plan.episode && !story.episodes.some(e=>e.id===plan.episode)) throw Error('未找到指定集。');
  if (plan.scene && !scenes.has(plan.scene)) throw Error('未找到指定场次。');
  if (plan.kind === 'node') {
    const event = events.get(eventId);
    if (!event) throw Error('请选择一个节点，或给出有效的事件 ID。');
    const session = new ReplaySession();
    const ids = new Set([event.id]);
    let state = {}, findings = [], checkStatus = automaticCalculation?.status || '未核查';
    if (checkStatus === 'completed') {
      session.update(project);
      const result = session.result();
      findings = [...result.findings,...result.manual].filter(f=>f.eventId===event.id || f.eventIds?.includes(event.id));
      const snapshot = session.snapshotAt(event.id);
      const fields = new Set([...snapshot.changes,...event.conditions.map(c=>c.entityId+'::'+c.field),
        ...findings.filter(f=>f.entityId && f.field).map(f=>f.entityId+'::'+f.field)]);
      if (focus.eventId===eventId && focus.field && focus.entityId) fields.add(focus.entityId+'::'+focus.field);
      for (const key of fields) {
        state[key] = {before:snapshot.before[key], after:snapshot.after[key]};
        for(const side of [snapshot.before[key],snapshot.after[key]])
          for(const id of side?.evidence||[]) if(events.has(id)) ids.add(id);
      }
      for(const f of findings) {
        for(const ref of f.blockedBy||[]) {
          const upstream=result.findings.find(other=>other.id===ref);
          if(upstream) ids.add(upstream.eventId);
        }
        for(const id of f.affectedEvents||[]) if(events.has(id)) ids.add(id);
      }
    }
    const records=[...ids].map(id=>card(events.get(id)));
    return {records,total:records.length, facts:{checkStatus,state,conditions:event.conditions,findings:findings.map(
      ({kind,title,detail,blockedBy,affectedEvents,triage})=>({kind,title,detail,blockedBy,affectedEvents,triage}))}};
  }
  let rows;
  if (plan.kind === 'occurrence') {
    if (!term) throw Error('请指明要查的动作。');
    // Wording can differ between a question, the registered title and the source quote.
    const clothing=/^(?:脱衣(?:服)?|脱掉衣服|换衣(?:服)?|换装)$/.test(term);
    const matches=text=>clothing ? /脱(?:掉|下|去)?(?:衣|外套|上衣)|换(?:好|了|上|下)?(?:衣|[^，。；\n]{0,18}蒙面装)|换装/.test(text) : text.includes(term);
    rows=story.events.filter(inScope).filter(event=>!entity||event.participants.includes(entity))
      .map(event=>({...card(event), titleMatch:timelineEventType(event,viewers)==='fact' && matches(event.title),
        quote: matches(event.anchor?.quote||'') ? event.anchor.quote : card(event).quote,
        quoteMatch:matches(event.anchor?.quote||'')||matches(event.dialogue?.text||'')}))
      .filter(row=>row.titleMatch||row.quoteMatch)
      .sort((a,b)=>Number(b.titleMatch)-Number(a.titleMatch)||byOrder(events.get(a.eventId),events.get(b.eventId)));
    if (plan.intent === 'reason') {
      // Keep direct action matches first. Linked earlier events give context but do not prove motive.
      const found=new Set(rows.map(row=>row.eventId));
      for (const action of rows.filter(row=>row.titleMatch).slice(0,4)) {
        for (const id of events.get(action.eventId).after || []) {
          const earlier=events.get(id);
          if (earlier && !found.has(id) && inScope(earlier)) {
            found.add(id);
            rows.push({...card(earlier),detail:'登记在「'+action.title+'」之前，仅供核对上下文'});
          }
        }
      }
    }
  } else if (plan.kind === 'loops') {
    rows=queryLoops(project,{episode:plan.episode,scene:plan.scene,status:plan.status === 'all' ? undefined : plan.status || 'open'})
      .filter(loop=>!term || [loop.title,loop.question].some(s=>s?.includes(term)))
      .map(loop=>({...card(events.get(loop.eventId)), detail:loop.question, closedBy:loop.closure?.eventId}));
  } else if (plan.kind === 'trace') {
    if (!entity) throw Error('请指明要追踪的人物或物件。');
    const session=new ReplaySession();
    session.update(project);
    const traced=[];
    for(let offset=0;;offset+=200) {
      const page=session.trace(entity,offset,200);
      traced.push(...page.rows);
      if(traced.length>=page.total) break;
    }
    rows=traced.filter(row=>inScope(events.get(row.eventId))).map(row=>({...card(events.get(row.eventId)),changes:row.changes}));
    if (plan.field) {
      const key=entity+'::'+plan.field;
      rows=rows.filter(row=>Object.hasOwn(row.changes,key)).map(row=>({...row,changes:{[key]:row.changes[key]}}));
      const first=story.events.filter(inScope).sort(byOrder)[0];
      if(first) {
        const entering=session.snapshotAt(first.id,[entity]).before[key];
        if(entering && !rows.some(row=>row.eventId===first.id)) {
          const origin=(entering.evidence||[]).map(id=>events.get(id)).find(Boolean);
          rows.unshift({...card(origin||first),changes:{[key]:entering},detail:'范围开始时的继承状态'});
        }
      }
    }
  } else {
    rows=story.events.filter(inScope).filter(event=>{
      if (['audience','fact'].includes(plan.kind) && timelineEventType(event,viewers)!==plan.kind) return false;
      if (entity && ![...event.participants,...event.effects.map(f=>f.entityId),event.audience?.entityId].includes(entity)) return false;
      const haystack=[event.title,event.anchor?.quote,event.dialogue?.text,event.audience?.reveal].filter(Boolean).join('\n');
      return !term || haystack.includes(term);
    }).sort(byOrder).map(card);
  }
  return {records:rows.slice(plan.offset,plan.offset+100), total:rows.length};
}
if(require.main===module) {
  try {process.stdout.write(JSON.stringify(query(JSON.parse(fs.readFileSync(0,'utf8')))));}
  catch(error) {process.stderr.write(error.message);process.exitCode=1;}
}
module.exports={query};
