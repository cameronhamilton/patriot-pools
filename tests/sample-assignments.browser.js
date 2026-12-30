'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const serve=require('../scripts/serve');

test('Settings previews sample assignments, supports Cancel and Undo, and fills older demos just once',async t=>{
  const server=serve();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const browser=await chromium.launch({channel:'chrome'}).catch(()=>chromium.launch());
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:844}});
  page.setDefaultTimeout(5500);
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  const button=name=>page.getByRole('button',{name,exact:true});
  const fill=button('Fill sample assignments');
  const jobs=()=>page.evaluate(()=>Pools.state.jobs);
  await page.goto('http://127.0.0.1:'+server.address().port+'/patriot-pools/#/settings',{timeout:15000});
  assert.equal(await fill.count(),0);
  const fresh=await jobs();
  await page.evaluate(()=>Pools.commit('Older demo',s=>{
    for(const j of s.jobs){
      j.memberIds=[j.leadId];
      delete j.memberRoles;
      if(j.number===2429)for(const t of j.tasks.slice(2))Object.assign(t,{ownerId:'',who:''});
    }
  },{quiet:true}));
  const before=await jobs();
  await fill.click();
  const dialog=page.getByRole('dialog');
  assert.match(await dialog.innerText(),/White Oak Bend/);
  assert.match(await dialog.innerText(),/Priya Shah/);
  assert.ok(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth));
  await button('Cancel').click();
  assert.deepEqual(await jobs(),before);
  await fill.click();
  await button('Apply assignments').click();
  assert.equal(await fill.count(),0);
  assert.deepEqual(await jobs(),fresh);
  await button('Undo').click();
  assert.deepEqual(await jobs(),before);
  await fill.click();
  await button('Apply assignments').click();
  await page.reload();
  assert.equal(await fill.count(),0);
  assert.deepEqual(await jobs(),fresh);
  assert.deepEqual(errors,[]);
});
