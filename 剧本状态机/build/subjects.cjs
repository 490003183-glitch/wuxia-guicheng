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

// src/v2/subjects.ts
var subjects_exports = {};
__export(subjects_exports, {
  subjectErrors: () => subjectErrors,
  subjectLabel: () => subjectLabel,
  validateSubjectChanges: () => validateSubjectChanges
});
module.exports = __toCommonJS(subjects_exports);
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
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  subjectErrors,
  subjectLabel,
  validateSubjectChanges
});
