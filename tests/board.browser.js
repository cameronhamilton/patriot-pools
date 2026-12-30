const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const serve=require('../scripts/serve');

async function workspace(t,{emptyBoard=false,lobbyWidget=false}={}) {
  const server=serve();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const b=await chromium.launch({channel:'chrome'}).catch(()=>chromium.launch());
  t.after(()=>b.close());
  const context=await b.newContext({viewport:{width:1280,height:720}});
  const errors=[];
  context.setDefaultTimeout(4500);
  context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
  t.after(()=>assert.deepEqual(errors,[]));
  const p=await context.newPage();
  const url='http://127.0.0.1:'+server.address().port+'/patriot-pools/';
  await p.goto(url);
  if(emptyBoard)await p.evaluate(()=>Pools.commit('Clear active jobs',s=>{s.board.jobIds=[]},{quiet:true}));
  if(lobbyWidget){
    await p.getByRole('button',{name:'Customize dashboard'}).click();
    await p.locator('[data-widget-action=options]').click();
    await p.locator('[data-widget-row=lobby]').getByRole('checkbox').check();
    await p.locator('[data-widget-action=save]').click();
  }
  const click=selector=>p.locator(selector).first().click();
  return {context,p,click,url};
}
const labels=p=>p.locator('article h2').allTextContents();
const order=p=>p.locator('.active-job .board-link').allTextContents();

