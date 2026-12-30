const {test} = require('node:test');
const assert = require('node:assert/strict');
require('../app/domain/core.js');
require('../app/data/sample.js');
require('../app/data/store.js');
require('../app/data/files.js');
require('../app/data/imports.js');
require('../app/communications/rules.js');
const P = globalThis.Pools;
// Exported from the v4 page using the sample JPEG as an upload and a quote attachment.
const legacy = require('./fixtures/v4-backup.json');

function local() {
  const data = new Map();
  return {data, getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value)};
}
function fileStore() {
  const data = new Map();
  return {
    data, get: async key => data.get(key),
    addAll: async entries => {
      for (const [id, entry] of entries) {
        assert.ok(!data.has(id));
        data.set(id,entry);
      }
    }
  };
}

test('new demo, blank portal and existing empty database remain distinct', () => {
  const storage = local();
  assert.equal(P.load({storage,readOnly:true}).jobs.length, 0);
  assert.equal(storage.data.size, 0);
  const fresh = P.load({storage});
  assert.equal(fresh.settings.company, 'Patriot Pools');
  assert.equal(fresh.revision,1);
  assert.deepEqual(fresh.board.jobIds,[0,2,3,1].map(i=>fresh.jobs[i].id));
  assert.equal(fresh.appts.filter(a => !a.sampleKey && a.date===P.ymd()).length,3);
  assert.equal(fresh.appts.find(a => a.title==='Tile drop-off').taskId,fresh.jobs[0].tasks.find(t => t.title==='Drop off tile').id);
  assert.equal(P.progress(fresh.jobs[0],true,fresh).total,13);
  assert.deepEqual(P.load({storage}),fresh);
  const existing = local();
  existing.setItem(P.LEGACY_KEY,JSON.stringify({jobs:[],settings:{company:'Empty'}}));
  assert.equal(P.load({storage:existing}).jobs.length,0);
});

test('The sample calendar fills eight rolling work weeks plus January and February 2027', t=>{
  // The rolling schedule ends in December, so the 2027 dates stand on their own.
  t.mock.timers.enable({apis:['Date'],now:new Date(2026,11,1,9).getTime()});
  const s=P.resetData();
  const visits=s.appts.filter(a=>a.sampleKey);
  assert.equal(new Set(visits.map(a=>a.sampleKey)).size,visits.length);
  assert.equal(new Set(visits.map(a=>a.jobId)).size,7);
  const rolling=visits.filter(a=>a.date<'2027-01-01');
  assert.equal(rolling.length,46);
  assert.equal(new Set(rolling.map(a=>a.date)).size,40);
  const winter=visits.filter(a=>a.date>='2027-01-01');
  assert.equal(winter.length,36);
  for(let week=0;week<8;week++){
    const monday=P.dayOffset(7*week,'2027-01-04');
    const friday=P.dayOffset(4,monday);
    const stops=winter.filter(a=>a.date>=monday&&a.date<=friday);
    assert.equal(stops.length,week<4?4:5,monday);
    assert.ok(new Set(stops.map(a=>a.date)).size>=4,monday);
  }
  assert.equal(s.appts.filter(a=>a.date===P.ymd()).length,3);
  for(const a of visits){
    const job=s.jobs.find(j=>j.id===a.jobId);
    assert.ok(!job.archived&&job.memberIds.includes(a.crewId));
    assert.ok(a.duration>0&&a.internal);
    assert.ok(![0,6].includes(new Date(a.date+'T12:00').getDay()));
    assert.ok(!['2026-12-25','2027-01-01'].includes(a.date));
    assert.equal(a.outcome==='Visited',a.date<P.ymd());
    assert.deepEqual(P.conflicts(a,s),[]);
    assert.ok(!P.publicVisits(job,s).includes(a));
  }
});

