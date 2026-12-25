/* The office home screen. One row per open job, with anything needing the office attached to it. */
(() => {
  'use strict';
  const P=globalThis.Pools, W=P.work;
  const {e,btn,badge}=W;
  let query='';
  const crewOf=j=>[...new Set([j.leadId,...j.memberIds].filter(Boolean))].map(id=>P.person(id)).filter(Boolean);
  const initials=name=>name.split(/\s+/).slice(0,2).map(v=>v[0]?.toUpperCase()).join('');

  // type is used by the Today view. shown marks items the job row already states.
  function reminders(s=P.state){
    const rows=[],today=P.ymd(),soon=P.dayOffset(14);
    for(const j of s.jobs){
      const add=(title,subtitle,action,type='tasks',shown=false)=>rows.push({j,title,subtitle,action,type,shown});
      const path='cust/'+j.id+'/';
      const go=(label,route)=>W.link(label,route,'btn ghost sm');
      if(j.partial)add('Partial handover',P.person(j.partial.ownerId)?.name+' · '+P.date(j.partial.date),go('Follow up','jobs/'+j.id+'/history'),'visits');
      for(const m of s.materials.filter(m=>m.jobId===j.id&&m.qtyPending&&P.committed(m)))
        add(m.name,'Confirm amount · '+P.date(m.qtyDue),btn('Review','material',m.id));
      if(P.waiting(j).length)add('Reply to '+(j.client||j.address),'Customer message',go('Reply',path+'msgs'),'replies');
      for(const q of s.quotes.filter(q=>q.jobId===j.id&&q.answeredAt&&(!q.ackAt||q.reviewSchedule)))
        add(q.title,q.reviewSchedule?'Approved · Review dates':'Quote '+q.status,go('Review',path+'quo/'+q.id),'quotes');
      for(const u of s.updates.filter(u=>u.jobId===j.id&&!u.sentAt))
        add('Update from '+(u.by||'the office'),P.date(u.at),go('Review',path+'upd/'+u.id),'updates');
      if(j.archived)continue;
      for(const a of s.appts.filter(a=>a.jobId===j.id&&(a.changeRequest||a.needsReview||a.shareRequested)))
        add(a.title,a.changeRequest?'Reschedule request':a.shareRequested?'Sharing requested':'Check appointment',btn('Review visit','visit',a.id),'visits');
      const pr=P.progress(j);
      for(const t of j.tasks.filter(t=>P.committed(t)&&t.status==='blocked'))
        add(t.title,'Blocked · '+(t.reason||'Check with the crew'),go('Open job','jobs/'+j.id+'/steps'),'tasks',t===pr.next);
      for(const m of s.materials.filter(m=>m.jobId===j.id&&P.committed(m)&&(m.needsReview||m.needBy&&(m.status==='order'&&m.needBy<=soon||m.status==='ordered'&&m.needBy<=today))))
        add(m.name,(m.needsReview?'Review date':m.status==='order'?'To order':'Check delivery')+(m.needBy?' · Needed '+P.date(m.needBy):''),btn('Review','material',m.id));
      if(!j.partial&&(!pr.total||!pr.next||pr.next.status==='todo'))
        add(!pr.total?'No steps yet':!pr.next?'Review handover':'Choose the next step',j.client,go('Open job','jobs/'+j.id+'/steps'),'tasks',true);
    }
    return rows;
  }

  function current(j,next,total){
    if(j.archived)return {state:'Closed',title:'Job closed'};
    if(!total)return {state:'Planning',title:'No steps yet',action:W.link('Add steps','jobs/'+j.id+'/steps','btn ghost sm')};
    if(!next)return {state:'Complete',tone:'good',title:'All steps complete',action:W.link(j.handoverAt?'Archive':'Hand over','jobs/'+j.id+'/history','btn accent sm')};
    if(next.status==='blocked')return {state:'Blocked',tone:'alert',title:next.title,note:next.reason,action:btn('Resume','doing',next.id)};
    return {state:next.status==='doing'?'In progress':'Up next',tone:next.status==='doing'?'good':'sky',title:next.title,action:btn('Mark done','done',next.id)};
  }
  function row(j,alerts,open){
    const {next,total,pct}=P.progress(j), now=current(j,next,total), people=crewOf(j);
    const visit=!j.archived&&W.visits(j).filter(a=>P.upcoming(a)).sort(P.bySlot)[0];
    const names=people.map(p=>p.name+(p.id===j.leadId?' (lead)':'')).join(', ');
    const more=alerts.filter(a=>!a.shown), shown=P.state.board.jobIds.includes(j.id);
    const stage=next?P.milestone(j,next).name:'';
    return `<article class="job-row" data-w-job="${e(j.id)}" data-search="${e(W.searchText(j))}">
      <div class="job-id">${W.link(j.address,'jobs/'+j.id+'/steps','job-link')}<div class="sub">${e([j.client,stage].filter(Boolean).join(' · '))}</div></div>
      <div class="job-now">${badge(now.state,now.tone)}<b>${e(now.title)}</b>
        <div class="sub">${e(now.note||(next?W.owner(next):''))}${visit?(now.note||next?' · ':'')+'Visit '+e(W.when(visit)):''}</div></div>
      <button type="button" class="job-crew" data-work="assign" data-w-id="" ${j.archived?'disabled':''} title="Assign crew" aria-label="${e(names?'Assign crew · '+names:'Assign crew')}">
        ${people.slice(0,2).map(p=>`<i aria-hidden="true">${e(initials(p.name))}</i>`).join('')}<span>${e(people.slice(0,2).map(p=>p.name).join(', ')||'Assign crew')}${people.length>2?' +'+(people.length-2):''}</span></button>
      <div class="job-progress" title="${pct}% of steps complete"><b>${pct}%</b><span class="card-track"><i style="width:${pct}%"></i></span></div>
      <div class="job-do">${now.action||''}${j.archived?'':`<button type="button" class="tv-toggle" data-work="tv" data-w-id="" aria-pressed="${shown}" aria-label="Show ${e(j.address)} on the lobby TV" title="${shown?'On the lobby TV':'Show on the lobby TV'}">${P.icon?.('tv')||''}TV</button>`}</div>
      ${more.length?`<details class="job-alerts" ${open?'open':''}><summary>${more.length} to review</summary>
        ${more.map(a=>`<div><span><b>${e(a.title)}</b> <span class="sub">${e(a.subtitle)}</span></span>${a.action}</div>`).join('')}</details>`:''}
    </article>`;
  }
  function tabs(active){
    const s=P.state, needing=new Set(reminders().map(a=>a.j));
    return `<div class="order-switch" role="group" aria-label="Show jobs">${[['jobs','All open',s.jobs.filter(j=>!j.archived).length],['jobs/attention','Needs attention',needing.size],['jobs/history','Closed',s.jobs.filter(j=>j.archived).length]]
      .map(([route,label,n])=>`<a href="#/${route}" data-go="${route}" class="${route===active?'selected':''}" ${route===active?'aria-current="true"':''}>${label} <b>${n}</b></a>`).join('')}</div>`;
  }
  function jobsHome(){
    const s=P.state, attention=P.route[1]==='attention', alerts=reminders();
    const needs=j=>alerts.some(a=>a.j===j);
    // The TV order doubles as the owner's priority order.
    const order=s.board.jobIds, rank=j=>order.includes(j.id)?order.indexOf(j.id):order.length;
    const jobs=s.jobs.filter(j=>attention?needs(j):!j.archived).sort((a,b)=>rank(a)-rank(b));
    return `<div class="jobs-home">
      <div class="spread"><h1>Jobs</h1>${btn('+ New job','job','','accent')}</div>
      <div class="spread">${tabs(attention?'jobs/attention':'jobs')}
        <input id="jobSearch" type="search" aria-label="Search jobs" placeholder="Search address, customer or crew" value="${e(query)}"></div>
      <section class="panel job-list">${jobs.map(j=>row(j,alerts.filter(a=>a.j===j),attention)).join('')}
        <p class="empty" id="noJobs" ${jobs.length?'hidden':''}>${attention?'All caught up.':'No open jobs. Create a job to begin.'}</p></section>
    </div>`;
  }
  function filter(){
    const q=query.trim().toLowerCase(), rows=[...document.querySelectorAll('.job-row')];
    for(const el of rows)el.hidden=!el.dataset.search.includes(q);
    const none=document.getElementById('noJobs');
    if(rows.length){none.textContent='No matching jobs.';none.hidden=rows.some(el=>!el.hidden)}
  }
  W.after.push(()=>{
    const input=document.getElementById('jobSearch');
    if(!input)return;
    input.oninput=()=>{query=input.value;filter()};
    filter();
  });
  W.actions.tv=(_,j)=>{
    if(P.role!=='admin'||!j||j.archived)return;
    const on=P.state.board.jobIds.includes(j.id);
    P.commit(on?'Taken off the lobby TV':'Added to the lobby TV',s=>P.moveJob(s,j.id,null,on),{undo:true});
  };
  Object.assign(P,{reminders,jobsHome,jobTabs:tabs,crewOf,initials});
})();