test('Drag, assign, prioritize and undo while the lobby shows assigned crew and anonymous project labels',async t=>{
  const {context,p,click}=await workspace(t,{emptyBoard:true,lobbyWidget:true});
  await p.locator('.lobby-control [data-lobby-addresses]').uncheck();
  const {maple,bramble,lead,owner}=await p.evaluate(()=>{
    Pools.commit('Clear Maple assignment',s=>{
      const j=s.jobs[0];
      s.people[0].alias='Old crew alias 1';
      s.people[1].alias='Old crew alias 2';
      Object.assign(j,{leadId:'',memberIds:[],crewAlias:''});
      Object.assign(Pools.progress(j).next,{ownerId:'',who:''});
    },{quiet:true});
    const [maple,bramble]=Pools.state.jobs,[lead,owner]=Pools.state.people;
    return {maple:maple.displayLabel,bramble:bramble.displayLabel,lead,owner};
  });
  const pending=context.waitForEvent('page');
  await click('a[href="lobby.html"]');
  const tv=await pending;
  await tv.getByText('No active projects on display').waitFor();
  await p.bringToFront();
  const row=p.locator('.available-job:visible');
  await p.locator('#job-search').fill('maple');
  assert.equal(await p.locator('.available-job:visible').count(),1);
  // The TV button is in the last grid row. Bring both ends of the drag
  // into view before pressing the mouse so Chrome starts a native drag.
  await p.locator('.board-empty').scrollIntoViewIfNeeded();
  await row.dragTo(p.locator('.board-empty'));
  await tv.getByText(maple,{exact:true}).waitFor({timeout:2000});
  await tv.getByText('Unassigned',{exact:true}).waitFor();
  assert.match(await p.locator('.active-job').innerText(),/10 of 16/);
  assert.match(await tv.locator('article').innerText(),/54%/);
  await click('[data-board=assign]');
  const member=p.locator('dialog input[name=memberName]');
  assert.equal(await p.locator('dialog select[name=lead],dialog select[name=owner]').count(),0);
  await member.fill(lead.name);
  await click('#addCrew');
  await member.fill(owner.name);
  await p.locator('dialog select[name=role]').selectOption({label:'Plumber'});
  await click('[form=off-form]');
  assert.equal(await p.evaluate(()=>Pools.progress(Pools.state.jobs[0]).next.ownerId),'');
  await click('[data-board=owner]');
  await p.selectOption('select[name=owner]',owner.id);
  await click('[form=off-form]');
  const roster=tv.locator('.roster span');
  await tv.getByText(lead.name,{exact:true}).waitFor({timeout:2000});
  assert.deepEqual(await roster.allTextContents(),[lead.name,owner.name]);
  await click('[data-board=assign]');
  await p.getByRole('button',{name:'Remove '+lead.name,exact:true}).click();
  await member.fill(lead.name);
  await click('#addCrew');
  await click('[form=off-form]');
  await roster.first().filter({hasText:owner.name}).waitFor({timeout:2000});
  assert.deepEqual(await roster.allTextContents(),[owner.name,lead.name]);
  assert.deepEqual(await p.evaluate(()=>{
    const j=Pools.state.jobs[0];
    return [j.memberIds.length,j.leadId===Pools.state.people[1].id,Pools.progress(j).next.ownerId===j.leadId];
  }),[2,true,true]);
  await p.locator('#job-search').clear();
  await p.locator('[data-board=add]').first().press('Enter');
  const cards=p.locator('.active-job');
  await cards.last().locator('.grip').dragTo(cards.first(),{targetPosition:{x:20,y:15}});
  const desired=['482 Bramblewood Court','740 Maple Fern Way'];
  assert.deepEqual(await order(p),desired);
  await cards.first().locator('.card-menu summary').press('Enter');
  await p.locator('[data-board=down]').first().press('Enter');
  assert.deepEqual(await order(p),desired.slice().reverse());
  await cards.last().locator('.card-menu summary').press('Enter');
  await p.locator('[data-board=up]').last().press('Enter');
  await p.locator('.card-menu summary').first().click();
  await click('.card-menu[open] [data-board=remove]');
  assert.equal(await cards.count(),1);
  assert.equal(await p.locator('.available-job').count(),6);
  await click('#toast button');
  await p.reload();
  await tv.reload();
  assert.deepEqual(await order(p),desired);
  assert.deepEqual(await labels(tv),[bramble,maple]);
  const assigned=await cards.last().locator('[data-board=assign]').getAttribute('aria-label');
  assert.ok(assigned.includes(lead.name)&&assigned.includes(owner.name+' (lead)'));
  await p.locator('.board-heading [data-board=preview]').click();
  await p.frameLocator('.lobby-frame').getByText(bramble,{exact:true}).waitFor();
  await click('[data-close]');
  await click('nav [data-go=log]');
  const snapshot=await p.evaluate(()=>JSON.parse(localStorage.getItem('pp.lobby.1')));
  assert.deepEqual(Object.keys(snapshot).sort(),['at','cards','theme','version']);
  for(const card of snapshot.cards) assert.deepEqual(Object.keys(card).sort(),['crew','current','done','label','last','phase','progress','scene','status','total']);
  assert.equal(await tv.evaluate(()=>typeof globalThis.Pools),'undefined');
  assert.equal(await tv.locator('button,a,form,input,main img').count(),0);
  const logo=tv.locator('img');
  assert.equal(await logo.count(),1);
  assert.equal(await logo.getAttribute('alt'),'Patriot Pools & Spas');
  assert.equal(await logo.getAttribute('src'),'assets/patriot-pools-logo.webp');
  await logo.evaluate(el=>el.decode());
  const publicData=await tv.locator('body').innerText()+JSON.stringify(snapshot);
  assert.doesNotMatch(publicData,/Bramblewood|Delia|Maple|Brightline|tile|rowan|Plumber|@/i);
  for(const person of [lead,owner]){
    assert.ok(publicData.includes(person.name));
    assert.ok(!publicData.includes(person.alias));
    assert.ok(!publicData.includes(person.id));
  }
});

