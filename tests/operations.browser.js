'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const serve=require('../scripts/serve');
let browser,server;
before(async()=>{
  browser=await chromium.launch({channel:'chrome'}).catch(()=>chromium.launch());
  server=serve();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
});
after(async()=>{await browser?.close();server?.close()});
async function open(t){
  const p=await browser.newPage({viewport:{width:1366,height:768}});
  const errors=[];
  p.on('pageerror',err=>errors.push(err.message));
  p.setDefaultTimeout(3500);
  t.after(async()=>{await p.close();assert.deepEqual(errors,[])});
  await p.goto('http://127.0.0.1:'+server.address().port+'/');
  const go=route=>p.evaluate(r=>Pools.go(r),route);
  const role=(r,i=0)=>p.evaluate(([r,i])=>Pools.switchView(r,r==='admin'?'':r==='worker'?Pools.state.people[i].id:Pools.state.jobs[i].id),[r,i]);
  const click=name=>p.getByRole('button',{name,exact:true}).first().click();
  const field=name=>p.locator('dialog[open] [name="'+name+'"]');
  const ids=await p.evaluate(()=>Pools.state.jobs.map(j=>j.id));
  return {p,go,role,click,field,ids};
}
test('Today fits three visits and moves linked crew. Old links reach the merged pages without overflow.',async t=>{
  const {p,go}=await open(t);
  assert.equal(await p.locator('.job-row').count(),7);
  await p.locator('nav [data-go=cal]').click();
  await p.locator('.op-week-grid').waitFor();
  await p.getByRole('link',{name:'Today',exact:true}).click();
  const rows=p.locator('[data-visit]');
  assert.equal(await rows.count(),3);
  assert.ok(await rows.last().evaluate(n=>n.getBoundingClientRect().bottom<=innerHeight));
  const row=rows.filter({hasText:'Larkspur'});
  assert.match(await row.innerText(),/Lead · Marcus Hill/);
  await row.locator('select').selectOption({label:'Ben Walker'});
  assert.deepEqual(await p.evaluate(()=>{
    const a=Pools.state.appts.find(a=>a.title==='Backfill trenches');
    return [Pools.person(a.crewId).name,Pools.person(Pools.progress(Pools.job(a.jobId)).next.ownerId).name];
  }),['Ben Walker','Ben Walker']);
  await p.locator('#toast button').click();
  const order=await p.evaluate(()=>Pools.state.board.jobIds);
  for(const width of [1366,390]){
    await p.setViewportSize({width,height:844});
    for(const route of ['jobs','tv','materials','cal','cal/week','cal/month','cal/dispatch','cal/day/tomorrow','jobs/attention']){
      await go(route);
      assert.equal(await p.evaluate(()=>document.body.scrollWidth),width,route);
    }
    for(const old of ['risk','gaps','due','review'])for(const base of ['cal/','dash/']){
      await go(base+old);
      assert.match(await p.locator('main').innerText(),/needs attention/i,base+old);
    }
  }
  assert.match(await p.locator('main').innerText(),/White Oak Bend/);
  assert.deepEqual(await p.evaluate(()=>Pools.state.board.jobIds),order);
});
test('dragging a visit changes its day or person, asks before the homeowner sees it and can be undone',async t=>{
  const {p,go,ids}=await open(t);
  const id=await p.evaluate(jobId=>{
    const [a,b]=Pools.state.people, day=Pools.dayOffset(-((new Date(Pools.ymd()+'T12:00').getDay()+6)%7),Pools.ymd());
    Pools.commit('Prepare',s=>{
      s.appts=s.appts.filter(x=>x.jobId!==jobId||x.id===s.jobs[0].startApptId);
      s.jobs[0].memberIds=[a.id];s.jobs[0].leadId=a.id;
      for(const x of s.jobs[0].tasks){x.ownerId=a.id;x.who=a.name}
      s.appts.push({id:'drag-me',jobId,title:'Check forms',type:'visit',date:day,time:'06:00',crewId:a.id,taskId:'',internal:true,notes:''});
    });
    return 'drag-me';
  },ids[0]);
  await go('cal');
  const shift=p.locator('.op-week-grid [data-shift="'+id+'"]');
  const read=()=>p.evaluate(id=>{const a=Pools.state.appts.find(a=>a.id===id);return [a.date,a.crewId]},id);
  const cell=([day,crew])=>p.locator('td[data-day="'+day+'"][data-crew="'+crew+'"]');
  const [day,crew]=await read();
  const next=await p.evaluate(d=>Pools.dayOffset(1,d),day), other=await p.evaluate(()=>Pools.state.people[1].id);
  const prompts=[];let accept=true;
  p.on('dialog',async d=>{prompts.push(d.message());accept?await d.accept():await d.dismiss()});
  // A crew-only visit moves to another day without asking.
  await shift.dragTo(cell([next,crew]));
  assert.deepEqual(await read(),[next,crew]);
  assert.deepEqual(prompts,[]);
  // Someone new to the job is confirmed, and refusing changes nothing.
  accept=false;
  await shift.dragTo(cell([next,other]));
  assert.match(prompts.at(-1),/will join the crew/);
  assert.deepEqual(await read(),[next,crew]);
  accept=true;
  await shift.dragTo(cell([next,other]));
  assert.deepEqual(await read(),[next,other]);
  assert.ok(await p.evaluate(id=>Pools.state.jobs[0].memberIds.includes(id),other));
  await p.locator('#toast button').click();
  assert.deepEqual(await read(),[next,crew]);
  assert.equal(await p.evaluate(id=>Pools.state.jobs[0].memberIds.includes(id),other),false);
  // The homeowner sees shared visits, so a new date asks first.
  await p.evaluate(id=>Pools.commit('Share',s=>{s.appts.find(a=>a.id===id).internal=false}),id);
  accept=false;
  await shift.dragTo(cell([day,crew]));
  assert.match(prompts.at(-1),/homeowner will see/);
  assert.deepEqual(await read(),[next,crew]);
});
test('crew-only requests enter office review, overlapping visits and shared edits require confirmation',async t=>{
  const {p,role,field,click,go,ids}=await open(t);
  await role('worker');
  await click('+ Add visit');
  await field('title').fill('Confirm staging area');
  await field('jobId').selectOption(ids[0]);
  await field('time').fill('13:30');
  const prompts=[];
  p.on('dialog',async d=>{prompts.push(d.message());if(prompts.length===1)await d.dismiss();else await d.accept()});
  await click('Save visit');
  assert.match(prompts[0],/overlapping visits/);
  assert.ok(await field('title').isVisible());
  await click('Save visit');
  assert.ok(await p.evaluate(()=>Pools.state.appts.at(-1).internal&&Pools.state.appts.at(-1).shareRequested));
  await role('admin');await go('jobs/attention');
  // Tile install is booked after the drop-off it waits for, so it is not a problem.
  assert.doesNotMatch(await p.locator('main').innerText(),/Waiting for Drop off tile/);
  assert.match(await p.locator('main').innerText(),/Confirm staging area/);
  await p.evaluate(()=>Pools.editAppt(Pools.state.appts.at(-1).id));
  await field('internal').uncheck();
  await click('Save visit');
  assert.match(prompts.at(-1),/homeowner/);
  assert.ok(await p.evaluate(()=>Pools.publicVisits(Pools.state.jobs[0]).some(a=>a.title==='Confirm staging area')));
});
test('a partial handover stays open, keeps the follow-up and cannot mark a half-finished job complete',async t=>{
  const {p,role,field,click,go,ids}=await open(t);
  await go('jobs/'+ids[0]+'/history');
  await click('Hand over or close');
  await field('handover').check();
  await click('Save');
  assert.match(await p.locator('#workForm [role=alert]').innerText(),/open work/);
  await field('note').fill('Owner has keys. Jordan coordinating remaining finishes and dates.');
  await field('followDate').fill(await p.evaluate(()=>Pools.dayOffset(2)));
  await click('Save');
  await p.reload();
  assert.ok(await p.evaluate(()=>Pools.state.jobs[0].partial&&!Pools.state.jobs[0].handoverAt));
  await role('customer');
  assert.equal(await p.locator('main h1').innerText(),'Partial handover');
  assert.doesNotMatch(await p.locator('main').innerText(),/Owner has keys/);
});
test('missing quantities require follow-up and warranty results link to the matching installed product',async t=>{
  const {p,field,click,go,ids}=await open(t);
  await go('jobs/'+ids[0]+'/materials');
  await click('+ Add material');
  await field('name').fill('Corner coping');
  await field('status').selectOption('ordered');
  await click('Save material');
  assert.match(await p.locator('#workForm [role=alert]').innerText(),/amount and unit/);
  await field('qtyPending').check();
  await field('qtyDue').fill(await p.evaluate(()=>Pools.dayOffset(2)));
  await click('Save material');
  await go('dash/due');
  assert.match(await p.locator('main').innerText(),/Corner coping/);
  await go('jobs/history');
  await p.locator('#workSearch').fill('TW27-63851');
  assert.match(await p.locator('.wk-job-link').innerText(),/Tideway VS 2.7/);
  await p.locator('.wk-job-link').click();
  assert.match(await p.locator('main').innerText(),/Matching products/);
});
test('estimate uses office rates and a homeowner decision links directly to the updated step',async t=>{
  const {p,field,click,go,role,ids}=await open(t);
  await go('cust/'+ids[0]+'/quo');
  await click('New quote');
  await p.locator('.op-estimate summary').click();
  await field('qty1').fill('250');
  await field('rate1').fill('13.25');
  await click('Use estimate');
  assert.equal(await field('amount').inputValue(),'3312.50');
  await p.keyboard.press('Escape');
  await role('customer');
  await go('cquo/'+await p.evaluate(()=>Pools.state.quotes[1].id));
  await click('Accept');await click('Confirm acceptance');
  await click('View updated plan');
  assert.match(await p.locator('main').innerText(),/Waterfall lights add-on/);
  await p.reload();
  assert.match(await p.locator('main').innerText(),/Tile and coping install/);
  await click('View approval receipt');
  assert.ok(await p.getByRole('button',{name:'View updated plan'}).isVisible());
});

