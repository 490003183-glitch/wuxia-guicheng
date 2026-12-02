"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key2 of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key2) && key2 !== except)
        __defProp(to, key2, { get: () => from[key2], enumerable: !(desc = __getOwnPropDesc(from, key2)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/v2/engine.ts
var engine_exports = {};
__export(engine_exports, {
  EFFECTS: () => EFFECTS,
  OPS: () => OPS,
  audienceIds: () => audienceIds,
  changedImpact: () => changedImpact,
  condition: () => condition,
  contextPack: () => contextPack,
  copy: () => copy,
  defaultView: () => defaultView,
  impactFromResults: () => impactFromResults,
  key: () => key,
  migrate: () => migrate,
  parseScript: () => parseScript,
  planEditTimeline: () => planEditTimeline,
  queryLoops: () => queryLoops,
  read: () => read,
  run: () => run,
  sha256: () => sha256,
  simulateCandidates: () => simulateCandidates,
  timelineEventType: () => timelineEventType,
  validate: () => validate,
  visibleEvent: () => visibleEvent
});
module.exports = __toCommonJS(engine_exports);

// src/v2/subjects.ts
function subjectLabel(entity) {
  return entity.name.replace(/^(模拟中的|童年回忆中的)/, "").replace(/（[^）]*）$/, "").trim();
}
function subjectErrors(p, e) {
  const problems = [], ids = e.subjectIds, status = e.subjectStatus;
  if (!Array.isArray(ids) || ids.some((x) => typeof x !== "string" || !x.trim()) || new Set(ids).size !== ids.length) return [e.id + " \u4E8B\u4EF6\u4E3B\u4F53\u987B\u4E3A\u4E0D\u91CD\u590D\u7684\u5BF9\u8C61 ID \u5217\u8868\uFF08\u672A\u77E5\u586B\u7A7A\u5217\u8868\uFF09"];
  if (status !== "known" && status !== "unknown") return [e.id + " \u5FC5\u987B\u660E\u786E\u4E3B\u4F53\u72B6\u6001\uFF1Aknown \u6216 unknown"];
  if (status === "unknown") {
    if (e.confidence !== "candidate") problems.push(e.id + " \u4E3B\u4F53\u672A\u77E5\u53EA\u80FD\u4FDD\u5B58\u4E3A\u5F85\u6838\u5BF9\u5019\u9009\uFF0C\u4E0D\u80FD\u6210\u4E3A\u5DF2\u786E\u8BA4\u4E8B\u4EF6");
    if (ids.length) problems.push(e.id + " \u4E3B\u4F53\u672A\u77E5\u65F6\u4E0D\u80FD\u586B\u5DF2\u77E5\u4E3B\u4F53 ID");
    if (!/待核对主体[：:]\s*\S+/.test(e.title)) problems.push(e.id + " \u4E3B\u4F53\u672A\u77E5\u7684\u5019\u9009\u6807\u9898\u987B\u4EE5\u201C\u5F85\u6838\u5BF9\u4E3B\u4F53\uFF1A\u5177\u4F53\u5185\u5BB9\u201D\u6807\u6CE8");
    return problems;
  }
  if (!ids.length) return [e.id + " \u5DF2\u77E5\u4E3B\u4F53\u4E0D\u80FD\u4E3A\u7A7A\uFF0C\u8BF7\u586B\u5199\u7A33\u5B9A\u5BF9\u8C61 ID"];
  const entities = new Map(p.story.entities.map((x) => [x.id, x]));
  for (const id of ids) {
    const subject = entities.get(id);
    if (!e.participants.includes(id)) problems.push(e.id + " \u4E3B\u4F53 " + id + " \u5FC5\u987B\u540C\u65F6\u767B\u8BB0\u4E3A\u53C2\u4E0E\u5BF9\u8C61");
    if (!subject) {
      problems.push(e.id + " \u4E8B\u4EF6\u4E3B\u4F53 ID \u4E0D\u5B58\u5728\uFF1A" + id);
      continue;
    }
    const label = subjectLabel(subject);
    if (!label || !e.title.includes(label)) problems.push(e.id + " \u6807\u9898\u987B\u5305\u542B\u4E3B\u4F53\u540D\u79F0\u201C" + label + "\u201D\uFF08" + id + "\uFF09");
  }
  let description = e.title;
  for (const id of ids) {
    const entity = entities.get(id);
    if (entity) description = description.split(subjectLabel(entity)).join("");
  }
  if (description.replace(/[\s\p{P}\p{S}]/gu, "").length < 2) problems.push(e.id + " \u6807\u9898\u9664\u4E3B\u4F53\u540D\u79F0\u5916\u8FD8\u987B\u8BF4\u660E\u52A8\u4F5C\u6216\u7ED3\u679C");
  return problems;
}

// src/v2/dependencies.ts
function rulesIndex(story) {
  const global = [], byEvent = /* @__PURE__ */ new Map();
  for (const c of story.constraints) {
    if (!c.eventIds?.length) global.push(c);
    else for (const id of c.eventIds) {
      if (!byEvent.has(id)) byEvent.set(id, []);
      byEvent.get(id).push(c);
    }
  }
  return (id) => [...global, ...byEvent.get(id) || []];
}
function accesses(e, rules) {
  const reads = new Set(e.conditions.map((c) => c.entityId + "::" + c.field)), writes = new Set(e.effects.map((f) => f.entityId + "::" + f.field));
  for (const f of e.effects) {
    if (["assert", "move"].includes(f.op)) reads.add(f.entityId + "::" + f.field);
    if (f.op === "move") {
      reads.add(f.entityId + "::" + (f.bindingField || "attachedTo"));
      writes.add(f.entityId + "::" + (f.bindingField || "attachedTo"));
    }
  }
  for (const c of rules) {
    for (const x of [...c.when || [], ...c.checks || []]) reads.add(x.entityId + "::" + x.field);
    if (c.duration) reads.add(c.duration.entityId + "::" + c.duration.field);
  }
  return { reads, writes };
}
function temporalUncertainty(story, plan) {
  const output = {};
  if (story.timePolicy !== "partial-order") return output;
  const rules = rulesIndex(story), used = /* @__PURE__ */ new Map();
  for (const group of plan.ordered) for (const e of plan.groups.get(group)) {
    const a = accesses(e, rules(e.id));
    for (const x of story.userAnchors || []) if (x.active && x.eventId === e.id) a.writes.add(x.entityId + "::" + x.field);
    for (const k of /* @__PURE__ */ new Set([...a.reads, ...a.writes])) {
      if (!used.has(k)) used.set(k, { groups: [], writers: /* @__PURE__ */ new Set(), events: [] });
      const u = used.get(k);
      if (u.groups.at(-1) !== group) u.groups.push(group);
      u.events.push(e.id);
      if (a.writes.has(k)) u.writers.add(group);
    }
  }
  function precedes(a, b) {
    const todo = [b], seen = /* @__PURE__ */ new Set();
    while (todo.length) {
      const id = todo.pop();
      if (id === a) return true;
      if (seen.has(id)) continue;
      seen.add(id);
      todo.push(...plan.parents.get(id) || []);
    }
    return false;
  }
  const positions = new Map(plan.ordered.map((id, i) => [id, i]));
  for (const [k, u] of used) {
    if (!u.writers.size) continue;
    const writers = u.groups.filter((g) => u.writers.has(g));
    let uncertain = false;
    for (let i = 1; i < writers.length; i++) if (!precedes(writers[i - 1], writers[i])) {
      uncertain = true;
      break;
    }
    if (!uncertain) {
      let j = 0;
      for (const g of u.groups) {
        while (j < writers.length && positions.get(writers[j]) < positions.get(g)) j++;
        if (u.writers.has(g)) continue;
        if (j > 0 && !precedes(writers[j - 1], g) || j < writers.length && !precedes(g, writers[j])) {
          uncertain = true;
          break;
        }
      }
    }
    if (uncertain) for (const id of u.events) (output[id] ??= []).push(k);
  }
  return output;
}
function attachDownstream(findings, limit = 200) {
  const children = /* @__PURE__ */ new Map();
  for (const f of findings) for (const id of f.blockedBy || []) {
    if (!children.has(id)) children.set(id, []);
    children.get(id).push(f);
  }
  for (const f of findings) {
    delete f.affectedTruncated;
    const todo = [f.id], seen = /* @__PURE__ */ new Set([f.id]), events = /* @__PURE__ */ new Set();
    while (todo.length && events.size < limit) {
      for (const g of children.get(todo.pop()) || []) if (!seen.has(g.id)) {
        seen.add(g.id);
        events.add(g.eventId);
        todo.push(g.id);
        if (events.size >= limit) break;
      }
    }
    f.affectedEvents = [...events];
    if (todo.length) f.affectedTruncated = true;
  }
}

// src/v2/deadline.ts
var REPLAY_TIMEOUT_MS = 1e4;
var timeoutMessage = "\u81EA\u52A8\u6F14\u7B97\u8D85\u8FC7 10 \u79D2\uFF0C\u7ED3\u679C\u672A\u5B8C\u6210\uFF1B\u4FEE\u6539\u5DF2\u4FDD\u7559\uFF0C\u9700\u8981\u4F18\u5316\u7A0B\u5E8F\u3002\u53EF\u91CD\u8BD5\u5E76\u4FDD\u7559\u672C\u6B21\u6027\u80FD\u8BB0\u5F55\u3002";
function deadlineCheck(start, budget = REPLAY_TIMEOUT_MS) {
  if (performance.now() - start >= budget) throw Error(timeoutMessage);
}

// src/v2/dialogue.ts
var dialogueChannels = {
  "in-person": "\u5F53\u9762",
  comms: "\u901A\u8BAF",
  broadcast: "\u5E7F\u64AD",
  voiceover: "\u65C1\u767D",
  other: "\u5176\u4ED6"
};
function dialogueErrors(event, entityIds) {
  const prefix = event.id + " \u53F0\u8BCD\u4E8B\u4EF6\uFF1A";
  if (event.eventType !== void 0 && !["fact", "dialogue", "audience"].includes(event.eventType)) {
    return [event.id + " \u4E8B\u4EF6\u5206\u7C7B\u65E0\u6548"];
  }
  const line = event.dialogue;
  if (event.eventType !== "dialogue") {
    return line == null ? [] : [event.id + " \u72EC\u7ACB\u53F0\u8BCD\u5185\u5BB9\u987B\u4F7F\u7528\u53F0\u8BCD\u4E8B\u4EF6\u5206\u7C7B"];
  }
  if (!line || typeof line !== "object" || Array.isArray(line)) return [prefix + "\u8BF7\u767B\u8BB0\u53F0\u8BCD"];
  const errors = [];
  if (typeof line.text !== "string" || !line.text.trim() || line.text.includes("\0")) errors.push(prefix + "\u9010\u5B57\u53F0\u8BCD\u4E0D\u80FD\u4E3A\u7A7A\u6216\u5305\u542B\u7A7A\u5B57\u7B26");
  const speaker = line.speakerId;
  if (speaker === null) {
    if (event.confidence !== "candidate" || event.subjectStatus !== "unknown") errors.push(prefix + "\u8BF4\u8BDD\u4EBA\u672A\u77E5\uFF0C\u53EA\u80FD\u767B\u8BB0\u4E3A\u4E3B\u4F53\u5F85\u6838\u5BF9\u7684\u5019\u9009");
  } else if (typeof speaker !== "string" || !entityIds.has(speaker)) {
    errors.push(prefix + "\u8BF4\u8BDD\u4EBA\u5FC5\u987B\u4F7F\u7528\u6709\u6548\u5BF9\u8C61 ID");
  } else if (event.subjectStatus !== "known" || event.subjectIds?.length !== 1 || event.subjectIds[0] !== speaker || !event.participants?.includes(speaker)) {
    errors.push(prefix + "\u6BCF\u6B21\u53D1\u8BDD\u6709\u4E00\u540D\u8BF4\u8BDD\u4EBA\uFF0C\u987B\u767B\u8BB0\u4E3A\u552F\u4E00\u4E3B\u4F53\u5E76\u5217\u5165\u53C2\u4E0E\u5BF9\u8C61");
  }
  for (const [label, ids] of [["\u63A5\u6536\u5BF9\u8C61", line.addresseeIds], ["\u5B9E\u9645\u542C\u89C1", line.heardByIds]]) {
    if (ids !== void 0 && (!Array.isArray(ids) || ids.some((id) => typeof id !== "string" || !entityIds.has(id)) || new Set(ids).size !== ids.length)) {
      errors.push(prefix + label + "\u987B\u4F7F\u7528\u4E0D\u91CD\u590D\u7684\u6709\u6548\u5BF9\u8C61 ID");
    }
  }
  if (line.channel !== void 0 && !Object.hasOwn(dialogueChannels, line.channel)) errors.push(prefix + "\u4F20\u8FBE\u65B9\u5F0F\u65E0\u6548");
  return errors;
}

// src/v2/edit-timeline.ts
var maxSeconds = 24 * 60 * 60;
var isSeconds = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= maxSeconds;
var isObject = (value) => !!value && typeof value === "object" && !Array.isArray(value);
var isText = (value) => typeof value === "string" && !!value.trim();
var isBasis = (value) => ["cut", "authored", "estimate"].includes(value);
function visibleEvent(e) {
  return !(e.layer === "\u4F5C\u8005\u6388\u6743\u7684\u6838\u5BF9\u51B3\u5B9A" && e.effects.length === 0);
}
function audienceIds(story) {
  return new Set(story.entities.filter((e) => e.id === "VIEWER" || e.name === "\u89C2\u4F17" || e.type === "\u89C2\u4F17").map((e) => e.id));
}
function timelineEventType(event, viewers) {
  if (event.eventType) return event.eventType;
  if (event.subjectIds?.length === 1 && viewers.has(event.subjectIds[0]) && event.effects.length && event.effects.every((effect) => effect.entityId === event.subjectIds[0])) return "audience";
  return "fact";
}
function validateEditorial(story) {
  const errors = [];
  const events = new Map(story.events.map((event) => [event.id, event]));
  const viewers = audienceIds(story);
  const sections = /* @__PURE__ */ new Map();
  if (story.events.some((event) => event.editTiming?.alignTo || event.editTiming?.dialogueSpan)) {
    const episodeOf = new Map(story.scenes.map((scene) => [scene.id, scene.episodeId]));
    const previousByEpisode = /* @__PURE__ */ new Map(), sectionByEpisode = /* @__PURE__ */ new Map();
    for (const event of [...story.events].sort((a, b) => a.order - b.order)) {
      if (!Array.isArray(event.effects) || !visibleEvent(event)) continue;
      const episode = episodeOf.get(event.sceneId) || "";
      const previous = previousByEpisode.get(episode) || "";
      let section = sectionByEpisode.get(episode) || 0;
      if (previous !== event.sceneId) sectionByEpisode.set(episode, ++section);
      previousByEpisode.set(episode, event.sceneId);
      sections.set(event.id, section);
    }
  }
  for (const scene of story.scenes) {
    const time = scene.editDuration;
    if (time !== void 0 && (!isObject(time) || !isSeconds(time?.seconds) || time.seconds === 0 || !isBasis(time.basis) || time.note !== void 0 && !isText(time.note))) errors.push(scene.id + " \u573A\u6B21\u65F6\u957F\u987B\u4E3A\u6B63\u79D2\u6570\u5E76\u767B\u8BB0\u6765\u6E90");
  }
  for (const event of story.events) {
    const { id, audience, editTiming: time, openLoops } = event;
    if (event.eventType === "audience") {
      if (!isObject(audience) || !isText(audience?.reveal) || !viewers.has(audience.entityId))
        errors.push(id + " \u89C2\u4F17\u77E5\u6653\u4E8B\u4EF6\u987B\u767B\u8BB0\u89C2\u4F17 ID \u548C\u672C\u6B21\u63ED\u793A\u5185\u5BB9");
      else if (event.subjectIds?.length !== 1 || event.subjectIds[0] !== audience.entityId || event.subjectStatus !== "known" || !event.participants?.includes(audience.entityId) || event.effects?.some((effect) => effect.entityId !== audience.entityId))
        errors.push(id + " \u89C2\u4F17\u77E5\u6653\u4E8B\u4EF6\u4EC5\u4EE5\u89C2\u4F17\u4E3A\u4E3B\u4F53\uFF0C\u72B6\u6001\u53D8\u5316\u9650\u4E8E\u89C2\u4F17");
    } else if (audience !== void 0) errors.push(id + " \u63ED\u793A\u5185\u5BB9\u987B\u4F7F\u7528\u89C2\u4F17\u77E5\u6653\u4E8B\u4EF6\u5206\u7C7B");
    if (time !== void 0) {
      if (!isObject(time) || !isBasis(time?.basis) || time.start !== void 0 && !isSeconds(time.start) || time.duration !== void 0 && !isSeconds(time.duration) || time.note !== void 0 && !isText(time.note) || time.start === void 0 && time.duration === void 0 && time.alignTo === void 0 && time.independent !== true && time.dialogueSpan === void 0)
        errors.push(id + " \u526A\u8F91\u65F6\u95F4\u987B\u767B\u8BB0\u975E\u8D1F\u79D2\u6570\u6216\u5BF9\u9F50\u8282\u70B9\u53CA\u6765\u6E90");
      if (time?.dialogueSpan !== void 0) {
        const linked = time.dialogueSpan;
        if (timelineEventType(event, viewers) !== "fact" || !visibleEvent(event) || time.start !== void 0 || time.duration !== void 0 || recordedDuration(event) !== void 0 || !Array.isArray(linked) || !linked.length || new Set(linked).size !== linked.length) {
          errors.push(id + " \u968F\u53F0\u8BCD\u8BA1\u65F6\u4EC5\u7528\u4E8E\u4E8B\u5B9E\u4E8B\u4EF6\uFF0C\u987B\u9009\u62E9\u4E0D\u91CD\u590D\u7684\u5173\u8054\u53F0\u8BCD\uFF0C\u5E76\u6E05\u7A7A\u624B\u586B\u8D77\u6B62");
        } else if (linked.some((lineId) => {
          const line = events.get(lineId);
          return !line || line.eventType !== "dialogue" || !visibleEvent(line) || line.sceneId !== event.sceneId || sections.get(lineId) !== sections.get(id);
        })) errors.push(id + " \u968F\u65F6\u957F\u5173\u8054\u7684\u53F0\u8BCD\u987B\u5728\u540C\u573A\u7684\u540C\u4E00\u6B21\u5448\u73B0\u4E2D");
      }
      if (time?.independent !== void 0 && (time.independent !== true || event.eventType !== "dialogue" || time.alignTo !== void 0))
        errors.push(id + " \u72EC\u7ACB\u6392\u5E03\u4EC5\u7528\u4E8E\u672A\u6307\u5B9A\u5BF9\u9F50\u8282\u70B9\u7684\u53F0\u8BCD");
      if (time?.alignTo !== void 0) {
        const target = events.get(time.alignTo);
        if (!target || target.id === id || target.sceneId !== event.sceneId || !visibleEvent(target) || timelineEventType(event, viewers) === "fact" || timelineEventType(target, viewers) !== "fact")
          errors.push(id + " \u53F0\u8BCD\u6216\u89C2\u4F17\u77E5\u6653\u987B\u5BF9\u9F50\u5230\u540C\u573A\u7684\u4E8B\u5B9E\u4E8B\u4EF6");
        else if (sections.get(target.id) !== sections.get(id)) errors.push(id + " \u5BF9\u9F50\u4E8B\u4EF6\u987B\u5728\u573A\u6B21\u540C\u4E00\u6B21\u5448\u73B0\u4E2D\uFF0C\u4EA4\u53C9\u526A\u8F91\u540E\u7684\u7247\u6BB5\u8BF7\u5355\u72EC\u767B\u8BB0\u65F6\u7801");
        else if (target.editTiming?.dialogueSpan?.length && time.start === void 0)
          errors.push(id + " \u968F\u53F0\u8BCD\u751F\u6210\u7684\u4E8B\u5B9E\u533A\u95F4\u4E0D\u80FD\u53CD\u8FC7\u6765\u51B3\u5B9A\u4E8B\u4EF6\u8D77\u70B9\uFF0C\u8BF7\u586B\u5199\u5F00\u59CB\u79D2\u6216\u53D6\u6D88\u5BF9\u9F50");
      }
    }
    if (openLoops === void 0) continue;
    if (!Array.isArray(openLoops) || openLoops.length > 100) {
      errors.push(id + " \u5F00\u73AF\u987B\u4E3A\u6700\u591A 100 \u9879\u7684\u5217\u8868");
      continue;
    }
    const ids = /* @__PURE__ */ new Set();
    for (const loop of openLoops) {
      if (!isObject(loop) || !isText(loop?.id) || ids.has(loop.id) || !isText(loop.question)) {
        errors.push(id + " \u5F00\u73AF\u987B\u6709\u4E0D\u91CD\u590D\u7684 ID \u548C\u89C2\u4F17\u671F\u5F85\u7684\u95EE\u9898");
        continue;
      }
      ids.add(loop.id);
      if (loop.closedBy !== void 0) {
        const target = events.get(loop.closedBy);
        if (!target || !visibleEvent(target) || target.confidence === "candidate" || target.order <= event.order)
          errors.push(id + " \u95ED\u73AF\u8282\u70B9\u987B\u4E3A\u5448\u73B0\u987A\u5E8F\u66F4\u665A\u7684\u6709\u6548\u4E8B\u4EF6\uFF1A" + loop.closedBy);
      }
    }
  }
  return errors.slice(0, 40);
}
function queryLoops(p, filter = {}) {
  const events = new Map(p.story.events.map((event) => [event.id, event]));
  const scenes = new Map(p.story.scenes.map((scene) => [scene.id, scene]));
  return p.story.events.flatMap((event) => {
    const episodeId = scenes.get(event.sceneId)?.episodeId;
    if (filter.episode && filter.episode !== episodeId || filter.scene && filter.scene !== event.sceneId) return [];
    return (event.openLoops || []).flatMap((loop) => {
      const status = loop.closedBy ? "closed" : "open";
      if (filter.status && filter.status !== status || filter.event && ![event.id, loop.closedBy].includes(filter.event)) return [];
      const close = loop.closedBy ? events.get(loop.closedBy) : void 0;
      return [{
        ...loop,
        status,
        eventId: event.id,
        title: event.title,
        question: loop.question,
        order: event.order,
        sceneId: event.sceneId,
        episodeId,
        closure: close ? { eventId: close.id, title: close.title, sceneId: close.sceneId, episodeId: scenes.get(close.sceneId)?.episodeId } : void 0
      }];
    });
  }).sort((a, b) => a.order - b.order);
}
var estimateDialogue = (text) => {
  const words = (text.match(/[A-Za-z0-9]+/g) || []).length;
  const syllables = (text.match(/[\p{Script=Han}]/gu) || []).length;
  const other = (text.match(/[\p{L}]/gu) || []).length - syllables - (text.match(/[A-Za-z]/g) || []).length;
  const pauses = (text.match(/[，、。；！？…,.!?]/g) || []).length;
  return Math.max(0.5, Math.round((syllables / 4 + other / 8 + words / 2.6 + pauses * 0.2) * 2) / 2);
};
var recordedDuration = (event) => {
  const effect = event.effects.find((f) => f.field === "blackSeconds" && f.op === "set" && isSeconds(f.value) && f.value > 0);
  return event.confidence === "candidate" ? void 0 : effect?.value;
};
function planEditTimeline(p) {
  const viewers = audienceIds(p.story);
  const selected = p.story.scenes.find((scene) => scene.id === p.view.sceneId);
  const wholeEpisode = p.view.scope === "episode";
  const scenes = new Map(p.story.scenes.filter((scene) => scene.episodeId === selected?.episodeId).map((scene) => [scene.id, scene]));
  const events = p.story.events.filter((event) => scenes.has(event.sceneId) && visibleEvent(event)).sort((a, b) => a.order - b.order);
  const groups = [];
  for (const event of events) {
    if (groups.at(-1)?.scene.id !== event.sceneId) groups.push({ scene: scenes.get(event.sceneId), events: [] });
    groups.at(-1).events.push(event);
  }
  const shown = new Set(groups.map((group) => group.scene.id));
  for (const scene of [...scenes.values()].sort((a, b) => a.order - b.order)) {
    if (shown.has(scene.id)) continue;
    const index = groups.findIndex((group) => group.scene.order > scene.order);
    groups.splice(index < 0 ? groups.length : index, 0, { scene, events: [] });
  }
  const runs = /* @__PURE__ */ new Map();
  for (const { scene } of groups) runs.set(scene.id, (runs.get(scene.id) || 0) + 1);
  const used = /* @__PURE__ */ new Map(), clips = [], segments = [];
  let elapsed = 0, elapsedProvisional = false;
  for (const { scene, events: section } of groups) {
    if (!wholeEpisode && scene.id !== selected?.id) continue;
    const sectionIds = new Set(section.map((event) => event.id));
    const sceneUsed = used.get(scene.id) || 0;
    const remaining = runs.get(scene.id) - 1;
    runs.set(scene.id, remaining);
    const aligned = /* @__PURE__ */ new Map(), anchors = /* @__PURE__ */ new Map();
    const sourceAligned = /* @__PURE__ */ new Set(), sourceFacts = /* @__PURE__ */ new Map();
    const spanLines = new Set(section.flatMap((event) => event.editTiming?.dialogueSpan || []));
    for (const event of section) {
      if (!event.anchor || event.confidence === "candidate" || event.editTiming?.dialogueSpan?.length || timelineEventType(event, viewers) !== "fact") continue;
      const matches = sourceFacts.get(event.anchor.sourceId);
      if (matches) matches.push(event);
      else sourceFacts.set(event.anchor.sourceId, [event]);
    }
    for (const event of section) {
      const explicit = event.editTiming?.alignTo;
      const quote = event.anchor, speaker = event.dialogue?.speakerId;
      let id = explicit && sectionIds.has(explicit) ? explicit : void 0;
      if (!explicit && event.editTiming?.start === void 0 && !event.editTiming?.independent && !spanLines.has(event.id) && event.eventType === "dialogue" && event.confidence !== "candidate" && quote && speaker) {
        const matches = sourceFacts.get(quote.sourceId)?.filter((f) => f.participants.includes(speaker) && f.anchor.start <= quote.start && f.anchor.end >= quote.end);
        if (matches?.length === 1) {
          id = matches[0].id;
          sourceAligned.add(event.id);
        }
      }
      if (id) {
        anchors.set(event.id, id);
        const members = aligned.get(id);
        if (members) members.push(event);
        else aligned.set(id, [event]);
      }
    }
    const budget = remaining === 0 && scene.editDuration ? { ...scene.editDuration, seconds: Math.max(0, scene.editDuration.seconds - sceneUsed) } : void 0;
    const place = (factor) => {
      let cursor2 = 0;
      const result2 = [];
      const add = (event, fallback, alignment) => {
        const type = timelineEventType(event, viewers), time = event.editTiming, recorded = recordedDuration(event);
        const followsDialogue = !!time?.dialogueSpan?.length;
        const duration2 = followsDialogue ? 0 : time?.duration ?? recorded ?? (type === "dialogue" ? estimateDialogue(event.dialogue?.text || "") * factor : type === "audience" ? 0 : 2 * factor);
        const durationBasis = followsDialogue ? "dialogue" : time?.duration !== void 0 ? time.basis : recorded !== void 0 ? "recorded" : type === "dialogue" ? "estimate" : "pending";
        const within = time?.start === void 0 ? fallback : Math.max(0, time.start - sceneUsed);
        const fromSource = sourceAligned.has(event.id);
        const startBasis = time?.start !== void 0 ? time.basis : fromSource ? "estimate" : alignment && alignment.start === fallback ? alignment.startBasis : alignment ? "estimate" : "pending";
        result2.push({ event, type, start: within, duration: duration2, startBasis, durationBasis, aligned: !!alignment, ...fromSource ? { sourceAligned: true } : {} });
        cursor2 = Math.max(cursor2, within + duration2);
        return within + duration2;
      };
      for (const event of section) {
        if (anchors.has(event.id)) continue;
        const prior = cursor2;
        const finish = add(event, prior);
        const anchor = result2.at(-1), base = anchor.start;
        const laneEnd = {};
        for (const member of aligned.get(event.id) || []) {
          const type = timelineEventType(member, viewers);
          const end = add(member, laneEnd[type] ?? base, anchor);
          laneEnd[type] = type === "audience" ? base : Math.max(laneEnd[type] ?? base, end);
        }
        cursor2 = Math.max(cursor2, finish);
      }
      return { result: result2, cursor: cursor2 };
    };
    let { result, cursor } = place(1);
    if (budget && cursor) {
      const factor = Math.max(0.65, Math.min(1.5, budget.seconds / cursor));
      if (Math.abs(factor - 1) > 1e-3) ({ result, cursor } = place(factor));
    }
    if (spanLines.size) {
      const byId = new Map(result.map((clip) => [clip.event.id, clip]));
      result = result.map((clip) => {
        const ids = clip.event.editTiming?.dialogueSpan;
        if (!ids?.length) return clip;
        const lines = ids.map((id) => byId.get(id)).filter((line) => !!line);
        const first = lines.reduce((earliest, line) => !earliest || line.start < earliest.start ? line : earliest, void 0);
        if (!first) return clip;
        return {
          ...clip,
          start: first.start,
          startBasis: first.startBasis,
          duration: Math.max(...lines.map((line) => line.start + line.duration)) - first.start
        };
      });
    }
    const duration = Math.max(cursor, budget?.seconds || 0);
    clips.push(...result.map((clip) => ({
      ...clip,
      start: clip.start + elapsed,
      startBasis: elapsedProvisional && ["cut", "authored"].includes(clip.startBasis) ? "estimate" : clip.startBasis
    })));
    const overBudget = !!budget && cursor + sceneUsed > scene.editDuration.seconds + 0.01;
    segments.push({ scene, key: scene.id + ":" + segments.length, start: elapsed, duration, overBudget });
    used.set(scene.id, sceneUsed + duration);
    elapsed += duration;
    elapsedProvisional ||= budget ? budget.basis === "estimate" || overBudget : !result.length || result.some((c) => ["pending", "estimate"].includes(c.startBasis) || ["pending", "estimate"].includes(c.durationBasis));
  }
  const pending = clips.filter((c) => c.startBasis === "pending" || c.durationBasis === "pending").length;
  const estimated = elapsedProvisional || pending > 0 || clips.some((c) => c.durationBasis === "estimate" || c.startBasis === "estimate");
  return { clips, segments, duration: elapsed, estimated, pending };
}

// src/v2/anchors.ts
function validateUserAnchors(story) {
  const errors = [], ids = /* @__PURE__ */ new Set(), active = /* @__PURE__ */ new Set();
  if (story.userAnchors === void 0) return errors;
  if (!Array.isArray(story.userAnchors)) return ["\u7528\u6237\u951A\u5B9A\u5FC5\u987B\u4E3A\u5217\u8868"];
  if (story.userAnchors.length > 4e3) return ["\u7528\u6237\u951A\u5B9A\u8D85\u8FC7 4000 \u9879\u4E0A\u9650"];
  for (const a of story.userAnchors) {
    if (!a || typeof a !== "object") {
      errors.push("\u7528\u6237\u951A\u5B9A\u4E0D\u662F\u5BF9\u8C61");
      continue;
    }
    if (typeof a.id !== "string" || !a.id || a.id.length > 100 || ids.has(a.id)) errors.push("\u951A\u5B9A ID \u65E0\u6548\u6216\u91CD\u590D");
    ids.add(a.id);
    if (!story.events.some((e) => e.id === a.eventId)) errors.push(a.id + " \u951A\u5B9A\u4E8B\u4EF6\u4E0D\u5B58\u5728");
    if (!story.entities.some((e) => e.id === a.entityId)) errors.push(a.id + " \u951A\u5B9A\u5BF9\u8C61\u4E0D\u5B58\u5728");
    if (typeof a.field !== "string" || !a.field.trim() || a.field.length > 200) errors.push(a.id + " \u951A\u5B9A\u5B57\u6BB5\u65E0\u6548");
    if (!Object.hasOwn(a, "value")) errors.push(a.id + " \u5FC5\u987B\u6307\u5B9A\u951A\u5B9A\u503C\uFF0C\u672A\u77E5\u7528 null");
    if (typeof a.reason !== "string" || !a.reason.trim()) errors.push(a.id + " \u951A\u5B9A\u9700\u8981\u4F5C\u8005\u7406\u7531");
    if (typeof a.active !== "boolean" || typeof a.createdAt !== "string" || !Number.isFinite(Date.parse(a.createdAt))) errors.push(a.id + " \u951A\u5B9A\u542F\u7528\u72B6\u6001\u6216\u65E5\u671F\u65E0\u6548");
    if (!Array.isArray(a.history) || !a.history.length || a.history.some((h) => !h || !["created", "revoked", "restored", "source-matched"].includes(h.action) || typeof h.reason !== "string" || !h.reason.trim() || !Number.isFinite(Date.parse(h.at)))) errors.push(a.id + " \u951A\u5B9A\u5386\u53F2\u65E0\u6548");
    if (!a.manuscript || !["pending", "matched"].includes(a.manuscript.status)) errors.push(a.id + " \u539F\u7A3F\u540C\u6B65\u72B6\u6001\u65E0\u6548");
    if (a.manuscript?.status === "matched") {
      const x = a.manuscript.anchor, s = story.sources.find((s2) => s2.id === x?.sourceId);
      if (!s || !Number.isInteger(x?.start) || !Number.isInteger(x?.end) || x.start < 1 || x.end < x.start || x.end > s.text.split("\n").length || typeof x.quote !== "string") errors.push(a.id + " \u539F\u7A3F\u5DF2\u6838\u5BF9\u9700\u8981\u6709\u6548\u539F\u53E5\u951A\u70B9");
    }
    if (a.active) {
      const k = a.eventId + "::" + a.entityId + "::" + a.field;
      if (active.has(k)) errors.push(a.id + " \u540C\u4E00\u4E8B\u4EF6\u540C\u4E00\u5B57\u6BB5\u5B58\u5728\u591A\u4E2A\u6709\u6548\u951A\u5B9A");
      active.add(k);
    }
  }
  return errors;
}
function currentSourceForEvent(story, eventId) {
  const event = story.events.find((e) => e.id === eventId), scene = story.scenes.find((s) => s.id === event?.sceneId), episode = story.episodes?.find((e) => e.id === scene?.episodeId);
  return episode?.currentSourceId || ((story.episodes?.length || 1) === 1 ? story.currentSourceId : void 0);
}
function anchorSourcePending(story, a, badSources) {
  const x = a.manuscript.anchor, s = story.sources.find((s2) => s2.id === x?.sourceId), e = story.events.find((e2) => e2.id === a.eventId);
  return a.manuscript.status !== "matched" || !x || !s || badSources.has(x.sourceId) || !!e?.sourceNeedsReview || !!currentSourceForEvent(story, a.eventId) && currentSourceForEvent(story, a.eventId) !== x.sourceId || s.text.split("\n").slice(x.start - 1, x.end).join("\n") !== x.quote;
}
function anchorFact(a) {
  return { status: a.value === null ? "unknown" : "known", value: a.value, evidence: ["@anchor:" + a.id], blockedBy: [] };
}
function anchorApplication(a, previous, pending) {
  return { anchorId: a.id, eventId: a.eventId, entityId: a.entityId, field: a.field, previous: JSON.parse(JSON.stringify(previous)), current: anchorFact(a), sourcePending: pending };
}

// src/v2/core.ts
var copy = (x) => JSON.parse(JSON.stringify(x));
var key = (e, f) => `${e}::${f}`;
var unknown = () => ({ status: "unknown", value: null, blockedBy: [], evidence: [] });
var read = (s, e, f) => s[key(e, f)] || unknown();
var eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
var OPS = ["eq", "neq", "gte", "lte", "in", "known"];
var EFFECTS = ["set", "assert", "unset", "move"];
function sha256(text) {
  const bytes = new TextEncoder().encode(text), n = bytes.length, len = Math.ceil((n + 9) / 64) * 64;
  const b = new Uint8Array(len);
  b.set(bytes);
  b[n] = 128;
  const dv = new DataView(b.buffer);
  dv.setUint32(len - 8, Math.floor(n / 536870912));
  dv.setUint32(len - 4, n * 8 >>> 0);
  const k = [], h = [];
  let p = 2;
  while (k.length < 64) {
    let prime = true;
    for (let d = 2; d * d <= p; d++) if (p % d === 0) {
      prime = false;
      break;
    }
    if (prime) {
      if (h.length < 8) h.push(Math.sqrt(p) % 1 * 4294967296 | 0);
      k.push(Math.cbrt(p) % 1 * 4294967296 | 0);
    }
    p++;
  }
  const rr = (v, n2) => v >>> n2 | v << 32 - n2, w = new Int32Array(64);
  for (let o = 0; o < len; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getInt32(o + i * 4);
    for (let i = 16; i < 64; i++) {
      let a2 = w[i - 15], b3 = w[i - 2];
      w[i] = w[i - 16] + (rr(a2, 7) ^ rr(a2, 18) ^ a2 >>> 3) + w[i - 7] + (rr(b3, 17) ^ rr(b3, 19) ^ b3 >>> 10) | 0;
    }
    let [a, b2, c, d, e, f, g, z] = h;
    for (let i = 0; i < 64; i++) {
      let t = z + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + (e & f ^ ~e & g) + k[i] + w[i] | 0, u = (rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + (a & b2 ^ a & c ^ b2 & c) | 0;
      z = g;
      g = f;
      f = e;
      e = d + t | 0;
      d = c;
      c = b2;
      b2 = a;
      a = t + u | 0;
    }
    [a, b2, c, d, e, f, g, z].forEach((v, i) => h[i] = h[i] + v | 0);
  }
  return h.map((v) => (v >>> 0).toString(16).padStart(8, "0")).join("");
}
function validateData(p) {
  const errors = [];
  const fail = (m) => {
    if (errors.length < 40) errors.push(m);
  };
  if (!p || typeof p !== "object" || Array.isArray(p)) return ["\u9879\u76EE\u5FC5\u987B\u662F JSON \u5BF9\u8C61"];
  function safe(x, depth = 0) {
    if (depth > 35) {
      fail("\u6570\u636E\u5D4C\u5957\u8FC7\u6DF1");
      return;
    }
    if (x && typeof x === "object") for (const k of Object.keys(x)) {
      if (["__proto__", "prototype", "constructor"].includes(k)) fail("\u542B\u4E0D\u5141\u8BB8\u7684\u5C5E\u6027\uFF1A" + k);
      safe(x[k], depth + 1);
    }
  }
  safe(p);
  if (p.schemaVersion !== 1) fail("\u4E0D\u652F\u6301\u7684 schemaVersion\uFF1B\u5F53\u524D\u652F\u6301 1");
  if (typeof p.title !== "string" || !p.title.trim()) fail("\u7F3A\u5C11\u9879\u76EE\u540D\u79F0");
  const sets = {};
  for (const name of ["sources", "entities", "scenes", "events", "constraints", "manualFindings"]) {
    if (!Array.isArray(p[name])) {
      fail(name + " \u5FC5\u987B\u662F\u5217\u8868");
      sets[name] = /* @__PURE__ */ new Set();
      continue;
    }
    sets[name] = /* @__PURE__ */ new Set();
    if (p[name].length > (name === "events" ? 2e5 : 2e4)) fail(name + " \u8D85\u8FC7\u5F53\u524D\u9879\u76EE\u4E0A\u9650");
    for (const x of p[name]) {
      if (!x || typeof x !== "object") {
        fail(name + " \u542B\u65E0\u6548\u9879");
        continue;
      }
      if (typeof x.id !== "string" || !x.id || x.id.length > 100 || sets[name].has(x.id)) fail(name + " \u542B\u7A7A\u6216\u91CD\u590D ID\uFF1A" + x.id);
      sets[name].add(x.id);
    }
  }
  if (errors.length) return errors;
  errors.push(...validateUserAnchors(p));
  errors.push(...validateEditorial(p));
  if (p.layout) {
    for (const group of Object.values(p.layout)) {
      if (!group || typeof group !== "object" || Array.isArray(group)) {
        fail("\u56FE\u5E03\u5C40\u987B\u4E3A\u5BF9\u8C61");
        continue;
      }
      for (const point of Object.values(group)) if (!point || typeof point !== "object" || Object.keys(point).some((k) => !["x", "y"].includes(k)) || !Number.isFinite(point.x) || !Number.isFinite(point.y)) fail("\u56FE\u5E03\u5C40\u5750\u6807\u987B\u4E3A\u6709\u9650\u6570\u5B57\uFF0C\u4EC5\u5141\u8BB8 x/y");
    }
  }
  const ref = (name, id, where) => {
    if (!sets[name].has(id)) fail(where + " \u5F15\u7528\u4E86\u4E0D\u5B58\u5728\u7684 " + name + "\uFF1A" + id);
  };
  const fact = (x, where) => {
    if (!x || typeof x !== "object") {
      fail(where + " \u4E0D\u662F\u5BF9\u8C61");
      return;
    }
    ref("entities", x.entityId, where);
    if (typeof x.field !== "string" || !x.field || x.field.length > 200) fail(where + " \u7F3A\u5C11\u6709\u6548\u5B57\u6BB5");
  };
  const anchor = (a, where) => {
    if (!a) return;
    ref("sources", a.sourceId, where);
    if (!Number.isInteger(a.start) || !Number.isInteger(a.end) || a.start < 1 || a.end < a.start) fail(where + " \u884C\u53F7\u65E0\u6548");
    if (typeof a.quote !== "string") fail(where + " \u7F3A\u5C11\u539F\u53E5\u5FEB\u7167");
    const source = p.sources.find((s) => s.id === a.sourceId);
    if (typeof source?.text === "string" && a.end > source.text.split("\n").length) fail(where + " \u884C\u53F7\u8D85\u51FA\u6765\u6E90\u8303\u56F4");
  };
  for (const s of p.sources) if (typeof s.text !== "string" || typeof s.sha256 !== "string") fail("\u6765\u6E90 " + s.id + " \u7F3A\u5C11\u6B63\u6587\u6216\u54C8\u5E0C");
  for (const e of p.entities) {
    if (typeof e.name !== "string") fail(e.id + " \u7F3A\u5C11\u540D\u79F0");
    if (e.parentId) ref("entities", e.parentId, e.id);
  }
  for (const f of p.initialFacts || []) {
    fact(f, "\u521D\u59CB\u4E8B\u5B9E");
    if (f.status && !["known", "unknown", "conflict"].includes(f.status)) fail("\u4E8B\u5B9E\u72B6\u6001\u65E0\u6548");
  }
  const orders = /* @__PURE__ */ new Set();
  for (const e of p.events) {
    dialogueErrors(e, sets.entities).forEach(fail);
    if (typeof e.title !== "string" || !e.title.trim()) fail(e.id + " \u9700\u8981\u4E8B\u4EF6\u540D\u79F0\uFF0C\u8BF7\u6982\u62EC\u53D1\u751F\u7684\u52A8\u4F5C\u6216\u7ED3\u679C");
    ref("scenes", e.sceneId, e.id);
    if (!Number.isFinite(e.order) || orders.has(e.order)) fail("\u5448\u73B0\u5E8F\u53F7\u65E0\u6548\u6216\u91CD\u590D\uFF1A" + e.id);
    orders.add(e.order);
    anchor(e.anchor, e.id);
    for (const id of e.participants || []) ref("entities", id, e.id);
    for (const id of e.after || []) ref("events", id, e.id + " \u7684\u5148\u540E\u5173\u7CFB");
    if (!Array.isArray(e.conditions) || !Array.isArray(e.effects)) {
      fail(e.id + " \u524D\u63D0\u4E0E\u6548\u679C\u5FC5\u987B\u662F\u5217\u8868");
      continue;
    }
    for (const c of e.conditions) {
      fact(c, e.id + " \u524D\u63D0");
      if (!OPS.includes(c.op)) fail(e.id + " \u4E0D\u652F\u6301\u7684\u6761\u4EF6\u8FD0\u7B97\u7B26");
    }
    for (const f of e.effects) {
      fact(f, e.id + " \u6548\u679C");
      if (!EFFECTS.includes(f.op)) fail(e.id + " \u4E0D\u652F\u6301\u7684\u6548\u679C\u8FD0\u7B97\u7B26");
      if (f.basis !== void 0 && !["evidence", "derived"].includes(f.basis)) fail(e.id + " \u72B6\u6001\u6765\u6E90\u53EA\u652F\u6301\u5DF2\u6709\u4F9D\u636E\u6216\u7A0B\u5E8F\u63A8\u6F14");
      if (f.basis === "evidence" && !e.anchor && !f.reason?.trim() && !e.authorConfirmation?.confirmed) fail(e.id + " \u5DF2\u6709\u4F9D\u636E\u987B\u7ED1\u5B9A\u539F\u53E5\u6216\u586B\u5199\u4F9D\u636E");
      if (f.op === "move" && !["whole", "independent", "unspecified", "omitted", "route"].includes(f.mode)) fail(e.id + " \u79FB\u52A8\u65B9\u5F0F\u65E0\u6548");
      if (f.op === "move" && f.mode === "omitted" && !f.reason?.trim()) fail(e.id + " \u753B\u5916\u7701\u7565\u5FC5\u987B\u9644\u4F5C\u8005\u4F9D\u636E");
      if (f.dependsOn && !Array.isArray(f.dependsOn)) fail(e.id + " \u4F9D\u8D56\u5FC5\u987B\u662F\u5217\u8868");
      for (const n of f.dependsOn || []) if (!Number.isInteger(n) || n < 0 || n >= e.conditions.length) fail(e.id + " \u6548\u679C\u4F9D\u8D56\u524D\u63D0\u7D22\u5F15\u65E0\u6548");
    }
  }
  for (const c of p.constraints) {
    if (!["policy", "require", "order", "claims", "movement"].includes(c.type)) fail(c.id + " \u7EA6\u675F\u7C7B\u578B\u4E0D\u652F\u6301");
    for (const id of c.eventIds || []) ref("events", id, c.id);
    if (c.type === "require") {
      for (const x of [...c.when || [], ...c.checks || []]) {
        fact(x, c.id);
        if (!OPS.includes(x.op)) fail(c.id + " \u6761\u4EF6\u8FD0\u7B97\u7B26\u65E0\u6548");
      }
    }
    if (c.type === "order") {
      for (const id of c.sequence || []) ref("events", id, c.id);
      if (c.duration) {
        fact(c.duration, c.id);
        if (!Number.isFinite(c.duration.min) || c.duration.max !== void 0 && (!Number.isFinite(c.duration.max) || c.duration.max < c.duration.min)) fail(c.id + " \u65F6\u957F\u8FB9\u754C\u65E0\u6548");
      }
    }
    if (c.type === "claims") {
      for (const x of c.claims || []) {
        anchor(x.anchor, c.id);
        if (x.eventId) ref("events", x.eventId, c.id);
      }
    }
  }
  for (const r of p.relations || []) {
    ref("entities", r.from, "\u5173\u7CFB");
    ref("entities", r.to, "\u5173\u7CFB");
  }
  for (const q of p.manualFindings) {
    for (const id of q.eventIds || []) ref("events", id, q.id);
    anchor(q.anchor, q.id);
  }
  const degrees = new Map(p.events.map((e) => [e.id, 0])), children = /* @__PURE__ */ new Map();
  for (const e of p.events) for (const id of e.after || []) if (degrees.has(id)) {
    degrees.set(e.id, Number(degrees.get(e.id)) + 1);
    if (!children.has(id)) children.set(id, []);
    children.get(id).push(e.id);
  }
  const queue = [...degrees].filter(([, d]) => d === 0).map(([id]) => String(id));
  let visited = 0;
  for (let i = 0; i < queue.length; i++) {
    visited++;
    for (const id of children.get(queue[i]) || []) {
      degrees.set(id, Number(degrees.get(id)) - 1);
      if (degrees.get(id) === 0) queue.push(id);
    }
  }
  if (visited !== p.events.length) fail("\u6545\u4E8B\u5148\u540E\u5173\u7CFB\u5B58\u5728\u5FAA\u73AF");
  for (const [id, t] of Object.entries(p.triage || {})) {
    if (!["open", "resolved", "accepted", "falsePositive"].includes(t.status)) fail(id + " \u5904\u7406\u72B6\u6001\u65E0\u6548");
    if (t.status !== "open" && !t.reason?.trim()) fail(id + " \u5904\u7406\u9700\u8981\u7406\u7531");
  }
  return errors;
}
function validateCore(p) {
  try {
    return validateData(p);
  } catch (err) {
    return ["\u6570\u636E\u7ED3\u6784\u65E0\u6548\uFF1A" + err.message];
  }
}
function condition(state, c) {
  const f = read(state, c.entityId, c.field);
  if (f.status !== "known" || f.blockedBy?.length) return { result: "unknown", fact: f };
  let yes;
  switch (c.op) {
    case "eq":
      yes = eq(f.value, c.value);
      break;
    case "neq":
      yes = !eq(f.value, c.value);
      break;
    case "gte":
      yes = typeof f.value === "number" && f.value >= c.value;
      break;
    case "lte":
      yes = typeof f.value === "number" && f.value <= c.value;
      break;
    case "in":
      yes = Array.isArray(c.value) && c.value.some((v) => eq(v, f.value));
      break;
    case "known":
      yes = true;
      break;
    default:
      yes = false;
  }
  return { result: yes ? "pass" : "conflict", fact: f };
}
function runCore(p, options = {}) {
  const errors = options.prevalidated ? [] : validateCore(p);
  if (errors.length) return { errors, findings: [], snapshots: [], events: [] };
  let state = options.initialState ? copy(options.initialState) : {};
  for (const f of options.initialState ? [] : p.initialFacts || []) state[key(f.entityId, f.field)] = { status: f.value == null ? "unknown" : f.status || "known", value: f.value ?? null, blockedBy: [], evidence: [f.evidence || "\u9879\u76EE\u521D\u59CB\u6761\u4EF6"] };
  const findings = [], snapshots = [], events = [...p.events].sort((a, b) => a.order - b.order), sources = options.sourceMap || new Map(p.sources.map((s) => [s.id, s])), bad = new Set(options.badSources || []);
  for (const s of options.badSources ? [] : p.sources) if (sha256(s.text) !== s.sha256) bad.add(s.id);
  const add = (eventId, code, kind, title, detail, extra = {}) => {
    const f = { id: `${eventId}:${code}`, eventId, kind, title, detail, origin: "machine", blockedBy: [], ...extra };
    f.triage = p.triage?.[f.id] || { status: "open", reason: "" };
    findings.push(f);
    return f.id;
  };
  const replayStart = performance.now();
  const groupFor = new Map(events.map((e) => [e.id, e._simGroup || e.id]));
  const anchorsByGroup = /* @__PURE__ */ new Map();
  for (const a of p.userAnchors || []) if (a.active) {
    const g = groupFor.get(a.eventId);
    anchorsByGroup.set(g, [...anchorsByGroup.get(g) || [], a]);
  }
  for (const list of anchorsByGroup.values()) {
    const keys = list.map((a) => key(a.entityId, a.field));
    if (new Set(keys).size !== keys.length) return { errors: ["\u540C\u65F6\u7EC4\u5185\u540C\u4E00\u5B57\u6BB5\u5B58\u5728\u591A\u4E2A\u6709\u6548\u951A\u5B9A"], events: [], snapshots: [], findings: [], manual: [], state: {}, sourceChecks: [] };
  }
  let shared = {}, currentGroup = "", groupSnapshots = [], groupAnchors = [];
  for (const [eventIndex, e] of events.entries()) {
    if (eventIndex % 128 === 0) deadlineCheck(replayStart);
    const group = e._simGroup || e.id;
    if (group !== currentGroup) {
      groupAnchors = [];
      for (const a of anchorsByGroup.get(group) || []) {
        const applied = anchorApplication(a, read(state, a.entityId, a.field), anchorSourcePending(p, a, bad));
        state[key(a.entityId, a.field)] = copy(applied.current);
        groupAnchors.push(applied);
      }
      shared = copy(state);
      currentGroup = group;
      groupSnapshots = [];
    } else state = copy(shared);
    const timeBlocks = [];
    for (const k of options.uncertain?.[e.id] || []) {
      const split = k.indexOf("::"), entityId = k.slice(0, split), field = k.slice(split + 2);
      const id = add(e.id, "time-" + k, "unknown", "\u6545\u4E8B\u987A\u5E8F\u672A\u5B9A\uFF1A" + field, "\u540C\u4E00\u5B57\u6BB5\u5B58\u5728\u672A\u660E\u786E\u5148\u540E\u7684\u8BFB\u5199\uFF1B\u5F53\u524D\u5448\u73B0\u6B21\u5E8F\u4E0D\u80FD\u5F53\u4F5C\u5168\u5267\u786E\u5B9A\u7ED3\u8BBA\u3002", { entityId, field });
      timeBlocks.push(id);
      const old = read(state, entityId, field);
      state[k] = { ...old, status: "unknown", blockedBy: [...old.blockedBy, id] };
    }
    const before = copy(state), start = findings.length, checks = [], globalBlocks = [];
    for (const a of groupAnchors.filter((a2) => a2.eventId === e.id)) if (a.sourcePending) add(e.id, "anchor-source-" + a.anchorId, "review", "\u7528\u6237\u951A\u5B9A\uFF1A\u539F\u7A3F\u5F85\u540C\u6B65", "\u6B64\u5B57\u6BB5\u5DF2\u4ECE\u951A\u5B9A\u503C\u7EE7\u7EED\u8BA1\u7B97\uFF1B\u5386\u53F2\u4F9D\u636E\u4FDD\u7559\uFF0C\u539F\u7A3F\u4E2D\u7684\u8FC7\u6E21\u4E0D\u4F1A\u81EA\u52A8\u8865\u5199\u3002", { entityId: a.entityId, field: a.field, userAnchorId: a.anchorId });
    if (e.sourceNeedsReview) globalBlocks.push(add(e.id, "new-version", "unknown", "\u65B0\u539F\u7A3F\u5DF2\u5BFC\u5165\uFF0C\u65E7\u6807\u6CE8\u5F85\u590D\u6838", "\u4FDD\u7559\u65E7\u6765\u6E90\u5F15\u7528\uFF1B\u8BF7\u5728\u7F16\u8F91\u4E8B\u4EF6\u4E2D\u9009\u62E9\u65B0\u6765\u6E90\u5E76\u91CD\u65B0\u5B9A\u4F4D\u539F\u53E5\u3002"));
    if (e.anchor) {
      const s = sources.get(e.anchor.sourceId), actual = s.text.split("\n").slice(e.anchor.start - 1, e.anchor.end).join("\n");
      if (bad.has(s.id) || actual !== e.anchor.quote) {
        globalBlocks.push(add(e.id, "source", "unknown", "\u6765\u6E90\u5DF2\u53D8\u5316\uFF0C\u65E7\u6807\u6CE8\u5931\u6548", "\u539F\u6587 SHA \u6216\u884C\u53F7\u539F\u53E5\u4E0D\u5339\u914D\uFF1B\u8BF7\u91CD\u65B0\u5B9A\u4F4D\u6807\u6CE8\u3002", { anchor: e.anchor }));
      }
    }
    if (e.confidence === "candidate") globalBlocks.push(add(e.id, "candidate", "unknown", "\u5019\u9009\u4E8B\u4EF6\u5F85\u6807\u6CE8", "\u4EC5\u8BC6\u522B\u5230\u6587\u672C\u6BB5\u843D\uFF0C\u5C1A\u672A\u786E\u8BA4\u8BED\u4E49\u3002"));
    e.conditions.forEach((c, i) => {
      const r = condition(state, c);
      let block = [];
      if (r.result !== "pass") {
        const upstream = r.fact.blockedBy || [], kind = upstream.length ? "affected" : r.result === "unknown" ? "unknown" : c.gap ? "unknown" : "conflict";
        block = [add(e.id, "pre" + i, kind, c.label || "\u52A8\u4F5C\u524D\u63D0\u672A\u6EE1\u8DB3", `${c.entityId} \xB7 ${c.field}\uFF1A\u671F\u671B ${JSON.stringify(c.value)}\uFF1B\u5F53\u524D ${r.fact.status === "known" ? JSON.stringify(r.fact.value) : "\u672A\u5B9A"}\u3002`, { entityId: c.entityId, field: c.field, blockedBy: upstream, expected: c.value, actual: r.fact, anchor: e.anchor })];
      }
      checks.push({ condition: c, ...r, blockedBy: block });
    });
    for (const [i, f] of e.effects.entries()) {
      if (e.confidence === "candidate") continue;
      let blocks = [...globalBlocks, ...(options.uncertain?.[e.id] || []).includes(key(f.entityId, f.field)) ? timeBlocks : [], ...(f.dependsOn || []).flatMap((n) => checks[n]?.blockedBy || [])], prev = read(state, f.entityId, f.field), status = "known", value = f.value;
      if (f.op === "move") {
        const attachment = read(state, f.entityId, f.bindingField || "attachedTo");
        if (f.mode === "whole" && attachment.status === "known" && p.entities.some((x) => x.id === attachment.value)) {
          state[key(String(attachment.value), f.field)] = { status: blocks.length ? "unknown" : "known", value: f.value, blockedBy: [...blocks], evidence: [e.id] };
        }
        if (f.mode === "whole" && attachment.status !== "known") {
          blocks.push(add(e.id, "move" + i, "unknown", "\u6574\u4F53\u79FB\u52A8\u7684\u8FDE\u63A5\u524D\u63D0\u672A\u5B9A", "\u5148\u786E\u8BA4\u7EC4\u5408\u4F53\u5173\u7CFB\uFF0C\u4E0D\u80FD\u4EC5\u4FEE\u6539\u79FB\u52A8\u6807\u7B7E\u6D88\u9664\u65E2\u6709\u4E0D\u786E\u5B9A\u3002", { entityId: f.entityId, blockedBy: attachment.blockedBy }));
        }
        if (["independent", "unspecified"].includes(f.mode) && attachment.status === "known" && attachment.value && attachment.value !== "none") {
          const id = add(e.id, "move" + i, f.mode === "independent" ? "conflict" : "unknown", f.mode === "independent" ? "\u5939\u6301\u4E2D\u53D1\u751F\u72EC\u7ACB\u79FB\u52A8" : "\u5939\u6301\u4E0E\u4F4D\u79FB\u7F3A\u5C11\u8FC7\u6E21", "\u5DF2\u767B\u8BB0\u8FDE\u63A5\u4ECD\u5728\uFF1B\u9700\u660E\u786E\u91CA\u653E\u6216\u7EC4\u5408\u4F53\u6574\u4F53\u79FB\u52A8\u3002", { entityId: f.entityId, field: f.bindingField || "attachedTo", anchor: e.anchor });
          state[key(f.entityId, f.bindingField || "attachedTo")] = { ...attachment, status: f.mode === "independent" ? "conflict" : "unknown", blockedBy: [id], evidence: [e.id], claimed: attachment.value };
          blocks.push(id);
        }
        if (f.mode === "route") {
          const from = prev.value, to = f.value, queue = [from], seen = new Set(queue);
          while (queue.length) {
            const at = queue.shift();
            for (const r of p.relations || []) if (r.type === "\u901A\u8DEF" && (r.from === at || r.to === at)) {
              const next = r.from === at ? r.to : r.from;
              if (!seen.has(next)) {
                seen.add(next);
                queue.push(next);
              }
            }
          }
          if (prev.status !== "known" || !seen.has(to)) blocks.push(add(e.id, "route" + i, "unknown", "\u8DEF\u7EBF\u5C1A\u672A\u767B\u8BB0", "\u73B0\u6709\u7A7A\u95F4\u8FDE\u63A5\u4E0D\u80FD\u9A8C\u8BC1\u8FD9\u6B21\u5230\u8FBE\uFF1B\u672A\u5224\u5B9A\u77AC\u79FB\u3002", { entityId: f.entityId }));
        }
      }
      if (f.op === "unset") {
        status = "unknown";
        value = null;
        if (f.reason) blocks.push(add(e.id, "gap" + i, "unknown", f.reason, "\u8BE5\u5B57\u6BB5\u5728\u6B64\u5904\u5931\u53BB\u8FDE\u7EED\u4F9D\u636E\uFF0C\u4FDD\u6301\u672A\u77E5\uFF1B\u540E\u6587\u91CD\u7533\u4E0D\u80FD\u8865\u56DE\u8FC7\u7A0B\u3002", { entityId: f.entityId, field: f.field, anchor: e.anchor }));
      }
      if (f.op === "assert") {
        if (prev.status !== "known" || prev.blockedBy.length) {
          status = "unknown";
          blocks.push(...prev.blockedBy);
          blocks.push(add(e.id, "assert" + i, prev.blockedBy.length ? "affected" : "unknown", "\u91CD\u7533\u7ED3\u679C\u4ECD\u7F3A\u8FC7\u6E21", `${f.entityId} \xB7 ${f.field} \u88AB\u91CD\u7533\u4E3A ${JSON.stringify(f.value)}\uFF0C\u6B64\u524D\u8BC1\u636E\u94FE\u4ECD\u672A\u95ED\u5408\u3002`, { entityId: f.entityId, field: f.field, blockedBy: prev.blockedBy, anchor: e.anchor }));
        } else if (!eq(prev.value, f.value)) {
          status = "conflict";
          blocks.push(add(e.id, "assert" + i, "conflict", "\u65E0\u8F6C\u79FB\u5374\u51FA\u73B0\u76F8\u53CD\u72B6\u6001", `${f.field}\uFF1A${JSON.stringify(prev.value)} \u2192 ${JSON.stringify(f.value)}\uFF1B\u8BF7\u5F55\u5165\u771F\u5B9E\u8FC7\u6E21\u3002`, { entityId: f.entityId, field: f.field }));
        }
      }
      if ((blocks.length || value == null) && status === "known") status = "unknown";
      state[key(f.entityId, f.field)] = { status, value: value ?? null, blockedBy: [...new Set(blocks)], evidence: [e.id], ...f.op === "assert" && status !== "known" ? { claimed: f.value } : {} };
    }
    for (const c of p.constraints) {
      if (c.eventIds?.length && !c.eventIds.includes(e.id)) continue;
      if (c.type === "require") {
        const w = (c.when || []).map((x) => condition(state, x));
        if (w.some((x) => x.result === "conflict")) continue;
        if (w.some((x) => x.result === "unknown")) {
          add(e.id, c.id + "-scope", "unknown", c.title + "\uFF1A\u9002\u7528\u6761\u4EF6\u672A\u5B9A", "\u672A\u628A\u672A\u77E5\u6761\u4EF6\u5F53\u4F5C false \u8DF3\u8FC7\u3002");
          continue;
        }
        for (const [i, x] of (c.checks || []).entries()) {
          const r = condition(state, x);
          if (r.result !== "pass") add(e.id, c.id + "-" + i, r.fact.blockedBy.length ? "affected" : r.result === "unknown" ? "unknown" : "conflict", c.title, c.description || "\u7EA6\u675F\u672A\u6EE1\u8DB3", { entityId: x.entityId, field: x.field, blockedBy: r.fact.blockedBy });
        }
      } else if (c.type === "claims") {
        const claims = (c.claims || []).filter((x) => x.active !== false);
        if (claims.length > 1 && claims.some((x) => !eq(x.value, claims[0].value))) add(e.id, c.id, "conflict", c.title, c.description || "\u6765\u6E90\u7ED9\u51FA\u4E86\u76F8\u53CD\u8981\u6C42", { claims, anchor: claims[0].anchor });
      } else if (c.type === "order") {
        const seq = c.sequence || [], pos = seq.map((id) => options.orderIndex ? options.orderIndex.get(id) : events.findIndex((x) => x.id === id));
        if (pos.some((v, i) => i > 0 && v <= pos[i - 1])) add(e.id, c.id + "-order", "conflict", c.title, "\u6240\u58F0\u660E\u7684\u987A\u5E8F\u4E0D\u6210\u7ACB\u3002");
        if (c.duration) {
          const lower = condition(state, { ...c.duration, op: "gte", value: c.duration.min }), upper = c.duration.max !== void 0 ? condition(state, { ...c.duration, op: "lte", value: c.duration.max }) : { result: "pass" }, r = lower.result !== "pass" ? lower : upper;
          if (r.result !== "pass") add(e.id, c.id + "-duration", r.result === "unknown" ? "unknown" : "conflict", c.title, "\u660E\u786E\u6301\u7EED\u65F6\u957F\u672A\u6EE1\u8DB3\u767B\u8BB0\u7684\u533A\u95F4\u8FB9\u754C\u3002", { entityId: c.duration.entityId, blockedBy: r.fact.blockedBy });
        }
      }
    }
    const changes = Object.keys(state).filter((k) => !eq(before[k], state[k]));
    const shot = { eventId: e.id, before, after: copy(state), checks, changes, findingIds: findings.slice(start).map((f) => f.id), ...groupAnchors.length ? { anchorApplications: copy(groupAnchors) } : {} };
    snapshots.push(shot);
    groupSnapshots.push(shot);
    if (eventIndex === events.length - 1 || (events[eventIndex + 1]._simGroup || events[eventIndex + 1].id) !== group) {
      if (groupSnapshots.length > 1) {
        const merged = copy(shared), writers = {};
        for (const shot2 of groupSnapshots) for (const k of shot2.changes) {
          const value = shot2.after[k];
          if (writers[k]) {
            const previous = merged[k], evidence = [.../* @__PURE__ */ new Set([...previous.evidence, ...value.evidence])], blocked = [.../* @__PURE__ */ new Set([...previous.blockedBy, ...value.blockedBy])], different = !eq(previous.value, value.value);
            if (previous.status === "conflict" || value.status === "conflict") {
              merged[k] = { status: "conflict", value: null, evidence, blockedBy: blocked };
            } else if (previous.status === "known" && value.status === "known" && different) {
              const [entityId, field] = k.split("::");
              const id = add(shot2.eventId, "simultaneous-" + k, "conflict", "\u540C\u523B\u72B6\u6001\u53D8\u5316\u4E92\u76F8\u51B2\u7A81", "\u540C\u65F6\u4E8B\u4EF6\u5BF9\u540C\u4E00\u5B57\u6BB5\u7ED9\u51FA\u4E0D\u540C\u5DF2\u77E5\u7ED3\u679C\uFF0C\u4E0D\u80FD\u6309\u5448\u73B0\u987A\u5E8F\u8986\u76D6\u3002", { entityId, field, blockedBy: blocked });
              merged[k] = { status: "conflict", value: null, evidence, blockedBy: [...blocked, id] };
            } else if (previous.status !== "known" || value.status !== "known") {
              const [entityId, field] = k.split("::");
              const id = add(shot2.eventId, "simultaneous-unknown-" + k, "unknown", "\u540C\u523B\u53D8\u5316\u5305\u542B\u672A\u5B9A\u72B6\u6001", "\u65E0\u6CD5\u786E\u5B9A\u540C\u4E00\u65F6\u523B\u7684\u5408\u5E76\u7ED3\u679C\uFF1B\u672A\u77E5\u4E0D\u4F5C\u4E3A\u660E\u786E\u76F8\u53CD\u4E8B\u5B9E\u3002", { entityId, field, blockedBy: blocked });
              merged[k] = { status: "unknown", value: null, evidence, blockedBy: [...blocked, id] };
            } else merged[k] = { ...value, evidence, blockedBy: blocked };
          } else {
            merged[k] = copy(value);
            writers[k] = shot2.eventId;
          }
        }
        state = merged;
        for (const shot2 of groupSnapshots) {
          shot2.after = copy(merged);
          shot2.changes = Object.keys(merged).filter((k) => !eq(shot2.before[k], merged[k]));
          shot2.findingIds = findings.filter((f) => f.eventId === shot2.eventId).map((f) => f.id);
          shot2.simultaneousGroup = groupSnapshots.map((s) => s.eventId);
        }
      }
    }
  }
  if (!options.skipDownstream) attachDownstream(findings);
  const manual = p.manualFindings.map((q) => ({ ...q, origin: "manual", eventId: q.eventIds?.[0], triage: p.triage?.[q.id] || { status: "open", reason: "" } }));
  return { errors: [], events, snapshots, findings, manual, state, sourceChecks: p.sources.map((s) => ({ id: s.id, valid: !bad.has(s.id) })) };
}
function parseScript(text, name = "\u65B0\u539F\u7A3F.md") {
  const lines = text.split("\n"), id = "S-" + sha256(text).slice(0, 12), scenes = [], events = [];
  let scene;
  lines.forEach((line, i) => {
    if (/^\s*(?:#{1,6}\s*)?(?:场\s*\d+|第[一二三四五六七八九十百\d]+场)/.test(line)) {
      scene = { id: "SC" + (scenes.length + 1), title: line.replace(/^#+\s*/, ""), order: scenes.length + 1, timeRelation: "\u672A\u5B9A" };
      scenes.push(scene);
    } else if (scene && line.trim() && !/^(人物[：:]|---)/.test(line)) {
      events.push({ id: "E" + String(events.length + 1).padStart(3, "0"), title: "\u5F85\u6838\u5BF9\u4E3B\u4F53\uFF1A" + line.replace(/[*#]/g, "").slice(0, 42), subjectIds: [], subjectStatus: "unknown", sceneId: scene.id, order: events.length + 1, participants: [], kind: /【|「/.test(line) ? "\u6279\u6CE8\u5019\u9009" : "\u6587\u672C\u5019\u9009", layer: /【|「/.test(line) ? "\u4F5C\u8005\u6279\u6CE8" : "\u6B63\u6587", confidence: "candidate", conditions: [], effects: [], anchor: { sourceId: id, start: i + 1, end: i + 1, quote: line }, storyTime: "\u672A\u5B9A" });
    }
  });
  if (!scenes.length) {
    scenes.push({ id: "SC1", title: "\u672A\u8BC6\u522B\u573A\u6B21 \xB7 \u5F85\u6807\u6CE8", order: 1, timeRelation: "\u672A\u5B9A" });
    lines.forEach((line, i) => {
      if (line.trim()) events.push({ id: "E" + String(events.length + 1).padStart(3, "0"), title: "\u5F85\u6838\u5BF9\u4E3B\u4F53\uFF1A" + line.slice(0, 42), subjectIds: [], subjectStatus: "unknown", sceneId: "SC1", order: events.length + 1, participants: [], kind: "\u6587\u672C\u5019\u9009", layer: "\u6B63\u6587", confidence: "candidate", conditions: [], effects: [], anchor: { sourceId: id, start: i + 1, end: i + 1, quote: line }, storyTime: "\u672A\u5B9A" });
    });
  }
  return { schemaVersion: 1, title: name.replace(/\.(md|txt)$/i, ""), version: "\u5F85\u6807\u6CE8", sources: [{ id, name, text, sha256: sha256(text), importedAt: (/* @__PURE__ */ new Date()).toISOString() }], entities: [], scenes, events, constraints: [], manualFindings: [], initialFacts: [], relations: [], triage: {}, layout: {} };
}

// src/v2/series.ts
function upgradeSeries(input) {
  const p = copy(input), id = p.story.title.match(/EP\s*(\d+)/i)?.[1];
  p.schemaVersion = 4;
  p.story.timePolicy = p.story.timePolicy || "presentation-assumption";
  p.projectId = p.projectId || "P" + sha256(p.story.title + JSON.stringify(p.story.sources.map((s) => s.sha256))).slice(0, 20);
  p.story.episodes = p.story.episodes || [{ id: id ? "EP" + id : "EP01", title: p.story.title, order: 1 }];
  for (const s of p.story.scenes) {
    s.episodeId = s.episodeId || p.story.episodes[0].id;
    s.registration = s.registration || { status: "partial", reason: "\u65E7\u9879\u76EE\u8FC1\u79FB\uFF1B\u5C1A\u672A\u786E\u8BA4\u6574\u573A\u6807\u6CE8\u8986\u76D6\u5B8C\u6574" };
  }
  p.revisions = p.revisions || [];
  return p;
}
function validateSeries(p) {
  const errors = [];
  if (!["partial-order", "presentation-assumption"].includes(p.story.timePolicy)) errors.push("\u6545\u4E8B\u65F6\u95F4\u6838\u67E5\u653F\u7B56\u65E0\u6548");
  if (typeof p.projectId !== "string" || !p.projectId.trim()) errors.push("\u5168\u5267\u9879\u76EE\u9700\u8981\u7A33\u5B9A projectId");
  if (!Array.isArray(p.story.episodes) || !p.story.episodes.length) return [...errors, "\u81F3\u5C11\u767B\u8BB0\u4E00\u96C6"];
  const ids = /* @__PURE__ */ new Set(), orders = /* @__PURE__ */ new Set();
  for (const e of p.story.episodes) {
    if (!e || typeof e.id !== "string" || !e.id || ids.has(e.id) || typeof e.title !== "string" || !e.title.trim() || !Number.isFinite(e.order) || orders.has(e.order)) errors.push("\u96C6\u767B\u8BB0\u7684 ID\u3001\u540D\u79F0\u6216\u5448\u73B0\u5E8F\u53F7\u65E0\u6548");
    ids.add(e?.id);
    orders.add(e?.order);
  }
  for (const s of p.story.scenes) {
    if (typeof s.title !== "string" || !s.title.trim() || !Number.isFinite(s.order)) errors.push(s.id + " \u573A\u6B21\u540D\u79F0\u6216\u5448\u73B0\u5E8F\u53F7\u65E0\u6548");
    if (!ids.has(s.episodeId)) errors.push(s.id + " \u5F15\u7528\u672A\u767B\u8BB0\u96C6");
    if (!s.registration || !["unreviewed", "partial", "reviewed"].includes(s.registration.status) || s.registration.status === "reviewed" && !s.registration.reason?.trim()) errors.push(s.id + " \u8986\u76D6\u786E\u8BA4\u9700\u8981\u660E\u786E\u72B6\u6001\u53CA\u4F5C\u8005\u7406\u7531");
  }
  for (const x of [...p.story.events, ...p.story.entities]) if (x.id.includes(":")) errors.push("\u4E8B\u4EF6\u4E0E\u5BF9\u8C61 ID \u4E0D\u80FD\u542B\u5192\u53F7\uFF0C\u5B57\u6BB5\u540D\u53EF\u542B\u5192\u53F7\uFF1A" + x.id);
  if (!Array.isArray(p.revisions)) errors.push("\u4FEE\u8BA2\u5386\u53F2\u5FC5\u987B\u4E3A\u5217\u8868");
  return errors;
}

// src/v2/temporal.ts
function temporalPlan(events) {
  const map = new Map(events.map((e) => [e.id, e])), parent = new Map(events.map((e) => [e.id, e.id])), errors = [];
  const root = (id) => {
    let at = id;
    while (parent.has(at) && parent.get(at) !== at) at = parent.get(at);
    let cursor = id;
    while (parent.has(cursor) && parent.get(cursor) !== at) {
      const next = parent.get(cursor);
      parent.set(cursor, at);
      cursor = next;
    }
    return at;
  };
  for (const e of events) for (const id of e.temporal?.simultaneous || []) {
    if (!map.has(id)) {
      errors.push(`${e.id} \u540C\u65F6\u5173\u7CFB\u5F15\u7528\u4E0D\u5B58\u5728\u4E8B\u4EF6 ${id}`);
      continue;
    }
    parent.set(root(id), root(e.id));
  }
  const groups = /* @__PURE__ */ new Map();
  for (const e of events) {
    const id = root(e.id);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(e);
  }
  const parents = new Map([...groups.keys()].map((id) => [id, /* @__PURE__ */ new Set()])), children = new Map([...groups.keys()].map((id) => [id, /* @__PURE__ */ new Set()]));
  for (const e of events) for (const id of e.temporal?.after || e.after || []) {
    if (!map.has(id)) {
      errors.push(`${e.id} \u5148\u540E\u5173\u7CFB\u5F15\u7528\u4E0D\u5B58\u5728\u4E8B\u4EF6 ${id}`);
      continue;
    }
    const a = root(id), b = root(e.id);
    if (a === b) errors.push(`${e.id} \u540C\u65F6\u4E0E\u5148\u540E\u5173\u7CFB\u51B2\u7A81`);
    else {
      parents.get(b).add(a);
      children.get(a).add(b);
    }
  }
  const ordered = [], rank = {}, known = {}, degree = new Map([...parents].map(([id, ps]) => [id, ps.size])), order = new Map([...groups].map(([id, es]) => [id, Math.min(...es.map((e) => e.order))]));
  const heap = [];
  const less = (a, b) => order.get(a) < order.get(b);
  function push(id) {
    heap.push(id);
    let i = heap.length - 1;
    while (i) {
      const j = i - 1 >> 1;
      if (!less(heap[i], heap[j])) break;
      [heap[i], heap[j]] = [heap[j], heap[i]];
      i = j;
    }
  }
  function pop() {
    const first = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      while (i * 2 + 1 < heap.length) {
        let j = i * 2 + 1;
        if (j + 1 < heap.length && less(heap[j + 1], heap[j])) j++;
        if (!less(heap[j], heap[i])) break;
        [heap[i], heap[j]] = [heap[j], heap[i]];
        i = j;
      }
    }
    return first;
  }
  for (const [id, n] of degree) if (!n) push(id);
  while (heap.length) {
    const id = pop();
    ordered.push(id);
    rank[id] = Math.max(0, ...[...parents.get(id)].map((p) => rank[p] + 1));
    for (const child of children.get(id)) {
      degree.set(child, degree.get(child) - 1);
      if (!degree.get(child)) push(child);
    }
  }
  if (ordered.length !== groups.size) errors.push("\u6545\u4E8B\u65F6\u95F4\u5173\u7CFB\u5B58\u5728\u5FAA\u73AF");
  for (const id of groups.keys()) known[id] = groups.get(id).length > 1 || parents.get(id).size > 0 || children.get(id).size > 0;
  return { errors, groups, parents, ordered, rank, known, groupFor: root };
}

// src/v2/provenance.ts
function createFactAnnotator(p, r) {
  const events = new Map(p.story.events.map((e) => [e.id, e])), shots = new Map(r.snapshots.map((s) => [s.eventId, s])), anchors = new Map((p.story.userAnchors || []).map((a) => [a.id, a]));
  const bad = new Set(r.sourceChecks.filter((s) => !s.valid).map((s) => s.id)), cache = /* @__PURE__ */ new Map(), visiting = /* @__PURE__ */ new Set();
  const findingIndex = /* @__PURE__ */ new Map();
  for (const f of r.findings) if (f.entityId && f.field && f.kind !== "review") {
    const k = f.eventId + "|" + f.entityId + "::" + f.field;
    findingIndex.set(k, [...findingIndex.get(k) || [], f]);
  }
  const sourcePending = new Map([...anchors].map(([id, a]) => [id, anchorSourcePending(p.story, a, bad)]));
  const unique = (xs) => [...new Set(xs)];
  function resolve(f, k) {
    const cacheKey = k + "|" + JSON.stringify(f.evidence);
    if (cache.has(cacheKey)) return cache.get(cacheKey);
    if (visiting.has(cacheKey)) return { kind: "unresolved", anchorIds: [], eventIds: [] };
    visiting.add(cacheKey);
    const directAnchors = f.evidence.filter((id) => id.startsWith("@anchor:")).map((id) => id.slice(8)).filter((id) => anchors.has(id));
    const eventIds = f.evidence.filter((id) => events.has(id));
    let kind = directAnchors.length ? "anchor" : f.evidence.length ? "evidence" : "unresolved", anchorIds = [...directAnchors];
    for (const id of eventIds) {
      const e = events.get(id), s = shots.get(id), fx = e.effects.find((x) => x.entityId + "::" + x.field === k);
      const evidenceAvailable = !!e.anchor || !!fx?.reason?.trim() || !!e.authorConfirmation?.confirmed;
      const derived = fx?.basis === "derived" || !fx || fx.basis !== "evidence" && ((fx.dependsOn?.length || 0) > 0 || ["\u63A8\u65AD", "\u521B\u4F5C\u65B9\u6848"].includes(e.layer) || !evidenceAvailable);
      if (derived) kind = "derived";
      const inputs = (fx?.dependsOn || []).map((i) => e.conditions[i]).filter(Boolean).map((c) => c.entityId + "::" + c.field);
      if (fx?.op === "assert" || fx?.op === "move") inputs.push(k);
      if (fx?.op === "move") inputs.push(fx.entityId + "::" + (fx.bindingField || "attachedTo"));
      if (!fx) for (const x of e.effects.filter((x2) => x2.op === "move")) inputs.push(x.entityId + "::" + (x.bindingField || "attachedTo"));
      for (const input of inputs) {
        const previous = s?.before[input];
        if (previous) anchorIds.push(...resolve(previous, input).anchorIds);
      }
    }
    if (f.evidence.length > 1 && eventIds.length) kind = "derived";
    const value = { kind, anchorIds: unique(anchorIds), eventIds: unique(eventIds) };
    cache.set(cacheKey, value);
    visiting.delete(cacheKey);
    return value;
  }
  function decorate(state, eventId) {
    for (const [k, f] of Object.entries(state)) {
      const provenance = resolve(f, k), fieldFindings = findingIndex.get(eventId + "|" + k) || [];
      const status = f.status === "conflict" || fieldFindings.some((x) => x.kind === "conflict") ? "conflict" : f.status === "unknown" || fieldFindings.some((x) => ["unknown", "affected"].includes(x.kind)) ? "pending" : "compatible";
      f.provenance = provenance;
      f.assessment = { status, findingIds: unique([...f.blockedBy, ...fieldFindings.map((x) => x.id)]), sourcePending: provenance.anchorIds.some((id) => sourcePending.get(id)) };
    }
  }
  return decorate;
}
function annotateResult(p, r) {
  const decorate = createFactAnnotator(p, r);
  for (const s of r.snapshots) {
    decorate(s.before, s.eventId);
    decorate(s.after, s.eventId);
  }
  decorate(r.state, r.snapshots.at(-1)?.eventId || "");
  return r;
}

// src/v2/engine.ts
var defaultView = (story) => ({ sceneId: story.scenes.find((s) => s.id === "SC08")?.id || story.scenes[0]?.id || "", basis: "presentation", expanded: [], offsets: {}, selected: "", viewport: { x: 70, y: 150, zoom: 0.85 }, showCausal: false });
function migrate(input) {
  if (input?.schemaVersion === 4) return copy(input);
  if (input?.schemaVersion === 3) return upgradeSeries(input);
  if (input?.schemaVersion === 2) {
    const next = copy(input);
    next.schemaVersion = 3;
    next.story.userAnchors = next.story.userAnchors || [];
    next.migration = { ...next.migration, from: 2 };
    return upgradeSeries(next);
  }
  if (input?.schemaVersion !== 1) throw Error("\u4E0D\u652F\u6301\u7684\u9879\u76EE\u7248\u672C");
  const errs = validateCore(input);
  if (errs.length) throw Error(errs.join("\n"));
  const { schemaVersion, layout, ...story } = copy(input);
  return upgradeSeries({ schemaVersion: 3, story: { ...story, userAnchors: story.userAnchors || [] }, view: defaultView(story), creative: {}, metrics: [], migration: { from: 1, legacyLayout: layout } });
}
function validate(input) {
  try {
    if (input?.schemaVersion === 1) return validateCore(input);
    if (![2, 3, 4].includes(input?.schemaVersion)) return ["\u4E0D\u652F\u6301\u7684\u9879\u76EE\u7248\u672C\uFF0C\u4EC5\u652F\u6301 1\u30012\u30013 \u6216 4"];
    const errors = validateCore({ ...input.story, schemaVersion: 1, layout: {} }), v = input.view;
    if (input.schemaVersion === 4) errors.push(...validateSeries(input));
    if (!v || !Array.isArray(v.expanded) || v.expanded.some((id) => typeof id !== "string") || !v.offsets || Object.values(v.offsets).some((n) => typeof n !== "number" || !Number.isFinite(n))) errors.push("\u753B\u5E03\u5C55\u5F00\u72B6\u6001\u6216\u7EB5\u5411\u504F\u79FB\u65E0\u6548");
    const viewport = v?.viewport;
    if (!viewport || ![viewport.x, viewport.y, viewport.zoom].every(Number.isFinite) || viewport.zoom < 0.02 || viewport.zoom > 2.5) errors.push("\u89C6\u53E3\u5750\u6807 / \u7F29\u653E\u65E0\u6548");
    if (v?.scope !== void 0 && !["scene", "episode"].includes(v.scope)) errors.push("\u753B\u5E03\u8303\u56F4\u65E0\u6548");
    if (!["presentation", "story"].includes(v?.basis)) errors.push("\u65F6\u95F4\u5750\u6807\u65B9\u5F0F\u65E0\u6548");
    if (v?.timeline !== void 0 && !["edit", "tree"].includes(v.timeline)) errors.push("\u753B\u5E03\u65F6\u95F4\u7EBF\u6A21\u5F0F\u65E0\u6548");
    if (v?.editView && (![v.editView.zoom, v.editView.scrollX, v.editView.position].every(Number.isFinite) || v.editView.zoom < 0.015 || v.editView.zoom > 8 || v.editView.scrollX < 0 || v.editView.position < 0)) errors.push("\u526A\u8F91\u65F6\u95F4\u7EBF\u89C6\u56FE\u65E0\u6548");
    if (v?.editView?.scrollY !== void 0 && (!Number.isFinite(v.editView.scrollY) || v.editView.scrollY < 0)) errors.push("\u526A\u8F91\u65F6\u95F4\u7EBF\u7EB5\u5411\u4F4D\u7F6E\u65E0\u6548");
    if (v?.editView?.hidden !== void 0 && (!Array.isArray(v.editView.hidden) || v.editView.hidden.some((type) => !["fact", "dialogue", "audience"].includes(type)))) errors.push("\u526A\u8F91\u65F6\u95F4\u7EBF\u8F68\u9053\u663E\u793A\u72B6\u6001\u65E0\u6548");
    if (v?.panels && ["navigation", "inspector", "issues"].some((k) => typeof v.panels[k] !== "boolean")) errors.push("\u9762\u677F\u663E\u793A\u72B6\u6001\u65E0\u6548");
    if (v?.sceneId && !input.story.scenes.some((s) => s.id === v.sceneId)) errors.push("\u753B\u5E03\u5F15\u7528\u4E0D\u5B58\u5728\u7684\u573A\u6B21");
    if (!input.creative || typeof input.creative !== "object" || !Array.isArray(input.metrics)) errors.push("\u521B\u4F5C\u5185\u5BB9\u6216\u4F7F\u7528\u8BB0\u5F55\u65E0\u6548");
    for (const m of input.metrics || []) if (![m.tokens, m.reworkRounds, m.maintenanceMinutes, m.missedIssues].every((x) => Number.isFinite(x) && x >= 0)) errors.push("\u4F7F\u7528\u8BB0\u5F55\u5FC5\u987B\u662F\u975E\u8D1F\u6570\u503C");
    for (const review of input.story.reviews || []) {
      if (!review || typeof review.id !== "string" || !Array.isArray(review.eventIds) || review.eventIds.some((id) => !input.story.events.some((e) => e.id === id)) || !["author", "ai"].includes(review.reviewer) || !["compatible", "needs-review"].includes(review.verdict) || !review.reason?.trim() || typeof review.signature !== "string") errors.push("\u5BA1\u9605\u8BB0\u5F55\u65E0\u6548");
    }
    for (const e of input.story.events) {
      if (e.subjectIds !== void 0 || e.subjectStatus !== void 0) errors.push(...subjectErrors(input, e));
      if (e.authorConfirmation?.confirmed && !e.authorConfirmation.reason?.trim()) errors.push(e.id + " \u4F5C\u8005\u786E\u8BA4\u9700\u8981\u8BB0\u5F55\u4F9D\u636E");
      if (e.temporal && (!Array.isArray(e.temporal.after) || !Array.isArray(e.temporal.simultaneous))) errors.push(e.id + " \u65F6\u95F4\u5173\u7CFB\u987B\u4E3A\u5217\u8868");
      if (e.origin === "ai" && e.confidence !== "candidate" && !e.authorConfirmation?.confirmed) errors.push(e.id + " AI \u5019\u9009\u672A\u7ECF\u4F5C\u8005\u786E\u8BA4");
    }
    if (!errors.length) {
      const plan = temporalPlan(input.story.events);
      errors.push(...plan.errors);
      const anchored = /* @__PURE__ */ new Set();
      for (const a of input.story.userAnchors || []) if (a.active) {
        const k = plan.groupFor(a.eventId) + "::" + a.entityId + "::" + a.field;
        if (anchored.has(k)) errors.push("\u540C\u65F6\u7EC4\u5185\u540C\u4E00\u5B57\u6BB5\u5B58\u5728\u591A\u4E2A\u6709\u6548\u951A\u5B9A");
        anchored.add(k);
      }
    }
    return errors;
  } catch (err) {
    return ["\u9879\u76EE\u7ED3\u6784\u65E0\u6548\uFF1A" + err.message];
  }
}
function run(input) {
  return execute(input, []);
}
function simulateCandidates(input, eventIds) {
  const p = migrate(input);
  if (!eventIds.length || eventIds.some((id) => !p.story.events.some((e) => e.id === id && e.confidence === "candidate"))) throw Error("\u9884\u6F14\u4EC5\u63A5\u53D7\u660E\u786E\u9009\u5B9A\u7684\u5019\u9009\u4E8B\u4EF6");
  const r = execute(p, eventIds);
  return { ...r, simulation: { eventIds: [...eventIds], notice: "\u5047\u8BBE\u5019\u9009\u6210\u7ACB\u65F6\u7684\u7ED3\u679C\uFF1B\u4E0D\u662F\u4F5C\u8005\u786E\u8BA4\uFF0C\u672A\u5199\u5165\u6709\u6548\u9879\u76EE\u3002" } };
}
function execute(input, hypotheses) {
  const errors = validate(input);
  if (errors.length) return { errors, events: [], snapshots: [], findings: [], manual: [], state: {}, sourceChecks: [] };
  const p = migrate(input), story = copy(p.story), plan = temporalPlan(story.events);
  if (plan.errors.length) return { errors: plan.errors, events: [], snapshots: [], findings: [], manual: [], state: {}, sourceChecks: [] };
  let order = 0;
  const events = plan.ordered.flatMap((group) => plan.groups.get(group).sort((a, b) => a.order - b.order).map((e) => ({ ...e, order: ++order, _simGroup: group, confidence: hypotheses.includes(e.id) ? "annotated" : e.origin === "ai" && !e.authorConfirmation?.confirmed ? "candidate" : e.confidence })));
  const result = runCore({ ...story, schemaVersion: 1, layout: {}, events }, { uncertain: temporalUncertainty(story, plan) });
  result.events = story.events;
  result.executionNote = p.story.timePolicy === "partial-order" ? "\u660E\u786E\u65F6\u95F4\u5173\u7CFB\u4F18\u5148\uFF1B\u540C\u5B57\u6BB5\u5B58\u5728\u672A\u5B9A\u987A\u5E8F\u65F6\u4FDD\u7559\u672A\u77E5\u3002\u5448\u73B0\u5E8F\u53F7\u4E0D\u7B49\u4E8E\u6545\u4E8B\u65F6\u95F4\u3002" : "\u6CBF\u7528\u5448\u73B0\u987A\u5E8F\u5DE5\u4F5C\u5047\u8BBE\uFF1B\u5C1A\u672A\u767B\u8BB0\u7684\u6545\u4E8B\u5148\u540E\u4E0D\u662F\u786E\u5B9A\u7ED3\u8BBA\u3002";
  return annotateResult(p, result);
}
function contextPack(p, sceneId, r = run(p)) {
  const events = p.story.events.filter((e) => e.sceneId === sceneId).sort((a, b) => a.order - b.order), ids = new Set(events.map((e) => e.id)), entities = new Set(events.flatMap((e) => [...e.participants, ...e.conditions.map((c) => c.entityId), ...e.effects.map((f) => f.entityId), ...(p.story.userAnchors || []).filter((a) => a.active && a.eventId === e.id).map((a) => a.entityId)]));
  const rules = p.story.constraints.filter((c) => !c.eventIds?.length || c.eventIds.some((id) => ids.has(id)));
  for (const c of rules) for (const x of [...c.when || [], ...c.checks || [], ...c.duration ? [c.duration] : []]) entities.add(x.entityId);
  const plan = temporalPlan(p.story.events), ordered = plan.ordered.flatMap((g) => [...plan.groups.get(g)].sort((a, b) => a.order - b.order)), first = ordered.find((e) => ids.has(e.id)), enter = r.snapshots.find((s) => s.eventId === first?.id)?.before || {}, relevantState = Object.fromEntries(Object.entries(enter).filter(([k]) => entities.has(k.split("::")[0])));
  const firstIndex = first ? ordered.findIndex((e) => e.id === first.id) : 0, recent = ordered.slice(0, firstIndex).filter((e) => plan.groupFor(e.id) !== plan.groupFor(first.id)).slice(-3);
  return { schemaVersion: 1, kind: "scene-context", project: p.story.title, scene: p.story.scenes.find((s) => s.id === sceneId), creative: p.creative[sceneId] || {}, enteringState: relevantState, enteringEventId: first?.id, rules, recentEvents: recent.map((e) => ({ id: e.id, title: e.title, effects: e.effects })), userAnchors: (p.story.userAnchors || []).filter((a) => ids.has(a.eventId) || Object.values(relevantState).some((f) => f.provenance?.anchorIds.includes(a.id))), events: events.map((e) => ({ id: e.id, title: e.title, ...e.eventType === "dialogue" ? { eventType: e.eventType, dialogue: e.dialogue } : {}, subjectIds: e.subjectIds || [], subjectStatus: e.subjectStatus || "legacy-unregistered", conditions: e.conditions, effects: e.effects, layer: e.layer, confirmation: e.authorConfirmation, source: e.anchor })), findings: [...r.findings, ...r.manual].filter((f) => ids.has(f.eventId) || (f.eventIds || []).some((id) => ids.has(id))), notice: "\u5019\u9009\u4E0D\u7B49\u4E8E\u4F5C\u8005\u786E\u8BA4\uFF1B\u6838\u67E5\u76F8\u5BB9\u4E0D\u7B49\u4E8E\u4F5C\u54C1\u5B9A\u7A3F\u3002\u672A\u4F7F\u7528\u5916\u90E8 AI\uFF0C\u4E5F\u672A\u9884\u8BBE\u6210\u672C\u8282\u7701\u6BD4\u4F8B\u3002" };
}
function changedImpact(before, after) {
  return impactFromResults(before, after, run(before), run(after));
}
function impactFromResults(before, after, a, b) {
  const anchorChanged = new Set([...before.story.userAnchors || [], ...after.story.userAnchors || []].filter((a2) => JSON.stringify(a2) !== JSON.stringify((before.story.userAnchors || []).find((x) => x.id === a2.id)) || JSON.stringify(a2) !== JSON.stringify((after.story.userAnchors || []).find((x) => x.id === a2.id))).map((a2) => a2.eventId));
  const changed = after.story.events.filter((e) => anchorChanged.has(e.id) || JSON.stringify(e) !== JSON.stringify(before.story.events.find((x) => x.id === e.id))).map((e) => e.id);
  const affected = after.story.events.filter((e) => {
    const oldShot = a.snapshots.find((s) => s.eventId === e.id), newShot = b.snapshots.find((s) => s.eventId === e.id);
    if (!oldShot || !newShot) return true;
    const reads = new Set(e.conditions.map((c) => c.entityId + "::" + c.field));
    for (const f of e.effects) {
      if (f.op === "assert" || f.op === "move") reads.add(f.entityId + "::" + f.field);
      if (f.op === "move") reads.add(f.entityId + "::" + (f.bindingField || "attachedTo"));
    }
    for (const c of after.story.constraints) {
      if (c.eventIds?.length && !c.eventIds.includes(e.id)) continue;
      for (const x of [...c.when || [], ...c.checks || []]) reads.add(x.entityId + "::" + x.field);
      if (c.duration) reads.add(c.duration.entityId + "::" + c.duration.field);
    }
    const outputs = new Set(e.effects.map((f) => f.entityId + "::" + f.field));
    return [...reads].some((k) => JSON.stringify(oldShot.before[k]) !== JSON.stringify(newShot.before[k])) || [...outputs].some((k) => JSON.stringify(oldShot.after[k]) !== JSON.stringify(newShot.after[k])) || JSON.stringify(a.findings.filter((f) => f.eventId === e.id)) !== JSON.stringify(b.findings.filter((f) => f.eventId === e.id));
  }).map((e) => e.id);
  return { changed, affected: affected.filter((id) => !changed.includes(id)) };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  EFFECTS,
  OPS,
  audienceIds,
  changedImpact,
  condition,
  contextPack,
  copy,
  defaultView,
  impactFromResults,
  key,
  migrate,
  parseScript,
  planEditTimeline,
  queryLoops,
  read,
  run,
  sha256,
  simulateCandidates,
  timelineEventType,
  validate,
  visibleEvent
});