test('Fixed appointments keep their dates as rolling visits move through winter', t=>{
  t.mock.timers.enable({apis:['Date'],now:new Date(2026,11,1,9).getTime()});
  const fixed=P.resetData().appts.filter(a=>a.sampleKey&&a.date>='2027-01-01');
  for(const day of ['2026-12-30','2027-01-04','2027-02-16','2027-03-31']){
    t.mock.timers.setTime(new Date(day+'T09:00').getTime());
    const s=P.resetData();
    const samples=new Map(s.appts.filter(a=>a.sampleKey).map(a=>[a.sampleKey,a]));
    for(const expected of fixed){
      const a=samples.get(expected.sampleKey);
      assert.equal(a.date,expected.date);
      assert.equal(a.outcome==='Visited',a.date<day);
      assert.deepEqual(P.conflicts(a,s),[],a.title);
    }
  }
});

test('Sample previews keep stable keys and only match known demo projects and crew', t=>{
  t.mock.timers.enable({apis:['Date'],now:new Date(2026,11,30,9).getTime()});
  const s=P.resetData(), rows=s.appts.filter(a=>a.sampleKey);
  t.mock.timers.tick(86400000);
  const preview=P.sampleCalendar(s);
  assert.deepEqual(preview.map(v=>[v.sampleKey,v.jobId,v.crewId]),rows.map(v=>[v.sampleKey,v.jobId,v.crewId]));
  const first=rows[0], unrelated=structuredClone(s);
  unrelated.jobs.find(j=>j.id===first.jobId).client='Another customer';
  const reassigned=structuredClone(s);
  reassigned.people.find(p=>p.id===first.crewId).name='Another person';
  for(const workspace of [unrelated,reassigned,{jobs:[],people:[]}]){
    const before=structuredClone(workspace);
    const a=P.sampleCalendar(workspace).find(v=>v.sampleKey===first.sampleKey);
    assert.ok(a.internal&&!a.jobId&&!a.crewId&&!a.taskId);
    assert.match(a.title,/^Sample/);
    assert.deepEqual(workspace,before);
  }
});

test('legacy IDs, dates, assignments, approvals, archives, quantities and unread replies survive repeat migration', () => {
  const storage = local();
  const {files,...raw} = legacy;
  storage.setItem(P.LEGACY_KEY, JSON.stringify(raw));
  const s = P.load({storage});
  assert.equal(storage.getItem(P.LEGACY_KEY),JSON.stringify(raw));
  assert.deepEqual(P.migrate(s),s);
  assert.deepEqual(P.load({storage}),s);
  assert.deepEqual(s.jobs.map(j => j.id),legacy.jobs.map(j => j.id));
  assert.equal(s.jobs[1].archived,true);
  assert.equal(s.contacts.length,s.jobs.length);
  assert.ok(!s.settings.persona);
  assert.equal(s.settings.company,legacy.settings.company);
  assert.equal(s.jobs[0].tasks[4].doneAt,legacy.jobs[0].tasks[4].doneAt);
  assert.ok(s.people.find(p => p.id===s.jobs[0].tasks[4].ownerId));
  assert.ok(s.materials.some(m => m.qty==='18 panels + gate'));
  assert.equal(s.quotes[1].status,'sent');
  assert.equal(s.quotes[1].cents,235000);
  assert.equal(s.quotes[0].answeredAt,undefined);
  assert.equal(s.publications.length,legacy.updates.filter(u=>u.sentAt).length);
  assert.ok(s.publications.find(u => u.taskId === s.jobs[0].tasks[4].id));
  assert.equal(P.waiting(s.jobs[0],s).length,1);
  assert.deepEqual(s.outbox,[]);
});

