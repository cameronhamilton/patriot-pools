(() => {
  'use strict';
  const P=globalThis.Pools, e=P.esc, icon=(name)=>P.icon(name);
  let query='', dragId='', activeFilter='';
  const shortDate=d=>new Date(d+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'});
  const assigned=j=>[...new Set([j.leadId,...j.memberIds].filter(Boolean))].map(id=>P.person(id)).filter(Boolean);
  const crewLabel=j=>j.crewAlias || assigned(j)[0]?.alias || 'Unassigned';
  const phaseOf=j=>{
    const {next,total}=P.progress(j,true);
    if(next?.status==='blocked')return next.milestoneId==='structure'&&P.publicVisits(j).some(a=>a.taskId===next.id&&a.type==='inspection'&&!a.outcome)?'Awaiting inspection':'Waiting';
    if(!total)return 'Planning';
    if(!next)return j.handoverAt?'Complete':'Handover pending';
    const phase=j.displayPhase||next.milestoneId;
    return P.MILESTONES.find(m=>m.id===phase)?.name||'In progress';
  };
  function snapshot(){
    const cards=P.state.board.jobIds.map(P.job).filter(j=>j&&!j.archived).map(j=>{
      const alias=crewLabel(j);
      return {
        label:P.lobbyLabelAllowed(j.displayLabel)?j.displayLabel.slice(0,32):'Pool '+Number(j.number),
        crew:P.lobbyLabelAllowed(alias)?alias.slice(0,26):'Assigned',
        phase:phaseOf(j),progress:P.progress(j,true).pct
      };
    });
    return {version:1,at:Date.now(),theme:PoolTheme.normalize(P.state.settings.theme),cards};
  }
  function publishBoard(){
    if(P.readOnly)return;
    try{localStorage.setItem(P.displayKey,JSON.stringify(snapshot()))}
    catch{P.toast('Lobby refresh failed. Check available browser storage.')}
  }
  function labels(j){
    const d=P.modal('Lobby labels',`<form class="stack" id="labels">
      <p class="sub">These labels are visible to visitors. Leave out names, addresses and private instructions.</p>
      <label class="field">Project label<input maxlength="32" name="project" required value="${e(j.displayLabel)}"></label>
      <label class="field">Crew alias<input maxlength="26" name="crew" value="${e(j.crewAlias)}" placeholder="${e(crewLabel(j))}"></label>
      <label class="field">Milestone<select name="phase"><option value="">Follow project progress</option>${P.MILESTONES.map(m=>`<option value="${m.id}" ${m.id===j.displayPhase?'selected':''}>${e(m.name)}</option>`).join('')}</select></label>
      </form>`,'<button class="btn ghost" data-close>Cancel</button><button class="btn accent" form="labels">Save labels</button>');
    d.querySelector('form').onsubmit=ev=>{
      ev.preventDefault();
      const v=Object.fromEntries(new FormData(ev.target));
      P.commit('Lobby labels saved',s=>{
        const job=s.jobs.find(x=>x.id===j.id);
        const label=v.project.trim(),crew=v.crew.trim();
        if(!P.lobbyLabelAllowed(label,s)||crew&&!P.lobbyLabelAllowed(crew,s))throw Error('Choose anonymous labels for the lobby.');
        if(s.jobs.some(x=>x.id!==j.id&&x.displayLabel.toLowerCase()===label.toLowerCase()))throw Error('Another project uses this label.');
        Object.assign(job,{displayLabel:label,crewAlias:crew,displayPhase:v.phase});
      },{close:true,jobId:j.id});
    };
  }
  const grip='<span class="grip" aria-hidden="true"></span>';
  const btn=(id,act,title,inner,css='icon-btn',extra='')=>`<button class="${css}" data-board="${act}" data-id="${id}" aria-label="${e(title)}" title="${e(title)}" ${extra}>${inner}</button>`;
  const go=(j,tab='steps')=>`<a data-go="jobs/${j.id}/${tab}" href="#/jobs/${j.id}/${tab}" class="board-link" draggable="false">${e(j.address)}</a>`;
  function available(j){
    const pr=P.progress(j);
    return `<div class="available-job" data-board-id="${j.id}" draggable="true">
      ${grip}<div class="grow">${go(j)}<div class="sub">${e(j.client||j.displayLabel)} · ${pr.total?pr.pct+'%':'No steps yet'}</div></div>
      ${btn(j.id,'add','Add '+j.address+' to Active Jobs',icon('plus'),'icon-btn quick-add')}
    </div>`;
  }
  function activeCard(j,index,all){
    const pr=P.progress(j),t=pr.next,people=assigned(j);
    const start=P.state.appts.find(a=>a.id===j.startApptId);
    const due=P.state.materials.filter(m=>m.jobId===j.id&&m.status!=='delivered'&&m.needBy&&m.needBy<=P.ymd()&&P.committed(m)).length;
    const blocked=j.tasks.filter(t=>t.status==='blocked'&&P.committed(t)).length;
    return `<article class="active-job" draggable="true" data-board-id="${j.id}">
      <div class="board-line">${grip}<span class="rank">${index+1}</span><div class="grow">${go(j)}<div class="sub">${e(j.client||j.displayLabel)}${start?(start.date<P.ymd()?' · Started ':' · Starts ')+shortDate(start.date):''}</div></div>
        <div class="board-tools">
        ${btn(j.id,'up','Move up',icon('up'),'icon-btn',index===0?'disabled':'')}
        ${btn(j.id,'down','Move down',icon('down'),'icon-btn',index===all.length-1?'disabled':'')}
        ${btn(j.id,'remove','Remove from board',icon('close'))}</div>
      </div>
      <div class="bb-progress"><div><i style="width:${pr.pct}%"></i></div><span>Office · ${pr.done} of ${pr.total} · ${pr.pct}%</span></div>
      <div class="board-line">${btn(j.id,'assign','Assign crew',icon('cust')+' '+(people.length?e(people.map(p=>p.name+(p.id===j.leadId?' (lead)':'')).join(', ')):'Assign crew')+icon('down'),'btn sm ghost assign-btn')}
        ${btn(j.id,'labels','Edit lobby labels',icon('tv')+' '+e(j.displayLabel),'label-btn')}</div>
      ${t?`<div class="board-task"><div class="grow"><span class="sub">${({doing:'In progress',blocked:'Blocked'})[t.status]||'Up next'}</span><b>${e(t.title)}</b></div>
        ${btn(j.id,'owner','Assign step',e(P.person(t.ownerId)?.name||'Unassigned')+icon('down'),'label-btn')}
        ${btn(j.id,'done','Complete '+t.title,icon('check'))}</div>`:`<div class="sub">${pr.total?'All listed steps complete':'No steps yet'}</div>`}
      ${due||blocked?`<a class="sub" href="#/jobs/${j.id}/${blocked?'steps':'materials'}">${[blocked&&blocked+' blocked',due&&due+' materials due'].filter(Boolean).join(' · ')}</a>`:''}
    </article>`;
  }
  function reminders(s){
    const rows=[],today=P.ymd(),soon=new Date();
    soon.setDate(soon.getDate()+14);
    const add=(j,title,subtitle,action,type='tasks')=>rows.push({j,title,subtitle,action,type});
    for(const j of s.jobs){
      const path='cust/'+j.id+'/';
      if(j.partial)add(j,'Partial handover',P.person(j.partial.ownerId)?.name+' · '+P.date(j.partial.date),P.work.link('Follow up','jobs/'+j.id+'/history'),'visits');
      for(const m of s.materials.filter(m=>m.jobId===j.id&&m.qtyPending&&P.committed(m)))add(j,m.name,'Confirm amount · '+P.date(m.qtyDue),P.work.btn('Review','material',m.id));
      if(P.waiting(j).length)add(j,'Reply to '+(j.client||j.address),'Customer message',`<a class="btn sm ghost" data-go="${path}msgs" href="#/${path}msgs">Reply</a>`,'replies');
      for(const q of s.quotes.filter(q=>q.jobId===j.id&&q.answeredAt&&(!q.ackAt||q.reviewSchedule)))
        add(j,q.title,q.reviewSchedule?'Approved · Review dates':'Quote '+q.status,`<a class="btn sm ghost" href="#/${path}quo/${q.id}">Review</a>`,'quotes');
      for(const u of s.updates.filter(u=>u.jobId===j.id&&!u.sentAt))
        add(j,'Update from '+(u.by||'the office'),P.date(u.at),`<a class="btn sm ghost" href="#/${path}upd/${u.id}">Review</a>`,'updates');
      if(j.archived)continue;
      for(const a of s.appts.filter(a=>a.jobId===j.id&&(a.changeRequest||a.needsReview||a.shareRequested)))
        add(j,a.title,a.changeRequest?'Reschedule request':a.shareRequested?'Sharing requested':'Check appointment',btn(a.id,'visit','Review visit','Review','btn ghost sm'),'visits');
      for(const t of j.tasks.filter(t=>P.committed(t)&&t.status==='blocked'))
        add(j,t.title,'Blocked · '+(t.reason||'Check with the crew'),`<a class="btn ghost sm" href="#/jobs/${j.id}/steps">Open job</a>`);
      for(const m of s.materials.filter(m=>m.jobId===j.id&&P.committed(m)&&(m.needsReview || m.needBy && (m.status==='order'&&m.needBy<=P.ymd(soon)||m.status==='ordered'&&m.needBy<=today))))
        add(j,m.name,(m.needsReview?'Review date':m.status==='order'?'To order':'Check delivery')+(m.needBy?' · Needed '+P.date(m.needBy):''),btn(m.id,'material','Review '+m.name,'Review','btn ghost sm'));
      const pr=P.progress(j);
      if(!j.partial&&(!pr.total||!pr.next||pr.next.status==='todo'))add(j,!pr.total?'No steps yet':!pr.next?'Review handover':'Choose the next step',j.client,`<a class="btn ghost sm" href="#/jobs/${j.id}/steps">Open job</a>`);
    }
    return rows;
  }
  function summary(title,iconName,count,type){
    return `<button class="metric ${activeFilter===type?'chosen':''}" data-board="filter" data-id="${type}"><span>${icon(iconName)}${title}</span><b>${count}</b></button>`;
  }
  function attentionList(alerts){
    const visible=alerts.filter(a=>!activeFilter||activeFilter===a.type||activeFilter==='tasks'&&a.type==='visits');
    return `<section class="panel" id="attention"><div class="spread"><h2>Needs attention</h2>${activeFilter?btn('','filter','Show all alerts','Show all','office-back'):'<span class="pill">'+alerts.length+'</span>'}</div>
    <div class="office-list">${visible.map(a=>`<div><div class="grow"><b>${e(a.title)}</b><div class="sub">${e(a.subtitle)} · ${go(a.j)}</div></div>${a.action}</div>`).join('')||'<p class="empty">All caught up.</p>'}</div></section>`;
  }
  function upcoming(s){
    const visits=s.appts.filter(a=>a.date>=P.ymd()&&(!a.jobId||!P.job(a.jobId)?.archived)&&P.committed(a)).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
    const today=visits.filter(a=>a.date===P.ymd());
    return `<section class="panel"><div class="spread"><h2>Today’s appointments <span class="pill">${today.length}</span></h2><div class="row">${btn('','appt','New appointment','+ Appointment','btn sm ghost')}<a href="#/cal" class="sub">Calendar →</a></div></div>
      ${!today.length?'<p class="sub" style="margin-top:12px">Nothing booked today.'+(visits.length?' Next visit below.':'')+'</p>':''}
      <div class="office-list">${(today.length?today:visits.slice(0,1)).map(a=>`<div><span class="pill green">${today.length?P.clock(a.time):shortDate(a.date)}</span>
      <div class="grow"><b>${e(a.title)}</b><div class="sub">${e(P.job(a.jobId)?.address)}</div></div>${btn(a.id,'visit','Open appointment',icon('arrow'))}</div>`).join('')}</div></section>`;
  }
  function dashboard(){
    const s=P.state, jobs=s.jobs.filter(j=>!j.archived), chosen=s.board.jobIds.map(P.job), list=jobs.filter(j=>!chosen.includes(j));
    const alerts=reminders(s), count=kind=>alerts.filter(x=>x.type===kind).length;
    const date=new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'});
    return `<div class="board-page">
      <div class="spread board-heading"><div><h1>Project dashboard</h1><p class="muted">${date}</p></div>
      <div class="row">
      <span class="sub" id="lobbyAck"></span>
      ${btn('','new','New job',icon('plus')+' New job','btn ghost')}
      <a class="btn" href="lobby.html" target="_blank" rel="noopener">${icon('tv')} Open lobby display ${icon('arrow')}</a></div></div>
      ${P.operations(alerts)}
      <div class="board-grid" ${P.route[1]&&P.route[1]!=='board'?'hidden':''}>
        <aside class="pool-rail panel" data-drop="remove">
          <div class="spread"><h2>Available jobs</h2><button class="op-collapse" data-board="collapse" aria-expanded="true">Hide</button><span class="pill">${list.length}</span></div>
          <label class="pool-search">${icon('search')}<input id="job-search" type="search" aria-label="Search available jobs" value="${e(query)}" placeholder="Find a job or customer"></label>
          <div id="available">${list.map(available).join('')}</div>
          <p class="empty" id="no-matches" hidden>${list.length?'No matching jobs.':'All open jobs are on the board.'}</p>
          <a class="all-jobs" data-go="jobs" href="#/jobs">View all jobs ${icon('arrow')}</a>
        </aside>
        <section class="active-area" data-drop="add"><div class="spread"><div class="row"><h2>Active Jobs</h2><span class="pill green">${chosen.length}</span></div>${btn('','preview','Preview lobby display',icon('tv')+' Preview','btn ghost sm')}</div>
          ${chosen.length?`<div class="active-grid">${chosen.map(activeCard).join('')}</div>`:`<div class="board-empty">
          <svg viewBox="0 0 126 92" width="126" height="92" fill="none" aria-hidden="true">
            <rect x="7" y="23" width="77" height="52" rx="9" transform="rotate(-10 7 23)" fill="var(--board-illustration,#d6e6f7)" stroke="#97b8d8"/>
            <rect x="29" y="20" width="81" height="56" rx="9" fill="var(--board-card-icon,#fff)" stroke="#8aaacc"/>
            <rect x="40" y="32" width="16" height="16" rx="5" fill="#e7f3fc"/>
            <path d="m44 40 3 3 5-6" stroke="#1b6599" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M64 36h33M64 44h23M42 59h39" stroke="#c4d6e6" stroke-width="4" stroke-linecap="round"/>
            <path d="M42 59h19" stroke="var(--pool)" stroke-width="4" stroke-linecap="round"/>
            <circle cx="104" cy="68" r="15" fill="#b22234"/><path d="M97 68h14m-7-7v14" stroke="white" stroke-width="2.6" stroke-linecap="round"/>
          </svg>
          <h3>Drag jobs here to get started</h3><p>Or use the <b>+</b> beside a job. The lobby will show your active projects in priority order.</p></div>`}
        </section>
      </div>
      ${P.route[1]?'':`<div class="metrics">${summary('Needs reply','log',count('replies'),'replies')+summary('Quote decisions','cquo',count('quotes'),'quotes')+summary('Crew updates','cupd',count('updates'),'updates')+summary('Job reminders','clock',count('tasks')+count('visits'),'tasks')}</div>
      <div class="office-columns">${attentionList(alerts)}<div class="stack">${upcoming(s)}
        <div class="panel"><h2>Materials coming up</h2>
        <div class="office-list">${s.materials.filter(m=>P.committed(m)&&!P.job(m.jobId)?.archived&&m.status!=='delivered').sort((a,b)=>(a.needBy||'9').localeCompare(b.needBy||'9')).slice(0,5).map(m=>`<div><div class="grow"><b>${e(m.name)}</b><div class="sub">${e(P.job(m.jobId)?.address)} · ${m.deliveryDate?'Delivery '+P.date(m.deliveryDate):m.needBy?'Needed by '+P.date(m.needBy):'Date to confirm'}</div></div>${btn(m.id,'material','Review '+m.name,m.status==='order'?'To order':'Ordered','btn ghost sm')}</div>`).join('')||'<p class="empty">No outstanding materials.</p>'}</div></div></div>
      </div>`}</div>`;
  }
  function afterBoard(){
    P.lobbyAck?.();
    const list=document.getElementById('available');
    if(!list)return;
    const q=query.toLowerCase().trim();
    let found=false;
    for(const el of list.children){
      const j=P.job(el.dataset.boardId);
      el.hidden=![j.client,j.address,j.displayLabel,j.number].join(' ').toLowerCase().includes(q);
      if(!el.hidden)found=true;
    }
    document.getElementById('no-matches').hidden=found;
  }
  function move(id,before,remove=false){
    const exists=P.state.board.jobIds.includes(id);
    if(P.commit(remove?'Removed from board':exists?'Priority updated':'Added to Active Jobs',s=>P.moveJob(s,id,before,remove),{undo:true})){
      document.querySelector(`[data-board-id="${id}"] [data-board="${remove?'add':'assign'}"]`)?.focus({preventScroll:true});
    }
  }
  document.addEventListener('input',ev=>{
    if(ev.target.id==='job-search'){query=ev.target.value;afterBoard()}
  });
  document.addEventListener('click',ev=>{
    const target=ev.target.closest('[data-board]');
    if(!target||P.role!=='admin')return;
    const {id,board:action}=target.dataset;
    const list=P.state.board.jobIds, index=list.indexOf(id);
    const j=P.job(id),task=j&&P.progress(j).next;
    switch(action){
      case 'collapse':{
        const rail=target.closest('.pool-rail'),hidden=rail.classList.toggle('folded');
        target.textContent=hidden?'Show':'Hide';target.setAttribute('aria-expanded',String(!hidden));return;
      }
      case 'add':return move(id);
      case 'remove':return move(id,null,true);
      case 'up':return move(id,list[index-1]);
      case 'down':return move(id,list[index+2]);
      case 'labels':return labels(j);
      case 'assign':return P.assign(id);
      case 'owner':return P.assign(id,task.id);
      case 'done':return P.changeStatus(id,task.id,'done');
      case 'new':return P.editJob();
      case 'appt':return P.editAppt();
      case 'visit':return P.editAppt(id);
      case 'material':return P.editMaterial(id);
      case 'preview':{
        publishBoard();
        const dlg=P.modal('Lobby preview','<div class="screen-wrap"><iframe class="lobby-frame" src="lobby.html" title="Lobby display"></iframe></div>','<p class="sub grow">Open the lobby display, then use Chrome’s Cast tab option. Keep the office tab open. Never mirror the entire desktop.</p><a class="btn" href="lobby.html" target="_blank" rel="noopener">Open lobby display ↗</a>');
        dlg.classList.add('preview-window');
        const wrap=dlg.querySelector('.screen-wrap');
        const fit=new ResizeObserver(()=>{wrap.firstElementChild.style.transform='scale('+wrap.clientWidth/1280+')'});
        fit.observe(wrap);
        dlg.addEventListener('close',()=>fit.disconnect(),{once:true});
        break;
      }
      case 'filter':
        activeFilter=activeFilter===id?'':id;
        P.render();
        document.getElementById('attention').scrollIntoView({block:'center'});
    }
  });
  function clean(){
    document.querySelectorAll('.drop-over,.insert-before,.insert-after,.dragging').forEach(n=>n.classList.remove('drop-over','insert-before','insert-after','dragging'));
    dragId='';
  }
  document.addEventListener('dragstart',ev=>{
    const el=ev.target.closest('[data-board-id]');
    if(!el||P.role!=='admin')return;
    dragId=el.dataset.boardId;
    ev.dataTransfer.setData('text/plain',dragId);
    ev.dataTransfer.effectAllowed='move';
    el.classList.add('dragging');
  });
  function destination(ev){
    const el=ev.target.closest('.active-job');
    if(!el)return {};
    const box=el.getBoundingClientRect();
    const two=el.parentElement.clientWidth>box.width*1.5;
    const after=two ? ev.clientX>box.x+box.width/2 : ev.clientY>box.y+box.height/2;
    return {el,after,before:(after?el.nextElementSibling:el)?.dataset.boardId};
  }
  document.addEventListener('dragover',ev=>{
    const zone=ev.target.closest('[data-drop]');
    if(!dragId)return;
    document.querySelectorAll('.drop-over,.insert-before,.insert-after').forEach(n=>n.classList.remove('drop-over','insert-before','insert-after'));
    if(!zone)return;
    ev.preventDefault();
    zone.classList.add('drop-over');
    const {el,after}=destination(ev);
    el?.classList.add(after?'insert-after':'insert-before');
  });
  document.addEventListener('drop',ev=>{
    const zone=ev.target.closest('[data-drop]');
    if(!zone||!dragId||P.role!=='admin')return;
    ev.preventDefault();
    const remove=zone.dataset.drop==='remove';
    const {before,el}=destination(ev);
    if(el?.dataset.boardId!==dragId && (!remove||P.state.board.jobIds.includes(dragId)))move(dragId,before,remove);
    clean();
  });
  document.addEventListener('dragend',clean);
  Object.assign(P,{dashboard,publishBoard,afterBoard,publicSnapshot:snapshot});
})();
