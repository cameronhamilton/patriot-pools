/* Office jobs, the field job list and shared controls for work features. */
(() => {
  'use strict';
  const P = globalThis.Pools;
  const W = P.work = {actions: {}, after: []};
  const e = value => P.esc(value ?? '');
  const admin = () => P.role === 'admin';
  const worker = () => P.role === 'worker';
  const allowed = j => j && (admin() || (worker() && !j.archived && P.canJob(j)));
  const ensure = (ok, message = 'This item is no longer available.') => { if (!ok) throw Error(message); };
  const current = (s, jid, office = false) => {
    const j = s.jobs.find(x => x.id === jid);
    ensure(allowed(j) && !j.archived && (!office || admin()), 'This job is unavailable or read-only.');
    return j;
  };
  const tasks = (j, s = P.state) => j.tasks.filter(t => P.committed(t, s));
  const mine = t => worker() && P.mine(t);
  const owner = t => P.crewMember(t.ownerId)?.name || 'Unassigned';
  const lead = j => P.crewMember(j.leadId)?.name || 'Unassigned';
  const people = () => P.state.people.filter(P.isCrewMember).sort((a, b) => a.name.localeCompare(b.name)).map(x => [x.id, x.name]);
  const newMember = '+';
  const memberOptions = (current, add=false, empty='Unassigned') => [
    ['',empty], ...people(),
    ...(current && !P.crewMember(current) ? [[current,'Keep previous assignment']] : []),
    ...(add ? [[newMember,'+ Add crew member…']] : [])
  ];
  const memberSelect = (title,key,value,empty) => `<div class="member-picker">
    ${select(title,key,memberOptions(value,true,empty),value)}
    <label class="wk-field" hidden>New crew member<input name="memberName" maxlength="80" placeholder="Enter a name" disabled></label>
  </div>`;
  function syncMemberEntry(f){
    const picker=f.querySelector('.member-picker');
    if(!picker)return;
    const entry=f.elements.memberName, adding=picker.querySelector('select').value===newMember;
    entry.parentElement.hidden=entry.disabled=!adding;
    entry.required=adding;
    if(adding)entry.focus();
  }
  const memberId = (s,selected,data) => selected===newMember ? P.addMember(s.people,data.memberName).id : selected || '';
  const date = d => d ? P.date(d) : 'Not set';
  const when = a => [date(a.date), a.time && P.clock(a.time)].filter(Boolean).join(' · ');
  const byWhen = (a, b) => (a.date + (a.time || '~')).localeCompare(b.date + (b.time || '~'));
  const start = (j, s = P.state) => s.appts.find(a => a.id === j.startApptId && a.jobId === j.id);
  const attrs = (act, id) => `data-work="${act}" data-w-id="${e(id)}"`;
  const btn = (text, act, id = '', css = 'ghost sm', extra = '') =>
    `<button type="button" class="btn ${css}" ${attrs(act,id)} ${extra}>${e(text)}</button>`;
  const addButton = (item, act, id = '', css = 'accent sm') =>
    btn('+ Add',act,id,css,`aria-label="+ Add ${e(item)}"`);
  const link = (text, route, cls = 'wk-link') => `<a class="${cls}" href="#/${e(route)}" ${attrs('go',route)}>${e(text)}</a>`;
  const badge = (text, tone = '') => `<span class="wk-badge ${tone ? 'wk-' + tone : ''}">${e(text)}</span>`;
  const empty = text => `<div class="wk-empty">${e(text)}</div>`;
  const muted = text => `<div class="wk-muted">${e(text)}</div>`;
  const hint = (text, tone = 'info') => `<div class="wk-callout wk-${tone}">${e(text)}</div>`;
  const field = (title, content, wide = false) => `<label class="wk-field${wide ? ' wk-span' : ''}">${e(title)}${content}</label>`;
  const input = (title, name, val = '', type = 'text', extra = '', wide = false) =>
    field(title, `<input name="${name}" type="${type}" value="${e(val)}" ${extra}>`, wide);
  const area = (title, name, val = '', extra = '') =>
    field(title, `<textarea name="${name}" rows="3" ${extra}>${e(val)}</textarea>`, true);
  const options = (pairs, selected = '') => pairs.map(([id, name]) =>
    `<option value="${e(id)}"${id === selected ? ' selected' : ''}>${e(name)}</option>`).join('');
  const select = (title, name, pairs, val, wide = false, extra = '') =>
    field(title, `<select name="${name}" ${extra}>${options(pairs, val)}</select>`, wide);
  const check = (title, name, on, extra = '') =>
    `<label class="wk-check"><input type="checkbox" name="${name}" ${on ? 'checked' : ''} ${extra}>${e(title)}</label>`;
  const req = 'required maxlength="180" pattern=".*\\S.*"';
  function dialog(scope, title, body, label, submit, extra = '') {
    const revision = P.state.revision;
    const dlg = P.modal(title, `<form id="workForm" data-suggest="${e(scope)}" class="work wk-stack">${body}<div class="wk-callout wk-alert" role="alert" hidden></div></form>`,
      `${extra}<button class="btn ghost" type="button" data-close>Cancel</button><button form="workForm" class="btn accent" type="submit">${e(label)}</button>`);
    const f = dlg.querySelector('#workForm');
    f.querySelector('.member-picker select')?.addEventListener('change',()=>syncMemberEntry(f));
    f.onsubmit = ev => {
      ev.preventDefault();
      const alert = f.querySelector('[role="alert"]');
      alert.hidden = true;
      try {
        ensure(P.state.revision === revision, 'The records changed. Close and reopen this form to use the latest details.');
        const data = Object.fromEntries([...new FormData(f)].map(([k,v]) => [k, String(v).trim()]));
        if('memberName' in data){
          const error=P.memberNameError(P.cleanMemberName(data.memberName));
          if(error)throw Error(error);
        }
        const result = submit(data, f);
        if (result === false && f.isConnected) throw Error('Save failed. Check the details and try again.');
      } catch (err) {
        alert.textContent = err.message;
        alert.hidden = false;
        alert.scrollIntoView({block:'nearest'});
      }
    };
    return f;
  }
  const labels = {todo:'Upcoming', next:'Up next', doing:'In progress', blocked:'Blocked', done:'Completed'};
  const tones = {next:'sky', doing:'good', blocked:'alert', done:'good'};
  const statusBadge = t => badge(labels[t.status] || 'Upcoming', tones[t.status]);
  const nextTask = list => ['doing','blocked','next','todo'].map(s => list.find(t => t.status === s)).find(Boolean);
  const visibleNotes = j => (j.notesList || []).filter(n => P.committed(n));
  const instructions = j => visibleNotes(j).filter(n => n.important || n.kind === 'crew');
  Object.assign(W, {admin, worker, allowed, current, ensure, tasks, mine, owner, lead, people, date, when, byWhen,
    start, e, btn, addButton, link, badge, empty, muted, hint, field, input, area, select, options, check, req, dialog,
    statusBadge, nextTask, visibleNotes, instructions, memberOptions, memberSelect, memberId, newMember, syncMemberEntry});

  const listState = {openQuery:'', historyQuery:'', filter:'', hideDone:true, actor:'',
    get query() { return P.route[1] === 'history' ? this.historyQuery : this.openQuery; },
    set query(value) {
      if (P.route[1] === 'history') this.historyQuery=value;
      else this.openQuery=value;
    }};
  const allDone = j => tasks(j).length && tasks(j).every(t => t.status === 'done');
  const ready = j => !j.handoverAt && allDone(j) && !W.visits(j).some(a => a.type === 'inspection' && !a.outcome && !tasks(j).some(t=>t.id===a.taskId&&t.status==='done'));
  function jobStatus(j) {
    if (j.archived) return badge('Archived');
    if (j.partial) return badge('Partial handover','warn');
    if (j.handoverAt) return badge('Handed over', 'good');
    if (!tasks(j).length) return badge('No steps yet');
    if (tasks(j).some(t=>t.status==='blocked')) return badge('Blocked','alert');
    if (allDone(j) && !ready(j)) return badge('Inspection scheduled','warn');
    return ready(j) ? badge('Ready for handover', 'good') : badge('In progress', 'sky');
  }
  function meter(j) {
    const p = P.progress(j);
    return `<span class="wk-muted">${p.done} of ${p.total} steps complete</span>
      <span class="wk-meter"><i style="width:${Number(p.pct) || 0}%"></i></span>`;
  }
  function visitFor(j) {
    return W.visits(j).filter(a => P.upcoming(a) && (admin() || W.owns(a, j))).sort(P.bySlot)[0];
  }
  const personal = j => tasks(j).filter(t => mine(t) && t.status !== 'done');
  function jobRow(j, history) {
    const a = visitFor(j), own = personal(j);
    const next = nextTask(admin() ? tasks(j) : own);
    const q=listState.query.toLowerCase().trim();
    const matches=admin()&&q?[...new Set([...(j.closeouts||[]).flatMap(c=>c.products||[]),...W.materials(j)].map(W.materialText).filter(x=>x.toLowerCase().includes(q)))]:[];
    const path = 'jobs/' + j.id + (matches.length ? '/history/product/'+encodeURIComponent(q) : history ? '/history' : '/steps');
    const step = next?.title || (worker() ? 'No open steps assigned to you' : j.handoverAt ? 'Archive job' :
      ready(j) ? 'Review handover' : allDone(j) ? 'Review inspection' : 'Add a step');
    return `<a id="wk-job-${e(j.id)}" href="#/${e(path)}" ${attrs('go', path)} class="wk-row wk-job-link">
      <span class="wk-name"><span class="wk-line"><span class="wk-title">${e(j.address)}</span>${jobStatus(j)}</span>${muted([j.client,admin()&&!history&&next&&P.milestone(j,next).name].filter(Boolean).join(' · '))}${matches.map(muted).join('')}</span>
      <span><span class="wk-label">${history ? 'Closed' : worker() ? 'Your next step' : 'Next action'}</span><br>
      ${history ? e(date(j.closedAt)) : e(step)}
      ${worker() ? muted(own.length + ' remaining') : muted(!history&&next?owner(next):'Lead · '+lead(j))}</span>
      <span><span class="wk-label">${history ? 'Materials' : worker() ? 'Your next visit' : 'Next visit'}</span><br>
      ${e(history ? W.materials(j).length + (W.materials(j).length===1?' item':' items') : (a ? when(a) : 'Unscheduled'))}</span>
      <span class="wk-count">${meter(j)}</span><span class="wk-arrow" aria-hidden="true">›</span></a>`;
  }
  function jobResults() {
    const archive = admin() && P.route[1] === 'history';
    const q = listState.query.toLowerCase().trim();
    const jobs = P.state.jobs.filter(j => allowed(j) && !!j.archived === archive)
      .filter(j => !q || W.searchText(j).includes(q))
      .filter(j => {
        if (archive) return true;
        if (listState.filter === 'unassigned') return !P.crewMember(j.leadId) || tasks(j).some(t => t.status !== 'done' && !P.crewMember(t.ownerId));
        if (listState.filter === 'blocked') return tasks(j).some(t => t.status === 'blocked');
        if (listState.filter === 'handover') return ready(j);
        return true;
      });
    if (archive) jobs.sort((a,b) => (b.closedAt || 0) - (a.closedAt || 0));
    if(worker()) jobs.sort((a,b)=>P.bySlot(visitFor(a)||{date:'z'},visitFor(b)||{date:'z'}));
    if(admin()&&!archive&&P.route[1]==='phase'){
      const groups=new Map();
      for(const j of jobs){
        const t=P.progress(j).next;
        const name=t?P.milestone(j,t).name:allDone(j)?'Handover':'Unplanned';
        if(!groups.has(name))groups.set(name,[]);
        groups.get(name).push(j);
      }
      const rank=name=>P.MILESTONES.findIndex(m=>m.name===name);
      const position=name=>rank(name)<0?100:rank(name);
      if(groups.size)return [...groups].sort(([a],[b])=>position(a)-position(b)).map(([name,rows])=>'<section class="wk-section"><h2 class="wk-panel-head">'+e(name)+' · '+rows.length+'</h2>'+rows.map(j=>jobRow(j,false)).join('')+'</section>').join('');
    }
    const headings = [archive?'Closed job':'Job',archive?'Closed':worker()?'Your next step':'Next action',
      archive?'Materials':worker()?'Your next visit':'Next visit','Progress'];
    return `<div class="wk-section job-directory">${jobs.length?`<div class="job-columns" aria-hidden="true">${headings.map(title=>`<span>${title}</span>`).join('')}</div>`:''}${jobs.map(j => jobRow(j, archive)).join('') ||
      empty(q || listState.filter ? 'No matching jobs. Try a different search or filter.' : archive ? 'Closed jobs will appear here.' : worker() ? 'No jobs assigned to you yet.' : 'No open jobs. Create a job to begin.')}</div>`;
  }
  function jobList() {
    const archive = admin() && P.route[1] === 'history';
    if (listState.actor !== P.role + P.actor) Object.assign(listState,{actor:P.role + P.actor, openQuery:'', historyQuery:'', filter:'', hideDone:true});
    return `<div class="work wk-stack job-list">
      <div class="wk-split"><div><h1>${worker() ? 'My jobs' : archive ? 'Job history' : 'Jobs'}</h1>
      ${archive?muted('Find completed work and look up products for warranty service.'):''}</div>
      ${admin() ? (archive ? btn('+ New job','job','','accent') : addButton('job','job','','accent')) : ''}</div>
      <div class="wk-line job-filters">
        ${admin() ? `<div class="wk-switch">${btn('Open jobs','go','jobs','',`aria-pressed="${!archive}"`)}${btn('History','go','jobs/history','',`aria-pressed="${archive}"`)}</div>` : ''}
        ${admin()&&!archive?btn(P.route[1]==='phase'?'List view':'By phase','go',P.route[1]==='phase'?'jobs':'jobs/phase'):''}<div class="wk-fill"><input class="wk-input" type="search" id="workSearch" aria-label="Search jobs" placeholder="${archive ? 'Address, product or serial…' : 'Search jobs…'}" title="Search by address, customer, step, crew or product" value="${e(listState.query)}"></div>
        ${admin() && !archive ? `<select class="wk-input wk-choice" id="workFilter" aria-label="Filter jobs" style="width:auto">${options([['','All open jobs'],['unassigned','Unassigned'],['blocked','Blocked'],['handover','Ready for handover']],listState.filter)}</select>` : ''}
      </div><div id="workResults">${jobResults()}</div></div>`;
  }
  function jobsPage() {
    if (!admin() && !worker()) return '';
    const [,id,tab='steps'] = P.route;
    if (!id || id === 'history' || id==='phase') return jobList();
    const j = P.job(id);
    if (!allowed(j)) return `<div class="work">${empty('This job is unavailable.')}${link('All jobs','jobs')}</div>`;
    const canEdit = admin() && !j.archived;
    const members = [...new Set([j.leadId,...j.memberIds].filter(id=>P.crewMember(id)))];
    const mismatched = tasks(j).filter(t => t.status !== 'done' && P.crewMember(t.ownerId) && !members.includes(t.ownerId));
    const next = nextTask(worker() ? personal(j) : tasks(j));
    const visit = visitFor(j);
    const tabs = [['steps','Steps'],['materials','Materials'],['visits','Visits'],['notes','Notes']];
    if (admin()) tabs.push(['history','History']);else tabs.push(['posts','My updates']);
    const active = tabs.some(([id]) => id === tab) ? tab : 'steps';
    const panels = {posts:W.myPosts,steps:stepsPanel, materials:W.materialPanel, notes:W.notesPanel, history:W.historyPanel, visits:W.visitPanel};
    const fact = (label, value) => `<div><div class="wk-label">${e(label)}</div>${e(value)}</div>`;
    const showNext = !canEdit || active!=='steps' || !next;
    return `<div class="work wk-stack job-page" data-w-job="${e(id)}">
      <div class="wk-split job-links">${btn('← Back','back',j.archived ? 'jobs/history' : 'jobs')}
      <div class="wk-line">${admin() ? link('Customer','cust/'+id+'/over') + link('Updates','cust/'+id+'/upd') + link('Quotes','cust/'+id+'/quo')
        : `<a href="https://maps.google.com/?q=${encodeURIComponent(j.address)}" class="wk-link" target="_blank" rel="noopener">Directions</a>${j.phone ? `<a class="wk-link" href="tel:${String(j.phone).replace(/[^\d+]/g,'')}">Call customer</a>` : ''}`}</div></div>
      <div class="wk-split job-heading">
        <div><div class="wk-label">${e([j.displayLabel,j.client].filter(Boolean).join(' · '))}</div><h1>${e(j.address)}</h1></div>
        <div class="wk-line">${canEdit ? btn('Edit job','job',id,'ghost') + btn('Assign crew','assign','','accent') :
          worker() ? btn('Post update','post','','accent') : btn('Reopen job','reopen',id,'ghost')}</div>
      </div>
      <section class="wk-section job-summary">
        <div class="job-glance">
          ${showNext?`<div class="wk-line">${next ? statusBadge(next) : jobStatus(j)}<b>${e(next?.title || (worker() ? 'No open steps assigned to you' : ''))}</b></div>`:''}
          ${showNext&&next?muted(worker()?'Assigned to you':'Assigned to '+owner(next)):!showNext?muted('Job lead · '+lead(j)):''}
          ${visit?link('Next visit · '+when(visit),'jobs/'+id+'/visits'):''}
        </div>
        <div class="job-summary-meter">${meter(j)}</div>
        <details class="job-facts"${P.route[3]==='dates'?' open':''}><summary>Crew & dates</summary>
          <div class="wk-facts">${fact('Job lead',lead(j))}${fact('Crew',members.map(i => [P.person(i).name,j.memberRoles?.[i]].filter(Boolean).join(' · ')).join(', ') || 'Unassigned')}
          ${admin()?fact('Proposed dates',j.proposedStart||j.proposedEnd?date(j.proposedStart)+' – '+date(j.proposedEnd):'Not set'):fact('Your steps left',personal(j).length)}
          ${fact('Scheduled start',date(start(j)?.date))}</div>
        </details>
        ${canEdit && mismatched.length ? hint('Assigned outside the job crew · '+mismatched.map(t => t.title + ' (' + owner(t) + ')').join(', '),'warn') : ''}
        ${worker() ? W.siteHints(j) : ''}
        ${canEdit && (ready(j) || j.handoverAt) ? `<div class="wk-split wk-rule">${muted('Review outstanding visits and materials before closeout.')}${btn(j.handoverAt ? 'Archive job' : 'Review handover','closeout',id)}</div>` : ''}
      </section>
      <nav class="wk-tabs" aria-label="Job sections">${tabs.map(([k,name]) => {
        const path = 'jobs/'+id+'/'+k;
        return `<a href="#/${e(path)}" ${attrs('go',path)} ${k === active ? 'aria-current="page"' : ''}>${name}</a>`;
      }).join('')}</nav>
      ${panels[active](j)}
    </div>`;
  }

  function editJob(id = '', contactId = '') {
    const j = P.job(id);
    if (!admin() || (id && (!j || j.archived))) return;
    const c = P.contact(j?.customerId || contactId);
    const newId = id || P.uid();
    const customers = P.state.contacts.map(x => [x.id, [x.client,x.address || x.email].filter(Boolean).join(' · ')]);
    const tpl = (P.state.settings.template || '').split('\n').map(x => x.trim()).filter(Boolean);
    const f = dialog('job', j ? 'Edit job' : 'New job', `
      ${j ? muted('Customer · ' + (c?.client || 'Unnamed')) :
        select('Customer','customerId',[['','Create a new contact'], ...customers],c?.id || '') +
        `<div class="wk-fields" id="wkContact">${input('Customer name','client','','text','autocomplete="off"',true)}
         ${input('Email','email','','email')}${input('Mobile phone','phone','','tel')}</div>`}
      ${input('Job address','address',j?.address || c?.address,'text',req)}
      <div class="wk-fields">${input('Proposed start','proposedStart',j?.proposedStart,'date')}
        ${input('Proposed end','proposedEnd',j?.proposedEnd,'date')}
        ${input('Scheduled start','scheduledStart',j && start(j)?.date,'date',j && start(j) ? 'required' : '',true)}</div>
      ${muted('Set the scheduled start when confirmed. It creates one calendar visit. The proposal stays on file.')}
      ${area('Office notes','notes',j?.notes)}
      ${j ? '' : check('Use standard checklist ('+tpl.length+' steps)','template',true)}
      `, j ? 'Save job' : 'Create job', data => {
        ensure(data.address, 'Enter the job address.');
        ensure(!data.proposedStart || !data.proposedEnd || data.proposedStart <= data.proposedEnd, 'Proposed end cannot be before the start.');
        const success = P.commit(j ? 'Job updated' : 'Job created', s => {
          ensure(admin());
          let job;
          if (j) job = current(s,id,true);
          else {
            const client = s.contacts.find(x => x.id === data.customerId);
            ensure(!data.customerId || client, 'Choose a current customer.');
            const {email='',phone='',client:name=''} = client || data;
            job = {id:newId,client:name,phone,email,customerId:client?.id,address:data.address,archived:false,
              tasks:data.template ? tpl.map((title,i) => ({id:P.uid(),title,status:i?'todo':'next',createdAt:Date.now(),who:'',notified:true})) : []};
            P.initJob(job,s);
            job.history.push({id:P.uid(),at:Date.now(),actor:P.actorName(),label:'Job created'});
            s.jobs.unshift(job);
          }
          Object.assign(job,{address:data.address,proposedStart:data.proposedStart,proposedEnd:data.proposedEnd,notes:data.notes});
          if (data.scheduledStart) W.confirmStart(s,job,data.scheduledStart);
        }, {jobId:id,close:true});
        if (success && !j) P.go('jobs/'+newId+'/steps');
        return success;
      });
    if (!j) {
      const contactFields = f.querySelector('#wkContact');
      let suggested = c?.address || '';
      const changeContact = () => {
        const choice = P.contact(f.elements.customerId.value);
        contactFields.hidden = !!choice;
        contactFields.querySelectorAll('input').forEach(el => el.disabled = !!choice);
        const addr = f.elements.address;
        if (!addr.value || addr.value === suggested) addr.value = choice?.address || '';
        suggested = choice?.address || '';
      };
      f.elements.customerId.onchange = changeContact;
      changeContact();
    }
  }

  function taskRow(j,t,compact=false) {
    const done = t.status === 'done';
    const office = admin() && !j.archived;
    const edit = office || mine(t);
    const ap = W.visits(j).find(a => a.taskId === t.id && (done || P.upcoming(a)));
    if(office&&!compact){
      const available = shownTasks(j);
      const current = ['blocked','doing','next'].includes(t.status);
      const primary = current ? (t.status==='doing'?'done':'doing') : '';
      const prerequisite = t.dependsOn && available.find(other=>other.id===t.dependsOn && other.status!=='done');
      const stepInfo = P.milestone(j,t).name+' · '+(t.internal?'Internal':'Customer visible');
      const name=owner(t), assigned=P.crewMember(t.ownerId);
      const initials=name.trim().split(/\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase();
      const ownerLabel = assigned ? name : 'Unassigned';
      const person = assigned?`<span class="step-avatar" aria-hidden="true">${e(initials)}</span>`:P.icon('cust');
      return `<div data-w-job="${e(j.id)}" data-work-step="${e(t.id)}" class="wk-row task-brief ${current?'wk-current':''} status-${e(t.status)}">
        <div class="step-name">
          <div class="wk-line"><b>${e(t.title)}</b>${t.status!=='todo'?statusBadge(t):''}${t.internal&&!current?badge('Internal'):''}</div>
          ${current?muted(stepInfo):''}
          ${prerequisite?muted('Waiting for “'+prerequisite.title+'”'):''}
          ${done?muted([t.doneAt?date(t.doneAt):'',t.doneBy].filter(Boolean).join(' · ')):''}
          ${t.status==='blocked'&&t.reason?`<p class="step-delay">${e(t.reason)}</p>`:''}
        </div>
        ${done?muted(assigned?name:''):`<button type="button" class="step-field step-owner" ${attrs('assign',t.id)}
          title="Assign step" aria-label="Assign step, ${e(ownerLabel)}">${person}${e(ownerLabel)}</button>`}
        <div class="step-visit">${ap||!done?`<button type="button" class="step-field" ${ap?attrs('visit',ap.id):attrs('schedule',t.id)}>
          ${P.icon('cal')}${ap?e(when(ap)):'Schedule'}</button>`:''}</div>
        <div class="step-tools">
          ${primary?btn(primary==='done'?'Mark complete':t.status==='blocked'?'Resume':'Start',primary,t.id,'accent sm'):''}
          <details class="card-menu step-options"><summary aria-label="Step actions for ${e(t.title)}" title="Step actions">${P.icon('dots')}</summary>
            <div>
              ${!current?muted(stepInfo):''}
              ${stepActions(primary)}
              <div class="step-edit">
                ${btn('Edit step','step',t.id)}
                ${['up','down'].map((dir,i)=>btn('Move '+dir,'shift-'+dir,t.id,'ghost sm',available.at(i?-1:0)===t?'disabled':'')).join('')}
              </div>
            </div>
          </details>
        </div>
      </div>`;
    }
    function stepActions(primary=''){
      const action=(name,key,css='ghost sm')=>key===primary?'':btn(name,key,t.id,css);
      return `<div class="wk-line step-actions">
        ${done ? action('Reopen step','todo') :
          (t.status !== 'doing' ? action(t.status==='blocked'?'Resume':'Start','doing') : '') +
          (office && ['next','todo'].includes(t.status) ? action(t.status==='next'?'Clear next':'Make next',t.status==='next'?'todo':'next') : '') +
          (t.status !== 'blocked' ? action('Report delay','blocked') : '') + action('Mark complete','done','accent sm')}
        ${action('Post update','post')}
      </div>`;
    }
    const action = (name,key,css='ghost sm') => btn(name,key,t.id,css);
    return `<div data-w-job="${e(j.id)}" data-work-step="${e(t.id)}" class="wk-row wk-task ${done?'wk-done':t.status==='next'?'wk-current':''}">
      <div class="wk-split">
        <div class="wk-line"><span class="wk-title">${e(t.title)}</span>${statusBadge(t)}
         ${admin() ? badge(t.internal ? 'Internal' : 'Customer visible',t.internal?'':'sky') : ''}</div>
      </div>
      ${!compact||done?`<div class="wk-line">
        ${office ? action(t.ownerId ? 'Assigned to · '+owner(t) : 'Unassigned · Assign','assign') : muted(mine(t) ? 'Assigned to you' : owner(t))}
        ${ap ? btn(when(ap),'visit',ap.id) : edit && !done && !compact ? action('Schedule','schedule') : ''}
        ${done && t.doneAt ? muted([date(t.doneAt),t.doneBy].filter(Boolean).join(' · ')) : ''}
        ${!compact ? muted(P.milestone(j,t).name) : ''}
      </div>`:''}
      ${t.status==='blocked' && t.reason && edit ? hint(t.reason,'warn') : ''}
      ${edit?stepActions():''}
    </div>`;
  }
  function shownTasks(j,s=P.state) {
    const all = tasks(j,s);
    return listState.hideDone && !j.archived && all.some(t => t.status !== 'done') ?
      all.filter(t => t.status !== 'done') : all;
  }
  function stepsPanel(j) {
    const office = admin() && !j.archived;
    const hide = listState.hideDone && !j.archived && !allDone(j);
    const rows = shownTasks(j);
    const own = rows.filter(mine);
    const controls=!j.archived&&!allDone(j)&&tasks(j).some(t=>t.status==='done');
    return `<section class="wk-stack steps-panel"><div class="wk-split step-bar">
      ${controls?check('Hide completed','hideDone',hide,'id="workHideDone" aria-label="Hide completed steps"'):''}
      <div class="wk-line">${office ? btn('Milestones','milestones')+addButton('step','step') : ''}</div></div>
      ${worker() ? `<div class="wk-section"><div class="wk-panel-head"><h2>Your steps</h2></div>${own.map(t => taskRow(j,t)).join('') ||
        empty(personal(j).length ? 'No matching steps.' : 'No remaining steps assigned to you.')}</div>` : ''}
      ${worker() ? '<details class="wk-section wk-detail"><summary style="padding:16px">All work</summary>' : '<div class="wk-section steps-list">'}
      ${office&&rows.length?`<div class="step-columns" aria-hidden="true"><span>Step</span><span>Assigned to</span><span>Visit</span></div>`:''}
      ${rows.map(t => taskRow(j,t)).join('') || empty(hide && tasks(j).length ? 'All steps are complete.' : 'No steps yet.')}
      ${worker() ? '</details>' : '</div>'}</section>`;
  }
  W.taskRow = taskRow;
  function editStep(id,j) {
    if (!admin() || !j || j.archived) return;
    const t = tasks(j).find(x => x.id === id);
    if (id && !t) return;
    dialog('step', t ? 'Edit step' : 'Add step', input('Step name','title',t?.title,'text',req) +
      select('Milestone','milestoneId',[['','Match by step name'],...j.milestones.map(m => [m.id,m.name])],t?.milestoneId) +
      memberSelect('Assigned to','ownerId',t?.ownerId) +
      check('Customer visible','visible',!t?.internal) +
      select('Wait for step','dependsOn',[['','No prerequisite'],...tasks(j).filter(x=>x.id!==id).map(x=>[x.id,x.title])],t?.dependsOn)+
      area('Customer description','description',t?.description) + area('Homeowner preparation','preparation',t?.preparation) +
      (t?.status === 'blocked' ? area('Delay explanation for customer','publicReason',t.publicReason) + input('Next customer check-in','publicCheck',t.publicCheck,'date') : ''),
      'Save step', data => {
        ensure(data.title,'Enter a step name.');
        return P.commit(t ? 'Step updated' : 'Step added',s => {
          const job = current(s,j.id,true);
          const item = t ? tasks(job,s).find(x => x.id === id) :
            {id:P.uid(),status: !tasks(job,s).some(t => t.status !== 'done') ? 'next' : 'todo',createdAt:Date.now()};
          ensure(item);
          const {title,description,preparation} = data;
          const ownerId = memberId(s,data.ownerId,data);
          const person = s.people.find(p => p.id === ownerId);
          ensure(!ownerId || person);
          const milestoneId = data.milestoneId || P.phaseFor(title);
          ensure(job.milestones.some(m => m.id === milestoneId));
          for (const a of s.appts) {
            if (!a.outcome && a.jobId === j.id && a.taskId === id && id && (!a.crewId || a.crewId === item.ownerId)) a.crewId = ownerId;
          }
          const seen=new Set([item.id]);
          for(let key=data.dependsOn;key;key=job.tasks.find(x=>x.id===key)?.dependsOn){
            ensure(!seen.has(key),'Steps cannot depend on each other in a loop.');
            seen.add(key);
          }
          Object.assign(item,{dependsOn:data.dependsOn,title,description,preparation,ownerId,who:person?.name || '',milestoneId,
            internal:!data.visible,publicReason:data.publicReason || '',publicCheck:data.publicCheck || ''});
          if (!t) job.tasks.push(item);
        },{jobId:j.id,close:true,undo:true,detail:data.title});
      }, t && !t.quoteId && t.status !== 'done' ? btn('Remove step','deleteStep',t.id,'danger sm') : '');
  }
  function shiftStep(id,j,delta) {
    if (!admin() || !j) return;
    P.commit('Step order changed',s => {
      const job = current(s,j.id,true);
      const rows = shownTasks(job,s), at = rows.findIndex(t => t.id === id);
      ensure(at>=0 && rows[at+delta]);
      const a = job.tasks.indexOf(rows[at]), b = job.tasks.indexOf(rows[at+delta]);
      [job.tasks[a],job.tasks[b]] = [job.tasks[b],job.tasks[a]];
    },{jobId:j.id,undo:true});
  }
  function removeStep(id,j) {
    if (!admin() || !j) return;
    P.commit('Step removed',s => {
      const job = current(s,j.id,true);
      const item = job.tasks.find(t => t.id === id);
      ensure(item && item.status !== 'done' && !item.quoteId);
      ensure(!job.tasks.some(t=>t.dependsOn===id)&&!['appts','materials','updates','publications','dms','outbox','quotes'].some(key =>
        s[key].some(x => x.jobId===j.id && x.taskId===id)), 'This step has linked records. Keep it for the job history.');
      job.tasks = job.tasks.filter(t => t.id !== id);
    },{jobId:j.id,close:true,undo:true,detail:j.tasks.find(t => t.id === id)?.title});
  }
  function editMilestones(_,j) {
    if (!admin() || !j || j.archived) return;
    dialog('milestone', 'Project milestones',muted('Rename each stage for this project. Set the milestone on each step.') +
      j.milestones.map((m,i) => input('Milestone '+(i+1),'phase'+i,m.name,'text',req)).join(''),
      'Save milestones',data => P.commit('Milestones updated',s => {
        current(s,j.id,true).milestones.forEach((m,i) => { m.name = data['phase'+i]; });
      },{jobId:j.id,close:true,undo:true}));
  }
  Object.assign(W.actions, {
    go:route => P.go(route), back:route => P.back(route), job:id => editJob(id),
    assign:(id,j) => { if (admin() && j && !j.archived) P.assign(j.id,id); },
    step:editStep, deleteStep:removeStep, milestones:editMilestones,
    'shift-up':(id,j) => shiftStep(id,j,-1), 'shift-down':(id,j) => shiftStep(id,j,1),
    schedule:(id,j) => P.editAppt('',j.id,id),
    post:(id,j) => { if (allowed(j) && !j.archived) P.openPost(j.id,id); },
    blocked:(id,j) => {
      const t = tasks(j).find(t => t.id === id);
      if (!t || !(admin() || mine(t)) || j.archived) return;
      dialog('delay', 'Report delay',muted(t.title) + area('Reason for office review','reason','','required'),
        'Mark blocked',data => {
          ensure(data.reason,'Enter a reason.');
          if (P.changeStatus(j.id,id,'blocked',data.reason)) P.close();
          else return false;
        });
    }
  });
  for (const key of ['next','doing','todo','done']) W.actions[key] = (id,j) => {
    if (allowed(j) && (key !== 'next' || admin())) P.changeStatus(j.id,id,key);
  };
  function afterWork() {
    const byId = id => document.getElementById(id);
    for(const menu of document.querySelectorAll('.step-options')){
      menu.ontoggle=()=>{
        if(!menu.open)return;
        const box=menu.getBoundingClientRect(), list=menu.querySelector('summary+div');
        const top=box.top-document.querySelector('.app-header').offsetHeight-12;
        const bottom=innerHeight-box.bottom-(matchMedia('(max-width:900px)').matches?90:12);
        const above=bottom<list.scrollHeight+6 && top>bottom;
        menu.classList.toggle('above',above);
        list.style.maxHeight=Math.max(100,above?top:bottom)+'px';
      };
    }
    if (byId('workSearch')) {
      const show = () => { byId('workResults').innerHTML = jobResults(); };
      byId('workSearch').oninput = ev => { listState.query = ev.target.value; show(); };
      if (byId('workFilter')) byId('workFilter').onchange = ev => { listState.filter = ev.target.value; show(); };
    }
    if (byId('workHideDone')) byId('workHideDone').onchange = ev => { listState.hideDone = ev.target.checked; P.render(); };
    W.after.forEach(fn => fn());
  }
  if (typeof document !== 'undefined') document.addEventListener('click',ev => {
    const b = ev.target.closest('[data-work]');
    if (!b || (!admin() && !worker()) || P.preview) return;
    if (b.tagName==='A' && (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey)) return;
    ev.preventDefault();
    const j = P.job(b.closest('[data-w-job]')?.dataset.wJob || (P.route[0] === 'jobs' ? P.route[1] : ''));
    const key = b.dataset.work;
    if (Object.hasOwn(W.actions,key)) W.actions[key](b.dataset.wId || '',j,b);
  });
  Object.assign(P,{jobsPage,editJob,afterWork});
})();
