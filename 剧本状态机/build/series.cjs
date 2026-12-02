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
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/v2/series.ts
var series_exports = {};
__export(series_exports, {
  factHash: () => factHash,
  mergeEpisode: () => mergeEpisode,
  revise: () => revise,
  ruleHash: () => ruleHash,
  seriesOverview: () => seriesOverview,
  upgradeSeries: () => upgradeSeries,
  validateSeries: () => validateSeries
});
module.exports = __toCommonJS(series_exports);

// src/v2/edit-timeline.ts
var maxSeconds = 24 * 60 * 60;

// src/v2/core.ts
var copy = (x) => JSON.parse(JSON.stringify(x));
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
function seriesOverview(p, r) {
  const calculated = !!r && !r.errors.length && !!(r.calculation || r.snapshots.length);
  const eventMap = new Map(p.story.events.map((e) => [e.id, e])), byScene = new Map(p.story.scenes.map((s) => [s.id, s])), counts = /* @__PURE__ */ new Map();
  for (const ep of p.story.episodes) counts.set(ep.id, { ...ep, scenes: 0, events: 0, candidates: 0, annotated: 0, authorConfirmed: 0, sourceBound: 0, sourceNeedsReview: 0, reviewedScenes: 0, checkedEvents: calculated ? 0 : null, problems: calculated ? 0 : null });
  for (const s of p.story.scenes) {
    const c = counts.get(s.episodeId);
    c.scenes++;
    if (s.registration?.status === "reviewed") c.reviewedScenes++;
  }
  for (const e of p.story.events) {
    const c = counts.get(byScene.get(e.sceneId).episodeId);
    c.events++;
    if (e.confidence === "candidate") c.candidates++;
    else c.annotated++;
    if (e.authorConfirmation?.confirmed) c.authorConfirmed++;
    if (e.anchor) c.sourceBound++;
    if (e.sourceNeedsReview) c.sourceNeedsReview++;
    if (calculated && e.confidence !== "candidate") c.checkedEvents++;
  }
  for (const f of r?.findings || []) {
    const e = eventMap.get(f.eventId);
    if (e) counts.get(byScene.get(e.sceneId).episodeId).problems++;
  }
  return { projectId: p.projectId, title: p.story.title, episodes: [...counts.values()].sort((a, b) => a.order - b.order), objects: p.story.entities.length, revisions: p.revisions.length, notice: "\u4EC5\u6838\u67E5\u5DF2\u767B\u8BB0\u4E8B\u5B9E\uFF1B\u539F\u7A3F\u5DF2\u5BFC\u5165\u3001\u5019\u9009\u3001\u4F5C\u8005\u786E\u8BA4\u3001\u8986\u76D6\u786E\u8BA4\u4E0E\u89C4\u5219\u6838\u67E5\u5206\u522B\u7EDF\u8BA1\uFF0C\u672A\u767B\u8BB0\u5185\u5BB9\u4E0D\u80FD\u5224\u901A\u8FC7\u3002" };
}
function mergeEpisode(base, incoming, options) {
  if (!options.id?.trim() || !options.title?.trim() || !options.reason?.trim() || !/^[\w-]+$/.test(options.id)) throw Error("\u65B0\u96C6\u9700\u8981\u7A33\u5B9A ID\uFF08\u82F1\u6587\u3001\u6570\u5B57\u3001\u4E0B\u5212\u7EBF\uFF09\u3001\u540D\u79F0\u4E0E\u5BFC\u5165\u7406\u7531");
  if (base.story.episodes.some((e) => e.id === options.id)) throw Error("\u96C6 ID \u5DF2\u5B58\u5728");
  if (incoming.story.episodes.length !== 1) throw Error("\u5BFC\u5165\u4E00\u96C6\u4EC5\u63A5\u53D7\u5355\u96C6\u5305\uFF1B\u591A\u96C6\u9879\u76EE\u8BF7\u6574\u4F53\u8F7D\u5165\uFF0C\u907F\u514D\u6DF7\u5408\u6240\u5C5E\u96C6");
  const p = copy(base);
  p.story.timePolicy = "partial-order";
  const prefix = options.id + "__", entityMap = /* @__PURE__ */ new Map(), oldEntities = new Map(p.story.entities.map((e) => [e.id, e]));
  for (const e of incoming.story.entities) {
    const mapped = options.entityMap?.[e.id];
    if (mapped && mapped !== "@new" && !oldEntities.has(mapped)) throw Error("\u5BF9\u8C61\u6620\u5C04\u76EE\u6807\u4E0D\u5B58\u5728\uFF1A" + mapped);
    if (!mapped && oldEntities.has(e.id)) throw Error("\u540C ID \u5BF9\u8C61\u5FC5\u987B\u663E\u5F0F\u6620\u5C04\uFF0C\u4E0D\u80FD\u6309\u540D\u79F0\u81EA\u52A8\u5408\u5E76\uFF1A" + e.id);
    entityMap.set(e.id, mapped && mapped !== "@new" ? mapped : prefix + e.id);
  }
  const em = (id) => entityMap.get(id) || id, field = (s) => {
    for (const prefix2 of ["knows:", "awareness:", "awarenessMethod:"]) if (s.startsWith(prefix2)) return prefix2 + em(s.slice(prefix2.length));
    return s;
  };
  const val = (v) => typeof v === "string" ? em(v) : Array.isArray(v) ? v.map(val) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, val(x)])) : v;
  const sourceMap = /* @__PURE__ */ new Map();
  for (const source of incoming.story.sources) {
    const same = p.story.sources.find((x) => x.sha256 === source.sha256);
    if (same && same.text !== source.text) throw Error("\u539F\u7A3F\u6821\u9A8C\u503C\u76F8\u540C\u4F46\u5185\u5BB9\u4E0D\u4E00\u81F4");
    const id = same ? same.id : prefix + source.id;
    sourceMap.set(source.id, id);
    if (!same) p.story.sources.push({ ...source, id });
  }
  const anchor = (a) => a ? { ...a, sourceId: sourceMap.get(a.sourceId) || prefix + a.sourceId } : a;
  const fact = (f) => ({ ...f, entityId: em(f.entityId), field: field(f.field), value: val(f.value) });
  const eventId = (id) => prefix + id;
  for (const e of incoming.story.entities) if (!options.entityMap?.[e.id] || options.entityMap[e.id] === "@new") p.story.entities.push({ ...e, id: em(e.id), ...e.parentId ? { parentId: em(e.parentId) } : {} });
  const sharedInitial = incoming.story.initialFacts.filter((f) => options.entityMap?.[f.entityId] && options.entityMap[f.entityId] !== "@new");
  p.story.initialFacts.push(...incoming.story.initialFacts.filter((f) => !options.entityMap?.[f.entityId] || options.entityMap[f.entityId] === "@new").map(fact));
  p.story.baselineNotes = [...p.story.baselineNotes || [], ...sharedInitial.map((f) => ({ episodeId: options.id, entityId: em(f.entityId), field: field(f.field), value: val(f.value), reason: "\u5BFC\u5165\u5305\u7684\u5171\u4EAB\u5BF9\u8C61\u521D\u59CB\u503C\u4EC5\u4F5C\u5F85\u590D\u6838\u8BB0\u5F55\uFF1B\u4E0D\u8986\u76D6\u5168\u5267\u5386\u53F2", evidence: f.evidence || "" }))];
  let order = Math.max(0, ...p.story.events.map((e) => e.order));
  for (const e of [...incoming.story.events].sort((a, b) => a.order - b.order)) p.story.events.push({
    ...e,
    id: eventId(e.id),
    sceneId: prefix + e.sceneId,
    order: ++order,
    participants: e.participants.map(em),
    ...e.subjectIds ? { subjectIds: e.subjectIds.map(em) } : {},
    ...e.dialogue ? { dialogue: { ...e.dialogue, speakerId: e.dialogue.speakerId === null ? null : em(e.dialogue.speakerId), ...e.dialogue.addresseeIds ? { addresseeIds: e.dialogue.addresseeIds.map(em) } : {}, ...e.dialogue.heardByIds ? { heardByIds: e.dialogue.heardByIds.map(em) } : {} } } : {},
    ...e.audience ? { audience: { ...e.audience, entityId: em(e.audience.entityId) } } : {},
    ...e.editTiming ? { editTiming: {
      ...e.editTiming,
      ...e.editTiming.alignTo ? { alignTo: eventId(e.editTiming.alignTo) } : {},
      ...e.editTiming.dialogueSpan ? { dialogueSpan: e.editTiming.dialogueSpan.map(eventId) } : {}
    } } : {},
    ...e.openLoops ? { openLoops: e.openLoops.map((loop) => ({ ...loop, ...loop.closedBy ? { closedBy: eventId(loop.closedBy) } : {} })) } : {},
    conditions: e.conditions.map(fact),
    effects: e.effects.map(fact),
    anchor: anchor(e.anchor),
    after: (e.after || []).map(eventId),
    ...e.temporal ? { temporal: { after: e.temporal.after.map(eventId), simultaneous: e.temporal.simultaneous.map(eventId) } } : {}
  });
  const sceneOrder = Math.max(0, ...p.story.scenes.map((s) => s.order));
  p.story.scenes.push(...incoming.story.scenes.map((s, i) => ({ ...s, id: prefix + s.id, episodeId: options.id, order: sceneOrder + i + 1 })));
  p.story.relations.push(...incoming.story.relations.map((r) => ({ ...r, from: em(r.from), to: em(r.to) })));
  p.story.constraints.push(...incoming.story.constraints.map((c) => ({ ...c, id: prefix + c.id, eventIds: (c.eventIds?.length ? c.eventIds : incoming.story.events.map((e) => e.id)).map(eventId), ...c.when ? { when: c.when.map(fact) } : {}, ...c.checks ? { checks: c.checks.map(fact) } : {}, ...c.duration ? { duration: fact(c.duration) } : {}, ...c.sequence ? { sequence: c.sequence.map(eventId) } : {}, ...c.claims ? { claims: c.claims.map((x) => ({ ...x, value: val(x.value), eventId: x.eventId ? eventId(x.eventId) : void 0, anchor: anchor(x.anchor) })) } : {} })));
  p.story.manualFindings.push(...incoming.story.manualFindings.map((f) => ({ ...f, id: prefix + f.id, eventIds: (f.eventIds || []).map(eventId), entityId: f.entityId ? em(f.entityId) : void 0, anchor: anchor(f.anchor) })));
  p.story.reviews = [...p.story.reviews || [], ...(incoming.story.reviews || []).map((r) => ({ ...r, id: prefix + r.id, eventIds: r.eventIds.map(eventId), reason: r.reason + "\uFF1B\u5BFC\u5165\u540E\u8EAB\u4EFD\u53CA\u6765\u6E90ID\u6539\u53D8\uFF0C\u9700\u91CD\u65B0\u590D\u6838" }))];
  p.story.userAnchors.push(...(incoming.story.userAnchors || []).map((a) => ({ ...a, id: prefix + a.id, eventId: eventId(a.eventId), entityId: em(a.entityId), field: field(a.field), value: val(a.value), manuscript: { ...a.manuscript, anchor: anchor(a.manuscript.anchor) } })));
  const findingId = (id) => {
    if (incoming.story.manualFindings.some((f) => f.id === id)) return prefix + id;
    const split = id.indexOf(":");
    if (split < 0) return prefix + id;
    let code = id.slice(split + 1);
    const rule = [...incoming.story.constraints].sort((a, b) => b.id.length - a.id.length).find((c) => code === c.id || code.startsWith(c.id + "-"));
    if (rule) code = prefix + code;
    else if (code.startsWith("anchor-source-")) code = "anchor-source-" + prefix + code.slice(14);
    else for (const lead of ["simultaneous-unknown-", "simultaneous-", "time-"]) if (code.startsWith(lead)) {
      const k = code.slice(lead.length), sep = k.indexOf("::");
      if (sep >= 0) code = lead + em(k.slice(0, sep)) + "::" + field(k.slice(sep + 2));
      break;
    }
    return eventId(id.slice(0, split)) + ":" + code;
  };
  for (const [id, record] of Object.entries(incoming.story.triage)) p.story.triage[findingId(id)] = copy(record);
  p.metrics.push(...incoming.metrics.map((m) => ({ ...m, id: prefix + m.id, sceneId: prefix + m.sceneId })));
  p.story.baselineNotes.push(...(incoming.story.baselineNotes || []).map((n) => ({ ...n, episodeId: options.id, ...n.entityId ? { entityId: em(n.entityId) } : {}, ...n.field ? { field: field(n.field) } : {} })));
  p.story.imports = [...p.story.imports || [], { episodeId: options.id, projectId: incoming.projectId, factHash: factHash(incoming), at: (/* @__PURE__ */ new Date()).toISOString(), reason: options.reason, revisions: copy(incoming.revisions) }];
  for (const [id, c] of Object.entries(incoming.creative)) p.creative[prefix + id] = c;
  p.story.episodes.push({ id: options.id, title: options.title, ...incoming.story.episodes[0].currentSourceId || incoming.story.currentSourceId ? { currentSourceId: sourceMap.get(incoming.story.episodes[0].currentSourceId || incoming.story.currentSourceId) || prefix + (incoming.story.episodes[0].currentSourceId || incoming.story.currentSourceId) } : {}, order: Math.max(...p.story.episodes.map((e) => e.order)) + 1 });
  return revise(base, p, options.reason);
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  factHash,
  mergeEpisode,
  revise,
  ruleHash,
  seriesOverview,
  upgradeSeries,
  validateSeries
});
