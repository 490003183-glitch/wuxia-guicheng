'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const E=require('../build/engine.cjs');
const M=require('../build/management.cjs');
const root=path.resolve(__dirname,'..');
const project=()=>E.migrate(require('../samples/two-episodes.json'));

function sample(){
 const p=project(),first=p.story.events[0];
 first.editTiming={start:1,duration:3,basis:'authored'};
 first.openLoops=[{id:'door',question:'这把钥匙会打开什么？',closedBy:'K02'},{id:'return',question:'钥匙最后会交给谁？'}];
 p.story.entities.push({id:'VIEWER',name:'观众',type:'观众'});
 p.story.events.push(
  {id:'K01LINE',sceneId:first.sceneId,order:1.2,title:'阿宁说出门的位置',eventType:'dialogue',
   subjectIds:['A'],subjectStatus:'known',dialogue:{speakerId:'A',text:'门就在前面。'},participants:['A'],
   conditions:[],effects:[],layer:'正文',confidence:'annotated',editTiming:{start:2,duration:3,basis:'cut',alignTo:'K01'}},
  {id:'K01REVEAL',sceneId:first.sceneId,order:1.3,title:'观众看见钥匙上的齿痕',eventType:'audience',
   subjectIds:['VIEWER'],subjectStatus:'known',audience:{entityId:'VIEWER',reveal:'钥匙有特殊的齿痕。'},participants:['VIEWER'],
   conditions:[],effects:[{entityId:'VIEWER',field:'knows:cut',op:'set',value:true}],layer:'正文',confidence:'annotated',
   editTiming:{duration:0,basis:'authored',alignTo:'K01'}}
 );
 p.story.scenes[0].editDuration={seconds:6,basis:'authored'};
 p.view.sceneId=first.sceneId;
 return p;
}

test('三轨用同一时间尺，重叠以最晚时点计，独立揭示不会增加时长',()=>{
 const p=sample();
 assert.deepEqual(E.validate(p),[]);
 const plan=E.planEditTimeline(p),clips=Object.fromEntries(plan.clips.map(c=>[c.type,c]));
 assert.equal(plan.duration,6);
 assert.equal(clips.fact.start,1);
 assert.equal(clips.dialogue.start,2);
 assert.equal(clips.dialogue.duration,3);
 assert.equal(clips.audience.start,1);
 assert.equal(clips.audience.duration,0);
 const replay=E.run(p);
 assert.equal(replay.snapshots.find(s=>s.eventId==='K01REVEAL').after['VIEWER::knows:cut'].value,true);
 assert.equal(replay.snapshots.find(s=>s.eventId==='K01REVEAL').after['A::knows:cut'],undefined);
});

test('同场原句唯一匹配时暂排重叠，手填时码与独立排布优先',()=>{
 const p=sample(),fact=p.story.events[0],line=p.story.events.find(e=>e.id==='K01LINE');
 const original=p.story.sources[0].id;
 fact.anchor={sourceId:original,start:1,end:3,quote:'原句'};
 line.anchor={sourceId:original,start:2,end:2,quote:'原句'};
 const clip=()=>E.planEditTimeline(p).clips.find(c=>c.event.id===line.id);
 line.editTiming={duration:2,basis:'estimate'};
 assert.equal(clip().start,1);
 assert.equal(clip().sourceAligned,true);
 assert.equal(clip().startBasis,'estimate');
 line.editTiming.independent=true;
 assert.equal(clip().start,4);
 delete line.editTiming.independent;
 line.editTiming.start=3;
 assert.equal(clip().start,3);
 delete line.editTiming.start;
 p.story.events.push({...fact,id:'OTHER',order:1.1,openLoops:[]});
 assert.equal(clip().sourceAligned,undefined);
});

test('事实跟随所选台词，排除前一句并随移动或改长重算',()=>{
 const p=sample(),fact=p.story.events[0],line=p.story.events.find(e=>e.id==='K01LINE');
 const reveal=p.story.events.find(e=>e.id==='K01REVEAL');
 reveal.editTiming={start:0,duration:0,basis:'authored'};
 delete p.story.scenes[0].editDuration;
 fact.editTiming={basis:'estimate',dialogueSpan:['K01LINE','REPLY']};
 line.editTiming={start:2,duration:3,basis:'cut'};
 const reply={...line,id:'REPLY',order:1.8,editTiming:{start:6,duration:2,basis:'cut'}};
 p.story.events.push({...line,id:'LEAD',order:1.1,editTiming:{start:0,duration:2,basis:'cut'}},reply);
 assert.deepEqual(E.validate(p),[]);
 const summary=()=>E.planEditTimeline(p).clips.find(c=>c.event.id===fact.id);
 assert.equal(summary().durationBasis,'dialogue');
 assert.equal(summary().start,2);
 assert.equal(summary().duration,6);
 assert.equal(E.planEditTimeline(p).duration,8);
 reply.editTiming.start=7;reply.editTiming.duration=3;
 assert.equal(summary().duration,8);
 assert.equal(E.planEditTimeline(p).duration,10);
 fact.editTiming.dialogueSpan.push('K02');
 assert(E.validate(p).some(message=>message.includes('随时长关联的台词')));
});

