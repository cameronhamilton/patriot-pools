'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const serve=require('../scripts/serve.js');

let server,browser,origin;
before(async()=>{
  server=serve();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  origin='http://127.0.0.1:'+server.address().port+'/patriot-pools/';
  browser=await chromium.launch({channel:'chrome'}).catch(()=>chromium.launch());
});
after(async()=>{
  await browser?.close();
  server?.close();
});

async function office(t,mobile=false){
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1366,height:900},reducedMotion:'reduce',isMobile:mobile,hasTouch:mobile});
  const errors=[];
  page.setDefaultTimeout(4500);
  page.on('pageerror',err=>errors.push(err.message));
  t.after(async()=>{
    await page.close();
    assert.deepEqual(errors,[],'Uncaught page exceptions');
  });
  await page.goto(origin+'#/settings');
  return page;
}
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const tab=(page,name)=>page.locator('nav').getByRole('link',{name,exact:true});
const records=page=>page.evaluate(()=>localStorage.getItem(Pools.KEY));

test('Switch view stays at the upper right across demo roles and sidebar sizes',async t=>{
  const page=await office(t);
  const switcher=button(page,'Switch view');
  await tab(page,'Crew').click();
  assert.equal(await page.locator('main h1').innerText(),'Crew members');
  const check=async width=>{
    await page.setViewportSize({width,height:800});
    // Crossing the phone breakpoint replaces the office header. Wait for the
    // new menu before resolving the switcher to avoid measuring a detached node.
    await page.waitForFunction(()=>Pools.role!=='admin' ||
      !!document.querySelector('#chrome [data-more]')===matchMedia('(max-width:900px)').matches);
    assert.ok(await switcher.evaluate(el=>{
      const header=document.querySelector('#chrome');
      const box=el.getBoundingClientRect();
      const right=header.getBoundingClientRect().right-parseFloat(getComputedStyle(header).paddingRight);
      return !el.closest('.office-rail')&&box.top>=0&&box.bottom<=header.getBoundingClientRect().bottom&&
        Math.abs(right-box.right)<1&&box.height>=44&&header.scrollWidth<=header.clientWidth&&
        el.innerText.includes(Pools.actorName())&&el.innerText.includes('Switch view');
    }),await page.locator('body').getAttribute('data-persona')+' at '+width);
  };
  await check(1366);
  await button(page,'Collapse sidebar').click();
  await check(1366);
  await button(page,'Expand sidebar').click();
  for(const role of ['worker','customer','admin']){
    for(const width of [1366,901,390,320])await check(width);
    await switcher.click();
    const dialog=page.getByRole('dialog',{name:'View as'});
    await dialog.getByLabel('Demo view').selectOption(role);
    await button(page,'Open view').click();
    assert.equal(await page.locator('body').getAttribute('data-persona'),role);
  }
});

test('Long job addresses and customer names stay above dashboard actions on phones',async t=>{
  const page=await office(t);
  await page.evaluate(()=>{
    Pools.commit('Long project',s=>{
      const j=s.jobs.find(j=>j.id===s.board.jobIds[0]);
      j.address='193 South Heritage Meadows Avenue, Unit 204, Charlotte NC 28000';
      j.client='Alexandria and Hannah Lovelace';
      Pools.progress(j).next.title='Check all plumbing valves before water startup';
    },{quiet:true});
    Pools.go('dash');
  });
  for(const width of [320,390,600]){
    await page.setViewportSize({width,height:750});
    assert.ok(await page.locator('.active-job').first().evaluate(card=>{
      const name=card.querySelector('.job-address .grow').getBoundingClientRect();
      const status=card.querySelector('.step-signal').getBoundingClientRect();
      return name.top>=card.getBoundingClientRect().top && name.bottom<=status.top && document.body.scrollWidth<=innerWidth;
    }));
  }
});

