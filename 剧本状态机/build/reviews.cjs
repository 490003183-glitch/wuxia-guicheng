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

// src/v2/reviews.ts
var reviews_exports = {};
__export(reviews_exports, {
  createReview: () => createReview,
  reviewSignature: () => reviewSignature,
  reviewStatus: () => reviewStatus
});
module.exports = __toCommonJS(reviews_exports);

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
function reviewStatus(p, receipt, r) {
  if (receipt.revoked) return "revoked";
  try {
    return reviewSignature(p, receipt.eventIds, r) === receipt.signature ? "current" : "stale";
  } catch {
    return "pending";
  }
}
function createReview(p, eventIds, r, reviewer, verdict, reason) {
  if (!reason.trim()) throw Error("\u5BA1\u9605\u9700\u8981\u7406\u7531");
  if (!["author", "ai"].includes(reviewer) || !["compatible", "needs-review"].includes(verdict)) throw Error("\u5BA1\u9605\u7C7B\u578B\u65E0\u6548");
  const signature = reviewSignature(p, eventIds, r), at = (/* @__PURE__ */ new Date()).toISOString();
  return { id: "REVIEW_" + sha256(at + signature).slice(0, 16), eventIds: [...eventIds], reviewer, verdict, reason, createdAt: at, signature, history: [{ at, reason, action: "created" }] };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  createReview,
  reviewSignature,
  reviewStatus
});
