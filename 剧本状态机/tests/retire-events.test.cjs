'use strict';
// 作者删除已登记事件（retireEvents）：只删指定集内、无外部引用的事件，可连带删除不再被引用的对象。
const assert=require('node:assert/strict'),{test}=require('node:test');
const E=require('../build/engine.cjs');
const M=require('../build/management.cjs');
const project=()=>E.migrate(require('../samples/two-episodes.json'));
const request=operations=>({authorConfirmed:true,reason:'测试删除',evidence:'自动测试夹具',operations});

function sample(){
 const p=project(),first=p.story.events[0];
 p.story.entities.push({id:'EXTRA',name:'临时路人',type:'人物'});
 p.story.events.push({id:'DROP1',sceneId:first.sceneId,order:first.order+0.1,title:'临时路人说出一句话',eventType:'dialogue',
  subjectIds:['EXTRA'],subjectStatus:'known',dialogue:{speakerId:'EXTRA',text:'借过。'},participants:['EXTRA'],
  conditions:[],effects:[],layer:'正文',confidence:'annotated'});
 p.story.manualFindings.push({id:'REVIEW_DROP',title:'删除段审核',detail:'只引用待删事件',eventIds:['DROP1'],kind:'review',origin:'manual'});
 return p;
}
const episodeOf=(p,id)=>p.story.scenes.find(s=>s.id===p.story.events.find(e=>e.id===id).sceneId).episodeId;

test('删除指定集内事件，连带删除只引用它的审核记录和无引用对象',()=>{
 const p=sample(),ep=episodeOf(p,'DROP1');
 const next=M.manage(p,request([{op:'retireEvents',episodeId:ep,eventIds:['DROP1'],entityIds:['EXTRA']}]));
 assert.equal(next.story.events.some(e=>e.id==='DROP1'),false);
 assert.equal(next.story.manualFindings.some(f=>f.id==='REVIEW_DROP'),false);
 assert.equal(next.story.entities.some(e=>e.id==='EXTRA'),false);
 assert.equal(next.story.events.length,p.story.events.length-1);
});

test('仍被引用、跨集或对象仍在使用时整批拒绝',()=>{
 const p=sample(),ep=episodeOf(p,'DROP1'),other=p.story.events.find(e=>e.id!=='DROP1');
 other.after=[...(other.after||[]),'DROP1'];
 assert.throws(()=>M.manage(p,request([{op:'retireEvents',episodeId:ep,eventIds:['DROP1']}])),/仍被其他内容引用/);
 other.after=other.after.filter(id=>id!=='DROP1');
 assert.throws(()=>M.manage(p,request([{op:'retireEvents',episodeId:'NO_SUCH_EP',eventIds:['DROP1']}])),/属于指定集/);
 assert.throws(()=>M.manage(p,request([{op:'retireEvents',episodeId:ep,eventIds:['DROP1'],entityIds:['A']}])),/仍被引用/);
 assert.throws(()=>M.manage(p,request([{op:'retireEvents',episodeId:ep,eventIds:[]}])),/事件 ID 列表/);
});

test('修改场次只开放标题与时间关系，空值和其他字段拒绝',()=>{
 const p=project(),scene=p.story.scenes[0];
 const next=M.manage(p,request([{op:'updateScene',sceneId:scene.id,changes:{title:'新的场次标题'}}]));
 assert.equal(next.story.scenes[0].title,'新的场次标题');
 assert.equal(next.story.scenes[0].episodeId,scene.episodeId);
 assert.throws(()=>M.manage(p,request([{op:'updateScene',sceneId:scene.id,changes:{episodeId:'EP02'}}])),/修改场次/);
 assert.throws(()=>M.manage(p,request([{op:'updateScene',sceneId:scene.id,changes:{title:' '}}])),/修改场次/);
 assert.throws(()=>M.manage(p,request([{op:'updateScene',sceneId:'NO_SUCH',changes:{title:'x'}}])),/修改场次/);
});
