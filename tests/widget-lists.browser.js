'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const serve=require('../scripts/serve.js');

let browser,server,origin;
before(async()=>{
  server=serve();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  origin='http://127.0.0.1:'+server.address().port+'/patriot-pools/';
  browser=await chromium.launch({channel:'chrome'}).catch(()=>chromium.launch());
});
after(async()=>{await browser?.close();server?.close()});

const panel=(page,id)=>page.locator('[data-widget="'+id+'"]');
const visible=page=>page.locator('[data-widget]:visible').evaluateAll(rows=>rows.map(row=>row.dataset.widget));
const lists=['materials','gaps','approvals'];
async function dashboard(t,width=1366){
  const p=await browser.newPage({viewport:{width,height:850},hasTouch:width<600});
  const errors=[];
  p.setDefaultTimeout(4000);
  p.on('pageerror',err=>errors.push(err.message));
  t.after(async()=>{await p.close();assert.deepEqual(errors,[])});
  await p.goto(origin);
  return p;
}
async function enable(p){
  await p.locator('[data-board=customize]').click();
  await p.locator('[data-widget-action=options]').click();
  for(const id of lists)await p.locator('[data-widget-row="'+id+'"] input').check();
  await p.locator('[data-widget-action=save]').click();
}

test('Wider widgets add columns in place and collapse back to one column on a phone',async t=>{
  const p=await dashboard(t,1440);
  const columns=(id,selector='.inbox-rows>div')=>panel(p,id).locator(selector).evaluateAll(rows=>
    new Set(rows.map(el=>Math.round(el.getBoundingClientRect().left))).size);
  const width=(id,n)=>p.locator('[data-widget-row="'+id+'"] [data-size=w]').selectOption(String(n));
  assert.equal(await columns('attention'),1);
  await p.locator('[data-board=customize]').click();
  await p.locator('[data-widget-action=options]').click();
  await width('attention',4);
  assert.equal(await columns('attention'),2);
  await width('attention',6);
  assert.equal(await columns('attention'),3);
  await width('schedule',6);
  assert.equal(await columns('schedule','.day-period h3'),3);
  for(const id of ['materials','replies']){
    await p.locator('[data-widget-row="'+id+'"] input').check();
    await width(id,6);
    assert.ok(await columns(id)>=2);
  }
  await p.locator('[data-widget-action=save]').click();
  await p.reload();
  assert.equal(await columns('attention'),3);
  await p.setViewportSize({width:390,height:844});
  for(const id of ['attention','materials','replies'])assert.equal(await columns(id),1);
  assert.equal(await columns('schedule','.day-stops button'),1);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
});

test('The selected day groups local times at noon and 5 PM, with all-day events kept separate',async t=>{
  const p=await dashboard(t,1440);
  const schedule=panel(p,'schedule');
  await p.evaluate(()=>Pools.commit('Day periods',s=>{
    const date=Pools.ymd(),next=Pools.dayOffset(1);
    for(const a of s.appts)if(a.date===date||a.date===next)a.date=Pools.dayOffset(2);
    for(const time of ['17:00','16:59','','11:59','12:00','00:00','23:59']){
      s.appts.push({id:Pools.uid(),jobId:'',date,time,title:'Office meeting '+(time||'all day'),internal:true});
    }
  }));
  const headings=schedule.locator('.day-period h3:visible');
  const times=['12:00 AM','11:59 AM','12:00 PM','4:59 PM','5:00 PM','11:59 PM','All day'];
  assert.deepEqual(await headings.allTextContents(),['Morning','Afternoon','Evening']);
  for(let i=0;i<3;i++){
    assert.deepEqual(await schedule.locator('.day-period').nth(i).locator('time').allTextContents(),times.slice(i*2,i*2+2));
  }
  assert.equal(await schedule.locator('.day-untimed time').innerText(),'All day');
  await p.setViewportSize({width:390,height:844});
  assert.equal(await headings.count(),0);
  assert.deepEqual(await schedule.locator('time').allTextContents(),times);
  await p.setViewportSize({width:1440,height:900});
  await schedule.locator('.schedule-week button').nth(1).click();
  assert.match(await schedule.innerText(),/No visits scheduled for this day/);
  assert.equal(await schedule.locator('[data-board=visit]').count(),0);
});

test('Saved seven-widget layouts keep their order and opt into three new widgets on a phone',async t=>{
  const p=await dashboard(t,320);
  const prior={order:['replies','lobby','active','schedule','available','stats','attention'],
    hidden:['active','stats','schedule','available','lobby','attention']};
  await p.evaluate(layout=>localStorage.setItem('pp.office.widgets',JSON.stringify(layout)),prior);
  await p.reload();
  assert.deepEqual(await visible(p),['replies']);
  await enable(p);
  await p.reload();
  assert.deepEqual(await visible(p),['replies',...lists]);
  await p.evaluate(()=>Pools.commit('Long supplier name',s=>{
    s.settings.theme='dark';
    s.materials[0].supplier='x'.repeat(120);
  }));
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
    [...document.querySelectorAll('.widget-list,.widget-list .inbox-rows')].every(el=>el.scrollWidth<=el.clientWidth+1)));
  await panel(p,'materials').getByRole('button',{name:'Review'}).first().tap();
  await p.getByRole('heading',{name:'Edit material'}).waitFor();
});

