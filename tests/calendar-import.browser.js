'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const serve=require('../scripts/serve');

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

const file=(name,text)=>({name,mimeType:'text/calendar',buffer:Buffer.from(text)});
function calendar(name,product,events){
  return file(name,[
    'BEGIN:VCALENDAR','VERSION:2.0','PRODID:'+product,
    ...events.flatMap(lines=>['BEGIN:VEVENT','DTSTAMP:20261201T120000Z',...lines,'END:VEVENT']),
    'END:VCALENDAR',''
  ].join('\r\n'));
}
const google=calendar('site-visits.ics','-//Google Inc//Google Calendar 70.9054//EN',[
  ['UID:site-1@google.example','DTSTART:20290418T143000Z','DTEND:20290418T153000Z',
    'SUMMARY:Pad review\\, <b>east gate</b>','DESCRIPTION:Check valve\\, then pump'],
  ['UID:site-2@google.example','DTSTART:20290419T150000Z','DTEND:20290419T160000Z',
    'SUMMARY:Optional site meeting']
]);
const apple=(...events)=>calendar('office.ics','-//Apple Inc.//macOS 15.1//EN',events);
const inspection=['UID:county-11@calendar.example','DTSTART;TZID=America/New_York:20290509T091500',
  'DTEND;TZID=America/New_York:20290509T101500','SUMMARY:County inspection'];

async function office(t,width=1366){
  const page=await browser.newPage({
    viewport:{width,height:844},hasTouch:width<600,timezoneId:'America/New_York'
  });
  const errors=[];
  page.setDefaultTimeout(4500);
  page.on('pageerror',err=>errors.push(err.message));
  t.after(async()=>{
    await page.close();
    assert.deepEqual(errors,[],'Uncaught page exceptions');
  });
  await page.goto(origin);
  await page.locator('nav [data-go=cal]').click();
  const open=page.getByRole('button',{name:'Import calendar',exact:true});
  const dialog=page.getByRole('dialog');
  const input=dialog.locator('input[type=file]');
  const preview=async data=>{
    await open.click();
    await input.setInputFiles(data);
  };
  const submit=dialog.getByRole('button',{name:/^Import selected\b/i});
  const checks=dialog.getByRole('checkbox');
  const appointments=()=>page.evaluate(()=>Pools.state.appts);
  const records=()=>page.evaluate(()=>localStorage.getItem(Pools.KEY));
  return {page,dialog,open,input,preview,submit,checks,appointments,records};
}

