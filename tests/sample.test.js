'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
require('../app/domain/core');
require('../app/data/sample');
require('../app/data/store');
require('../app/data/files');
require('../app/communications/rules');
require('../app/features/work');
require('../app/features/materials');
const P = globalThis.Pools;

test('Every demo job has a named crew, job roles and individual owners for all steps and visits',()=>{
  const s=P.resetData();
  assert.equal(new Set(s.people.map(p=>p.email)).size,s.people.length);
  assert.equal(new Set(s.people.map(p=>p.phone)).size,s.people.length);
  for(const p of s.people){
    assert.ok(P.isCrewMember(p)&&p.lastCrewRole);
    assert.match(p.email,/@example\.com$/);
    assert.match(p.phone,/^\(919\) 555-01\d\d$/);
    assert.ok(s.jobs.every(j=>j.phone!==p.phone&&j.email!==p.email));
  }
  for(const j of s.jobs){
    assert.ok(j.memberIds.length>=2&&j.leadId===j.memberIds[0]);
    assert.equal(new Set(j.memberIds).size,j.memberIds.length);
    assert.deepEqual(new Set(Object.keys(j.memberRoles)),new Set(j.memberIds));
    for(const id of j.memberIds){
      assert.ok(P.crewMember(id,s)&&j.memberRoles[id]);
      assert.ok(j.tasks.some(t=>t.ownerId===id&&P.committed(t,s)));
    }
    for(const t of j.tasks){
      assert.ok(j.memberIds.includes(t.ownerId));
      assert.equal(t.who,P.crewMember(t.ownerId,s).name);
    }
    for(const a of s.appts.filter(a=>a.jobId===j.id)){
      assert.ok(j.memberIds.includes(a.crewId));
      assert.deepEqual(P.conflicts(a,s),[]);
    }
  }
  assert.deepEqual(P.fillSampleAssignments(s),[]);
});

test('Filling an older demo only completes missing assignments on unchanged examples',()=>{
  const s=P.resetData();
  const oak=s.jobs.find(j=>j.number===2429);
  const [dig,plumbing,pavers,school]=oak.tasks.slice(2);
  const expected=dig.ownerId;
  oak.memberIds=[oak.leadId];
  oak.memberRoles={[oak.leadId]:''};
  delete P.crewMember(expected,s).lastCrewRole;
  for(const task of [dig,plumbing,pavers])Object.assign(task,{ownerId:'',who:''});
  plumbing.description='Custom scope';
  pavers.quoteId=s.quotes.find(q=>q.status==='sent').id;
  Object.assign(school,{ownerId:expected,who:P.crewMember(expected,s).name});
  const original=structuredClone(oak.tasks.slice(3));
  const unrelated=s.jobs[0];
  unrelated.client='Another customer';
  delete unrelated.memberRoles;
  const untouched=structuredClone(unrelated);
  const before=structuredClone(s.appts);
  assert.ok(P.fillSampleAssignments(s).some(c=>c.address===oak.address));
  assert.equal(P.crewMember(expected,s).lastCrewRole,'Equipment operator');
  assert.equal(oak.memberRoles[oak.leadId],'');
  assert.equal(oak.memberRoles[expected],'Equipment operator');
  assert.equal(dig.ownerId,expected);
  assert.equal(dig.who,'Casey Morgan');
  assert.deepEqual(oak.tasks.slice(3),original);
  assert.deepEqual(unrelated,untouched);
  assert.deepEqual(s.appts,before);
  assert.deepEqual(P.fillSampleAssignments(s),[]);
  Object.assign(dig,{ownerId:'',who:''});
  oak.history.push({label:'Assignment updated · '+dig.title});
  assert.deepEqual(P.fillSampleAssignments(s),[]);
  assert.equal(dig.ownerId,'');
});

test('Sample assignments can restore a missing person but skip ambiguous names and duplicate jobs',()=>{
  const s=P.resetData();
  const only=s.jobs.find(j=>j.number===2429);
  const lead=P.crewMember(only.leadId,s);
  s.jobs=[only];
  s.people=[lead,{...lead,id:P.uid()}];
  only.memberIds=[];
  only.leadId='';
  delete only.memberRoles;
  for(const task of only.tasks)Object.assign(task,{ownerId:'',who:''});
  s.jobs.push({...only,id:P.uid()});
  assert.deepEqual(P.fillSampleAssignments(s),[]);
  s.jobs.pop();
  P.fillSampleAssignments(s);
  assert.equal(only.leadId,'');
  assert.equal(only.memberIds.length,3);
  assert.equal(s.people.filter(p=>p.name==='Casey Morgan').length,1);
  assert.ok(only.tasks.find(t=>t.who==='Casey Morgan').ownerId);
  assert.deepEqual(P.fillSampleAssignments(s),[]);
});