test('The TV shows addresses by default and the preview can switch all displays to anonymous labels',async t=>{
  const {context,p,click,url}=await workspace(t,{lobbyWidget:true});
  const address='5924 North Woodland Ridge Parkway, Building 17, Suite 11, Greensboro, NC 27410';
  const {addresses,projects,lead}=await p.evaluate(address=>{
    Pools.commit('Test TV headings and crews',s=>{
      const [mixed,generic,empty]=s.board.jobIds.map(id=>s.jobs.find(j=>j.id===id));
      const house=Pools.uid();
      s.people.push({id:house,name:'In-house crew',type:'crew'});
      const person=s.people[0].id;
      Object.assign(mixed,{address,leadId:house,memberIds:[house,person]});
      Object.assign(generic,{leadId:house,memberIds:[house]});
      Object.assign(empty,{leadId:'',memberIds:[]});
    });
    const jobs=Pools.state.board.jobIds.map(Pools.job);
    return {addresses:jobs.map(j=>j.address),projects:jobs.map(j=>j.displayLabel),lead:Pools.state.people[0].name};
  },address);
  const control=p.locator('.lobby-control [data-lobby-addresses]');
  assert.ok(await control.isChecked());
  const cards=()=>p.evaluate(()=>JSON.parse(localStorage.getItem(Pools.displayKey)).cards);
  const published=await cards();
  assert.deepEqual(published.slice(0,3).map(c=>c.crew),[[lead],null,[]]);
  assert.ok(published.every(c=>c.scene==='none'));
  const tv=await context.newPage();
  await tv.goto(url+'lobby.html');
  assert.deepEqual(await labels(tv),addresses);
  assert.equal(await tv.locator('article h2').first().textContent(),address);
  assert.equal(await tv.locator('.scene').count(),0);
  const articles=tv.locator('article');
  assert.equal(await articles.first().locator('.crew').innerText(),lead);
  assert.equal(await articles.nth(1).locator('.crew').count(),0);
  assert.equal(await articles.nth(2).locator('.crew').innerText(),'Unassigned');
  assert.doesNotMatch(await tv.locator('main').innerText(),/In-house crew/i);
  await p.locator('.board-heading [data-board=preview]').click();
  const preview=p.frameLocator('.lobby-frame');
  await preview.getByText(address,{exact:true}).waitFor();
  await p.locator('dialog [data-lobby-addresses]').uncheck();
  await preview.getByText(projects[0],{exact:true}).waitFor();
  await tv.getByText(projects[0],{exact:true}).waitFor();
  assert.deepEqual(await labels(preview),projects);
  assert.deepEqual(await labels(tv),projects);
  assert.equal(await control.isChecked(),false);
  assert.equal(await articles.first().locator('.crew').innerText(),lead);
  const anonymous=JSON.stringify(await cards());
  for(const location of addresses)assert.ok(!anonymous.includes(location));
  await click('[data-close]');
  await p.reload();
  await tv.reload();
  assert.equal(await control.isChecked(),false);
  assert.deepEqual(await labels(tv),projects);
  await control.check();
  await tv.getByText(address,{exact:true}).waitFor();
  assert.deepEqual(await labels(tv),addresses);
});

test('The lobby follows crew edits, cycles long rosters, and ignores aliases and unrelated staff',async t=>{
  const {context,p,url}=await workspace(t);
  const names=await p.evaluate(()=>{
    Pools.commit('Assign a large crew',s=>{
      const j=s.jobs.find(x=>x.id===s.board.jobIds[0]);
      const ids=s.people.slice(0,7).map(x=>x.id);
      Object.assign(j,{leadId:ids[0],memberIds:[...ids,ids[0],ids[1]],crewAlias:'Old override'});
    });
    return Pools.state.people.slice(0,7).map(x=>x.name).filter(name=>name!=='In-house crew');
  });
  const tv=await context.newPage();
  await tv.clock.install();
  await tv.goto(url+'lobby.html');
  await tv.evaluate(()=>document.fonts.ready);
  const roster=tv.locator('.roster').first();
  assert.deepEqual(await roster.locator('span').allTextContents(),names);
  assert.equal(await roster.evaluate(el=>el.scrollTop),0);
  await tv.clock.fastForward(6100);
  assert.ok(await roster.evaluate(el=>el.scrollTop>0));
  await p.locator('nav [data-go=crew]').click();
  await p.getByRole('button',{name:'Edit '+names[0],exact:true}).click();
  await p.fill('#off-form [name=name]','Taylor Reed');
  await p.click('[form=off-form]');
  await roster.getByText('Taylor Reed',{exact:true}).waitFor();
  assert.deepEqual(await roster.locator('span').allTextContents(),['Taylor Reed',...names.slice(1)]);
  await p.evaluate(()=>Pools.commit('Imported roster',s=>{
    s.people[0].name=s.jobs[0].client;
    s.people[1].name='Private contact 555-555-0123';
  }));
  const snapshot=await p.evaluate(()=>localStorage.getItem(Pools.displayKey));
  assert.doesNotMatch(snapshot,/Delia Fairmont|Old override|Private contact|555-555-0123|In-house crew/);
});