test('Sidebar width persists independently of office records and unsaved fields',async t=>{
  const page=await office(t);
  const collapse=button(page,'Collapse sidebar'), expand=button(page,'Expand sidebar');
  const labels=page.locator('#chrome nav [data-go] > span');
  const expected=['Dashboard','Dispatch','Jobs','Calendar','Materials','Customers','Crew','Messages','Settings'];
  assert.deepEqual(await labels.allTextContents(),expected);
  const company=page.locator('#prefs [name=company]');
  const saved=await records(page);
  const wide=await tab(page,'Jobs').boundingBox();
  assert.equal(await collapse.getAttribute('aria-expanded'),'true');
  await company.fill('Draft company');
  await collapse.click();
  assert.equal(await expand.getAttribute('aria-expanded'),'false');
  assert.equal(await company.inputValue(),'Draft company');
  assert.equal(await records(page),saved);
  assert.deepEqual(await labels.allTextContents(),expected);
  const dispatch=page.locator('#chrome nav [data-go="dash/dispatch"]');
  await dispatch.click();
  assert.equal(await dispatch.getAttribute('aria-current'),'page');
  assert.equal(await page.locator('main h1').innerText(),'Dispatch');
  await tab(page,'Jobs').click();
  assert.equal(await tab(page,'Jobs').getAttribute('aria-current'),'page');
  await expand.waitFor();
  await page.reload();
  assert.equal(await expand.getAttribute('aria-expanded'),'false');
  assert.ok((await tab(page,'Jobs').boundingBox()).width<wide.width);
  await expand.click();
  await page.reload();
  assert.equal(await collapse.getAttribute('aria-expanded'),'true');
});

test('Office theme shortcut and Settings switch share the saved appearance',async t=>{
  const page=await office(t);
  const toggle=page.getByRole('switch',{name:'Dark mode',exact:true});
  const check=async dark=>{
    assert.equal(await page.locator('html').getAttribute('data-theme'),dark?'dark':'light');
    assert.equal(await toggle.getAttribute('aria-checked'),String(dark));
    await button(page,dark?'Use light mode':'Use dark mode').waitFor();
  };
  await check(false);
  await button(page,'Use dark mode').click();
  await check(true);
  await page.reload();
  await check(true);
  await button(page,'Use light mode').click();
  await check(false);
  await toggle.click();
  await check(true);
});

test('Compact sidebar preference leaves the phone tab bar usable',async t=>{
  const page=await office(t);
  await button(page,'Collapse sidebar').click();
  await page.setViewportSize({width:390,height:844});
  await page.reload();
  assert.ok(await button(page,'Expand sidebar').isHidden());
  await tab(page,'Dashboard').click();
  assert.equal(await tab(page,'Dashboard').getAttribute('aria-current'),'page');
  assert.ok((await tab(page,'Jobs').boundingBox()).y>page.viewportSize().height/2);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.setViewportSize({width:1366,height:900});
  await button(page,'Expand sidebar').waitFor();
});

test('Phone office navigation keeps five tabs and opens every More destination',async t=>{
  const page=await office(t,true);
  const nav=page.locator('#chrome nav'),more=button(page,'More'),sheet=page.getByRole('dialog',{name:'More'});
  const destinations=['Dispatch','Materials','Customers','Crew members','Settings'];
  const tabs=nav.locator('a,button');
  assert.deepEqual(await tabs.locator('span').allTextContents(),['Dashboard','Jobs','Calendar','Messages','More']);
  assert.equal(await nav.locator('[data-go=settings]').count(),0);
  assert.equal(await more.getAttribute('aria-current'),'page');
  await page.locator('[data-session=switch]').tap();
  await button(page,'Cancel').tap();
  for(const [width,height] of [[320,568],[390,844],[844,390]]){
    await page.setViewportSize({width,height});
    assert.ok(await tabs.evaluateAll(els=>els.every(el=>el.clientWidth>=44&&el.clientHeight>=44&&el.scrollWidth<=el.clientWidth)));
    await more.tap();
    assert.deepEqual(await sheet.getByRole('link').allInnerTexts(),destinations);
    assert.ok(await sheet.evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight+1&&el.scrollWidth<=el.clientWidth));
    assert.equal(await sheet.locator('[aria-current]').innerText(),'Settings');
    await page.keyboard.press('Escape');
    assert.equal(await more.getAttribute('aria-expanded'),'false');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await page.setViewportSize({width:390,height:844});
  await more.tap();
  await page.touchscreen.tap(120,60);
  assert.ok(await sheet.isHidden());
  await more.tap();
  await sheet.getByRole('button',{name:'Close'}).tap();
  assert.ok(await sheet.isHidden());
  for(const name of destinations){
    await more.tap();
    await sheet.getByRole('link',{name,exact:true}).tap();
    assert.equal(await page.locator('main h1').first().innerText(),name);
    assert.equal(await more.getAttribute('aria-current'),'page');
    assert.ok(await sheet.isHidden());
  }
  const messages=nav.locator('[data-go=log]');
  assert.equal(await messages.locator('b').innerText(),String(await page.evaluate(()=>Pools.badges().log)));
  await messages.tap();
  assert.equal(await messages.getAttribute('aria-current'),'page');
  assert.equal(await more.getAttribute('aria-current'),null);
  await page.evaluate(()=>Pools.commit('Handle all',s=>s.dms.forEach(m=>m.handledAt=Date.now()),{quiet:true}));
  assert.equal(await messages.locator('b').count(),0);
  await more.tap();
  await page.setViewportSize({width:1280,height:720});
  await tab(page,'Settings').waitFor();
  assert.ok(await sheet.isHidden());
  assert.equal(await more.count(),0);
});

