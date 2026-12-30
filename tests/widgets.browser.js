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
const defaults=['stats','active','available','attention','schedule'];
const widgets=p=>p.locator('.board-home [data-widget]:visible').evaluateAll(nodes=>nodes.map(n=>n.dataset.widget));
const records=p=>p.evaluate(()=>localStorage.getItem(Pools.KEY));
const customize=p=>p.getByRole('button',{name:'Customize dashboard',exact:true});
const row=(p,key)=>p.locator('[data-widget-row="'+key+'"]');
const action=(scope,key)=>scope.locator('[data-widget-action="'+key+'"]');
const checkbox=(p,key)=>row(p,key).getByRole('checkbox');

async function enableLobby(p){
  await customize(p).click();
  await action(p,'options').click();
  await checkbox(p,'lobby').check();
  await action(p,'save').click();
}

test('TV view opens the preview without a visible Lobby display widget or a second Dispatch shortcut',async t=>{
  const p=await dashboard(t);
  const heading=p.locator('.board-heading');
  assert.equal(await p.locator('.lobby-control,.lobby-thumb').count(),0);
  assert.equal(await heading.getByText('Dispatch',{exact:true}).count(),0);
  assert.equal(await p.locator('nav [data-go="dash/dispatch"]').count(),1);
  await heading.getByRole('button',{name:'TV view',exact:true}).click();
  await p.getByRole('dialog',{name:'Lobby preview'}).waitFor();
  await p.frameLocator('.lobby-frame').locator('article').first().waitFor();
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('.lobby-control,.lobby-thumb').count(),0);
});

test('Job overview keeps the three actionable counts in a single row on desktop and phones',async t=>{
  const p=await dashboard(t);
  const buttons=p.locator('.board-stats button');
  for(const width of [1440,768,390,320]){
    await p.setViewportSize({width,height:850});
    assert.deepEqual(await buttons.evaluateAll(items=>items.map(b=>b.querySelector('span').firstChild.textContent)),
      ['Visits today','Materials due','Blocked or at risk']);
    assert.ok(await buttons.evaluateAll(items=>items.every(b=>b.querySelector('b').offsetTop===items[0].querySelector('b').offsetTop&&
      b.scrollWidth<=b.clientWidth&&b.scrollHeight<=b.clientHeight)));
  }
});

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
    for(const width of [1440,1280,1024]){
      await p.setViewportSize({width,height:900});
      await aligned('.active-grid','.pool-rail');
      await aligned('[data-slot=attention]','.day-schedule');
      const schedule=await p.locator('[data-slot=schedule]').boundingBox();
      const active=await p.locator('[data-slot=active]').boundingBox();
      const available=await p.locator('[data-slot=available]').boundingBox();
      assert.ok(Math.abs(schedule.width-active.width)<1);
      assert.ok(Math.abs(schedule.x+schedule.width-available.x-available.width)<1);
    }
  }
});

test('Drag a job from the right-hand list into the first position without scrolling',async t=>{
  const p=await dashboard(t);
  for(const width of [1440,1024,800]){
    await p.setViewportSize({width,height:768});
    const left=await p.locator('[data-slot=active]').boundingBox();
    const right=await p.locator('[data-slot=available]').boundingBox();
    assert.ok(right.x>=left.x+left.width && left.y===right.y && left.height===right.height,String(width));
  }
  await p.setViewportSize({width:1366,height:768});
  const source=p.locator('.available-job').first();
  const id=await source.getAttribute('data-board-id');
  await source.dragTo(p.locator('.active-job').first(),{targetPosition:{x:40,y:12}});
  assert.equal(await p.locator('.active-job').first().getAttribute('data-board-id'),id);
  assert.equal(await p.evaluate(()=>scrollY),0);
  await p.setViewportSize({width:390,height:844});
  const active=await p.locator('[data-slot=active]').boundingBox();
  const available=await p.locator('[data-slot=available]').boundingBox();
  assert.ok(available.y>=active.y+active.height && available.x===active.x);
  assert.ok(available.y<(await p.locator('[data-slot=attention]').boundingBox()).y);
});