test('The lobby rejects private labels and updates after a crew member completes an assigned step',async t=>{
  const {p,click}=await workspace(t,{emptyBoard:true,lobbyWidget:true});
  await p.locator('.lobby-control [data-lobby-addresses]').uncheck();
  const [otherLabel,crewName]=await p.evaluate(()=>[Pools.state.jobs[1].displayLabel,Pools.state.people[0].name]);
  await click('[data-board=add]');
  await click('.card-menu summary');
  await click('.card-menu[open] [data-board=labels]');
  for(const text of [crewName,'Delia Fairmont','482 Bramblewood Court','(555) 010-0142','custom@example.com']){
    await p.fill('[name=project]',text);
    await click('[form=labels]');
    assert.match(await p.locator('#toast').textContent(),/anonymous/);
  }
  await p.fill('[name=project]',otherLabel.toLowerCase());
  await click('[form=labels]');
  assert.match(await p.locator('#toast').textContent(),/Another project uses this label/);
  await p.fill('[name=project]','Blue Lagoon');
  await click('[form=labels]');
  await click('[data-board=owner]');
  await p.selectOption('select[name=owner]',{index:1});
  await click('[form=off-form]');
  const snapshot=await p.evaluate(()=>{
    const j=Pools.state.jobs[0],t=Pools.progress(j).next;
    Pools.switchView('worker',t.ownerId);
    Pools.changeStatus(j.id,t.id,'done');
    return JSON.parse(localStorage.getItem(Pools.displayKey)).cards[0];
  });
  assert.equal(snapshot.label,'Blue Lagoon');
  assert.equal(snapshot.progress,62);
  await p.evaluate(()=>Pools.switchView('customer',Pools.state.jobs[0].id));
  assert.equal(await p.locator('#toast button').count(),0);
  assert.match(await p.locator('main').innerText(),/8 of 13 steps complete/);
});

async function sevenProjects(p){
  const projects=await p.evaluate(()=>{
    const open=Pools.state.jobs.filter(j=>!j.archived);
    Pools.commit('Test board',s=>{s.board.jobIds=open.map(j=>j.id)});
    return open.map(j=>j.address);
  });
  assert.equal(projects.length,7);
  return projects;
}

test('TV cards use one text size for details and larger, consistently sized addresses',async t=>{
  const {context,p,url}=await workspace(t);
  const projects=await sevenProjects(p);
  const tv=await context.newPage();
  const sizes=selector=>tv.locator('article '+selector+':visible').evaluateAll(nodes=>
    nodes.filter(el=>el.innerText.trim()).map(el=>parseFloat(getComputedStyle(el).fontSize)));
  for(const [width,height] of [[1280,720],[1920,1080]]){
    await tv.setViewportSize({width,height});
    await tv.goto(url+'lobby.html');
    await tv.evaluate(()=>document.fonts.ready);
    assert.deepEqual(await labels(tv),projects.slice(0,6));
    const addresses=await sizes('h2'),details=[];
    assert.equal(addresses.length,6);
    assert.ok((await tv.locator('article .heading p').allInnerTexts()).includes('Planning & Permits'));
    for(const selector of ['.heading p','.event span','.event b','.roster span','.progress span','.progress b']){
      const values=await sizes(selector);
      assert.ok(values.length,'Missing visible TV text for '+selector);
      details.push(...values);
    }
    assert.equal(new Set(details).size,1,'Card details vary in size at '+height+'p');
    assert.equal(new Set(addresses).size,1,'Addresses vary in size at '+height+'p');
    assert.ok(addresses[0]>details[0],'Addresses should stand out at '+height+'p');
  }
});

