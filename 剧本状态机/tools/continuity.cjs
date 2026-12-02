#!/usr/bin/env node
'use strict';
// Local protocol v1. Reads explicit files; never starts a server or calls a model.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const ROOT = fs.realpathSync(path.join(__dirname, '..'));
const MAX = 8 * 1024 * 1024;
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const fail = message => { throw new Error(message); };
const object = x => x && typeof x === 'object' && !Array.isArray(x);
const nonempty = x => typeof x === 'string' && !!x.trim();
const json = x => JSON.stringify(x, null, 2) + '\n';
function readFile(filename) {
  if (!nonempty(filename)) fail('必须显式指定文件路径');
  const location = path.resolve(ROOT, filename);
  const fd = fs.openSync(location, 'r');
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.size > MAX) fail('输入必须是 8 MiB 以内的普通文件');
    const bytes = fs.readFileSync(fd);
    if (bytes.length > MAX) fail('输入超过 8 MiB');
    return {location, bytes, sha256: digest(bytes)};
  } finally { fs.closeSync(fd); }
}
function readJSON(filename) {
  const input = readFile(filename);
  try { input.data = JSON.parse(input.bytes.toString('utf8')); }
  catch { fail('JSON 格式损坏：' + path.basename(input.location)); }
  function safe(x, depth = 0) {
    if (depth > 35) fail('数据嵌套过深');
    if (object(x) || Array.isArray(x)) for (const k of Object.keys(x)) {
      if (['__proto__', 'prototype', 'constructor'].includes(k)) fail('不允许的属性：' + k);
      safe(x[k], depth + 1);
    }
  }
  safe(input.data);
  return input;
}
function keys(value, allowed, where) {
  if (!object(value)) fail(where + ' 必须为对象');
  for (const k of Object.keys(value)) if (!allowed.includes(k)) fail(where + ' 不支持字段：' + k);
}
function outputPath(filename, commit = false) {
  if (!nonempty(filename)) fail('必须指定 --out；不会覆盖原项目');
  const target = path.resolve(ROOT, filename), relative = path.relative(ROOT, target);
  const parts = relative.split(path.sep);
  if (relative.startsWith('..') || path.isAbsolute(relative) || parts.length < 2 ||
      !(commit ? ['saved'] : ['exports', 'artifacts', 'tmp']).includes(parts[0]))
    fail(commit ? '确认快照只能新建在项目 saved/ 内' : '输出只能新建在项目 exports/、artifacts/ 或 tmp/ 内');
  let cursor = ROOT;
  for (const part of parts) {
    cursor = path.join(cursor, part);
    if (fs.existsSync(cursor) || (() => { try { return fs.lstatSync(cursor).isSymbolicLink(); } catch { return false; } })()) {
      if (fs.lstatSync(cursor).isSymbolicLink()) fail('输出路径不允许符号链接');
    }
  }
  if (fs.existsSync(target)) fail('输出已存在；请指定新的文件名，原文件未覆盖');
  return target;
}
function writeNew(target, text) {
  fs.mkdirSync(path.dirname(target), {recursive: true});
  // Recheck after directory creation, including every parent and final path.
  outputPath(target, path.relative(ROOT, target).split(path.sep)[0] === 'saved');
  fs.writeFileSync(target, text, {encoding: 'utf8', flag: 'wx'});
}
const USAGE = `正式全剧库 saved/global-library.sqlite：node tools/continuity.cjs library --help
以下是离线 JSON 文件接口 v1（无网络、无模型调用）
node tools/continuity.cjs <命令> --project <明确选定的项目JSON> [参数]
  inspect                              对象、场次、事件索引与项目 SHA256
  event --event ID                     读取一个事件的完整登记
  replay [--scene ID | --event ID]      完整本地重算，按指定范围返回问题
  context --scene ID                   场次阅读包（含证据与实际前置问题）
  propose --changes 文件 --out 文件    建立候选提案，不改有效项目
  preview --proposal 文件              隔离预演，比较问题及实际影响
  commit --proposal 文件 --confirmation 文件 --out saved/新文件.json
                                       记录明确作者确认，导出独立 JSON
可选：--source 原稿文件 --source-id 来源ID（核对磁盘原稿；不改来源）
事件名称需概括剧情动作或结果，不要以首条状态字段代替；人物已知时写出姓名，避免“两人”等模糊指代；程序校验主体与标题名称，动作语义需核对原句。
只读命令可加 --out exports/新文件 保存，否则输出到 stdout。
正式库操作见 docs/全剧管理与CLI.md。离线 JSON 协议见 docs/连续性接口.md。
`;
function args(argv) {
  if (!argv.length || ['help', '--help', '-h'].includes(argv[0])) return {command: 'help'};
  const result = {command: argv[0]};
  const commands = {
    inspect: [], event: ['event'], replay: ['event', 'scene'], context: ['scene'],
    propose: ['changes'], preview: ['proposal'], commit: ['proposal', 'confirmation']
  };
  if (!Object.hasOwn(commands, result.command)) fail('未知命令；用 --help 查看');
  const allowed = ['project', 'out', 'source', 'source-id', ...commands[result.command]];
  for (let n = 1; n < argv.length; n += 2) {
    const key = argv[n].replace(/^--/, '');
    if (!argv[n].startsWith('--') || !allowed.includes(key) || result[key] !== undefined || !argv[n + 1] || argv[n + 1].startsWith('--')) fail('无效、重复或缺值参数：' + argv[n]);
    result[key] = argv[n + 1];
  }
  if (!result.project) fail('必须指定 --project；样本不自动绑定为正式项目');
  if (!!result.source !== !!result['source-id']) fail('--source 与 --source-id 必须一起提供');
  if (result.scene && result.event) fail('--scene 与 --event 只能选一个');
  return result;
}
const FIELDS = ['title', 'eventType', 'dialogue', 'audience', 'editTiming', 'openLoops', 'subjectIds', 'subjectStatus', 'sceneId', 'order', 'participants', 'conditions', 'effects', 'layer', 'anchor', 'after', 'storyTime', 'notes', 'temporal', 'kind'];
function candidateBranch(E, base, operations) {
  if (!Array.isArray(operations) || !operations.length || operations.length > 200) fail('operations 须包含 1–200 项事件变化');
  const branch = E.copy(base), changed = new Set();
  for (const op of operations) {
    if (!object(op) || !['updateEvent', 'addEvent'].includes(op.op)) fail('仅支持 updateEvent / addEvent；规则、对象和删除通过界面明确编辑');
    keys(op, op.op === 'updateEvent' ? ['op', 'id', 'changes', 'reason'] : ['op', 'event', 'reason'], '操作');
    if (!nonempty(op.reason)) fail('每项候选变化必须说明 reason');
    let event;
    if (op.op === 'updateEvent') {
      keys(op.changes, FIELDS, '事件变化');
      if (!Object.keys(op.changes).length) fail('事件变化不能为空');
      event = branch.story.events.find(e => e.id === op.id);
      if (!event) fail('找不到事件：' + op.id);
      Object.assign(event, E.copy(op.changes));
    } else {
      keys(op.event, ['id', ...FIELDS], '新增事件');
      if (!nonempty(op.event.id) || branch.story.events.some(e => e.id === op.event.id)) fail('新增事件必须使用未占用的稳定 ID');
      event = E.copy(op.event); branch.story.events.push(event);
    }
    if (changed.has(event.id)) fail('同一提案内事件只能修改一次：' + event.id);
    changed.add(event.id);
    if (!nonempty(event.title) || !nonempty(event.layer) || !Array.isArray(event.participants) || event.participants.some(x => !nonempty(x))) fail('事件须有名称、资料层级和参与对象 ID 列表');
    if (!Array.isArray(event.conditions) || !Array.isArray(event.effects)) fail('前提和变化必须为列表');
    for (const f of [...event.conditions, ...event.effects]) if (!object(f) || !Object.hasOwn(f, 'value')) fail('每个前提或变化必须显式提供 value；未知用 null');
    if (event.after && (!Array.isArray(event.after) || event.after.some(x => !nonempty(x)))) fail('after 必须为事件 ID 列表');
    event.origin = 'ai'; event.confidence = 'candidate';
    delete event.authorConfirmation;
    const subjectErrors=require('../build/subjects.cjs').subjectErrors(branch,event);if(subjectErrors.length)fail(subjectErrors.join('\n'));
  }
  const errors = E.validate(branch); if (errors.length) fail(errors.join('\n'));
  return {branch, ids: [...changed]};
}
function checkProposal(E, base, input, proposal) {
  keys(proposal, ['schemaVersion', 'kind', 'status', 'origin', 'baseProjectSHA256', 'createdAt', 'operations'], '提案');
  if (proposal.schemaVersion !== 1 || proposal.kind !== 'continuity-proposal' || proposal.status !== 'candidate' || proposal.origin !== 'ai') fail('不是接口 v1 候选提案');
  if (proposal.baseProjectSHA256 !== input.sha256) fail('项目基线已改变；重新读取差异并生成提案，不可沿用旧确认');
  return candidateBranch(E, base, proposal.operations);
}
function diskSource(base, options) {
  if (!options.source) return {status: 'not-checked', notice: '仅核对项目内嵌来源；尚未与磁盘当前原稿比对。'};
  const source = base.story.sources.find(s => s.id === options['source-id']);
  if (!source) fail('找不到来源 ID：' + options['source-id']);
  const input = readFile(options.source);
  return {status: input.sha256 === source.sha256 ? 'match' : 'mismatch', sourceId: source.id, path: input.location, registeredSHA256: source.sha256, diskSHA256: input.sha256,
    notice: input.sha256 === source.sha256 ? '指定磁盘原稿与登记来源字节一致。' : '磁盘原稿已变化；本次仍为旧登记版本计算，请导入新稿并复核旧标注。'};
}
function selectScope(base, options) {
  if (options.scene && !base.story.scenes.some(s => s.id === options.scene)) fail('找不到场次：' + options.scene);
  if (options.event && !base.story.events.some(e => e.id === options.event)) fail('找不到事件：' + options.event);
  return new Set(base.story.events.filter(e => (!options.scene || e.sceneId === options.scene) && (!options.event || e.id === options.event)).map(e => e.id));
}
function counts(findings) { return Object.fromEntries(['conflict', 'unknown', 'affected', 'review'].map(kind => [kind, findings.filter(f => f.kind === kind).length])); }
function report(result, ids) {
  if (result.errors.length) fail(result.errors.join('\n'));
  const relevant = f => ids.has(f.eventId) || (f.eventIds || []).some(id => ids.has(id));
  const findings = result.findings.filter(relevant), upstream = new Map();
  function cause(id) {
    if (upstream.has(id)) return;
    const f = result.findings.find(x => x.id === id); if (!f || relevant(f)) return;
    upstream.set(id, f); (f.blockedBy || []).forEach(cause);
  }
  findings.forEach(f => (f.blockedBy || []).forEach(cause));
  return {calculation: 'full-local-replay', scopeEventIds: [...ids], executionNote: result.executionNote,
    machineCounts: counts(findings), findings, upstreamFindings: [...upstream.values()], manualFindings: result.manual.filter(relevant), embeddedSourceChecks: result.sourceChecks, anchorApplications:result.snapshots.filter(s=>ids.has(s.eventId)).flatMap(s=>s.anchorApplications||[]),
    notice: '仅检查已登记事实与有限规则；未知不等于否定，核查相容不等于作品定稿。机器问题与人工问题分开，处理标签不删除问题依据。'};
}
function eventStates(project, result, ids) {
  return result.snapshots.filter(s => ids.has(s.eventId)).map(s => {
    const event = project.story.events.find(e => e.id === s.eventId);
    const fields = new Set([...s.changes, ...event.conditions.map(f => f.entityId + '::' + f.field), ...event.effects.map(f => f.entityId + '::' + f.field)]);
    const value = (state, k) => state[k] || {status: 'unknown', value: null, evidence: [], blockedBy: []};
    return {eventId: s.eventId, fields: Object.fromEntries([...fields].map(k => [k, {enter: value(s.before, k), exit: value(s.after, k)}]))};
  });
}
function main() {
  const options = args(process.argv.slice(2));
  if (options.command === 'help') { process.stdout.write(USAGE); return; }
  const E = require('../build/engine.cjs'), C = require('../build/context.cjs');
  const input = readJSON(options.project), base = E.migrate(input.data);
  const errors = E.validate(base); if (errors.length) fail(errors.join('\n'));
  const ids = selectScope(base, options), source = diskSource(base, options);
  const meta = {protocolVersion: 1, projectPath: input.location, projectSHA256: input.sha256, title: base.story.title, sourceOnDisk: source};
  let output;
  switch (options.command) {
    case 'inspect':
      output = {...meta, schemaVersion: base.schemaVersion, version: base.story.version, userAnchors:base.story.userAnchors||[],sources: base.story.sources.map(({id, name, sha256}) => ({id, name, sha256})), entities: base.story.entities, scenes: base.story.scenes, events: base.story.events.map(({id, title, sceneId, order, confidence}) => ({id, title, sceneId, order, confidence}))}; break;
    case 'event': {
      if (!options.event) fail('event 需要 --event');
      const result = E.run(base); if (result.errors.length) fail(result.errors.join('\n'));
      const e = base.story.events.find(e => e.id === options.event), shot = result.snapshots.find(s => s.eventId === e.id);
      const fields = new Set([...e.conditions, ...e.effects].map(f => f.entityId + '::' + f.field));
      const values = s => Object.fromEntries([...fields].map(k => [k, s[k] || {status: 'unknown', value: null, evidence: [], blockedBy: []}]));
      output = {...meta, event: e, before: values(shot.before), after: values(shot.after), ...report(result, ids)}; break;
    }
    case 'replay': output = {...meta, ...report(E.run(base), ids)}; break;
    case 'context': {
      if (!options.scene) fail('context 需要 --scene');
      const result = C.contextExport(base, options.scene);
      output = `项目文件 SHA256：${input.sha256}\n磁盘原稿：${source.notice}\n${JSON.stringify(source)}\n\n${result.text}\n`;
      break;
    }
    case 'propose': {
      const change = readJSON(options.changes).data;
      keys(change, ['schemaVersion', 'baseProjectSHA256', 'operations'], '候选变化');
      if (change.schemaVersion !== 1 || change.baseProjectSHA256 !== input.sha256) fail('候选变化必须绑定 inspect / event 返回的当前项目 SHA256');
      candidateBranch(E, base, change.operations);
      const proposal = {schemaVersion: 1, kind: 'continuity-proposal', status: 'candidate', origin: 'ai', baseProjectSHA256: input.sha256, createdAt: new Date().toISOString(), operations: change.operations};
      const target = outputPath(options.out); writeNew(target, json(proposal));
      process.stdout.write(json({...meta, proposalPath: target, proposalSHA256: digest(json(proposal)), appliedToEffectiveProject: false})); return;
    }
    case 'preview': {
      const proposal = readJSON(options.proposal), {branch, ids: changed} = checkProposal(E, base, input, proposal.data);
      const a = E.run(base), b = E.simulateCandidates(branch, changed);
      const impact = E.impactFromResults(base, branch, a, b), scope = new Set([...impact.changed, ...impact.affected]);
      output = {...meta, proposalSHA256: proposal.sha256, mode: 'hypothetical-preview', appliedToEffectiveProject: false, simulation: b.simulation, impact,
        before: {...report(a, scope), eventStates: eventStates(base, a, scope)}, hypotheticalAfter: {...report(b, scope), eventStates: eventStates(branch, b, scope)},
        remainingCandidateEventIds: branch.story.events.filter(e => e.confidence === 'candidate' && !changed.includes(e.id)).map(e => e.id)};
      break;
    }
    case 'commit': {
      const proposal = readJSON(options.proposal), {branch, ids: changed} = checkProposal(E, base, input, proposal.data);
      const confirmation = readJSON(options.confirmation).data;
      keys(confirmation, ['proposalSHA256', 'confirmed', 'reason', 'evidence'], '作者确认');
      if (confirmation.proposalSHA256 !== proposal.sha256 || confirmation.confirmed !== true || !nonempty(confirmation.reason) || !nonempty(confirmation.evidence)) fail('作者确认须绑定提案 SHA256，并记录明确理由与实际确认出处');
      if (source.status === 'mismatch') fail('磁盘原稿已变化；先导入新稿并复核，不能确认旧标注');
      for (const e of branch.story.events.filter(e => changed.includes(e.id))) {
        e.confidence = 'annotated'; e.authorConfirmation = {confirmed: true, reason: `${confirmation.reason}\n确认出处：${confirmation.evidence}\n提案 SHA256：${proposal.sha256}`};
      }
      const subjectErrors=require('../build/subjects.cjs').validateSubjectChanges(base,branch);if(subjectErrors.length)fail(subjectErrors.join('\n'));
      const result = E.run(branch); if (result.errors.length) fail(result.errors.join('\n'));
      const impact = E.impactFromResults(base, branch, E.run(base), result);
      const target = outputPath(options.out, true);
      // Optimistic concurrency: do not write after any intervening project or proposal edit.
      if (readFile(options.project).sha256 !== input.sha256 || readFile(options.proposal).sha256 !== proposal.sha256) fail('写入前文件已变化；停止提交，需重新核对');
      if (options.source && diskSource(base, options).status !== 'match') fail('写入前原稿已变化；停止提交');
      writeNew(target, json(branch));
      const calculationProcess=require('node:child_process').spawnSync(process.execPath,[path.join(ROOT,'tools/recalculate-project.cjs')],{cwd:ROOT,input:JSON.stringify({project:branch}),encoding:'utf8',timeout:10000,maxBuffer:128*1024*1024,env:{...process.env,TMPDIR:path.join(ROOT,'tmp')}});
      const automaticCalculation=calculationProcess.error?.code==='ETIMEDOUT'?{status:'timeout',limitMs:10000,error:'自动演算超过10秒，修改已保存，需优化程序'}:calculationProcess.status===0?JSON.parse(calculationProcess.stdout):{status:'error',error:calculationProcess.stderr};delete automaticCalculation.cache;
      const auditDir=path.join(ROOT,'artifacts/automatic-calculation');fs.mkdirSync(auditDir,{recursive:true});fs.writeFileSync(path.join(auditDir,path.basename(target)+'.check.json'),json(automaticCalculation));

      process.stdout.write(json({...meta, savedProjectPath: target, automaticCalculation, savedProjectSHA256: digest(json(branch)), proposalSHA256: proposal.sha256, authorConfirmation: confirmation, changedEventIds: changed,
        createdSnapshot: true, originalProjectModified: false, activeProjectAutomaticallyChanged: false, impact, ...report(result, new Set([...changed, ...impact.affected])),
        notice: '已按调用方提供的作者确认创建新快照；程序不鉴别确认人的身份。原项目保留；请在界面导入此快照并在工作交接中明确当前项目路径。'})); return;
    }
  }
  const text = typeof output === 'string' ? output : json(output);
  if (options.out) {
    const target = outputPath(options.out); writeNew(target, text);
    process.stdout.write(json({outputPath: target, sha256: digest(text), characters: Array.from(text).length, unit: 'Unicode characters, not tokens'}));
  } else process.stdout.write(text);
}
try { if(process.argv[2]==='library')require('./library-cli.cjs').main(process.argv.slice(3));else main(); }
catch (e) { process.stderr.write(json({ok: false, error: e.message})); process.exitCode = 2; }
