const {test} = require('node:test');
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const serve = require('../scripts/serve');

async function office(t,width=1200) {
  const server=serve();
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  t.after(() => server.close());
  const browser=await chromium.launch({channel:'chrome'}).catch(() => chromium.launch());
  t.after(() => browser.close());
  const page=await browser.newPage({viewport:{width,height:844}});
  const errors=[];
  page.on('pageerror',err => errors.push(err.message));
  t.after(() => assert.deepEqual(errors,[]));
  page.setDefaultTimeout(3500);
  await page.goto('http://127.0.0.1:'+server.address().port+'/patriot-pools/#/jobs');
  const click = name => page.getByRole('button',{name,exact:true}).click();
  const link = name => page.getByRole('link',{name,exact:true}).click();
  const field = name => page.locator('#workForm [name="'+name+'"]');
  const noOverflow = async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),width);
  return {page,click,link,field,noOverflow};
}

test('Job route ignores the prior filter. Changes preserve proposals and a single scheduled start.', async t => {
  const {page,click,link,field} = await office(t);
  await page.locator('#jobSearch').fill('Bramblewood');
  assert.equal(await page.locator('.job-row:visible').count(),1);
  assert.equal(await page.locator('[data-work-step]').count(),0);
  await link('Calendar');
  await page.evaluate(() => Pools.go('jobs/'+Pools.state.jobs[0].id+'/steps'));
  await page.getByRole('heading',{name:'740 Maple Fern Way'}).waitFor();
  await click('← Back');
  await page.waitForURL(/#\/cal$/);
  await link('Jobs');
  assert.equal(await page.locator('#jobSearch').inputValue(),'Bramblewood');
  await page.locator('.job-link:visible').click();
  await click('Edit job');
  await field('proposedStart').fill('2029-06-03');
  await field('proposedEnd').fill('2029-06-02');
  await click('Save job');
  assert.match(await page.locator('#workForm [role=alert]').textContent(),/cannot be before/);
  await field('proposedEnd').fill('2029-06-14');
  await field('scheduledStart').fill('2029-06-06');
  await click('Save job');
  await click('Edit job');
  await field('scheduledStart').fill('2029-06-07');
  await click('Save job');
  await page.reload();
  const result=await page.evaluate(() => {
    const j=Pools.job(Pools.route[1]);
    return [j.proposedStart,j.proposedEnd,Pools.work.start(j).date,
      Pools.work.visits(j).filter(a => a.title==='Scheduled start').length,
      Pools.work.materials(j).some(m => m.needsReview)];
  });
  assert.deepEqual(result,['2029-06-03','2029-06-14','2029-06-07',1,true]);
  await page.evaluate(() => Pools.editAppt(Pools.state.appts.find(a => a.title==='Tile drop-off').id));
  assert.match(await page.locator('#wkVisitSite').textContent(),/Gate code/);
  await field('jobId').selectOption({label:'482 Bramblewood Court'});
  assert.equal(await field('taskId').inputValue(),'');
  assert.doesNotMatch(await page.locator('#wkVisitSite').textContent(),/Gate code/);
  await click('Save visit');
  await page.evaluate(() => Pools.go('cal/2029-06-07'));
  await page.locator('#workAgenda').getByText('Scheduled start').waitFor();
  await click('Next month');
  await page.getByRole('heading',{name:'July 2029'}).waitFor();
  assert.equal(await page.locator('.wk-day[aria-pressed=true]').count(),0);
  const detached=await page.evaluate(()=>{
    const visit=Pools.state.appts.find(a=>a.title==='Tile drop-off');
    Pools.commit('Prepare detached visit',s=>{
      Object.assign(s.appts.find(a=>a.id===visit.id),{previousTaskId:'removed-step',needsReview:true,internal:true});
    });
    Pools.editAppt(visit.id);
    return visit.id;
  });
  await field('internal').uncheck();
  page.once('dialog',d=>d.accept());
  await click('Save visit');
  await page.evaluate(id=>Pools.commit('Flag the date for review',s=>{
    s.appts.find(a=>a.id===id).needsReview=true;
  }),detached);
  await page.reload();
  assert.equal(await page.evaluate(id=>{
    const a=Pools.state.appts.find(a=>a.id===id);
    return !a.previousTaskId && a.needsReview && !a.internal;
  },detached),true);
});

test('Record installation, archive and retrieve the original warranty record after reopening', async t => {
  const {page,click,link,field,noOverflow}=await office(t,390);
  await noOverflow();
  await page.locator('.job-link').first().click();
  await noOverflow();
  await page.getByLabel('Job sections').getByRole('link',{name:'Materials',exact:true}).click();
  const tile = page.locator('.wk-row').filter({hasText:'Glass waterline tile'});
  await tile.getByText('Mark on site').click();
  await tile.getByText('Record installation').click();
  await field('installedProduct').fill('Coastal glass tile');
  await field('installedDate').fill('2026-07-12');
  await field('serial').fill('TILE-242');
  await click('Save material');
  await link('Notes');
  await click('Hand over or close');
  await field('archive').check();
  await field('resolved').check();
  await field('note').fill('Remaining work deferred.');
  await click('Save');
  await page.reload();
  await link('Jobs');
  await link(/^Closed/);
  for (const query of ['Glass waterline tile','TILE-242','Tile supply']) {
    await page.locator('#workSearch').fill(query);
    assert.equal(await page.locator('.wk-job-link').count(),1);
  }
  await page.locator('.wk-job-link').click();
  assert.match(await page.locator('#page').innerText(),/12 boxes.*Triangle Tile Supply.*TILE-242/);
  await noOverflow();
  await click('Reopen job');
  await page.locator('.wk-detail summary').first().click();
  assert.match(await page.locator('.wk-detail').innerText(),/Remaining work deferred/);
});

test('Create a contact and job, then schedule, move and undo field work on a phone', async t => {
  const {page,click,link,field,noOverflow}=await office(t,390);
  await click('+ New job');
  await field('address').fill('101 Test Lane');
  await field('client').fill('Sample Customer');
  await page.locator('#workForm summary').getByText('More details').click();
  await field('template').uncheck();
  await click('Create job');
  await page.getByRole('heading',{name:'101 Test Lane'}).waitFor();
  await click('+ Add step');
  await field('title').fill('Check valves');
  await field('ownerId').selectOption({label:'In-house crew'});
  await click('Save step');
  await click('+ Add step');
  await field('title').fill('Test water');
  await click('Save step');
  const id = await page.evaluate(() => Pools.route[1]);
  await click('Edit job');
  await field('scheduledStart').fill('2029-06-06');
  await click('Save job');
  await page.evaluate(id => {
    const actor=Pools.job(id).tasks[0].ownerId;
    Pools.commit('Set lead',s => {s.jobs.find(j=>j.id===id).leadId=actor;});
    Pools.switchView('worker',actor);
  },id);
  await noOverflow();
  const step=page.locator('[data-work-step]').filter({hasText:'Check valves'});
  await step.getByText('Report delay').click();
  await field('reason').fill('Valve missing');
  await click('Mark blocked');
  await step.getByText('Valve missing').waitFor();
  await click('Undo');
  await step.getByText('Mark complete').click();
  const statuses=() => page.evaluate(id => Pools.job(id).tasks.map(t=>t.status),id);
  assert.deepEqual(await statuses(),['done','next']);
  await click('Undo');
  assert.deepEqual(await statuses(),['next','todo']);
  await step.getByText('Schedule').click();
  await click('Save visit');
  await page.locator('.wk-field-layout section').filter({hasText:'101 Test Lane'}).first().getByText('View visit').first().click();
  await click('Edit my visit');
  await field('date').fill('2029-06-20');
  await click('Save visit');
  await link('Calendar');
  await noOverflow();
  await page.evaluate(() => Pools.go('cal/2029-06-06'));
  await page.locator('#workAgenda').getByText('View visit').click();
  await click('Request change');
  await field('date').fill('2029-06-08');
  await click('Send request');
  const date=() => page.evaluate(id => Pools.work.start(Pools.job(id)).date,id);
  assert.equal(await date(),'2029-06-06');
  await page.evaluate(() => Pools.switchView('admin','','','cal'));
  await click('Review request');
  await click('Approve change');
  assert.equal(await date(),'2029-06-08');
});

test('Crew sheets require a named recipient and exclude unapproved scope. Visit permissions follow assignment IDs.', async t => {
  const {page,click,link} = await office(t);
  await page.locator('.job-link').first().click();
  await link('Notes & history');
  await click('Send to crew');
  assert.match(await page.locator('dialog').innerText(), /Gate code/);
  assert.doesNotMatch(await page.locator('dialog').innerText(), /Waterfall lights|LED waterfall/i);
  const before = await page.evaluate(() => Pools.state.log.length);
  await click('Simulate SMS');
  assert.equal(await page.evaluate(() => Pools.state.log.length),before);
  await page.locator('dialog select[name=to]').selectOption({index:1});
  await click('Simulate SMS');
  assert.equal(await page.evaluate(() => Pools.state.log.length),before+1);
  const assigned = await page.evaluate(() => {
    const j = Pools.state.jobs[0], visit = Pools.work.visits(j)[0];
    const [a,b] = Pools.state.people;
    Pools.commit('Prepare visit',s => {
      s.jobs[0].memberIds=[a.id,b.id];
      s.appts.find(x=>x.id===visit.id).crewId=a.id;
    });
    Pools.switchView('worker',b.id,false,'cal/'+visit.date);
    return {id:visit.id, date:visit.date};
  });
  await page.locator('#workAgenda [data-w-id="'+assigned.id+'"]').click();
  assert.equal(await page.getByRole('button',{name:'Edit my visit'}).count(),0);
  await click('Close');
  await page.evaluate(({id})=>Pools.editAppt(id,'','','',true),assigned);
  assert.equal(await page.locator('#workForm').count(),0);
  assert.equal(await page.evaluate(id=>Pools.state.appts.find(a=>a.id===id).date,assigned.id),assigned.date);
});


test('Rescheduling a visit keeps the linked step even if it belongs to another crew or nobody', async t => {
  const {page,click,field}=await office(t,390);
  const data=await page.evaluate(() => {
    const [job]=Pools.state.jobs;
    const [owner,other]=Pools.state.people;
    const visits=Pools.work.visits(job).filter(a=>a.taskId);
    const links=visits.map(({id,date,taskId})=>({id,date,taskId}));
    Pools.commit('Assign site visits',s=>{
      s.jobs[0].memberIds=[owner.id,other.id];
      links.forEach(({id,taskId},i)=>{
        s.appts.find(a=>a.id===id).crewId=owner.id;
        const t=s.jobs[0].tasks.find(x=>x.id===taskId);
        t.ownerId=i ? other.id : '';
        t.who=i ? other.name : '';
      });
    });
    Pools.switchView('worker',owner.id);
    return {links,jobId:job.id,crewId:owner.id};
  });
  assert.equal(data.links.length,2);
  for (const {id,date,taskId} of data.links) {
    await page.evaluate(day=>Pools.go('cal/'+day),date);
    await page.locator('#workAgenda [data-w-id="'+id+'"]').click();
    await click('Edit my visit');
    assert.equal(await field('taskId').inputValue(),taskId);
    assert.equal(await field('taskId').isDisabled(),true);
    await field('date').fill('2029-06-10');
    page.once('dialog',d=>d.accept());
    await click('Save visit');
    await page.reload();
    const saved=await page.evaluate(id=>{
      const {date,jobId,taskId,crewId}=Pools.state.appts.find(a=>a.id===id);
      return {date,jobId,taskId,crewId};
    },id);
    assert.deepEqual(saved,{date:'2029-06-10',jobId:data.jobId,taskId,crewId:data.crewId});
  }
});