test('orphaned legacy appointments are detached for review and publications cannot reuse a private submission from another job', () => {
  const input = structuredClone(legacy);
  input.appts[0].taskId = input.jobs[1].tasks[0].id;
  input.appts[0].internal = false;
  const s = P.migrate(input);
  assert.equal(s.appts[0].taskId,'');
  assert.equal(s.appts[0].previousTaskId,input.appts[0].taskId);
  assert.equal(s.appts[0].needsReview,true);
  assert.equal(s.appts[0].internal,true);
  assert.ok(!P.publicVisits(s.jobs[0],s).some(a => a.id === input.appts[0].id));
  assert.ok(P.publicVisits(s.jobs[0],s).some(a => a.id === input.appts[3].id));
  const earlyV5 = structuredClone(s);
  delete earlyV5.appts[0].internal;
  assert.equal(P.migrate(earlyV5).appts[0].internal,true);
  Object.assign(earlyV5.appts[0], {internal:false,needsReview:false});
  assert.equal(P.migrate(earlyV5).appts[0].internal,false);
  s.publications[0].submissionId = s.updates.find(u => u.jobId!==s.publications[0].jobId).id;
  assert.throws(() => P.migrate(s),/original submission/);
});

test('legacy closeouts and earlier v5 records normalize missing arrays without inventing product history', () => {
  for (const source of [structuredClone(legacy),P.resetData()]) {
    const job = source.jobs[0];
    delete job.history;
    delete job.notesList;
    job.closeouts = [{archived:true,at:123},{archived:false,at:456,products:[{name:'Glass tile',serial:'A12'}]}];
    const migrated = P.migrate(source);
    assert.deepEqual(migrated.jobs[0].history,[]);
    assert.deepEqual(migrated.jobs[0].notesList,[]);
    assert.deepEqual(migrated.jobs[0].closeouts[0].products,[]);
    assert.deepEqual(migrated.jobs[0].closeouts[1],job.closeouts[1]);
    assert.equal(job.closeouts[0].products,undefined);
    assert.deepEqual(P.migrate(migrated),migrated);
  }
});

test('invalid closeout and history entries cannot overwrite the current snapshot', () => {
  const storage = local(), s = P.load({storage});
  const before = storage.getItem(P.KEY);
  for (const invalid of [{},[null],[{archived:true,at:123}],[{products:{}}],[{products:[null]}],[{products:[{}]}]]) {
    s.jobs[0].closeouts = invalid;
    assert.throws(() => P.validate(s),/closeout/);
    assert.throws(() => P.persist(s,s.revision,storage),/closeout/);
  }
  s.jobs[0].closeouts = [];
  for (const entry of [{at:123},{label:42},{label:''},null]) {
    s.jobs[0].history = [entry];
    assert.throws(() => P.migrate(s),/history label/);
    assert.throws(() => P.persist(s,s.revision,storage),/history label/);
  }
  assert.equal(storage.getItem(P.KEY),before);
});

test('stale writes, storage quota, malformed records and unknown versions leave the saved snapshot intact', () => {
  const storage = local();
  const s = P.load({storage});
  const before = storage.getItem(P.KEY);
  assert.throws(() => P.persist(s,0,storage),/another tab/);
  assert.throws(() => P.persist(s,1,{...storage,setItem(){throw Error('quota');}}),/storage/);
  assert.equal(s.revision,1);
  const broken = structuredClone(s);
  broken.appts[0].taskId = s.jobs[1].tasks[0].id;
  assert.throws(() => P.persist(broken,1,storage), /unrelated step/);
  assert.throws(() => P.migrate({...s, schemaVersion:6}), /newer/);
  assert.throws(() => P.migrate({...s, jobs:[s.jobs[0],s.jobs[0]]}), /duplicate/);
  assert.equal(storage.getItem(P.KEY),before);
});

test('restore a damaged v5 only if unchanged and preserve its original bytes', () => {
  const storage = local();
  storage.setItem(P.KEY,'{invalid');
  assert.throws(() => P.load({storage}),/could not be read/);
  storage.setItem(P.KEY,'new data');
  assert.throws(() => P.restoreDamaged(P.resetData(),storage),/changed/);
  assert.equal(storage.getItem(P.KEY),'new data');
  assert.throws(() => P.load({storage}),/could not be read/);
  P.persist(P.resetData(),null,storage);
  assert.ok([...storage.data.values()].includes('new data'));
  assert.equal(P.load({storage}).jobs.length,9);
});

