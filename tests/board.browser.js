const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const serve=require('../scripts/serve');

async function workspace(t) {
  const server=serve();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const b=await chromium.launch({channel:'chrome'}).catch(()=>chromium.launch());
  t.after(()=>b.close());
  const context=await b.newContext({viewport:{width:1280,height:720}});
  const errors=[];
  context.setDefaultTimeout(4500);
  context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
  t.after(()=>assert.deepEqual(errors,[]));
  const p=await context.newPage();
  const url='http://127.0.0.1:'+server.address().port+'/patriot-pools/';
  await p.goto(url);
  const click=selector=>p.locator(selector).first().click();
  return {context,p,click,url};
}
const labels=p=>p.locator('article h2').allTextContents();
const order=p=>p.locator('.active-job .board-link').allTextContents();

test('Drag, assign, prioritize and undo on the laptop while the lobby shows only anonymous project data',async t=>{
  const {context,p,click}=await workspace(t);
  const pending=context.waitForEvent('page');
  await click('a[href="lobby.html"]');
  const tv=await pending;
  await tv.getByText('No active projects on display').waitFor();
  await p.bringToFront();
  const row=p.locator('.available-job').first();
  await p.locator('#job-search').fill('maple');
  assert.equal(await p.locator('.available-job:visible').count(),1);
  await row.dragTo(p.locator('.board-empty'));
  await tv.getByText('Pool 001').waitFor({timeout:2000});
  assert.match(await p.locator('.active-job').innerText(),/5 of 7/);
  assert.match(await tv.locator('article').innerText(),/50%/);
  await click('[data-board=assign]');
  const members=p.locator('input[name=members]');
  await members.nth(0).check();
  await members.nth(1).check();
  await p.selectOption('select[name=lead]',{index:1});
  await p.selectOption('select[name=owner]',{index:2});
  await click('[form=off-form]');
  await tv.getByText('Crew 1').waitFor({timeout:2000});
  await click('[data-board=assign]');
  await p.selectOption('select[name=lead]',{index:2});
  await click('[form=off-form]');
  await tv.getByText('Crew 2').waitFor({timeout:2000});
  assert.deepEqual(await p.evaluate(()=>{
    const j=Pools.state.jobs[0];
    return [j.memberIds.length,j.leadId===Pools.state.people[1].id,Pools.progress(j).next.ownerId===j.leadId];
  }),[2,true,true]);
  await p.locator('#job-search').clear();
  await p.locator('[data-board=add]').first().press('Enter');
  const cards=p.locator('.active-job');
  await cards.last().locator('.grip').dragTo(cards.first(),{targetPosition:{x:20,y:45}});
  const desired=['482 Bramblewood Court','740 Maple Fern Way'];
  assert.deepEqual(await order(p),desired);
  await p.locator('[data-board=down]').first().press('Enter');
  assert.deepEqual(await order(p),desired.slice().reverse());
  await p.locator('[data-board=up]').last().press('Enter');
  await click('[data-board=remove]');
  assert.equal(await cards.count(),1);
  assert.equal(await p.locator('.available-job').count(),3);
  await click('#toast button');
  await p.reload();
  await tv.reload();
  assert.deepEqual(await order(p),desired);
  assert.deepEqual(await labels(tv),['Pool 002','Pool 001']);
  assert.match(await cards.last().innerText(),/Brightline Builders/);
  await click('[data-board=preview]');
  await p.frameLocator('.lobby-frame').getByText('Pool 002').waitFor();
  await click('[data-close]');
  await click('nav [data-go=log]');
  const snapshot=await p.evaluate(()=>JSON.parse(localStorage.getItem('pp.lobby.1')));
  assert.deepEqual(Object.keys(snapshot).sort(),['at','cards','theme','version']);
  for(const card of snapshot.cards) assert.deepEqual(Object.keys(card).sort(),['crew','label','phase','progress']);
  assert.equal(await tv.evaluate(()=>typeof globalThis.Pools),'undefined');
  assert.equal(await tv.locator('button,a,form,input,main img').count(),0);
  const logo=tv.locator('img');
  assert.equal(await logo.count(),1);
  assert.equal(await logo.getAttribute('alt'),'Patriot Pools & Spas');
  assert.equal(await logo.getAttribute('src'),'assets/patriot-pools-logo.webp');
  await logo.evaluate(el=>el.decode());
  assert.doesNotMatch(await tv.locator('body').innerText()+JSON.stringify(snapshot),/Bramblewood|Delia|Maple|Brightline|tile|rowan|@/i);
});

