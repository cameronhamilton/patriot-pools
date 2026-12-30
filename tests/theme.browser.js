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
after(async()=>{
  await browser?.close();
  server?.close();
});

async function workspace(t){
  const context=await browser.newContext({viewport:{width:1366,height:900}});
  const errors=[];
  context.setDefaultTimeout(4500);
  context.on('page',page=>page.on('pageerror',err=>errors.push(err.message)));
  t.after(async()=>{
    await context.close();
    assert.deepEqual(errors,[],'Uncaught page exceptions');
  });
  const open=async(path='#/settings')=>{
    const page=await context.newPage();
    await page.goto(origin+path);
    return page;
  };
  return {office:await open(),open};
}

const toggle=page=>page.getByRole('switch',{name:'Dark mode',exact:true});
const theme=(page,value)=>page.locator('html[data-theme="'+value+'"]').waitFor({state:'attached'});
const records=page=>page.evaluate(()=>JSON.parse(localStorage.getItem(Pools.KEY)));
const background=page=>page.evaluate(()=>getComputedStyle(document.body).background);

async function checkSaved(office,value){
  await theme(office,value);
  assert.equal(await toggle(office).getAttribute('aria-checked'),String(value==='dark'));
  assert.equal((await records(office)).settings.theme,value);
  const display=await office.evaluate(()=>JSON.parse(localStorage.getItem('pp.lobby.1')));
  assert.deepEqual(Object.keys(display).sort(),['at','cards','theme','version']);
  assert.equal(display.theme,value);
}

async function checkTV(page){
  await theme(page,'dark');
  const bg=await page.locator('body').evaluate(el=>getComputedStyle(el).background);
  assert.match(bg,/rgb\(9, 23, 41\)/);
  assert.match(bg,/lobby-water\.svg/);
}

test('The TV has a dark backdrop before the office publishes any jobs',async t=>{
  const context=await browser.newContext();
  t.after(()=>context.close());
  const tv=await context.newPage();
  const texture=tv.waitForResponse(response=>response.url().endsWith('/assets/lobby-water.svg'));
  await tv.goto(origin+'lobby.html');
  await tv.getByText('Waiting for the project board').waitFor();
  await checkTV(tv);
  assert.ok((await texture).ok());
});

test('Office theme follows mobile persona switches while the TV and preview stay dark',async t=>{
  const {office,open}=await workspace(t);
  const tv=await open('lobby.html');
  await office.bringToFront();
  await checkSaved(office,'light');
  await checkTV(tv);
  const light=await background(office), lobbyDark=await background(tv);
  await office.locator('[data-board=preview]').click();
  await checkTV(office.frameLocator('.lobby-frame'));
  await office.locator('[data-close]').click();
  const company=office.locator('#prefs [name=company]'), signoff=office.locator('#prefs [name=signoff]');
  const before=await records(office);
  await company.fill('Draft company');
  await signoff.fill('Draft sign-off');
  await toggle(office).click();
  await checkSaved(office,'dark');
  await checkTV(tv);
  assert.notEqual(await background(office),light);
  assert.equal(await background(tv),lobbyDark);
  assert.equal(await company.inputValue(),'Draft company');
  assert.equal(await signoff.inputValue(),'Draft sign-off');
  assert.deepEqual((await records(office)).settings,{...before.settings,theme:'dark'});
  await office.locator('[data-board=preview]').click();
  await checkTV(office.frameLocator('.lobby-frame'));
  await office.locator('[data-close]').click();
  await office.getByRole('button',{name:'Save settings'}).click();
  await office.reload();
  await tv.reload();
  await checkSaved(office,'dark');
  await checkTV(tv);
  assert.equal(await company.inputValue(),'Draft company');
  await office.setViewportSize({width:390,height:844});
  for(const role of ['worker','customer','admin']){
    await office.locator('[data-session=switch]').click();
    await office.getByLabel('Demo view').selectOption(role);
    await office.getByRole('button',{name:'Open view'}).click();
    assert.equal(await office.locator('body').getAttribute('data-persona'),role);
    await theme(office,'dark');
    assert.ok(await office.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),role+' overflows on mobile');
  }
  await office.locator('[data-more]').click();
  await office.locator('dialog [data-go=settings]').click();
  await toggle(office).press('Space');
  await checkSaved(office,'light');
  await checkTV(tv);
  await office.reload();
  await checkSaved(office,'light');
  assert.equal(await background(office),light);
  assert.equal(await background(tv),lobbyDark);
});

test('Only the editing tab can change the theme and the second office tab stays in sync',async t=>{
  const {office,open}=await workspace(t);
  const other=await open();
  await other.locator('[data-session=take]').waitFor();
  assert.ok(await toggle(other).isDisabled());
  await toggle(office).click();
  await theme(other,'dark');
  await checkSaved(other,'dark');
  assert.ok(await toggle(other).isDisabled());
  await other.locator('[data-session=take]').click();
  await office.locator('[data-session=take]').waitFor();
  assert.ok(await toggle(office).isDisabled());
  await toggle(other).click();
  await theme(office,'light');
  await checkSaved(office,'light');
});

test('Older records default to light and storage failures leave the previous theme intact',async t=>{
  const {office}=await workspace(t);
  await office.evaluate(()=>{
    const saved=JSON.parse(localStorage.getItem(Pools.KEY));
    delete saved.settings.theme;
    localStorage.setItem(Pools.KEY,JSON.stringify(saved));
  });
  await office.reload();
  await theme(office,'light');
  assert.equal(await toggle(office).getAttribute('aria-checked'),'false');
  await toggle(office).click();
  await checkSaved(office,'dark');
  const saved=await records(office);
  await office.evaluate(()=>{
    const setItem=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
      if(key===Pools.KEY)throw new DOMException('Quota exhausted','QuotaExceededError');
      return setItem.call(this,key,value);
    };
  });
  await toggle(office).click();
  await office.locator('#toast').filter({hasText:/save failed|storage/i}).waitFor();
  await checkSaved(office,'dark');
  assert.deepEqual(await records(office),saved);
});
