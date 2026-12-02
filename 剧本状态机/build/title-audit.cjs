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

// src/v2/title-audit.ts
var title_audit_exports = {};
__export(title_audit_exports, {
  auditTitles: () => auditTitles,
  titleNameSuggestion: () => titleNameSuggestion
});
module.exports = __toCommonJS(title_audit_exports);
function titleNameSuggestion(p, e) {
  const personNames = p.story.entities.filter((x) => x.type === "\u4EBA\u7269" && /^[\u3400-\u9fff]{2,5}$/.test(x.name) && !["\u89C2\u4F17", "\u533F\u540D\u8005", "\u672A\u77E5\u4EBA\u7269"].includes(x.name)).map((x) => x.name);
  if (personNames.some((n) => e.title.includes(n))) return [];
  const ids = /* @__PURE__ */ new Set([...e.participants, ...e.effects.map((x) => x.entityId), ...e.conditions.map((x) => x.entityId)]);
  return [...new Set(p.story.entities.filter((x) => ids.has(x.id) && personNames.includes(x.name)).map((x) => x.name))];
}
function auditTitles(p) {
  return p.story.events.flatMap((e) => {
    const names = titleNameSuggestion(p, e);
    return names.length ? [{ eventId: e.id, title: e.title, possiblePeople: names, notice: "\u8BF7\u7ED3\u5408\u539F\u53E5\u6838\u5BF9\u52A8\u4F5C\u4E3B\u4F53\uFF1B\u4EBA\u7269\u53EF\u80FD\u53EA\u662F\u53D7\u5F71\u54CD\u8005\uFF0C\u4E0D\u80FD\u81EA\u52A8\u52A0\u540D\u3002" }] : [];
  });
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  auditTitles,
  titleNameSuggestion
});