test('失效对齐和闭环引用拒绝，并保留多条开环',()=>{
 const p=sample();
 assert.equal(E.queryLoops(p,{status:'open'})[0].id,'return');
 assert.equal(E.queryLoops(p,{event:'K02'})[0].closure.episodeId,'EP02');
 const e=p.story.events.find(e=>e.id==='K01REVEAL');
 e.editTiming.alignTo='K02';
 assert(E.validate(p).some(msg=>msg.includes('同场的事实事件')));
 e.editTiming.alignTo='K01';
 p.story.events.find(e=>e.id==='K02').confidence='candidate';
 assert(E.validate(p).some(msg=>msg.includes('更晚的有效事件')));
 p.story.events.find(e=>e.id==='K02').confidence='annotated';
 p.story.events[0].openLoops[0].closedBy='K01';
 assert(E.validate(p).some(msg=>msg.includes('更晚的有效事件')));
});

test('已登记时长保留，与独立后续事件相隔正好三秒',()=>{
 const p=project();
 p.story.scenes[1].episodeId='EP01';
 p.story.events[0].effects.push({op:'set',entityId:'DOOR',field:'blackSeconds',value:3});
 p.story.events[1].sceneId=p.story.events[0].sceneId;
 const plan=E.planEditTimeline(p);
 assert.equal(plan.clips[1].start-plan.clips[0].start,3);
 assert.equal(plan.clips[0].durationBasis,'recorded');
});

test('同场回切保留呈现顺序，整场预算只计一次',()=>{
 const p=project();
 p.story.scenes[1].episodeId='EP01';
 p.story.scenes[0].editDuration={basis:'authored',seconds:6};
 p.story.events[0].editTiming={basis:'cut',start:0,duration:3};
 p.story.events[1].editTiming={basis:'cut',start:0,duration:2};
 p.story.events.push({...p.story.events[0],id:'AFTER_CUT',order:3,editTiming:{basis:'cut',start:3,duration:1}});
 p.view.sceneId='SC1';p.view.scope='episode';
 const whole=E.planEditTimeline(p);
 assert.deepEqual(whole.segments.map(s=>[s.scene.id,s.start,s.duration]),[['SC1',0,3],['SC2',3,2],['SC1',5,3]]);
 assert.equal(whole.clips.at(-1).start,5);
 p.view.scope='scene';
 const scene=E.planEditTimeline(p);
 assert.equal(scene.duration,6);
 assert.equal(scene.clips.at(-1).start,3);
});

test('CLI 单次写入开环与观众知晓，自动核查和阅读件含跨集双向索引',()=>{
 const dir=fs.mkdtempSync(path.join(root,'tmp','editorial-test-'));
 const env={...process.env,STORY_LIBRARY_FIXTURES:'1',TMPDIR:path.join(root,'tmp'),PYTHONDONTWRITEBYTECODE:'1'};
 const p=sample();
 const input=path.join(dir,'fixture.json'),changes=path.join(dir,'changes.json'),db=path.join(dir,'fixture.sqlite');
 const id=p.projectId+'-EDITORIAL';
 p.projectId=id;
 p.story.events[0].subjectIds=['A'];p.story.events[0].subjectStatus='known';
 p.story.events[1].subjectIds=['B'];p.story.events[1].subjectStatus='known';
 const next=[{id:'door',question:'这把钥匙会打开什么？',closedBy:'K02'}];
 p.story.events[0].openLoops=[];
 function cli(command,...args){
  const result=spawnSync(process.execPath,['tools/continuity.cjs','library',command,'--db',db,...args],{cwd:root,env,encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);return JSON.parse(result.stdout);
 }
 try{
  fs.writeFileSync(input,JSON.stringify(p));
  const prior=cli('import','--file',input,'--reason','隔离测试');
  const request={authorConfirmed:true,reason:'核对开环',evidence:'隔离测试',
   operations:[{op:'event',eventId:'K01',changes:{openLoops:next}},{op:'sceneTiming',sceneId:'SC1',timing:{seconds:7,basis:'authored'}}]};
  assert.equal(M.manage(p,request).story.scenes[0].editDuration.seconds,7);
  fs.writeFileSync(changes,JSON.stringify(request));
  const revision=cli('apply','--id',id,'--changes',changes,'--expected-head',prior.head);
  assert.equal(revision.automaticCalculation.status,'completed');
  assert.equal(revision.changedEvents,1);
  const loop=cli('open-loops','--id',id,'--event','K02','--status','closed').rows[0];
  assert.equal(loop.closure.eventId,'K02');
  assert.equal(cli('events','--id',id,'--type','audience','--scene','SC1').events[0].id,'K01REVEAL');
  assert.equal(cli('timeline','--id',id,'--episode','EP01').duration,7);
  const index=cli('screenplay','--id',id);
  const file=episode=>fs.readFileSync(index.entries.find(entry=>entry.episodeId===episode).path,'utf8');
  assert.match(file('EP01'),/这把钥匙会打开什么？ → EP02 · K02/);
  assert.match(file('EP01'),/钥匙有特殊的齿痕。/);
  assert.match(file('EP01'),/门就在前面。/);
  assert.match(file('EP02'),/兑现开环｜这把钥匙会打开什么？ ← EP01 · K01/);
 } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
