"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name2 in all)
    __defProp(target, name2, { get: all[name2], enumerable: true });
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

// src/v2/layout.ts
var layout_exports = {};
__export(layout_exports, {
  COLUMN: () => COLUMN,
  GAP: () => GAP,
  INDENT: () => INDENT,
  WIDTH: () => WIDTH,
  ancestors: () => ancestors,
  eventNode: () => eventNode,
  layoutTree: () => layoutTree,
  visibleOnTimeline: () => visibleOnTimeline
});
module.exports = __toCommonJS(layout_exports);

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

// src/v2/edit-timeline.ts
var maxSeconds = 24 * 60 * 60;

// src/v2/core.ts
var key = (e, f) => `${e}::${f}`;
var unknown = () => ({ status: "unknown", value: null, blockedBy: [], evidence: [] });
var read = (s, e, f) => s[key(e, f)] || unknown();

// src/v2/labels.ts
var fields = { relativePlacement: "\u76F8\u5BF9\u6446\u653E\u4F4D\u7F6E", directLocation: "\u76F4\u63A5\u653E\u7F6E\u5904", owner: "\u6240\u6709\u8005", stowed: "\u5DF2\u6536\u8D77", hands: "\u53CC\u624B\u4EFB\u52A1", rightWrist: "\u53F3\u8155\u72B6\u6001", rightKnee: "\u53F3\u819D\u72B6\u6001", locked: "\u9501\u5B9A", drivingConnection: "\u9A7E\u9A76\u8FDE\u63A5", loadBearingConnection: "\u627F\u91CD\u8FDE\u63A5", powerConnection: "\u4F9B\u80FD\u8FDE\u63A5", location: "\u4F4D\u7F6E", attachedTo: "\u5939\u6301\u8FDE\u63A5", support: "\u627F\u91CD\u652F\u6491", powered: "\u6709\u6548\u4F9B\u80FD", toolHeld: "\u624B\u6301\u5DE5\u5177", active: "\u6D3B\u52A8 / \u5F00\u673A", supportHands: "\u652F\u6491\u5360\u624B\u6570", posture: "\u59FF\u6001", conscious: "\u610F\u8BC6", breathing: "\u547C\u5438", masked: "\u8499\u9762", holder: "\u6301\u6709\u4EBA", open: "\u5F00\u653E", connected: "\u63A5\u53E3\u8FDE\u63A5", driverConnected: "\u9A7E\u9A76\u8FDE\u63A5", loadBearing: "\u627F\u91CD", loadLocked: "\u627F\u91CD\u9501\u6B62", intact: "\u5B8C\u6574", blackSeconds: "\u5168\u9ED1\u79D2\u6570", emergencyHoursMax: "\u5E94\u6025\u6700\u957F\u5C0F\u65F6", debrisNearby: "\u9644\u8FD1\u6B8B\u9AB8", shockwaveRestriction: "\u51B2\u51FB\u6CE2\u53D7\u9650\u6761\u4EF6", limbAssignment: "\u80A2\u4F53\u5206\u5DE5", firstCutoffVerified: "\u9996\u6B21\u65AD\u4F9B\u6210\u7ACB", networkVoice: "\u7F51\u7EDC\u6587\u5B57\u914D\u97F3", billboardTime: "\u5927\u5C4F\u5448\u73B0\u65F6\u95F4", cuttingContinuity: "\u5207\u5272\u627F\u63A5", aidGripVerified: "\u63F4\u624B\u627F\u63A5", tacticViable: "\u7275\u5236\u6210\u7ACB", landingRelativeToCore: "\u76F8\u5BF9\u6838\u5FC3\u8231\u843D\u70B9", upperStable: "\u4E0A\u8EAB\u7A33\u5B9A", moving: "\u79FB\u52A8\u4E2D", costume: "\u670D\u88C5", atDoor: "\u5728\u95E8\u8FB9", stored: "\u5DF2\u6536\u8D77", investigating: "\u8FFD\u67E5\u4E2D", discussionAllowed: "\u5141\u8BB8\u8BA8\u8BBA", billboardsInvaded: "\u5927\u5C4F\u5DF2\u5165\u4FB5", lighting: "\u7167\u660E", "capability:shockwave": "\u51B2\u51FB\u6CE2\u80FD\u529B", rightHand: "\u53F3\u624B", leftHand: "\u5DE6\u624B" };
var name = (p, id) => p.story.entities.find((e) => e.id === id)?.name || id;
var fieldLabel = (p, f) => fields[f] || (f.startsWith("awareness:") ? "\u8BA4\u77E5 \xB7 " + name(p, f.slice(10)) : f.startsWith("awarenessMethod:") ? "\u83B7\u77E5\u9014\u5F84 \xB7 " + name(p, f.slice(16)) : f.startsWith("knows:") ? "\u77E5\u9053 \xB7 " + ({ totem: "\u56FE\u817E\u5BF9\u5E94", broadcast: "\u5E7F\u64AD\u58F0\u660E" }[f.slice(6)] || name(p, f.slice(6))) : f);
var labels = { known: "\u5DF2\u77E5", unknown: "\u672A\u77E5 / \u672A\u4EA4\u4EE3", conflict: "\u660E\u786E\u51B2\u7A81", affected: "\u53D7\u524D\u7F6E\u5F71\u54CD", review: "\u4EBA\u5DE5\u5BA1\u9605" };
var valueLabel = (p, v) => v === true ? "\u662F" : v === false ? "\u5426" : v == null ? "\u672A\u77E5" : typeof v === "string" ? { none: "\u65E0", heard: "\u542C\u8BF4", suspected: "\u6000\u7591", believed: "\u76F8\u4FE1", confirmed: "\u5DF2\u786E\u8BA4", unresolved: "\u5C1A\u672A\u83B7\u77E5 / \u672A\u5B9A", seen: "\u4EB2\u773C\u770B\u5230", told: "\u88AB\u544A\u77E5", document: "\u6587\u4EF6", inferred: "\u63A8\u65AD" }[v] || name(p, v) : JSON.stringify(v);
var factLabel = (p, f) => f.status === "known" ? valueLabel(p, f.value) : labels[f.status] + (f.claimed !== void 0 ? "\uFF08\u91CD\u7533 " + valueLabel(p, f.claimed) + "\uFF09" : "");
function findingStatus(fs, fallback = "known") {
  return fs.some((f) => f.kind === "conflict") ? "conflict" : fs.some((f) => f.kind === "unknown") ? "unknown" : fs.some((f) => f.kind === "affected") ? "affected" : fs.some((f) => f.kind === "review") ? "review" : fallback;
}
var provenanceLabel = (f) => ({ evidence: "\u5DF2\u6709\u4F9D\u636E", derived: "\u7A0B\u5E8F\u63A8\u6F14", anchor: "\u7528\u6237\u951A\u5B9A", unresolved: "\u6682\u65E0\u4F9D\u636E" })[f.provenance?.kind || "unresolved"];
var assessmentLabel = (f) => ({ compatible: "\u76F8\u5BB9", pending: "\u5F85\u5B9A", conflict: "\u4E0E\u4F9D\u636E\u51B2\u7A81" })[f.assessment?.status || (f.status === "known" ? "compatible" : f.status === "conflict" ? "conflict" : "pending")];
function evidenceLabel(p, id) {
  if (id.startsWith("@anchor:")) {
    const a = p.story.userAnchors?.find((a2) => a2.id === id.slice(8));
    return a ? `${a.eventId} \u7528\u6237\u951A\u5B9A\uFF08${a.reason}\uFF09` : "\u7528\u6237\u951A\u5B9A\u5F15\u7528\u5F85\u590D\u6838";
  }
  const e = p.story.events.find((e2) => e2.id === id);
  return e ? `${id} \xB7 ${e.layer}` : id;
}