test('Settings saves the page timer and changes rotation on an open TV',async t=>{
  const {context,p,url}=await workspace(t);
  const projects=await sevenProjects(p);
  await p.locator('nav [data-go=settings]').click();
  const seconds=p.locator('input[name=lobbyPageSeconds]');
  const save=p.getByRole('button',{name:'Save timer',exact:true});
  assert.equal(await seconds.inputValue(),'12');
  for(const invalid of ['4','121']){
    await seconds.fill(invalid);
    assert.equal(await seconds.evaluate(el=>el.checkValidity()),false);
  }
  const tv=await context.newPage();
  await tv.clock.install();
  await tv.goto(url+'lobby.html');
  assert.deepEqual(await labels(tv),projects.slice(0,6));
  await seconds.fill('20');
  await save.click();
  await tv.clock.runFor(19000);
  assert.deepEqual(await labels(tv),projects.slice(0,6));
  await tv.clock.runFor(1500);
  assert.deepEqual(await labels(tv),projects.slice(6));
  await seconds.fill('5');
  await save.click();
  await tv.clock.runFor(4000);
  assert.deepEqual(await labels(tv),projects.slice(6));
  await tv.clock.runFor(1500);
  assert.deepEqual(await labels(tv),projects.slice(0,6));
  await p.reload();
  assert.equal(await seconds.inputValue(),'5');
});

test('Seven projects rotate, recover after a stale connection and disappear from display on archive',async t=>{
  const {context,p,url}=await workspace(t);
  const projects=await sevenProjects(p);
  const tv=await context.newPage();
  await tv.emulateMedia({reducedMotion:'no-preference'});
  await tv.clock.install();
  await tv.goto(url+'lobby.html');
  const animation=()=>tv.locator('#lobby section').evaluate(grid=>getComputedStyle(grid).animationName);
  assert.equal(await animation(),'none');
  assert.deepEqual(await labels(tv),projects.slice(0,6));
  const firstSlot=await tv.locator('article').first().boundingBox();
  assert.equal(await tv.evaluate(()=>document.documentElement.scrollHeight),720);
  await tv.clock.fastForward(12500);
  await tv.getByText('Page 2 of 2').waitFor();
  assert.deepEqual(await labels(tv),projects.slice(6));
  assert.deepEqual(await tv.locator('article').boundingBox(),firstSlot);
  assert.equal(await animation(),'lobby-page-in');
  await p.evaluate(()=>Pools.commit('Update address',s=>{s.jobs.find(j=>j.id===s.board.jobIds[6]).address='21 Maple Street'}));
  await tv.getByText('21 Maple Street',{exact:true}).waitFor();
  assert.equal(await animation(),'none');
  await tv.emulateMedia({reducedMotion:'reduce'});
  await tv.clock.fastForward(12500);
  await tv.getByText('Page 1 of 2').waitFor();
  assert.equal(await animation(),'none');
  await tv.clock.fastForward(12500);
  await tv.getByText('Page 2 of 2').waitFor();
  assert.equal(await animation(),'none');
  await p.evaluate(()=>Pools.commit('Archive',s=>{s.jobs.find(j=>j.id===s.board.jobIds[6]).archived=true}));
  await tv.getByText('Page 1 of 1').waitFor();
  assert.deepEqual(await labels(tv),projects.slice(0,6));
  await tv.clock.fastForward(61000);
  await tv.locator('footer .paused').waitFor();
  await tv.clock.setFixedTime(new Date());
  await p.evaluate(()=>Pools.publishBoard());
  await tv.locator('footer .live').waitFor();
  await p.evaluate(()=>localStorage.setItem('pp.lobby.1','{"version":99}'));
  await tv.getByText('Waiting for the project board').waitFor();
  assert.equal((await labels(tv)).length,0);
  await p.evaluate(()=>Pools.publishBoard());
  await tv.getByText(projects[0],{exact:true}).waitFor();
});

test('Quota failure and a second editor cannot replace the saved board or publish a rejected change',async t=>{
  const {context,p,click,url}=await workspace(t,{emptyBoard:true});
  const second=await context.newPage();
  await second.goto(url);
  await second.locator('[data-session=take]').waitFor();
  await second.locator('[data-board=add]').first().click();
  assert.match(await second.locator('#toast').innerText(),/read-only/);
  await p.evaluate(()=>{
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k===Pools.KEY)throw new DOMException('Full','QuotaExceededError');
      write.call(this,k,v);
    };
  });
  await click('[data-board=add]');
  assert.match(await p.locator('#toast').innerText(),/Save failed/);
  assert.equal(await p.locator('.active-job').count(),0);
  assert.deepEqual(await p.evaluate(()=>[JSON.parse(localStorage.getItem(Pools.KEY)).board.jobIds,JSON.parse(localStorage.getItem(Pools.displayKey)).cards]),[[],[]]);
  await second.locator('[data-session=take]').click();
  await p.locator('[data-session=take]').waitFor();
  await second.locator('[data-board=add]').first().click();
  await p.locator('.active-job').waitFor();
  await p.locator('.card-menu summary').first().click();
  await click('.card-menu[open] [data-board=remove]');
  assert.match(await p.locator('#toast').innerText(),/read-only/);
  assert.equal(await second.locator('.active-job').count(),1);
});

