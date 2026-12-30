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
  await p.goto('http://127.0.0.1:'+server.address().port+'/',{timeout:15000});
  const go=route=>p.evaluate(r=>Pools.go(r),route);
  const role=(r,i=0)=>p.evaluate(([r,i])=>Pools.switchView(r,r==='admin'?'':r==='worker'?Pools.state.people[i].id:Pools.state.jobs[i].id),[r,i]);
  const click=name=>p.getByRole('button',{name,exact:true}).first().click();
  const field=name=>p.locator('dialog[open] [name="'+name+'"]');
  const ids=await p.evaluate(()=>Pools.state.jobs.map(j=>j.id));
  return {p,go,role,click,field,ids};
}
test('Single-purpose headers use compact actions while Dashboard keeps the plus and New job',async t=>{
  const {p,go,ids}=await open(t);
  const create=p.getByRole('button',{name:'New job',exact:true});
  for(const width of [1366,390,320]){
    await p.setViewportSize({width,height:844});
    assert.equal((await create.innerText()).trim(),'New job');
    assert.ok(await create.locator('.sym').isVisible());
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
  }
  const job='jobs/'+ids[0]+'/';
  for(const [route,item] of [['crew','crew member'],['cust','customer'],['jobs','job'],['materials','material'],
    [job+'steps','step'],[job+'materials','material'],[job+'visits','appointment'],[job+'notes','note']]){
    await go(route);
    const action=p.getByRole('button',{name:'+ Add '+item,exact:true});
    assert.equal(await action.innerText(),'+ Add',route);
  }
  await go('log');
  await p.getByRole('button',{name:'Compose'}).click();
  assert.ok(await p.locator('dialog[open]').isVisible());
});

test('Job assignment stages individual names, reuses matches and saves the roster with the job',async t=>{
  const {p,click,field}=await open(t);
  await p.setViewportSize({width:390,height:844});
  const crew=p.locator('[data-board=assign]').first();
  const roster=()=>p.evaluate(()=>Pools.state.people.map(x=>x.name));
  const initial=await roster();
  assert.ok(await p.evaluate(()=>Pools.state.people.every(Pools.isCrewMember)));
  await crew.click();
  assert.equal(await p.locator('dialog [name=members],dialog [name=lead],dialog [name=owner]').count(),0);
  assert.equal(await field('role').inputValue(),'');
  await click('Show crew members');
  assert.equal(await p.getByRole('option').filter({hasText:'Jordan Lee'}).count(),1);
  await field('memberName').press('Escape');
  await field('memberName').fill('  Alex   Porter ');
  await field('role').selectOption('Electrician');
  await field('memberName').press('Enter');
  assert.match(await p.locator('.crew-roster').innerText(),/Alex Porter/);
  await click('Cancel');
  assert.deepEqual(await roster(),initial);
  await crew.click();
  await field('memberName').fill('Alex Porter');
  await field('role').selectOption('Plumber');
  await click('+ Add');
  await field('memberName').fill('alex  PORTER');
  assert.equal(await field('role').inputValue(),'Plumber');
  await click('Update');
  assert.equal(await p.locator('.crew-assignment').filter({hasText:'Alex Porter'}).count(),1);
  await field('memberName').fill('Sam Riley');
  assert.equal(await field('role').inputValue(),'');
  await click('Save assignment');
  assert.deepEqual((await roster()).sort(),[...initial,'Alex Porter','Sam Riley'].sort());
  await p.reload();
  assert.match(await crew.getAttribute('aria-label'),/Alex Porter/);
  assert.ok(await p.evaluate(()=>{
    const j=Pools.job(Pools.state.board.jobIds[0]);
    const alex=Pools.state.people.find(x=>x.name==='Alex Porter');
    return j.memberRoles[alex.id]==='Plumber' && alex.lastCrewRole==='Plumber' &&
      j.memberIds.includes(alex.id) && j.memberIds.some(id=>Pools.crewMember(id)?.name==='Sam Riley');
  }));
  await p.locator('[data-board=assign]').nth(1).click();
  await field('memberName').fill('Alex');
  await p.getByRole('listbox',{name:'Previous entries'}).getByRole('option',{name:'Alex Porter',exact:true}).waitFor();
  await field('memberName').press('ArrowDown');
  await field('memberName').press('Enter');
  assert.equal(await field('memberName').inputValue(),'Alex Porter');
  assert.equal(await field('role').inputValue(),'Plumber');
  await field('role').selectOption('Electrician');
  await click('Save assignment');
  await crew.click();
  await click('Edit role for Alex Porter');
  assert.equal(await field('role').inputValue(),'Plumber');
  await click('Cancel');
  await p.locator('[data-board=assign]').nth(2).click();
  await field('memberName').fill('Alex Porter');
  assert.equal(await field('role').inputValue(),'Electrician');
  await field('memberName').fill('Sam Riley');
  assert.equal(await field('role').inputValue(),'');
  await field('memberName').fill('Alex Porter');
  await field('role').selectOption('');
  await click('Save assignment');
  const lastRole=()=>p.evaluate(()=>Pools.state.people.find(p=>p.name==='Alex Porter').lastCrewRole);
  assert.equal(await lastRole(),'');
  await p.locator('#toast button').click();
  assert.equal(await lastRole(),'Electrician');
});

