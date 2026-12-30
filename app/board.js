(() => {
  'use strict';
  const P=globalThis.Pools, e=P.esc, icon=(name)=>P.icon(name);
  let query='', dragId='', activeFilter='';
  const assigned=j=>[...new Set([j.leadId,...j.memberIds].filter(Boolean))].map(id=>P.person(id)).filter(Boolean);
  function publicCrew(j){
    // Only roster names are public. Keep the project-label checks for customer
    // details and contact information, including names from legacy imports.
    const customers={jobs:P.state.jobs,people:[]};
    const crew=assigned(j);
    const names=crew.filter(P.isCrewMember).map(person=>{
      const name=person.name.trim();
      return P.lobbyLabelAllowed(name,customers)?name.slice(0,80):'Assigned';
    });
    return crew.length && !names.length ? null : names;
  }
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
    return 'none';
  }
  function heading(j){
    if(P.state.settings.showJobAddresses!==false && j.address.trim())return j.address.trim().slice(0,180);
    return P.lobbyLabelAllowed(j.displayLabel)?j.displayLabel.slice(0,32):'Pool '+Number(j.number);
  }
  // Imports and older checklists can mark a step done without recording a date.
  // Prefer the newest timestamp, using checklist order for missing or tied dates.
  function lastCompleted(j){
    let last,latest=0;
    for(const task of P.visibleTasks(j)){
      if(task.status!=='done')continue;
      const at=Number(task.doneAt)||0;
      if(at>=latest){last=task;latest=at}
    }
    return last;
  }
  function snapshot(){
    const cards=P.state.board.jobIds.map(P.job).filter(j=>j&&!j.archived).map(j=>{
      const {done,total,next,pct}=P.progress(j,true);
      const last=lastCompleted(j);
      const status=!total?'planning':!next?(j.handoverAt?'complete':'handover'):
        next.status==='blocked'?'waiting':next.status==='doing'?'doing':'next';
      return {
        label:heading(j),
        crew:publicCrew(j),
        phase:phaseOf(j,next,total),progress:pct,done,total,status,scene:scene(j),last:activity(last),current:activity(next)
      };
    });
    const timer=LobbyCatalog.pageTimer, seconds=timer.normalize(P.state.settings.lobbyPageSeconds);
    const data={version:1,at:Date.now(),theme:PoolTheme.normalize(P.state.settings.theme),cards};
    if(seconds!==timer.defaultSeconds)data.pageSeconds=seconds;
    return data;
  }
  function publishBoard(){
    if(P.readOnly)return;
    try{localStorage.setItem(P.displayKey,JSON.stringify(snapshot()))}
    catch{P.toast('Lobby refresh failed. Check available browser storage.')}
  }
  function labels(j){
    const {next}=P.progress(j,true);
    const crew=publicCrew(j);
    const options=(list,selected)=>Object.entries(list).map(([k,v])=>`<option value="${k}" ${selected===k?'selected':''}>${e(v)}</option>`).join('');
    const d=P.modal('Lobby labels',`<form class="stack" id="labels">
      <div><b>TV heading</b><p class="sub">${e(heading(j))}</p></div>
      <label class="field">Anonymous project label<input maxlength="32" name="project" required value="${e(j.displayLabel)}"></label>
      <p class="sub">Used when addresses are hidden or missing. Leave customer names, addresses and private details out of this label.</p>
      ${crew?`<div><b>Assigned crew</b><p class="sub">${e(crew.join(' · ')||'Unassigned')}</p></div>`:''}
      <label class="field">Milestone<select name="phase"><option value="">Follow project progress</option>${P.MILESTONES.map(m=>`<option value="${m.id}" ${m.id===j.displayPhase?'selected':''}>${e(m.name)}</option>`).join('')}</select></label>
      <label class="field">Pool illustration<select name="scene">${options(scenes,scene(j))}</select></label>
      ${next?`<label class="field">Activity for “${e(next.title)}”<select name="activity"><option value="">Automatic · ${e(activities[activity({...next,lobbyActivity:''})])}</option>${options(activities,next.lobbyActivity)}</select></label>`:''}
      <p class="sub">The TV shows preset activity names for the latest completed step and current work. Custom step titles and notes stay private.</p>
      </form>`,'<button class="btn ghost" data-close>Cancel</button><button class="btn accent" form="labels">Save labels</button>');
    d.querySelector('form').onsubmit=ev=>{
      ev.preventDefault();
      const v=Object.fromEntries(new FormData(ev.target));
      P.commit('Lobby labels saved',s=>{
        const job=s.jobs.find(x=>x.id===j.id);
        const label=v.project.trim();
        if(!P.lobbyLabelAllowed(label,s))throw Error('Choose an anonymous project label for the lobby.');
        if(s.jobs.some(x=>x.id!==j.id&&x.displayLabel.toLowerCase()===label.toLowerCase()))throw Error('Another project uses this label.');
        Object.assign(job,{displayLabel:label,displayPhase:v.phase,lobbyScene:v.scene});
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
  function stepSignal(j,step,total,previous){
    let {status,reason,t}=step;
    if(!t){
      status=total?'Complete':'Planning';
      reason=total?'All checklist steps complete':'No steps yet';
    }else if(status==='Ready'&&t.status==='doing'){
      status='In progress';
      reason='Work on this step has started.';
    }
    const changed=previous.has(j.id)&&previous.get(j.id)!==status;
    return btn(j.id,'status',status+' · '+reason,'<span aria-hidden="true"><i></i></span>'+e(status),
      'step-signal'+(changed?' changed':''),`data-status="${e(status)}" data-reason="${e(reason)}"`);
  }
  function activeCard(j,index,all,step,previous){
    const {next:t,done,total,pct}=P.progress(j),people=assigned(j).filter(P.isCrewMember);
    const names=people.map(p=>p.name+(p.id===j.leadId?' (lead)':'')).join(', ');
    const others=people.length>2?'+'+(people.length-1)+' more':people[1]?.name;
    const crew=people.length?`<span>${e(people[0].name)}</span>${others?`<span>${e(others)}</span>`:''}`:'Assign crew';
    const phase=t?P.milestone(j,t).name:total?'Ready for handover':'Planning';
    const owner=P.crewMember(t?.ownerId)?.name;
    return `<article class="active-job" draggable="true" data-board-id="${j.id}">
      <div class="job-address">
        ${grip}<div class="grow">${go(j)}<div class="sub">${e(j.client||j.displayLabel)}</div></div>
      </div>
      ${stepSignal(j,step,total,previous)}
      <div class="job-phase">
        <span>${e(phase)}</span>
        <div class="job-progress" title="Office checklist including internal work">
          <span class="job-meter"><i style="width:${pct}%"></i></span>
          <span>${done} of ${total}</span><b>${pct}%</b>
        </div>
      </div>
      <div class="job-action">
        ${e(t?.title||(total?'All steps complete':'No steps yet'))}
        ${t?btn(j.id,'owner',owner?'Assign step · '+owner:'Assign step','<span>'+e(owner||'Assign step')+'</span>'+icon('down'),'step-pick'):''}
      </div>
      <div class="job-crew">
        ${btn(j.id,'assign',names?'Assign crew · '+names:'Assign crew',crew,'crew-pick')}
      </div>
        <details class="card-menu"><summary aria-label="Options for ${e(j.address)}">${icon('dots')}</summary>
          <div>
          ${btn(j.id,'labels','Edit lobby labels',icon('tv')+(P.state.settings.showJobAddresses===false?e(j.displayLabel):'TV display settings'),'tv-name')}
          ${btn(j.id,'up','Move up',icon('up')+' Move up','',index===0?'disabled':'')}
          ${btn(j.id,'down','Move down',icon('down')+' Move down','',index===all.length-1?'disabled':'')}
          ${t?btn(j.id,'done','Complete '+t.title,icon('check')+' Complete step',''):''}
          ${btn(j.id,'remove','Remove from board',icon('close')+' Remove from board','')}</div>
        </details>
    </article>`;
  }
  function reminders(s){
    const W=P.work,rows=[],today=P.ymd(),tomorrow=P.dayOffset(1,today),soon=P.dayOffset(14,today);
    const due=date=>date && date<=tomorrow;
    const deadline=date=>date<today?'Overdue':date===today?'Due today':'Due tomorrow';
    const link=(label,path)=>W.link(label,path,'btn ghost sm');
    // Both views use the same urgency label. Keep extra context for View all.
    const add=(j,title,subtitle,action,type='tasks',urgent='',date='')=>
      rows.push({j,title,subtitle,action,type,urgent,date});
    for(const j of s.jobs){
      if(j.archived)continue;
      const path='cust/'+j.id+'/',job='jobs/'+j.id+'/';
      if(j.partial){
        const {ownerId,date}=j.partial;
        add(j,'Partial handover',(P.crewMember(ownerId,s)?.name||'Unassigned')+' · '+P.date(date),
          link('Follow up',job+'history'),'visits',due(date)&&deadline(date),date);
      }
      const waiting=P.waiting(j,s);
      if(waiting.length){
        const date=P.ymd(new Date(Math.min(...waiting.map(m=>m.at))));
        add(j,'Reply to '+(j.client||j.address),'Waiting since '+P.date(date),link('Reply',path+'msgs'),
          'replies',date<today&&'Reply overdue',date);
      }
      for(const o of s.outbox.filter(o=>o.jobId===j.id&&!j.pauseEmail&&['failed','missing','held'].includes(o.status))){
        const issue={failed:'Retry needed',missing:'Missing email',held:'Check milestone'}[o.status];
        const phase=j.milestones.find(m=>m.id===o.milestoneId)?.name;
        add(j,(phase||'Milestone')+' email','',link('Review',path+'msgs'),'tasks',issue);
      }
      for(const q of s.quotes.filter(q=>q.jobId===j.id&&!q.supersededBy&&q.answeredAt&&(!q.ackAt||q.reviewSchedule)))
        add(j,q.title,q.reviewSchedule?'Approved':q.status==='declined'?'Quote':'Quote '+q.status,link('Review',path+'quo/'+q.id),
          'quotes',q.reviewSchedule?'Review dates':q.status==='declined'?'Declined':'');
      for(const u of s.updates.filter(u=>u.jobId===j.id&&!u.sentAt))
        add(j,'Update from '+(u.by||'the office'),P.date(u.at),link('Review',path+'upd/'+u.id),'updates');
      const steps=W.tasks(j,s);
      for(const t of steps.filter(t=>t.status==='blocked'))
        add(j,t.title,t.reason||'Check with the crew',link('Open job',job+'steps'),'tasks','Blocked');
      const visits=W.visits(j,s).filter(a=>!a.outcome);
      for(const a of visits){
        const imminent=a.date>=today&&a.date<=tomorrow;
        const request=a.changeRequest?'Reschedule request':a.shareRequested?'Sharing requested':a.needsReview?'Review date':'';
        const unassigned=imminent&&!P.crewMember(P.crewFor(a,s),s);
        const conflict=imminent&&!unassigned&&P.conflicts(a,s).length;
        const issue=unassigned?'No crew':conflict?'Crew overlap':request;
        if(!issue)continue;
        const label=unassigned?'Assign':'Review';
        const urgent=imminent||a.changeRequest;
        add(j,a.title,urgent?W.when(a):issue+' · '+W.when(a),W.btn(label,'visit',a.id),request?'visits':'tasks',
          urgent?issue:'',a.date);
      }
      for(const m of W.materials(j,s)){
        const pending=m.status!=='delivered';
        const missed=pending&&m.deliveryDate&&m.deliveryDate<today;
        const late=pending&&m.deliveryDate&&m.needBy&&m.deliveryDate>m.needBy;
        const order=m.status==='order';
        const needed=pending&&m.needBy&&m.needBy<=(order?soon:today);
        const qty=m.qtyPending&&due(m.qtyDue);
        if(!m.qtyPending&&!m.needsReview&&!needed&&!missed&&!late)continue;
        const issue=qty?'Confirm quantity':missed?'Delivery overdue':late?'Delivery late':
          pending&&due(m.needBy)?deadline(m.needBy):'';
        const parts=[m.qtyPending&&(qty?'By ':'Confirm quantity · ')+P.date(m.qtyDue),m.needsReview&&'Review date',
          missed&&'Expected '+P.date(m.deliveryDate),late&&'Delivery after deadline',
          pending&&m.needBy&&(order?'Order by ':'Needed by ')+P.date(m.needBy)];
        add(j,m.name,parts.filter(Boolean).join(' · '),W.btn('Review','material',m.id),'tasks',
          issue,qty?m.qtyDue:missed?m.deliveryDate:m.needBy);
      }
      const pr=P.progress(j,false,s);
      if(!j.partial&&(!pr.total||!pr.next||pr.next.status==='todo'))
        add(j,!pr.total?'No steps yet':!pr.next?'Review handover':'Choose the next step',j.client,link('Open job',job+'steps'));
    }
    return rows.sort((a,b)=>Number(!!b.urgent)-Number(!!a.urgent)||(a.urgent?a.date.localeCompare(b.date):0));
  }
  function summary(title,iconName,count,type){
    return `<button class="metric ${activeFilter===type?'chosen':''}" data-board="filter" data-id="${type}"><span>${icon(iconName)}${title}</span><b>${count}</b></button>`;
  }
  function alertDetail({j,urgent,subtitle},full=false){
    return [urgent&&`<span class="widget-late">${e(urgent)}</span>`,full&&e(subtitle),full?go(j):e(j.address)]
      .filter(Boolean).join(' · ');
  }
  function attentionList(alerts){
    const visible=alerts.filter(a=>!activeFilter||activeFilter===a.type||activeFilter==='tasks'&&a.type==='visits');
    return `<section class="panel" id="attention"><div class="spread"><h2>Needs attention</h2>${activeFilter?btn('','filter','Show all alerts','Show all','office-back'):'<span class="pill">'+alerts.length+'</span>'}</div>
    <div class="office-list">${visible.map(a=>`<div data-w-job="${e(a.j.id)}"><div class="grow"><b>${e(a.title)}</b><div class="sub">${alertDetail(a,true)}</div></div>${a.action}</div>`).join('')||'<p class="empty">All caught up</p>'}</div></section>`;
  }
  function boardStats({week,due,risk}){
    const stats=[
      ['cal','Visits today',week[0].visits.length,week[0].visits.some(v=>!v.j)?'cal/'+week[0].date:'dash/dispatch'],
      ['materials','Materials due',due,'dash/due'],
      ['warn','Blocked or at risk',risk,'dash/risk']
    ];
    return `<section class="board-stats" data-widget="stats" aria-label="Job overview">${stats.map(([ic,name,n,route])=>
      `<button data-go="${route}">${icon(ic)}<span>${name}<b>${n}</b></span></button>`).join('')}</section>`;
  }
  let scheduleDate;
  function dayStops(visits){
    if(!visits.length)return '<p class="empty">No visits scheduled for this day</p>';
    const periods=[
      {label:'Morning',symbol:'sunrise',stops:[]},
      {label:'Afternoon',symbol:'sun',stops:[]},
      {label:'Evening',symbol:'moon',stops:[]}
    ];
    const allDay=[];
    for(const {j,a} of visits){
      const stop=`<button data-board="visit" data-id="${e(a.id)}">
        <time>${e(P.clock(a.time))}</time>
        <span><b>${e(j?j.address:a.title)}</b><small>${j?e(a.title):'Office only'}</small></span>
      </button>`;
      if(!a.time)allDay.push(stop);
      else{
        const hour=Number(a.time.split(':')[0]);
        periods[hour<12?0:hour<17?1:2].stops.push(stop);
      }
    }
    const timed=allDay.length===visits.length?'':periods.map(({label,symbol,stops})=>`
      <div class="day-period">
        <h3>${icon(symbol)}${label}</h3>
        ${stops.join('')||'<p>No visits</p>'}
      </div>`).join('');
    return timed+(allDay.length?`<div class="day-untimed">${allDay.join('')}</div>`:'');
  }
  function schedule(week){
    const selected=week.find(d=>d.date===scheduleDate)||week[0];
    const title=selected===week[0]?"Today's schedule":P.date(selected.date);
    return `<section class="day-schedule" data-widget="schedule">
      <h2>${title} ${icon('cal')}</h2>
      <div class="schedule-week" role="group" aria-label="Next seven days">
        ${week.map(day=>{
          const d=new Date(day.date+'T12:00:00');
          const label=d.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'});
          const count=day.visits.length;
          return `<button data-board="day" data-id="${day.date}" aria-pressed="${day===selected}"
            aria-label="${label}, ${count} ${count===1?'visit':'visits'}" title="${label}">
            ${d.toLocaleDateString('en-US',{weekday:'short'})}<b>${d.getDate()}</b>
            <span>${'<i></i>'.repeat(Math.min(count,3))}</span></button>`;
        }).join('')}
      </div>
      <div class="day-stops">${dayStops(selected.visits)}</div>
      <a class="all-jobs" href="#/cal/${selected.date}">View calendar ${icon('arrow')}</a>
    </section>`;
  }
  function inboxWidget(alerts,replies){
    const rows=alerts.filter(item=>replies?item.type==='replies':item.urgent);
    const title=replies?'Customer replies':'Needs attention';
    return `<section class="board-inbox" data-widget="${replies?'replies':'attention'}" aria-label="${title}">
      <div class="spread">
        <h2>${title} <span>${rows.length}</span></h2>
        <a href="#/${replies?'log/wait':'dash/attention'}" ${replies?'':'data-board="all-alerts"'}>View all ${icon('arrow')}</a>
      </div>
      <div class="inbox-rows">${rows.map(item=>{
        const {j,title,action}=item;
        const detail=replies?e(P.waiting(j).at(-1)?.body||j.address):alertDetail(item);
        return `<div data-w-job="${e(j.id)}"><div><b>${e(replies?j.client||j.address:title)}</b><small>${detail}</small></div>${action}</div>`;
      }).join('')||`<p class="empty">${replies?'All caught up':'No urgent items'}</p>`}</div>
    </section>`;
  }
  const openLobby=(label='Open lobby display')=>`<a class="btn" href="${PoolWorkspace.lobbyURL}" target="_blank" rel="noopener">${label} <span aria-hidden="true">↗</span></a>`;
  const addressControl=()=>`<label class="address-control"><input type="checkbox" data-lobby-addresses
    ${P.state.settings.showJobAddresses!==false?'checked':''} ${P.readOnly?'disabled':''}>Show job addresses</label>`;
  document.addEventListener('change',ev=>{
    if(!ev.target.matches('[data-lobby-addresses]') || P.role!=='admin')return;
    const show=ev.target.checked;
    P.commit(show?'Job addresses shown on TV':'TV now uses anonymous project labels',
      s=>{s.settings.showJobAddresses=show},{render:false});
    for(const field of document.querySelectorAll('[data-lobby-addresses]'))field.checked=P.state.settings.showJobAddresses!==false;
  });
  const castHelp=()=>btn('','cast-help','How to cast',icon('cast')+'<span>How to cast</span>','cast-help');
  // Both previews use the public TV page. Only a separate top-level tab can
  // acknowledge that the lobby is open.
  const lobbyScreen=(thumbnail=false)=>`<div class="screen-wrap">
    <iframe class="${thumbnail?'lobby-thumb':'lobby-frame'}" src="${PoolWorkspace.lobbyURL}" title="Lobby display"
      ${thumbnail?'tabindex="-1" aria-hidden="true" inert':''}></iframe>
    ${thumbnail?btn('','preview','Preview lobby display',icon('eye'),'expand-preview','aria-haspopup="dialog"'):''}
  </div>`;
  function castGuide(fromPreview){
    const back=fromPreview?btn('','preview','Back to preview','Back to preview','btn ghost'):'';
    P.castGuide(addressControl(),back+openLobby('Open TV display'));
  }
  function previewLobby(){
    publishBoard();
    const dlg=P.modal('Lobby preview',lobbyScreen(),
      `<div class="grow">${addressControl()}<p class="sub">Share only the separate lobby tab or window. Keep this preview private.</p></div>${castHelp()}${openLobby()}`);
    dlg.classList.add('preview-window');
  }
  function dashboard(){
    const s=P.state, jobs=s.jobs.filter(j=>!j.archived), chosen=s.board.jobIds.map(P.job), list=jobs.filter(j=>!chosen.includes(j));
    const alerts=reminders(s), count=kind=>alerts.filter(x=>x.type===kind).length;
    const today=new Date(),weekday=today.toLocaleDateString('en-US',{weekday:'long'});
    const date=today.toLocaleDateString('en-US',{month:'long',day:'numeric'});
    const mode=P.route[1];
    if(mode==='attention')return `<div class="board-page attention-page">
      <a href="#/dash">‹ Active jobs</a>
      <div class="metrics">${summary('Needs reply','log',count('replies'),'replies')+summary('Quote decisions','cquo',count('quotes'),'quotes')+summary('Crew updates','cupd',count('updates'),'updates')+summary('Job reminders','clock',count('tasks')+count('visits'),'tasks')}</div>
      ${attentionList(alerts)}</div>`;
    if(mode&&mode!=='board')return P.operations(alerts);
    const dispatch=P.dispatchSummary(alerts);
    // Detect transitions separately from the steady in-progress indicator.
    const previous=new Map(Array.from(document.querySelectorAll('.active-job .step-signal'),
      el=>[el.dataset.id,el.dataset.status]));
    return `<div class="board-page board-home">
      <div class="spread board-heading"><div><h1>Active jobs <span>${chosen.length}</span></h1><p class="date-line"><span>${weekday}, </span>${date}</p></div>
      <div class="row">
        ${btn('','customize','Customize dashboard',icon('settings')+'<span>Customize</span>','btn ghost customize-board')}
        ${btn('','preview','Lobby preview',icon('tv')+' Lobby preview','btn ghost','aria-haspopup="dialog"')}
        ${btn('','new','New job',icon('plus')+' New job','btn')}
      </div></div>
      ${P.widgets.grid({
        stats:()=>boardStats(dispatch),
        active:()=>`<section class="active-area" data-widget="active" data-drop="add" aria-label="Active jobs">
          ${chosen.length?`<div class="active-grid">
            <div class="job-columns" aria-hidden="true"><span>Job</span><span>Step status</span><span>Phase</span><span>Next step</span><span>Crew</span></div>
            ${chosen.map((j,i)=>activeCard(j,i,chosen,dispatch.steps.get(j.id),previous)).join('')}</div>`:`<div class="board-empty">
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
        </section>`,
        schedule:()=>schedule(dispatch.week),
        available:()=>`<section class="pool-rail panel" data-widget="available" data-drop="remove">
          <div class="spread">
            <h2>Available jobs <span>${list.length}</span></h2>
            <label class="pool-search">${icon('search')}<input id="job-search" type="search" aria-label="Search available jobs" value="${e(query)}" placeholder="Find a job or customer"></label>
            <a class="all-jobs" data-go="jobs" href="#/jobs">All jobs ${icon('arrow')}</a>
          </div>
          <div id="available">${list.map(available).join('')}</div>
          <p class="empty" id="no-matches" hidden>${list.length?'No matching jobs':'All open jobs are on the board'}</p>
        </section>`,
        lobby:()=>`<section class="lobby-control" data-widget="lobby">
          <div class="spread"><h2>${icon('tv')} Lobby display</h2><span id="lobbyAck"></span></div>
          <div class="lobby-stage">${lobbyScreen(true)}</div>
          <div class="lobby-actions">
            ${addressControl()}
            ${castHelp()}
            <a href="${PoolWorkspace.lobbyURL}" target="_blank" rel="noopener" aria-label="Open lobby display">Open display ${icon('arrow')}</a>
          </div>
        </section>`,
        attention:()=>inboxWidget(alerts,false),
        replies:()=>inboxWidget(alerts,true)
      },dispatch.records)}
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
      case 'customize':return P.widgets.customize();
      case 'add':return move(id);
      case 'remove':return move(id,null,true);
      case 'up':return move(id,list[index-1]);
      case 'down':return move(id,list[index+2]);
      case 'labels':return labels(j);
      case 'status':return P.modal(target.dataset.status,
        `<h3>${e(j.address)}</h3><p class="signal-note">${e(task?.title||'Checklist')}</p><p>${e(target.dataset.reason)}</p>`,
        `<a class="btn" href="#/jobs/${e(id)}/steps">Open job ${icon('arrow')}</a>`);
      case 'assign':return P.assign(id);
      case 'owner':return P.assign(id,task.id);
      case 'done':return P.changeStatus(id,task.id,'done');
      case 'new':return P.editJob();
      case 'day':
        scheduleDate=id;
        P.render();
        document.querySelector('.schedule-week [aria-pressed=true]')?.focus({preventScroll:true});
        return;
      case 'visit':return P.editAppt(id);
      case 'material':return P.editMaterial(id);
      case 'cast-help':return castGuide(!!target.closest('.preview-window'));
      case 'preview':return previewLobby();
      case 'all-alerts':activeFilter='';return;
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
  Object.assign(P,{dashboard,reminders,publishBoard,previewLobby,afterBoard,publicSnapshot:snapshot});
})();