// src/v2/layout.ts
var WIDTH = 328;
var GAP = 120;
var COLUMN = 460;
var INDENT = 24;
var eventNode = (id) => "event:" + id;
var visibleOnTimeline = (e) => !(e.layer === "\u4F5C\u8005\u6388\u6743\u7684\u6838\u5BF9\u51B3\u5B9A" && e.effects.length === 0);
function layoutTree(p, r) {
  const scene = p.story.scenes.find((s) => s.id === p.view.sceneId), sceneIds = new Set(p.story.scenes.filter((s) => s.episodeId === scene?.episodeId).map((s) => s.id));
  const events = p.story.events.filter((e) => visibleOnTimeline(e) && (p.view.scope === "episode" ? sceneIds.has(e.sceneId) : e.sceneId === p.view.sceneId)).sort((a, b) => a.order - b.order), expanded = new Set(p.view.expanded), all = [...r.findings, ...r.manual], plan = temporalPlan(p.story.events), nodes = [], edges = [], ranks = {};
  const findings = (e, en, field) => all.filter((f) => (f.eventId === e || f.eventIds?.includes(e)) && (!en || f.entityId === en) && (!field || f.field === field));
  const addEdge = (source, target, kind, label) => edges.push({ id: kind + ":" + source + ">" + target, source, target, sourceHandle: kind === "hierarchy" ? "bottom" : "right", targetHandle: kind === "hierarchy" ? "top" : "left", type: kind === "hierarchy" ? "step" : "smoothstep", label, className: "edge-" + kind, style: { stroke: kind === "time" ? "var(--edge-time)" : kind === "causal" ? "var(--affected)" : "var(--edge-tree)", strokeWidth: kind === "time" ? 2 : 1.4, strokeDasharray: kind === "causal" ? "6 5" : kind === "uncertain" ? "3 7" : void 0 }, zIndex: kind === "causal" ? 5 : 0 });
  const xMap = /* @__PURE__ */ new Map();
  let unknown2 = 0;
  const knownRanks = events.filter((e) => plan.known[plan.groupFor(e.id)]).map((e) => plan.rank[plan.groupFor(e.id)]), maxRank = Math.max(-1, ...knownRanks);
  events.forEach((e, i) => {
    const group = plan.groupFor(e.id), rank = p.view.basis === "presentation" ? i : plan.known[group] ? plan.rank[group] : maxRank + 1 + unknown2++;
    ranks[e.id] = rank;
    xMap.set(e.id, rank * COLUMN);
  });
  const laneBottom = /* @__PURE__ */ new Map();
  for (const e of events) {
    const x = xMap.get(e.id), baseY = Math.max(0, p.view.offsets[eventNode(e.id)] || 0, laneBottom.get(x) || 0), snapshot = r.snapshots.find((s) => s.eventId === e.id);
    let y = baseY;
    const add = (id, data, parent) => {
      const node = { id, type: "story", data, position: { x: x + data.depth * INDENT, y: y + Math.max(0, p.view.offsets[id] || 0) }, width: WIDTH, height: data.kind === "event" ? 108 : 88, draggable: true, selectable: true };
      nodes.push(node);
      y = node.position.y + GAP;
      if (parent) addEdge(parent, id, "hierarchy");
      return id;
    };
    const ef = findings(e.id), root = eventNode(e.id), group = plan.groupFor(e.id), timing = p.view.basis === "story" ? plan.known[group] ? plan.groups.get(group).length > 1 ? "\u660E\u786E\u540C\u65F6 \xB7 " : "\u660E\u786E\u5173\u7CFB \xB7 " : "\u65F6\u95F4\u672A\u5B9A \xB7 " : "\u5448\u73B0 " + e.order + " \xB7 ";
    add(root, { kind: "event", title: e.title, subtitle: (p.view.scope === "episode" ? (p.story.scenes.find((s) => s.id === e.sceneId)?.title || "\u573A\u6B21") + " \xB7 " : "") + timing + e.id + (e.eventType === "dialogue" ? " \xB7 \u53F0\u8BCD\u4E8B\u4EF6" : ""), eventId: e.id, status: findingStatus(ef), findings: ef, expandable: true, expanded: expanded.has(root), depth: 0, detail: e.storyTime || "\u65F6\u95F4\u672A\u5B9A" });
    if (expanded.has(root) && snapshot) {
      const entities = [.../* @__PURE__ */ new Set([...e.participants, ...e.conditions.map((c) => c.entityId), ...e.effects.map((f) => f.entityId), ...(snapshot?.anchorApplications || []).map((a) => a.entityId)])];
      for (const entityId of entities) {
        const entity = "entity:" + e.id + ":" + entityId, fs = findings(e.id, entityId), stateFields = [.../* @__PURE__ */ new Set([...Object.keys(snapshot.after).filter((k) => k.startsWith(entityId + "::")).map((k) => k.slice(entityId.length + 2)), ...e.conditions.filter((c) => c.entityId === entityId).map((c) => c.field)])], changed = stateFields.filter((f) => snapshot.changes.includes(entityId + "::" + f));
        add(entity, { kind: "entity", title: name(p, entityId), subtitle: `${changed.length} \u9879\u53D8\u5316 \xB7 ${stateFields.length} \u4E2A\u5B57\u6BB5`, eventId: e.id, entityId, status: findingStatus(fs), findings: fs, expandable: stateFields.length > 0, expanded: expanded.has(entity), depth: 1 }, root);
        if (!expanded.has(entity)) continue;
        const hands = stateFields.filter((f) => /hand|toolHeld|grip|limb|左手|右手|支撑占手/i.test(f)), regular = stateFields.filter((f) => !hands.includes(f));
        const addField = (field, parent, depth) => {
          const id = "field:" + e.id + ":" + entityId + ":" + field, f = read(snapshot.after, entityId, field), ff = findings(e.id, entityId, field), inherited = !snapshot.changes.includes(entityId + "::" + field) && !snapshot.anchorApplications?.some((a) => a.entityId === entityId && a.field === field), fallback = f.status === "conflict" ? "conflict" : f.status === "known" ? "known" : f.blockedBy.length ? "affected" : f.status;
          add(id, { kind: "field", title: fieldLabel(p, field) + "\uFF1A" + factLabel(p, f), subtitle: provenanceLabel(f) + (inherited ? " \xB7 \u7EE7\u627F" : ""), provenanceLabel: provenanceLabel(f), assessmentLabel: assessmentLabel(f) + (f.assessment?.sourcePending ? " \xB7 \u539F\u7A3F\u5F85\u540C\u6B65" : ""), eventId: e.id, entityId, field, status: f.assessment?.status === "conflict" ? "conflict" : findingStatus(ff, fallback), findings: ff, expandable: true, expanded: expanded.has(id), depth }, parent);
          if (expanded.has(id)) {
            const anchor = e.anchor, userAnchors = (p.story.userAnchors || []).filter((a) => f.provenance?.anchorIds.includes(a.id)), conditions = e.conditions.filter((c) => c.entityId === entityId && c.field === field);
            add("evidence:" + e.id + ":" + entityId + ":" + field, { kind: "evidence", title: userAnchors.length ? "\u951A\u5B9A\u3001\u524D\u63D0\u4E0E\u4F9D\u636E" : "\u539F\u53E5\u3001\u524D\u63D0\u4E0E\u4F9D\u636E", subtitle: userAnchors.length ? userAnchors.map((a) => a.eventId + " \u7528\u6237\u951A\u5B9A").join(" \xB7 ") : anchor ? "\u539F\u7A3F L" + anchor.start + "\u2013" + anchor.end : "\u672A\u7ED1\u5B9A\u539F\u53E5", eventId: e.id, entityId, field, status: findingStatus(ff, fallback), findings: ff, expandable: false, expanded: false, depth: depth + 1, detail: conditions.map((c) => c.label || fieldLabel(p, c.field)).join("\uFF1B") || "\u8BC1\u636E\uFF1A" + f.evidence.map((id2) => evidenceLabel(p, id2)).join("\u3001") }, id);
          }
        };
        regular.filter((f) => f === "location").forEach((f) => addField(f, entity, 2));
        if (hands.length) {
          const hand = "group:" + e.id + ":" + entityId + ":hands", hf = fs.filter((f) => f.field && hands.includes(f.field));
          add(hand, { kind: "group", title: "\u624B\u90E8\u4E0E\u652F\u6491\u72B6\u6001", subtitle: hands.length + " \u4E2A\u5C40\u90E8\u5B57\u6BB5", eventId: e.id, entityId, status: findingStatus(hf), findings: hf, expandable: true, expanded: expanded.has(hand), depth: 2 }, entity);
          if (expanded.has(hand)) hands.forEach((f) => addField(f, hand, 3));
        }
        regular.filter((f) => f !== "location").forEach((f) => addField(f, entity, 2));
      }
    }
    laneBottom.set(x, y + 55);
  }
  if (p.view.basis === "presentation") {
    for (let i = 1; i < events.length; i++) addEdge(eventNode(events[i - 1].id), eventNode(events[i].id), "time", "\u5448\u73B0 \u2192");
  } else for (const e of events) for (const id of e.temporal?.after || e.after || []) if (events.some((x) => x.id === id)) addEdge(eventNode(id), eventNode(e.id), "time", "\u660E\u786E\u5148\u540E");
  const fieldNodes = nodes.filter((n) => n.data.kind === "field");
  for (const n of fieldNodes) {
    const e = events.find((e2) => e2.id === n.data.eventId);
    const next = [...events].sort((a, b) => xMap.get(a.id) - xMap.get(b.id)).find((other) => xMap.get(other.id) > xMap.get(e.id) && (other.effects.some((f) => f.entityId === n.data.entityId && f.field === n.data.field) || (p.story.userAnchors || []).some((a) => a.active && a.eventId === other.id && a.entityId === n.data.entityId && a.field === n.data.field)));
    if (next) {
      const id = "field:" + next.id + ":" + n.data.entityId + ":" + n.data.field;
      if (nodes.some((n2) => n2.id === id) && xMap.get(next.id) > xMap.get(e.id)) addEdge(n.id, id, "time", "\u4E0B\u6B21\u53D8\u5316");
    }
  }
  if (p.view.showCausal) {
    const selected = nodes.find((n) => n.id === p.view.selected)?.data.eventId;
    const pairs = /* @__PURE__ */ new Set();
    for (const f of r.findings) {
      for (const cause of f.blockedBy || []) {
        const origin = r.findings.find((x) => x.id === cause);
        if (origin && origin.eventId !== f.eventId && (!selected || [origin.eventId, f.eventId].includes(selected)) && events.some((e) => e.id === origin.eventId) && events.some((e) => e.id === f.eventId)) pairs.add(origin.eventId + "|" + f.eventId);
      }
    }
    for (const pair of pairs) {
      const [a, b] = pair.split("|");
      addEdge(eventNode(a), eventNode(b), "causal", "\u524D\u63D0\u5F71\u54CD");
    }
  }
  return { nodes, edges, ranks };
}
function ancestors(id) {
  const [kind, e, en, ...rest] = id.split(":"), field = rest.join(":");
  if (kind === "event") return [];
  const ids = [eventNode(e)];
  if (en) ids.push("entity:" + e + ":" + en);
  if ((kind === "field" || kind === "evidence") && /hand|toolHeld|grip|limb|左手|右手|支撑占手/i.test(field || "")) ids.push("group:" + e + ":" + en + ":hands");
  if (kind === "evidence") ids.push("field:" + e + ":" + en + ":" + field);
  return ids;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  COLUMN,
  GAP,
  INDENT,
  WIDTH,
  ancestors,
  eventNode,
  layoutTree,
  visibleOnTimeline
});
