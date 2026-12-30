'use strict';
const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const {resolve} = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const serve = require('../scripts/serve.js');

let browser, server, origin;
before(async () => {
  server = serve();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  origin = 'http://127.0.0.1:' + server.address().port + '/';
  browser = await chromium.launch({channel:'chrome'}).catch(() => chromium.launch());
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(t, url, width = 1366) {
  const page = await browser.newPage({viewport:{width,height:width === 390 ? 844 : 900}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(4000);
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, [], 'Uncaught page exceptions');
  });
  await page.goto(url);
  return page;
}

async function expectPage(page, persona, route, heading) {
  const current = await page.evaluate(() => ({
    persona:document.body.dataset.persona,
    route:document.querySelector('nav [data-more][aria-current="page"]')?'more':document.querySelector('nav [aria-current="page"]')?.dataset.go,
    heading:document.querySelector('main h1')?.textContent,
    width:document.documentElement.clientWidth,
    scrollWidth:Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)
  }));
  assert.equal(current.persona, persona);
  assert.equal(current.route, route);
  assert.match(current.heading, heading);
  assert.ok(current.scrollWidth <= current.width, persona + '/' + route + ' overflows by ' + (current.scrollWidth - current.width) + 'px');
}

async function checkBrand(page) {
  const logo=page.getByRole('link',{name:'Patriot Pools & Spas',exact:true}).locator('img');
  const size=await logo.evaluate(async img=>{
    await img.decode();
    return {width:img.clientWidth,natural:img.naturalWidth,src:img.getAttribute('src')};
  });
  assert.equal(size.src,'assets/patriot-pools-logo.webp');
  assert.equal(size.natural,128);
  assert.ok(size.width>=40 && size.width<=70);
  assert.equal(await page.title(),'Patriot Pools & Spas');
}

const tabs = {
  admin:{dash:/Active jobs/i, jobs:/^Jobs$/, cal:/Calendar/, materials:/Materials/, cust:/Customers/, crew:/Crew members/, log:/Messages/, settings:/Settings/},
  worker:{today:/Today/, jobs:/My jobs/, cal:/Calendar/},
  customer:{home:/Decking & finishes/, cupd:/Updates/, cmsg:/Messages/, cquo:/Quotes/}
};

for (const width of [1366,390]) {
  test('All 15 primary screens through the office, crew and homeowner menus at ' + width + 'px', async t => {
    const page = await open(t, origin + (width===390 ? 'patriot-pools/' : ''), width);
    for (const [persona, routes] of Object.entries(tabs)) {
      if (persona !== 'admin') {
        await page.locator('[data-session="switch"]').click();
        await page.getByLabel('Demo view').selectOption(persona);
        await page.getByRole('button',{name:'Open view'}).click();
      }
      await checkBrand(page);
      const extra=persona==='admin'&&width===390?['materials','cust','crew','settings']:[];
      assert.deepEqual(await page.locator('nav a').evaluateAll(links => links.map(a => a.dataset.go)), Object.keys(routes).filter(route=>!extra.includes(route)));
      for (const [route,heading] of Object.entries(routes)) {
        if(extra.includes(route))await page.locator('[data-more]').click();
        await page.locator('nav [data-go="'+route+'"]').click();
        await expectPage(page,persona,extra.includes(route)?'more':route,heading);
      }
    }
  });
}

for (const location of ['/', '/patriot-pools/', 'file']) {
  test('Office startup and valid and unknown homeowner links from ' + location, async t => {
    const url = location==='file' ? pathToFileURL(resolve(__dirname,'../index.html')).href : new URL(location,origin).href;
    const page = await open(t,url);
    await expectPage(page,'admin','dash',/Active jobs/i);
    await checkBrand(page);
    const id = await page.evaluate(() => Pools.state.jobs[0].id);
    await page.goto(url+'?c='+encodeURIComponent(id)+'#/settings');
    await expectPage(page,'customer','home',/Decking & finishes/);
    await checkBrand(page);
    assert.match(await page.locator('main').innerText(),/7 of 13 steps complete/);
    assert.equal(await page.locator('[data-session="switch"]').count(),0);
    await page.locator('nav [data-go="cupd"]').click();
    await page.locator('img[data-file]').first().evaluate(image => image.decode());
    await page.goto(url+'?c=missing-project#/dash');
    await expectPage(page,'customer',undefined,/Project unavailable/);
    assert.equal(await page.locator('nav,[data-session="switch"]').count(),0);
    assert.doesNotMatch(await page.locator('main').innerText(),/Maple Fern|Active Jobs|Settings/);
  });
}