test('Only unchanged copies of the previous dashboard preset adopt the new pairing',async t=>{
  const p=await dashboard(t);
  const prior=['stats','active','schedule','attention','available','lobby'];
  const hidden=['replies','materials','gaps','approvals'];
  const layout={order:[...prior,...hidden],hidden,sizes:Object.fromEntries(
    [[6,1],[4,5],[2,5],[2,4],[2,4],[2,4],[3,5],[3,5],[3,5],[3,5]].map(([w,h],i)=>[[...prior,...hidden][i],{w,h}]))};
  const open=async()=>{
    await p.evaluate(value=>localStorage.setItem('pp.office.widgets',JSON.stringify(value)),layout);
    await p.reload();
    return widgets(p);
  };
  assert.deepEqual(await open(),defaults);
  layout.sizes.schedule.h=7;
  assert.deepEqual(await open(),prior);
  layout.sizes.schedule.h=5;
  layout.version=2;
  assert.deepEqual(await open(),prior);
  const previous=[...defaults,'lobby'];
  layout.order=[...previous,...hidden];
  layout.sizes.schedule.h=4;
  layout.sizes.available.h=5;
  assert.deepEqual(await open(),defaults);
  layout.rowStarts=['lobby'];
  assert.deepEqual(await open(),previous);
  layout.rowStarts=[];
  layout.sizes.schedule.w=3;
  assert.deepEqual(await open(),previous);
});

test('Increasing Active jobs height reveals more work without stretching the rows',async t=>{
  const p=await dashboard(t);
  const grid=p.locator('.active-grid');
  const heights=()=>grid.locator('.active-job').evaluateAll(rows=>rows.map(el=>el.offsetHeight));
  const original=await heights();
  assert.ok(original.every(h=>h<=72),original.join(', '));
  await p.locator('.available-job [data-board=add]').first().click();
  assert.ok(await grid.evaluate(el=>el.scrollHeight>el.clientHeight));
  await customize(p).click();
  await action(p,'options').click();
  await row(p,'active').locator('[data-size=h]').selectOption('9');
  await action(p,'save').click();
  assert.deepEqual((await heights()).slice(0,4),original);
  assert.ok(await grid.evaluate(el=>el.scrollHeight<=el.clientHeight));
});

test('Hide, add, move and reset widgets without changing job records or board priorities',async t=>{
  const p=await dashboard(t),saved=await records(p);
  assert.deepEqual(await widgets(p),defaults);
  await customize(p).click();
  await action(p,'options').click();
  await checkbox(p,'lobby').check();
  await p.keyboard.press('Escape');
  await p.keyboard.press('Escape');
  assert.deepEqual(await widgets(p),defaults);
  await customize(p).click();
  await action(p,'options').click();
  assert.equal(await checkbox(p,'lobby').isChecked(),false);
  await checkbox(p,'lobby').check();
  await checkbox(p,'schedule').uncheck();
  await checkbox(p,'replies').check();
  await action(row(p,'available'),'up').click();
  await action(p,'save').click();
  const changed=['stats','available','active','attention','lobby','replies'];
  assert.deepEqual(await widgets(p),changed);
  await p.reload();
  assert.deepEqual(await widgets(p),changed);
  assert.equal(await records(p),saved);
  await customize(p).click();
  await action(p,'options').click();
  await action(p,'reset').click();
  await action(p,'save').click();
  await p.reload();
  assert.deepEqual(await widgets(p),defaults);
  assert.equal(await records(p),saved);
});

test('Live dashboard editing resizes the actual widgets, reflows neighbors and saves the mobile order',async t=>{
  const p=await dashboard(t),saved=await records(p);
  const slot=id=>p.locator('[data-slot="'+id+'"]');
  const size=(id,key)=>row(p,id).locator('[data-size="'+key+'"]');
  const original=await slot('active').boundingBox();
  await p.evaluate(()=>window.originalGrid=document.querySelector('.active-grid'));
  await customize(p).click();
  assert.equal(await p.locator('dialog[open]').count(),0);
  const handle=await slot('active').locator('[data-edge=se]').boundingBox();
  const x=handle.x+handle.width/2,y=handle.y+handle.height/2;
  await p.mouse.move(x,y);
  await p.mouse.down();
  await p.mouse.move(x+original.width/2,y,{steps:7});
  const expanded=await slot('active').boundingBox();
  assert.ok(expanded.width>original.width);
  assert.ok((await slot('available').boundingBox()).y>=expanded.y+expanded.height);
  await p.mouse.move(x-original.width/4,y+68,{steps:8});
  assert.equal(await size('available','w').inputValue(),'3');
  assert.ok(await p.evaluate(()=>window.originalGrid===document.querySelector('.active-grid')));
  await p.mouse.up();
  assert.equal(await size('active','w').inputValue(),'3');
  assert.equal(await size('active','h').inputValue(),'6');
  await action(p,'options').click();
  await size('available','h').selectOption('6');
  await action(p,'options').click();
  await slot('active').dragTo(slot('available'));
  await action(p,'save').click();
  await p.reload();
  assert.deepEqual(await widgets(p),['stats','available','active','attention','schedule']);
  const changed=await slot('active').boundingBox();
  assert.ok(changed.width<original.width && changed.height>original.height);
  assert.ok(Math.abs(changed.width-(await slot('available').boundingBox()).width)<1);
  await customize(p).click();
  await action(p,'options').click();
  await size('active','w').selectOption('6');
  await p.keyboard.press('Escape');
  await p.keyboard.press('Escape');
  assert.equal((await slot('active').boundingBox()).width,changed.width);
  for(const width of [1280,1024,800,390,320]){
    await p.setViewportSize({width,height:844});
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
      [...document.querySelectorAll('[data-widget],.active-grid')].every(el=>el.scrollWidth<=el.clientWidth+1)),String(width));
  }
  assert.ok((await slot('active').boundingBox()).y>(await slot('available').boundingBox()).y);
  assert.equal(await records(p),saved);
});