test('Restore retains board order and approval receipts, holding queued progress summaries for review',async()=>{
  const s=P.resetData(), [first,second]=s.jobs;
  s.board.jobIds=[second.id,first.id];
  first.displayLabel='Sea Glass';
  s.settings.theme='dark';
  const q=s.quotes.find(q=>q.status==='sent'&&q.jobId===first.id);
  P.comm.decide(s,first.id,q.id,true,'',first.id);
  const t=first.tasks.find(t=>!t.internal&&t.status==='done');
  P.queueMilestones(s,first,t);
  assert.equal(s.outbox[0].status,'queued');
  const restored=await P.stageRestore(await P.createBackup(s,fileStore()),fileStore());
  assert.deepEqual(restored.board,s.board);
  assert.equal(restored.jobs[0].displayLabel,'Sea Glass');
  assert.equal(restored.settings.theme,'dark');
  assert.equal(P.resetData(restored.settings).settings.theme,'dark');
  assert.deepEqual(restored.quotes,s.quotes);
  assert.deepEqual(restored.dms,s.dms);
  assert.deepEqual(restored.publications,s.publications);
  assert.equal(restored.outbox[0].status,'held');
  assert.equal(s.outbox[0].status,'queued');
  assert.equal(restored.outbox[0].key,s.outbox[0].key);
});

test('attachment round trip remaps uploads and thumbnails together, preserves bundled assets and retained backups', async () => {
  const storage = fileStore();
  const first = await P.stageRestore(legacy,storage);
  const oldPhoto = first.updates.at(-1).photos[0];
  assert.ok(!Object.hasOwn(legacy.files,oldPhoto));
  assert.ok(storage.data.has(oldPhoto+':t'));
  assert.ok(storage.data.has(first.quotes[1].fileId));
  first.jobs[0].history.push({id:'historic',label:'Site photo',photos:[oldPhoto]});
  const copy = await P.createBackup(first,storage);
  assert.equal(Object.keys(copy.files).length,3);
  assert.equal(copy.files[oldPhoto].data,legacy.files[legacy.updates.at(-1).photos[0]].data);
  const second = await P.stageRestore(copy,storage);
  assert.notEqual(second.updates.at(-1).photos[0],oldPhoto);
  assert.equal(second.jobs[0].history.at(-1).photos[0],second.updates.at(-1).photos[0]);
  assert.equal(second.publications[0].photos[0],'asset:concrete-pad.jpg');
  assert.equal(await P.fileUrl('asset:concrete-pad.jpg:t'),'sample/concrete-pad.thumb.jpg');
  assert.equal(storage.data.size,6);
  storage.data.delete(oldPhoto+':t');
  await assert.rejects(P.createBackup(first,storage),/Missing attachment/);
});

test('incomplete import, broken file, failed staging and failed verification cannot activate a partial backup', async () => {
  const files = fileStore();
  const copy = structuredClone(legacy);
  const photo = copy.updates.at(-1).photos[0];
  delete copy.files[photo+':t'];
  await assert.rejects(P.stageRestore(copy,files),/missing attachment/);
  copy.files[photo].data = 'data:image/jpeg;base64,???';
  await assert.rejects(P.stageRestore(copy,files),/Could not read attachment/);
  assert.equal(files.data.size,0);
  await assert.rejects(P.stageRestore(legacy,{addAll(){throw Error('storage full');}}),/storage full/);
  await assert.rejects(P.stageRestore(legacy,{...files,addAll(){}}),/verification failed/);
});

