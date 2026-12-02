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

// src/v2/coverage.ts
var coverage_exports = {};
__export(coverage_exports, {
  coverageReport: () => coverageReport
});
module.exports = __toCommonJS(coverage_exports);
function coverageReport(p) {
  const sources = new Map(p.story.sources.map((s) => [s.id, s])), events = new Map(p.story.events.map((e) => [e.id, e]));
  return (p.story.coverage || []).map((c) => {
    const src = sources.get(c.sourceId), staleSource = !src || src.sha256 !== c.sourceHash;
    const units = c.primaryUnits.map((u) => {
      const missing = u.eventIds.filter((id) => !events.has(id)), stale = staleSource || !!missing.length || u.eventIds.some((id) => events.get(id)?.sourceNeedsReview);
      return { ...u, stale, missing, anchor: src ? { sourceId: src.id, start: u.start, end: u.end, quote: src.text.split("\n").slice(u.start - 1, u.end).join("\n") } : null };
    });
    return { ...c, units, total: units.length, registered: units.filter((u) => !u.stale).length, questions: units.filter((u) => u.status === "needs-review").length, stale: units.filter((u) => u.stale).length };
  });
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  coverageReport
});
