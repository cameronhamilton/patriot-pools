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

async function dashboard(t,width=1440){
  const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce',hasTouch:width<600});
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

test('Chrome casting help opens the public lobby in its own tab and is available from both previews',async t=>{
  const p=await dashboard(t);
  const guide=async scope=>{
    await scope.getByRole('button',{name:'How to cast',exact:true}).click();
    const dialog=p.locator('dialog[open]');
    const text=await dialog.innerText();
    assert.match(text,/same Wi-Fi/);
    assert.match(text,/new lobby tab/);
    assert.match(text,/Cast, save, and share/);
    assert.match(text,/Sources[\s\S]+Cast tab/);
    assert.match(text,/Never share the office tab/);
    assert.match(text,/Stop casting/);
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    return dialog;
  };
  const dialog=await guide(p.locator('.lobby-control'));
  const opened=p.context().waitForEvent('page');
  await dialog.locator('a[href="lobby.html"]').click();
  const tv=await opened;
  await tv.locator('#lobby').waitFor();
  assert.equal(tv.url(),origin+'lobby.html');
  assert.equal(await tv.evaluate(()=>typeof Pools),'undefined');
  await tv.close();
  await p.keyboard.press('Escape');
  for(const width of [1440,390]){
    await p.setViewportSize({width,height:844});
    if(width===390)await p.locator('nav [data-go=settings]').click();
    await p.locator('[data-board=preview]').click();
    await p.frameLocator('.lobby-frame').locator('#lobby').waitFor();
    await guide(p.locator('.preview-window'));
    await p.getByRole('button',{name:'Back to preview'}).click();
    await p.frameLocator('.lobby-frame').locator('#lobby').waitFor();
    await p.keyboard.press('Escape');
  }
});