test('shared import preview matches whole statuses, handles blank addresses, skips ambiguous rows and leaves source alone', () => {
  const s = P.resetData(), before = structuredClone(s);
  const sheet = P.readSheet('Address\tStep\tCrew\tStatus\n1 Test Way\tDig\tA\tIncomplete\n\tPlumb\tB\tComplete\n\tPlumb\tA\tDone\n\tFill\tA\tAlmost done','jobs');
  const {next,changes,count} = P.planImport(s,sheet);
  assert.equal(count,2);
  assert.equal(changes.filter(x => x.skip).length,2);
  assert.deepEqual(s,before);
  assert.equal(next.jobs.length,s.jobs.length+1);
  assert.equal(next.jobs.at(-1).address,'1 Test Way');
  assert.deepEqual(next.jobs.at(-1).tasks.map(t=>t.status),['todo','done']);
  assert.ok(next.jobs.at(-1).tasks.every(t=>t.ownerId));
  assert.deepEqual(next.outbox,[]);
  assert.ok(P.validate(next));
  next.jobs[0].address = '1 Test Way';
  assert.match(P.planImport(next,sheet).changes[0].reason,/Multiple jobs/);
});

test('contact import reads mapped CSV and adds no jobs, exports updated fields and escapes formulas', () => {
  const s = P.resetData();
  const sheet = P.readSheet('\uFEFFLast,First,Phone,Address,Notes\r\nSmith,Pat,555,"Here, NC","Line 1\nLine 2"','customers');
  const {next,count} = P.planImport(s,sheet);
  assert.equal(count,1);
  assert.equal(next.contacts.at(-1).client,'Pat Smith');
  assert.equal(next.contacts.at(-1).notes,'Line 1\nLine 2');
  assert.deepEqual(next.jobs,s.jobs);
  assert.equal(P.planImport(next,sheet).next.contacts.length,next.contacts.length);
  assert.equal(P.parseTable(P.csvText([['=formula','A, B','He said "hi"']]))[0][0],"'=formula");
  assert.ok(P.csvRows(next,'materials')[0].includes('Serial'));
  assert.equal(P.csvRows(next,'quotes')[2][3],'2350.00');
  assert.throws(()=>P.parseTable('"unfinished'),/incomplete/);
});

test('Roster additions use individual names and reuse existing people across imports', () => {
  const s=P.resetData(), count=s.people.length;
  const person=P.addMember(s.people,'  Róisín   O’Keefe ');
  assert.equal(person.name,'Róisín O’Keefe');
  assert.equal(person.type,'person');
  assert.equal(P.addMember(s.people,'RÓISÍN O’Keefe'),person);
  for(const value of ['  ','In-house crew','555-555-0199','test@example.com'])assert.throws(()=>P.addMember(s.people,value));
  assert.equal(s.people.length,count+1);
  const team={id:P.uid(),type:'crew',name:'Original group'};
  s.people.push(team);
  const sheet=P.readSheet('Address\tStep\tAssigned to\n100 Test Lane\tDig\tróisín  o’keefe\n100 Test Lane\tTile\tOriginal group','jobs');
  const {next,count:rows}=P.planImport(s,sheet);
  assert.equal(rows,1);
  assert.equal(next.jobs.at(-1).tasks[0].ownerId,person.id);
  assert.equal(next.people.length,s.people.length);
  assert.equal(P.crewMember(team.id,next),undefined);
});

test('explicitly confirmed import follows a task reassignment without overwriting a separate appointment owner', () => {
  const state = P.resetData();
  const job = state.jobs[2], task = job.tasks.find(t => t.title==='Backfill trenches');
  const linked = state.appts.find(a => a.taskId===task.id);
  const other = state.people.find(p => p.id !== task.ownerId);
  state.appts.push({...linked,id:'independent',crewId:other.id});
  const sheet = P.readSheet(job.address+'\t'+task.title+'\tJamie   Cole\tComplete','jobs');
  const {next} = P.planImport(state,sheet);
  const assigned = next.people.find(p => p.name==='Jamie Cole');
  assert.ok(P.isCrewMember(assigned));
  assert.equal(next.appts.find(a => a.id===linked.id).crewId,assigned.id);
  assert.equal(next.appts.find(a => a.id==='independent').crewId,other.id);
  assert.deepEqual(next.outbox,[]);
  assert.ok(P.validate(next));
});
