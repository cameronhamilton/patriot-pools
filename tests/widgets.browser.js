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

async function dashboard(t,width=1440,platform){
  const userAgent=platform && 'Mozilla/5.0 ('+platform+') AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36';
  const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce',hasTouch:width<600,userAgent});
  const errors=[];
  page.setDefaultTimeout(4500);
  page.on('pageerror',err=>errors.push(err.message));
  t.after(async()=>{
    await page.close();
    assert.deepEqual(errors,[],'Uncaught page exceptions');
  });
  await page.goto(origin);
  await page.evaluate(()=>document.fonts.ready);
  return page;
}
const defaults=['stats','active','schedule','available','lobby'];
const widgets=p=>p.locator('.board-home [data-widget]:visible').evaluateAll(nodes=>nodes.map(n=>n.dataset.widget));
const records=p=>p.evaluate(()=>localStorage.getItem(Pools.KEY));
const customize=p=>p.getByRole('button',{name:'Customize dashboard',exact:true});
const row=(p,key)=>p.locator('[data-widget-row="'+key+'"]');
const action=(scope,key)=>scope.locator('[data-widget-action="'+key+'"]');
const checkbox=(p,key)=>row(p,key).getByRole('checkbox');

test('Visible dashboard panels line up across each desktop row as the job list grows',async t=>{
  const p=await dashboard(t);
  const aligned=async(left,right)=>{
    const a=await p.locator(left).boundingBox(),b=await p.locator(right).boundingBox();
    assert.ok(a&&b&&a.x+a.width<=b.x,'Expected side-by-side panels');
    assert.ok(Math.abs(a.y-b.y)<=1,left+' and '+right+' tops differ');
    assert.ok(Math.abs((a.y+a.height)-(b.y+b.height))<=1,left+' and '+right+' bottoms differ');
  };
  for(let jobs=4;jobs<=6;jobs++){
    if(jobs>4)await p.locator('.available-job [data-board=add]').first().click();
    assert.equal(await p.locator('.active-job').count(),jobs);
    for(const width of [1440,1280]){
      await p.setViewportSize({width,height:900});
      await aligned('.active-grid','.day-schedule');
      await aligned('.pool-rail','.lobby-control');
    }
  }
});

test('Hide, add, move and reset widgets without changing job records or board priorities',async t=>{
  const p=await dashboard(t),saved=await records(p);
  assert.deepEqual(await widgets(p),defaults);
  await customize(p).click();
  await checkbox(p,'lobby').uncheck();
  await p.keyboard.press('Escape');
  assert.deepEqual(await widgets(p),defaults);
  await customize(p).click();
  assert.equal(await checkbox(p,'lobby').isChecked(),true);
  await checkbox(p,'available').uncheck();
  await checkbox(p,'replies').check();
  await action(row(p,'schedule'),'up').click();
  await action(p,'save').click();
  const changed=['stats','schedule','active','lobby','replies'];
  assert.deepEqual(await widgets(p),changed);
  await p.reload();
  assert.deepEqual(await widgets(p),changed);
  assert.equal(await records(p),saved);
  await customize(p).click();
  await action(p,'reset').click();
  await action(p,'save').click();
  await p.reload();
  assert.deepEqual(await widgets(p),defaults);
  assert.equal(await records(p),saved);
});

test('On a phone an empty dashboard can be rebuilt and visits edited with the other widgets hidden',async t=>{
  const p=await dashboard(t,390);
  const fits=async()=>{
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    for(const panel of await p.locator('.board-home [data-widget]:visible,dialog[open] .dlg-main').all()){
      assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Widget or dialog scrolls horizontally');
    }
  };
  await fits();
  await customize(p).tap();
  await fits();
  for(const key of defaults)await checkbox(p,key).uncheck();
  await action(p,'save').tap();
  assert.deepEqual(await widgets(p),[]);
  await customize(p).tap();
  await checkbox(p,'schedule').check();
  await action(p,'save').tap();
  await p.reload();
  assert.deepEqual(await widgets(p),['schedule']);
  await fits();
  const visit=p.locator('.day-stops button').first();
  const id=await visit.getAttribute('data-id');
  await visit.tap();
  await p.locator('dialog [name=notes]').fill('Use the side entrance.');
  await p.getByRole('button',{name:'Save appointment'}).tap();
  await p.reload();
  assert.equal(await p.evaluate(id=>Pools.state.appts.find(a=>a.id===id).notes,id),'Use the side entrance.');
  assert.deepEqual(await widgets(p),['schedule']);
  await fits();
});

