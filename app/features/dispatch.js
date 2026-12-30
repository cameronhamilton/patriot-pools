/* Owner views share the existing job, visit, assignment and order editors. */
(() => {
  'use strict';
  const P=globalThis.Pools, W=P.work;
  const {e,btn,link,empty,muted,badge}=W;
  let selected='', supplier=true;
  const filters=[['risk','Blocked or at risk','warn'],['gaps','Crew gaps','cust'],['due','Materials due','clock'],['review','Decisions & replies','log']];
  const owner=(j,t)=>t?`<button class="op-owner" data-work="assign" data-w-id="${e(t.id)}" title="Assign step">${e(W.owner(t))} ▾</button>`:'—';
  const tone=value=>({'Blocked':'alert','At risk':'warn','Delivery due':'sky','Ready':'good','Unassigned':'warn'})[value]||'';
  function stop(j,a){
    const task=W.tasks(j).find(t=>t.id===a?.taskId);
    const t=a?task:P.progress(j).next;
    const [status,reason]=P.readiness(j,t,a);
    return {j,a,t,status,reason,id:a?.id||j.id};
  }
  function collect(j,alerts){
    const day=P.ymd();
    const visits=W.visits(j).filter(a=>!a.outcome);
    const future=visits.filter(a=>P.upcoming(a)).sort(P.bySlot);
    const current=P.progress(j).next;
    const next=stop(j,current&&future.find(a=>a.taskId===current.id));
    if(!current&&!W.tasks(j).length)Object.assign(next,{status:'Unplanned',reason:'Add the first step to this job.'});
    const rows=visits.filter(a=>a.date>=day).map(a=>stop(j,a));
    const risks=[next,...rows,...W.tasks(j).filter(t=>t.status==='blocked').map(t=>({j,t,id:t.id,status:'Blocked',reason:t.reason}))].filter(r=>['Blocked','At risk'].includes(r.status));
    const late=W.materials(j).filter(m=>m.status!=='delivered' && (m.deliveryDate&&m.needBy&&m.deliveryDate>m.needBy||m.needBy&&m.needBy<day));
    const gaps=rows.filter(r=>!P.crewMember(P.crewFor(r.a))&&j.startApptId!==r.a.id);
    const unassigned=W.tasks(j).find(t=>t.status!=='done'&&!P.crewMember(t.ownerId));
    const due=W.materials(j).filter(m=>m.qtyPending||m.needsReview||m.status!=='delivered'&&
      (m.status==='order'||!m.needBy||m.needBy<=P.dayOffset(7)||m.deliveryDate&&m.deliveryDate<=P.dayOffset(7)));
    const messages=alerts.filter(x=>x.j===j&&x.type!=='tasks');
    return {j,next,rows,future,due,messages,risk:risks[0]||late.length&&{...next,status:'At risk',reason:'Check delivery · '+late[0].name},
      gaps:gaps[0]||(!P.crewMember(j.leadId)?next:unassigned&&{j,id:unassigned.id,t:unassigned,status:'Unassigned',reason:'Assign the step before dispatch.'}),
      review:messages.length>0};
  }
  const recordsFor=alerts=>P.state.jobs.filter(j=>!j.archived).map(j=>collect(j,alerts));
  const affected=(records,key)=>records.filter(r=>key==='due'?r.due.length:r[key]).length;
  const stops=(records,day)=>records.flatMap(r=>r.rows.filter(x=>x.a.date===day)).sort((x,y)=>P.bySlot(x.a,y.a));
  P.dispatchSummary=alerts=>{
    const records=recordsFor(alerts);
    const today=P.ymd();
    const office=P.state.appts.filter(a=>!a.jobId&&!a.outcome&&P.committed(a));
    const week=Array.from({length:7},(_,n)=>{
      const date=P.dayOffset(n,today);
      const visits=stops(records,date);
      for(const a of office)if(a.date===date)visits.push({a});
      return {date,visits:visits.sort((x,y)=>P.bySlot(x.a,y.a))};
    });
    const steps=new Map(records.map(({j,next})=>[j.id,next]));
    return {week,steps,records,due:affected(records,'due'),risk:affected(records,'risk')};
  };
  function toolbar(records,view){
    return `<div class="spread op-toolbar"><div><a href="#/dash">‹ Active jobs</a><h1>Dispatch</h1></div>
      <div class="op-search">${P.icon('search')}<input id="opFind" type="search" aria-label="Find an open job" placeholder="Find an open job…" autocomplete="off"><div id="opMatches" hidden></div></div></div>
      <div class="op-counts">${filters.map(([key,title,icon])=>{
        const n=affected(records,key);
        return `<a href="#/dash${view===key?'/dispatch':'/'+key}" ${key===view?'class="on" aria-current="page"':''}>${P.icon(icon)}<span>${title}</span><b>${n}</b></a>`;
      }).join('')}</div>`;
  }
  function detail(row,rec,view){
    const {j,a,t,status,reason}=row;
    const visit=a||rec.future.find(v=>v.taskId===t?.id)||rec.future[0];
    const next=P.publicSchedule(j)[0];
    const actions=rec.messages.map(x=>`<div class="op-action"><span>${e(x.title)}</span>${x.action}</div>`).join('');
    const missing=rec.due.map(m=>btn(m.name,'material',m.id)).join('');
    return `<aside class="panel op-detail" data-w-job="${j.id}" tabindex="-1">
      <div class="spread">${link('Open job →','jobs/'+j.id+'/steps')}<button data-work="closeSelection" aria-label="Close job details">${P.icon('close')}</button></div>
      <h2>${e(j.address)}</h2><p class="sub">${e(j.client)} · ${e(t?P.milestone(j,t).name:'Site visit')}</p>
      <div class="op-facts">
        <div>Job lead <b>${e(W.lead(j))}</b></div>
        ${t?`<div>Step owner ${owner(j,t)}</div>`:''}
        ${visit?`<div>Visit owner <b>${e(P.crewMember(P.crewFor(visit))?.name||'Unassigned')}</b></div>`:''}
        <div>Public progress <b>${P.progress(j,true).pct}%</b></div>
      </div>
      ${view==='review'?actions:''}
      ${j.partial?W.hint('Partial handover · '+(P.crewMember(j.partial.ownerId)?.name||'Unassigned')+' · '+P.date(j.partial.date),'warn'):''}<div class="op-advice"><b>${e(t?.title||a?.title||'Review job')}</b><p>${e(reason)}</p>
      ${a?.time&&!P.upcoming(a)?'<p>Start time passed · confirm visit status.</p>':''}
      ${next?`<p>Homeowner sees · ${e(W.when(next))}</p>`:''}</div>
      <div class="row">${btn('Assign crew','assign')}${visit?btn('Edit visit','visit',visit.id):btn('Schedule','schedule',t?.id||'')}</div>
      ${missing?`<div class="op-action"><b>Materials</b><div class="row">${missing}</div></div>`:''}
      ${view!=='review'?actions:''}
    </aside>`;
  }
  function dispatch(records,view){
    const day=P.dayOffset(P.route[2]==='tomorrow'?1:0);
    const filter=filters.find(([k])=>k===view);
    let rows;
    if(view==='all')rows=records.map(r=>r.next);
    else if(filter)rows=records.filter(r=>r[view]).map(r=>view==='review'?r.next:r[view]);
    else rows=stops(records,day);
    const samples=!filter&&view!=='all'&&W.admin()&&!P.preview&&!P.readOnly&&
      rows.filter(r=>r.a.time).length<3 ? P.sampleDispatch(P.state) : [];
    const chosen=rows.find(r=>r.id===selected);
    const heading=view==='all'?'All open jobs':filter?filter[1]:'Stops · '+P.date(day);
    const controls=view==='all'?link('By phase & search','jobs/phase'):filter?link('Clear filter','dash/dispatch'):
      `<div class="order-switch">${link('Today','dash/dispatch',day===P.ymd()?'selected':'')}${link('Tomorrow','dash/day/tomorrow',day!==P.ymd()?'selected':'')}</div>`;
    return `<div class="op-layout ${chosen?'':'list-only'}"><section class="panel op-list">
      <div class="spread op-head"><h2>${e(heading)}</h2>${controls}</div>
      ${rows.length?'<div class="op-row op-label"><span>Project</span><span>Next action</span><span>Step owner</span><span>Status</span></div>':''}
      ${rows.map(row=>{
        const {j,t,a,status}=row,rec=records.find(x=>x.j===j);
        const v=a||rec.future.find(v=>v.taskId===t?.id)||rec.future[0],lead=W.lead(j);
        const state=view==='review'?rec.messages.length+' to review':view==='gaps'?'Crew gap':a?.time&&!P.upcoming(a)?'Awaiting update':status;
        return `<div class="op-row ${chosen===row?'picked':''}" data-w-job="${j.id}" data-select="${row.id}">
          <div><button class="op-name" aria-expanded="${chosen===row}">${e(j.address)}</button>${muted(j.client)}</div>
          <div><b>${e(t?.title||a?.title||'Review handover')}</b>${v&&t&&v.taskId!==t.id&&v.title!==t.title?muted('Next visit · '+v.title):''}${v?`<button data-work="visit" data-w-id="${v.id}" class="op-time">${e(W.when(v))}</button>`:muted('Unscheduled')}</div>
          <div>${t?`<select class="op-pick" data-pick="${t.id}" aria-label="Assign ${e(t.title)} at ${e(j.address)}">${W.options(W.memberOptions(t.ownerId,true),t.ownerId)}</select>`:e(P.crewMember(a&&P.crewFor(a))?.name||'—')}${muted('Lead · '+lead)}</div>
          <div class="op-state">${badge(state,state==='Awaiting update'||view==='gaps'?'warn':view==='review'?'sky':tone(status))}${j.partial?muted('Partial handover'):''}${view==='all'?muted('Finish · '+W.date(j.proposedEnd)):''}</div></div>`;
      }).join('')||empty(filter?'No jobs need attention here.':'No stops scheduled. Add an appointment or check Crew week.')}
      ${samples.some(a=>a.date===day)?`<div class="op-bottom">${muted('Fill gaps on demo jobs with '+samples.length+' crew-only visits through '+P.date(samples.at(-1).date)+'.')}${btn('Add sample stops','sampleDispatch')}</div>`:''}
      <div class="op-bottom">${btn('+ Appointment','newVisit',day)}${link('Open calendar →','cal/'+day)}</div>
    </section>${chosen?detail(chosen,records.find(r=>r.j===chosen.j),view):''}</div>`;
  }
  function week(records){
    const date=/^\d{4}-\d\d-\d\d$/.test(P.route[2])?P.route[2]:P.ymd();
    const first=P.dayOffset(-((new Date(date+'T12:00').getDay()+6)%7),date);
    const days=Array.from({length:7},(_,i)=>P.dayOffset(i,first));
    const visits=P.state.appts.filter(a=>days.includes(a.date)&&!a.outcome&&(!a.jobId||records.some(r=>r.j.id===a.jobId))&&P.committed(a)).sort(P.bySlot);
    const visitOwner=a=>P.crewMember(P.crewFor(a))?.id||'';
    const scheduled=new Set(visits.map(visitOwner));
    const crews=[['','Unassigned'],...W.people()];
    const free=crews.filter(([id])=>id&&!scheduled.has(id));
    const cell=a=>{
      const j=P.job(a.jobId);
      const conflict=P.conflicts(a).length>0;
      const status=a.changeRequest||a.needsReview?badge('Review date','warn'):W.visibility(a,j);
      return `<button data-work="visit" data-w-id="${a.id}" class="op-shift ${conflict?'op-conflict':''}"><b>${e(P.clock(a.time))} ${conflict?'· Conflict':''}</b>
      ${e(j?.address)}<small>${e(a.title)}<span class="op-week-owner"> · ${e(P.crewMember(P.crewFor(a))?.name||'Unassigned')}</span></small><span class="op-visit-state">${status}</span></button>`;
    };
    return `<section class="panel op-week"><div class="spread op-head"><h2>Crew week · ${P.date(first)} – ${P.date(days[6])}</h2>
      <div class="row">${link('‹ Previous','cal/week/'+P.dayOffset(-7,first))}${link('This week','cal/week') }${link('Next ›','cal/week/'+P.dayOffset(7,first))}${btn('+ Appointment','newVisit',date)}</div></div>
      <div class="op-week-grid"><table><thead><tr><th scope="col">Crew</th>${days.map(d=>`<th scope="col" ${d===P.ymd()?'aria-current="date"':''}>${new Date(d+'T12:00').toLocaleDateString('en-US',{weekday:'short'})} ${Number(d.slice(-2))}</th>`).join('')}</tr></thead>
      <tbody>${crews.filter(([id])=>scheduled.has(id)).map(([id,name])=>`<tr><th scope="row">${e(name)}</th>${days.map(d=>`<td>${visits.filter(a=>visitOwner(a)===id&&a.date===d).map(cell).join('')}</td>`).join('')}</tr>`).join('')}</tbody></table>
      ${!visits.length?empty('No visits scheduled this week.'):''}
      ${visits.length&&free.length?`<div class="op-week-free"><b>No visits this week</b> ${e(free.map(([,name])=>name).join(' · '))}</div>`:''}</div>
      <div class="op-agenda">${days.map(d=>`<h3>${P.date(d)}</h3>${visits.filter(a=>a.date===d).map(cell).join('')||muted('No visits')}`).join('')}</div></section>`;
  }
  function orders(records,due){
    const filter=P.route[0]==='materials'?P.route[1]:'all';
    const items=records.flatMap(r=>(due?r.due:W.materials(r.j))).filter(m=>
      filter==='all'||(filter==='received'?m.status==='delivered':m.status!=='delivered'||m.qtyPending||m.needsReview));
    const group=m=>supplier?m.supplier||'Supplier pending':P.job(m.jobId).address;
    const grouped=Map.groupBy(items.sort((a,b)=>(a.needBy||'z').localeCompare(b.needBy||'z')),group);
    const held=P.state.materials.filter(m=>records.some(r=>r.j.id===m.jobId)&&!P.committed(m));
    return `<section class="panel op-orders"><div class="op-head spread"><h2>${due?'Materials due':filter==='received'?'Received':filter==='all'?'All materials':'Open orders'} · ${items.length}</h2>
      <div class="row">${due?link('All materials','materials/all'):''}${btn(supplier?'Group by job':'Group by supplier','orderGroup')}</div></div>
      ${[...grouped].map(([name,list])=>`<h3>${e(name)}</h3>${list.map(m=>`<div class="op-row">
        <div><b>${e(m.name)}</b>${muted(W.quantity(m)||'Check quantity')}</div>
        <div>${link(P.job(m.jobId).address,'jobs/'+m.jobId+'/materials')}${muted(supplier?m.orderRef: m.supplier)}</div>
        <div>${badge(m.installedDate?'Installed':m.status==='ordered'?'Ordered':m.status==='order'?'To order':'On site',m.status==='order'?'warn':m.status==='ordered'?'sky':'good')}
        ${muted(m.qtyPending?'Confirm quantity · '+P.date(m.qtyDue):m.deliveryDate?'Delivery · '+P.date(m.deliveryDate):'Due · '+W.date(m.needBy))}</div>
        <div class="row">${btn('Edit','material',m.id)}${m.status==='order'?btn('Mark ordered','ordered',m.id):m.status==='ordered'?btn('On site','received',m.id):''}</div>
        </div>`).join('')}`).join('')||empty('No materials here.')}
      ${!due&&filter!=='received'&&held.length?`<h3>On hold · scope not approved</h3>${held.map(m=>`<p class="op-head">${e(m.name)} · ${link(P.job(m.jobId).address,'cust/'+m.jobId+'/quo/'+m.quoteId)}</p>`).join('')}`:''}</section>`;
  }
  document.addEventListener('change',ev=>{
    const input=ev.target.closest('select.op-pick');
    if(!input||P.role!=='admin')return;
    const id=input.closest('[data-w-job]').dataset.wJob;
    const j=P.job(id),t=W.tasks(j).find(x=>x.id===input.dataset.pick);
    if(!t)return;
    const assigned=input.value;
    if(assigned===W.newMember){
      input.value=t.ownerId;
      P.assign(id,t.id,true);
      return;
    }
    const ok=P.commit('Step assignment saved',s=>{
      const item=W.current(s,id,true).tasks.find(x=>x.id===t.id);
      for(const a of s.appts)if(a.jobId===id&&a.taskId===item.id&&!a.outcome&&(!a.crewId||a.crewId===item.ownerId))a.crewId=assigned;
      item.ownerId=assigned;
      item.who=P.person(assigned)?.name||'';
    },{jobId:id,undo:true,detail:t.title+' · '+(P.person(assigned)?.name||'Unassigned')});
    if(!ok)input.value=t.ownerId;
  });
  let checkedDemo='';
  W.after.push(()=>{
    if(P.route[0]!=='dash'||!['dispatch','day'].includes(P.route[1])||!W.admin()||P.preview||P.readOnly)return;
    const key=P.ymd()+'-'+P.state.jobs[0]?.id;
    if(checkedDemo===key||P.state.demoDispatchThrough>=P.dayOffset(62))return;
    checkedDemo=key;
    const draft=structuredClone(P.state);
    const count=P.extendSampleDispatch(draft);
    if(count)P.commit(count+' sample stops added',s=>Object.assign(s,draft),{undo:true});
  });
  W.actions.sampleDispatch=()=>{
    if(!W.admin()||P.preview||P.readOnly)return;
    const samples=P.sampleDispatch(P.state);
    if(samples.length)P.commit(samples.length+' sample stops added',s=>{
      s.appts.push(...samples);
      s.demoDispatchThrough=P.dayOffset(62);
    },{undo:true});
  };
  W.actions.closeSelection=()=>{
    const id=selected;
    selected='';
    P.render();
    Array.from(document.querySelectorAll('[data-select]')).find(row=>row.dataset.select===id)?.querySelector('.op-name')?.focus();
  };
  W.actions.orderGroup=()=>{supplier=!supplier;P.render()};
  document.addEventListener('click',ev=>{
    const row=ev.target.closest('[data-select]');
    if(!row||ev.target.closest('[data-work],[data-pick]')||P.role!=='admin')return;
    if(selected===row.dataset.select)return W.actions.closeSelection();
    selected=row.dataset.select;
    P.render();
    const detail=document.querySelector('.op-detail');
    detail?.focus({preventScroll:true});
    if(innerWidth<=1160)detail?.scrollIntoView({block:'start'});
  });
  document.addEventListener('input',ev=>{
    if(ev.target.id!=='opFind'||P.role!=='admin')return;
    const q=ev.target.value.trim().toLowerCase(),box=document.querySelector('#opMatches');
    box.hidden=!q;
    if(!q)return;
    const rows=P.state.jobs.filter(j=>!j.archived&&W.searchText(j).includes(q));
    box.innerHTML=rows.map(j=>link(j.address+' · '+j.client,'jobs/'+j.id+'/steps')).join('')||empty('No open jobs found.');
  });
  document.addEventListener('click',ev=>{
    const box=document.getElementById('opMatches');
    if(box&&!ev.target.closest('.op-search'))box.hidden=true;
  });
  document.addEventListener('keydown',ev=>{
    if(ev.key==='Escape'&&ev.target.id==='opFind')document.getElementById('opMatches').hidden=true;
  });
  let lastRoute;
  P.operations=alerts=>{
    if(lastRoute!==P.route)selected='';
    lastRoute=P.route;
    const view=P.route[0]==='materials'?'orders':P.route[1];
    const records=recordsFor(alerts);
    if(view==='week')return `<div class="board-page"><div class="spread"><h1>Calendar</h1>${link('Month view','cal')}</div>${week(records)}</div>`;
    if(view==='orders')return `<div class="board-page"><div class="row op-materials"><h1 class="grow">Materials</h1>
      <div class="order-switch">${[['','Open'],['received','Received'],['all','All']].map(([key,text])=>
        link(text,'materials'+(key?'/'+key:''),(P.route[1]||'')===key?'selected':'')).join('')}</div>
      ${W.addButton('material','addMaterial','','accent')}</div>${orders(records,false)}</div>`;
    return `<div class="board-page">${toolbar(records,view)}${view==='due'?orders(records,true):dispatch(records,view)}</div>`;
  };
})();