test('A suspended editor keeps an open draft, then reloads the winning change before updating the TV',async t=>{
  const {context,p,click,url}=await workspace(t,{emptyBoard:true,lobbyWidget:true});
  await p.locator('.lobby-control [data-lobby-addresses]').uncheck();
  await click('[data-board=add]');
  await click('.card-menu summary');
  await click('.card-menu[open] [data-board=labels]');
  await p.fill('#labels [name=project]','Draft on the first laptop');
  const second=await context.newPage();
  await second.goto(url);
  await second.locator('[data-session=take]').click();
  await second.locator('.card-menu summary').click();
  await second.locator('.card-menu[open] [data-board=labels]').click();
  await second.fill('#labels [name=project]','Ocean Blue');
  await second.click('[form=labels]');
  await p.getByText(/This record changed/).waitFor();
  await second.close();
  await p.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
  assert.equal(await p.locator('#labels [name=project]').inputValue(),'Draft on the first laptop');
  await click('[form=labels]');
  assert.match(await p.locator('#toast').innerText(),/out of date/);
  await click('[data-close]');
  await click('.card-menu summary');
  await p.getByText('Ocean Blue').waitFor();
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem(Pools.displayKey)).cards[0].label),'Ocean Blue');
});

test('Dashboard review opens the precise submission and Back retains the board and current filter',async t=>{
  const {p,click}=await workspace(t);
  const initialOrder=await order(p);
  const {target,address}=await p.evaluate(()=>{
    const {id:jobId,address}=Pools.state.jobs.find(j=>!j.archived&&!Pools.state.board.jobIds.includes(j.id));
    const id=Pools.uid();
    Pools.commit('Private sample',s=>s.updates.push({jobId,id,at:Date.now(),by:'Crew',text:'Review me',photos:[]}));
    return {target:id,address};
  });
  await p.fill('#job-search',address);
  await click('.alert-link');
  await click('[data-board=filter][data-id=updates]');
  await p.locator('#attention a.btn[href$="/upd/'+target+'"]').click();
  assert.ok(p.url().endsWith('/upd/'+target));
  await click('button[data-back]');
  await p.locator('#attention').waitFor();
  assert.ok(await p.locator('[data-id=updates].chosen').isVisible());
  await click('.attention-page a[href="#/dash"]');
  await p.locator('#job-search').waitFor();
  assert.deepEqual(await order(p),initialOrder);
  assert.equal(await p.locator('#job-search').inputValue(),address);
  assert.equal(await p.locator('.available-job:visible').count(),1);
});

test('Older tabs recognize the version marker and reload after the user chooses to update',async t=>{
  const {p,url}=await workspace(t);
  // Simulate a new index at the same path, using the pattern supported by v4.
  const html=await (await p.request.get(url)).text();
  const current=html.match(/const VERSION = '([^']+)'/)[1];
  await p.route(url,route=>route.fulfill({contentType:'text/html',body:html.replace(current,'test-upgrade')}));
  await p.evaluate(()=>Pools.checkUpdate(true));
  await p.getByRole('button',{name:'Reload'}).click();
  await p.waitForFunction(()=>typeof VERSION!=='undefined' && VERSION==='test-upgrade');
  // The inline version marker precedes the deferred dashboard render.
  await p.locator('.available-job').first().waitFor();
  assert.equal(await p.locator('.available-job').count(),3);
  assert.equal(await p.locator('.active-job').count(),4);
});

