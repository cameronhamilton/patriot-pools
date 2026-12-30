const {test} = require('node:test');
const assert = require('node:assert/strict');
require('../app/domain/core');
require('../app/data/sample');
require('../app/data/store');
require('../app/communications/rules');
require('../app/features/work');
require('../app/features/schedule');
require('../app/features/materials');
require('../app/features/crew');
const P = globalThis.Pools, W = P.work;
function setup() {
  Object.assign(P,{state:P.resetData(),role:'admin',actor:'',route:['jobs']});
  return P.state;
}

test('One hundred summaries have no hidden task controls and a job without steps is not complete', () => {
  const s = setup();
  while (s.jobs.filter(j=>!j.archived).length<100) {
    const j = {id:P.uid(),address:'Example '+s.jobs.length,tasks:Array.from({length:14},()=>({id:P.uid(),title:'Site prep',status:'todo'}))};
    s.jobs.push(P.initJob(j,s));
  }
  s.jobs.at(-1).tasks = [];
  const html = P.jobsPage();
  assert.equal((html.match(/wk-job-link/g)||[]).length,100);
  assert.ok(!html.includes('data-work-step'));
  assert.match(html,/No steps yet/);
});

test('Scheduled start and proposal are independent. Review reminders are scoped to the edited job.', () => {
  const s = setup(), [j,other] = s.jobs;
  j.proposedStart = '2029-06-03';
  j.proposedEnd = '2029-06-14';
  W.confirmStart(s,j,'2029-06-06');
  const first = j.startApptId, count = s.appts.length;
  W.confirmStart(s,j,'2029-06-08');
  assert.equal(s.appts.length,count);
  assert.equal(j.startApptId,first);
  assert.equal(W.start(j).date,'2029-06-08');
  assert.equal(j.proposedStart,'2029-06-03');
  assert.equal(j.proposedEnd,'2029-06-14');
  const upcoming=W.visits(j).filter(a=>a.id!==first&&a.date>=P.ymd());
  assert.ok(upcoming.length&&upcoming.every(a=>a.needsReview));
  assert.ok(W.visits(j).filter(a=>a.date<P.ymd()).every(a=>!a.needsReview));
  assert.ok(W.materials(j).some(m => m.needsReview));
  assert.ok(!W.materials(other).some(m => m.needsReview));
  assert.ok(!W.visits(other).some(a => a.needsReview));
  assert.doesNotThrow(()=>P.validate(s));
});

test('Shared jobs do not grant permission to edit other crews’ visits, even with identical titles', () => {
  const s=setup(), j=s.jobs[0];
  const [crew,another] = s.people;
  const scheduled = W.visits(j)[0];
  j.memberIds = [crew.id,another.id];
  P.role='worker'; P.actor=crew.id;
  scheduled.crewId = another.id;
  scheduled.title = j.tasks.find(t => t.ownerId===crew.id).title;
  assert.equal(W.owns(scheduled,j),false);
  P.actor=another.id;
  assert.equal(W.owns(scheduled,j),true);
  j.archived=true;
  assert.equal(W.owns(scheduled,j),false);
  assert.throws(()=>W.current(s,j.id));
  P.role='customer'; P.actor=j.id;
  assert.throws(()=>W.current(s,j.id));
});

test('Private and proposed scope does not enter the field schedule or order list', () => {
  const s=setup(), j=s.jobs[0];
  const material=s.materials.find(m=>m.name==='LED waterfall lights');
  const quote=s.quotes.find(q=>q.id===material.quoteId);
  assert.ok(quote);
  assert.ok(!W.materials(j).includes(material));
  assert.equal(W.quantity(W.materials(s.jobs[1])[0]),'18 panels + gate');
  const held = {id:P.uid(),status:'todo',title:'Hold for approval',quoteId:quote.id};
  j.tasks.push(held);
  s.appts.push({jobId:j.id,taskId:held.id,id:P.uid(),title:held.title,date:P.ymd()});
  assert.ok(!W.visits(j).some(a=>a.taskId===held.id));
  quote.status='accepted';
  assert.ok(W.materials(j).includes(material));
  assert.equal(W.visits(j).filter(a=>a.taskId===held.id).length,1);
});

test('Six entries on the same day remain reachable from a single calendar cell', () => {
  const s=setup(), j=s.jobs[0];
  const day='2031-02-18';
  for (let i=0;i<6;i++) s.appts.push({jobId:j.id,id:P.uid(),title:'Agenda item '+i,date:day});
  P.route=['cal',day];
  const html=P.calendarPage();
  assert.match(html,/\+3 more/);
  const agenda=html.split('id="workAgenda"')[1];
  assert.equal((agenda.match(/Agenda item /g)||[]).length,6);
});

test('Prior closeouts without product snapshots stay searchable. Imported step details appear as text.', () => {
  const s=setup(), j=s.jobs[0];
  j.closeouts=[{archived:true,at:new Date(2020,3,1).getTime(),address:'Prior site'}];
  j.history=[{label:'Imported step',detail:'Test <pump>',link:'<b>Old link</b>'}];
  assert.match(W.searchText(j),/2020 prior site/);
  const html = W.historyPanel(j);
  assert.match(html,/Imported step · Test &lt;pump&gt;/);
  assert.doesNotMatch(html,/Old link/);
});