test('Walkthrough links resolve local sample IDs, select the matching view and allow later switches',async t=>{
  const url=origin+'patriot-pools/?demo=';
  const page=await open(t,url+'homeowner');
  await expectPage(page,'customer','home',/Decking & finishes/);
  assert.equal(await page.evaluate(()=>Pools.job(Pools.actor).client),'Delia Fairmont');
  assert.equal(await page.locator('[data-session=switch]').count(),1);
  await page.goto(url+'dashboard');
  await expectPage(page,'admin','dash',/Active jobs/);
  await page.goto(url+'job');
  await expectPage(page,'admin','jobs',/740 Maple Fern Way/);
  assert.equal(await page.locator('.job-facts').evaluate(el=>el.open),true);
  await page.goto(url+'dispatch');
  assert.equal(await page.locator('body').getAttribute('data-persona'),'admin');
  assert.match(await page.locator('.op-list h2').innerText(),/Stops/);
  await page.goto(url+'crew');
  await expectPage(page,'worker','today',/Today/);
  assert.match(await page.locator('main').innerText(),/Jordan Lee/);
  assert.equal(new URL(page.url()).search,'?tour=1');
  await page.reload();
  await expectPage(page,'worker','today',/Today/);
  await page.locator('[data-session=switch]').click();
  await page.getByLabel('Demo view').selectOption('admin');
  await page.getByRole('button',{name:'Open view'}).click();
  await page.reload();
  await expectPage(page,'admin','dash',/Active jobs/);
});

test('The TV walkthrough opens the preview on a first visit and returns to the sample dashboard',async t=>{
  const page=await open(t,origin+'patriot-pools/?demo=tv',390);
  await page.frameLocator('.lobby-frame').getByText('740 Maple Fern Way',{exact:true}).waitFor();
  assert.equal(await page.locator('.preview-window a').getAttribute('href'),'lobby.html?tour=1');
  assert.equal(await page.evaluate(()=>localStorage.getItem('pp.lobby.1')),null);
  await page.keyboard.press('Escape');
  await expectPage(page,'admin','dash',/Active jobs/);
  await page.reload();
  assert.equal(await page.locator('.lobby-frame').count(),0);
  await page.goto(origin+'?demo=tv&c=missing-project');
  await expectPage(page,'customer',undefined,/Project unavailable/);
  assert.equal(await page.locator('.lobby-frame').count(),0);
});

test('Walkthrough links respect portal restrictions and follow renamed records',async t=>{
  const page=await open(t,origin+'?demo=crew',390);
  await expectPage(page,'worker','today',/Today/);
  await page.goto(origin+'?demo=dispatch&c=missing-project');
  await expectPage(page,'customer',undefined,/Project unavailable/);
  assert.equal(await page.locator('[data-session=switch]').count(),0);
  await page.goto(origin+'?demo=dashboard');
  await page.evaluate(()=>Pools.commit('Rename',s=>{
    s.jobs[0].address='Changed address';
    s.people[0].name='New name';
  }));
  await page.goto(origin+'?demo=homeowner');
  await expectPage(page,'customer','home',/Decking & finishes/);
  assert.equal(await page.evaluate(()=>Pools.job(Pools.actor).address),'Changed address');
  await page.goto(origin+'?demo=crew');
  await expectPage(page,'worker','today',/Today/);
  assert.match(await page.locator('main').innerText(),/New name/);
});

