const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const serve=require('../scripts/serve');

async function workspace(t,{emptyBoard=false}={}) {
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
  await p.goto(url+'#/tv');
  if(emptyBoard)await p.evaluate(()=>Pools.commit('Clear active jobs',s=>{s.board.jobIds=[]},{quiet:true}));
  const click=selector=>p.locator(selector).first().click();
  return {context,p,click,url};
}
const more=async(p,key)=>{await p.locator('.nav-more summary').click();await p.locator('nav [data-go='+key+']').click()};
const labels=p=>p.locator('article h2').allTextContents();
const order=p=>p.locator('.active-job .board-link').allTextContents();

test('Drag, assign, prioritize and undo on the laptop while the lobby shows only anonymous project data',async t=>{
  const {context,p,click}=await workspace(t,{emptyBoard:true});
  const {maple,bramble,lead,owner}=await p.evaluate(()=>{
    Pools.commit('Clear Maple assignment',s=>{
      const j=s.jobs[0];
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
  await row.filter({hasText:'Maple Fern'}).dragTo(p.locator('.board-empty'));
  await tv.getByText(maple,{exact:true}).waitFor({timeout:2000});
  await tv.getByText('Crew being scheduled').waitFor();
  assert.match(await tv.locator('article').innerText(),/54%/);
  await click('nav [data-go=jobs]');
  const job=p.locator('.job-row').filter({hasText:'Maple Fern'}),assign=job.locator('.job-crew');
  assert.match(await job.innerText(),/63%/);
  await assign.click();
  for(const person of [lead,owner])await p.getByLabel(person.name,{exact:true}).check();
  await p.selectOption('select[name=lead]',lead.id);
  await p.selectOption('select[name=owner]',owner.id);
  await click('[form=off-form]');
  const members=()=>tv.locator('.member>span').allTextContents();
  await tv.getByText('Jordan L.',{exact:true}).waitFor({timeout:2000});
  assert.deepEqual(await members(),['Jordan L.','Marcus H.']);
  await assign.click();
  await p.selectOption('select[name=lead]',owner.id);
  await click('[form=off-form]');
  await tv.waitForFunction(()=>document.querySelector('.member>span').textContent==='Marcus H.');
  assert.deepEqual(await p.evaluate(()=>{
    const j=Pools.state.jobs[0];
    return [j.memberIds.length,j.leadId===Pools.state.people[1].id,Pools.progress(j).next.ownerId===j.leadId];
  }),[2,true,true]);
  assert.match(await assign.getAttribute('aria-label'),/Marcus Hill \(lead\).*Jordan Lee/);
  await click('nav [data-go=tv]');
  await p.locator('[data-board=add]').first().press('Enter');
  const cards=p.locator('.active-job');
  await cards.last().locator('.grip').dragTo(cards.first(),{targetPosition:{x:20,y:6}});
  const desired=['482 Bramblewood Court','740 Maple Fern Way'];
  assert.deepEqual(await order(p),desired);
  await p.locator('[data-board=down]').first().press('Enter');
  assert.deepEqual(await order(p),desired.slice().reverse());
  await p.locator('[data-board=up]').last().press('Enter');
  await click('[data-board=remove]');
  assert.equal(await cards.count(),1);
  assert.equal(await p.locator('.available-job').count(),6);
  await click('#toast button');
  await p.reload();
  await tv.reload();
  assert.deepEqual(await order(p),desired);
  assert.deepEqual(await labels(tv),[bramble,maple]);
  await p.frameLocator('.lobby-frame').getByText(bramble,{exact:true}).waitFor();
  await click('nav [data-go=log]');
  const snapshot=await p.evaluate(()=>JSON.parse(localStorage.getItem('pp.lobby.1')));
  assert.deepEqual(Object.keys(snapshot).sort(),['at','cards','theme','version']);
  for(const card of snapshot.cards) assert.deepEqual(Object.keys(card).sort(),['crew','current','done','extra','label','last','phase','progress','scene','status','team','total']);
  assert.equal(await tv.evaluate(()=>typeof globalThis.Pools),'undefined');
  assert.equal(await tv.locator('button,a,form,input,main img').count(),0);
  const logo=tv.locator('img');
  assert.equal(await logo.count(),1);
  assert.equal(await logo.getAttribute('alt'),'Patriot Pools & Spas');
  assert.equal(await logo.getAttribute('src'),'assets/patriot-pools-logo.webp');
  await logo.evaluate(el=>el.decode());
  const publicData=await tv.locator('body').innerText()+JSON.stringify(snapshot);
  assert.doesNotMatch(publicData,/Bramblewood|Delia|Maple|Brightline|tile|rowan|@/i);
  for(const person of [lead,owner])assert.ok(!publicData.includes(person.name));
});

test('The lobby rejects private labels and updates after a crew member completes an assigned step',async t=>{
  const {p,click}=await workspace(t,{emptyBoard:true});
  const [otherLabel,crewName]=await p.evaluate(()=>[Pools.state.jobs[1].displayLabel,Pools.state.people[0].name]);
  await click('[data-board=add]');
  await click('[data-board=labels]');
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
  await click('nav [data-go=jobs]');
  await click('.job-crew');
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

test('Seven projects rotate, recover after a stale connection and disappear from display on archive',async t=>{
  const {context,p,url}=await workspace(t);
  const projects=await p.evaluate(()=>{
    const open=Pools.state.jobs.filter(j=>!j.archived);
    Pools.commit('Test board',s=>{s.board.jobIds=open.map(j=>j.id)});
    return open.map(j=>j.displayLabel);
  });
  assert.equal(projects.length,7);
  const tv=await context.newPage();
  await tv.clock.install();
  await tv.goto(url+'lobby.html');
  assert.deepEqual(await labels(tv),projects.slice(0,4));
  assert.equal(await tv.evaluate(()=>document.documentElement.scrollHeight),720);
  await tv.clock.fastForward(12500);
  await tv.getByText('Page 2 of 2').waitFor();
  assert.deepEqual(await labels(tv),projects.slice(4));
  await p.evaluate(()=>Pools.commit('Archive',s=>{s.jobs.find(j=>j.id===s.board.jobIds[6]).archived=true}));
  await tv.waitForFunction(()=>document.querySelectorAll('article').length===6&&!document.querySelector('.dots'));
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
  await second.goto(url+'#/tv');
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
  await click('[data-board=remove]');
  assert.match(await p.locator('#toast').innerText(),/read-only/);
  assert.equal(await second.locator('.active-job').count(),1);
});

test('A suspended editor keeps an open draft, then reloads the winning change before updating the TV',async t=>{
  const {context,p,click,url}=await workspace(t,{emptyBoard:true});
  await click('[data-board=add]');
  await click('[data-board=labels]');
  await p.fill('#labels [name=project]','Draft on the first laptop');
  const second=await context.newPage();
  await second.goto(url+'#/tv');
  await second.locator('[data-session=take]').click();
  await second.locator('[data-board=labels]').click();
  await second.fill('#labels [name=project]','Ocean Blue');
  await second.click('[form=labels]');
  await p.getByText(/This record changed/).waitFor();
  await second.close();
  await p.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
  assert.equal(await p.locator('#labels [name=project]').inputValue(),'Draft on the first laptop');
  await click('[form=labels]');
  assert.match(await p.locator('#toast').innerText(),/out of date/);
  await click('[data-close]');
  await p.getByText('Ocean Blue').waitFor();
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem(Pools.displayKey)).cards[0].label),'Ocean Blue');
});

test('Needs attention opens the precise submission and Back keeps the filter and search',async t=>{
  const {p,click}=await workspace(t);
  const {target,address}=await p.evaluate(()=>{
    const {id:jobId,address}=Pools.state.jobs.find(j=>!j.archived&&!Pools.state.board.jobIds.includes(j.id));
    const id=Pools.uid();
    Pools.commit('Private sample',s=>s.updates.push({jobId,id,at:Date.now(),by:'Crew',text:'Review me',photos:[]}));
    return {target:id,address};
  });
  await click('nav [data-go=jobs]');
  assert.equal(await p.locator('.job-row').count(),7);
  await click('[data-go="jobs/attention"]');
  await p.fill('#jobSearch',address);
  assert.equal(await p.locator('.job-row:visible').count(),1);
  await p.locator('.job-alerts a.btn[href$="/upd/'+target+'"]').click();
  assert.ok(p.url().endsWith('/upd/'+target));
  await click('button[data-back]');
  await p.locator('.order-switch .selected').filter({hasText:'Needs attention'}).waitFor();
  assert.equal(await p.locator('#jobSearch').inputValue(),address);
  assert.equal(await p.locator('.job-row:visible').count(),1);
});

test('The Jobs home finishes a step, resumes a blocked one and switches a job on the TV',async t=>{
  const {p,click}=await workspace(t);
  await p.evaluate(()=>Pools.go('dash'));
  const row=name=>p.locator('.job-row').filter({hasText:name});
  await row('Larkspur').getByRole('button',{name:'Mark done'}).click();
  assert.match(await row('Larkspur').innerText(),/50%/);
  await click('#toast button');
  assert.match(await row('Larkspur').innerText(),/Backfill trenches[\s\S]*40%/);
  assert.match(await row('Quillan').innerText(),/Blocked[\s\S]*County moved the inspection/);
  p.once('dialog',d=>{assert.match(d.message(),/County moved/);d.accept()});
  await row('Quillan').getByRole('button',{name:'Resume'}).click();
  assert.match(await row('Quillan').innerText(),/In progress/);
  const toggle=row('Heron Point').locator('.tv-toggle');
  assert.equal(await toggle.getAttribute('aria-pressed'),'false');
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-pressed'),'true');
  assert.ok(await p.evaluate(()=>JSON.parse(localStorage.getItem('pp.lobby.1')).cards.some(c=>c.label==='Spillway Repair')));
});

test('Crew names can be hidden from the TV and a crew label replaces them for one job',async t=>{
  const {p,click}=await workspace(t);
  const card=()=>p.evaluate(()=>{const c=JSON.parse(localStorage.getItem('pp.lobby.1')).cards[0];return [c.team,c.crew]});
  assert.deepEqual(await card(),[['Jordan L.','Marcus H.'],'Crew A']);
  await p.locator('#lobbyNames').uncheck();
  assert.deepEqual(await card(),[[],'Crew A']);
  await p.reload();
  assert.equal(await p.locator('#lobbyNames').isChecked(),false);
  await p.locator('#lobbyNames').check();
  await click('[data-board=labels]');
  await p.fill('#labels [name=crew]','Tile crew');
  await click('[form=labels]');
  assert.deepEqual(await card(),[[],'Tile crew']);
});

// Browsers under test have no TV to cast to, so both ends of the connection are simulated.
test('Casting sends only the lobby board, follows changes, reconnects after a reload and stops',async t=>{
  const {p,context,click,url}=await workspace(t);
  await p.addInitScript(()=>{
    window.sent=[];window.started=[];
    class Connection{
      constructor(id){this.id=id;this.state='connected'}
      send(text){sent.push(text)}
      terminate(){this.state='terminated';this.onterminate({type:'terminate'})}
    }
    window.PresentationRequest=class{
      constructor(urls){this.urls=urls}
      async start(){
        if(window.noTv)throw new DOMException('none','NotFoundError');
        started.push(this.urls);return new Connection('tv-1');
      }
      async reconnect(id){return new Connection(id)}
    };
  });
  await p.reload();
  await p.evaluate(()=>{window.noTv=true});
  await click('[data-board=cast]');
  await p.getByText(/No TV found/).waitFor();
  await p.evaluate(()=>{window.noTv=false});
  await click('[data-board=cast]');
  await p.getByRole('button',{name:'Stop casting'}).waitFor();
  assert.deepEqual(await p.evaluate(()=>started),[[url+'lobby.html']]);
  await p.locator('[data-board=remove]').first().click();
  const board=await p.evaluate(()=>sent.at(-1));
  assert.equal(JSON.parse(board).cards.length,3);
  assert.doesNotMatch(board,/Fairmont|Okafor|Larkspur|Quillan|Bramblewood|Marcus Hill/);
  await p.reload();
  await p.getByRole('button',{name:'Stop casting'}).waitFor();
  await p.waitForFunction(()=>sent.length>0);
  await click('[data-board=cast]');
  await p.getByRole('button',{name:'Cast to TV'}).waitFor();

  // The cast page has its own empty profile and learns everything from the connection.
  const remote=await context.browser().newContext({viewport:{width:1280,height:720}});
  t.after(()=>remote.close());
  const tv=await remote.newPage();
  await tv.addInitScript(()=>{
    window.connection={state:'connected',send(text){this.asked=text}};
    Object.defineProperty(navigator,'presentation',{value:{receiver:{connectionList:Promise.resolve({connections:[connection]})}}});
  });
  await tv.goto(url+'lobby.html');
  await tv.getByText('Waiting for the project board').waitFor();
  assert.equal(await tv.evaluate(()=>connection.asked),'ready');
  await tv.evaluate(data=>connection.onmessage({data}),board);
  assert.deepEqual(await labels(tv),['Lap Pool','Hillside Pool','Terrace Pool']);
  await tv.evaluate(()=>connection.onmessage({data:'{"version":99}'}));
  assert.equal((await labels(tv)).length,3);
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
  await more(p,'cust');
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

test('Lobby activity and step counts follow public progress without copying job text',async t=>{
  const {p,context,click,url}=await workspace(t);
  const tv=await context.newPage();
  await tv.goto(url+'lobby.html');
  const first=tv.locator('article').first();
  assert.match(await first.innerText(),/Material delivery/);
  assert.match(await first.innerText(),/7 of 13 steps/);
  assert.equal(await tv.locator('.scene svg').count(),4);
  assert.equal(await tv.locator('.metric').innerText().then(s=>s.replace(/\s+/g,' ')),'4 Active jobs');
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
  await click('[data-board=labels]');
  await p.selectOption('#labels [name=scene]','none');
  await p.selectOption('#labels [name=activity]','layout');
  await click('[form=labels]');
  await first.getByText('Site layout').waitFor();
  assert.equal(await first.locator('.scene').count(),0);
  const snapshot=()=>p.evaluate(()=>localStorage.getItem('pp.lobby.1'));
  assert.doesNotMatch(await snapshot(),/Personal logistics|Note to homeowner|Unapproved|Do not show|equipment purchase|Maple Fern|Jordan Lee/);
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
test('Lobby cards fit at TV sizes with one to six long labels and older snapshots',async t=>{
  const {p,context,url}=await workspace(t);
  const tv=await context.newPage();
  await tv.goto(url+'lobby.html');
  for(const [width,height] of [[1280,720],[1920,1080],[1366,640]]){
    await tv.setViewportSize({width,height});
    for(const named of [true,false])for(let n=1;n<=6;n++){
      await p.evaluate(([n,named])=>Pools.commit('Layout sample',s=>{
        for(const person of s.people)Object.assign(person,{name:'W'.repeat(30),type:'crew'});
        s.board.jobIds=s.jobs.filter(j=>!j.archived).slice(0,n).map((j,i)=>{
          j.displayLabel='W'.repeat(31)+i;
          j.crewAlias=named?'':'W'.repeat(26);
          j.memberIds=s.people.map(p=>p.id);
          return j.id;
        });
      },{quiet:true}),[n,named]);
      await tv.waitForFunction(([n,named])=>document.querySelectorAll('article').length===n&&document.querySelectorAll('.team').length===(named?n:0),[n,named]);
      assert.ok(await tv.evaluate(()=>document.documentElement.scrollHeight<=innerHeight&&
        document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('article')].every(card=>
          card.querySelector('.bottom').getBoundingClientRect().bottom<=card.getBoundingClientRect().bottom+1&&
          card.querySelector('.crew').getBoundingClientRect().right<=card.getBoundingClientRect().right&&
          card.querySelector('.activity').lastElementChild.getBoundingClientRect().bottom<=card.querySelector('.crew').getBoundingClientRect().top+1)),[width,height,n,named].join(' '));
    }
  }
  await p.evaluate(()=>localStorage.setItem('pp.lobby.1',JSON.stringify({version:1,at:Date.now(),cards:[
    {label:'Earlier pool',crew:'Crew A',progress:33,phase:'Planning'}]})));
  await tv.getByText('Earlier pool').waitFor();
  assert.match(await tv.locator('article').innerText(),/33%/);
});