test('Dropping a widget on a new row preserves its size and prevents backfill until moved back',async t=>{
  const p=await dashboard(t),saved=await records(p);
  await p.setViewportSize({width:1440,height:1300});
  const attention=p.locator('[data-slot=attention]'),schedule=p.locator('[data-slot=schedule]');
  const zone=p.locator('.widget-new-row');
  const before=await attention.boundingBox();
  const separate=async()=>{
    const tile=await attention.boundingBox();
    const others=await p.locator('[data-slot]:not([data-slot=attention])').evaluateAll(els=>
      els.map(el=>el.getBoundingClientRect().bottom));
    assert.ok(tile.y>Math.max(...others),'Needs attention should start below all other widgets');
    assert.ok(Math.abs(tile.width-before.width)<=1&&tile.height===before.height);
  };
  await customize(p).click();
  await attention.dragTo(zone);
  await separate();
  await action(p,'save').click();
  assert.equal(await zone.isVisible(),false);
  await p.reload();
  await separate();
  assert.equal((await widgets(p)).at(-1),'attention');
  await customize(p).click();
  await attention.dragTo(schedule);
  await action(p,'save').click();
  await p.reload();
  assert.deepEqual(await widgets(p),defaults);
  assert.equal((await attention.boundingBox()).y,(await schedule.boundingBox()).y);
  assert.equal(await records(p),saved);
});

test('A phone drag can scroll to the new row without losing its target at the bottom',async t=>{
  const p=await dashboard(t,390);
  await customize(p).tap();
  const grab=p.locator('[data-slot=attention] .widget-grab');
  await grab.evaluate(el=>el.scrollIntoView({block:'center'}));
  const box=await grab.boundingBox(),x=box.x+box.width/2;
  const session=await p.context().newCDPSession(p);
  const touch=(type,y)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
  await touch('touchStart',box.y+box.height/2);
  await touch('touchMove',p.viewportSize().height-75);
  await p.waitForFunction(()=>scrollY+innerHeight>=document.documentElement.scrollHeight-1);
  await p.locator('.widget-new-row.widget-target').waitFor();
  await touch('touchEnd');
  assert.equal((await widgets(p)).at(-1),'attention');
  await action(p,'save').tap();
  await p.setViewportSize({width:1440,height:1220});
  const schedule=await p.locator('[data-slot=schedule]').boundingBox();
  const attention=await p.locator('[data-slot=attention]').boundingBox();
  assert.ok(attention.y>schedule.y+schedule.height);
});

test('The Widgets menu can put the last tile on a new row and Cancel restores the shared row',async t=>{
  const p=await dashboard(t,390);
  const attention=p.locator('[data-slot=attention]'),schedule=p.locator('[data-slot=schedule]');
  await customize(p).tap();
  await action(p,'options').tap();
  await action(row(p,'schedule'),'new-row').tap();
  await p.setViewportSize({width:1440,height:1300});
  const previous=await attention.boundingBox();
  assert.ok((await schedule.boundingBox()).y>previous.y+previous.height);
  await action(p,'cancel').click();
  assert.equal((await attention.boundingBox()).y,(await schedule.boundingBox()).y);
});

