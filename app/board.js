(() => {
  'use strict';
  const P=globalThis.Pools, e=P.esc, icon=(name)=>P.icon(name);
  let query='', dragId='', activeFilter='';
  const assigned=j=>[...new Set([j.leadId,...j.memberIds].filter(Boolean))].map(id=>P.person(id)).filter(Boolean);
  const crewLabel=j=>j.crewAlias || assigned(j)[0]?.alias || 'Unassigned';
  const phaseOf=(j,next,total)=>{
    if(!total)return 'Planning';
    if(!next)return j.handoverAt?'Complete':'Handover pending';
    const phase=j.displayPhase||next.milestoneId;
    return P.MILESTONES.find(m=>m.id===phase)?.name||'In progress';
  };
  const {activities,scenes}=LobbyCatalog;
  const workTypes=new Map();
  for(const [code,titles] of Object.entries({
    design:['Design and finish selections','Site plan review','Match stone samples','Approve fence line and finish'],
    layout:['Approve layout and finishes'],permit:['Permit approval','County permit','Permitting','Finish selections and permit','Site plan and permits'],
    dig:['Layout and excavation','Layout and dig','Excavation and grading','Excavation and soil removal','Excavate and prepare the base','Stake out the pool and excavate'],
    steel:['Steel and rebar','Steel reinforcement','Tie reinforcing steel'],
    utilities:['Gas line','Locate underground utilities'],electric:['Electrical connections'],pipes:['Long plumb'],
    inspection:['Steel inspection','Pressure test and inspection'],backfill:['Backfill trenches'],
    shell:['Shoot pool shell','Shotcrete','Shotcrete shell','Reinforce and shoot the shell','Set shell and connect plumbing'],
    pad:['Concrete pad'],delivery:['Drop off tile'],stone:['Tile and coping install','Cover track and coping','Install coping and stone veneer','Remove loose spillway stone','Reset the stone edge','Stone surround and privacy screen'],
    deck:['Pour the remaining deck','Pour the deck','Fit coping and lay pavers','Deck and interior finish'],finish:['Plaster and fill','Apply interior finish'],
    gate:['Confirm gate locations'],fence:['Build fence','Fit garden gate'],equipment:['Set equipment','Set heat pump'],
    startup:['Start equipment and check water','Equipment startup'],walk:['Owner walkthrough','Pool school','Startup and pool school','Cover test and owner walkthrough'],
    testing:['Test heater and gate latches','Test controls and balance water','Test spillway flow']
  }))for(const title of titles)workTypes.set(title.toLowerCase(),code);
  function activity(t){
    if(!t)return '';
    if(typeof t.lobbyActivity==='string'&&Object.hasOwn(activities,t.lobbyActivity))return t.lobbyActivity;
    return workTypes.get(String(t.title||'').trim().toLowerCase())||
      (Object.hasOwn(activities,t.milestoneId)?t.milestoneId:'other');
  }
  function scene(j){
    if(typeof j.lobbyScene==='string'&&Object.hasOwn(scenes,j.lobbyScene))return j.lobbyScene;
    const label=j.displayLabel;
    return /spa/i.test(label)?'spa':/lap pool/i.test(label)?'lap':/hillside|spillway/i.test(label)?'falls':/terrace/i.test(label)?'terrace':'classic';
  }
  function snapshot(){
    const cards=P.state.board.jobIds.map(P.job).filter(j=>j&&!j.archived).map(j=>{
      const alias=crewLabel(j);
      const {done,total,next,pct}=P.progress(j,true);
      const last=P.visibleTasks(j).filter(t=>t.status==='done'&&t.doneAt).sort((a,b)=>b.doneAt-a.doneAt)[0];
      const status=!total?'planning':!next?(j.handoverAt?'complete':'handover'):
        next.status==='blocked'?'waiting':next.status==='doing'?'doing':'next';
      return {
        label:P.lobbyLabelAllowed(j.displayLabel)?j.displayLabel.slice(0,32):'Pool '+Number(j.number),
        crew:P.lobbyLabelAllowed(alias)?alias.slice(0,26):'Assigned',
        phase:phaseOf(j,next,total),progress:pct,done,total,status,scene:scene(j),last:activity(last),current:activity(next)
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
    const {next}=P.progress(j,true);
    const options=(list,selected)=>Object.entries(list).map(([k,v])=>`<option value="${k}" ${selected===k?'selected':''}>${e(v)}</option>`).join('');
    const d=P.modal('Lobby labels',`<form class="stack" id="labels">
      <p class="sub">These labels are visible to visitors. Leave out names, addresses and private instructions.</p>
      <label class="field">Project label<input maxlength="32" name="project" required value="${e(j.displayLabel)}"></label>
      <label class="field">Crew alias<input maxlength="26" name="crew" value="${e(j.crewAlias)}" placeholder="${e(crewLabel(j))}"></label>
      <label class="field">Milestone<select name="phase"><option value="">Follow project progress</option>${P.MILESTONES.map(m=>`<option value="${m.id}" ${m.id===j.displayPhase?'selected':''}>${e(m.name)}</option>`).join('')}</select></label>
      <label class="field">Pool illustration<select name="scene"><option value="">Automatic</option>${options(scenes,j.lobbyScene)}</select></label>
      ${next?`<label class="field">Activity for “${e(next.title)}”<select name="activity"><option value="">Automatic · ${e(activities[activity({...next,lobbyActivity:''})])}</option>${options(activities,next.lobbyActivity)}</select></label>`:''}
      <p class="sub">The TV shows preset activity names for the latest completed step and current work. Custom step titles and notes stay private.</p>
      </form>`,'<button class="btn ghost" data-close>Cancel</button><button class="btn accent" form="labels">Save labels</button>');
    d.querySelector('form').onsubmit=ev=>{
      ev.preventDefault();
      const v=Object.fromEntries(new FormData(ev.target));
      P.commit('Lobby labels saved',s=>{
        const job=s.jobs.find(x=>x.id===j.id);
        const label=v.project.trim(),crew=v.crew.trim();
        if(!P.lobbyLabelAllowed(label,s)||crew&&!P.lobbyLabelAllowed(crew,s))throw Error('Choose anonymous labels for the lobby.');
        if(s.jobs.some(x=>x.id!==j.id&&x.displayLabel.toLowerCase()===label.toLowerCase()))throw Error('Another project uses this label.');
        Object.assign(job,{displayLabel:label,crewAlias:crew,displayPhase:v.phase,lobbyScene:v.scene});
        if(next)job.tasks.find(t=>t.id===next.id).lobbyActivity=v.activity;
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
    const {next:t,done,total,pct}=P.progress(j),people=assigned(j);
    const names=people.map(p=>p.name+(p.id===j.leadId?' (lead)':'')).join(', ');
    const avatars=people.slice(0,3).map(p=>`<span aria-hidden="true">${e(p.name.split(/\s+/).slice(0,2).map(v=>v[0]?.toUpperCase()).join(''))}</span>`).join('');
    const phase=t?P.milestone(j,t).name:total?'Ready for handover':'Planning';
    const state=t?.status==='blocked'?'Blocked':t?.status==='doing'?'In progress':'Next';
    const owner=P.person(t?.ownerId)?.name||'Assign step';
    return `<article class="active-job" draggable="true" data-board-id="${j.id}">
      <div class="card-top">
        ${grip}<div class="grow">${go(j)}<div class="sub">${e(j.client||j.displayLabel)}</div></div>
        <details class="card-menu"><summary aria-label="Options for ${e(j.address)}">${icon('dots')}</summary>
          <div>
          ${btn(j.id,'up','Move up',icon('up')+' Move up','',index===0?'disabled':'')}
          ${btn(j.id,'down','Move down',icon('down')+' Move down','',index===all.length-1?'disabled':'')}
          ${t?btn(j.id,'done','Complete '+t.title,icon('check')+' Complete step',''):''}
          ${btn(j.id,'remove','Remove from board',icon('close')+' Remove from board','')}</div>
        </details>
      </div>
      <div class="card-progress">
        <div><b>${e(phase)}</b><span title="Office checklist including internal work">${done} of ${total} <b>${pct}%</b></span></div>
        <div class="card-track"><i style="width:${pct}%"></i></div>
      </div>
      <div class="card-next ${t?.status==='blocked'?'delay':''}">
        <span><small>${t?state:'Checklist'}</small> ${e(t?.title||(total?'All steps complete':'No steps yet'))}</span>
        ${t?btn(j.id,'owner','Assign step',e(owner)+icon('down'),'step-pick'):''}
      </div>
      <div class="card-foot">
        ${btn(j.id,'assign',names?'Assign crew · '+names:'Assign crew',avatars+'<b>'+(names?e(people[0].name)+(people.length>1?' +'+(people.length-1):''):'Assign crew')+'</b>'+icon('down'),'crew-pick')}
        ${btn(j.id,'labels','Edit lobby labels',icon('tv')+e(j.displayLabel),'tv-name')}
      </div>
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
  function dashboard(){
    const s=P.state, jobs=s.jobs.filter(j=>!j.archived), chosen=s.board.jobIds.map(P.job), list=jobs.filter(j=>!chosen.includes(j));
    const alerts=reminders(s), count=kind=>alerts.filter(x=>x.type===kind).length;
    const date=new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'});
    const mode=P.route[1];
    if(mode==='attention')return `<div class="board-page attention-page">
      <a href="#/dash">‹ Active jobs</a>
      <div class="metrics">${summary('Needs reply','log',count('replies'),'replies')+summary('Quote decisions','cquo',count('quotes'),'quotes')+summary('Crew updates','cupd',count('updates'),'updates')+summary('Job reminders','clock',count('tasks')+count('visits'),'tasks')}</div>
      ${attentionList(alerts)}</div>`;
    if(mode&&mode!=='board')return P.operations(alerts);
    return `<div class="board-page board-home">
      <div class="spread board-heading"><div><p class="date-line">${date}</p><h1>Active jobs <span>${chosen.length}</span></h1></div>
      <div class="row">
        <a class="alert-link" href="#/dash/attention" aria-label="Needs attention · ${alerts.length}" title="Needs attention">${icon('bell')}<b>${alerts.length}</b></a>
        <a class="btn ghost" href="#/dash/dispatch">${icon('clock')} Dispatch</a>
        ${btn('','new','New job',icon('plus')+' New job','btn')}
      </div></div>
      <div class="board-grid">
        <aside class="board-side">
        <section class="pool-rail panel" data-drop="remove">
          <div class="spread"><h2>Available jobs</h2><span class="sub">${list.length}</span></div>
          <label class="pool-search">${icon('search')}<input id="job-search" type="search" aria-label="Search available jobs" value="${e(query)}" placeholder="Find a job or customer"></label>
          <div id="available">${list.map(available).join('')}</div>
          <p class="empty" id="no-matches" hidden>${list.length?'No matching jobs.':'All open jobs are on the board.'}</p>
          <a class="all-jobs" data-go="jobs" href="#/jobs">View all jobs ${icon('arrow')}</a>
        </section>
        <section class="lobby-control">
          <div class="spread"><h2>${icon('tv')} Lobby display</h2>${btn('','preview','Preview lobby display','Preview','preview-link')}</div>
          <span id="lobbyAck"></span>
          <a href="lobby.html" target="_blank" rel="noopener">Open lobby display ${icon('arrow')}</a>
        </section></aside>
        <section class="active-area" data-drop="add" aria-label="Active jobs">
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
    </div>`;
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
    for(const menu of document.querySelectorAll('.card-menu[open]')){
      if(!menu.querySelector('summary').contains(ev.target))menu.open=false;
    }
    const target=ev.target.closest('[data-board]');
    if(!target||P.role!=='admin')return;
    const {id,board:action}=target.dataset;
    const list=P.state.board.jobIds, index=list.indexOf(id);
    const j=P.job(id),task=j&&P.progress(j).next;
    switch(action){
      case 'add':return move(id);
      case 'remove':return move(id,null,true);
      case 'up':return move(id,list[index-1]);
      case 'down':return move(id,list[index+2]);
      case 'labels':return labels(j);
      case 'assign':return P.assign(id);
      case 'owner':return P.assign(id,task.id);
      case 'done':return P.changeStatus(id,task.id,'done');
      case 'new':return P.editJob();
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
  document.addEventListener('keydown',ev=>{
    if(ev.key==='Escape'){
      const menu=document.querySelector('.card-menu[open]');
      if(menu){menu.open=false;menu.querySelector('summary').focus()}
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
