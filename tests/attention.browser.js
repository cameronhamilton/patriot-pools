'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const serve=require('../scripts/serve');

let server,browser;
before(async()=>{
  server=serve();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  browser=await chromium.launch({channel:'chrome'}).catch(()=>chromium.launch());
});
after(async()=>{await browser?.close();server?.close()});
async function dashboard(t) {
  const p=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];
  p.on('pageerror',err=>errors.push(err.message));
  t.after(async()=>{await p.close();assert.deepEqual(errors,[])});
  p.setDefaultTimeout(6000);
  await p.goto('http://127.0.0.1:'+server.address().port+'/patriot-pools/',{timeout:15000});
  const widget=p.locator('[data-widget=attention]');
  const row=title=>widget.locator('.inbox-rows>[data-w-job]').filter({hasText:title});
  return {p,widget,row};
}

test('Urgent work from all open jobs reaches the default widget and opens the exact visit or order',async t=>{
  const {p,widget,row}=await dashboard(t);
  assert.ok(await widget.isVisible());
  assert.match(await p.locator('.active-job').first().innerText(),/Decking & Finishes/);
  assert.match(await widget.innerText(),/Steel inspection/);
  assert.match(await widget.innerText(),/Blocked/);
  const jobId=await p.evaluate(()=>{
    const j=Pools.state.jobs.find(job=>!job.archived&&!Pools.state.board.jobIds.includes(job.id));
    Pools.commit('Outstanding items',s=>{
      const tomorrow=Pools.dayOffset(1);
      const visit={jobId:j.id,date:tomorrow,time:'18:30',internal:true,type:'visit'};
      s.appts.push({...visit,id:Pools.uid(),title:'Unstaffed visit'},
        {...visit,id:Pools.uid(),title:'Later visit',date:Pools.dayOffset(4)},
        {...visit,id:Pools.uid(),title:'Completed visit',outcome:'Visited'});
      const material={jobId:j.id,qty:'',unit:'',status:'ordered',needBy:tomorrow};
      s.materials.push({...material,id:Pools.uid(),name:'Blue pool tile',qtyPending:true,qtyDue:Pools.ymd(),deliveryDate:Pools.dayOffset(5)},
        {...material,id:Pools.uid(),name:'Routine order',status:'order',needBy:Pools.dayOffset(8)},
        {...material,id:Pools.uid(),name:'Archived order',status:'order',jobId:s.jobs.find(job=>job.archived).id},
        {...material,id:Pools.uid(),name:'Unapproved scope',status:'order',jobId:s.quotes[1].jobId,quoteId:s.quotes[1].id});
    },{quiet:true});
    return j.id;
  });
  assert.equal(await row('Unstaffed visit').getAttribute('data-w-job'),jobId);
  assert.equal(await row('Blue pool tile').count(),1,'One actionable row covers multiple issues with one material');
  assert.doesNotMatch(await widget.innerText(),/Later visit|Completed visit|Routine order|Archived order|Unapproved scope/);
  await row('Blue pool tile').getByRole('button',{name:'Review'}).click();
  assert.equal(await p.locator('dialog [name=name]').inputValue(),'Blue pool tile');
  await p.keyboard.press('Escape');
  await row('Unstaffed visit').getByRole('button',{name:'Assign'}).click();
  assert.equal(await p.locator('dialog [name=title]').inputValue(),'Unstaffed visit');
  await p.locator('dialog [name=crewId]').selectOption(await p.evaluate(id=>Pools.job(id).memberIds[0],jobId));
  await p.getByRole('button',{name:'Save appointment'}).click();
  assert.equal(await row('Unstaffed visit').count(),0);
  await widget.getByRole('link',{name:'View all'}).click();
  const all=p.locator('#attention');
  await all.waitFor();
  assert.match(await all.innerText(),/Routine order/);
  assert.doesNotMatch(await all.innerText(),/Archived order|Unapproved scope/);
});

