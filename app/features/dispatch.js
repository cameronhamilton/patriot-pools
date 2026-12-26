/* The office calendar's Today and Week views, and the materials list. */
(() => {
  'use strict';
  const P=globalThis.Pools, W=P.work;
  const {e,btn,link,empty,muted,badge}=W;
  let supplier=true, dragId='';
  const tone=value=>({'Blocked':'alert','At risk':'warn','Delivery due':'sky','Ready':'good','Unassigned':'warn'})[value]||'';
  const page=(view,html,day=P.ymd())=>`<div class="board-page"><div class="spread"><h1>Calendar</h1><div class="row">${P.calendarTabs(view)}${btn('+ Add visit','newVisit',day,'accent')}</div></div>${html}</div>`;
  function today(jobs){
    const day=P.dayOffset(P.route[2]==='tomorrow'?1:0);
    const rows=jobs.flatMap(j=>W.visits(j).filter(a=>!a.outcome&&a.date===day).map(a=>({j,a,t:W.tasks(j).find(t=>t.id===a.taskId)}))).sort((x,y)=>P.bySlot(x.a,y.a));
    return `<section class="panel op-list">
      <div class="spread op-head"><h2>${day===P.ymd()?'Today':'Tomorrow'} · ${P.date(day)}</h2>
        <div class="row">${day===P.ymd()?link('Tomorrow ›','cal/day/tomorrow','btn ghost sm'):link('‹ Today','cal/dispatch','btn ghost sm')}</div></div>
      ${rows.length?'<div class="op-row op-label"><span>Job</span><span>Visit</span><span>Assigned to</span><span>Status</span></div>':''}
      ${rows.map(({j,a,t})=>{
        const [status,reason]=P.readiness(j,t,a);
        const state=a.time&&!P.upcoming(a)?'Awaiting update':status==='Check'?'Scheduled':status;
        return `<div class="op-row" data-w-job="${j.id}" data-visit="${a.id}">
          <div>${link(j.address,'jobs/'+j.id+'/steps','op-name')}${muted(j.client)}</div>
          <div><b>${e(a.title)}</b>${t&&t.title!==a.title?muted('Step · '+t.title):''}<button data-work="visit" data-w-id="${a.id}" class="op-time">${e(P.clock(a.time))}</button></div>
          <div>${t?`<select class="op-pick" data-pick="${t.id}" aria-label="Assign ${e(t.title)} at ${e(j.address)}">${W.options([['','Unassigned'],...W.people()],t.ownerId)}</select>`:e(P.person(P.crewFor(a))?.name||'Unassigned')}${muted('Lead · '+W.lead(j))}</div>
          <div>${badge(state,state==='Awaiting update'?'warn':tone(status))}${status==='Ready'||status==='Check'?'':muted(reason)}</div></div>`;
      }).join('')||empty('No visits scheduled.')}</section>`;
  }
  function week(jobs){
    const date=/^\d{4}-\d\d-\d\d$/.test(P.route[2])?P.route[2]:P.ymd();
    const first=P.dayOffset(-((new Date(date+'T12:00').getDay()+6)%7),date);
    const days=Array.from({length:7},(_,i)=>P.dayOffset(i,first));
    const open=P.state.appts.filter(a=>!a.outcome&&(!a.jobId||jobs.some(j=>j.id===a.jobId))&&P.committed(a));
    const visits=open.filter(a=>days.includes(a.date)).sort(P.bySlot), requests=open.filter(a=>a.changeRequest);
    const cell=a=>{
      const j=P.job(a.jobId), conflict=P.conflicts(a).length>0;
      const hidden=a.internal||j?.tasks.some(t=>t.id===a.taskId&&t.internal);
      const flag=a.changeRequest||a.needsReview?badge('Review date','warn'):a.shareRequested?badge('Review sharing','warn'):hidden?badge('Crew only'):'';
      return `<button data-work="visit" data-w-id="${a.id}" data-shift="${a.id}" draggable="true" class="op-shift ${conflict?'op-conflict':''}"><b>${e(P.clock(a.time))}${conflict?' · Overlap':''}</b>
      ${e(j?.address||'No job')}<small>${e(a.title)}<span class="op-who"> · ${e(P.person(P.crewFor(a))?.name||'Unassigned')}</span></small>${flag}</button>`;
    };
    const today=P.ymd(), now=d=>d===today?'class="op-now"':'';
    return `${requests.length?`<section class="work"><div class="wk-section"><div class="wk-panel-head"><h2>Schedule requests</h2></div>${requests.map(a=>W.visitRow(a)).join('')}</div></section>`:''}
      <section class="panel op-week"><div class="spread op-head"><h2>${P.date(first)} – ${P.date(days[6])}</h2>
      <div class="row">${link('‹ Previous','cal/week/'+P.dayOffset(-7,first),'btn ghost sm')}${link('This week','cal','btn ghost sm')}${link('Next ›','cal/week/'+P.dayOffset(7,first),'btn ghost sm')}</div></div>
      <div class="op-week-grid"><table><thead><tr><th>Crew</th>${days.map(d=>`<th ${now(d)}>${new Date(d+'T12:00').toLocaleDateString('en-US',{weekday:'short'})} <b>${+d.slice(8)}</b></th>`).join('')}</tr></thead>
      <tbody>${[...W.people(),['','Unassigned']].map(([id,name])=>`<tr><th>${e(name)}</th>${days.map(d=>`<td data-day="${d}" data-crew="${e(id)}" ${now(d)}>${visits.filter(a=>P.crewFor(a)===id&&a.date===d).map(cell).join('')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="op-tip sub">Drag a visit to another day or person. Select it to change anything else.</p>
      <div class="op-agenda">${days.filter(d=>visits.some(a=>a.date===d)).map(d=>`<h3>${new Date(d+'T12:00').toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric'})}</h3>${visits.filter(a=>a.date===d).map(cell).join('')}`).join('')||muted('No visits this week.')}</div></section>`;
  }
  function moveVisit(id,day,crewId){
    const a=P.state.appts.find(x=>x.id===id);
    if(!a||P.role!=='admin'||a.date===day&&P.crewFor(a)===crewId)return;
    const j=P.job(a.jobId), step=j?.tasks.find(t=>t.id===a.taskId), moved=a.date!==day, start=j?.startApptId===a.id;
    if(!crewId&&(step?.ownerId||start&&j.leadId))return P.toast('This visit follows '+(step?.ownerId?'its step’s owner':'the job lead')+'. Change that on the job.');
    const shared=j&&!a.internal&&!step?.internal, joins=j&&crewId&&j.leadId!==crewId&&!j.memberIds.includes(crewId)&&!W.tasks(j).some(t=>t.ownerId===crewId);
    const asks=[moved&&start&&'This is the scheduled start. Other visits and materials for the job will be marked for a date check.',
      moved&&shared&&'The homeowner will see the new date.',joins&&P.person(crewId).name+' will join the crew for '+j.address+'.'].filter(Boolean);
    if(asks.length&&!confirm('Move “'+a.title+'” to '+P.date(day)+'?\n'+asks.join('\n')))return;
    P.commit('Visit moved',s=>{
      const visit=s.appts.find(x=>x.id===id), job=a.jobId?W.current(s,a.jobId,true):null;
      if(moved&&start)W.confirmStart(s,job,day);
      if(moved)Object.assign(visit,{date:day,needsReview:false});
      if(P.crewFor(visit,s)!==crewId)visit.crewId=crewId;
      if(joins)job.memberIds.push(crewId);
    },{jobId:a.jobId,undo:true,detail:a.title+' · '+P.date(day)+' · '+(P.person(crewId)?.name||'Unassigned')});
  }
  const clean=()=>document.querySelectorAll('.op-drop').forEach(n=>n.classList.remove('op-drop'));
  document.addEventListener('dragstart',ev=>{
    const el=ev.target.closest?.('[data-shift]');
    if(!el||P.role!=='admin')return;
    dragId=el.dataset.shift;
    ev.dataTransfer.setData('text/plain',dragId);
    ev.dataTransfer.effectAllowed='move';
  });
  document.addEventListener('dragover',ev=>{
    const cell=dragId&&ev.target.closest('[data-day]');
    clean();
    if(cell){ev.preventDefault();cell.classList.add('op-drop')}
  });
  document.addEventListener('drop',ev=>{
    const cell=dragId&&ev.target.closest('[data-day]'), id=dragId;
    if(!cell)return;
    ev.preventDefault();
    clean();dragId='';
    moveVisit(id,cell.dataset.day,cell.dataset.crew);
  });
  document.addEventListener('dragend',()=>{clean();dragId=''});
  function orders(jobs){
    const filter=P.route[1];
    const items=jobs.flatMap(j=>W.materials(j)).filter(m=>
      filter==='all'||(filter==='received'?m.status==='delivered':m.status!=='delivered'||m.qtyPending||m.needsReview));
    const group=m=>supplier?m.supplier||'Supplier pending':P.job(m.jobId).address;
    const grouped=Map.groupBy(items.sort((a,b)=>(a.needBy||'z').localeCompare(b.needBy||'z')),group);
    const held=P.state.materials.filter(m=>jobs.some(j=>j.id===m.jobId)&&!P.committed(m));
    return `<section class="panel op-orders"><div class="op-head spread"><h2>${filter==='received'?'Received':filter==='all'?'All materials':'Open orders'} · ${items.length}</h2>
      <div class="row">${btn(supplier?'Group by job':'Group by supplier','orderGroup')}</div></div>
      ${[...grouped].map(([name,list])=>`<h3>${e(name)}</h3>${list.map(m=>`<div class="op-row">
        <div><b>${e(m.name)}</b>${muted(W.quantity(m)||'Check quantity')}</div>
        <div>${link(P.job(m.jobId).address,'jobs/'+m.jobId+'/materials')}${muted(supplier?m.orderRef: m.supplier)}</div>
        <div>${badge(m.installedDate?'Installed':m.status==='ordered'?'Ordered':m.status==='order'?'To order':'On site',m.status==='order'?'warn':'good')}
        ${muted(m.qtyPending?'Confirm quantity · '+P.date(m.qtyDue):m.deliveryDate?'Delivery · '+P.date(m.deliveryDate):'Due · '+W.date(m.needBy))}</div>
        <div class="row">${btn('Edit','material',m.id)}${m.status==='order'?btn('Mark ordered','ordered',m.id):m.status==='ordered'?btn('On site','received',m.id):''}</div>
        </div>`).join('')}`).join('')||empty('No materials here.')}
      ${filter!=='received'&&held.length?`<h3>On hold · scope not approved</h3>${held.map(m=>`<p class="op-head">${e(m.name)} · ${link(P.job(m.jobId).address,'cust/'+m.jobId+'/quo/'+m.quoteId)}</p>`).join('')}`:''}</section>`;
  }
  document.addEventListener('change',ev=>{
    const input=ev.target.closest('[data-pick]');
    if(!input||P.role!=='admin')return;
    const id=input.closest('[data-w-job]').dataset.wJob;
    const j=P.job(id),t=W.tasks(j).find(x=>x.id===input.dataset.pick);
    if(!t)return;
    const assigned=input.value;
    const ok=P.commit('Step assignment saved',s=>{
      const item=W.current(s,id,true).tasks.find(x=>x.id===t.id);
      for(const a of s.appts)if(a.jobId===id&&a.taskId===item.id&&!a.outcome&&(!a.crewId||a.crewId===item.ownerId))a.crewId=assigned;
      item.ownerId=assigned;
      item.who=P.person(assigned)?.name||'';
    },{jobId:id,undo:true,detail:t.title+' · '+(P.person(assigned)?.name||'Unassigned')});
    if(!ok)input.value=t.ownerId;
  });
  W.actions.orderGroup=()=>{supplier=!supplier;P.render()};
  P.operations=()=>{
    const jobs=P.state.jobs.filter(j=>!j.archived);
    if(P.route[0]==='materials')return `<div class="board-page"><div class="spread"><h1>Materials</h1>
      <div class="order-switch">${[['','Open'],['received','Received'],['all','All']].map(([key,text])=>
        link(text,'materials'+(key?'/'+key:''),(P.route[1]||'')===key?'selected':'')).join('')}</div></div>${orders(jobs)}</div>`;
    return ['dispatch','day'].includes(P.route[1])?page('cal/dispatch',today(jobs),P.dayOffset(P.route[2]==='tomorrow'?1:0)):page('cal',week(jobs));
  };
})();