test('Touch editing changes height and order without moving jobs, and a canceled hide restores the widget',async t=>{
  const p=await dashboard(t,390),saved=await records(p);
  const session=await p.context().newCDPSession(p);
  const touch=(type,x,y)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
  const drag=async(handle,dy)=>{
    const box=await handle.boundingBox();
    const x=box.x+box.width/2,y=box.y+box.height/2;
    await touch('touchStart',x,y);
    for(let i=1;i<=6;i++)await touch('touchMove',x,y+dy*i/6);
    await touch('touchEnd');
  };
  const active=p.locator('[data-slot=active]');
  await customize(p).tap();
  const before=await active.boundingBox();
  await drag(active.locator('[data-edge=s]'),-68);
  assert.ok((await active.boundingBox()).height<before.height);
  await drag(active.locator('.widget-grab'),-75);
  assert.deepEqual((await widgets(p)).slice(0,2),['active','stats']);
  await action(p,'save').tap();
  await p.reload();
  assert.equal((await widgets(p))[0],'active');
  assert.ok((await active.boundingBox()).height<before.height);
  await customize(p).tap();
  await active.getByRole('button',{name:'Hide Active jobs'}).tap();
  assert.equal(await active.count(),0);
  await action(p,'cancel').tap();
  assert.equal((await widgets(p))[0],'active');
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
  await action(p,'options').tap();
  for(const key of defaults)await checkbox(p,key).uncheck();
  await action(p,'save').tap();
  assert.deepEqual(await widgets(p),[]);
  await customize(p).tap();
  await action(p,'options').tap();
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

test('Lobby thumbnail tracks the public board without claiming a separate TV tab',async t=>{
  const p=await dashboard(t);
  await enableLobby(p);
  const widget=p.locator('.lobby-control');
  const thumb=p.frameLocator('.lobby-thumb');
  const first=thumb.locator('article').first();
  const addresses=await p.locator('.active-job .board-link').allTextContents();
  await first.getByText(addresses[0],{exact:true}).waitFor();
  assert.deepEqual(await thumb.locator('article h2').allTextContents(),addresses);
  assert.equal(await thumb.locator('html').getAttribute('data-theme'),'dark');
  assert.equal(await p.locator('#lobbyAck').innerText(),'Lobby tab unconfirmed');
  await p.locator('.active-job').last().locator('.grip').dragTo(p.locator('.active-job').first(),{targetPosition:{x:32,y:10}});
  await first.getByText(addresses.at(-1),{exact:true}).waitFor();
  await p.evaluate(()=>Pools.commit('Change the assigned crew',s=>{
    const job=s.jobs.find(j=>j.id===s.board.jobIds[0]);
    job.leadId=s.people[0].id;
    job.memberIds=[job.leadId];
    job.memberRoles={};
  },{quiet:true}));
  await first.locator('.crew').getByText('Jordan Lee',{exact:true}).waitFor();
  assert.equal(await first.locator('.roster span').count(),1);
  await widget.getByRole('checkbox').uncheck();
  const label=await p.evaluate(()=>Pools.publicSnapshot().cards[0].label);
  await first.getByText(label,{exact:true}).waitFor();
  const text=await thumb.locator('#lobby').innerText();
  for(const address of addresses)assert.ok(!text.includes(address));
  await widget.getByRole('button',{name:'Preview lobby display'}).press('Enter');
  await p.frameLocator('.lobby-frame').getByText(label,{exact:true}).waitFor();
  assert.equal(await p.locator('#lobbyAck').innerText(),'Lobby tab unconfirmed');
  await p.keyboard.press('Escape');
});

test('Lobby thumbnail fits the widget at phone, desktop and live edit sizes',async t=>{
  const p=await dashboard(t);
  await enableLobby(p);
  const thumb=p.locator('.lobby-thumb');
  const fits=async()=>{
    const {width,height}=await thumb.boundingBox();
    assert.ok(width>100&&Math.abs(width-height*16/9)<1);
    const button=await p.locator('.expand-preview').boundingBox();
    assert.ok(Math.abs(width-button.width)<1&&Math.abs(height-button.height)<1);
    assert.ok(await p.locator('.lobby-control').evaluate(el=>
      el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1));
    return width;
  };
  const initial=await fits();
  await customize(p).click();
  await action(p,'options').click();
  await row(p,'lobby').locator('[data-size=w]').selectOption('6');
  await row(p,'lobby').locator('[data-size=h]').selectOption('8');
  assert.ok(await fits()>initial*2);
  await checkbox(p,'lobby').uncheck();
  assert.equal(await thumb.count(),0);
  await checkbox(p,'lobby').check();
  await p.frameLocator('.lobby-thumb').locator('article').first().waitFor();
  await row(p,'lobby').locator('[data-size=h]').selectOption('3');
  await action(p,'save').click();
  for(const width of [1440,1024,390,320]){
    await p.setViewportSize({width,height:740});
    assert.ok(await fits()<initial);
  }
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
  await enableLobby(p);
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
  await enableLobby(p);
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
    if(width===390){
      await p.locator('[data-more]').tap();
      await p.locator('dialog [data-go=settings]').tap();
    }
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