test('a two-photo comparison appears only after office preview and publication',async t=>{
  const {p,role,go,click,ids}=await open(t);
  const photo=require('node:path').resolve(__dirname,'../sample/concrete-pad.jpg');
  const worker=await p.evaluate(()=>Pools.state.people.findIndex(x=>x.id===Pools.state.jobs[0].tasks.find(t=>t.title==='Concrete pad').ownerId));
  await role('worker',worker);
  await p.evaluate(()=>{const j=Pools.state.jobs[0];Pools.openPost(j.id,j.tasks.find(t=>t.title==='Concrete pad').id)});
  await p.locator('textarea[name=text]').fill('Crew notes');
  await p.locator('input[name=photos]').setInputFiles([photo,photo]);
  await click('Submit for review');
  await p.waitForSelector('dialog[open]',{state:'hidden'});
  const submission=await p.evaluate(()=>Pools.state.updates.at(-1).id);
  await role('admin');
  await go('cust/'+ids[0]+'/upd/'+submission);
  await click('Review for customer');
  await p.locator('textarea[name=text]').fill('The equipment pad is ready.');
  await p.locator('input[name=compare]').check();
  await click('Preview');
  assert.equal(await p.locator('[data-preview] .op-compare img').count(),2);
  await click('Publish');
  await role('customer');
  await go('cupd');
  assert.equal(await p.locator('.op-compare img').count(),2);
  assert.doesNotMatch(await p.locator('#page').innerText(),/Crew notes/);
});

