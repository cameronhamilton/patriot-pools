(() => {
  'use strict';
  const P=globalThis.Pools, e=P.esc, icon=(name)=>P.icon(name);
  let dragId='';
  const crewLabel=j=>j.crewAlias || P.crewOf(j)[0]?.alias || 'Crew being scheduled';
  // Visitors see "Jordan L." for a person and the full name of a crew or subcontractor.
  const publicName=p=>{
    const words=p.name.trim().split(/\s+/);
    return (p.type==='person'&&words.length>1?words[0]+' '+words.at(-1)[0].toUpperCase()+'.':p.name.trim()).slice(0,28);
  };
  // A crew label typed for this job replaces the names.
  const team=j=>P.state.settings.lobbyNames===false||j.crewAlias?[]:P.crewOf(j).map(publicName);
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
      const alias=crewLabel(j),names=team(j);
      const {done,total,next,pct}=P.progress(j,true);
      const last=P.visibleTasks(j).filter(t=>t.status==='done'&&t.doneAt).sort((a,b)=>b.doneAt-a.doneAt)[0];
      const status=!total?'planning':!next?(j.handoverAt?'complete':'handover'):
        next.status==='blocked'?'waiting':next.status==='doing'?'doing':'next';
      return {
        label:P.lobbyLabelAllowed(j.displayLabel)?j.displayLabel.slice(0,32):'Pool '+Number(j.number),
        crew:P.lobbyLabelAllowed(alias)?alias.slice(0,26):'Assigned',
        phase:phaseOf(j,next,total),progress:pct,done,total,status,scene:scene(j),
        team:names.slice(0,3),extra:Math.max(0,names.length-3),last:activity(last),current:activity(next)
      };
    });
    return {version:1,at:Date.now(),theme:PoolTheme.normalize(P.state.settings.theme),cards};
  }
  function publishBoard(){
    if(P.readOnly)return;
    const text=JSON.stringify(snapshot());
    P.castBoard?.(text);
    try{localStorage.setItem(P.displayKey,text)}
    catch{P.toast('Lobby refresh failed. Check available browser storage.')}
  }
  function labels(j){
    const {next}=P.progress(j,true);
    const options=(list,selected)=>Object.entries(list).map(([k,v])=>`<option value="${k}" ${selected===k?'selected':''}>${e(v)}</option>`).join('');
    const d=P.modal('What the TV shows',`<form class="stack" id="labels">
      <p class="sub">Visitors can read this. Leave out customer names, addresses and private instructions.</p>
      <label class="field">Project label<input maxlength="32" name="project" required value="${e(j.displayLabel)}"></label>
      <label class="field">Pool illustration<select name="scene"><option value="">Automatic</option>${options(scenes,j.lobbyScene)}</select></label>
      <label class="field">Crew label · replaces the crew names for this job<input maxlength="26" name="crew" value="${e(j.crewAlias)}" placeholder="${e(team(j).join(', ')||crewLabel(j))}"></label>
      <label class="field">Milestone<select name="phase"><option value="">Follow project progress</option>${P.MILESTONES.map(m=>`<option value="${m.id}" ${m.id===j.displayPhase?'selected':''}>${e(m.name)}</option>`).join('')}</select></label>
      ${next?`<label class="field">Activity for “${e(next.title)}”<select name="activity"><option value="">Automatic · ${e(activities[activity({...next,lobbyActivity:''})])}</option>${options(activities,next.lobbyActivity)}</select></label>`:''}
      <p class="sub">The TV shows preset activity names for the latest completed step and current work. Custom step titles and notes stay private.</p>
      </form>`,'<button class="btn ghost" data-close>Cancel</button><button class="btn accent" form="labels">Save</button>');
    d.querySelector('form').onsubmit=ev=>{
      ev.preventDefault();
      const v=Object.fromEntries(new FormData(ev.target));
      P.commit('TV details saved',s=>{
        const job=s.jobs.find(x=>x.id===j.id);
        const label=v.project.trim(),crew=v.crew.trim();
        if(!P.lobbyLabelAllowed(label,s)||crew&&!P.lobbyLabelAllowed(crew,s))throw Error('Choose anonymous labels for the lobby.');
        if(s.jobs.some(x=>x.id!==j.id&&x.displayLabel.toLowerCase()===label.toLowerCase()))throw Error('Another project uses this label.');
        Object.assign(job,{displayLabel:label,crewAlias:crew,displayPhase:v.phase,lobbyScene:v.scene});
        if(next)job.tasks.find(t=>t.id===next.id).lobbyActivity=v.activity;
      },{close:true,jobId:j.id});
    };
  }
  const btn=(id,act,title,inner,css='icon-btn',extra='')=>`<button type="button" class="${css}" data-board="${act}" data-id="${id}" aria-label="${e(title)}" title="${e(title)}" ${extra}>${inner}</button>`;
  const link=j=>`<a data-go="jobs/${j.id}/steps" href="#/jobs/${j.id}/steps" class="board-link" draggable="false">${e(j.address)}</a>`;
  function shownRow(j,index,all){
    const label=j.address;
    return `<article class="active-job" draggable="true" data-board-id="${j.id}">
      <span class="grip" aria-hidden="true"></span>
      <div class="grow">${link(j)}<div class="sub">Shown as “${e(j.displayLabel)}” · ${e(team(j).join(', ')||crewLabel(j))}</div></div>
      <div class="tv-actions">
        ${btn(j.id,'labels','Edit what the TV shows for '+label,'Edit','btn ghost sm')}
        ${btn(j.id,'up','Move '+label+' up',icon('up'),'icon-btn',index===0?'disabled':'')}
        ${btn(j.id,'down','Move '+label+' down',icon('down'),'icon-btn',index===all.length-1?'disabled':'')}
        ${btn(j.id,'remove','Take '+label+' off the TV',icon('close'))}
      </div></article>`;
  }
  const hiddenRow=j=>`<div class="available-job" data-board-id="${j.id}" draggable="true">
      <span class="grip" aria-hidden="true"></span><div class="grow">${link(j)}<div class="sub">${e(j.client||j.displayLabel)}</div></div>
      ${btn(j.id,'add','Show '+j.address+' on the TV',icon('plus')+' Add','btn ghost sm')}</div>`;
  function tvPage(){
    const s=P.state, shown=s.board.jobIds.map(P.job), rest=s.jobs.filter(j=>!j.archived&&!shown.includes(j));
    return `<div class="tv-page">
      <div class="spread"><div><h1>Lobby TV</h1><p id="lobbyAck" class="sub" role="status"></p></div>
        <div class="row"><a class="btn ghost" href="lobby.html" target="_blank" rel="noopener">Open in a tab</a>
        <button type="button" class="btn accent" data-board="cast">${icon('tv')} <span id="castLabel">Cast to TV</span></button></div></div>
      <div class="tv-grid">
        <div class="stack">
          <section class="panel" data-drop="add" aria-label="Jobs on the TV"><h2>On the TV <span class="sub">${shown.length}</span></h2>
            ${shown.map(shownRow).join('')||'<p class="empty board-empty">Nothing on the TV yet. Add a job below.</p>'}</section>
          ${rest.length?`<section class="panel" data-drop="remove" aria-label="Jobs not on the TV"><h2>Not shown <span class="sub">${rest.length}</span></h2>${rest.map(hiddenRow).join('')}</section>`:''}
        </div>
        <section class="panel tv-preview" aria-label="Preview">${frame}
          <label class="tv-names"><input type="checkbox" id="lobbyNames" ${s.settings.lobbyNames===false?'':'checked'}>
            <span><b>Show crew names</b><small class="sub">First name and last initial. When off, the TV shows labels such as “Crew A”.</small></span></label>
          <p class="sub">Customer names and addresses never appear on the TV. Keep this office tab open while casting.</p>
        </section>
      </div></div>`;
  }
  const frame='<div class="screen-wrap"><iframe class="lobby-frame" src="lobby.html" title="Lobby display"></iframe></div>';
  function fitFrame(wrap){
    const fit=new ResizeObserver(()=>{wrap.firstElementChild.style.transform='scale('+wrap.clientWidth/1280+')'});
    fit.observe(wrap);
    return fit;
  }
  let fitted;
  function afterBoard(){
    fitted?.disconnect();
    P.castStatus?.();
    const wrap=document.querySelector('.tv-preview .screen-wrap');
    if(wrap)fitted=fitFrame(wrap);
  }
  function move(id,before,remove=false){
    const exists=P.state.board.jobIds.includes(id);
    if(P.commit(remove?'Taken off the lobby TV':exists?'Order updated':'Added to the lobby TV',s=>P.moveJob(s,id,before,remove),{undo:true})){
      document.querySelector(`[data-board-id="${id}"] [data-board="${remove?'add':'labels'}"]`)?.focus({preventScroll:true});
    }
  }
  document.addEventListener('change',ev=>{
    if(ev.target.id!=='lobbyNames'||P.role!=='admin')return;
    const on=ev.target.checked;
    if(!P.commit(on?'Crew names shown on the TV':'Crew names hidden on the TV',s=>{s.settings.lobbyNames=on}))ev.target.checked=!on;
  });
  document.addEventListener('click',ev=>{
    const target=ev.target.closest('[data-board]');
    if(!target||P.role!=='admin')return;
    const {id,board:action}=target.dataset;
    const list=P.state.board.jobIds, index=list.indexOf(id);
    const j=P.job(id);
    switch(action){
      case 'add':return move(id);
      case 'remove':return move(id,null,true);
      case 'up':return move(id,list[index-1]);
      case 'down':return move(id,list[index+2]);
      case 'labels':return labels(j);
      case 'cast':return P.cast();
      case 'preview':{
        publishBoard();
        const dlg=P.modal('Lobby preview',frame,'<a class="btn" href="#/tv" data-go="tv">Manage the lobby TV</a>');
        dlg.classList.add('preview-window');
        const fit=fitFrame(dlg.querySelector('.screen-wrap'));
        dlg.addEventListener('close',()=>fit.disconnect(),{once:true});
        break;
      }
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
    const after=ev.clientY>box.y+box.height/2;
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
  Object.assign(P,{tvPage,publishBoard,afterBoard,publicSnapshot:snapshot});
})();