test('Mobile contact creation and explicit merge keep jobs distinct and preserve their records',async t=>{
  const {p,click}=await workspace(t);
  await p.setViewportSize({width:390,height:844});
  await click('[data-more]');
  await click('dialog [data-go=cust]');
  await click('[data-office=contact]');
  await p.fill('#off-form [name=client]','Sample contact');
  await click('[form=off-form]');
  assert.equal(await p.evaluate(()=>Pools.state.jobs.length),9);
  assert.equal(await p.locator('[data-office=start]').count(),1);
  const records=()=>p.evaluate(()=>JSON.stringify([Pools.state.jobs.map(j=>[j.id,j.address]),Pools.state.dms,Pools.state.publications,Pools.state.quotes]));
  const before=await records();
  const [a,b]=await p.evaluate(()=>Pools.state.jobs.map(j=>j.customerId));
  for(const from of [a,b]){
    await click('[data-office=merge]');
    await p.selectOption('select[name=from]',from);
    await click('[form=off-form]');
  }
  assert.equal(await records(),before);
  assert.equal(await p.evaluate(()=>Pools.state.jobs[0].customerId===Pools.state.jobs[1].customerId),true);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
  await click('#toast button');
  assert.equal(await p.evaluate(()=>Pools.state.jobs[0].customerId===Pools.state.jobs[1].customerId),false);
});

test('TV shows the latest dated public completion or falls back to checklist order for older jobs',async t=>{
  const {p,context,url}=await workspace(t);
  await p.evaluate(()=>Pools.commit('Older checklist',s=>{
    const job=s.jobs[0];
    s.board.jobIds=[job.id];
    for(const task of Pools.visibleTasks(job,s))delete task.doneAt;
    Object.assign(job.tasks.find(t=>t.internal),{
      title:'Confidential purchase',lobbyActivity:'gate',status:'done',doneAt:Date.now()
    });
  }));
  const tv=await context.newPage();
  await tv.goto(url+'lobby.html');
  const card=tv.locator('article');
  assert.equal(await card.locator('.done b').innerText(),'Concrete work');
  assert.equal(await card.locator('.next b').innerText(),'Material delivery');
  assert.ok(await card.locator('.done svg').isVisible(),'Completed checkmark is missing');
  assert.ok(await card.locator('.next svg').isVisible(),'Up next arrow is missing');
  assert.doesNotMatch(await card.innerText(),/Confidential purchase|Gate layout/);
  assert.doesNotMatch(await p.evaluate(()=>localStorage.getItem(Pools.displayKey)),/Confidential purchase|"gate"/);
  await p.evaluate(()=>Pools.commit('Restore partial completion dates',s=>{
    const job=s.jobs[0], [design,permit,dig]=Pools.visibleTasks(job,s);
    const internalTime=job.tasks.find(t=>t.internal).doneAt;
    design.doneAt=internalTime-3000;
    permit.doneAt=internalTime-1000;
    dig.doneAt=internalTime-2000;
    Pools.progress(job,true,s).next.status='blocked';
  }));
  await card.locator('.waiting').waitFor();
  assert.equal(await card.locator('.done b').innerText(),'Permitting');
  assert.equal(await card.locator('.waiting b').innerText(),'Material delivery');
  await p.evaluate(()=>Pools.commit('Reopen public steps',s=>{
    for(const task of Pools.visibleTasks(s.jobs[0],s)){
      if(task.status==='done')Object.assign(task,{status:'todo',doneAt:null});
    }
  }));
  await card.locator('.done').waitFor({state:'detached'});
  assert.equal(await card.locator('.waiting b').innerText(),'Material delivery');
});