test('demo visits, assignments and delivery dates agree across the winter holidays', t => {
  t.mock.timers.enable({apis:['Date'],now:new Date(2026,11,23,6).getTime()});
  const s = P.resetData();
  const today = P.ymd();
  const stops = new Set();
  for (const a of s.appts) {
    const j = s.jobs.find(j => j.id===a.jobId);
    assert.ok(j.memberIds.includes(a.crewId));
    const slot = [a.crewId,a.date,a.time].join('/');
    assert.ok(!stops.has(slot),slot);
    stops.add(slot);
    if (a.taskId) assert.equal(j.tasks.find(t => t.id===a.taskId).ownerId,a.crewId);
    if(!a.dispatchKey){
      assert.ok(!['2026-11-26','2026-12-25','2027-01-01'].includes(a.date));
      assert.ok(![0,6].includes(new Date(a.date+'T12:00').getDay()));
    }
  }
  for (const j of s.jobs) {
    assert.match(j.email,/@example\.com$/);
    assert.match(j.phone,/555-01\d\d$/);
    for (const t of j.tasks) {
      if (t.status==='done') assert.ok(t.createdAt<=t.doneAt && t.doneAt<Date.now());
      else assert.ok(!t.doneAt);
    }
  }
  for (const m of s.materials) {
    if (m.deliveryDate) assert.ok(m.deliveryDate<=m.needBy);
    if (m.status==='delivered') assert.ok(m.deliveredAt<Date.now() && m.orderedAt<=m.deliveredAt);
    if (m.status==='ordered') assert.ok(!m.deliveryDate || m.deliveryDate>=today);
  }
  const tile = s.materials.find(m => m.name==='Glass waterline tile');
  const visit = s.appts.find(a => a.taskId===tile.taskId);
  assert.equal(visit.date,tile.deliveryDate);
  assert.equal(visit.date,'2026-12-24');
  const sms = s.log.find(m => m.kind==='text' && m.jobId===tile.jobId);
  assert.ok(sms.body.includes(P.date(visit.date)));
  assert.equal(sms.to,s.jobs.find(j => j.id===tile.jobId).phone);
});

test('Dispatch has at least three timed job stops every day for nine weeks, including weekends',t=>{
  t.mock.timers.enable({apis:['Date'],now:new Date(2026,11,30,9).getTime()});
  const s=P.resetData();
  const rounds=s.appts.filter(a=>a.dispatchKey);
  assert.equal(new Set(rounds.map(a=>a.dispatchKey)).size,rounds.length);
  assert.equal(new Set(rounds.map(a=>a.jobId)).size,7);
  for(let d=0;d<63;d++){
    const day=P.dayOffset(d);
    const stops=s.appts.filter(a=>a.jobId&&a.date===day&&a.time&&!a.outcome&&P.committed(a,s));
    assert.ok(stops.length>=3,day);
    assert.equal(stops.filter(a=>a.dispatchKey).length,Math.max(0,3-stops.filter(a=>!a.dispatchKey).length),day);
  }
  for(const a of rounds){
    const j=s.jobs.find(j=>j.id===a.jobId);
    assert.ok(!j.archived&&j.memberIds.includes(a.crewId)&&P.crewMember(a.crewId,s));
    assert.ok(a.internal&&a.time&&a.duration>0&&!a.taskId);
    assert.ok(!P.publicVisits(j,s).includes(a));
    assert.deepEqual(P.conflicts(a,s),[]);
  }
  assert.deepEqual(P.sampleDispatch(s),[]);
});

test('The original four-project demo gets named stops for nine weeks and keeps all existing bookings',t=>{
  t.mock.timers.enable({apis:['Date'],now:new Date(2026,11,30,9).getTime()});
  const s=P.migrate(require('./fixtures/v4-backup.json'));
  const original=structuredClone(s.appts);
  const unrelated=structuredClone(s);
  unrelated.jobs[0].client='Another customer';
  assert.equal(P.extendSampleDispatch(unrelated),0);
  assert.deepEqual(unrelated.appts,original);
  assert.ok(P.extendSampleDispatch(s)>0);
  P.validate(s);
  assert.deepEqual(s.appts.slice(0,original.length),original);
  for(const a of s.appts.filter(a=>a.dispatchKey)){
    const job=s.jobs.find(j=>j.id===a.jobId);
    assert.ok(!job.archived&&a.internal&&job.memberIds.includes(a.crewId)&&P.crewMember(a.crewId,s));
    assert.deepEqual(P.conflicts(a,s),[]);
  }
  for(let d=0;d<63;d++){
    const day=P.dayOffset(d);
    assert.ok(s.appts.filter(a=>a.date===day&&a.time&&!a.outcome&&s.jobs.some(j=>!j.archived&&j.id===a.jobId)).length>=3,day);
  }
  assert.equal(P.extendSampleDispatch(s),0);
});

