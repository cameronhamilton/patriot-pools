(()=>{
  'use strict';
  const P=globalThis.Pools, C=P.comm;
  const {esc:e,button:b,go,back,pill,actions}=C;
  const status={doing:'In progress',done:'Completed',next:'Up next',blocked:'Waiting',todo:'Upcoming'};
  const statusPill=t=>pill(status[t.status],({done:'success',blocked:'warn',doing:'active',next:'active'})[t.status]||'');
  const stepPath=t=>'home/'+t.id;
  const crew=t=>C.crewName(P.state,t)?`<small>Assigned to ${e(C.crewName(P.state,t))}</small>`:'';
  const groupsByJob=new Map();
  function description(t) {
    if(t.description) return t.description;
    return 'The team will confirm timing and preparation for this step. You can ask the office a question here.';
  }
  function changes(j,t,withReceipt=false){
    return C.visibleQuotes(P.state,j).filter(q=>q.baseId&&q.status==='accepted'&&
      (q.taskId?q.taskId===t.id:t.quoteId===q.id||P.state.materials.some(m=>m.jobId===j.id&&m.taskId===t.id&&m.quoteId===q.id)))
      .map(q=>`<small>Approved ${e(C.date(q.answeredAt))} · ${e(q.title)}${withReceipt?go('cquo/'+q.id,'View approval receipt'):''}</small>`).join('');
  }
  const delay=t=>t.status==='blocked'&&(t.publicReason||t.publicCheck)?`<p class="cm-callout cm-warning">${e(t.publicReason||"")}${t.publicCheck?`<br>Next check-in · ${e(P.date(t.publicCheck))}`:""}</p>`:'';
  const visits=j=>P.publicSchedule(j);
  const stepDate=(t,appts)=>{
    if(t.status==='done') return t.doneAt ? `Completed ${C.date(t.doneAt)}`:'Completion date unavailable';
    const visit=appts.find(a=>a.taskId===t.id);
    return visit ? [C.date(visit.date),C.time(visit.time)].filter(Boolean).join(' · '):'Date to be confirmed';
  };
  function stepRow(j,t,posts,appts) {
    const updates=posts.filter(u=>u.taskId===t.id), photo=updates.find(u=>u.photos.length)?.photos[0];
    return `<button type="button" class="cm-linkrow" data-cm="go" data-id="${e(stepPath(t))}" id="step-${e(t.id)}">
      ${photo?`<img class="cm-thumb" data-file="${e(photo)}:t" alt="">`:''}
      <span class="cm-grow cm-tight"><strong>${e(t.title)}</strong><span class="cm-row">${statusPill(t)}
        ${updates.length?`<small>${updates.length} update${updates.length===1?'':'s'}</small>`:''}</span>
        <small>${e(stepDate(t,appts))}</small>${crew(t)}${changes(j,t)}${t.status==='blocked'&&t.publicReason?`<small>${e(t.publicReason)}</small>`:''}
      </span></button>`;
  }
  function latestPhoto(u){
    return `<div class="cm-row"><img class="cm-thumb" alt="" data-file="${e(u.photos[0])}:t">${go('cupd/'+u.id,'Latest site photo · '+C.date(u.at))}</div>`;
  }
  function timeline(j,selected) {
    const steps=P.visibleTasks(j),{done,total,pct,next}=P.progress(j,true);
    const appts=visits(j), posts=C.published(P.state,j);
    const groups=j.milestones.map(m=>({...m,steps:steps.filter(t=>t.milestoneId===m.id)})).filter(m=>m.steps.length);
    const active=groups.find(m=>m.id===next?.milestoneId)||groups.at(-1);
    const recent=steps.filter(t=>t.status==='done').sort((a,b)=>(a.doneAt||0)-(b.doneAt||0)).at(-1);
    const openSteps=steps.filter(t=>['doing','blocked'].includes(t.status));
    const upcoming=steps.find(t=>t.status==='next') || steps.find(t=>t.status==='todo');
    const alerts=C.visibleQuotes(P.state,j).filter(q=>q.status==='sent');
    const focus=groups.find(m=>m.id===selected);
    const saved=groupsByJob.get(j.id);
    const open=m=>focus ? m===focus : saved ? saved.has(m.id) : m===active||m.steps.some(t=>t.status==='doing');
    const timeline=groups.map((m,i)=>{
      const finished=m.steps.filter(t=>t.status==='done').length;
      const complete=finished===m.steps.length;
      return `<details class="cm-phase ${complete?'is-done':''}" ${open(m)?'open':''} data-phase="${e(m.id)}">
        <summary><span class="cm-number">${complete?'✓':i+1}</span>
          <span class="cm-grow cm-tight"><strong>${e(m.name)}</strong><small>${finished} of ${m.steps.length} steps complete</small></span></summary>
        <div class="cm-steps">${m.steps.map(t=>stepRow(j,t,posts,appts)).join('')}</div></details>`;
    }).join('');
    return `<div class="cm cm-page">
      <section class="cm-box cm-hero">
        <div class="cm-tight"><p class="cm-label">${e(j.address || 'Your project')}</p>
          <h1>${e(j.partial?'Partial handover':j.handoverAt?'Handed over':!total?'Your project':!next?'Handover pending':active?.name || 'Your project')}</h1></div>
        <div class="cm-tight"><div class="cm-row cm-between"><strong>${total?`${done} of ${total} steps complete`:'No steps yet'}</strong>${total?`<strong>${pct}%</strong>`:''}</div>
          <div class="cm-line" aria-hidden="true"><i style="width:${pct}%"></i></div></div>
        ${openSteps.length?`<div class="cm-tight">${openSteps.map(t=>`<div class="cm-row">${statusPill(t)}${go(stepPath(t),t.title)}</div>${delay(t)}`).join('')}</div>`:''}
        <div class="cm-project-facts">
          ${recent?`<div class="cm-tight"><small>Last completed</small>${go(stepPath(recent),recent.title)}</div>`:''}
          <div class="cm-tight">${upcoming?`<small>Up next</small>${go(stepPath(upcoming),upcoming.title)}`:j.handoverAt?`<small>Handed over on ${C.date(j.handoverAt)}</small>`:
            `<small>${next?'We’ll share the next step as work progresses.':total?'The office will confirm final handover.':'Your plan is being prepared.'}</small>`}</div>
          <div class="cm-tight"><small>Next confirmed visit</small><strong>${e(appts[0]?C.visitLabel(appts[0]):'Date to be confirmed')}</strong></div>
        </div>
        ${alerts.length?`<div>${go('cquo',`Review ${alerts.length} pending quote${alerts.length===1?'':'s'}`,'btn ghost sm')}</div>`:''}
        ${next?`<div class="cm-row">${go(stepPath(next),'View current step','btn accent sm')}${next.preparation?`<span>${e(next.preparation)}</span>`:''}</div>`:''}
        ${posts.find(u=>u.photos.length)?latestPhoto(posts.find(u=>u.photos.length)):''}
      </section>
      <div class="cm-detail">
        <section class="cm-stack"><h2>Project timeline</h2>
          ${groups.length?`<div class="cm-timeline">${timeline}</div>`:'<p>Milestones will appear here once the office adds them.</p>'}
        </section>
        <aside class="cm-stack">
          ${appts.length?`<section class="cm-box"><h2>Upcoming visits</h2>
            <div class="cm-list">${appts.map(a=>`<div class="cm-tight"><small>${C.date(a.date)}${a.time?' · '+e(C.time(a.time)):''}</small><strong>${e(a.title)}</strong>
              ${a.taskId?go('home/'+a.taskId,'View step'):''}</div>`).join('')}</div></section>`:''}
          <section class="cm-box"><h2>Questions?</h2>
            ${P.state.settings.senderName?`<strong>${e(C.sender(P.state))}</strong>`:''}
            ${go('cmsg','Message the office','btn accent')}
            ${P.state.settings.phone?`<a href="tel:${e(P.state.settings.phone.replace(/[^\d+]/g,''))}">${e(P.state.settings.phone)}</a>`:''}
            ${P.state.settings.replyTo?`<a href="mailto:${e(P.state.settings.replyTo)}">${e(P.state.settings.replyTo)}</a>`:''}</section>
        </aside>
      </div></div>`;
  }
  function detail(j,id) {
    const steps=P.visibleTasks(j),t=steps.find(x=>x.id===id);
    if(!t) return `<div class="cm cm-page">${go('home','‹ Back to timeline')}<h1>Step unavailable</h1></div>`;
    const ordered=j.milestones.flatMap(m=>steps.filter(t=>t.milestoneId===m.id));
    const position=ordered.indexOf(t),previous=ordered[position-1],next=ordered[position+1];
    const remaining=P.progress(j,true).next;
    const future=remaining?.id===id?ordered.slice(position+1).find(step=>step.status!=='done'):remaining;
    const updates=C.published(P.state,j).filter(u=>u.taskId===id);
    const adjacent=step=>`<div class="cm-tight">
      ${step.milestoneId!==t.milestoneId?`<small>${e(P.milestone(j,step).name)}</small>`:''}
      ${go(stepPath(step),step.title)}<small>${e(stepDate(step,visits(j)))}</small></div>`;
    return `<div class="cm cm-page">${b('timeline','‹ Back to timeline',j.id,'','cm-text')}
      <div class="cm-detail">
        <section class="cm-stack">
          <section class="cm-box cm-hero">
            <div class="cm-tight"><p class="cm-label">${e(P.milestone(j,t).name)}</p><h1>${e(t.title)}</h1></div>
            <div class="cm-row">${statusPill(t)}<small>${e(stepDate(t,visits(j)))}</small>${crew(t)}</div>${changes(j,t,true)}${delay(t)}
            <div class="cm-tight"><h2>What this step involves</h2><p>${e(description(t))}</p></div>
            ${t.preparation?`<div class="cm-callout cm-tight"><strong>Before the visit</strong><p>${e(t.preparation)}</p></div>`:''}
            ${P.preview?'':b('ask-step','Ask about this step',j.id,t.id,'btn ghost')}
          </section>
          <section class="cm-box"><h2>Photos and notes</h2><div class="cm-list">${updates.map(u=>C.publication(j,u,false)).join('')||'<p class="cm-quiet">No updates have been shared for this step yet.</p>'}</div></section>
        </section>
        <aside class="cm-box"><h2>What happens next</h2>
          ${future?`${adjacent(future)}
          ${future.preparation?`<p>${e(future.preparation)}</p>`:''}`:`<p>${j.handoverAt?'Your project has been handed over.':'The office will confirm any remaining visits and handover.'}</p>`}
          ${next&&future!==next?`<h3>Next in plan</h3>${adjacent(next)}`:''}
          ${previous?`<h3>Previous step</h3>${adjacent(previous)}`:''}
        </aside>
      </div></div>`;
  }
  actions.timeline=()=>{
    if(history.state?.fromTimeline) P.back('home');
    else P.go('home',true);
  };
  actions['ask-step']=(id,tid)=>{
    const j=C.getJob(P.state,id,['customer']),t=P.visibleTasks(j).find(t=>t.id===tid);
    C.require(t);
    C.ask(j,t.title);
  };
  actions.go=path=>{
    const fromTimeline=P.role==='customer' && P.route[0]==='home' && (!P.route[1]||P.route[1]==='milestone') && path.startsWith('home/');
    if(fromTimeline) groupsByJob.set(P.actor,new Set([...document.querySelectorAll('.cm-phase[open]')].map(el=>el.dataset.phase)));
    const adjacent=P.role==='customer' && P.route[0]==='home' && !fromTimeline && path.startsWith('home/');
    const returnToTimeline=fromTimeline || adjacent&&history.state?.fromTimeline;
    P.go(path,adjacent);
    if(returnToTimeline) history.replaceState({...history.state,fromTimeline:true},'');
  };
  function portalPage(j) {
    const [key,id,phase]=P.route;
    if(key==='home') return id&&id!=='milestone'?detail(j,id):timeline(j,phase);
    if(key==='cupd') return C.feed(j,id);
    if(key==='cquo') return `<div class="cm cm-page"><h1>Quotes</h1>${C.quotes(j,true,id)}</div>`;
    return `<div class="cm cm-page"><h1>Messages</h1>${C.conversation(j,true)}</div>`;
  }
  function customerTab(j,tab) {
    const target=P.route[3];
    return `<div class="cm cm-stack">${tab==='upd'?C.officeUpdates(j,target):tab==='quo'?C.quotes(j,false,target):
      C.conversation(j)+C.summaries(j)}</div>`;
  }
  function afterComms() {
    C.afterMessages();
    const [key,id,tab,target]=P.route;
    if(key==='home' && id==='milestone' && !history.state?.y) {
      const current=[...document.querySelectorAll('[data-phase]')].find(el=>el.dataset.phase===tab);
      if(current) requestAnimationFrame(()=>current.scrollIntoView({block:'center'}));
    }
    if(P.readOnly||P.preview) return;
    const read={quiet:true,render:false};
    if(P.role==='customer') {
      const j=P.job(P.actor);
      if(!j) return;
      if(key==='cmsg'&&P.badges().cmsg) P.commit('Messages viewed',s=>{C.getJob(s,P.actor,['customer']).clientSeenAt=Date.now();},read);
      if(key==='cupd') {
        const unread=C.published(P.state,j).filter(u=>(!id||u.id===id)&&!u.seenAt);
        if(unread.length) P.commit('Updates viewed',s=>{
          const selected=C.getJob(s,P.actor,['customer']);
          for(const u of C.published(s,selected)) if((!id||u.id===id)&&!u.seenAt) u.seenAt=Date.now();
        },read);
      }
    }
    if(P.role==='admin'&&key==='cust'&&tab==='quo'&&target&&P.state.quotes.some(q=>q.jobId===id&&q.id===target&&q.answeredAt&&!q.ackAt))
      P.commit('Decision reviewed',s=>{s.quotes.find(q=>q.jobId===id&&q.id===target).ackAt=Date.now();},{quiet:true});
    if(P.role==='admin'&&key==='cust'&&tab==='upd'&&target&&P.state.updates.some(u=>u.jobId===id&&u.id===target&&!u.ackAt))
      P.commit('Submission reviewed',s=>{s.updates.find(u=>u.jobId===id&&u.id===target).ackAt=Date.now();},read);
  }
  Object.assign(P,{portalPage,customerTab,afterComms});
})();
