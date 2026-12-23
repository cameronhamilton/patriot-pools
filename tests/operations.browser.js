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
test('dispatch fits three rows, moves linked crew and leaves board priority intact across all views',async t=>{
  const {p,go}=await open(t);
  assert.equal(await p.locator('[data-select]').count(),3);
  assert.ok(await p.locator('[data-select]').last().evaluate(n=>n.getBoundingClientRect().bottom<=innerHeight));
  const row=p.locator('[data-select]').filter({hasText:'Larkspur'});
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
    for(const view of ['day/tomorrow','board','all','week','orders','risk','gaps','due','review']){
      await go('dash/'+view);
      assert.equal(await p.locator('.op-counts a').count(),4);
      assert.equal(await p.evaluate(()=>document.body.scrollWidth),width);
    }
  }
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
