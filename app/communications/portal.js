(()=>{
  'use strict';
  const P=globalThis.Pools, C=P.comm;
  const {esc:e,button:b,go,back,pill,actions}=C;
  const status={doing:'In progress',done:'Completed',next:'Up next',blocked:'Waiting',todo:'Upcoming'};
  const statusPill=t=>pill(status[t.status],({done:'success',blocked:'warn',doing:'active',next:'active'})[t.status]||'');
  const stepPath=t=>'home/'+t.id;
  const crew=t=>C.crewName(P.state,t)?`<small>Assigned to ${e(C.crewName(P.state,t))}</small>`:'';
  function description(t) {
    if(t.description) return t.description;
    if(t.status==='done') return 'This step is complete. Contact the office if you have questions about the work.';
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
  const controls=kind=>`<div class="journey-nav" data-navigate="${kind}">
    <button class="journey-arrow" data-shift="-1" aria-label="Previous ${kind}">${P.icon('arrow')}</button>
    <button class="journey-arrow" data-shift="1" aria-label="Next ${kind}">${P.icon('arrow')}</button>
  </div>`;
  function timeline(j,phase,id) {
    const steps=P.visibleTasks(j),{done,total,pct,next}=P.progress(j,true);
    const appts=visits(j), posts=C.published(P.state,j), visit=appts[0];
    // Keep the standard build sequence visible even on older, partial plans.
    // Only show custom milestone names when they have shared steps.
    const groups=j.milestones.map(m=>({...m,steps:steps.filter(t=>t.milestoneId===m.id)}))
      .filter(m=>m.steps.length || (m.id!=='other' && P.MILESTONES.some(p=>p.id===m.id && p.name===m.name)));
    const populated=groups.filter(m=>m.steps.length);
    const active=populated.find(m=>m.id===next?.milestoneId)||populated.at(-1);
    const target=steps.find(t=>t.id===id);
    if(id&&!target)return `<div class="cm cm-page">${go('home','‹ Back to timeline')}<h1>Step unavailable</h1></div>`;
    const group=populated.find(m=>m.id===(target?.milestoneId||phase))||active;
    const selected=target||(group===active&&next)||group?.steps.find(t=>t.status!=='done')||group?.steps.at(-1);
    const requests=C.visibleQuotes(P.state,j).filter(q=>q.status==='sent');
    const headline=j.partial?'Partial handover':j.handoverAt?'Handed over':!total?'Your project':!next?'Handover pending':active?.name||'Your project';
    const summary=`<header class="journey-header">
      <div class="journey-ring" style="--arc:${pct}%"><b>${pct}%</b></div>
      <div class="journey-intro"><span>${e(j.address||'Your pool')}</span><h1>${e(headline)}</h1><p>${total?`${done} of ${total} steps complete`:'No steps scheduled yet'}</p></div>
      <div class="journey-visit"><span>${P.icon('cal')} Next confirmed visit</span>
      ${visit?`<b>${e(visit.title)}</b>${e([C.date(visit.date),C.time(visit.time)].filter(Boolean).join(' · '))}`:'Date to be confirmed'}
      ${appts.length>1?b('visits','All visits ('+appts.length+')',j.id,'','cm-text'):''}</div>
    </header>`;
    const event=t=>{
      const shared=posts.some(u=>u.taskId===t.id&&u.photos.length);
      const complete=t.status==='done', current=t===next;
      const date=complete?t.doneAt:appts.find(a=>a.taskId===t.id)?.date;
      const label=current && t.status==='todo'?'Up next':status[t.status];
      const caption=[(!date || current || t.status==='blocked') && label,date && P.date(date)].filter(Boolean).join(' · ');
      return `<button data-cm="go" data-id="${e(stepPath(t))}" aria-label="${e(t.title+' · '+label+(date?' · '+P.date(date):'')+(shared?' · Photos available':''))}" id="step-${e(t.id)}" aria-pressed="${t===selected}" class="journey-step ${complete?'finished':current?'current':''}" ${current?'aria-current="step"':''}>
        <span class="journey-node">${complete?P.icon('check'):''}</span>
        <b>${e(t.title)}</b><small>${e(caption)} ${shared?P.icon('cupd'):''}</small>
      </button>`;
    };
    const phases=groups.map((m,i)=>{
      const count=m.steps.length, finished=m.steps.filter(t=>t.status==='done').length;
      const complete=count && finished===count,current=next && active===m;
      const state=!count?'No steps shared':complete?'Complete':current?'Current phase':finished?finished+' of '+count+' steps':'Upcoming';
      return `<div class="journey-group">
        <button data-cm="phase" data-id="${e(m.id)}" data-phase="${e(m.id)}" aria-pressed="${group===m}" class="journey-point ${complete?'finished':current?'current':''}" ${current?'aria-current="step"':''} ${count?'':'disabled'}>
          ${P.stageArt(m.id)}<span class="journey-node">${complete?P.icon('check'):i+1}</span>
          <b>${e(m.name)}</b><small>${state}</small>
        </button>
        ${count?`<div class="journey-events" role="group" aria-label="${e(m.name)}">${m.steps.map(event).join('')}</div>`:''}
      </div>`;
    });
    return `<div class="cm cm-page journey">${summary}
      <section class="journey-body cm-timeline">
        <div class="journey-line"><h2>Project timeline</h2>${populated.length>1?controls('milestone'):''}
        ${requests.length?go(requests.length===1?'cquo/'+requests[0].id:'cquo',requests.length===1?'Review pending quote':'Review '+requests.length+' quotes','journey-request'):''}
        ${next?`<button data-cm="current-step" class="journey-jump">Current step ${P.icon('down')}</button>`:''}</div>
        ${group?`<div class="journey-phases" role="group" aria-label="Project milestones" style="--phases:${groups.length}">${phases.join('')}</div>`:'<p>Your milestones will appear here once the office adds them.</p>'}
      </section>
      ${selected?detail(j,selected,steps,posts,!!target):''}</div>`;
  }
  function detail(j,t,steps,posts,drilled) {
    const ordered=j.milestones.flatMap(m=>steps.filter(x=>x.milestoneId===m.id));
    const pos=ordered.indexOf(t),prev=ordered[pos-1],after=ordered[pos+1];
    const updates=posts.filter(u=>u.taskId===t.id);
    const next=P.progress(j,true).next;
    const latest=t===next&&posts.find(u=>u.photos.length);
    const adjacent=(step,label)=>step?`<div><small>${label}</small>${go(stepPath(step),step.title)}</div>`:'';
    return `<section class="journey-selection" aria-label="Selected step" aria-live="polite" tabindex="-1">
      <div class="journey-selected-head"><b>${e(P.milestone(j,t).name)}</b>
        ${next&&next!==t?go(stepPath(next),'Jump to current step'):''}${ordered.length>1?controls('step'):''}</div>
      <div class="journey-copy">
        <div class="cm-row">${statusPill(t)}<small>${e(stepDate(t,visits(j)))}</small>${crew(t)}</div>
        <h2>${e(t.title)}</h2>${changes(j,t,true)}${delay(t)}
        <p>${e(description(t))}</p>
        ${t.preparation&&t.status!=='done'?`<p class="journey-prep"><b>Before the visit</b> ${e(t.preparation)}</p>`:''}
        ${P.preview?'':b('ask-step','Ask about this step',j.id,t.id,'cm-text')}
      </div>
      ${updates.length?`<aside class="journey-posts"><h3>Photos and notes</h3>${updates.map(u=>C.publication(j,u,false)).join('')}</aside>`:
      latest?`<aside class="journey-latest"><button data-cm="go" data-id="cupd/${e(latest.id)}"><img data-file="${e(latest.photos[0])}:t" alt=""><span>Latest site photo<small>${e(C.date(latest.at))}</small></span>${P.icon('arrow')}</button></aside>`:''}
      <footer>${adjacent(prev,'Previous step')}${drilled?b('timeline','‹ Back to timeline',j.id,'','cm-text'):''}${adjacent(after,'Next in plan')}</footer>
    </section>`;
  }
  actions.visits=id=>{
    const j=C.getJob(P.state,id,['customer'],false);
    P.modal('Upcoming visits',`<div class="cm cm-list">${visits(j).map(a=>`<div class="cm-tight"><strong>${e(a.title)}</strong>${e([C.date(a.date),C.time(a.time)].filter(Boolean).join(' · '))}${stepsLink(a)}</div>`).join('')}</div>`);
    function stepsLink(a){
      return P.visibleTasks(j).some(t=>t.id===a.taskId)?go('home/'+a.taskId,'View step'):'';
    }
  };
  function showSelection(){
    const detail=document.querySelector('.journey-selection');
    if(!detail)return;
    detail.focus({preventScroll:true});
    detail.scrollIntoView({block:'nearest'});
  }
  actions.phase=id=>{
    P.go('home/milestone/'+id,P.route[1]==='milestone');
    document.querySelector('.journey-point[aria-pressed=true]')?.closest('.journey-group').scrollIntoView({block:'nearest'});
  };
  actions['current-step']=()=>{
    const step=document.querySelector('.journey-step.current');
    step?.focus({preventScroll:true});
    step?.scrollIntoView({block:'center'});
  };
  function bindTimeline(){
    for(const nav of document.querySelectorAll('.journey-nav')){
      const selector=nav.dataset.navigate==='milestone'?'.journey-point:enabled':'.journey-step';
      const items=[...document.querySelectorAll(selector)];
      const index=items.findIndex(item=>item.getAttribute('aria-pressed')==='true');
      for(const arrow of nav.querySelectorAll('[data-shift]')){
        const delta=Number(arrow.dataset.shift);
        arrow.disabled=!items[index+delta];
        arrow.onclick=()=>items[index+delta]?.click();
      }
      items.forEach((item,i)=>item.onkeydown=ev=>{
        const delta={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[ev.key];
        if(!delta || !items[i+delta])return;
        ev.preventDefault();
        items[i+delta].click();
        document.querySelector(selector+'[aria-pressed=true]')?.focus();
      });
    }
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
    const adjacent=P.role==='customer' && P.route[0]==='home' && !fromTimeline && path.startsWith('home/');
    const returnToTimeline=fromTimeline || adjacent&&history.state?.fromTimeline;
    P.go(path,adjacent);
    if(fromTimeline||adjacent)showSelection();
    if(returnToTimeline) history.replaceState({...history.state,fromTimeline:true},'');
  };
  function portalPage(j) {
    const [key,id,phase]=P.route;
    if(key==='home') return timeline(j,phase,id==='milestone'?'':id);
    if(key==='cupd') return C.feed(j,id);
    if(key==='cquo') return `<div class="cm cm-page"><h1>Quotes</h1>${C.quotes(j,true,id)}</div>`;
    return `<div class="cm cm-page"><h1>Messages</h1>${C.conversation(j,true)}</div>`;
  }
  function customerTab(j,tab,head) {
    const target=P.route[3];
    if(tab==='upd'||tab==='quo'){
      const detail=tab==='upd'?C.officeUpdates(j,target):C.quotes(j,false,target);
      return `<div class="stack contact-detail">${head}<div class="cm cm-stack">${detail}</div></div>`;
    }
    return `<div class="stack contact-detail">
      <div class="stack contact-chat">${head}<div class="cm">${C.conversation(j)}</div></div>
      <div class="cm">${C.summaries(j)}</div></div>`;
  }
  function afterComms() {
    C.afterMessages();
    const [key,id,tab,target]=P.route;
    if(key==='home')bindTimeline();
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