test('Office widgets open the exact order, unowned step and pending scope change',async t=>{
  const p=await dashboard(t);
  assert.deepEqual(await visible(p),['stats','active','available','attention','schedule']);
  await p.evaluate(()=>Pools.commit('Unassign excavation',s=>{
    const task=s.jobs.flatMap(j=>j.tasks).find(step=>step.title==='Stake out the pool and excavate');
    Object.assign(task,{ownerId:'',who:''});
  },{quiet:true}));
  await enable(p);
  const materials=panel(p,'materials'),crew=panel(p,'gaps'),approvals=panel(p,'approvals');
  const tile=materials.locator('[data-w-job]').filter({hasText:'Glass waterline tile'});
  const order=await tile.innerText();
  assert.match(order,/740 Maple Fern Way/);
  assert.match(order,/Needed by/);
  assert.match(order,/Triangle Tile Supply/);
  assert.doesNotMatch(await materials.innerText(),/LED waterfall lights|Ceramic mosaic/);
  await tile.getByRole('button',{name:'Review'}).click();
  assert.equal(await p.locator('dialog input[name=name]').inputValue(),'Glass waterline tile');
  await p.keyboard.press('Escape');

  const task=crew.locator('[data-w-job]').filter({hasText:'Stake out the pool and excavate'});
  await task.getByRole('button',{name:'Assign'}).click();
  await p.locator('dialog select[name=owner]').selectOption({label:'Jordan Lee'});
  await p.getByRole('button',{name:'Save assignment'}).click();
  assert.equal(await task.count(),0);
  assert.ok(await p.evaluate(()=>Pools.state.jobs.some(j=>j.tasks.some(t=>t.title==='Stake out the pool and excavate'&&Pools.person(t.ownerId)?.name==='Jordan Lee'))));

  assert.match(await approvals.innerText(),/Waterfall lights add-on/);
  assert.match(await approvals.innerText(),/Scope change/);
  assert.doesNotMatch(await approvals.innerText(),/second walk gate/);
  await approvals.getByRole('link',{name:'Review'}).first().click();
  await p.getByRole('heading',{name:'Waterfall lights add-on'}).waitFor();
  assert.match(await p.locator('main').innerText(),/Waiting for a decision/);
});

test('Office lists skip archived work and obsolete offers, and retain useful empty states',async t=>{
  const p=await dashboard(t);
  await enable(p);
  const saved=await p.evaluate(()=>Pools.commit('Review test offers',s=>{
    const pending=s.quotes.find(q=>q.status==='sent');
    pending.reviewLink=true;
    const archived=s.jobs.find(j=>j.archived);
    s.quotes.push({...pending,id:Pools.uid(),title:'Old revision',reviewLink:false,supersededBy:pending.id},
      {...pending,id:Pools.uid(),title:'Archived offer',jobId:archived.id,baseId:'',taskId:'',reviewLink:false});
    for(const j of s.jobs.filter(j=>!j.archived)){
      j.leadId ||= s.people[0].id;
      for(const step of j.tasks)step.ownerId ||= s.people[0].id;
    }
    for(const a of s.appts)if(!Pools.crewFor(a,s))a.crewId=s.people[0].id;
    for(const m of s.materials)Object.assign(m,{status:'delivered',qtyPending:false,needsReview:false});
  }));
  assert.ok(saved,await p.locator('#toast').textContent());
  assert.match(await panel(p,'materials').innerText(),/No orders/);
  assert.match(await panel(p,'gaps').innerText(),/No crew gaps/);
  assert.match(await panel(p,'approvals').innerText(),/No quotes/);
});

test('A missing lead, unstaffed visit and pending base quote are actionable independently',async t=>{
  const p=await dashboard(t);
  await enable(p);
  const saved=await p.evaluate(()=>Pools.commit('New visit',s=>{
    const job=s.jobs.find(j=>j.address==='3509 White Oak Bend');
    const task=job.tasks.find(step=>step.title==='Stake out the pool and excavate');
    Object.assign(task,{ownerId:'',who:''});
    job.leadId='';
    const visit={id:Pools.uid(),title:'Check access',date:Pools.dayOffset(1),time:'08:30',jobId:job.id,crewId:'',internal:true};
    s.appts.push(visit,{...visit,id:Pools.uid(),title:'Linked visit',taskId:task.id,time:'09:00'});
    s.quotes.push({id:Pools.uid(),jobId:job.id,title:'Separate project',status:'sent',date:Pools.ymd(),cents:360000});
  }));
  assert.ok(saved,await p.locator('#toast').textContent());
  const crew=panel(p,'gaps');
  assert.doesNotMatch(await crew.innerText(),/Linked visit/);
  await crew.locator('[data-w-job]').filter({hasText:'Job lead'}).getByRole('button',{name:'Assign'}).click();
  await p.getByRole('heading',{name:'Assign crew'}).waitFor();
  await p.keyboard.press('Escape');
  await crew.locator('[data-w-job]').filter({hasText:'Check access'}).getByRole('button',{name:'Assign'}).click();
  assert.equal(await p.locator('dialog [name=title]').inputValue(),'Check access');
  await p.keyboard.press('Escape');
  const quote=panel(p,'approvals').locator('[data-w-job]').filter({hasText:'Separate project'});
  assert.match(await quote.innerText(),/Quote · \$3,600/);
  await quote.getByRole('link',{name:'Review'}).click();
  await p.getByRole('heading',{name:'Separate project'}).waitFor();
});