test('Linked screenshots work alongside older and customized office records without touching their TV board',async t=>{
  const context=await browser.newContext();
  t.after(()=>context.close());
  const page=await context.newPage();
  await page.goto(origin);
  const original=await page.evaluate(()=>{
    Pools.commit('Change office records',s=>{
      s.jobs[0].address='Office only';
      s.people[0].name='Office crew';
      s.board.jobIds=[];
      s.settings.showJobAddresses=false;
    });
    localStorage.setItem('pp.office.widgets',JSON.stringify({order:['stats','active','available','attention','schedule','lobby'],hidden:['lobby']}));
    return localStorage.getItem(Pools.KEY);
  });
  const tour=await context.newPage();
  await tour.goto(origin+'?demo=homeowner');
  await expectPage(tour,'customer','home',/Decking & finishes/);
  assert.equal(await tour.evaluate(()=>Pools.job(Pools.actor).client),'Delia Fairmont');
  assert.equal(await tour.evaluate(()=>Pools.readOnly),false);
  await tour.goto(origin+'?demo=crew');
  await expectPage(tour,'worker','today',/Today/);
  assert.match(await tour.locator('main').innerText(),/Jordan Lee/);
  await tour.goto(origin+'?demo=job');
  await expectPage(tour,'admin','jobs',/740 Maple Fern Way/);
  await tour.goto(origin+'?demo=dispatch');
  assert.match(await tour.locator('.op-list h2').innerText(),/Stops/);
  await tour.goto(origin+'?demo=dashboard');
  await tour.getByRole('button',{name:'Lobby preview'}).click();
  await tour.frameLocator('.lobby-frame').getByText('740 Maple Fern Way',{exact:true}).waitFor({timeout:4000});
  assert.equal(await tour.locator('.preview-window a').getAttribute('href'),'lobby.html?tour=1');
  assert.equal(await page.evaluate(()=>localStorage.getItem(Pools.KEY)),original);
  assert.equal(await page.evaluate(()=>Pools.readOnly),false);
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem(Pools.displayKey)).cards),[]);
  await tour.goto(origin);
  assert.equal(await tour.evaluate(()=>Pools.state.jobs[0].address),'Office only');
});

test('An existing v4 workspace is not migrated or replaced by a walkthrough link',async t=>{
  const page=await open(t,origin+'lobby.html');
  const legacy=JSON.stringify(require('./fixtures/v4-backup.json'));
  await page.evaluate(raw=>localStorage.setItem('pools-and-spa.v4',raw),legacy);
  await page.goto(origin+'?demo=homeowner');
  await expectPage(page,'customer','home',/Decking & finishes/);
  assert.match(await page.locator('main').innerText(),/7 of 13 steps complete/);
  assert.equal(await page.evaluate(()=>localStorage.getItem('pools-and-spa.v4')),legacy);
  assert.equal(await page.evaluate(()=>localStorage.getItem('pools-and-spa.v5')),null);
});

test('The company logo returns to the right home screen for each persona',async t=>{
  const page=await open(t,origin,390);
  for(const [name,path] of [['admin','dash'],['worker','today'],['customer','home']]){
    if(name!=='admin'){
      await page.locator('[data-session="switch"]').click();
      await page.getByLabel('Demo view').selectOption(name);
      await page.getByRole('button',{name:'Open view'}).click();
    }
    await page.locator('nav a').last().click();
    await page.getByRole('link',{name:'Patriot Pools & Spas',exact:true}).click();
    await expectPage(page,name,path,tabs[name][path]);
  }
});

test('Stock branding replaces the legacy placeholder while custom company settings survive reload',async t=>{
  const page=await open(t,origin);
  await page.evaluate(()=>Pools.commit('Legacy demo',s=>{s.settings.company='Pools & Spa Co.'}));
  await page.reload();
  await checkBrand(page);
  await page.locator('nav [data-go=settings]').click();
  const field=page.locator('#prefs [name=company]');
  assert.equal(await field.inputValue(),'Patriot Pools');
  await field.fill('Sample Pools');
  await page.locator('#prefs input[name=accent]').fill('#173c60');
  await page.getByRole('button',{name:'Save settings'}).click();
  await page.reload();
  assert.equal(await page.title(),'Sample Pools');
  assert.equal(await page.locator('.wordmark').innerText(),'Sample Pools');
  assert.equal(await page.locator('#prefs input[name=accent]').inputValue(),'#173c60');
});
