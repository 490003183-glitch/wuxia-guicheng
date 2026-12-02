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

// src/v2/actions.ts
var actions_exports = {};
__export(actions_exports, {
  actionNames: () => actionNames,
  applyActionTemplate: () => applyActionTemplate,
  compileAction: () => compileAction
});
module.exports = __toCommonJS(actions_exports);

// src/v2/edit-timeline.ts
var maxSeconds = 24 * 60 * 60;

// src/v2/core.ts
var copy = (x) => JSON.parse(JSON.stringify(x));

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
function applyActionTemplate(p, event, spec, anchor) {
  return { ...copy(event), ...compileAction(p, spec, anchor ?? event.anchor) };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  actionNames,
  applyActionTemplate,
  compileAction
});