async function guide(p,scope=p.locator('.lobby-control')){
  await scope.getByRole('button',{name:'How to cast',exact:true}).click();
  const dialog=p.getByRole('dialog',{name:'How to cast',exact:true});
  await dialog.waitFor();
  assert.equal(await dialog.getByRole('tab').count(),2);
  assert.match(await dialog.innerText(),/Never share the office tab/i);
  assert.ok(await dialog.locator('.dlg-main').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  return dialog;
}
const method=(dialog,name)=>dialog.locator('details:visible').filter({has:dialog.page().locator('summary',{hasText:name})});
const selectedTab=(dialog,name)=>dialog.getByRole('tab',{name,selected:true,exact:true});
async function checkTab(dialog,name){
  const selected=selectedTab(dialog,name);
  assert.ok(await selected.evaluate(el=>el===document.activeElement));
  const panel=dialog.getByRole('tabpanel');
  assert.equal(await panel.count(),1);
  assert.equal(await panel.getAttribute('id'),await selected.getAttribute('aria-controls'));
}

test('Windows casting help covers Google Cast, Apple TV and HDMI, with keyboard switching to Mac',async t=>{
  const p=await dashboard(t,1440,'Windows NT 10.0; Win64; x64');
  const saved=await records(p);
  const dialog=await guide(p);
  await selectedTab(dialog,'Windows').waitFor();
  const google=method(dialog,'Google Cast');
  assert.ok(await google.evaluate(el=>el.open));
  assert.match(await dialog.innerText(),/same Wi[-‑ ]Fi/i);
  assert.match(await google.innerText(),/Cast, save, and share/);
  assert.match(await google.innerText(),/Sources[\s\S]+Cast tab/);
  assert.match(await google.innerText(),/Stop casting/i);
  const apple=method(dialog,'Apple TV');
  await apple.locator('summary').click();
  assert.match(await apple.innerText(),/software|third.party|AirPlay app/i);
  const hdmi=method(dialog,'HDMI');
  await hdmi.locator('summary').click();
  assert.match(await hdmi.innerText(),/Win(?:dows)?(?: key)?\s*\+\s*P[\s\S]+Extend/i);
  const help=method(dialog,'Troubleshooting');
  await help.locator('summary').click();
  assert.ok(await help.evaluate(el=>el.open));
  await selectedTab(dialog,'Windows').press('ArrowRight');
  await checkTab(dialog,'Mac');
  assert.match(await dialog.innerText(),/Screen Mirroring/);
  for(const [key,name] of [['ArrowLeft','Windows'],['End','Mac'],['Home','Windows']]){
    await p.keyboard.press(key);
    await checkTab(dialog,name);
  }
  assert.equal(await records(p),saved);
});

test('Mac defaults to AirPlay, keeps the address choice across tabs and opens only the TV board',async t=>{
  const p=await dashboard(t,1440,'Macintosh; Intel Mac OS X 10_15_7');
  const dialog=await guide(p);
  await selectedTab(dialog,'Mac').waitFor();
  const apple=method(dialog,'Apple TV');
  assert.ok(await apple.evaluate(el=>el.open));
  assert.match(await apple.innerText(),/Control Cent(?:er|re)[\s\S]+Screen Mirroring/);
  assert.match(await apple.innerText(),/window/i);
  const hdmi=method(dialog,'HDMI');
  await hdmi.locator('summary').click();
  assert.match(await hdmi.innerText(),/Displays/);
  const google=method(dialog,'Google Cast');
  await google.locator('summary').click();
  assert.match(await google.innerText(),/Cast tab/);
  const addresses=dialog.locator('[data-lobby-addresses]');
  await addresses.uncheck();
  await dialog.getByRole('tab',{name:'Windows'}).click();
  assert.ok(!(await addresses.isChecked()));
  assert.ok(!(await p.locator('.lobby-control [data-lobby-addresses]').isChecked()));
  const opened=p.context().waitForEvent('page');
  await dialog.getByRole('link',{name:/Open TV display/i}).click();
  const tv=await opened;
  await tv.locator('#lobby').waitFor();
  assert.equal(tv.url(),origin+'lobby.html');
  assert.equal(await tv.evaluate(()=>typeof Pools),'undefined');
  await tv.getByText('Courtyard Spa',{exact:true}).waitFor();
  assert.doesNotMatch(await tv.locator('main').innerText(),/Maple Fern Way/);
  await tv.close();
});

test('An unknown platform falls back to Windows and both mobile previews reopen after casting help',async t=>{
  const p=await dashboard(t,320,'X11; Linux x86_64');
  for(const width of [320,390]){
    await p.setViewportSize({width,height:680});
    if(width===390)await p.locator('nav [data-go=settings]').tap();
    await p.locator('[data-board=preview]').click();
    await p.frameLocator('.lobby-frame').locator('#lobby').waitFor();
    const dialog=await guide(p,p.locator('.preview-window'));
    if(width===320)await selectedTab(dialog,'Windows').waitFor();
    await dialog.getByRole('tab',{name:'Mac'}).tap();
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await p.getByRole('button',{name:'Back to preview'}).tap();
    await p.frameLocator('.lobby-frame').locator('#lobby').waitFor();
    await p.keyboard.press('Escape');
  }
});