test('Google Calendar preview imports only selected events, escapes HTML and supports Undo',async t=>{
  const {page,dialog,preview,submit,checks,appointments}=await office(t);
  const before=await appointments();
  await preview(google);
  await checks.nth(1).waitFor();
  assert.equal(await checks.count(),2);
  assert.ok(await checks.first().isChecked() && await checks.last().isChecked());
  const title='Pad review, <b>east gate</b>';
  assert.ok((await dialog.innerText()).includes(title));
  assert.deepEqual(await appointments(),before);
  await checks.last().uncheck();
  await checks.first().uncheck();
  assert.ok(await submit.isDisabled());
  await checks.first().check();
  await submit.click();
  await page.waitForURL(/#\/cal\/2029-04-18$/);
  await page.locator('#workAgenda').getByText(title,{exact:true}).waitFor();
  await page.locator('#workAgenda').getByText('Office only',{exact:true}).waitFor();
  const after=await appointments();
  assert.equal(after.length,before.length+1);
  const imported=after.find(a=>a.title===title);
  assert.ok(imported.importKey);
  assert.equal(imported.date,'2029-04-18');
  assert.equal(imported.time,'10:30');
  assert.equal(imported.jobId,'');
  assert.equal(imported.internal,true);
  assert.match(imported.notes,/Check valve, then pump/);
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  assert.deepEqual(await appointments(),before);
  await page.reload();
  assert.deepEqual(await appointments(),before);
});

test('Apple Calendar imports on a phone, skips a changed event with the same UID and stays out of Crew',async t=>{
  const {page,dialog,open,preview,submit,checks,appointments}=await office(t,390);
  const fits=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
  await preview(apple(inspection));
  await checks.first().waitFor();
  assert.ok(await dialog.evaluate(el=>[el,...el.querySelectorAll('.dlg-main, form, .calendar-list')]
    .every(node=>node.scrollWidth<=node.clientWidth)));
  await submit.click();
  await page.waitForURL(/#\/cal\/2029-05-09$/);
  assert.ok(await fits());
  await page.reload();
  const first=(await appointments()).find(a=>a.title==='County inspection');
  assert.ok(first.importKey);
  assert.equal(first.time,'09:15');
  const changed=[inspection[0],'DTSTART:20290510T141500Z','SUMMARY:Revised inspection'];
  const fresh=['UID:county-12@calendar.example','DTSTART:20290512T171500Z','SUMMARY:Permit pickup'];
  await preview(apple(changed,fresh));
  await checks.first().waitFor();
  assert.equal(await checks.count(),1);
  assert.ok(await checks.first().isChecked());
  await submit.click();
  await page.waitForURL(/#\/cal\/2029-05-12$/);
  const imported=(await appointments()).filter(a=>a.importKey);
  assert.equal(imported.length,2);
  assert.deepEqual(imported.find(a=>a.importKey===first.importKey),first);
  assert.ok(imported.some(a=>a.title==='Permit pickup' && a.importKey!==first.importKey));
  await page.evaluate(()=>Pools.switchView('worker',Pools.state.people[0].id,false,'cal/2029-05-09'));
  await page.getByRole('heading',{name:'Calendar',exact:true}).waitFor();
  assert.equal(await open.count(),0);
  assert.doesNotMatch(await page.locator('main').innerText(),/County inspection|Permit pickup/);
  assert.ok(await fits());
});

test('Cancel and malformed calendar files leave office data unchanged',async t=>{
  const {dialog,input,preview,submit,checks,records}=await office(t);
  const before=await records();
  await preview(apple(inspection));
  await checks.first().waitFor();
  await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
  assert.equal(await records(),before);
  await preview(google);
  await checks.nth(1).waitFor();
  await input.setInputFiles(file('broken.ics','This is not calendar data.'));
  const error=dialog.getByRole('alert');
  await error.waitFor();
  assert.ok((await error.innerText()).trim());
  assert.ok(await submit.isDisabled());
  assert.equal(await checks.count(),0,'Previous valid preview must be cleared');
  assert.equal(await records(),before);
});

test('Today onward skips past events and the office schedule keeps imported notes off the TV',async t=>{
  const {page,dialog,preview,submit,checks,appointments}=await office(t,320);
  const date=await page.evaluate(()=>Pools.ymd().replaceAll('-',''));
  const past=['UID:past','DTSTART;VALUE=DATE:20200101','SUMMARY:Past event'];
  const today=['UID:today','DTSTART;VALUE=DATE:'+date,'SUMMARY:Office meeting','DESCRIPTION:Private supplier rates'];
  await preview(apple(past,today,today));
  await checks.last().waitFor();
  assert.equal(await checks.count(),2);
  await dialog.getByRole('button',{name:'Today onward'}).tap();
  assert.ok(!(await checks.first().isChecked()));
  assert.ok(await checks.last().isChecked());
  await submit.tap();
  assert.equal((await appointments()).filter(a=>a.importKey).length,1);
  await page.locator('nav [data-go=dash]').tap();
  const visit=page.locator('.day-stops button').filter({hasText:'Office meeting'});
  assert.match(await visit.innerText(),/Office only/);
  const snapshot=await page.evaluate(()=>localStorage.getItem(Pools.displayKey));
  assert.doesNotMatch(snapshot,/Office meeting|Private supplier rates/);
  await visit.tap();
  assert.match(await dialog.locator('[name=notes]').inputValue(),/Private supplier rates/);
});

test('Existing demos can preview and add sample events once or undo without changing their own appointments',async t=>{
  const {page,dialog,open,submit,checks,appointments}=await office(t,390);
  const samples=async()=>{
    await open.click();
    await dialog.getByRole('button',{name:'Preview sample events'}).click();
  };
  await samples();
  assert.ok(await submit.isDisabled());
  assert.match(await dialog.innerText(),/No new events/);
  await dialog.getByRole('button',{name:'Cancel'}).click();
  const visit=await page.evaluate(()=>{
    const example=Pools.state.appts.find(a=>a.sampleKey);
    Pools.commit('Older demo',s=>{
      s.appts=s.appts.filter(a=>!a.sampleKey);
      s.appts.push({id:Pools.uid(),title:'Own event',jobId:'',date:example.date,internal:true,importKey:'existing-import'});
    },{quiet:true});
    return example;
  });
  await page.reload();
  const before=await appointments();
  await samples();
  assert.equal(await checks.count(),82);
  assert.match(await dialog.innerText(),/Maple Fern Way · Jordan Lee/);
  assert.match(await dialog.innerText(),/Match glass tile to the approved sample/);
  assert.match(await dialog.innerText(),/Check spa jet flow and water balance/);
  assert.deepEqual(await appointments(),before);
  await dialog.getByRole('button',{name:'Clear',exact:true}).click();
  await checks.first().check();
  await submit.click();
  const after=await appointments();
  assert.deepEqual(after.slice(0,-1),before);
  for(const key of ['jobId','crewId','sampleKey','internal','date','title'])assert.equal(after.at(-1)[key],visit[key]);
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  assert.deepEqual(await appointments(),before);
  await samples();
  await submit.click();
  await page.reload();
  await samples();
  assert.equal(await checks.count(),0);
  assert.ok(await submit.isDisabled());
  const saved=await appointments();
  assert.equal(saved.filter(a=>a.sampleKey).length,82);
  assert.equal(saved.find(a=>a.title==='Match glass tile to the approved sample').date,'2027-01-04');
  assert.equal(saved.find(a=>a.title==='Check spa jet flow and water balance').date,'2027-02-26');
  assert.deepEqual(saved.filter(a=>!a.sampleKey),before);
});

test('Opening Dispatch fills an older sample workspace automatically without resetting existing visits',async t=>{
  const {page,appointments}=await office(t);
  await page.evaluate(()=>Pools.commit('Pre-dispatch demo',s=>{
    delete s.demoDispatchThrough;
    s.appts=s.appts.filter(a=>!a.time);
    s.appts.push({id:Pools.uid(),jobId:'',date:Pools.ymd(),time:'08:00',title:'Office only',internal:true});
  },{quiet:true}));
  const before=await appointments();
  const rows=page.locator('.op-list [data-select]');
  await page.reload();
  assert.deepEqual(await appointments(),before);
  await page.locator('nav [data-go="dash/dispatch"]').click();
  assert.equal(await rows.count(),3);
  await page.getByRole('link',{name:'Tomorrow',exact:true}).click();
  assert.equal(await rows.count(),3);
  const saved=await appointments();
  assert.deepEqual(saved.filter(a=>!a.dispatchKey),before);
  await page.reload();
  assert.deepEqual(await appointments(),saved);
  assert.equal(await rows.count(),3);
});

test('A demo can manually refill cleared days, undo, and reload without duplicates',async t=>{
  const {page,appointments}=await office(t,390);
  const add=page.getByRole('button',{name:'Add sample stops',exact:true});
  const rows=page.locator('.op-list [data-select]');
  await page.evaluate(()=>{
    Pools.commit('Older demo',s=>{
      s.appts=s.appts.filter(a=>!a.time);
      s.appts.push({id:Pools.uid(),jobId:'',date:Pools.ymd(),time:'08:00',title:'Office only',internal:true});
    },{quiet:true});
    Pools.go('dash/dispatch');
  });
  await page.reload();
  const before=await appointments();
  assert.equal(await rows.count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await add.tap();
  assert.equal(await rows.count(),3);
  assert.equal(await add.count(),0);
  await page.getByRole('button',{name:'Undo',exact:true}).tap();
  assert.deepEqual(await appointments(),before);
  await add.tap();
  await page.getByRole('link',{name:'Tomorrow',exact:true}).tap();
  assert.equal(await rows.count(),3);
  const saved=await appointments();
  assert.deepEqual(saved.filter(a=>!a.dispatchKey),before);
  await page.reload();
  assert.equal(await rows.count(),3);
  assert.equal(await add.count(),0);
  assert.deepEqual(await appointments(),saved);
  await page.evaluate(()=>Pools.commit('Unrelated jobs',s=>{
    s.appts=s.appts.filter(a=>!a.dispatchKey);
    for(const j of s.jobs)j.client='Different customer';
  },{quiet:true}));
  assert.equal(await rows.count(),0);
  assert.equal(await add.count(),0);
});
