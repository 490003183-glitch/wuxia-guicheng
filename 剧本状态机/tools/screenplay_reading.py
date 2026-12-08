"""Versioned Markdown views of the formal continuity library."""

from collections import defaultdict
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
from tempfile import NamedTemporaryFile
from urllib.parse import quote

VERSION_LIMIT = 30
HEADER = '<!-- continuity-reading '
ARCHIVE = re.compile(r'^版本-\d{20}-R[0-9a-f]+-[0-9a-f]{12}\.md$')
DETAILS = ('title', 'notes', 'conditions', 'temporal', 'after', 'storyTime', 'confidence')


def stable(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'))


def fingerprint(value):
    return hashlib.sha256(value.encode('utf-8')).hexdigest()


def anchor_source(event):
    return (event.get('anchor') or {}).get('sourceId') or ''


def field_key(effect):
    return stable([effect['entityId'], effect['field']])


def baseline(event):
    fields = defaultdict(list)
    for effect in event.get('effects', []):
        fields[field_key(effect)].append(effect)
    return {
        'fields': {key: fingerprint(stable(effects)) for key, effects in fields.items()},
        'details': {key: fingerprint(stable(event.get(key))) for key in DETAILS},
    }


def one_line(value):
    return ' '.join(str(value or '').split())


def display(value, names):
    if isinstance(value, str):
        return one_line(names.get(value, value))
    return stable(value)


def condition_text(condition, names):
    entity = names.get(condition['entityId'], condition['entityId'])
    op = {'eq':'=', 'neq':'≠', 'gte':'≥', 'lte':'≤', 'in':'属于', 'known':'应为已知'}.get(condition['op'], condition['op'])
    value = '' if condition['op'] == 'known' else ' '+display(condition.get('value'), names)
    return f"{entity} · {condition['field']} {op}{value}"


def evidence_note(event, sources):
    anchor = event.get('anchor')
    if not anchor:
        if event.get('eventType')=='dialogue':
            return '逐字原话直接登记在台词事件中。'
        return '该事件尚未绑定正文原句。'
    source = sources.get(anchor['sourceId'], {})
    where = f"{anchor['sourceId']} 第 {anchor['start']}–{anchor['end']} 行"
    original = one_line(anchor.get('quote'))
    if source and original:
        preview = original if len(original) <= 100 else original[:100]+'…'
        return f'登记原句节录（{where}） 「{preview}」'
    return '登记位置 '+where


def event_notes(event, base, current_source, sources, names, has_rule=False):
    source_id = anchor_source(event)
    current_id = current_source.get('id') if current_source else None
    now = baseline(event)
    changed = {key for key, value in now['details'].items() if value != base['details'].get(key)}
    changed_fields = {
        key for key in now['fields'].keys() | base['fields'].keys()
        if now['fields'].get(key) != base['fields'].get(key)
    }
    tentative = event.get('confidence') == 'candidate'
    needs_review = event.get('sourceNeedsReview')
    quote_text = (event.get('anchor') or {}).get('quote')
    matches_current = bool(current_source and quote_text and quote_text in current_source['text'])
    other_source = bool(source_id and source_id != current_id and not matches_current)
    unanchored = not source_id and event.get('eventType')!='dialogue'
    added = base.get('added')
    if not (changed or changed_fields or tentative or needs_review or other_source or unanchored or added or has_rule):
        return []

    label = '待核对候选' if tentative else '状态机登记'
    if needs_review:
        label += ' · 来源待复核'
    elif other_source:
        label += ' · 另有登记来源，待核对与本集原文的关系'
    parts = [f"- **{label}｜{event['id']}** {one_line(event['title'])}",
             f'  - {evidence_note(event, sources)}']
    if event.get('notes') and ('notes' in changed or unanchored or added):
        parts.append('  - 登记说明 '+one_line(event['notes']))
    if 'conditions' in changed or added:
        conditions = '；'.join(condition_text(c, names) for c in event.get('conditions', []))
        if conditions or 'conditions' in changed:
            parts.append('  - 登记前提 '+(conditions or '该节点当前无登记前提'))
    if changed & {'temporal', 'after', 'storyTime'} or added:
        temporal = event.get('temporal') or {}
        after = '、'.join(temporal.get('after') or event.get('after') or [])
        simultaneous = '、'.join(temporal.get('simultaneous') or [])
        time = one_line(event.get('storyTime'))
        timing = '；'.join(value for value in [time, '晚于 '+after if after else '', '同时 '+simultaneous if simultaneous else ''] if value)
        if timing or changed & {'temporal', 'after', 'storyTime'}:
            parts.append('  - 故事时间 '+(timing or '未登记'))
    ops = {'set':'设为', 'unset':'置为未知', 'assert':'正文重申', 'move':'移动至'}
    fields = set(now['fields']) if unanchored or other_source or added else changed_fields
    for effect in event.get('effects', []):
        key = field_key(effect)
        if key in fields:
            entity = names.get(effect['entityId'], effect['entityId'])
            op = ops.get(effect['op'], effect['op'])
            value = '' if effect['op'] == 'unset' else ' '+display(effect.get('value'), names)
            basis = '（推演）' if effect.get('basis') == 'derived' else ''
            parts.append(f"  - 库内变化 {entity} · {effect['field']} {op}{value}{basis}")
    for key in sorted(changed_fields-set(now['fields'])):
        entity, field = json.loads(key)
        parts.append(f'  - 此节点已移除 {names.get(entity, entity)} · {field} 的变化登记，请按库内事件核对。')
    return parts


def rule_lines(rules, names):
    lines = []
    for rule in rules:
        label = '已确认规则' if rule.get('confirmed') else '待核对规则'
        title = one_line(rule.get('title') or rule['id'])
        detail = one_line(rule.get('description'))
        lines.append(f"- **{label}｜{rule['id']}** {title}"+(f'。{detail}' if detail and detail != title else ''))
        for key, word in (('when','适用'), ('checks','核查')):
            if rule.get(key):
                lines.append('  - '+word+' '+('；'.join(condition_text(c, names) for c in rule[key])))
        if rule.get('sequence'):
            lines.append('  - 顺序 '+' → '.join(rule['sequence']))
    return lines


def reading_timeline(events, scene_titles, names, editorial=None):
    channels = {'in-person':'当面', 'comms':'通讯', 'broadcast':'广播', 'voiceover':'旁白', 'other':'其他'}
    last_scene = None
    lines = []
    for event in events:
        scene = event['sceneId']
        if scene != last_scene:
            lines.append(f"### {one_line(scene_titles[scene])}")
            last_scene = scene
        candidate = ' · 待核对候选' if event.get('confidence')=='candidate' else ''
        line = event.get('dialogue')
        if event.get('eventType')!='dialogue' or not line:
            label = ' · 观众知晓' if event.get('eventType') == 'audience' else ''
            lines.append(f"- **{event['id']}{candidate}{label}** {one_line(event['title'])}")
            lines.extend((editorial or {}).get(event['id'], []))
            continue
        speaker = names.get(line['speakerId'], line['speakerId']) if line['speakerId'] else '说话人待核对'
        detail = [channels[line['channel']]] if line.get('channel') else []
        for key, label in (('addresseeIds','对谁说'), ('heardByIds','实际听见')):
            if key in line:
                people = '、'.join(names.get(entity,entity) for entity in line[key])
                detail.append(label+' '+(people or '明确无人'))
        suffix = ' · '+' · '.join(detail) if detail else ''
        lines.append(f"**{event['id']}{candidate}｜{speaker}**{suffix}")
        text = line['text']
        fence = '~' * max([3]+[len(match)+1 for match in re.findall(r'~+',text)])
        lines.append(fence+'text\n'+text+('' if text.endswith('\n') else '\n')+fence)
        lines.extend((editorial or {}).get(event['id'], []))
    return '\n\n'.join(lines)

TIME_BASIS = {'cut':'实剪', 'authored':'已指定', 'estimate':'估计'}


def editorial_lines(events, scenes):
    by_id = {event['id']: event for event in events}
    result = defaultdict(list)
    for event in events:
        eid = event['id']
        if reveal := event.get('audience'):
            result[eid].append('  - 观众在这一刻获知 '+one_line(reveal['reveal']))
        if timing := event.get('editTiming'):
            terms = ['随关联台词 '+ '、'.join(timing['dialogueSpan'])] if timing.get('dialogueSpan') else [TIME_BASIS[timing['basis']]]
            if timing.get('start') is not None:
                terms.append(f"场内开始 {timing['start']} 秒")
            if timing.get('duration') is not None:
                terms.append(f"时长 {timing['duration']} 秒")
            if timing.get('alignTo'):
                terms.append('关联事实 '+timing['alignTo'])
            if timing.get('independent'):
                terms.append('独立排布')
            if timing.get('note'):
                terms.append(one_line(timing['note']))
            result[eid].append('  - 剪辑时间 '+ ' · '.join(terms))
        for loop in event.get('openLoops') or []:
            question = one_line(loop['question'])
            target = by_id.get(loop.get('closedBy'))
            if target:
                result[eid].append(f"  - 已闭环｜{question} → {scenes[target['sceneId']]} · {target['id']} {one_line(target['title'])}")
                result[target['id']].append(f"  - 兑现开环｜{question} ← {scenes[event['sceneId']]} · {eid} {one_line(event['title'])}")
            else:
                result[eid].append(f'  - 重要开环｜{question}（未兑现）')
    return result


def readable_manuscript(source, events):
    """Reuse complete prose or a scene-by-scene script when it agrees with the registered events."""
    if not source or not events:
        return None
    lines = source['text'].split('\n')
    last_start = 0
    for event in events:
        anchor = event.get('anchor') or {}
        start, end = anchor.get('start', 0), anchor.get('end', 0)
        if (event.get('confidence') == 'candidate' or event.get('sourceNeedsReview')
                or anchor.get('sourceId') != source['id'] or not 1 <= start <= end <= len(lines)):
            return None
        if start < last_start:
            return None
        last_start = start
        quote_text = anchor.get('quote', '')
        if not quote_text or quote_text != '\n'.join(lines[start-1:end]):
            return None
        if event.get('eventType') == 'dialogue':
            dialogue = (event.get('dialogue') or {}).get('text')
            if not dialogue or dialogue not in quote_text:
                return None
    if lines[0].strip() == '---':
        frontmatter_end = next((i for i, line in enumerate(lines[1:], 1) if line.strip() == '---'), None)
        if frontmatter_end is None:
            return None
        lines = lines[frontmatter_end+1:]
    body = '\n'.join(lines).strip()
    headings = re.findall(r'^## (.+)$', body, re.MULTILINE)
    if not body.startswith('# '):
        return None
    if headings and all(re.match(r'(?:场\s*)?\d+[\s　｜]', heading) for heading in headings):
        return body+'\n'
    if not headings and '小说' in source.get('sourceType', '') and not any(event.get('dialogue') for event in events):
        return body+'\n'
    manuscript = re.search(r'^## (?:剧本正文|【章节剧本】)[ \t]*\n(.*?)(?=^## |\Z)', body, re.MULTILINE | re.DOTALL)
    if manuscript and all((event['anchor']['quote'] in manuscript[1]) for event in events):
        chapter = re.sub(r'^### (?=场|第)', '## ', manuscript[1].strip(), flags=re.MULTILINE)
        return body.split('\n', 1)[0]+'\n\n'+chapter+'\n'
    return None


def screenplay_body(episode, source, events, scene_titles, names):
    if manuscript := readable_manuscript(source, events):
        return manuscript

    sections = [f"# {one_line(episode['title'])}"]
    if source:
        sections.append('> 按状态机已登记的场次、动作和对白整理。完整登记原文见[《当前.md》](当前.md)。')
    scene = None
    for event in events:
        if (event.get('confidence') == 'candidate' or event.get('eventType') == 'audience'
                or event.get('layer', '').startswith('作者层')):
            continue
        if event['sceneId'] != scene:
            scene = event['sceneId']
            scene_title = one_line(scene_titles[scene]).removeprefix(episode['id']+' · ')
            sections.append(f'## {scene_title}')
        if event.get('sourceNeedsReview'):
            sections.append('> 以下内容的来源待核对。')
        if line := event.get('dialogue'):
            speaker = names.get(line.get('speakerId'), line.get('speakerId')) or '说话人待核对'
            sections.append(f"**{speaker}：** {line['text']}")
        else:
            sections.append(one_line(event['title']))
    if scene is None:
        sections.append('本集还没有可顺读的剧情。')
    return '\n\n'.join(sections)+'\n'


def reading_documents(project, baselines):
    story = project['story']
    scenes = {s['id']: s['episodeId'] for s in story['scenes']}
    scene_titles = {s['id']: s['title'] for s in story['scenes']}
    events = defaultdict(list)
    event_ep = {}
    ordered_events = sorted(story['events'], key=lambda e: (e['order'], e['id']))
    editorial = editorial_lines(ordered_events, scenes)
    for event in ordered_events:
        eid = scenes[event['sceneId']]
        events[eid].append(event)
        event_ep[event['id']] = eid
    sources = {s['id']: s for s in story['sources']}
    names = {e['id']: e['name'] for e in story['entities']}
    episode_rules = defaultdict(list)
    event_rules = set()
    common_rules = []
    for rule in story['constraints']:
        related = set(rule.get('eventIds') or []) | set(rule.get('sequence') or [])
        scoped = {event_ep[event_id] for event_id in related if event_id in event_ep}
        if scoped:
            for episode_id in scoped:
                episode_rules[episode_id].append(rule)
            event_rules.update(related)
        elif not related:
            common_rules.append(rule)
    episode_anchors = defaultdict(list)
    for record in story.get('userAnchors') or []:
        if record.get('active') and record['eventId'] in event_ep:
            episode_anchors[event_ep[record['eventId']]].append(record)
    for episode in story['episodes']:
        eid = episode['id']
        source_id = episode.get('currentSourceId')
        if not source_id and len(story['episodes']) == 1:
            source_id = story.get('currentSourceId')
        source = sources.get(source_id)
        title = one_line(episode['title'])
        sections = [f'# {title} · 状态机剧本阅读件']
        if status := one_line(episode.get('sourceStatus')):
            sections.append(f'> 来源状态 {status}')
        if source:
            source_summary = f"{source['id']} · {source['sha256']}"
        else:
            source_summary = '本集尚无登记的当前原文。'
        sections.append('> 登记来源 '+source_summary+('\n> 以下补充按状态机登记，登记原文保留在文末。' if source else ''))
        transcript = [e for e in events[eid] if e.get('eventType')=='dialogue' or editorial.get(e['id'])] if source else events[eid]
        if transcript:
            heading = ('## 已登记台词与编辑标记（按事件呈现顺序）' if any(editorial.get(e['id']) for e in transcript)
                       else '## 已登记台词（按事件呈现顺序）') if source else '## 已登记剧情（按事件呈现顺序）'
            sections.append(heading+'\n\n'+reading_timeline(transcript,scene_titles,names,editorial))
        budgets = [f"- {one_line(s['title'])} · {TIME_BASIS[s['editDuration']['basis']]} {s['editDuration']['seconds']} 秒"
                   + (' · '+one_line(s['editDuration']['note']) if s['editDuration'].get('note') else '')
                   for s in sorted(story['scenes'], key=lambda s: (s.get('order', 0), s['id'])) if s['episodeId'] == eid and s.get('editDuration')]
        if budgets:
            sections.append('## 已登记场次时长\n\n'+'\n'.join(budgets))
        notes = []
        for event in events[eid]:
            notes.extend(event_notes(event, baselines[event['id']], source, sources, names, event['id'] in event_rules))
        for record in episode_anchors[eid]:
            entity = names.get(record['entityId'], record['entityId'])
            value = display(record['value'], names)
            status = ' · 原文待核对' if record['manuscript']['status'] == 'pending' else ''
            notes.append(f"- **作者锚定｜{record['eventId']}{status}** {entity} · {record['field']} = {value}")
        notes.extend(rule_lines(episode_rules[eid], names))
        if notes:
            sections.append('## 状态机补充与待核对\n\n'+'\n'.join(notes))
        if source:
            sections.append('## 库内登记原文\n\n'+source['text'])
        yield eid, title, source_id, '\n\n'.join(sections), screenplay_body(episode, source, events[eid], scene_titles, names)
    if common_rules or story.get('initialFacts'):
        lines = rule_lines(common_rules, names)
        for fact in story.get('initialFacts') or []:
            name = names.get(fact['entityId'], fact['entityId'])
            value = display(fact.get('value'), names)
            lines.append(f"- 初始状态 {name} · {fact['field']} = {value}（{fact['status']}）")
        yield None, '全剧共用规则与初始状态', None, '# 全剧共用规则与初始状态\n\n'+'\n'.join(lines)+'\n', None


def checked_dir(path):
    if path.is_symlink():
        raise OSError(f'阅读件目录不允许符号链接：{path}')
    path.mkdir(exist_ok=True)


def checked_file(path):
    if path.is_symlink() or (path.exists() and not path.is_file()):
        raise OSError(f'阅读件路径必须是普通文件：{path}')


def atomic_text(path, text):
    checked_file(path)
    with NamedTemporaryFile(mode='w', encoding='utf-8', dir=path.parent,
                            prefix='reading-', suffix='.tmp', delete=False) as stream:
        staged = Path(stream.name)
        try:
            stream.write(text)
            stream.flush()
            os.fsync(stream.fileno())
            stream.close()
            os.replace(staged, path)
        finally:
            staged.unlink(missing_ok=True)


def previous_reading(path, project_id, episode_id):
    checked_file(path)
    if not path.exists():
        return None, None
    text = path.read_bytes().decode('utf-8')
    line, _, body = text.partition('\n')
    if not (line.startswith(HEADER) and line.endswith(' -->')):
        raise ValueError(f'当前阅读件格式无法识别：{path}')
    info = json.loads(line[len(HEADER):-4])
    if (info.get('projectId') != project_id or info.get('episodeId') != episode_id
            or info.get('contentSha256') != fingerprint(body)
            or not re.fullmatch(r'R[0-9a-f]+', info.get('head', ''))
            or not re.fullmatch(r'\d{20}', info.get('published', ''))):
        raise ValueError(f'当前阅读件校验失败：{path}')
    return info, text


def publish_files(folder, project, head, baselines):
    checked_dir(folder.parent)
    checked_dir(folder)
    project_id = project['projectId']
    updated = []
    entries = []
    seen = set()
    for episode_id, title, source_id, body, screenplay in reading_documents(project, baselines):
        if episode_id is None:
            name = '全剧共用'
        else:
            name = quote(episode_id, safe='')
            if name in ('', '.', '..'):
                name = '集-'+name
        if name.casefold() in seen:
            raise ValueError(f'阅读件目录重名：{name}')
        seen.add(name.casefold())
        directory = folder/name
        checked_dir(directory)
        current = directory/'当前.md'
        old, previous = previous_reading(current, project_id, episode_id)
        latest_hash = fingerprint(body)
        changed = not old or old['contentSha256'] != latest_hash
        if changed:
            if old:
                archive = directory/f"版本-{old['published']}-{old['head']}-{old['contentSha256'][:12]}.md"
                checked_file(archive)
                if archive.exists():
                    if archive.read_bytes() != previous.encode('utf-8'):
                        raise ValueError(f'历史阅读件版本冲突：{archive}')
                else:
                    atomic_text(archive, previous)
            date = datetime.now(timezone.utc)
            info = {
                'projectId': project_id, 'episodeId': episode_id, 'head': head,
                'published': date.strftime('%Y%m%d%H%M%S%f'),
                'sourceId': source_id, 'contentSha256': latest_hash,
            }
            atomic_text(current, HEADER+stable(info)+' -->\n'+body)
        else:
            info = old
        versions = sorted((p for p in directory.iterdir() if ARCHIVE.fullmatch(p.name)), reverse=True)
        for obsolete in versions[VERSION_LIMIT-1:]:
            archived, _ = previous_reading(obsolete, project_id, episode_id)
            expected = f"版本-{archived['published']}-{archived['head']}-{archived['contentSha256'][:12]}.md"
            if obsolete.name != expected:
                raise ValueError(f'历史阅读件的文件名与元数据不一致：{obsolete}')
            obsolete.unlink()
        entry = {'episodeId':episode_id, 'title':title, 'path':str(current),
                 'contentHead':info['head'], 'sourceId':source_id,
                 'versions':1+min(len(versions), VERSION_LIMIT-1)}
        if screenplay is not None:
            screenplay_path = directory/'顺读版.md'
            checked_file(screenplay_path)
            if not screenplay_path.exists() or screenplay_path.read_bytes() != screenplay.encode('utf-8'):
                atomic_text(screenplay_path, screenplay)
                changed = True
            entry['screenplayPath'] = str(screenplay_path)
        entries.append(entry)
        if changed:
            updated.append(episode_id)
    index_file = folder/'索引.json'
    index_data = json.dumps({'projectId':project_id, 'checkedHead':head, 'entries':entries},
                            ensure_ascii=False, indent=2)+'\n'
    checked_file(index_file)
    if not index_file.exists() or index_file.read_text() != index_data:
        atomic_text(index_file, index_data)
    return {'status':'completed', 'head':head, 'directory':str(folder),
            'index':str(index_file), 'updatedEpisodeIds':updated, 'entries':entries}