test('The lobby rejects private labels and updates after a crew member completes an assigned step',async t=>{
  const {p,click}=await workspace(t);
  await click('[data-board=add]');
  await click('[data-board=labels]');
  for(const text of ['Delia Fairmont','482 Bramblewood Court','(555) 010-0142','custom@example.com']){
    await p.fill('[name=project]',text);
    await click('[form=labels]');
    assert.match(await p.locator('#toast').textContent(),/anonymous/);
  }
  await p.fill('[name=project]','Blue Lagoon');
  await click('[form=labels]');
  await click('[data-board=owner]');
  await p.selectOption('select[name=owner]',{index:1});
  await click('[form=off-form]');
  const snapshot=await p.evaluate(()=>{
    const j=Pools.state.jobs[0],t=Pools.progress(j).next;
    Pools.switchView('worker',t.ownerId);
    Pools.changeStatus(j.id,t.id,'done');
    return JSON.parse(localStorage.getItem(Pools.displayKey)).cards[0];
  });
  assert.equal(snapshot.label,'Blue Lagoon');
  assert.equal(snapshot.progress,75);
  await p.evaluate(()=>Pools.switchView('customer',Pools.state.jobs[0].id));
  assert.equal(await p.locator('#toast button').count(),0);
  assert.match(await p.locator('main').innerText(),/3 of 4 steps complete/);
});

test('Seven projects rotate, recover after a stale connection and disappear from display on archive',async t=>{
  const {context,p,url}=await workspace(t);
  await p.evaluate(()=>Pools.commit('Test board',s=>{
    for(let n=5;n<=7;n++)s.jobs.push(Pools.initJob({address:'Private '+n,id:Pools.uid()},s));
    s.board.jobIds=s.jobs.map(j=>j.id);
  }));
  const tv=await context.newPage();
  await tv.clock.install();
  await tv.goto(url+'lobby.html');
  assert.equal((await labels(tv)).length,6);
  assert.equal(await tv.evaluate(()=>document.documentElement.scrollHeight),720);
  await tv.clock.fastForward(12500);
  await tv.getByText('Page 2 of 2').waitFor();
  assert.deepEqual(await labels(tv),['Pool 007']);
  await p.evaluate(()=>Pools.commit('Archive',s=>{s.jobs[6].archived=true}));
  await tv.getByText('Page 1 of 1').waitFor();
  assert.equal((await labels(tv)).length,6);
  await tv.clock.fastForward(61000);
  await tv.locator('footer .paused').waitFor();
  await tv.clock.setFixedTime(new Date());
  await p.evaluate(()=>Pools.publishBoard());
  await tv.locator('footer .live').waitFor();
  await p.evaluate(()=>localStorage.setItem('pp.lobby.1','{"version":99}'));
  await tv.getByText('Waiting for the project board').waitFor();
  assert.equal((await labels(tv)).length,0);
  await p.evaluate(()=>Pools.publishBoard());
  await tv.getByText('Pool 001').waitFor();
});

test('Quota failure and a second editor cannot replace the saved board or publish a rejected change',async t=>{
  const {context,p,click,url}=await workspace(t);
  const second=await context.newPage();
  await second.goto(url);
  await second.locator('[data-session=take]').waitFor();
  await second.locator('[data-board=add]').first().click();
  assert.match(await second.locator('#toast').innerText(),/read-only/);
  await p.evaluate(()=>{
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k===Pools.KEY)throw new DOMException('Full','QuotaExceededError');
      write.call(this,k,v);
    };
  });
  await click('[data-board=add]');
  assert.match(await p.locator('#toast').innerText(),/Save failed/);
  assert.equal(await p.locator('.active-job').count(),0);
  assert.deepEqual(await p.evaluate(()=>[JSON.parse(localStorage.getItem(Pools.KEY)).board.jobIds,JSON.parse(localStorage.getItem(Pools.displayKey)).cards]),[[],[]]);
  await second.locator('[data-session=take]').click();
  await p.locator('[data-session=take]').waitFor();
  await second.locator('[data-board=add]').first().click();
  await p.locator('.active-job').waitFor();
  await click('[data-board=remove]');
  assert.match(await p.locator('#toast').innerText(),/read-only/);
  assert.equal(await second.locator('.active-job').count(),1);
});

