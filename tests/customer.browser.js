'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const serve=require('../scripts/serve.js');
const path=require('node:path');
const photo=path.resolve(__dirname,'../sample/concrete-pad.jpg');
async function launch(t,width=390,mobile=false) {
  const app=serve();
  t.after(()=>app.close());
  await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
  const chrome=await chromium.launch({channel:'chrome',headless:true});
  t.after(()=>chrome.close());
  const page=await chrome.newPage({viewport:{width,height:840},isMobile:mobile,hasTouch:mobile}),errors=[];
  page.setDefaultTimeout(4500);
  page.setDefaultNavigationTimeout(15000);
  page.on('pageerror',error=>errors.push(error.message));
  t.after(()=>assert.deepEqual(errors,[]));
  await page.goto(`http://127.0.0.1:${app.address().port}/patriot-pools/`);
  const ids=await page.evaluate(()=>{
    const P=globalThis.Pools,j=P.state.jobs[0];
    const pad=j.tasks.find(t=>t.title==='Concrete pad');
    const delivery=j.tasks.find(t=>t.title==='Drop off tile');
    return {job:j.id,crew:pad.ownerId,pad:pad.id,delivery:delivery.id,lights:P.state.quotes[1].id};
  });
  const button=name=>page.getByRole('button',{name,exact:true});
  const go=route=>page.evaluate(route=>Pools.go(route),route);
  const role=(r,id='',preview=false)=>page.evaluate(([role,id,preview])=>Pools.switchView(role,id,preview),[r,id,preview]);
  const body=()=>page.locator('#page').innerText();
  return {page,ids,button,go,role,body};
}
async function checkComposer(page) {
  // Wait for the thread to resize after a channel or orientation change.
  await page.waitForFunction(()=>{
    const thread=document.querySelector('.cm-thread');
    const send=document.querySelector('.cm-reply-actions button');
    const nav=document.querySelector('#chrome nav');
    return thread && thread.scrollHeight-thread.clientHeight-thread.scrollTop<3 &&
      send.getBoundingClientRect().bottom<=nav.getBoundingClientRect().top;
  });
  const layout=await page.evaluate(()=>{
    const rect=css=>document.querySelector(css).getBoundingClientRect();
    const send=rect('.cm-reply-actions button'), body=rect('textarea[name=body]');
    const nav=rect('#chrome nav'),chrome=rect('.app-header');
    return {overflow:document.body.scrollWidth-innerWidth,
      top:body.top-chrome.bottom, bottom:nav.top-send.bottom, height:send.height,
      clear:document.elementFromPoint(send.left+send.width/2,send.top+send.height/2)?.type==='submit'};
  });
  assert.ok(layout.overflow<=0 && layout.top>=0 && layout.bottom>=0 && layout.height>=42 && layout.clear,JSON.stringify(layout));
}