test('View all keeps the widget urgency labels and red styling alongside dates and job links',async t=>{
  const {p,widget,row}=await dashboard(t);
  await p.evaluate(()=>Pools.commit('Add overdue material',s=>{
    s.materials.push({id:Pools.uid(),jobId:s.jobs[0].id,name:'Overdue coping',qty:'8',unit:'boxes',
      status:'ordered',needBy:Pools.dayOffset(-1)});
  },{quiet:true}));
  const labels=section=>section.locator('.widget-late').evaluateAll(items=>
    items.map(el=>[el.closest('[data-w-job]').dataset.wJob,el.textContent,getComputedStyle(el).color]));
  const expected=await labels(widget);
  assert.equal(await row('Overdue coping').locator('.widget-late').innerText(),'Overdue');
  assert.equal(await row('Overdue coping').locator('.widget-late').evaluate(el=>{
    const color=getComputedStyle(el).color;
    el.style.color='var(--danger-fg)';
    return color===getComputedStyle(el).color;
  }),true);
  await widget.getByRole('link',{name:'View all'}).click();
  const all=p.locator('#attention');
  await all.waitFor();
  assert.deepEqual(await labels(all),expected);
  const overdue=all.locator('[data-w-job]').filter({hasText:'Overdue coping'});
  assert.match(await overdue.locator('.sub').innerText(),/^Overdue · Needed by /);
  assert.equal(await overdue.locator('.board-link').count(),1);
  assert.doesNotMatch(await all.innerText(),/Blocked · Blocked|No crew · No crew|Retry needed · Retry needed/);
  await p.locator('button[data-id=tasks]').click();
  assert.equal(await overdue.locator('.widget-late').innerText(),'Overdue');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
});

test('Deadline alerts and unanswered customers clear when handled, with ordinary reminders still in View all',async t=>{
  const {p,widget,row}=await dashboard(t);
  p.on('dialog',d=>d.accept());
  const saved=await p.evaluate(()=>Pools.commit('Follow-ups',s=>{
    const j=s.jobs[0];
    j.partial={date:Pools.ymd(),ownerId:j.leadId,note:'Confirm site handover'};
    s.dms.push({id:Pools.uid(),at:Date.now()-2*86400000,from:'client',jobId:j.id,body:'Private question'},
      {id:Pools.uid(),at:Date.now(),from:'client',jobId:j.id,body:'Second question'});
    s.outbox.push({key:'missing-mail',jobId:j.id,status:'failed',milestoneId:'finishes',queuedAt:Date.now()});
    s.quotes.find(q=>q.jobId===j.id&&q.status==='accepted').reviewSchedule=true;
    const visit={jobId:j.id,crewId:j.leadId,date:Pools.ymd(),time:'11:45',duration:15,internal:true,type:'visit'};
    for(const title of ['First booking','Second booking'])s.appts.push({...visit,id:Pools.uid(),title});
  },{quiet:true}));
  assert.ok(saved,await p.locator('#toast').textContent());
  const text=await widget.innerText();
  assert.match(text,/Partial handover/);
  assert.match(text,/Review dates/);
  assert.match(text,/Retry needed/);
  assert.match(text,/Crew overlap/);
  assert.doesNotMatch(text,/Private question|Second question|Gate code/);
  assert.equal(await row('Reply to Delia').count(),1);
  await row('Reply to Delia').getByRole('link',{name:'Reply'}).click();
  await p.getByRole('button',{name:'Mark handled'}).click();
  await p.evaluate(()=>Pools.go('dash'));
  assert.equal(await row('Reply to Delia').count(),0);
  await p.evaluate(()=>Pools.commit('Resolve',s=>{
    s.dms=[];s.appts=[];s.materials=[];s.outbox=[];
    for(const j of s.jobs){
      delete j.partial;
      delete j.startApptId;
      for(const task of j.tasks)if(task.status==='blocked')task.status='todo';
    }
    for(const q of s.quotes)delete q.reviewSchedule;
  },{quiet:true}));
  assert.match(await widget.innerText(),/No urgent items/);
  await widget.getByRole('link',{name:'View all'}).click();
  await p.locator('#attention').waitFor();
  assert.match(await p.locator('#attention').innerText(),/Update from/);
});
