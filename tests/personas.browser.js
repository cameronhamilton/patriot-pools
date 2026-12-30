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
