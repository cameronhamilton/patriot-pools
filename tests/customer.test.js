'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../app/domain/core.js');
require('../app/data/sample.js');
require('../app/data/store.js');
require('../app/communications/rules.js');
require('../app/communications/messages.js');
require('../app/communications/updates.js');
require('../app/communications/quotes.js');
require('../app/communications/stages.js');
require('../app/communications/portal.js');
globalThis.Pools.icon=()=>'';
const P=globalThis.Pools, C=P.comm;
function sample() {
  const s=P.resetData(),j=s.jobs[0],q=s.quotes[1];
  Object.assign(P,{state:s,actor:j.id,role:'customer',preview:false,route:['home']});
  return {s,j,q};
}
test('timeline, SMS and email use the same public steps, appointments and totals',()=>{
  const {s,j}=sample();
  s.appts.unshift({id:'private',title:'Private meeting',jobId:j.id,date:P.ymd(),internal:true});
  s.appts.unshift({id:'linked',title:'Hidden visit',jobId:j.id,date:P.ymd(),taskId:j.tasks[0].id});
  for (const content of [P.portalPage(j),C.summary(s,j)]) {
    assert.match(content,/7 of 13 steps complete/);
    assert.match(content,/Drop off tile/);
    assert.doesNotMatch(content,/Order equipment|Gate code|Private meeting|Hidden visit/);
  }
  const pad=j.tasks.find(t=>t.title==='Concrete pad');
  pad.title='New name';
  P.route=['home',pad.id];
  assert.match(P.portalPage(j),/asset:concrete-pad.jpg/);
  P.route=['home',s.jobs[1].tasks[0].id];
  assert.match(P.portalPage(j),/unavailable/);
  const [inspection,complete]=s.jobs.slice(3,5);
  P.actor=inspection.id;P.route=['home'];
  const page=P.portalPage(inspection);
  assert.doesNotMatch(page,/Handover pending/);
  assert.match(page,/Steel inspection/);
  assert.match(page,/The county moved our inspection/);
  assert.doesNotMatch(page,/Hold the concrete truck/);
  P.actor=complete.id;
  assert.match(P.portalPage(complete),/Handover pending/);
});
test('A partial plan keeps the standard phase outline and shows only shared, approved steps',()=>{
  const {j,q}=sample();
  j.tasks=j.tasks.filter(t=>['Shotcrete shell','Concrete pad','Drop off tile','Tile and coping install'].includes(t.title));
  j.tasks.push({...j.tasks[0],id:'private',title:'Private plan',milestoneId:'planning',internal:true},
    {...j.tasks[0],id:'proposal',title:'Pending addition',milestoneId:'startup',quoteId:q.id});
  j.milestones.push({id:'internal-phase',name:'Internal phase name'});
  const html=P.portalPage(j);
  assert.match(html,/2 of 4 steps complete/);
  assert.equal(html.match(/data-phase=/g).length,5);
  assert.equal(html.match(/No steps shared/g).length,3);
  assert.equal(html.match(/class="journey-step /g).length,4);
  assert.doesNotMatch(html,/Private plan|Pending addition|Internal phase name/);
  for(const t of P.visibleTasks(j))assert.ok(html.includes('id="step-'+t.id+'"'));
  for(const t of j.tasks)t.status='done';
  assert.doesNotMatch(P.portalPage(j),/aria-current="step"/);
});
test('published versions keep the internal submission private and broadcasts leave pending questions alone',()=>{
  const {s,j}=sample(),t=j.tasks.find(t=>t.title==='Drop off tile'),u={id:'new',jobId:j.id,taskId:t.id,at:123,text:'Leave this gate code private',photos:['one','private']};
  s.updates.push(u);
  const incoming={id:'incoming',at:Date.now(),jobId:j.id,from:'client',body:'Do I need to be there?'};
  s.dms.push(incoming);
  assert.equal(P.waiting(j).length,1);
  assert.throws(()=>C.publish(s,j,u.id,j.tasks[0].id,'Project photo',[0],'text'));
  assert.throws(()=>C.publish(s,j,u.id,t.id,'Project photo',[0],'app'));
  C.publish(s,j,u.id,t.id,'Project photo',[0],'text');
  assert.throws(()=>C.publish(s,j,u.id,t.id,'Duplicate',[0],'text'));
  assert.equal(P.waiting(j).length,1);
  assert.equal(P.badges().cupd,1);
  j.clientSeenAt=Date.now();
  assert.equal(P.badges().cupd,1);
  P.route=['home',t.id];
  const page=P.portalPage(j);
  assert.match(page,/Project photo/);
  assert.match(page,/one:t/);
  assert.doesNotMatch(page,/gate code|private:t/);
  assert.equal(C.thread(j).filter(m=>m.updId).length,1);
  t.internal=true;
  assert.equal(C.thread(j).filter(m=>m.updId).length,0);
  assert.equal(P.badges().cupd,0);
  P.role='admin';
  assert.throws(()=>C.reply(s,j,'app','Reply','',[incoming.id]));
  assert.equal(P.waiting(j).length,1);
  C.reply(s,j,'sms','You can leave the side gate open.','',[incoming.id]);
  assert.equal(P.waiting(j).length,0);
  assert.equal(P.validate(s),s);
});
test('customer step links skip private work and suppress internal reasons in every delivery template',()=>{
  const {s,j,q}=sample();
  const pad=j.tasks.find(t=>t.title==='Concrete pad'), step=j.tasks.find(t=>t.title==='Drop off tile'), privateStep=j.tasks[0];
  step.status='blocked'; step.reason='private dispatch notes'; step.publicReason='The road is closed.';
  s.appts.unshift({id:'private',title:'Internal planning',jobId:j.id,date:P.ymd(),internal:true});
  j.tasks.splice(j.tasks.indexOf(step),0,{...privateStep,id:P.uid(),title:'Private scheduling detail',milestoneId:'finishes'});
  s.settings.showCrew=false;
  P.route=['home',pad.id];
  assert.doesNotMatch(P.portalPage(j),/Diego Ramirez/);
  const source={senderName:'Avery',replyTo:'office@example.com',company:'Sample Pools',signoff:'Thanks,',phone:'555-0100',showCrew:true};
  Object.assign(s.settings,source);
  for(const [type,name] of [['crew','In-house crew'],['subcontractor','Summit Concrete Co.']]){
    const member={id:P.uid(),type,name};
    s.people.push(member);
    assert.equal(C.crewName(s,{...pad,ownerId:member.id,who:name}),'');
  }
  const html=P.portalPage(j);
  assert.match(html,/Diego Ramirez/);
  assert.match(html,/Previous step/);
  assert.match(html,/Structure &amp; utilities/);
  assert.match(html,/Drop off tile/);
  P.route=['home',step.id];
  assert.match(P.portalPage(j),/The road is closed/);
  const email=C.template(s,j,'progress','email');
  assert.equal(email.senderName,'Avery');
  assert.equal(email.replyTo,'office@example.com');
  assert.match(email.body,/Thanks,\nAvery\nSample Pools/);
  assert.match(email.body,/Diego Ramirez/);
  assert.match(C.template(s,j,'quote/'+q.id,'email').body,/70,850/);
  for(const content of [html,P.portalPage(j),email.body,C.template(s,j,'progress','sms').body,C.template(s,j,'remind','sms').body]){
    assert.doesNotMatch(content,/Internal planning|private dispatch notes|Private scheduling detail|Gate code/);
  }
});
test('Email previews use the saved brand, escape content and ignore stored email markup',()=>{
  const {s,j}=sample();
  Object.assign(s.settings,{company:'Lake & Garden',senderName:'Avery',accent:'#124578'});
  const message=C.notification(s,j,'email','Hi <Delia>','Pool <schedule>');
  s.settings.company='Different company';
  s.settings.accent='#abcdef';
  const html=C.deliveryPreview(message);
  assert.match(html,/Lake &amp; Garden/);
  assert.match(html,/#124578/);
  assert.match(html,/Hi &lt;Delia&gt;/);
  assert.match(html,/Pool &lt;schedule&gt;/);
  assert.doesNotMatch(html,/Different company|#abcdef/);
  const legacy=C.deliveryPreview({html:'<b>Old markup</b>',text:'Your original note',subject:'Welcome',to:j.email});
  assert.match(legacy,/Your original note/);
  assert.doesNotMatch(legacy,/Old markup/);
});
test('accepting the linked lights releases one order and increases the total exactly once',()=>{
  const {s,j,q}=sample();
  const lights=s.materials.find(m=>m.name==='LED waterfall lights');
  assert.equal(P.committed(lights),false);
  assert.equal(C.baseTotal(s,q),6850000);
  assert.throws(()=>C.decide(s,j.id,q.id,true,'',s.jobs[1].id));
  C.decide(s,j.id,q.id,true,'',j.id);
  assert.equal(P.committed(lights),true);
  assert.equal(C.baseTotal(s,q),7085000);
  assert.throws(()=>C.decide(s,j.id,q.id,true,'',j.id));
  assert.equal(s.materials.filter(m=>m.quoteId===q.id).length,1);
  assert.equal(P.validate(s),s);
});
test('revisions keep cents and the exact file, reject old approvals, and retain a decline with its reason',()=>{
  const {s,j,q}=sample();
  const input={baseId:q.baseId,title:'Chosen lights',amount:'3456.78',scope:'Two fixtures',impact:'One day',
    proposedTask:'Connect lights',proposedMaterial:'',proposedQty:''};
  const chosen=C.saveRevision(s,j,q.id,input,{fileId:'actual',fileName:'lights.pdf'});
  const other=C.saveRevision(s,j,'',{...input,title:'Not the selected quote',amount:'100'},{});
  assert.throws(()=>C.cents('1.234'));
  assert.equal(C.cents('-26.3'),-2630);
  assert.equal(chosen.cents,345678);
  assert.equal(chosen.fileId,'actual');
  assert.match(C.quoteMessage(chosen),/\$3,456\.78/);
  assert.doesNotMatch(C.quoteMessage(chosen),/Not the selected quote/);
  assert.throws(()=>C.decide(s,j.id,q.id,true,'',j.id));
  chosen.status='sent';
  P.route=['cquo',chosen.id];
  assert.match(P.portalPage(j),/\$3,456\.78/);
  assert.match(P.portalPage(j),/lights\.pdf/);
  assert.equal(other.status,'draft');
  C.decide(s,j.id,chosen.id,false,'Skip this season',j.id);
  assert.match(P.portalPage(j),/Skip this season/);
  assert.equal(C.baseTotal(s,chosen),6850000);
  assert.equal(P.committed(s.materials.find(m=>m.quoteId===chosen.id)),false);
  assert.equal(j.tasks.some(t=>t.title==='Connect lights'),false);
  assert.equal(P.validate(s),s);
});
test('milestone queue ignores private work, waits for all public steps, and retries only unsent items',()=>{
  const {s,j}=sample();
  const pending=P.visibleTasks(j).filter(t=>t.milestoneId==='finishes' && t.status!=='done');
  const install=pending.pop();
  P.queueMilestones(s,j,j.tasks[0]);
  for(const t of pending){
    t.status='done';
    P.queueMilestones(s,j,t);
  }
  assert.deepEqual(s.outbox,[]);
  j.email=''; install.status='done';
  P.queueMilestones(s,j,install);
  const o=s.outbox[0];
  assert.equal(o.status,'missing');
  j.email='demo@example.com'; j.pauseEmail=true;
  C.sendQueued(s,o.key);
  assert.equal(o.status,'paused');
  j.pauseEmail=false;
  C.sendQueued(s,o.key);
  assert.equal(o.status,'sent');
  assert.throws(()=>C.sendQueued(s,o.key));
  assert.equal(s.log.filter(m=>m.deliveryKey===o.key).length,1);
  assert.match(s.log[0].body,/11 of 13 steps complete/);
  assert.match(s.log[0].body,/#\/home\/milestone\/finishes/);
  s.log=[];
  const restored=P.migrate(s);
  P.queueMilestones(restored,restored.jobs[0],restored.jobs[0].tasks.find(t=>t.id===install.id));
  assert.equal(restored.outbox.length,1);
  assert.equal(restored.outbox[0].status,'sent');
});
test('additional scope releases matching work and material only once and blocks a conflicting stale total',()=>{
  const {s,j,q}=sample();
  const draft={baseId:q.baseId,title:'Additional fence',amount:'500.19',scope:'Add fence posts',impact:'One day',
    proposedTask:'Place fence posts',proposedMaterial:'Wooden posts',proposedQty:'5 posts',proposedMilestone:'finishes'};
  const a=C.saveRevision(s,j,'',draft,{}), other=C.saveRevision(s,j,'',{...draft,title:'Second change'},{});
  a.status=other.status='sent';
  assert.equal(P.visibleTasks(j).length,13);
  assert.equal(s.materials.filter(m=>m.quoteId===a.id).length,0);
  C.decide(s,j.id,a.id,true,'',j.id);
  const task=P.visibleTasks(j).find(t=>t.quoteId===a.id);
  const materials=s.materials.filter(m=>m.quoteId===a.id);
  assert.equal(task.title,draft.proposedTask);
  assert.equal(materials.length,1);
  assert.equal(materials[0].taskId,task.id);
  assert.throws(()=>C.decide(s,j.id,a.id,true,'',j.id));
  assert.throws(()=>C.decide(s,j.id,other.id,true,'',j.id),/price has changed/);
  assert.equal(other.status,'sent');
  assert.equal(P.validate(s),s);
});
