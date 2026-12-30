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

async function workspace(t,width=1366){
  const page=await browser.newPage({viewport:{width,height:844}});
  const errors=[];
  page.setDefaultTimeout(4000);
  page.on('pageerror',err=>errors.push(err.message));
  t.after(async()=>{
    await page.close();
    assert.deepEqual(errors,[]);
  });
  await page.goto(origin);
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  const field=name=>page.locator('dialog[open] input[name="'+name+'"]');
  const list=page.getByRole('listbox');
  const option=name=>list.getByRole('option',{name,exact:true});
  const addMaterial=async()=>{
    await page.evaluate(()=>Pools.go('jobs/'+Pools.state.jobs[0].id+'/materials'));
    await click('+ Add material');
  };
  return {page,click,field,list,option,addMaterial};
}

test('Existing material values support keyboard selection, click and Escape inside the editor',async t=>{
  const {page,field,list,option,addMaterial}=await workspace(t);
  await addMaterial();
  const name=field('name');
  await name.fill('glass water');
  await option('Glass waterline tile').waitFor();
  await name.press('Escape');
  await list.waitFor({state:'hidden'});
  assert.equal(await name.inputValue(),'glass water');
  await name.fill('Glass waterl');
  await option('Glass waterline tile').waitFor();
  await name.press('ArrowDown');
  await name.press('Enter');
  assert.equal(await name.inputValue(),'Glass waterline tile');
  assert.equal(await page.locator('#workForm').isVisible(),true);
  for(const [key,prefix,value] of [['qty','1','12'],['unit','box','boxes'],['supplier','Triangle Tile','Triangle Tile Supply']]){
    await field(key).fill(prefix);
    await option(value).click();
    assert.equal(await field(key).inputValue(),value);
    await list.waitFor({state:'hidden'});
  }
});

test('Only successfully saved values return after reload, scoped to their material field',async t=>{
  const {page,click,field,list,option,addMaterial}=await workspace(t,390);
  await addMaterial();
  await field('name').fill('Reefside cancelled');
  await click('Cancel');
  await addMaterial();
  await field('name').fill('Reefside invalid');
  await page.locator('#workForm [name=status]').selectOption('ordered');
  await click('Save material');
  await page.locator('#workForm [role=alert]').waitFor();
  await field('name').fill('Reefside pump');
  await field('qty').fill('714');
  await field('unit').fill('Reefside kits');
  await field('supplier').fill('Reefside Wholesale');
  await click('Save material');
  await page.locator('dialog[open]').waitFor({state:'hidden'});
  await page.reload();
  await addMaterial();
  for(const [key,value] of [['name','Reefside pump'],['unit','Reefside kits'],['supplier','Reefside Wholesale']]){
    await field(key).fill('reefside');
    await option(value).waitFor();
    assert.equal(await list.getByRole('option').count(),1,key+' contains unrelated or unsaved values');
    await option(value).click();
    assert.equal(await field(key).inputValue(),value);
  }
  await field('qty').fill('71');
  await option('714').click();
  assert.equal(await field('qty').inputValue(),'714');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
});

test('Materials from a brand-new job are immediately suggested on another job and disappear on Undo',async t=>{
  const {page,click,field,option}=await workspace(t);
  const existing=await page.evaluate(()=>Pools.state.jobs[0].id);
  await click('New job');
  await field('client').fill('Sample Customer');
  await field('address').fill('55 New Pool Lane');
  await click('Create job');
  await page.getByRole('heading',{name:'55 New Pool Lane'}).waitFor();
  await page.getByLabel('Job sections').getByRole('link',{name:'Materials'}).click();
  await click('+ Add material');
  await field('name').fill('Glass waterline edging');
  await click('Save material');
  await page.getByText('Glass waterline edging',{exact:true}).waitFor();
  await page.evaluate(id=>Pools.go('jobs/'+id+'/materials'),existing);
  await click('+ Add material');
  await field('name').fill('Glass waterline');
  await option('Glass waterline edging').waitFor();
  await click('Cancel');
  await click('Undo');
  await click('+ Add material');
  await field('name').fill('Glass waterline');
  await option('Glass waterline tile').waitFor();
  assert.equal(await option('Glass waterline edging').count(),0);
});

test('Roster names are separate from material names even though both inputs use name',async t=>{
  const {page,click,field,list,option}=await workspace(t);
  await page.locator('nav [data-go=crew]').click();
  await click('+ Add crew member');
  const name=field('name');
  await name.press('Alt+ArrowDown');
  await list.waitFor();
  await name.fill('Jordan');
  await option('Jordan Lee').waitFor();
  await name.fill('Glass waterline');
  await list.waitFor({state:'hidden'});
  assert.equal(await name.inputValue(),'Glass waterline');
});

