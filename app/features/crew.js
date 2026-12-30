(() => {
  'use strict';
  const P = globalThis.Pools, W = P.work;
  const {admin,worker,allowed,current,ensure,tasks,mine,owner,byWhen,date,when,e,btn,link,badge,empty,
    muted,hint,area,select,check,dialog,visibleNotes,instructions,materials,visits,owns,taskRow} = W;

  function siteHints(j) {
    return instructions(j).map(n => hint(n.text,n.important ? 'warn' : 'info')).join('');
  }
  function notesPanel(j) {
    const notes = [...visibleNotes(j)].sort((a,b) => Number(!!b.important)-Number(!!a.important));
    const edit = admin() && !j.archived;
    return `<section class="wk-section">
      <div class="wk-panel-head wk-split"><h2>Site notes</h2><div class="wk-line">
        ${edit ? btn('Send to crew','sendSheet',j.id) : ''}
        ${j.archived ? '' : btn(admin()?'+ Add note':'+ Crew note','note','','accent sm')}</div></div>
      ${admin() && j.notes ? `<div class="wk-row">${badge('Office only')}<div class="wk-note">${e(j.notes)}</div></div>` : ''}
      ${notes.map(n => `<div class="wk-row wk-stack wk-compact">
        <div class="wk-split"><div class="wk-line">${badge(n.kind==='req'?'Customer request':'Crew instruction','sky')}
        ${n.important ? badge('Important','warn') : ''}${muted([n.by,n.at && date(n.at)].filter(Boolean).join(' · '))}</div>
        ${edit ? btn('Edit note','note',n.id) : ''}</div><div class="wk-note">${e(n.text)}</div>
      </div>`).join('') || empty('No site notes yet.')}</section>`;
  }
  function editNote(id,j) {
    if (!allowed(j) || j.archived) return;
    const n = visibleNotes(j).find(x => x.id === id);
    if (id && (!admin() || !n)) return;
    dialog('note', n ? 'Edit note' : 'Add site note',muted(j.address) +
      (admin() ? select('Note type','kind',[['crew','Crew instruction'],['req','Customer request']],n?.kind || 'crew') : '') +
      area('Note for the crew','text',n?.text,'required') + check('Important · highlight for the crew','important',n?.important) +
      muted('Visible to the office and assigned crew only.'),'Save note',data => {
        ensure(data.text,'Enter a note.');
        return P.commit(n ? 'Site note updated':'Site note added',s => {
          const job = current(s,j.id,!!n);
          const note = n ? job.notesList.find(x => x.id===id) : {id:P.uid(),by:P.actorName(),at:Date.now()};
          ensure(note && P.committed(note,s));
          Object.assign(note,{text:data.text,important:!!data.important,kind:admin()?data.kind:'crew',editedAt:Date.now()});
          if (!n) job.notesList.push(note);
        },{jobId:j.id,close:true,undo:true});
      }, n && !n.quoteId ? btn('Remove note','removeNote',id,'danger sm') : '');
  }
  function sendSheet(id) {
    const j = P.job(id);
    if (!admin() || !j || j.archived) return;
    if (![...j.memberIds,j.leadId,...tasks(j).map(t => t.ownerId)].some(x => P.crewMember(x)))
      return P.toast('Assign a crew member before sending the site sheet.',()=>P.assign(id),'Assign crew');
    const block = (name,rows) => rows.length ? name+'\n'+rows.map(row => '• '+row).join('\n') : '';
    const sheet = [j.address,
      block('Before you start',visibleNotes(j).map(n => (n.important?'Important · ':'')+n.text)),
      block('Visits',visits(j).filter(a => a.date >= P.ymd()).map(a => when(a)+' · '+a.title)),
      block('Work',tasks(j).filter(t => t.status !== 'done').map(t => t.title+' · '+owner(t))),
      block('Materials',materials(j).map(m => [m.name,W.quantity(m),m.status==='delivered'?'On site':m.needBy?'Needed by '+date(m.needBy):''].filter(Boolean).join(' · ')))
    ].filter(Boolean).join('\n\n');
    P.sendCrew(j.id,sheet);
  }
  function jobHead(j) {
    return `<div class="wk-panel-head wk-split"><h3>${link(j.address,'jobs/'+j.id+'/steps','wk-title')}</h3>
      <a class="wk-link" href="https://maps.google.com/?q=${encodeURIComponent(j.address)}" target="_blank" rel="noopener">Directions ↗</a></div>`;
  }
  function stop({j,a}) {
    const scheduled = tasks(j).find(t => t.id === a.taskId && mine(t));
    const items = materials(j).filter(m => m.status !== 'delivered' && (m.taskId && m.taskId===a.taskId ||
      m.deliveryDate===a.date || m.needBy===a.date));
    return `<section class="wk-section crew-stop" data-w-job="${e(j.id)}">
      <div class="wk-row wk-split"><div class="wk-line">${badge(P.clock(a.time),'good')}${scheduled?.title===a.title?'':`<b>${e(a.title)}</b>`}
      ${j.startApptId===a.id ? badge('Locked start','sky') : ''}
      ${a.changeRequest ? badge('Change requested','warn') : ''}</div>${btn('View visit','visit',a.id)}</div>
      ${jobHead(j)}
      ${instructions(j).length || a.notes ? `<div class="wk-row wk-stack wk-compact">${siteHints(j)}${a.notes?hint(a.notes):''}</div>` : ''}
      ${scheduled ? taskRow(j,scheduled,true) : `<div class="wk-row">${btn('Post update','post')}</div>`}
      ${items.map(m => W.materialRow(m,true)).join('')}</section>`;
  }
  const backlog=new Map();
  W.after.push(()=>{
    const box=document.querySelector('#crewBacklog');
    if(box)box.ontoggle=()=>{if(box.isConnected)backlog.set(P.actor,box.open)};
  });
  function todayPage() {
    if (!worker()) return '';
    const today = P.ymd();
    const jobs = P.state.jobs.filter(allowed);
    const all = jobs.flatMap(j => visits(j).filter(a => !a.outcome && a.date >= today && owns(a,j)).map(a => ({j,a})))
      .sort((x,y) => byWhen(x.a,y.a));
    const todayRows = all.filter(x => x.a.date === today);
    const later = all.filter(x => x.a.date > today);
    const scheduled = new Set(all.map(x => x.a.taskId).filter(Boolean));
    const pending = jobs.map(j => ({j,list:tasks(j).filter(t => mine(t) && t.status !== 'done' && !scheduled.has(t.id))}))
      .filter(x => x.list.length);
    const done = jobs.flatMap(j => tasks(j).filter(t => mine(t) && t.status==='done' && t.doneAt).map(t => ({j,t})))
      .sort((x,y) => y.t.doneAt-x.t.doneAt).slice(0,8);
    const arriving = jobs.flatMap(j => materials(j).filter(m => m.status !== 'delivered'));
    return `<div class="work wk-stack crew-today">
      <div class="wk-split"><div><h1>Today</h1>${muted([P.actorName(),date(today)].join(' · '))}</div>
        <div class="wk-line">${P.state.settings.phone ? `<a href="tel:${e(P.state.settings.phone.replace(/[^\d+]/g,''))}" class="btn ghost">Call office</a>` : ''}
          ${btn('+ Add appointment','newVisit',today,'accent')}</div></div>
      <div class="wk-field-layout">
        <div class="wk-stack">
          <h2>Today's stops · ${todayRows.length}</h2>
          ${todayRows.map(stop).join('') || hint('No visits assigned to you today.'+(pending.length?' Check unscheduled steps below.':''))}
          <details id="crewBacklog" class="wk-section wk-detail" ${(backlog.get(P.actor)??!todayRows.length)?"open":""}><summary class="wk-panel-head">Unscheduled · ${pending.reduce((n,x)=>n+x.list.length,0)}</summary>
          ${pending.map(({j,list}) => `<section class="wk-section" data-w-job="${e(j.id)}">${jobHead(j)}
            ${instructions(j).length ? `<div class="wk-row wk-stack wk-compact">${siteHints(j)}</div>` : ''}
            ${list.map(t => taskRow(j,t)).join('')}</section>`).join('') || hint('No unscheduled steps.')}</details>
          <details class="wk-section wk-detail"><summary class="wk-panel-head">Materials · ${arriving.length}</summary>
            ${arriving.map(m => `<div class="wk-row">${link(P.job(m.jobId).address,'jobs/'+m.jobId+'/materials')}
             ${W.materialRow(m,true)}</div>`).join('') || empty('No deliveries pending.')}</details>
          <details class="wk-section wk-detail"><summary class="wk-panel-head">Recently completed · ${done.length}</summary>
            ${done.map(({j,t}) => `<div class="wk-row wk-stack wk-compact" data-w-job="${e(j.id)}">
              <b>${e(t.title)}</b>${muted(j.address+' · '+date(t.doneAt))}
              <div class="wk-line">${btn('Post update','post',t.id)}${link('View job','jobs/'+j.id+'/steps')}</div></div>`).join('') ||
                empty('Finished steps will appear here for photos.')}</details>
        </div>
        <section class="wk-section"><div class="wk-panel-head wk-split"><h2>Later</h2>${link('Open calendar','cal')}</div>
          ${later.slice(0,6).map(({a}) => W.visitRow(a,true,true)).join('') || empty('No later visits scheduled.')}</section>
      </div></div>`;
  }
  W.myPosts=j=>{
    const mine=P.state.updates.filter(u=>u.jobId===j.id&&u.authorId===P.actor).sort((a,b)=>b.at-a.at);
    return '<section class="wk-section">'+(mine.map(u=>'<div class="wk-row wk-stack wk-compact">'+
      badge(u.sentAt?'Published by office':'Pending review',u.sentAt?'good':'warn')+
      muted([date(u.at),j.tasks.find(t=>t.id===u.taskId)?.title,u.photos.length+' photos'].filter(Boolean).join(' · '))+
      e(u.text)+'</div>').join('')||empty('No updates submitted by you yet.'))+'</section>';
  };
  Object.assign(W,{siteHints,notesPanel});
  Object.assign(W.actions,{note:editNote,sendSheet,removeNote:(id,j) => {
    if (!admin() || !j) return;
    P.commit('Site note removed',s => {
      const job = current(s,j.id,true), note = job.notesList.find(n => n.id === id);
      ensure(note && !note.quoteId);
      job.notesList = job.notesList.filter(n => n.id!==id);
    },{jobId:j.id,undo:true,close:true});
  }});
  P.todayPage = todayPage;
})();
