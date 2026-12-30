/* Confirmed job starts and visits share the appointment collection. */
(() => {
  'use strict';
  const P = globalThis.Pools, W = P.work;
  const {admin,worker,allowed,current,ensure,tasks,date,when,byWhen,start,e,btn,link,badge,
    empty,muted,hint,input,area,select,options,check,req,dialog} = W;
  const types = [['visit','Site visit'],['delivery','Delivery'],['inspection','Inspection'],['install','Install'],['meeting','Meeting']];
  const visits = (j,s=P.state) => s.appts.filter(a => a.jobId === j.id && P.committed(a,s) &&
    (!a.taskId || tasks(j,s).some(t => t.id === a.taskId))).sort(byWhen);
  const assigned = (j,id,s=P.state) => id && (j.leadId===id || j.memberIds.includes(id) || tasks(j,s).some(t => t.ownerId===id));
  function owns(a,j) {
    if (!worker() || !allowed(j) || a.jobId !== j.id) return false;
    const assignee = a.crewId || tasks(j).find(t => t.id === a.taskId)?.ownerId;
    return assignee ? assignee === P.actor : (j.startApptId === a.id && (j.leadId === P.actor || j.memberIds.includes(P.actor)));
  }
  function confirmStart(s,j,day) {
    const existing = start(j,s);
    if (existing && existing.date !== day) {
      s.appts.filter(a => a.jobId === j.id && a.id !== existing.id && a.date >= P.ymd()).forEach(a => { a.needsReview = true; });
      s.materials.filter(m => m.jobId === j.id && m.status !== 'delivered').forEach(m => { m.needsReview = true; });
      existing.date = day;
      delete existing.changeRequest;
    } else if (!existing) {
      j.startApptId = P.uid();
      s.appts.push({id:j.startApptId,jobId:j.id,title:'Scheduled start',type:'install',date:day,
        time:'',crewId:'',taskId:'',internal:false,notes:''});
    }
  }
  function visibility(a,j){
    const privateVisit=a.internal||j?.tasks.some(t=>t.id===a.taskId&&t.internal);
    const state=a.outcome || (!P.upcoming(a)&&a.time?'Awaiting update':'');
    return badge(!a.jobId?'Office only':a.shareRequested?'Pending review':privateVisit?'Crew only':'Shared with homeowner',a.shareRequested?'warn':'')+
      (state?badge(state,a.outcome?'good':'warn'):'');
  }
  function visitRow(a,showAddress = true,mineOnly = false) {
    const j = P.job(a.jobId);
    const locked = j?.startApptId === a.id;
    const t = j?.tasks.find(t => t.id === a.taskId);
    const name = P.crewMember(a.crewId || t?.ownerId)?.name;
    return `<div class="wk-row visit-row${showAddress?'':' job-visit'}">
      <div class="visit-when"><b>${e(when(a))}</b>${locked ? badge('Locked','sky') : ''}
      ${!mineOnly && worker() && owns(a,j) ? badge('Your visit','good') : ''}
      ${visibility(a,j)}${a.changeRequest ? badge('Change requested','warn') : ''}
      ${admin() && a.needsReview ? badge('Review dates','warn') : ''}</div>
      <div class="visit-title"><span class="wk-title">${e(a.title)}</span>
      ${muted([!mineOnly && name, t && t.title !== a.title ? t.title : ''].filter(Boolean).join(' · '))}
      ${j && showAddress ? link(j.address||'Open job','jobs/'+j.id+'/visits') : ''}</div>
      ${btn(a.changeRequest && admin() ? 'Review request' : 'View visit','visit',a.id)}
      </div>`;
  }
  function visitPanel(j) {
    const all = visits(j), today = P.ymd();
    const prior = all.filter(a => (a.outcome||a.date < today) && !a.shareRequested&&!a.changeRequest && !a.needsReview);
    const open = all.filter(a => !prior.includes(a));
    return `<div class="wk-stack"><section class="wk-section">
      <div class="wk-panel-head wk-split"><h2>Visits &amp; inspections</h2>
      ${!j.archived ? btn('+ Add appointment','addVisit',j.id,'accent sm') : ''}</div>
      ${open.map(a => visitRow(a,false)).join('') || empty('No upcoming visits.')}</section>
      ${prior.length ? `<details class="wk-section wk-detail"><summary class="wk-row" style="padding:16px">Earlier visits (${prior.length})</summary>${prior.reverse().map(a => visitRow(a,false)).join('')}</details>` : ''}</div>`;
  }
  const dayInput = a => `<div class="wk-fields">${input('Date','date',a.date,'date','required')}${input('Time','time',a.time,'time')}</div>`;
  function requestChange(a,j) {
    const previous = a.changeRequest;
    dialog('change', 'Request a schedule change', hint('Confirmed start · '+when(a)+'. The office must approve a new date.')+
      dayInput(previous || a)+area('Reason for change','reason',previous?.reason),
      'Send request', data => {
        ensure(data.date !== a.date || data.time !== a.time, 'Choose a different date or time.');
        return P.commit('Start change requested',s => {
          const job = current(s,j.id), active = start(job,s);
          ensure(active?.id === a.id && owns(active,job));
          active.changeRequest = {...data,by:P.actor,at:Date.now()};
        },{jobId:j.id,close:true,detail:data.date});
      });
  }
  function resolveRequest(id,approve) {
    const a = P.state.appts.find(x => x.id === id);
    if (!admin() || !a?.changeRequest) return;
    P.commit(approve?'Start change approved':'Start change declined', s => {
      const j = current(s,a.jobId,true), locked = start(j,s);
      ensure(locked?.id === id && locked.changeRequest);
      const proposed = locked.changeRequest;
      if (approve) {
        confirmStart(s,j,proposed.date);
        locked.time = proposed.time;
      }
      delete locked.changeRequest;
    },{jobId:a.jobId,close:true,undo:true,detail:when(a.changeRequest)});
  }
  function requestCard(a) {
    const r = a.changeRequest;
    if (!r) return '';
    return `<div class="wk-callout wk-warn wk-stack wk-compact"><b>${e(P.person(r.by)?.name || 'Crew')} requested ${e(when(r))}</b>
      ${r.reason ? e(r.reason) : ''}${admin() ? `<div class="wk-line">${btn('Approve change','approveVisit',a.id,'accent sm')}${btn('Decline','declineVisit',a.id)}</div>` : ''}</div>`;
  }
  function viewVisit(a,j) {
    const task = j.tasks.find(t => t.id === a.taskId);
    const locked = j.startApptId === a.id;
    const canChange = !j.archived && owns(a,j);
    P.modal('Visit details',`<div class="work wk-stack"><div class="wk-title">${e(a.title)}</div>
      <div><strong>${e(when(a))}</strong> ${locked ? badge('Locked start','sky') : ''}
      ${muted([j.address,task?.title,P.crewMember(a.crewId || task?.ownerId)?.name].filter(Boolean).join(' · '))}</div>
      ${visibility(a,j)}${a.notes ? hint(a.notes) : ''}${worker() ? W.siteHints(j) : ''}${requestCard(a)}
      <div class="wk-line">${link('Open job','jobs/'+j.id+'/visits')}
      <a class="wk-link" target="_blank" rel="noopener" href="https://maps.google.com/?q=${encodeURIComponent(j.address)}">Directions</a></div>
      </div>`,`<button type="button" class="btn ghost" data-close>Done</button>
      ${canChange ? btn(locked?'Request change':'Edit my visit',locked?'requestVisit':'ownVisit',a.id,'accent') : ''}`);
  }
  function editAppt(id='',jobId='',taskId='',day='',editingOwn=false) {
    const a = id && P.state.appts.find(x => x.id === id);
    if ((!admin() && !worker()) || (id && !a)) return;
    const j = P.job(a ? a.jobId : jobId);
    if ((a?.jobId || jobId) && !allowed(j)) return;
    if (a && (!P.committed(a) || (j && !visits(j).includes(a)))) return;
    if (a && (j?.archived || (worker() && !editingOwn))) return j && viewVisit(a,j);
    const locked = a && j?.startApptId === a.id;
    if (worker() && a && (!owns(a,j) || locked)) return;
    // A visit owner can differ from the step owner. Rescheduling must keep both IDs.
    const fixedStep = !!(locked || (worker() && a));
    const fixed = fixedStep || a?.quoteId;
    const choices = P.state.jobs.filter(x => allowed(x) && !x.archived).map(x => [x.id,x.address]);
    if (worker() && !choices.length) return P.toast('There are no assigned jobs to schedule.');
    const task = j?.tasks.find(t => t.id === (a?.taskId || taskId));
    const values = a || {date:day || P.ymd(),time:'09:00',title:task?.title || '',type:task?'install':'visit'};
    const f = dialog('visit', locked ? 'Scheduled start' : a ? 'Edit appointment' : 'New appointment',
      (a ? requestCard(a) : '') + (admin()&&a?.shareRequested?hint('Crew requested sharing. Uncheck Internal visit to publish, or leave it checked to keep this private. Saving completes review.','warn'):'')+ (admin() && a?.needsReview ? hint(a.previousTaskId && !a.taskId ?
        'The previous step is unavailable. Review the visit and its visibility, then choose a step or keep it unlinked.' :
        'Review this date and save to clear the reminder.','warn') : '') +
      input('Appointment title','title',values.title,'text',req) +
      select('Job','jobId',[...(admin() ? [['','No job']] : []),...choices],j?.id,false,fixed?'disabled':'') +
      `<div class="wk-fields">${select('Step','taskId',[],'')}
       ${admin() ? W.memberSelect('Crew member','crewId',a?.crewId || P.crewMember(task?.ownerId)?.id) : muted('Assigned to you')}
       ${select('Type','type',types,values.type)}
       ${select('Visit status','outcome',[['','Scheduled'],['Visited','Visited'],['Cancelled','Cancelled']],a?.outcome)}</div>` +
      dayInput(values) + input('Duration in minutes (optional)','duration',a?.duration||'','number','min="1" max="1440"') +
      area('Site notes for this visit','notes',a?.notes) +
      (admin() ? check('Internal visit · hide from homeowner','internal',a ? a.internal : true) : (a&&!a.internal ? hint('Shared visit. Changes to title, date or time will update the homeowner after confirmation. Site notes stay private.') :
        check('Request office review to share this visit', 'shareRequested',a?a.shareRequested:true)+muted('Crew only until the office shares it.'))) +
      '<div id="wkVisitSite"></div>', 'Save appointment', data => {
        const jobId = fixed ? j.id : data.jobId;
        ensure(data.title && data.date, 'Enter the appointment title and date.');
        const shared=jobId && !data.internal && (admin() || a&&!a.internal) && !P.job(jobId)?.tasks.some(t=>t.id===(fixedStep?a?.taskId:data.taskId)&&t.internal);
        if(a && shared && (a.internal||['title','date','time','outcome'].some(k=>(a[k]||'')!==data[k])) &&
          !confirm('Update the homeowner’s schedule?\n'+data.title+' · '+when(data)+' · '+(data.outcome||'Scheduled')))return;
        if(a&&!a.internal&&data.outcome==='Cancelled'&&locked)throw Error('Move the confirmed start instead of cancelling it.');
        return P.commit(a?'Visit updated':'Visit scheduled', s => {
          const job = jobId ? current(s,jobId) : null;
          const old = a && s.appts.find(x => x.id === a.id);
          ensure(!a || old);
          if (worker()) ensure(job && (!old || (old.jobId===jobId && owns(old,job) && job.startApptId !== id)));
          const stepId = (fixedStep ? old.taskId : data.taskId) || '';
          const selected = job && tasks(job,s).find(t => t.id === stepId);
          ensure(!stepId || (selected && (fixedStep || admin() || P.mine(selected))), 'Select a step for this job.');
          const crewId = worker() ? P.actor : W.memberId(s,data.crewId,data);
          const member=P.crewMember(crewId,s);
          // A saved visit can reference a former group independently of the job.
          ensure(!crewId || member || (old?.crewId===crewId && old.jobId===jobId));
          if (job && member && !assigned(job,crewId,s)) {
            ensure(admin() && data.assignMember, 'Confirm the new crew member before saving.');
            job.memberIds.push(crewId);
          }
          if (locked) confirmStart(s,job,data.date);
          const visit = old || {id:P.uid()};
          Object.assign(visit,{title:data.title,type:data.type,jobId,taskId:stepId,crewId,
            date:data.date,time:data.time,notes:data.notes,internal:admin()?!!data.internal:(a ? !!a.internal : true),
            duration:Number(data.duration)||0,outcome:data.outcome,shareRequested:worker() && !!data.shareRequested,
            needsReview:worker() && !!a?.needsReview});
          // Later date-review reminders must not revive a detached legacy step.
          if (admin() && visit.previousTaskId) {
            visit.reviewedTaskId = visit.previousTaskId;
            delete visit.previousTaskId;
          }
          if (!old) s.appts.push(visit);
        }, {jobId,close:true,undo:true,detail:data.title+' · '+data.date});
      }, a && !locked && admin() ? btn('Delete visit','deleteVisit',id,'danger sm') : '');
    const fields = f.elements;
    function syncSite(reset) {
      const job = P.job(fields.jobId.value);
      const steps = job ? tasks(job).filter(t => fixedStep ? t.id === task?.id : admin() || P.mine(t)) : [];
      fields.taskId.innerHTML = options([['','No step'],...steps.map(t => [t.id,t.title])],reset ? '' : task?.id);
      fields.taskId.disabled = !job || fixedStep;
      if (reset) {
        if (fields.crewId) {
          fields.crewId.innerHTML=options(W.memberOptions('',true));
          W.syncMemberEntry(f);
        }
        if (fields.internal) fields.internal.checked = true;
        fields.notes.value = '';
        if (task && fields.title.value === task.title) fields.title.value = '';
      }
      const preview = f.querySelector('#wkVisitSite');
      const refresh = () => {
        const adding = fields.crewId?.value===W.newMember;
        const crew = P.crewMember(admin() ? fields.crewId.value : P.actor);
        const add = admin() && job && (adding || crew && !assigned(job,crew.id));
        preview.innerHTML = (job ? W.siteHints(job) : '') + muted([job?.address || 'No job',adding?'New crew member':crew?.name || 'Unassigned'].join(' · ')) +
          (add ? check('Add '+(crew?.name||'this person')+' to the job crew so they can see this visit','assignMember',false,'required') : '');
      };
      fields.taskId.onchange = () => {
        const step = steps.find(t => t.id === fields.taskId.value);
        if (fields.crewId) {
          fields.crewId.value = P.crewMember(step?.ownerId)?.id || '';
          W.syncMemberEntry(f);
        }
        if (step && !fields.title.value) fields.title.value = step.title;
        refresh();
      };
      if (fields.crewId) fields.crewId.onchange = refresh;
      refresh();
    }
    fields.jobId.onchange = () => syncSite(true);
    syncSite(false);
  }
  function deleteVisit(id) {
    const a = P.state.appts.find(x => x.id === id);
    if (!a || !admin()) return;
    P.commit('Visit removed',s => {
      ensure(!a.jobId || current(s,a.jobId,true).startApptId !== id,'A confirmed start must be rescheduled from the job.');
      s.appts = s.appts.filter(x => x.id !== id);
    },{jobId:a.jobId,undo:true,close:true,detail:a.title});
  }
  function calendarPage() {
    if(admin()&&P.route[1]==='week')return P.operations([]);
    const today = P.ymd();
    const param = P.route[1] || '';
    const selected = /^\d{4}-\d{2}-\d{2}$/.test(param) ? param : '';
    const month = /^\d{4}-(0[1-9]|1[0-2])(-\d{2})?$/.test(param) ? param.slice(0,7) : today.slice(0,7);
    const first = new Date(month+'-01T12:00:00');
    const offset = n => new Date(first.getFullYear(),first.getMonth()+n,1);
    const jobs = P.state.jobs.filter(j => allowed(j) && !j.archived);
    const personal=worker() && P.route[2]==='mine';
    const all = jobs.flatMap(j => visits(j).filter(a=>!personal||owns(a,j)).map(a => ({a,date:a.date,time:a.time,title:a.title,tone:'sky'})));
    if (admin()) for (const a of P.state.appts.filter(x => !x.jobId)) all.push({a,date:a.date,time:a.time,title:a.title,tone:'sky'});
    if(!personal) jobs.flatMap(j => W.materials(j)).filter(m => m.status !== 'delivered').forEach(m => {
      if (m.needBy && !(m.deliveryDate===m.needBy && m.status==='ordered')) all.push({m,date:m.needBy,title:'Needed by',tone:'warn'});
      if (m.deliveryDate && m.status === 'ordered') all.push({m,date:m.deliveryDate,title:m.deliveryDate===m.needBy?'Delivery due':'Delivery',tone:'good'});
    });
    const groups = new Map();
    all.sort(byWhen).forEach(v => {
      if (!groups.has(v.date)) groups.set(v.date,[]);
      groups.get(v.date).push(v);
    });
    const count = Math.ceil((first.getDay()+new Date(first.getFullYear(),first.getMonth()+1,0).getDate())/7)*7;
    const days = Array.from({length:count},(_,i) => {
      const d = new Date(first);
      d.setDate(1+i-first.getDay());
      const day = P.ymd(d), events = groups.get(day) || [];
      const label = events.length + (events.length===1?' event':' events');
      return `<button type="button" class="wk-day ${day.startsWith(month)?'':'wk-out'}" ${day===today?'aria-current="date"':''}
        aria-label="${e(date(day)+', '+label)}" aria-pressed="${day===selected}" data-work="go" data-w-id="cal/${day}${personal?'/mine':''}">
        <span class="wk-day-number">${d.getDate()}</span>
        ${events.slice(0,3).map(v => {
          const time=v.time && P.clock(v.time);
          const title=v.m ? v.title+' · '+v.m.name : [time,v.title].filter(Boolean).join(' ');
          const shortTime=time && time.replace(':00','').replace(' AM','a').replace(' PM','p');
          return `<span class="wk-event wk-${v.tone}" title="${e(title)}">${e([shortTime,v.m?.name||v.title].filter(Boolean).join(' '))}</span>`;
        }).join('')}
        ${events.length>3 ? `<span class="wk-more">+${events.length-3} more</span>` : ''}</button>`;
    }).join('');
    const day = selected || (month===today.slice(0,7) ? today : month+'-01');
    const events = selected ? groups.get(selected) || [] : all.filter(v => v.date >= day && v.date.startsWith(month));
    const requests = admin() ? all.filter(v => v.a?.changeRequest) : [];
    const head = first.toLocaleDateString('en-US',{month:'long',year:'numeric'});
    return `<div class="work wk-stack"><div class="wk-split calendar-toolbar"><h1>Calendar</h1><div class="wk-line">
      ${admin()?link('Crew week','cal/week')+btn('Import calendar','importCalendar','','ghost sm',P.readOnly?'disabled':''):
        link(personal?'All site activity':'My visits','cal/'+day+(personal?'':'/mine'))}
      ${btn('+ Add appointment','newVisit',day,'accent')}</div></div>
      ${requests.length ? `<div class="wk-section"><div class="wk-panel-head"><h2>Schedule requests</h2></div>${requests.map(v => visitRow(v.a)).join('')}</div>` : ''}
      <div class="wk-cal"><section class="wk-section">
        <div class="wk-panel-head wk-split month-head"><h2>${e(head)}</h2>
          <div class="month-key">${personal?badge('My visits','sky'):badge('Visit','sky')+badge('Needed by','warn')+badge('Delivery','good')}</div>
          <div class="wk-line">${btn('Today','go','cal/'+today+(personal?'/mine':''))}
          ${[-1,1].map(n => btn(n===1?'›':'‹','go','cal/'+P.ymd(offset(n)).slice(0,7)+(personal?'/mine':''),'ghost sm',`aria-label="${n===1?'Next':'Previous'} month"`)).join('')}</div></div>
        <div class="wk-grid">${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d => `<span class="wk-weekday">${d}</span>`).join('')}${days}</div>
      </section>
      <section class="wk-section" id="workAgenda"><div class="wk-panel-head wk-split"><h2>${selected ? e(date(selected)) : month === today.slice(0,7) ? 'Upcoming this month' : 'Month agenda'}</h2>
       ${selected ? link('Month agenda','cal/'+month+(personal?'/mine':'')) : ''}</div>
       ${events.map(v => v.a ? visitRow(v.a,true,personal) : `<div class="wk-row visit-row">
         <div class="visit-when"><b>${e(date(v.date))}</b>${badge(v.title,v.tone)}</div>
         <div class="visit-title"><span class="wk-title">${e(v.m.name)}</span>${link(P.job(v.m.jobId).address,'jobs/'+v.m.jobId+'/materials')}</div>
         ${btn('View material','material',v.m.id)}</div>`).join('') || empty('Nothing scheduled.')}
      </section></div></div>`;
  }
  Object.assign(W,{confirmStart,visits,owns,visitPanel,visitRow,visibility});
  Object.assign(W.actions,{
    newVisit:day => editAppt('','','',day),addVisit:jid => editAppt('',jid),visit:id => editAppt(id),
    ownVisit:id => editAppt(id,'','','',true),deleteVisit,approveVisit:id => resolveRequest(id,true),
    declineVisit:id => resolveRequest(id,false),
    requestVisit:id => {
      const a = P.state.appts.find(x => x.id === id), j = a && P.job(a.jobId);
      if (j && owns(a,j) && j.startApptId === id) requestChange(a,j);
    }
  });
  Object.assign(P,{calendarPage,editAppt});
})();
