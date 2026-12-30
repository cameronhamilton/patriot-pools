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

async function office(t){
  const page=await browser.newPage({viewport:{width:1366,height:900},reducedMotion:'reduce'});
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
  const company=page.locator('#prefs [name=company]');
  const saved=await records(page);
  const wide=await tab(page,'Jobs').boundingBox();
  assert.equal(await collapse.getAttribute('aria-expanded'),'true');
  await company.fill('Draft company');
  await collapse.click();
  assert.equal(await expand.getAttribute('aria-expanded'),'false');
  assert.equal(await company.inputValue(),'Draft company');
  assert.equal(await records(page),saved);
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
  assert.equal(await page.locator('.day-stops button').count(),3);
  const delivery=await page.evaluate(()=>Pools.state.appts.find(a=>a.title==='Tile drop-off').date);
  const target=page.locator('.schedule-week [data-id="'+delivery+'"]');
  await target.click();
  assert.equal(await target.getAttribute('aria-pressed'),'true');
  assert.match(await page.locator('.day-stops').innerText(),/Tile drop-off/);
  await page.locator('.day-schedule a').click();
  assert.equal(new URL(page.url()).hash,'#/cal/'+delivery);
});

test('Compact rows explain step readiness and pulse only on a changed status',async t=>{
  const page=await office(t);
  await tab(page,'Dashboard').click();
  const signals=page.locator('.active-job .step-signal');
  assert.deepEqual(await signals.allTextContents(),['Delivery due','Ready','Blocked','In progress']);
  assert.equal(await page.locator('.step-signal.changed').count(),0);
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
  await block(3);
  assert.equal(await page.locator('.step-signal.changed').count(),1);
  assert.equal(await signals.nth(3).locator('i').evaluate(el=>getComputedStyle(el).animationIterationCount),'2');
  await page.locator('.schedule-week button').nth(1).click();
  assert.equal(await page.locator('.step-signal.changed').count(),0);
});
