'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../app/domain/core');
require('../app/data/sample');
require('../app/data/store');
require('../app/communications/rules');
require('../app/communications/messages');
const P=globalThis.Pools;
function start(){
  const s=P.resetData();
  Object.assign(P,{state:s,role:'admin'});
  return s;
}
test('past starts stay on the schedule but cannot be sent as the next visit',t=>{
  t.mock.timers.enable({apis:['Date'],now:new Date(2026,11,23,14).getTime()});
  const s=start(),j=s.jobs[1], cove=s.jobs[6];
  assert.equal(P.publicSchedule(cove)[0].time,'08:30');
  assert.ok(P.publicVisits(j).some(v=>v.date===P.ymd()&&v.time==='09:00'));
  for(const a of [P.comm.summary(s,j),P.comm.template(s,j,'remind','text').body]){
    assert.doesNotMatch(a,/Fence layout walk-through/);
    assert.match(a,/Set fence posts/);
  }
  assert.ok(!P.comm.template(s,j,'progress','text').body.includes('Completed:'));
  P.publicSchedule(j)[0].outcome='Cancelled';
  assert.doesNotMatch(P.comm.summary(s,j),/Set fence posts/);
});
test('overlaps include implicit step ownership and duration, excluding adjacent slots and cancellations',()=>{
  const s=start(),a=s.appts.find(a=>a.title==='Tile drop-off');
  a.duration=90;
  const b={...a,id:P.uid(),time:'09:29',crewId:''};
  assert.deepEqual(P.conflicts(b,s),[a]);
  b.time='09:30';
  assert.deepEqual(P.conflicts(b,s),[]);
  b.time=a.time;a.outcome='Cancelled';
  assert.deepEqual(P.conflicts(b,s),[]);
});
test('inspection holds, approval holds, missing quantities and late orders remain distinct',()=>{
  const s=start(), j=s.jobs[0], ridge=s.jobs[3];
  assert.equal(P.readiness(ridge,ridge.tasks.find(t=>t.title==='Shoot pool shell'))[0],'Blocked');
  const drop=P.progress(j).next;
  const a=s.appts.find(a=>a.taskId===drop.id);
  const tile=s.materials.find(m=>m.taskId===drop.id);
  assert.equal(P.readiness(j,drop,a)[0],'Delivery due');
  tile.deliveryDate=P.dayOffset(1,a.date);
  assert.equal(P.readiness(j,drop,a)[0],'At risk');
  assert.ok(!P.completeQty({qty:'12'}));
  assert.ok(P.completeQty({qty:'12',unit:'boxes'}));
  assert.ok(P.completeQty({qty:'18 panels + gate'}));
  assert.ok(!P.completeQty({qty:'0',unit:'boxes'}));
  const lights=s.materials.find(m=>m.name==='LED waterfall lights');
  assert.ok(!P.committed(lights));
  const t=j.tasks.find(t=>t.id===lights.taskId);
  drop.status='done';
  assert.equal(P.readiness(j,t)[0],'Ready');
  P.comm.decide(s,j.id,lights.quoteId,true,'',j.id);
  assert.equal(P.readiness(j,t)[0],'At risk');
  assert.equal(s.quotes[1].taskId,t.id);
  assert.ok(s.quotes[1].reviewSchedule);
  assert.ok(s.appts.find(a=>a.taskId===t.id).needsReview);
  assert.equal(P.validate(s),s);
});
test('backup validation rejects cycles and dangling prerequisites',()=>{
  const s=start(),t=s.jobs[0].tasks[0];
  t.dependsOn=t.id;
  assert.throws(()=>P.migrate(s),/prerequisite/);
  t.dependsOn=s.jobs[1].tasks[0].id;
  assert.throws(()=>P.migrate(s),/prerequisite/);
});