test('A suspended editor keeps an open draft, then reloads the winning change before updating the TV',async t=>{
  const {context,p,click,url}=await workspace(t);
  await click('[data-board=add]');
  await click('[data-board=labels]');
  await p.fill('#labels [name=project]','Draft on the first laptop');
  const second=await context.newPage();
  await second.goto(url);
  await second.locator('[data-session=take]').click();
  await second.locator('[data-board=labels]').click();
  await second.fill('#labels [name=project]','Ocean Blue');
  await second.click('[form=labels]');
  await p.getByText(/This record changed/).waitFor();
  await second.close();
  await p.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
  assert.equal(await p.locator('#labels [name=project]').inputValue(),'Draft on the first laptop');
  await click('[form=labels]');
  assert.match(await p.locator('#toast').innerText(),/out of date/);
  await click('[data-close]');
  await p.getByText('Ocean Blue').waitFor();
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem(Pools.displayKey)).cards[0].label),'Ocean Blue');
});

test('Dashboard review opens the precise submission and Back retains the board and current filter',async t=>{
  const {p,click}=await workspace(t);
  const target=await p.evaluate(()=>{
    const jobId=Pools.state.jobs[0].id,id=Pools.uid();
    Pools.commit('Private sample',s=>s.updates.push({jobId,id,at:Date.now(),by:'Crew',text:'Review me',photos:[]}));
    return id;
  });
  await p.fill('#job-search','maple');
  await click('[data-board=filter][data-id=updates]');
  await click('#attention a.btn');
  assert.ok(p.url().endsWith('/upd/'+target));
  await click('button[data-back]');
  await p.locator('#job-search').waitFor();
  assert.equal(await p.locator('#job-search').inputValue(),'maple');
  assert.equal(await p.locator('.available-job:visible').count(),1);
});

test('Older tabs recognize the version marker and reload after the user chooses to update',async t=>{
  const {p,url}=await workspace(t);
  // Simulate a new index at the same path, using the pattern supported by v4.
  const html=await (await p.request.get(url)).text();
  const current=html.match(/const VERSION = '([^']+)'/)[1];
  await p.route(url,route=>route.fulfill({contentType:'text/html',body:html.replace(current,'test-upgrade')}));
  await p.evaluate(()=>Pools.checkUpdate(true));
  await p.getByRole('button',{name:'Reload'}).click();
  await p.waitForFunction(()=>typeof VERSION!=='undefined' && VERSION==='test-upgrade');
  // The inline version marker precedes the deferred dashboard render.
  await p.locator('.available-job').first().waitFor();
  assert.equal(await p.locator('.available-job').count(),4);
});

test('Mobile contact creation and explicit merge keep jobs distinct and preserve their records',async t=>{
  const {p,click}=await workspace(t);
  await p.setViewportSize({width:390,height:844});
  await click('nav [data-go=cust]');
  await click('[data-office=contact]');
  await p.fill('#off-form [name=client]','Sample contact');
  await click('[form=off-form]');
  assert.equal(await p.evaluate(()=>Pools.state.jobs.length),4);
  assert.equal(await p.locator('[data-office=start]').count(),1);
  const records=()=>p.evaluate(()=>JSON.stringify([Pools.state.jobs.map(j=>[j.id,j.address]),Pools.state.dms,Pools.state.publications,Pools.state.quotes]));
  const before=await records();
  const [a,b]=await p.evaluate(()=>Pools.state.jobs.map(j=>j.customerId));
  for(const from of [a,b]){
    await click('[data-office=merge]');
    await p.selectOption('select[name=from]',from);
    await click('[form=off-form]');
  }
  assert.equal(await records(),before);
  assert.equal(await p.evaluate(()=>Pools.state.jobs[0].customerId===Pools.state.jobs[1].customerId),true);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
  await click('#toast button');
  assert.equal(await p.evaluate(()=>Pools.state.jobs[0].customerId===Pools.state.jobs[1].customerId),false);
});