test('the horizontal tracks navigate every shared step, retain deep links and never expose private tasks',async t=>{
  const {p,role,go}=await open(t);
  await role('customer');
  const shared=await p.evaluate(()=>Pools.visibleTasks(Pools.job(Pools.actor)).map(t=>t.id));
  const phase=p.locator('.journey-phases .journey-point');
  const points=p.locator('.journey-events .journey-point');
  assert.equal(await phase.count(),5);
  assert.equal(await p.locator('.cm-timeline details').count(),0);
  for(const width of [1366,390,320]){
    await p.setViewportSize({width,height:800});
    const seen=[];
    for(let i=0;i<await phase.count();i++){
      await phase.nth(i).click();
      assert.equal(await phase.nth(i).getAttribute('aria-pressed'),'true');
      const ids=await points.evaluateAll(nodes=>nodes.map(n=>n.dataset.id.slice(5)));
      seen.push(...ids);
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
    }
    assert.deepEqual(seen.sort(),shared.sort());
  }
  await go('home');
  await p.setViewportSize({width:390,height:844});
  await p.locator('.journey-events [aria-pressed=true]').press('ArrowLeft');
  assert.equal(await p.locator('.journey-copy h2').innerText(),'Concrete pad');
  await p.reload();
  assert.equal(await p.locator('.journey-copy h2').innerText(),'Concrete pad');
  const advance=p.getByRole('button',{name:'Next step',exact:true});
  await p.getByRole('button',{name:'Previous step',exact:true}).click();
  assert.equal(await p.locator('.journey-copy h2').innerText(),'Shotcrete shell');
  await advance.click();
  assert.equal(await p.locator('.journey-copy h2').innerText(),'Concrete pad');
  await advance.click();
  assert.equal(await p.locator('.journey-copy h2').innerText(),'Drop off tile');
  await p.getByRole('button',{name:'Previous milestone'}).click();
  assert.equal(await p.locator('.journey-phases [aria-pressed=true]').getAttribute('data-phase'),'structure');
  await p.getByRole('button',{name:'Jump to current step'}).click();
  assert.equal(await p.locator('.journey-copy h2').innerText(),'Drop off tile');
  await p.getByRole('button',{name:/All visits/}).click();
  assert.match(await p.locator('dialog').innerText(),/Tile drop-off/);
  assert.doesNotMatch(await p.locator('dialog').innerText(),/Gate code|Driver will call/);
});
test('step controls and received stock stay out of the way until requested',async t=>{
  const {p,go,click,field,ids}=await open(t);
  await go('jobs/'+ids[0]+'/steps');
  assert.deepEqual(await p.getByLabel('Job sections').getByRole('link').allInnerTexts(),['Steps','Schedule','Materials','Customer','Notes & history']);
  assert.equal(await p.locator('.task-brief').getByRole('button',{name:/Report delay|Post update|Move up/}).count(),0);
  const step=p.locator('.task-brief.wk-current').first(), id=await step.getAttribute('data-work-step');
  await step.locator('.step-name').click();
  await p.locator('.step-bar').waitFor();
  await field('title').fill('Unsaved name');
  assert.ok(await p.locator('.step-bar').getByRole('button',{name:'Report delay'}).isDisabled());
  await click('Cancel');
  await step.locator('.step-name').click();
  await p.locator('.step-bar').getByRole('button',{name:'Report delay'}).click();
  await field('reason').fill('Waiting on parts');
  await click('Mark blocked');
  assert.equal(await p.evaluate(id=>Pools.state.jobs[0].tasks.find(t=>t.id===id).status,id),'blocked');
  await p.getByLabel('Job sections').getByRole('link',{name:'Customer'}).click();
  await p.locator('.office-list').getByText('Quotes',{exact:true}).click();
  await p.waitForURL(new RegExp('#/cust/'+ids[0]+'/quo'));
  await go('materials');
  assert.doesNotMatch(await p.locator('.op-orders').innerText(),/Compact heat pump/);
  await p.locator('.order-switch a[href="#/materials/received"]').click();
  assert.match(await p.locator('.op-orders').innerText(),/Compact heat pump/);
});
test('a new job needs a customer, an address, a start date and its crew, and goes on the TV',async t=>{
  const {p,field,click}=await open(t);
  await click('+ New job');
  await field('address').fill('9 Quick Lane');
  await field('client').fill('Quick Customer');
  await field('scheduledStart').fill('2029-06-06');
  assert.equal(await field('email').isVisible(),false);
  assert.equal(await field('proposedStart').isVisible(),false);
  const [a,b,c]=await p.evaluate(()=>Pools.state.people.map(x=>x.name));
  const box=name=>p.locator('.crew-picker').getByLabel(name,{exact:true}), leads=name=>p.locator('.crew-picker').getByLabel(name+' leads',{exact:true});
  await box(b).check();
  assert.ok(await leads(b).isChecked());
  await box(a).check();
  assert.ok(await leads(b).isChecked());
  assert.equal(await leads(c).isVisible(),false);
  await click('Create job');
  await p.getByRole('heading',{name:'9 Quick Lane'}).waitFor();
  const job=()=>p.evaluate(()=>{
    const j=Pools.job(Pools.route[1]), name=id=>Pools.person(id)?.name||'';
    return {lead:name(j.leadId),crew:j.memberIds.map(name),owners:[...new Set(j.tasks.filter(t=>t.status!=='done').map(t=>name(t.ownerId)))].sort(),
      tv:Pools.state.board.jobIds.includes(j.id),start:Pools.work.start(j).date};
  });
  assert.deepEqual(await job(),{lead:b,crew:[a,b],owners:[b],tv:true,start:'2029-06-06'});
  // One step given away stays put when the lead changes. The rest follow the new lead.
  await p.locator('.task-brief').last().getByRole('button',{name:b}).click();
  await field('owner').selectOption({label:c});
  await click('Save');
  await p.evaluate(()=>Pools.assign(Pools.route[1]));
  await leads(a).check();
  await click('Save');
  const after=await job();
  assert.equal(after.lead,a);
  assert.deepEqual(after.owners,[a,c].sort());
  // Someone who leaves hands their steps to the lead.
  await p.evaluate(()=>Pools.assign(Pools.route[1]));
  await box(a).uncheck();
  assert.ok(await leads(b).isChecked());
  await click('Save');
  assert.deepEqual((await job()).owners,[b,c].sort());
});
test('forms ask only for what the choice needs, and lists stay short',async t=>{
  const {p,role,field,click,go,ids}=await open(t);
  await go('jobs/'+ids[0]+'/history');
  await click('Hand over or close');
  const shown=()=>p.evaluate(()=>['wkFollow','wkSettled'].map(id=>document.getElementById(id).checkVisibility()));
  assert.deepEqual(await shown(),[false,false]);
  await field('handover').check();
  assert.deepEqual(await shown(),[true,false]);
  await field('handover').uncheck();
  await field('archive').check();
  assert.deepEqual(await shown(),[false,true]);
  await p.locator('dialog [data-close]').first().click();
  assert.equal(await p.locator('.wk-older').evaluate(n=>n.open),false);
  assert.ok(await p.locator('.wk-older .wk-event-feed>div').count()>0);

  await go('jobs/'+ids[0]+'/materials');
  await click('+ Add material');
  assert.equal(await field('qtyPending').isVisible(),false);
  await field('status').selectOption('ordered');
  assert.equal(await field('qtyPending').isVisible(),true);
  assert.equal(await field('qtyDue').isVisible(),false);
  await field('qtyPending').check();
  assert.equal(await field('qtyDue').isVisible(),true);
  await field('qtyPending').uncheck();
  await field('qty').fill('4');
  await field('unit').fill('boxes');
  assert.equal(await field('qtyPending').isVisible(),false);
  await p.locator('dialog [data-close]').first().click();

  // A new visit saves with the hidden status and type defaults.
  await go('cal');
  await click('+ Add visit');
  assert.equal(await field('outcome').count(),0);
  assert.equal(await field('type').isVisible(),false);
  await field('title').fill('Walk the site');
  await click('Save visit');
  assert.deepEqual(await p.evaluate(()=>{const a=Pools.state.appts.at(-1);return [a.title,a.type,a.outcome,a.date===Pools.ymd()]}),['Walk the site','visit','',true]);

  await p.setViewportSize({width:390,height:844});
  await go('cal/week/'+await p.evaluate(()=>Pools.dayOffset(400)));
  assert.equal((await p.locator('.op-agenda').innerText()).trim(),'No visits this week.');
  await go('cal');
  assert.equal(await p.locator('.op-agenda h3').count(),await p.locator('.op-agenda h3+.op-shift').count());

  await role('worker',await p.evaluate(()=>Pools.state.people.findIndex(x=>x.name==='Jordan Lee')));
  await go('jobs/'+ids[0]+'/steps');
  assert.equal(await p.locator('.wk-task .btn.accent:visible').count(),1);
});