test('Mobile office replies keep the latest message and Send visible across channels',async t=>{
  const {page,button,go,ids}=await launch(t,390,true);
  await page.evaluate(()=>Pools.commit('Customer questions',s=>{
    for(let i=0;i<9;i++)s.dms.push({id:Pools.uid(),jobId:s.jobs[0].id,at:Date.now()+i,from:'client',body:'Question about the next visit '+i});
  },{quiet:true}));
  await go('cust/'+ids.job+'/msgs');
  const reply=page.locator('textarea[name=body]');
  await reply.fill('The tile is ready.');
  for(const [width,height] of [[390,844],[320,568],[360,640],[844,390],[768,1024]]){
    await page.setViewportSize({width,height});
    assert.deepEqual(await page.locator('[data-cm=mode]').allTextContents(),['SMS','Email']);
    for(const mode of ['SMS','Email']){
      await button(mode).tap();
      await checkComposer(page);
      assert.equal(await reply.inputValue(),'The tile is ready.');
      assert.equal(await page.locator('input[name=subject]').isVisible(),mode==='Email');
      assert.equal(await button(mode).getAttribute('aria-pressed'),'true');
    }
  }
  await page.setViewportSize({width:390,height:844});
  await reply.tap();
  await page.setViewportSize({width:390,height:450});
  await checkComposer(page);
  await page.setViewportSize({width:390,height:844});
  await page.waitForFunction(()=>scrollY===0);
  await page.locator('[data-signature] summary').tap();
  assert.ok(await page.locator('[data-signature] small').isVisible());
  await page.locator('[data-signature] summary').tap();
  await button('Simulate email').tap();
  assert.equal(await page.evaluate(()=>Pools.state.log[0].replyText),'The tile is ready.');
  const email=page.locator('dialog .cm-email');
  assert.match(await email.innerText(),/Your project at 740 Maple Fern Way/);
  assert.match(await email.innerText(),/delia.fairmont@example.com/);
  assert.equal(await email.locator('.cm-copy').textContent(),await page.evaluate(()=>Pools.state.log[0].body));
  await button('Close').tap();
  await checkComposer(page);
  assert.equal(await reply.inputValue(),'');
  await button('View email').last().tap();
  assert.match(await email.innerText(),/The tile is ready\./);
});

test('SMS preview stays spacious while the bubble fits short and long messages',async t=>{
  const {page,go,ids,button}=await launch(t,1440);
  await go('cust/'+ids.job+'/msgs');
  const preview=async body=>{
    await page.evaluate(body=>{
      const j=Pools.state.jobs[0];
      Pools.state.log.unshift({id:'test-preview',kind:'text',from:'office',jobId:j.id,to:j.phone,toName:j.client,body,at:Date.now()});
      Pools.comm.actions.sent('test-preview');
    },body);
    const content=page.locator('dialog .cm-sms-content');
    const bubble=content.locator('.cm-copy');
    assert.equal(await bubble.textContent(),body);
    assert.ok(await bubble.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    const width=(await bubble.boundingBox()).width;
    const available=(await content.boundingBox()).width;
    assert.ok(width<=available);
    await button('Close').click();
    return {width,available};
  };
  for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:800});
    const compact=await preview('OK');
    assert.ok(compact.width<85 && compact.available>=Math.min(520,width-85));
    const long=await preview('A'.repeat(720));
    assert.ok(long.width>compact.width && long.available===compact.available);
  }
});

