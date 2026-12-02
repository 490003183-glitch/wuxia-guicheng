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

// src/v2/retrieval.ts
var retrieval_exports = {};
__export(retrieval_exports, {
  questionPack: () => questionPack,
  searchPassages: () => searchPassages
});
module.exports = __toCommonJS(retrieval_exports);

// src/v2/edit-timeline.ts
var maxSeconds = 24 * 60 * 60;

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

// src/v2/core.ts
var key = (e, f) => `${e}::${f}`;
var unknown = () => ({ status: "unknown", value: null, blockedBy: [], evidence: [] });
var read = (s, e, f) => s[key(e, f)] || unknown();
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

// src/v2/retrieval.ts
var grams = (s) => {
  const t = s.toLowerCase().replace(/\s+/g, "");
  return [...new Set([...t.matchAll(/[a-z0-9_-]{2,}/g)].map((m) => m[0]).concat(Array.from({ length: Math.max(0, t.length - 1) }, (_, i) => t.slice(i, i + 2))))];
};
function searchPassages(p, query, limit = 8) {
  const terms = grams(query);
  if (!terms.length) return [];
  const passages = [];
  for (const source of p.story.sources) {
    const lines = source.text.split("\n");
    let start = 0, buffer = [];
    const flush = () => {
      if (buffer.join("").trim()) {
        const text = buffer.join("\n"), tokens = grams(text);
        passages.push({ sourceId: source.id, start: start + 1, end: start + buffer.length, quote: text, tokens });
      }
      buffer = [];
    };
    for (let i = 0; i < lines.length; i++) {
      if (!buffer.length) start = i;
      buffer.push(lines[i]);
      if (!lines[i].trim() || buffer.join("").length >= 350) flush();
    }
    flush();
  }
  const df = new Map(terms.map((t) => [t, passages.reduce((n, x) => n + Number(x.tokens.includes(t)), 0)])), avg = passages.reduce((n, x) => n + x.tokens.length, 0) / (passages.length || 1);
  return passages.map(({ tokens, ...a }) => ({ ...a, score: terms.reduce((n, t) => n + (tokens.includes(t) ? Math.log(1 + (passages.length - df.get(t) + 0.5) / (df.get(t) + 0.5)) * 2.2 / (1 + 1.2 * (0.25 + 0.75 * tokens.length / (avg || 1))) : 0), 0) })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, limit);
}
function questionPack(p, query, targetEventIds, result, snapshot, budget = 12e3) {
  if (!Number.isFinite(budget) || budget < 1) throw Error("\u5B57\u7B26\u9884\u7B97\u5FC5\u987B\u4E3A\u6B63\u6570");
  if (!query.trim()) throw Error("\u8BF7\u586B\u5199\u8981\u6838\u67E5\u7684\u95EE\u9898");
  if (!targetEventIds.length) throw Error("\u9700\u660E\u786E\u95EE\u9898\u5BF9\u5E94\u4E8B\u4EF6");
  const eventMap = new Map(p.story.events.map((e) => [e.id, e])), ruleFor = rulesIndex(p.story), required = /* @__PURE__ */ new Set(), queue = [...targetEventIds], facts = [], rules = /* @__PURE__ */ new Map(), sources = /* @__PURE__ */ new Map(), anchors = /* @__PURE__ */ new Map();
  const source = (a) => {
    if (!a) return;
    const s = p.story.sources.find((s2) => s2.id === a.sourceId);
    sources.set(JSON.stringify([a.sourceId, a.start, a.end]), { ...a, sourceSHA256: s?.sha256, currentSHA256: s ? sha256(s.text) : null });
  };
  while (queue.length) {
    const id = queue.pop();
    if (required.has(id)) continue;
    const e = eventMap.get(id);
    if (!e) throw Error("\u95EE\u9898\u5F15\u7528\u4E0D\u5B58\u5728\u4E8B\u4EF6\uFF1A" + id);
    required.add(id);
    source(e.anchor);
    const shot = snapshot(id), cs = ruleFor(id);
    for (const c of cs) {
      rules.set(c.id, c);
      for (const claim of c.claims || []) source(claim.anchor);
    }
    const keys = accesses(e, cs).reads;
    for (const k of keys) {
      const sep = k.indexOf("::"), f = read(shot.before, k.slice(0, sep), k.slice(sep + 2));
      facts.push({ eventId: id, field: k, fact: f });
      for (const origin of f.evidence) {
        if (eventMap.has(origin)) queue.push(origin);
        if (origin.startsWith("@anchor:")) {
          const a = p.story.userAnchors?.find((a2) => a2.id === origin.slice(8));
          if (a) {
            anchors.set(a.id, a);
            source(a.manuscript.anchor);
          }
        }
      }
      for (const block of f.blockedBy) {
        const finding = result.findings.find((x) => x.id === block);
        if (finding) queue.push(finding.eventId);
      }
    }
    for (const a of shot.anchorApplications || []) {
      const data = p.story.userAnchors?.find((x) => x.id === a.anchorId);
      if (data) {
        anchors.set(data.id, data);
        source(data.manuscript.anchor);
      }
    }
  }
  const entities = p.story.entities.map((e) => {
    const aliases = (e.aliases || []).filter((x) => typeof x === "string");
    return { ...e, score: (query.includes(e.name) ? 3 : 0) + aliases.reduce((n, a) => n + (query.includes(a) ? 2 : 0), 0) + (targetEventIds.some((id) => eventMap.get(id)?.participants.includes(e.id)) ? 10 : 0) };
  }).filter((e) => e.score > 0).sort((a, b) => b.score - a.score);
  const seeds = new Set(entities.slice(0, 8).map((e) => e.id)), matched = new Set(seeds);
  for (const rel of p.story.relations) if (seeds.has(rel.from) || seeds.has(rel.to)) {
    matched.add(rel.from);
    matched.add(rel.to);
  }
  const mandatory = { targetEventIds, events: [...required].map((id) => eventMap.get(id)), enteringFacts: facts, rules: [...rules.values()], anchors: [...anchors.values()], findings: [...result.findings, ...result.manual].filter((f) => required.has(f.eventId)), evidence: [...sources.values()] };
  const mandatoryCharacters = Array.from(JSON.stringify(mandatory)).length, optional = [];
  let left = Math.max(0, budget - mandatoryCharacters);
  for (const passage of searchPassages(p, query, 30)) {
    if ([...sources.values()].some((a) => a.sourceId === passage.sourceId && passage.start >= a.start && passage.end <= a.end)) continue;
    const size = Array.from(JSON.stringify(passage)).length;
    if (size <= left) {
      optional.push(passage);
      left -= size;
    }
    if (optional.length >= 8) break;
  }
  const pack = { kind: "question-context", version: 1, projectId: p.projectId, query, budgetUnit: "Unicode characters, NOT tokens", budget, mandatoryCharacters, overBudget: mandatoryCharacters > budget, notice: mandatoryCharacters > budget ? "\u5FC5\u8981\u8BC1\u636E\u8D85\u8FC7\u9884\u7B97\uFF0C\u5DF2\u5B8C\u6574\u4FDD\u7559\uFF1B\u53EF\u7F29\u5C0F\u95EE\u9898\u8303\u56F4\u3002" : "\u5FC5\u8981\u4F9D\u8D56\u4E0D\u6309\u8BCD\u6CD5\u5206\u6570\u88C1\u6389\uFF1B\u8865\u5145\u68C0\u7D22\u4E0D\u662F\u5DF2\u786E\u8BA4\u4E8B\u5B9E\u3002", mandatory, relatedEntities: p.story.entities.filter((e) => matched.has(e.id)), optionalPassages: optional };
  return { ...pack, text: `\u95EE\u9898\uFF1A${query}
${pack.notice}

\u5FC5\u8981\u4E8B\u5B9E\u3001\u89C4\u5219\u4E0E\u539F\u53E5\uFF1A
${JSON.stringify(mandatory, null, 2)}

\u53EF\u9009\u68C0\u7D22\u7247\u6BB5\uFF08\u5F85\u5224\u76F8\u5173\u6027\uFF09\uFF1A
${JSON.stringify(optional, null, 2)}` };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  questionPack,
  searchPassages
});