test('Quick search opens a job without activating the previous toolbar control',async t=>{
  const page=await office(t);
  await button(page,'Use dark mode').click();
  await page.keyboard.press('Control+k');
  const field=page.getByRole('searchbox',{name:'Search jobs and customers'});
  await field.fill('Delia Fairmont');
  await field.press('Enter');
  assert.match(await page.locator('main h1').innerText(),/740 Maple Fern Way/);
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  assert.equal(await page.locator('dialog[open]').count(),0);
});

test('The seven-day schedule and calendar link follow the selected day',async t=>{
  const page=await office(t);
  await tab(page,'Dashboard').click();
  const days=page.locator('.schedule-week button');
  assert.equal(await days.count(),7);
  assert.equal(await days.first().getAttribute('aria-pressed'),'true');
  const {today,delivery}=await page.evaluate(()=>({
    today:Pools.state.appts.filter(a=>a.date===Pools.ymd()).length,
    delivery:Pools.state.appts.find(a=>a.title==='Tile drop-off').date
  }));
  assert.equal(await page.locator('.day-stops button').count(),today);
  const target=page.locator('.schedule-week [data-id="'+delivery+'"]');
  await target.click();
  assert.equal(await target.getAttribute('aria-pressed'),'true');
  assert.match(await page.locator('.day-stops').innerText(),/Tile drop-off/);
  await page.locator('.day-schedule a').click();
  assert.equal(new URL(page.url()).hash,'#/cal/'+delivery);
});

test('In-progress jobs pulse continuously and status changes pulse twice with motion enabled',async t=>{
  const page=await office(t);
  await tab(page,'Dashboard').click();
  const signals=page.locator('.active-job .step-signal');
  assert.deepEqual(await signals.allTextContents(),['Delivery due','Ready','Blocked','In progress']);
  assert.equal(await page.locator('.step-signal.changed').count(),0);
  assert.equal(await signals.nth(3).locator('i').evaluate(el=>getComputedStyle(el).animationName),'none');
  await signals.nth(2).click();
  assert.match(await page.locator('dialog').innerText(),/inspection/i);
  await page.keyboard.press('Escape');
  const block=index=>page.evaluate(i=>Pools.commit('Test delay',s=>{
    const job=s.jobs.find(j=>j.id===s.board.jobIds[i]);
    Object.assign(Pools.progress(job,false,s).next,{status:'blocked',reason:'Weather delay'});
  },{quiet:true}),index);
  await block(1);
  assert.equal(await signals.nth(1).innerText(),'Blocked');
  assert.equal(await signals.nth(1).locator('i').evaluate(el=>getComputedStyle(el).animationName),'none');
  await page.emulateMedia({reducedMotion:'no-preference'});
  assert.equal(await signals.nth(3).locator('i').evaluate(el=>getComputedStyle(el).animationIterationCount),'infinite');
  await block(3);
  assert.equal(await page.locator('.step-signal.changed').count(),1);
  assert.equal(await signals.nth(3).locator('i').evaluate(el=>getComputedStyle(el).animationIterationCount),'2');
  await page.locator('.schedule-week button').nth(1).click();
  assert.equal(await page.locator('.step-signal.changed').count(),0);
});