test('Dispatch can add a step owner, update linked visits and undo both changes',async t=>{
  const {p,go,field,click}=await open(t);
  await go('dash/dispatch');
  const pick=p.locator('[data-select]').filter({hasText:'Larkspur'}).locator('select');
  const prior=await pick.inputValue();
  await pick.selectOption({label:'+ Add crew member…'});
  await field('memberName').fill('Taylor Kim');
  await click('Save assignment');
  assert.deepEqual(await p.evaluate(()=>{
    const visit=Pools.state.appts.find(a=>a.title==='Backfill trenches');
    const step=Pools.job(visit.jobId).tasks.find(t=>t.id===visit.taskId);
    return [Pools.crewMember(visit.crewId).name,step.who,step.ownerId===visit.crewId];
  }),['Taylor Kim','Taylor Kim',true]);
  await p.locator('#toast button').click();
  assert.equal(await pick.inputValue(),prior);
  assert.equal(await p.evaluate(()=>Pools.state.people.some(x=>x.name==='Taylor Kim')),false);
});

test('New appointment and step editors share one named roster',async t=>{
  const {p,go,ids,field,click}=await open(t);
  await go('cal');
  await p.getByRole('link',{name:'Week view',exact:true}).click();
  assert.equal(new URL(p.url()).hash,'#/cal/week');
  assert.match(await p.locator('.op-week h2').innerText(),/^Week view · /);
  await click('+ Appointment');
  await field('jobId').selectOption(ids[0]);
  await field('title').fill('Confirm gate access');
  await field('date').fill('2029-04-03');
  await field('crewId').selectOption({label:'+ Add crew member…'});
  await field('memberName').fill('Ari  Lee');
  await field('assignMember').check();
  await click('Save appointment');
  assert.ok(await p.evaluate(()=>{
    const a=Pools.state.appts.find(x=>x.title==='Confirm gate access');
    return Pools.crewMember(a.crewId).name==='Ari Lee' && Pools.job(a.jobId).memberIds.includes(a.crewId);
  }));
  await go('jobs/'+ids[0]+'/steps');
  await click('+ Add step');
  await field('title').fill('Final inspection');
  await field('ownerId').selectOption({label:'Ari Lee'});
  await field('ownerId').selectOption({label:'+ Add crew member…'});
  await field('memberName').fill('Dana Green');
  await click('Save step');
  assert.equal(await p.evaluate(()=>Pools.state.jobs[0].tasks.at(-1).who),'Dana Green');
});

