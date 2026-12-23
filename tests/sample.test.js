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
    assert.ok(!['2026-11-26','2026-12-25','2027-01-01'].includes(a.date));
    assert.ok(![0,6].includes(new Date(a.date+'T12:00').getDay()));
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
