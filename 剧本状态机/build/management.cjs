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

// src/v2/management.ts
var management_exports = {};
__export(management_exports, {
  manage: () => manage
});
module.exports = __toCommonJS(management_exports);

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
function validateSubjectChanges(before, after) {
  const old = new Map((before?.story.events || []).map((e) => [e.id, e])), errors = [];
  const content = (e) => {
    const { order, sourceNeedsReview, editTiming, openLoops, ...rest } = e;
    return JSON.stringify(rest);
  };
  for (const event of after.story.events) {
    const previous = old.get(event.id);
    if (!previous || content(previous) !== content(event)) errors.push(...subjectErrors(after, event));
    else if (event.subjectIds !== void 0 || event.subjectStatus !== void 0) errors.push(...subjectErrors(after, event));
  }
  return errors;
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
var recordedDuration = (event) => {
  const effect = event.effects.find((f) => f.field === "blackSeconds" && f.op === "set" && isSeconds(f.value) && f.value > 0);
  return event.confidence === "candidate" ? void 0 : effect?.value;
};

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

// src/v2/series.ts
var factHash = (p) => sha256(JSON.stringify(p.story));
var ruleHash = (p) => sha256(JSON.stringify([p.story.constraints, p.story.relations]));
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
function revise(before, next, reason) {
  if (JSON.stringify(before.story) === JSON.stringify(next.story)) return next;
  const p = copy(next), hash = factHash(p), at = (/* @__PURE__ */ new Date()).toISOString();
  p.revisions = [...before.revisions || [], { id: "R" + sha256(hash + at).slice(0, 20), parent: before.revisions?.at(-1)?.id || null, at, reason, factHash: hash, ruleHash: ruleHash(p) }];
  return p;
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

// src/v2/actions.ts
var actionNames = { transfer: "\u8F6C\u4EA4\u7269\u54C1", place: "\u653E\u4E0B\u7269\u54C1", stow: "\u6536\u8D77\u7269\u54C1", power: "\u5DE5\u5177\u5F00\u5173", connection: "\u5EFA\u7ACB / \u89E3\u9664\u8FDE\u63A5", knowledge: "\u83B7\u5F97\u4FE1\u606F" };
function compileAction(p, spec, evidence) {
  if (!spec || !Object.hasOwn(actionNames, spec.type) || !spec.reason?.trim()) throw Error("\u52A8\u4F5C\u6A21\u677F\u9700\u8981\u6709\u6548\u7C7B\u578B\u53CA\u4F9D\u636E\u8BF4\u660E");
  const entity = (id) => {
    if (!id || !p.story.entities.some((e) => e.id === id)) throw Error("\u52A8\u4F5C\u5F15\u7528\u672A\u767B\u8BB0\u5BF9\u8C61\uFF1A" + id);
    return id;
  };
  entity(spec.entityId);
  const conditions = [], effects = [], participants = /* @__PURE__ */ new Set([spec.entityId]);
  const c = (field, value) => {
    conditions.push({ entityId: spec.entityId, field, op: "eq", value, label: "\u52A8\u4F5C\u8FDB\u5165\u6761\u4EF6\uFF1A" + field });
  };
  const effect = (field, value) => effects.push({ entityId: spec.entityId, field, op: "set", value, dependsOn: conditions.map((_, i) => i), reason: spec.reason, basis: conditions.length ? "derived" : "evidence" });
  if (["transfer", "place", "stow"].includes(spec.type)) {
    const from = entity(spec.fromId), to = entity(spec.toId);
    participants.add(from);
    participants.add(to);
    if (spec.type === "transfer" && from === to) throw Error("\u8F6C\u4EA4\u7684\u53CC\u65B9\u4E0D\u80FD\u76F8\u540C");
    c("holder", from);
    if (spec.type === "transfer") {
      effect("holder", to);
      effect("directLocation", "none");
    } else {
      effect("holder", "none");
      effect("directLocation", to);
      if (spec.type === "stow") effect("stowed", true);
    }
    if (spec.type !== "stow") effect("stowed", false);
  } else if (spec.type === "power") {
    if (typeof spec.enabled !== "boolean") throw Error("\u5F00\u5173\u9700\u8981\u660E\u786E\u662F\u6216\u5426");
    effect("powered", spec.enabled);
  } else if (spec.type === "connection") {
    const fields = { driving: "drivingConnection", loadBearing: "loadBearingConnection", clamping: "attachedTo", power: "powerConnection" };
    if (!Object.hasOwn(fields, spec.connection || "") || typeof spec.enabled !== "boolean") throw Error("\u8FDE\u63A5\u9700\u8981\u72EC\u7ACB\u7C7B\u578B\u53CA\u5EFA\u7ACB/\u89E3\u9664\u72B6\u6001");
    const to = entity(spec.toId);
    participants.add(to);
    if (!spec.enabled) c(fields[spec.connection], to);
    effect(fields[spec.connection], spec.enabled ? to : "none");
  } else {
    const topic = entity(spec.topicId);
    participants.add(topic);
    if (!["heard", "suspected", "believed", "confirmed"].includes(spec.level || "") || !["seen", "heard", "told", "document", "inferred"].includes(spec.method || "")) throw Error("\u8BA4\u77E5\u9700\u660E\u786E\u83B7\u77E5\u7A0B\u5EA6\u4E0E\u9014\u5F84");
    if (!evidence) throw Error("\u8BA4\u77E5\u53D8\u5316\u5FC5\u987B\u7ED1\u5B9A\u6B63\u6587\u8BC1\u636E\uFF1B\u539F\u53E5\u5B58\u5728\u4E0D\u7B49\u4E8E\u8BED\u4E49\u5DF2\u8BC1\u5B9E");
    const src = p.story.sources.find((x) => x.id === evidence.sourceId);
    if (!src || src.text.split("\n").slice(evidence.start - 1, evidence.end).join("\n") !== evidence.quote) throw Error("\u8BA4\u77E5\u8BC1\u636E\u4E0E\u539F\u53E5\u4E0D\u4E00\u81F4");
    effect("awareness:" + topic, spec.level);
    effect("awarenessMethod:" + topic, spec.method);
  }
  return { participants: [...participants], conditions, effects, action: { version: 1, spec: copy(spec) } };
}

// src/v2/reviews.ts
function reviewSignature(p, eventIds, r) {
  if (!eventIds.length) throw Error("\u8BF7\u9009\u62E9\u5BA1\u9605\u4E8B\u4EF6");
  const rules = rulesIndex(p.story), evidenceEvents = new Set(eventIds), sourceIds = /* @__PURE__ */ new Set();
  const payload = eventIds.map((id) => {
    const e = p.story.events.find((e2) => e2.id === id), s = r.snapshots.find((s2) => s2.eventId === id);
    if (!e || !s) throw Error("\u5F53\u524D\u5BA1\u9605\u8303\u56F4\u5C1A\u672A\u5B8C\u6210\u6838\u67E5");
    if (e.anchor) sourceIds.add(e.anchor.sourceId);
    const cs = rules(id), keys = accesses(e, cs).reads;
    const inputs = [...keys].sort().map((k) => {
      const [entityId, ...parts] = k.split("::"), f = read(s.before, entityId, parts.join("::"));
      for (const origin of f.evidence) if (!origin.startsWith("@anchor:")) evidenceEvents.add(origin);
      return [k, f];
    });
    return { event: e, rules: cs, inputs, anchors: s.anchorApplications || [] };
  });
  for (const e of p.story.events) if (evidenceEvents.has(e.id) && e.anchor) sourceIds.add(e.anchor.sourceId);
  return sha256(JSON.stringify({ payload, sources: p.story.sources.filter((s) => sourceIds.has(s.id)).map((s) => [s.id, s.sha256, sha256(s.text)]), relations: p.story.relations }));
}
function createReview(p, eventIds, r, reviewer, verdict, reason) {
  if (!reason.trim()) throw Error("\u5BA1\u9605\u9700\u8981\u7406\u7531");
  if (!["author", "ai"].includes(reviewer) || !["compatible", "needs-review"].includes(verdict)) throw Error("\u5BA1\u9605\u7C7B\u578B\u65E0\u6548");
  const signature = reviewSignature(p, eventIds, r), at = (/* @__PURE__ */ new Date()).toISOString();
  return { id: "REVIEW_" + sha256(at + signature).slice(0, 16), eventIds: [...eventIds], reviewer, verdict, reason, createdAt: at, signature, history: [{ at, reason, action: "created" }] };
}

// src/v2/global-engine.ts
var ENGINE_VERSION = "global-replay-3";
var equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
var ReplaySession = class {
  project;
  records = [];
  state = {};
  checkpoints = [];
  stats = {};
  loadedCache = null;
  resultBase;
  decorate;
  eventIndex = /* @__PURE__ */ new Map();
  history = /* @__PURE__ */ new Map();
  initial = {};
  byEntity = /* @__PURE__ */ new Map();
  update(input) {
    const start = performance.now(), p = migrate(input), errors = validate(p);
    if (errors.length) throw Error(errors.join("\n"));
    const plan = temporalPlan(p.story.events), ruleFor = rulesIndex(p.story), uncertain = temporalUncertainty(p.story, plan), sources = new Map(p.story.sources.map((s) => [s.id, s])), sourceInfo = new Map(p.story.sources.map((s) => [s.id, { hash: sha256(s.text), registered: s.sha256 }])), bad = [...sourceInfo].filter(([id, x]) => x.hash !== x.registered).map(([id]) => id);
    const sceneEpisode = new Map(p.story.scenes.map((s) => [s.id, s.episodeId])), episodeSource = new Map(p.story.episodes.map((e) => [e.id, e.currentSourceId]));
    const entityIds = new Set(p.story.entities.map((e) => e.id));
    const sourceMap = new Map(p.story.sources.map((s) => [s.id, s])), allOrder = /* @__PURE__ */ new Map();
    let n = 0;
    for (const g of plan.ordered) for (const e of [...plan.groups.get(g)].sort((a, b) => a.order - b.order)) allOrder.set(e.id, n++);
    const hadPrevious = this.project?.projectId === p.projectId, previous = hadPrevious ? new Map(this.records.map((r) => [r.id, r])) : /* @__PURE__ */ new Map(), anchors = /* @__PURE__ */ new Map();
    for (const a of p.story.userAnchors || []) if (a.active) {
      const g = plan.groupFor(a.eventId);
      if (!anchors.has(g)) anchors.set(g, []);
      anchors.get(g).push(a);
    }
    this.initial = {};
    for (const f of p.story.initialFacts) this.initial[f.entityId + "::" + f.field] = { status: f.value == null ? "unknown" : f.status || "known", value: f.value ?? null, evidence: [f.evidence || "\u9879\u76EE\u521D\u59CB\u6761\u4EF6"], blockedBy: [] };
    let state = { ...this.initial }, records = [], checkpoints = [];
    let executed = 0, reused = 0;
    const changedEventIds = [], affectedEventIds = [];
    const facts = factHash(p), rulesHash = ruleHash(p);
    const warm = this.loadedCache;
    this.loadedCache = null;
    if (warm?.facts === facts && warm?.rules === rulesHash && warm.state && Array.isArray(warm.checkpoints)) {
      records = this.records;
      state = copy(warm.state);
      checkpoints = copy(warm.checkpoints);
      reused = records.length;
    } else for (const group of plan.ordered) {
      deadlineCheck(start);
      const es = [...plan.groups.get(group)].sort((a, b) => a.order - b.order), groupRules = [...new Map(es.flatMap((e) => ruleFor(e.id)).map((c) => [c.id, c])).values()], readKeys = /* @__PURE__ */ new Set(), writeKeys = /* @__PURE__ */ new Set();
      for (const e of es) {
        const a = accesses(e, ruleFor(e.id));
        a.reads.forEach((k) => readKeys.add(k));
        a.writes.forEach((k) => writeKeys.add(k));
        for (const f of e.effects) if (f.op === "move" && f.mode === "whole") {
          const bound = state[f.entityId + "::" + (f.bindingField || "attachedTo")];
          if (typeof bound?.value === "string") writeKeys.add(bound.value + "::" + f.field);
        }
      }
      for (const a of anchors.get(group) || []) {
        readKeys.add(a.entityId + "::" + a.field);
        writeKeys.add(a.entityId + "::" + a.field);
      }
      const selected = [.../* @__PURE__ */ new Set([...readKeys, ...writeKeys])].sort(), entry = {};
      for (const k of selected) if (state[k]) entry[k] = state[k];
      const signature = JSON.stringify([ENGINE_VERSION, es, groupRules, (anchors.get(group) || []).map((a) => [a, a.manuscript.anchor ? sourceInfo.get(a.manuscript.anchor.sourceId) : null]), es.flatMap((e) => e.effects.filter((f) => f.op === "move").map((f) => {
        const x = state[f.entityId + "::" + (f.bindingField || "attachedTo")]?.value;
        return [x, entityIds.has(String(x))];
      })), es.map((e) => [e.id, uncertain[e.id] || [], e.anchor ? sourceInfo.get(e.anchor.sourceId) : null, episodeSource.get(sceneEpisode.get(e.sceneId)) || null]), p.story.currentSourceId, es.some((e) => e.effects.some((f) => f.op === "move")) ? p.story.relations : null, groupRules.some((c) => c.type === "order") ? groupRules.filter((c) => c.type === "order").map((c) => [c.id, (c.sequence || []).map((id) => allOrder.get(id))]) : null]);
      const inputKey = JSON.stringify(entry), old = previous.get(group);
      let record;
      if (old && old.signature === signature && old.input === inputKey) {
        record = old;
        reused++;
      } else {
        const run = runCore({ ...p.story, events: es.map((e) => ({ ...e, _simGroup: group })), constraints: groupRules, userAnchors: anchors.get(group) || [], manualFindings: [] }, { prevalidated: true, initialState: entry, badSources: bad, sourceMap, orderIndex: allOrder, skipDownstream: true, uncertain });
        if (run.errors.length) throw Error(run.errors.join("\n"));
        const delta = {};
        for (const [k, v] of Object.entries(run.state)) if (!equal(entry[k], v)) delta[k] = v;
        record = { id: group, signature, input: inputKey, delta, shots: run.snapshots, findings: run.findings };
        executed++;
      }
      if (!old && hadPrevious) changedEventIds.push(...es.map((e) => e.id));
      else if (old && record !== old) (old.signature !== signature ? changedEventIds : affectedEventIds).push(...es.map((e) => e.id));
      records.push(record);
      Object.assign(state, record.delta);
      if (records.length % 256 === 0) {
        checkpoints.push({ index: records.length - 1, state: copy(state), facts, rules: rulesHash });
        if (checkpoints.length > 8) checkpoints.shift();
      }
    }
    deadlineCheck(start);
    this.project = p;
    this.records = records;
    this.state = state;
    this.checkpoints = checkpoints;
    this.eventIndex.clear();
    this.history.clear();
    this.byEntity.clear();
    const allKeys = new Set(Object.keys(this.initial));
    records.forEach((r, index) => {
      for (const s of r.shots) this.eventIndex.set(s.eventId, index);
      for (const [k, fact] of Object.entries(r.delta)) {
        allKeys.add(k);
        if (!this.history.has(k)) this.history.set(k, []);
        this.history.get(k).push({ index, fact });
      }
    });
    for (const k of allKeys) {
      const id = k.slice(0, k.indexOf("::"));
      if (!this.byEntity.has(id)) this.byEntity.set(id, []);
      this.byEntity.get(id).push(k);
    }
    const findings = copy(records.flatMap((r) => r.findings));
    attachDownstream(findings);
    const snapshots = records.flatMap((r) => r.shots);
    this.resultBase = { errors: [], events: p.story.events, snapshots, findings, manual: p.story.manualFindings.map((q) => ({ ...q, origin: "manual", eventId: q.eventIds?.[0], triage: p.story.triage[q.id] || { status: "open", reason: "" } })), state: {}, sourceChecks: [...sourceInfo].map(([id, x]) => ({ id, valid: x.hash === x.registered })), executionNote: p.story.timePolicy === "partial-order" ? "\u660E\u786E\u65F6\u95F4\u5173\u7CFB\u4F18\u5148\uFF1B\u540C\u5B57\u6BB5\u5B58\u5728\u672A\u5B9A\u987A\u5E8F\u65F6\u4FDD\u7559\u672A\u77E5\u3002\u5448\u73B0\u5E8F\u53F7\u4E0D\u7B49\u4E8E\u6545\u4E8B\u65F6\u95F4\u3002" : "\u6CBF\u7528\u5448\u73B0\u987A\u5E8F\u5DE5\u4F5C\u5047\u8BBE\uFF1B\u5C1A\u672A\u767B\u8BB0\u7684\u6545\u4E8B\u5148\u540E\u4E0D\u662F\u786E\u5B9A\u7ED3\u8BBA\u3002" };
    for (const f of findings) f.triage = p.story.triage[f.id] || { status: "open", reason: "" };
    this.decorate = createFactAnnotator(p, this.resultBase);
    for (const s of snapshots) {
      this.decorate(s.before, s.eventId);
      this.decorate(s.after, s.eventId);
    }
    this.stats = { changedEventIds: changedEventIds.slice(0, 200), affectedEventIds: affectedEventIds.slice(0, 200), impactTruncated: changedEventIds.length > 200 || affectedEventIds.length > 200, mode: "field-dependency-replay", groups: records.length, executedGroups: executed, reusedGroups: reused, checkpoints: checkpoints.length, milliseconds: performance.now() - start, factVersion: facts, ruleVersion: rulesHash, engineVersion: ENGINE_VERSION, notice: "\u626B\u63CF\u4E8B\u4EF6\u4E0E\u4F9D\u8D56\u7D22\u5F15\uFF1B\u4EC5\u91CD\u65B0\u6267\u884C\u8F93\u5165\u6216\u5B9A\u4E49\u53D8\u5316\u7684\u7EC4\u3002\u68C0\u67E5\u70B9\u6700\u591A\u4FDD\u7559\u516B\u4E2A\uFF0C\u4E8B\u5B9E\u4E0E\u89C4\u5219\u7248\u672C\u6539\u53D8\u540E\u91CD\u65B0\u751F\u6210\u3002" };
    deadlineCheck(start);
    return this.stats;
  }
  valueAt(k, index) {
    const h = this.history.get(k) || [];
    let l = 0, r = h.length;
    while (l < r) {
      const m = l + r >> 1;
      if (h[m].index <= index) l = m + 1;
      else r = m;
    }
    return l ? h[l - 1].fact : this.initial[k];
  }
  snapshotAt(eventId, entityIds) {
    const index = this.eventIndex.get(eventId);
    if (index === void 0) throw Error("\u4E8B\u4EF6\u4E0D\u5B58\u5728\uFF1A" + eventId);
    const shot = this.records[index].shots.find((s) => s.eventId === eventId);
    const keys = entityIds ? [...new Set(entityIds.flatMap((id) => this.byEntity.get(id) || []))] : [...this.byEntity.values()].flat();
    const before = {}, after = {};
    for (const k of keys) {
      const a = this.valueAt(k, index - 1), b = this.valueAt(k, index);
      if (a) before[k] = copy(a);
      if (b) after[k] = copy(b);
    }
    for (const [k, v] of Object.entries(shot.before)) if (!entityIds || keys.includes(k)) before[k] = copy(v);
    this.decorate(before, eventId);
    this.decorate(after, eventId);
    return { ...copy(shot), before, after };
  }
  result(scope = {}) {
    if (scope.sceneId && !this.project.story.scenes.some((s) => s.id === scope.sceneId)) throw Error("\u573A\u6B21\u4E0D\u5B58\u5728");
    if (scope.eventId && !this.project.story.events.some((e) => e.id === scope.eventId)) throw Error("\u4E8B\u4EF6\u4E0D\u5B58\u5728");
    if (scope.episodeId && !this.project.story.episodes.some((e) => e.id === scope.episodeId)) throw Error("\u96C6\u4E0D\u5B58\u5728");
    const episodeScenes = new Set(this.project.story.scenes.filter((s) => s.episodeId === scope.episodeId).map((s) => s.id));
    const selected = this.project.story.events.filter((e) => (!scope.episodeId || episodeScenes.has(e.sceneId)) && (!scope.sceneId || e.sceneId === scope.sceneId) && (!scope.eventId || e.id === scope.eventId) && (!scope.entityId || [...e.participants, ...e.conditions.map((c) => c.entityId), ...e.effects.map((f) => f.entityId)].includes(scope.entityId)));
    const entities = new Set(selected.flatMap((e) => [...e.participants, ...e.conditions.map((c) => c.entityId), ...e.effects.map((f) => f.entityId), ...(this.project.story.userAnchors || []).filter((a) => a.eventId === e.id).map((a) => a.entityId)]));
    const ruleFor = rulesIndex(this.project.story);
    for (const e of selected) for (const c of ruleFor(e.id)) for (const x of [...c.when || [], ...c.checks || [], ...c.duration ? [c.duration] : []]) entities.add(x.entityId);
    const snapshots = scope.sceneId || scope.episodeId || scope.eventId ? selected.map((e) => this.snapshotAt(e.id, [...entities])) : [];
    const state = {};
    for (const [k, f] of Object.entries(this.state)) if ((!scope.entityId || k.startsWith(scope.entityId + "::")) && (!(scope.sceneId || scope.episodeId || scope.eventId) || entities.has(k.slice(0, k.indexOf("::"))))) state[k] = copy(f);
    this.decorate(state, this.records.at(-1)?.shots.at(-1)?.eventId || "");
    return { ...this.resultBase, snapshots, state, calculation: this.stats };
  }
  stateAt(eventId) {
    const index = this.eventIndex.get(eventId);
    if (index === void 0) throw Error("\u4E8B\u4EF6\u4E0D\u5B58\u5728");
    const cp = [...this.checkpoints].reverse().find((c) => c.index <= index && c.facts === this.stats.factVersion && c.rules === this.stats.ruleVersion);
    const state = copy(cp?.state || this.initial);
    for (let i = (cp?.index ?? -1) + 1; i <= index; i++) Object.assign(state, copy(this.records[i].delta));
    return state;
  }
  trace(entityId, offset = 0, limit = 100) {
    if (!Number.isInteger(offset) || offset < 0 || !Number.isInteger(limit) || limit < 1 || limit > 200) throw Error("\u5206\u9875\u9700\u975E\u8D1F\u6574\u6570 offset \u4E0E 1\u2014200 \u7684 limit");
    if (!this.project.story.entities.some((e) => e.id === entityId)) throw Error("\u5BF9\u8C61\u4E0D\u5B58\u5728");
    const rows = [];
    for (const r of this.records) for (const s of r.shots) {
      const fields = Object.entries(r.delta).filter(([k]) => k.startsWith(entityId + "::"));
      if (fields.length) rows.push({ eventId: s.eventId, changes: Object.fromEntries(fields), anchors: s.anchorApplications?.filter((a) => a.entityId === entityId) || [] });
    }
    return { entityId, total: rows.length, offset, limit, rows: rows.slice(offset, offset + limit) };
  }
  exportCache() {
    const payload = { engine: ENGINE_VERSION, projectId: this.project.projectId, facts: this.stats.factVersion, rules: this.stats.ruleVersion, records: this.records, state: this.state, checkpoints: this.checkpoints };
    return { payload, sha256: sha256(JSON.stringify(payload)) };
  }
  importCache(value) {
    if (value?.payload?.engine !== ENGINE_VERSION || value.sha256 !== sha256(JSON.stringify(value.payload))) return false;
    this.project = { projectId: value.payload.projectId };
    this.records = value.payload.records;
    this.loadedCache = value.payload;
    return true;
  }
};

// src/v2/management.ts
function manage(p, request) {
  if (request?.authorConfirmed !== true || !request.reason?.trim() || !request.evidence?.trim() || !Array.isArray(request.operations) || !request.operations.length) throw Error("\u7BA1\u7406\u53D8\u66F4\u9700\u8981\u660E\u786E\u4F5C\u8005\u786E\u8BA4\u3001\u7406\u7531\u3001\u51FA\u5904\u4E0E operations\uFF1B\u5019\u9009\u4ECD\u7528 propose/preview");
  const n = copy(p), at = (/* @__PURE__ */ new Date()).toISOString();
  for (const op of request.operations) {
    if (op.op === "storyTitle") {
      if (typeof op.title !== "string" || !op.title.trim()) throw Error("\u5168\u5267\u6807\u9898\u4E0D\u80FD\u4E3A\u7A7A");
      n.story.title = op.title.trim();
    } else if (op.op === "addEpisode") {
      if (n.story.episodes.some((e) => e.id === op.episode.id)) throw Error("\u96C6 ID \u5DF2\u5B58\u5728");
      n.story.episodes.push(copy(op.episode));
    } else if (op.op === "updateEpisode") {
      const episode = n.story.episodes.find((e) => e.id === op.episodeId);
      if (!episode || !op.changes || !Object.keys(op.changes).length || Object.keys(op.changes).some((k) => !["title", "sourceStatus", "currentSourceId"].includes(k)) || Object.values(op.changes).some((v) => typeof v !== "string" || !v.trim())) throw Error("\u4FEE\u6539\u96C6\u4FE1\u606F\u9700\u8981\u6709\u6548\u96C6 ID \u548C\u975E\u7A7A\u6807\u9898\u3001\u6765\u6E90\u8BF4\u660E\u6216\u6765\u6E90 ID");
      if (op.changes.currentSourceId && !n.story.sources.some((s) => s.id === op.changes.currentSourceId)) throw Error("\u65B0\u7684\u5F53\u524D\u6765\u6E90\u5FC5\u987B\u5148\u767B\u8BB0");
      Object.assign(episode, copy(op.changes));
    } else if (op.op === "retireDraftScene") {
      const scene = n.story.scenes.find((s) => s.id === op.sceneId && s.episodeId === op.episodeId);
      if (!scene || n.story.scenes.filter((s) => s.episodeId === op.episodeId).length < 2) throw Error("\u9000\u5F79\u89C4\u5212\u6BB5\u524D\u987B\u5728\u540C\u4E00\u96C6\u767B\u8BB0\u66FF\u4EE3\u573A\u6B21");
      const events = n.story.events.filter((e) => e.sceneId === scene.id);
      if (!events.length || events.some((e) => e.confidence !== "candidate" || e.effects.length || e.authorConfirmation?.confirmed)) throw Error("\u53EA\u80FD\u9000\u5F79\u65E0\u751F\u6548\u72B6\u6001\u7684\u89C4\u5212\u5019\u9009\u573A\u6B21");
      const ids = new Set(events.map((e) => e.id));
      const references = (record) => [...record.eventIds || [], ...record.eventId ? [record.eventId] : []];
      if (n.story.events.some((e) => !ids.has(e.id) && [...e.after || [], ...e.temporal?.after || [], ...e.temporal?.simultaneous || [], ...(e.openLoops || []).map((loop) => loop.closedBy)].some((id) => id && ids.has(id))) || (n.story.userAnchors || []).some((a) => ids.has(a.eventId)) || (n.story.coverage || []).some((c) => c.primaryUnits.some((u) => u.eventIds.some((id) => ids.has(id)))) || (n.story.reviews || []).some((r) => r.eventIds.some((id) => ids.has(id))) || n.story.constraints.some((c) => [...c.eventIds || [], ...c.sequence || []].some((id) => ids.has(id))) || n.story.manualFindings.some((f) => references(f).some((id) => ids.has(id)) && references(f).some((id) => !ids.has(id))) || n.creative[scene.id] || n.metrics.some((m) => m.sceneId === scene.id) || n.view.sceneId === scene.id || n.view.bookmark?.sceneId === scene.id) throw Error("\u89C4\u5212\u5019\u9009\u4ECD\u88AB\u5176\u4ED6\u5185\u5BB9\u5F15\u7528\uFF0C\u8BF7\u5148\u6838\u5BF9");
      n.story.manualFindings = n.story.manualFindings.filter((f) => !references(f).some((id) => ids.has(id)));
      n.story.events = n.story.events.filter((e) => !ids.has(e.id));
      n.story.scenes = n.story.scenes.filter((s) => s.id !== scene.id);
    } else if (op.op === "retireEvents") {
      const ids = new Set(Array.isArray(op.eventIds) ? op.eventIds.filter((id) => typeof id === "string" && id) : []);
      if (!op.episodeId || !ids.size) throw Error("\u4F5C\u8005\u5220\u9664\u4E8B\u4EF6\u9700\u8981\u96C6 ID \u4E0E\u4E8B\u4EF6 ID \u5217\u8868");
      const sceneIds = new Set(n.story.scenes.filter((s) => s.episodeId === op.episodeId).map((s) => s.id));
      const targets = n.story.events.filter((e) => ids.has(e.id));
      if (targets.length !== ids.size || targets.some((e) => !sceneIds.has(e.sceneId))) throw Error("\u5220\u9664\u7684\u4E8B\u4EF6\u987B\u5168\u90E8\u5B58\u5728\u4E14\u5C5E\u4E8E\u6307\u5B9A\u96C6");
      const references = (record) => [...record.eventIds || [], ...record.eventId ? [record.eventId] : []];
      const outside = n.story.events.filter((e) => !ids.has(e.id));
      if (outside.some((e) => [...e.after || [], ...e.temporal?.after || [], ...e.temporal?.simultaneous || [], ...(e.openLoops || []).map((loop) => loop.closedBy), ...e.editTiming?.dialogueSpan || [], e.editTiming?.alignTo].some((id) => id && ids.has(id))) || (n.story.userAnchors || []).some((a) => ids.has(a.eventId)) || (n.story.coverage || []).some((c) => c.primaryUnits.some((u) => u.eventIds.some((id) => ids.has(id)))) || (n.story.reviews || []).some((r) => r.eventIds.some((id) => ids.has(id))) || n.story.constraints.some((c) => [...c.eventIds || [], ...c.sequence || []].some((id) => ids.has(id))) || n.story.manualFindings.some((f) => references(f).some((id) => ids.has(id)) && references(f).some((id) => !ids.has(id)))) throw Error("\u5F85\u5220\u9664\u4E8B\u4EF6\u4ECD\u88AB\u5176\u4ED6\u5185\u5BB9\u5F15\u7528\uFF0C\u8BF7\u5148\u6838\u5BF9");
      n.story.manualFindings = n.story.manualFindings.filter((f) => !references(f).some((id) => ids.has(id)));
      n.story.events = outside;
      const entityIds = new Set(Array.isArray(op.entityIds) ? op.entityIds : []);
      for (const entityId of entityIds) {
        const used = n.story.events.some((e) => [...e.participants, ...e.subjectIds || [], ...e.conditions.map((c) => c.entityId), ...e.effects.map((f) => f.entityId), e.dialogue?.speakerId, ...e.dialogue?.addresseeIds || [], ...e.dialogue?.heardByIds || [], e.audience?.entityId].includes(entityId)) || (n.story.userAnchors || []).some((a) => a.entityId === entityId) || (n.story.initialFacts || []).some((f) => f.entityId === entityId) || n.story.relations.some((r) => r.from === entityId || r.to === entityId) || JSON.stringify(n.story.constraints).includes('"' + entityId + '"');
        if (used || !n.story.entities.some((e) => e.id === entityId)) throw Error("\u5BF9\u8C61\u4E0D\u5B58\u5728\u6216\u4ECD\u88AB\u5F15\u7528\uFF0C\u4E0D\u80FD\u968F\u4E8B\u4EF6\u5220\u9664\uFF1A" + entityId);
      }
      n.story.entities = n.story.entities.filter((e) => !entityIds.has(e.id));
    } else if (op.op === "updateScene") {
      const scene = n.story.scenes.find((s) => s.id === op.sceneId);
      if (!scene || !op.changes || !Object.keys(op.changes).length || Object.keys(op.changes).some((k) => !["title", "timeRelation"].includes(k)) || Object.values(op.changes).some((v) => typeof v !== "string" || !v.trim())) throw Error("\u4FEE\u6539\u573A\u6B21\u9700\u8981\u6709\u6548\u573A\u6B21 ID \u548C\u975E\u7A7A\u6807\u9898\u6216\u65F6\u95F4\u5173\u7CFB");
      Object.assign(scene, copy(op.changes));
    } else if (op.op === "assignScene") {
      const s = n.story.scenes.find((s2) => s2.id === op.sceneId);
      if (!s) throw Error("\u573A\u6B21\u4E0D\u5B58\u5728");
      s.episodeId = op.episodeId;
    } else if (op.op === "coverage") {
      const s = n.story.scenes.find((s2) => s2.id === op.sceneId);
      if (!s) throw Error("\u573A\u6B21\u4E0D\u5B58\u5728");
      s.registration = { status: op.status, reason: request.reason };
    } else if (op.op === "sceneTiming") {
      const s = n.story.scenes.find((s2) => s2.id === op.sceneId);
      if (!s) throw Error("\u573A\u6B21\u4E0D\u5B58\u5728");
      if (op.timing === null) delete s.editDuration;
      else if (op.timing) s.editDuration = copy(op.timing);
      else throw Error("\u8BF7\u586B\u5199\u573A\u6B21\u65F6\u957F\u6216\u7528 null \u6E05\u9664");
    } else if (op.op === "addSource") {
      if (!op.source?.id || n.story.sources.some((s) => s.id === op.source.id)) throw Error("\u6765\u6E90 ID \u5DF2\u5B58\u5728\u6216\u65E0\u6548");
      n.story.sources.push(copy(op.source));
    } else if (op.op === "addSourceCoverage") {
      n.story.coverage = [...n.story.coverage || [], copy(op.coverage)];
    } else if (op.op === "addRelation") {
      if (!op.relation?.from || !op.relation?.to || !op.relation?.type) throw Error("\u5173\u7CFB\u7F3A\u5C11\u5BF9\u8C61\u6216\u7C7B\u578B");
      if (!n.story.relations.some((r) => r.from === op.relation.from && r.to === op.relation.to && r.type === op.relation.type)) n.story.relations.push(copy(op.relation));
    } else if (op.op === "addFinding") {
      if (!op.finding?.id || n.story.manualFindings.some((f) => f.id === op.finding.id)) throw Error("\u4EBA\u5DE5\u6838\u67E5 ID \u5DF2\u5B58\u5728\u6216\u65E0\u6548");
      n.story.manualFindings.push(copy(op.finding));
    } else if (op.op === "updateFinding") {
      const f = n.story.manualFindings.find((f2) => f2.id === op.id);
      if (!f || !op.changes || Object.keys(op.changes).some((k) => !["title", "detail"].includes(k)) || Object.values(op.changes).some((v) => typeof v !== "string" || !v.trim())) throw Error("\u4EBA\u5DE5\u95EE\u9898\u4FEE\u6B63\u9700\u8981\u6709\u6548 ID \u4E0E\u975E\u7A7A\u6807\u9898\u6216\u8BE6\u60C5");
      Object.assign(f, copy(op.changes));
      if (op.status) {
        if (!["open", "resolved"].includes(op.status) || !op.statusReason?.trim()) throw Error("\u95EE\u9898\u72B6\u6001\u53D8\u66F4\u9700\u8981\u660E\u786E\u72B6\u6001\u548C\u7406\u7531");
        n.story.triage[f.id] = { status: op.status, reason: op.statusReason + "\uFF1B\u51FA\u5904\uFF1A" + request.evidence };
      }
    } else if (op.op === "addScene") {
      if (n.story.scenes.some((s) => s.id === op.scene.id)) throw Error("\u573A\u6B21 ID \u5DF2\u5B58\u5728");
      n.story.scenes.push({ ...copy(op.scene), registration: { status: "unreviewed", reason: "\u65B0\u573A\u6B21\u672A\u786E\u8BA4\u6807\u6CE8\u8986\u76D6" } });
    } else if (op.op === "entity") {
      const old = n.story.entities.findIndex((e) => e.id === op.entity.id);
      if (old < 0) n.story.entities.push(copy(op.entity));
      else n.story.entities[old] = copy(op.entity);
    } else if (op.op === "rule") {
      const old = n.story.constraints.findIndex((e) => e.id === op.rule.id);
      if (old < 0) n.story.constraints.push(copy(op.rule));
      else n.story.constraints[old] = copy(op.rule);
    } else if (op.op === "addEvent") {
      if (!op.event?.id || n.story.events.some((e) => e.id === op.event.id)) throw Error("\u65B0\u589E\u4E8B\u4EF6\u987B\u6709\u552F\u4E00 ID");
      n.story.events.push(copy(op.event));
    } else if (op.op === "event") {
      const e = n.story.events.find((e2) => e2.id === op.eventId);
      if (!e) throw Error("\u4E8B\u4EF6\u4E0D\u5B58\u5728");
      const allowed = ["title", "eventType", "dialogue", "audience", "editTiming", "openLoops", "subjectIds", "subjectStatus", "sceneId", "order", "participants", "conditions", "effects", "layer", "anchor", "after", "storyTime", "notes", "temporal"];
      if (!op.changes || Object.keys(op.changes).some((k) => !allowed.includes(k))) throw Error("\u4E8B\u4EF6\u53D8\u66F4\u542B\u672A\u5F00\u653E\u5B57\u6BB5");
      Object.assign(e, copy(op.changes));
      for (const key2 of ["audience", "editTiming"]) if (op.changes[key2] === null) delete e[key2];
    } else if (op.op === "addAnchor") {
      const a = { ...copy(op.anchor), active: true, createdAt: at, reason: request.reason, manuscript: { status: "pending" }, history: [{ action: "created", at, reason: request.reason + "\uFF1B\u51FA\u5904\uFF1A" + request.evidence }] };
      n.story.userAnchors.push(a);
    } else if (["revokeAnchor", "restoreAnchor"].includes(op.op)) {
      const a = n.story.userAnchors.find((a2) => a2.id === op.id);
      if (!a) throw Error("\u951A\u5B9A\u4E0D\u5B58\u5728");
      a.active = op.op === "restoreAnchor";
      a.history.push({ action: a.active ? "restored" : "revoked", at, reason: request.reason + "\uFF1B\u51FA\u5904\uFF1A" + request.evidence });
    } else if (op.op === "action") {
      const e = n.story.events.find((e2) => e2.id === op.eventId);
      if (!e) throw Error("\u4E8B\u4EF6\u4E0D\u5B58\u5728");
      Object.assign(e, compileAction(n, op.spec, e.anchor));
    } else if (op.op === "review") {
      const session = new ReplaySession();
      session.update(n);
      const result = session.result({ eventId: op.eventId });
      n.story.reviews = [...n.story.reviews || [], createReview(n, [op.eventId], result, "author", op.verdict, request.reason)];
    } else if (op.op === "resolveCandidate") {
      const e = n.story.events.find((e2) => e2.id === op.eventId), q = n.story.manualFindings.find((q2) => q2.id === op.findingId);
      if (!e || e.confidence !== "candidate" || !q || !q.eventIds?.includes(e.id) || !op.decision?.trim()) throw Error("\u5019\u9009\u5904\u7406\u9700\u8981\u5173\u8054\u7684\u5019\u9009\u4E8B\u4EF6\u3001\u4EBA\u5DE5\u95EE\u9898\u548C\u5177\u4F53\u7406\u7531");
      e.confidence = "annotated";
      e.layer = "\u4F5C\u8005\u6388\u6743\u7684\u6838\u5BF9\u51B3\u5B9A";
      e.authorConfirmation = { confirmed: true, reason: op.decision + "\uFF1B\u51FA\u5904\uFF1A" + request.evidence };
      e.notes = (e.notes || "") + "\n\u6838\u5BF9\u51B3\u5B9A\uFF1A" + op.decision + "\uFF1B\u51FA\u5904\uFF1A" + request.evidence;
      n.story.triage[q.id] = { status: "resolved", reason: op.decision + "\uFF1B\u51FA\u5904\uFF1A" + request.evidence };
      for (const c of n.story.coverage || []) for (const u of c.primaryUnits) if (u.eventIds.includes(e.id)) {
        const unresolved = u.eventIds.some((id) => n.story.events.find((x) => x.id === id)?.confidence === "candidate");
        if (!unresolved) {
          u.status = op.sourcePending ? "needs-review" : "registered";
          u.note = op.sourcePending ? "\u4F5C\u8005\u5DF2\u9009\u5B9A\u53E3\u5F84\uFF0C\u539F\u7A3F\u51B2\u7A81\u4ECD\u5F85\u540C\u6B65\uFF1B\u539F\u53E5\u548C\u5386\u53F2\u4FDD\u7559\u3002" : "\u5F85\u6838\u5BF9\u4E8B\u9879\u5DF2\u8BB0\u5F55\u4F5C\u8005\u6388\u6743\u51B3\u5B9A\uFF1B\u539F\u53E5\u53CA\u5386\u53F2\u4FDD\u7559\u3002";
        }
      }
    } else if (op.op === "timePolicy") {
      if (!["partial-order", "presentation-assumption"].includes(op.value)) throw Error("\u672A\u77E5\u65F6\u95F4\u653F\u7B56");
      n.story.timePolicy = op.value;
    } else throw Error("\u4E0D\u652F\u6301\u7684\u7BA1\u7406\u64CD\u4F5C\uFF1A" + op.op);
  }
  const errors = [...validate(n), ...validateSubjectChanges(p, n)];
  if (errors.length) throw Error(errors.join("\n"));
  return revise(p, n, request.reason + "\uFF1B\u51FA\u5904\uFF1A" + request.evidence);
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  manage
});