test('Old group links survive an unrelated save and stay out of individual choices',async t=>{
  const {p,click,field}=await open(t);
  const old=await p.evaluate(()=>{
    const id=Pools.uid();
    Pools.commit('Legacy assignment',s=>{
      s.people.push({id,name:'Former team',type:'crew'});
      const j=s.jobs.find(j=>j.id===s.board.jobIds[0]);
      Object.assign(j,{memberIds:[id],leadId:id});
      Object.assign(Pools.progress(j).next,{ownerId:id,who:'Former team'});
      s.appts.push({id:'old-visit',title:'Old appointment',date:Pools.ymd(),time:'',type:'visit',internal:true,jobId:j.id,crewId:id});
    });
    return id;
  });
  const crew=p.locator('[data-board=assign]').first();
  await crew.click();
  assert.doesNotMatch(await p.locator('dialog').innerText(),/Former team/);
  await click('Show crew members');
  assert.equal(await p.getByRole('option',{name:'Former team'}).count(),0);
  await p.getByRole('option',{name:'Jordan Lee',exact:true}).click();
  await click('Save assignment');
  assert.deepEqual(await p.evaluate(()=>{
    const j=Pools.job(Pools.state.board.jobIds[0]);
    return [j.leadId,Pools.progress(j).next.ownerId,JSON.parse(localStorage.getItem(Pools.displayKey)).cards[0].crew];
  }),[old,old,['Jordan Lee']]);
  await crew.click();
  await field('removeGroups').check();
  await click('Save assignment');
  assert.equal(await p.evaluate(id=>Pools.job(Pools.state.board.jobIds[0]).memberIds.includes(id),old),false);
  assert.equal(await p.evaluate(()=>Pools.crewMember(Pools.job(Pools.state.board.jobIds[0]).leadId).name),'Jordan Lee');
  await p.evaluate(()=>Pools.go('cal/week'));
  await p.locator('.op-week-grid [data-w-id="old-visit"]').click();
  await field('notes').fill('Updated site note');
  await click('Save appointment');
  assert.deepEqual(await p.evaluate(()=>{
    const visit=Pools.state.appts.find(a=>a.id==='old-visit');
    return [visit.crewId,visit.notes,Pools.job(visit.jobId).memberIds.includes(visit.crewId)];
  }),[old,'Updated site note',false]);
});

test('A first assignment works with an empty roster and Crew members prevents duplicate names',async t=>{
  const {p,click,go,field}=await open(t);
  await p.evaluate(()=>Pools.commit('Start empty',s=>{
    Object.assign(s,Pools.migrate({jobs:[]}));
    const job=Pools.initJob({id:Pools.uid(),address:'100 First Lane',tasks:[]},s);
    s.jobs.push(job);
    s.board.jobIds.push(job.id);
  }));
  await p.locator('[data-board=assign]').first().click();
  await field('memberName').fill('Robin Lewis');
  await click('+ Add');
  await click('Save assignment');
  await go('settings');
  assert.equal(await p.locator('[data-office=person]').count(),0);
  await p.locator('nav [data-go=crew]').click();
  await click('+ Add crew member');
  assert.equal(await field('type').count(),0);
  await field('name').fill('Robin  LEWIS');
  await click('Save');
  assert.match(await field('name').evaluate(el=>el.validationMessage),/already/);
  await field('name').fill('Mia Chen');
  await click('Save');
  assert.deepEqual(await p.evaluate(()=>Pools.state.people.map(p=>p.name)),['Robin Lewis','Mia Chen']);
});