test('New days extend Dispatch without replacing deleted stops or changing a rescheduled stop',t=>{
  t.mock.timers.enable({apis:['Date'],now:new Date(2027,1,8,9).getTime()});
  const s=P.resetData();
  delete s.demoDispatchThrough;
  const [removed,moved]=s.appts.filter(a=>a.dispatchKey&&a.date===P.dayOffset(5));
  s.appts=s.appts.filter(a=>a!==removed);
  moved.date=P.dayOffset(74);
  t.mock.timers.tick(86400000);
  assert.equal(P.extendSampleDispatch(s),3);
  assert.equal(s.appts.filter(a=>a.date===P.dayOffset(62)&&a.dispatchKey).length,3);
  assert.ok(!s.appts.some(a=>a.dispatchKey===removed.dispatchKey));
  assert.deepEqual(s.appts.filter(a=>a.dispatchKey===moved.dispatchKey),[moved]);
});

test('Dispatch samples respect existing bookings and only match known demo jobs and owners',t=>{
  t.mock.timers.enable({apis:['Date'],now:new Date(2027,0,9,9).getTime()});
  const s=P.resetData();
  s.appts=s.appts.filter(a=>!a.time);
  const [maple,bramble,lark]=s.jobs;
  maple.email='another@example.com';
  bramble.memberIds=[];
  lark.archived=true;
  const first=P.sampleDispatch(s)[0];
  s.appts.push({id:P.uid(),jobId:'',internal:true,date:first.date,time:'07:00',duration:180,
    title:'Office training',crewId:first.crewId});
  const before=structuredClone(s);
  const extra=P.sampleDispatch(s);
  assert.deepEqual(s,before);
  assert.equal(extra.filter(a=>a.date===P.ymd()).length,3);
  assert.ok(extra.every(a=>![maple.id,bramble.id,lark.id].includes(a.jobId)));
  s.appts.push(...extra);
  for(const a of extra)assert.deepEqual(P.conflicts(a,s),[]);
  extra[0].date=P.dayOffset(80);
  assert.ok(P.sampleDispatch(s).every(a=>a.dispatchKey!==extra[0].dispatchKey));
  for(const j of s.jobs)j.client='Different customer';
  assert.deepEqual(P.sampleDispatch(s),[]);
});

test('office queues include actionable work, with private notes held out of customer updates', () => {
  const s = P.resetData();
  assert.equal(s.jobs.filter(j => P.waiting(j,s).length).length,2);
  assert.equal(s.quotes.filter(q => q.answeredAt && !q.ackAt).length,1);
  assert.equal(s.outbox.length,0);
  const pending = s.updates.filter(u => !u.sentAt);
  assert.equal(pending.length,1);
  assert.ok(!s.publications.some(p => p.submissionId===pending[0].id));
  for (const post of s.publications) {
    const src = s.updates.find(u => u.id===post.submissionId);
    const job = s.jobs.find(j => j.id===post.jobId);
    assert.ok(src.at<post.at && post.at<=post.seenAt);
    assert.ok(P.visibleTasks(job,s).some(t => t.id===post.taskId));
    assert.notEqual(post.text,src.text);
  }
});

test('warranty searches find the installed product even after reopen and a live inventory change', async () => {
  const initial = P.resetData({theme:'dark'});
  const s = await P.stageRestore(await P.createBackup(initial));
  assert.deepEqual(s,initial);
  Object.assign(P,{state:s,role:'admin'});
  const archived = s.jobs.filter(j => j.archived);
  assert.equal(archived.length,2);
  for (const j of archived) {
    assert.ok(j.handoverAt && j.handoverAt<=j.closedAt);
    assert.equal(P.progress(j,true,s).pct,100);
    const products = j.closeouts[0].products;
    assert.ok(products.length);
    j.archived=false;
    for (const p of products) {
      const live = s.materials.find(m => m.id===p.id);
      const key = p.serial || p.lot;
      assert.ok(key && p.installedProduct && p.installedDate);
      live.serial=live.lot='';
      assert.ok(P.work.searchText(j).toLowerCase().includes(key.toLowerCase()));
    }
  }
});