test('A homeowner only receives suggestions from their own emailed questions',async t=>{
  const {page,click,list,option}=await workspace(t);
  const ask=async index=>{
    await page.evaluate(i=>Pools.switchView('customer',Pools.state.jobs[i].id),index);
    await click('Ask about this step');
  };
  const body=page.locator('dialog[open] textarea[name=body]');
  for(const [index,text] of ['Fern delivery is Monday','Fern delivery is Friday'].entries()){
    await ask(index);
    await body.fill(text);
    await click('Simulate email');
    await body.waitFor({state:'hidden'});
  }
  await ask(1);
  assert.equal(await body.inputValue(),'');
  await body.fill('Fern delivery');
  await option('Fern delivery is Friday').waitFor();
  await page.evaluate(()=>document.dispatchEvent(new Event('scroll')));
  assert.ok(await option('Fern delivery is Friday').isVisible());
  assert.equal(await list.getByRole('option').count(),1);
  await body.press('Escape');
  await click('Cancel');
  await ask(0);
  await body.fill('Fern delivery');
  await option('Fern delivery is Monday').waitFor();
  assert.equal(await list.getByRole('option').count(),1);
  await option('Fern delivery is Monday').click();
  assert.equal(await body.inputValue(),'Fern delivery is Monday');
});

test('Native date, time and number fields can recall saved appointment values by keyboard',async t=>{
  const {page,click,field,list}=await workspace(t);
  await page.locator('nav [data-go=cal]').click();
  await click('+ Add appointment');
  await field('title').fill('Review skimmer location');
  await field('date').fill('2042-06-18');
  await field('time').fill('16:47');
  await field('duration').fill('83');
  await click('Save appointment');
  await page.locator('dialog[open]').waitFor({state:'hidden'});
  await page.reload();
  await click('+ Add appointment');
  for(const [key,type] of [['date','date'],['time','time'],['duration','number']]){
    const input=field(key);
    assert.equal(await input.getAttribute('type'),type);
    const original=await input.inputValue();
    const saved=await page.evaluate(k=>Pools.state.appts.map(a=>a[k]).filter(Boolean).map(String),key);
    await input.press('Alt+ArrowDown');
    await list.waitFor();
    await input.press('ArrowDown');
    await input.press('Enter');
    await list.waitFor({state:'hidden'});
    const chosen=await input.inputValue();
    assert.notEqual(chosen,original);
    assert.ok(saved.includes(chosen),key+' must come from a saved appointment');
  }
  assert.equal(await field('duration').inputValue(),'83');
});

test('Replacing a saved setting keeps the previous value available after reload',async t=>{
  const {page,click,option}=await workspace(t);
  await page.locator('nav [data-go=settings]').click();
  const sender=page.locator('#prefs input[name=senderName]');
  for(const value of ['Cedar Creek Design','Pool scheduling office']){
    await sender.fill(value);
    await click('Save settings');
  }
  await page.reload();
  assert.equal(await sender.inputValue(),'Pool scheduling office');
  await sender.fill('Cedar Creek');
  await option('Cedar Creek Design').waitFor();
  await sender.press('ArrowDown');
  await sender.press('Enter');
  assert.equal(await sender.inputValue(),'Cedar Creek Design');
  assert.equal(await page.evaluate(()=>Pools.state.settings.senderName),'Pool scheduling office');
});

test('Private updates stay scoped to the author even for crew on the same job',async t=>{
  const {page,click,list,option}=await workspace(t);
  const asWorker=name=>page.evaluate(worker=>{
    const person=Pools.state.people.find(p=>p.name===worker);
    const job=Pools.state.jobs.find(j=>j.address==='740 Maple Fern Way');
    Pools.switchView('worker',person.id,false,'jobs/'+job.id+'/posts');
  },name);
  const note=page.locator('dialog[open] textarea[name=text]');
  for(const [worker,text] of [['Jordan Lee','Crew check on east gate'],['Marcus Hill','Crew check on west gate']]){
    await asWorker(worker);
    await click('Post update');
    await note.fill(text);
    await click('Submit for review');
    await page.locator('dialog[open]').waitFor({state:'hidden'});
  }
  await click('Post update');
  await note.fill('Crew check');
  await option('Crew check on west gate').waitFor();
  assert.equal(await list.getByRole('option').count(),1);
  await asWorker('Jordan Lee');
  await click('Post update');
  await note.fill('Crew check');
  await option('Crew check on east gate').waitFor();
  assert.equal(await list.getByRole('option').count(),1);
});