test('Office can find and edit a crew member, open assigned jobs, and undo private contact changes',async t=>{
  const {p,go,role,field,click}=await open(t);
  await p.setViewportSize({width:320,height:640});
  await p.locator('[data-more]').click();
  await p.locator('dialog [data-go=crew]').click();
  const search=p.getByRole('searchbox',{name:'Search crew members'});
  await search.fill('Jordan Lee');
  const rows=p.locator('.roster-row');
  assert.equal(await rows.count(),1);
  await rows.locator('button.roster-jobs').click();
  await p.locator('dialog a').filter({hasText:'740 Maple Fern Way'}).click();
  assert.match(await p.locator('main h1').innerText(),/740 Maple Fern Way/);
  await go('crew');
  await click('Edit Jordan Lee');
  await field('phone').fill('abc');
  await click('Save');
  assert.match(await field('phone').evaluate(el=>el.validationMessage),/phone/);
  await field('phone').fill('(919) 555-0198');
  await field('email').fill('jordan-private@example.com');
  await field('role').selectOption('Mason');
  await click('Save');
  await p.reload();
  for(const query of ['9195550198','jordan-private','Mason']){
    await search.fill(query);
    assert.match(await rows.innerText(),/Jordan Lee/);
  }
  assert.equal(await p.evaluate(()=>document.body.scrollWidth<=innerWidth),true);
  assert.doesNotMatch(await p.evaluate(()=>localStorage.getItem(Pools.displayKey)),/jordan-private|555-0198/);
  await click('Edit Jordan Lee');
  await field('phone').fill('');
  await field('email').fill('');
  await field('role').selectOption('');
  await click('Save');
  await search.fill('Jordan Lee');
  assert.doesNotMatch(await rows.innerText(),/Mason|jordan-private|555-0198/);
  await p.locator('#toast button').click();
  assert.match(await rows.innerText(),/jordan-private/);
  for(const persona of ['customer','worker']){
    await role(persona);
    await go('crew');
    assert.equal(await p.locator('[data-go=crew],#crewRows').count(),0);
    assert.doesNotMatch(await p.locator('body').innerText(),/jordan-private|555-0198/);
  }
});