test('SMS progress previews match the saved text and reopen from Sent after a settings change',async t=>{
  const {page,button,go,ids}=await launch(t,320,true);
  await go('cust/'+ids.job+'/msgs');
  await button('Preview SMS').tap();
  const sms=page.locator('dialog .cm-sms');
  const body=await sms.locator('.cm-copy').textContent();
  assert.equal(await sms.locator('.cm-copy a').getAttribute('href'),await page.evaluate(()=>Pools.comm.portalUrl(Pools.state.jobs[0],'home')));
  assert.match(body,/^Hi Delia, 7 of 13 steps complete\./);
  assert.doesNotMatch(body,/Completed:|Thank you for building/);
  await button('Simulate send').tap();
  const record=await page.evaluate(()=>Pools.state.log[0]);
  assert.equal(record.body,body);
  assert.equal(record.kind,'text');
  assert.equal(await sms.locator('.cm-copy').textContent(),body);
  assert.match(await page.locator('dialog').innerText(),/Simulation only/);
  assert.ok(await page.locator('dialog .dlg-main').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await button('Close').tap();
  await page.evaluate(()=>Pools.commit('Change defaults',s=>{
    s.settings.senderName='Another sender';
    s.jobs[0].phone='555-0101';
  },{quiet:true}));
  await go('log/sent');
  await page.reload();
  await page.locator(`[data-cm=sent][data-id="${record.id}"]`).tap();
  assert.equal(await sms.locator('.cm-copy').textContent(),body);
  assert.ok((await sms.innerText()).includes(record.to));
  assert.doesNotMatch(await sms.innerText(),/Another sender|555-0101/);
});

test('The phone inbox, contact actions and homeowner composer work in portrait and landscape',async t=>{
  const {page,ids,button,go,role}=await launch(t,320,true);
  await go('log');
  const tabs=page.locator('.cm-messages .tabs button');
  assert.equal(await tabs.evaluateAll(items=>new Set(items.map(x=>x.offsetTop)).size),1);
  await button('Crew job sheets').tap();
  await button('Sent').tap();
  assert.equal(await button('Sent').getAttribute('aria-pressed'),'true');
  await go('cust/'+ids.job+'/msgs');
  await button('Edit contact').tap();
  await page.locator('dialog [data-close]').last().tap();
  await button('Preview project').tap();
  await button('Return to office').tap();
  await role('customer',ids.job);
  await go('cmsg');
  for(const [width,height] of [[320,568],[390,844],[844,390]]){
    await page.setViewportSize({width,height});
    await checkComposer(page);
  }
  await page.setViewportSize({width:390,height:844});
  await page.locator('textarea[name=body]').fill('Is the gate wide enough?');
  await page.setViewportSize({width:390,height:450});
  await checkComposer(page);
  await button('Simulate SMS').tap();
  assert.equal(await page.evaluate(()=>Pools.state.dms.at(-1).kind),'text');
  assert.equal(await page.locator('dialog[open]').count(),0);
  assert.equal(await page.evaluate(()=>Pools.state.dms.at(-1).body),'Is the gate wide enough?');
});

test('homeowner timeline, photo, Back, saved question and independent unread receipts',async t=>{
  const {page,ids,button,go,role,body}=await launch(t);
  await role('customer',ids.job);
  assert.match(await body(),/7 of 13 steps complete/);
  assert.doesNotMatch(await body(),/Gate code|Order equipment/);
  assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
  await page.locator(`.cm-timeline [data-id="home/${ids.pad}"]`).click();
  await button('Open photo 1').click();
  await page.waitForFunction(()=>document.querySelector('.cm-image')?.naturalWidth>0);
  await button('Return to note').click();
  await button('Shotcrete shell').click();
  assert.match(await body(),/Structure & utilities/i);
  await button('Concrete pad').click();
  await button('‹ Back to timeline').click();
  await page.waitForSelector('.cm-timeline');
  assert.equal(await page.locator('.cm-timeline details').count(),0);
  assert.equal(await page.locator('.journey-point[aria-pressed=true]').getAttribute('data-phase'),'finishes');
  await page.locator(`.cm-timeline [data-id="home/${ids.delivery}"]`).click();
  await button('Ask about this step').click();
  const compose=page.locator('textarea[name=body]');
  assert.match(await compose.inputValue(),/Drop off tile/);
  await compose.fill('Is the delivery on time?');
  await go('cupd');
  await go('cmsg');
  assert.equal(await compose.inputValue(),'Is the delivery on time?');
  await button('Email').click();
  await button('Simulate email').click();
  assert.equal(await page.evaluate(()=>Pools.state.dms.at(-1).kind),'email');
  assert.equal(await page.evaluate(()=>Pools.waiting(Pools.state.jobs[0]).length),1);
  await role('worker',ids.crew);
  await page.evaluate(({job,pad})=>Pools.openPost(job,pad),ids);
  await page.locator('textarea[name=text]').fill('Internal crew words');
  await page.locator('input[name=photos]').setInputFiles([photo,photo]);
  await button('Submit for review').click();
  await page.waitForSelector('dialog[open]',{state:'hidden'});
  const submission=await page.evaluate(()=>Pools.state.updates.at(-1).id);
  await role('admin');
  await go(`cust/${ids.job}/upd/${submission}`);
  await button('Review for customer').click();
  await page.locator('textarea[name=text]').fill('The pad has cured.');
  await page.locator('input[name=photo]').last().uncheck();
  assert.deepEqual(await page.locator('select[name=channel] option').evaluateAll(options=>options.map(o=>o.value)),['text','email']);
  await page.locator('select[name=channel]').selectOption('text');
  await button('Preview').click();
  assert.equal(await page.locator('[data-preview] img').count(),1);
  await button('Publish').click();
  await page.waitForFunction(()=>document.querySelector('dialog .cm-sms img')?.naturalWidth>0);
  assert.equal(await page.locator('dialog .cm-sms img').count(),1);
  assert.doesNotMatch(await page.locator('dialog').innerText(),/Internal crew words/);
  await button('Close').click();
  assert.equal(await page.evaluate(()=>Pools.waiting(Pools.state.jobs[0]).length),1);
  await role('customer',ids.job,true);
  await go('cupd');
  assert.equal(await page.evaluate(()=>Pools.badges().cupd),1);
  await role('customer',ids.job);
  await go('cmsg');
  assert.equal(await page.evaluate(()=>Pools.badges().cupd),1);
  await go('cupd');
  assert.equal(await page.evaluate(()=>Pools.badges().cupd),0);
  assert.match(await body(),/The pad has cured/);
  assert.doesNotMatch(await body(),/Internal crew words/);
  await role('admin');
  await go('log/wait');
  await page.locator('[data-search-conversations]').fill('maple fern');
  await page.locator('[data-search-row]').first().click();
  await button('← Back').click();
  await page.waitForSelector('[data-search-conversations]');
  assert.equal(await page.locator('[data-search-conversations]').inputValue(),'maple fern');
  await page.locator('[data-search-row]').first().click();
  await compose.fill('We have confirmed delivery.');
  await button('SMS').click();
  await go(`cust/${ids.job}/upd`);
  await go(`cust/${ids.job}/msgs`);
  assert.equal(await compose.inputValue(),'We have confirmed delivery.');
  await button('Simulate SMS').click();
  assert.match(await page.locator('dialog .cm-sms-contact').innerText(),/Delia Fairmont/);
  assert.match(await page.locator('dialog .cm-sms .cm-copy').innerText(),/We have confirmed delivery\./);
  await button('Close').click();
  assert.equal(await page.evaluate(()=>Pools.waiting(Pools.state.jobs[0]).length),0);
  await go('log');
  await button('Sent').click();
  assert.ok(await page.locator('.cm .tabs .on').evaluate(el=>el.getBoundingClientRect().right<=window.innerWidth));
});
test('manual progress previews use saved settings and simulated notices preserve a waiting question',async t=>{
  const {page,go,ids,button}=await launch(t,1280);
  await page.evaluate(()=>{
    Pools.commit('Sample sender',s=>{
      Object.assign(s.settings,{senderName:'Avery',replyTo:'office@example.com',signoff:'Thanks,',showCrew:true});
      s.dms.push({id:Pools.uid(),jobId:s.jobs[0].id,from:'client',at:Date.now(),body:'A question'});
    });
  });
  await go(`cust/${ids.job}/msgs`);
  await button('Preview email').click();
  const content=page.locator('dialog [data-delivery] .cm-copy');
  assert.match(await content.innerText(),/Diego Ramirez/);
  assert.match(await content.innerText(),/Thanks,\nAvery/);
  assert.match(await content.innerText(),/office@example.com/);
  await page.locator('dialog select[name=template]').selectOption('remind');
  const preview=await content.textContent();
  assert.match(preview,/Tile drop-off/);
  await button('Simulate send').click();
  assert.equal(await page.evaluate(()=>Pools.state.log[0].body),preview);
  assert.equal(await page.locator('dialog .cm-email .cm-copy').textContent(),preview);
  assert.match(await page.locator('dialog .cm-email').innerText(),/Appointment reminder/);
  assert.match(await page.locator('dialog .cm-email').innerText(),/Reply to office@example.com/);
  assert.equal(await page.evaluate(()=>Pools.waiting(Pools.state.jobs[0]).length),1);
});
test('saved revision preview, immutable approval, selected attachment and linked order',async t=>{
  const {page,ids,button,go,role,body}=await launch(t,1280);
  await go(`cust/${ids.job}/quo/${ids.lights}`);
  await button('Revise quote').click();
  await page.locator('input[name=amount]').fill('3456.78');
  await page.locator('input[name=file]').setInputFiles(photo);
  await button('Save & preview').click();
  await button('Send to client').waitFor();
  assert.deepEqual(await page.locator('dialog [name=mode] option').evaluateAll(options=>options.map(o=>o.value)),['text','email']);
  assert.ok(await page.locator('dialog .cm-sms').isVisible());
  assert.match(await page.locator('dialog').innerText(),/\$3,456\.78/);
  assert.match(await page.locator('dialog').innerText(),/concrete-pad\.jpg/);
  await page.locator('dialog [name=mode]').selectOption('email');
  const signed=await page.locator('dialog .cm-email .cm-copy').textContent();
  await button('Send to client').click();
  assert.equal(await page.locator('dialog .cm-email .cm-copy').textContent(),signed);
  assert.match(await page.locator('dialog .cm-attachment').innerText(),/concrete-pad\.jpg/);
  await button('Close').click();
  await role('customer',ids.job,true);
  await go('cquo');
  await button('Review changes').click();
  assert.equal(await button('Accept').count(),0);
  await role('customer',ids.job);
  await go('cquo');
  await button('Review changes').click();
  assert.match(await body(),/\$3,456\.78/);
  assert.match(await body(),/\$71,956\.78/);
  await button('Accept').click();
  await button('Confirm acceptance').click();
  await page.reload();
  assert.match(await body(),/Accepted by/);
  assert.equal(await button('Accept').count(),0);
  assert.ok(await page.evaluate(()=>Pools.committed(Pools.state.materials.find(m=>m.name==='LED waterfall lights'))));
  await go(`cquo/${ids.lights}`);
  assert.match(await body(),/Revision unavailable/);
});
test('Undo cancels queued mail and one simulated delivery survives reload and repeated completion',async t=>{
  const {page,ids,button,go}=await launch(t,1280);
  page.on('dialog',async d=>{assert.match(d.message(),/Continue with this step/);await d.accept()});
  const finish=await page.evaluate(()=>Pools.visibleTasks(Pools.state.jobs[0])
    .filter(t=>t.milestoneId==='finishes' && t.status!=='done').map(t=>t.id));
  const last=finish.pop();
  const setStatus=(id,status)=>page.evaluate(([job,id,status])=>Pools.changeStatus(job,id,status),[ids.job,id,status]);
  const complete=()=>setStatus(last,'done');
  const count=()=>page.evaluate(()=>Pools.state.log.filter(m=>m.deliveryKey).length);
  await go(`cust/${ids.job}/msgs`);
  for(const id of finish)await setStatus(id,'done');
  assert.equal(await page.evaluate(()=>Pools.state.outbox.length),0);
  await complete();
  assert.equal(await page.evaluate(()=>Pools.state.outbox.length),1);
  await page.locator('#toast button').click();
  assert.equal(await page.evaluate(()=>Pools.state.outbox.length),0);
  await button('Pause automatic email').click();
  await complete();
  assert.equal(await page.evaluate(()=>Pools.state.outbox[0].status),'paused');
  await button('Resume automatic email').click();
  // Move the browser clock past the Undo grace period without waiting in real time.
  await page.clock.install();
  await page.reload();
  await page.clock.fastForward(12000);
  assert.equal(await count(),1);
  assert.equal(await page.locator('dialog[open]').count(),0);
  await button('Preview').click();
  assert.match(await page.locator('dialog .cm-email').innerText(),/Milestone complete/);
  await button('Close').click();
  await setStatus(last,'todo');
  await complete();
  await page.reload();
  await page.clock.fastForward(12000);
  assert.equal(await count(),1);
});