test('Lobby activity and step counts follow public progress without copying job text',async t=>{
  const {p,context,click,url}=await workspace(t,{lobbyWidget:true});
  await p.locator('.lobby-control [data-lobby-addresses]').uncheck();
  const tv=await context.newPage();
  await tv.goto(url+'lobby.html');
  const first=tv.locator('article').first();
  assert.match(await first.innerText(),/Material delivery/);
  assert.match(await first.innerText(),/7 of 13 steps/);
  assert.equal(await tv.locator('.scene svg').count(),0);
  const counts=await p.evaluate(()=>Pools.state.board.jobIds.reduce((a,id)=>a+Pools.progress(Pools.job(id),true).done,0));
  assert.equal(await tv.locator('.metric b').last().innerText(),String(counts));
  assert.match(await tv.locator('article').nth(2).innerText(),/Awaiting\s+Inspection/);
  await p.evaluate(()=>Pools.commit('Customize public step',s=>{
    const j=s.jobs[0],t=Pools.progress(j,true,s).next;
    t.title='Personal logistics at house 123';
    t.description='Note to homeowner';
    t.publicReason='Unapproved TV copy';
    t.lobbyActivity='Do not show this text';
    j.lobbyScene='Unapproved scene';
    const internal=j.tasks.find(v=>v.internal);
    internal.title='Private equipment purchase';
    internal.doneAt=Date.now();
  }));
  await first.getByText('Finishing work').waitFor();
  await click('.card-menu summary');
  await click('.card-menu[open] [data-board=labels]');
  assert.equal(await p.locator('#labels [name=scene]').inputValue(),'none');
  await p.selectOption('#labels [name=scene]','lap');
  await p.selectOption('#labels [name=activity]','layout');
  await click('[form=labels]');
  await first.getByText('Site layout').waitFor();
  assert.equal(await first.locator('.scene svg').count(),1);
  assert.equal(await tv.locator('.scene svg').count(),1);
  const snapshot=()=>p.evaluate(()=>localStorage.getItem('pp.lobby.1'));
  assert.doesNotMatch(await snapshot(),/Personal logistics|Note to homeowner|Unapproved|Do not show|equipment purchase|Maple Fern|Delia Fairmont/);
  await p.evaluate(()=>{const j=Pools.state.jobs[0];Pools.changeStatus(j.id,Pools.progress(j,true).next.id,'done')});
  await first.getByText('8 of 13 steps').waitFor();
  assert.match(await first.locator('.done').innerText(),/Site layout/);
  assert.match(await first.locator('.next').innerText(),/Stonework/);
  const saved=JSON.parse(await snapshot());
  saved.cards[0].current='Do not publish';
  await p.evaluate(s=>localStorage.setItem('pp.lobby.1',JSON.stringify(s)),saved);
  await tv.getByText('Waiting for the project board').waitFor();
  assert.doesNotMatch(await tv.locator('body').innerText(),/Do not publish/);
});
test('Lobby cards keep their slots in a 3 by 2 TV grid with one to six long addresses and older snapshots',async t=>{
  const {p,context,url}=await workspace(t);
  const tv=await context.newPage();
  await tv.goto(url+'lobby.html');
  for(const [width,height] of [[1280,720],[1920,1080],[1366,640],[1655,1252]]){
    await tv.setViewportSize({width,height});
    let slots=[];
    for(let n=1;n<=6;n++){
      await p.evaluate(n=>Pools.commit('Layout sample',s=>{
        s.board.jobIds=s.jobs.filter(j=>!j.archived).slice(0,n).map((j,i)=>{
          j.address='W'.repeat(179)+i;
          return j.id;
        });
      },{quiet:true}),n);
      await tv.waitForFunction(n=>document.querySelectorAll('article').length===n,n);
      assert.deepEqual(await labels(tv),Array.from({length:n},(_,i)=>'W'.repeat(179)+i));
      const rects=await tv.locator('article').evaluateAll(cards=>cards.map(card=>card.getBoundingClientRect().toJSON()));
      assert.deepEqual(rects.slice(0,-1),slots,'Adding a project moved or resized an existing card');
      slots=rects;
      assert.ok(await tv.evaluate(()=>document.documentElement.scrollHeight<=innerHeight&&
        document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('article')].every(card=>
          card.querySelector('.bottom').getBoundingClientRect().bottom<=card.getBoundingClientRect().bottom+1)));
    }
    assert.equal(new Set(slots.map(r=>r.x)).size,3);
    assert.equal(new Set(slots.map(r=>r.y)).size,2);
  }
  await p.evaluate(()=>localStorage.setItem('pp.lobby.1',JSON.stringify({version:1,at:Date.now(),cards:[
    {label:'Earlier pool',crew:'Crew A',progress:33,phase:'Planning'}]})));
  await tv.getByText('Earlier pool').waitFor();
  assert.match(await tv.locator('article').innerText(),/33%/);
});