test('dispatch fits three rows, moves linked crew and leaves board priority intact across all views',async t=>{
  const {p,go}=await open(t);
  assert.equal(await p.locator('.active-job').count(),4);
  assert.equal(await p.locator('.op-counts').count(),0);
  await p.locator('nav [data-go="dash/dispatch"]').click();
  assert.ok(await p.locator('[data-select]').count()>=3);
  assert.ok(await p.locator('[data-select]').nth(2).evaluate(n=>n.getBoundingClientRect().bottom<=innerHeight));
  const row=p.locator('[data-select]').filter({hasText:'Backfill trenches'});
  assert.match(await row.innerText(),/Lead · Marcus Hill/);
  const pick=row.locator('select');
  await pick.selectOption({label:'Ben Walker'});
  assert.deepEqual(await p.evaluate(()=>{
    const a=Pools.state.appts.find(a=>a.title==='Backfill trenches');
    return [Pools.person(a.crewId).name,Pools.person(Pools.progress(Pools.job(a.jobId)).next.ownerId).name];
  }),['Ben Walker','Ben Walker']);
  await p.locator('#toast button').click();
  const order=await p.evaluate(()=>Pools.state.board.jobIds);
  for(const width of [1366,390]){
    await p.setViewportSize({width,height:844});
    for(const route of ['dash','materials','cal/week','dash/attention']){
      await go(route);
      assert.equal(await p.locator('.op-counts').count(),0);
      assert.equal(await p.evaluate(()=>document.body.scrollWidth),width);
    }
    for(const view of ['day/tomorrow','risk','gaps','due','review']){
      await go('dash/'+view);
      assert.equal(await p.locator('.op-counts a').count(),4);
      assert.equal(await p.evaluate(()=>document.body.scrollWidth),width);
    }
  }
  await p.evaluate(()=>Pools.commit('Unassign excavation',s=>{
    const task=s.jobs.flatMap(j=>j.tasks).find(step=>step.title==='Stake out the pool and excavate');
    Object.assign(task,{ownerId:'',who:''});
  },{quiet:true}));
  await go('dash/gaps');
  assert.match(await p.locator('.op-list').innerText(),/White Oak Bend/);
  assert.deepEqual(await p.evaluate(()=>Pools.state.board.jobIds),order);
});
test('crew-only requests enter office review, overlapping visits and shared edits require confirmation',async t=>{
  const {p,role,field,click,go,ids}=await open(t);
  await role('worker');
  await click('+ Add appointment');
  await field('title').fill('Confirm staging area');
  await field('jobId').selectOption(ids[0]);
  await field('time').fill('13:30');
  const prompts=[];
  p.on('dialog',async d=>{prompts.push(d.message());if(prompts.length===1)await d.dismiss();else await d.accept()});
  await click('Save appointment');
  assert.match(prompts[0],/overlapping visits/);
  assert.ok(await field('title').isVisible());
  await click('Save appointment');
  assert.ok(await p.evaluate(()=>Pools.state.appts.at(-1).internal&&Pools.state.appts.at(-1).shareRequested));
  await role('admin');await go('dash/review');
  await p.locator('.op-list [data-select]').filter({hasText:'Maple Fern'}).locator('.op-name').click();
  assert.match(await p.locator('.op-detail').innerText(),/Confirm staging area/);
  await p.evaluate(()=>Pools.editAppt(Pools.state.appts.at(-1).id));
  await field('internal').uncheck();
  await click('Save appointment');
  assert.match(prompts.at(-1),/homeowner/);
  assert.ok(await p.evaluate(()=>Pools.publicVisits(Pools.state.jobs[0]).some(a=>a.title==='Confirm staging area')));
});
test('a partial handover stays open, keeps the follow-up and cannot mark a half-finished job complete',async t=>{
  const {p,role,field,click,go,ids}=await open(t);
  await go('jobs/'+ids[0]+'/history');
  await click('Review handover & archive');
  await field('handover').check();
  await click('Save closeout');
  assert.match(await p.locator('#workForm [role=alert]').innerText(),/disposition/);
  await field('note').fill('Owner has keys. Jordan coordinating remaining finishes and dates.');
  await field('followDate').fill(await p.evaluate(()=>Pools.dayOffset(2)));
  await click('Save closeout');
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
  assert.match(await p.locator('.op-orders').innerText(),/Corner coping/);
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

test('the full timeline keeps every shared step visible while navigating phases, photos and deep links',async t=>{
  const {p,role,go}=await open(t);
  await role('customer');
  const shared=await p.evaluate(()=>Pools.visibleTasks(Pools.job(Pools.actor)).map(t=>t.id));
  const phase=p.locator('.journey-phases .journey-point');
  const points=p.locator('.journey-events .journey-step');
  assert.equal(await phase.count(),5);
  assert.equal(await points.count(),shared.length);
  assert.equal(await p.locator('.journey-step.finished').count(),7);
  assert.equal(await p.locator('.journey-step:not(.finished)').count(),6);
  assert.equal(await p.locator('.journey-point.current,.journey-step.current').count(),2);
  const pulse=()=>p.locator('.journey-step.current .journey-node').evaluate(node=>getComputedStyle(node,'::after').animationName);
  await p.emulateMedia({reducedMotion:'no-preference'});
  assert.equal(await pulse(),'journey-pulse');
  await p.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await pulse(),'none');
  assert.equal(await p.locator('.cm-timeline details').count(),0);
  for(const width of [1366,390,320]){
    await p.setViewportSize({width,height:800});
    for(let i=0;i<await phase.count();i++){
      await phase.nth(i).click();
      assert.equal(await phase.nth(i).getAttribute('aria-pressed'),'true');
      const ids=await points.evaluateAll(nodes=>nodes.map(n=>n.dataset.id.slice(5)));
      assert.deepEqual(ids,shared);
      assert.equal(await p.locator('.journey-step.current b').innerText(),'Drop off tile');
      assert.ok(await points.evaluateAll(nodes=>nodes.every(n=>n.clientWidth>0 && n.scrollWidth<=n.clientWidth)));
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
    }
  }
  await go('home');
  await p.setViewportSize({width:390,height:844});
  await p.getByRole('button',{name:'Current step',exact:true}).click();
  assert.ok(await p.locator('.journey-step.current').evaluate(el=>document.activeElement===el&&el.getBoundingClientRect().bottom<innerHeight));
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
  assert.equal(await p.locator('.journey-point[aria-pressed=true]').getAttribute('data-phase'),'structure');
  await p.getByRole('button',{name:'Jump to current step'}).click();
  assert.equal(await p.locator('.journey-copy h2').innerText(),'Drop off tile');
  await p.getByRole('button',{name:/All visits/}).click();
  assert.match(await p.locator('dialog').innerText(),/Tile drop-off/);
  assert.doesNotMatch(await p.locator('dialog').innerText(),/Gate code|Driver will call/);
});
test('dispatch, job controls and received stock stay out of the primary workflow until requested',async t=>{
  const {p,go,ids}=await open(t);
  await p.locator('nav [data-go="dash/dispatch"]').click();
  assert.equal(await p.locator('.op-detail').count(),0);
  await p.locator('.op-name').first().click();
  await p.getByLabel('Close job details').click();
  assert.equal(await p.locator('.op-detail').count(),0);
  await go('jobs/'+ids[0]+'/steps');
  const row=p.locator('.task-brief').first();
  assert.ok(!(await row.locator('[data-work=step]').isVisible()));
  await row.getByLabel('Step actions for Drop off tile').click();
  await row.getByRole('button',{name:'Edit step'}).click();
  await p.locator('dialog[open]').waitFor();
  await p.keyboard.press('Escape');
  await go('materials');
  assert.doesNotMatch(await p.locator('.op-orders').innerText(),/Compact heat pump/);
  await p.locator('.order-switch a[href="#/materials/received"]').click();
  assert.match(await p.locator('.op-orders').innerText(),/Compact heat pump/);
});

test('Step controls keep assignment, scheduling, reordering and status available on narrow screens',async t=>{
  const {p,go,ids,field}=await open(t);
  await go('jobs/'+ids[0]+'/steps');
  const rows=p.locator('.task-brief');
  const first=rows.first(), menu=first.locator('summary');
  const complete=p.getByRole('button',{name:'Mark complete',exact:true});
  assert.equal(await rows.count(),6);
  assert.equal(await complete.count(),0);
  assert.match(await rows.nth(1).innerText(),/Waiting for “Drop off tile”/);
  const bar=p.locator('.job-summary .wk-meter');
  assert.ok(await bar.evaluate(el=>el.clientWidth>80&&el.clientHeight>=4&&el.parentElement.scrollHeight<=el.parentElement.clientHeight));
  await menu.press('Enter');
  assert.ok(await first.getByRole('button',{name:'Move up'}).isDisabled());
  assert.equal(await complete.count(),1);
  await p.keyboard.press('Escape');
  assert.ok(await menu.evaluate(el=>el===document.activeElement&&!el.parentElement.open));
  await first.locator('[data-work=assign]').click();
  assert.match(await p.locator('dialog').innerText(),/Drop off tile/);
  assert.ok(await field('owner').isVisible());
  await p.keyboard.press('Escape');
  await first.locator('[data-work=visit]').click();
  assert.equal(await p.locator('dialog [name=title]').inputValue(),'Tile drop-off');
  await p.keyboard.press('Escape');
  await p.setViewportSize({width:320,height:690});
  await p.evaluate(()=>Pools.commit('Dark mode',s=>{s.settings.theme='dark'}));
  const last=rows.last();
  await last.locator('summary').click();
  await p.waitForFunction(()=>{
    const rect=document.querySelector('.step-options[open]>div')?.getBoundingClientRect();
    return rect&&rect.top>=document.querySelector('header.app-header').offsetHeight &&
      rect.bottom<=document.querySelector('.office-rail nav').getBoundingClientRect().top;
  });
  assert.ok(await last.getByRole('button',{name:'Move down'}).isDisabled());
  await last.getByRole('button',{name:'Move up'}).click();
  assert.match(await rows.nth(4).innerText(),/Pool school/);
  await p.getByRole('button',{name:'Undo'}).click();
  await p.evaluate(()=>scrollTo(0,0));
  p.on('dialog',dialog=>dialog.accept());
  await first.getByRole('button',{name:'Start',exact:true}).click();
  assert.match(await first.innerText(),/In progress/);
  await complete.click();
  assert.equal(await rows.count(),5);
  assert.match(await first.innerText(),/Tile and coping install\s+Up next/);
  assert.doesNotMatch(await first.innerText(),/Waiting for “Drop off tile”/);
  await p.getByLabel('Hide completed steps').uncheck();
  assert.equal(await rows.count(),16);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
});
