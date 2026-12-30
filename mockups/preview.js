// Self-contained design study. All dates and actions are local to this page.
const concepts=['Poolside','Blueprint','Night shift'];
const routes=['poolside','blueprint','night'];
const names={JL:'Jordan Lee',MH:'Marcus Hill',BW:'Ben Walker',IC:'In-house crew',ET:'Elena Torres'};
const jobs=[
  ['740 Maple Fern Way','Delia Fairmont','Courtyard Spa',63,'Decking & finishes','Drop off tile','JL MH'],
  ['2206 Larkspur Hollow','Lena Okafor','Lap Pool',40,'Structure & utilities','Backfill trenches','MH JL'],
  ['913 Quillan Ridge','Gus Albright','Hillside Pool',30,'Structure & utilities','Steel inspection','BW IC'],
  ['482 Bramblewood Court','Rowan Pike','Terrace Pool',60,'Decking & finishes','Confirm gate locations','ET BW'],
  ['163 Windrow Drive','Nina Patel','Garden Plunge',100,'Startup','Pool school and key handoff','ET'],
  ['3509 White Oak Bend','Chris Bennett','Oak Courtyard',17,'Planning','Site plan review','ET'],
  ['86 Heron Point Lane','Maya Brooks','Spillway Repair',25,'Repairs','Remove loose spillway stone','BW']
];
const visits=[
  [0,'9:00 AM',3,'Fence layout walk-through','ET','Meet at the garden path.'],
  [0,'1:30 PM',1,'Backfill trenches','JL','Access from the gravel strip by the garage.'],
  [0,'3:30 PM',4,'Pool school and key handoff','ET','Bring the filter guide and both enclosure keys.'],
  [1,'8:00 AM',0,'Tile drop-off','JL','The driver will call before unloading.'],
  [5,'10:30 AM',1,'Check steel layout','MH',''],
  [5,'2:00 PM',2,'Steel inspection','BW','Meet the inspector by the uphill retaining wall.'],
  [6,'8:30 AM',3,'Set fence posts','BW',''],
  [6,'9:00 AM',0,'Tile and coping install','MH','Start with the spa face and waterline.'],
  [7,'3:00 PM',5,'Review revised patio plan','ET','Walk the new deck outline with Chris.']
];
const links={Dashboard:'layout-dashboard',Jobs:'briefcase-business',Dispatch:'route',Calendar:'calendar-days',Materials:'package',Customers:'users-round',Messages:'messages-square','Lobby display':'monitor',Settings:'settings'};
const app=document.querySelector('#app'), modal=document.querySelector('dialog'), switcher=document.querySelector('#concepts');
let design=0,day=0,active=[0,1,2,3],week=0;
const icon=(n,size=18)=>`<svg width="${size}" height="${size}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${glyphs[n]}</svg>`;
const btn=(action,content,cls='',label='')=>`<button type="button" class="${cls}" data-action="${action}" ${label?'aria-label="'+label+'" title="'+label+'"':''}>${content}</button>`;
const tool=(action,img,label=action,size=19)=>btn(action,icon(img,size),'tool',label);
const avatar=id=>`<span class="avatar ${id}" title="${names[id]||'Cameron Hamilton'}">${id}</span>`;
const team=i=>`<span class="team">${jobs[i][6].split(' ').map(avatar).join('')}</span>`;
const count=n=>`<span class="count">${n}</span>`;
const meter=n=>`<span class="progress"><span style="width:${n}%"></span></span>`;
const date=n=>new Date(2026,11,30+n);
const fmt=(n,weekday='long')=>date(n).toLocaleDateString('en-US',{weekday,month:'long',day:'numeric'});
const logo=()=>btn('Dashboard','<img alt="" src="../assets/patriot-pools-logo.webp"><span>Patriot<small>Pools &amp; Spas</small></span>','logo','Patriot Pools & Spas dashboard');
const navItem=name=>btn(name,icon(links[name],design===2?21:18)+'<span>'+name+'</span>'+(name==='Messages'?'<b>2</b>':name==='Lobby display'?icon('arrow-up-right',14):''),'nav-link '+(name==='Dashboard'?'current':''),name);
const profile=()=>btn('Profile',avatar('CH')+'<span>Cameron H.<small>Office admin</small></span>'+icon('chevrons-up-down',15),'profile','Office profile');
const alerts=()=>btn('Notifications',icon('bell',20)+'<i></i>','tool bell','Notifications');
const newJob=()=>btn('New job',icon('plus',17)+'New job','primary');
const menu=()=>btn('Menu',icon('menu',21),'tool mobile-menu','Menu');
function nav(){
  const items=Object.keys(links);
  if(design===1)return `<header class="mast">${menu()}${logo()}<nav>${items.slice(0,7).map(navItem).join('')}</nav><div class="utilities">${tool('Search','search')}${alerts()}${profile()}</div></header>`;
  return `<aside>${logo()}<nav>${items.slice(0,5).map(navItem).join('')}<hr>${items.slice(5,7).map(navItem).join('')}</nav>
    <div class="lower">${items.slice(7).map(navItem).join('')}<hr>${profile()}</div></aside>`;
}
function bar(){
  const search=btn('Search',icon('search',17)+'<span>Search jobs, customers…</span><kbd>Ctrl K</kbd>','search','Search jobs and customers');
  return `<header class="bar">${menu()}<div class="crumb">${design===2?'<strong>Patriot Pools &amp; Spas</strong>':'Office'}${icon('chevron-right',14)}<b>Dashboard</b></div>${search}${alerts()}</header>`;
}
function hero(){
  return `<section class="hero"><div class="date">${icon('calendar-days',15)}${fmt(0)}</div>
    <h1>Good morning, Cameron</h1><div class="actions">${newJob()}${btn('Dispatch',icon('route',17)+'Dispatch','secondary')}</div></section>`;
}
function metrics(){
  const stats=[['briefcase-business','Active jobs',active.length,'Jobs'],['calendar-days','Visits today',3,'Calendar'],['package','Materials due',3,'Materials'],['circle-alert','Blocked or at risk',2,'Attention']];
  return `<section class="stats box">${stats.map(([ic,name,n,a])=>btn(a,`<span class="tint">${icon(ic,21)}</span><span>${name}<b>${n}</b></span>`,'stat')).join('')}</section>`;
}
function jobRow(i){
  const [addr,customer,,pct,phase,task]=jobs[i];
  return btn('job-'+i,`<span class="addr"><b>${addr}</b><small>${customer}</small></span>
  <span class="phase">${phase}<span>${meter(pct)}<small>${pct}%</small></span></span>
  <span class="next">${task}${i===2?'<small class="warning">Blocked</small>':''}</span>
  ${team(i)}${icon('chevron-right',16)}`,'job-row');
}
const more=(where,text)=>btn(where,text+icon('arrow-right',15),'text-link');
function table(){
  return `<section class="box list"><div class="section-title"><h2>Active jobs</h2>${more('Jobs','All jobs')}</div>
    <div class="columns"><span>Job</span><span>Phase</span><span>Next step</span><span>Crew</span></div>${active.map(jobRow).join('')}</section>`;
}
function agenda(n,full=false){
  const stops=visits.filter(v=>v[0]===n);
  return stops.map(v=>{
    const [,time,i,task,person]=v;
    return btn('job-'+i,`
      <time>${time}</time><span class="marker"></span><span class="stop">
      <b>${full?task:jobs[i][0]}</b><small>${full?icon('map-pin',14)+jobs[i][0]:task}</small>
      ${full?'<span>'+avatar(person)+names[person]+'</span>':''}</span>
      ${full?icon('chevron-right',17):''}`,'visit');
  }).join('')||'<p class="empty">No visits scheduled for this day.</p>';
}
function today(){
  return `<section class="box today"><div class="section-title"><h2>Today's schedule</h2>${tool('Calendar','calendar-days','Open calendar',17)}</div>
    <div class="visits">${agenda(0)}</div>${more('Calendar','View calendar')}</section>`;
}
function card(i){
  const [addr,customer,pool,pct,phase,task]=jobs[i];
  return btn('job-'+i,`<span class="drawing">${poolPlan(i)}<span>${pool}</span></span>
    <span class="card-body"><span class="card-head"><b>${addr}</b>${icon('arrow-up-right',17)}</span><small>${customer}</small>
    <span class="percent">${phase}<b>${pct}%</b></span>${meter(pct)}
    <span class="card-foot"><span>${i===2?'<em>Blocked</em>':'Next'} <b>${task}</b></span>${team(i)}</span></span>`,'box job-card');
}
function available(){
  return `<section class="box available"><div class="section-title"><h2>Available jobs ${count(jobs.length-active.length)}</h2></div>
    ${jobs.map(([addr,c],i)=>active.includes(i)?'':`<div>${btn('job-'+i,'<b>'+addr+'</b><small>'+c+'</small>')}${tool('add-'+i,'plus','Add '+addr+' to active jobs',17)}</div>`).join('')||'<p class="empty">All jobs are on the board.</p>'}
    ${more('Jobs','View all jobs')}</section>`;
}
function blueprint(){
  return `<div class="heading"><h1>Active jobs ${count(active.length)}</h1><div class="actions">${btn('Dispatch',icon('route',17)+'Dispatch','secondary')}${newJob()}</div></div>
    <div class="grid"><div class="cards">${active.map(card).join('')}</div>
    <div class="side">${available()}${today()}${btn('Lobby display',icon('monitor')+'Lobby display'+icon('arrow-up-right',16),'lobby box')}</div></div>`;
}
function weekView(){
  return `<div class="week">${Array.from({length:7},(_,idx)=>{
    const n=week*7+idx-2;
    return btn('day-'+n,date(n).toLocaleDateString('en-US',{weekday:'short'})+'<b>'+date(n).getDate()+'</b><span>'+visits.filter(v=>v[0]===n).map(()=>'<i></i>').join('')+'</span>',day===n?'selected':'',fmt(n));
  }).join('')}</div>`;
}
function calendar(){
  return `<section class="box calendar">
    <div class="section-title"><h2>${date(day).toLocaleDateString('en-US',{month:'long',year:'numeric'})}</h2>
    <div class="actions">${btn('Today','Today','secondary')}${tool('Previous','chevron-left','Previous week',16)}${tool('Next','chevron-right','Next week',16)}</div></div>
    ${weekView()}<div class="day-label">${day===0?'Today':fmt(day,'short')} ${count(visits.filter(v=>v[0]===day).length)}</div>
    <div class="visits">${agenda(day,true)}</div></section>`;
}
function darkBoard(){
  return `<div class="heading"><h1>Dispatch</h1><div class="actions">${btn('Lobby display',icon('monitor',16)+'Lobby display','secondary')}${newJob()}</div></div>
  <div class="grid">${calendar()}<section class="box dark-list"><div class="section-title"><h2>Active jobs ${count(active.length)}</h2>${more('Jobs','All jobs')}</div>
    ${active.map(i=>btn('job-'+i,`<span class="ring" style="--pct:${jobs[i][3]}%"><b>${jobs[i][3]}%</b></span>
      <span class="dark-job"><b>${jobs[i][0]}</b><small>${jobs[i][4]}</small></span>${team(i)}${icon('chevron-right',16)}`,'dark-row')).join('')}
    ${btn('Attention',icon('triangle-alert',17)+'2 jobs need attention'+icon('arrow-right',16),'attention')}</section>
  </div>`;
}
function render(){
  document.body.className=routes[design];
  document.title=concepts[design]+' • Patriot Pools & Spas';
  switcher.innerHTML=concepts.map((name,i)=>`<a href="#${routes[i]}" ${design===i?'aria-current="page"':''}><i></i>${name}</a>`).join('');
  app.innerHTML=nav()+'<div class="workspace">'+(design===1?'':bar())+'<main>'+
    (design===0?hero()+metrics()+'<div class="grid">'+table()+today()+'</div>':design===1?blueprint():darkBoard())+'</main></div>';
}
function route(){
  design=Math.max(0,routes.indexOf(location.hash.slice(1)));
  modal.close(); render(); window.scrollTo(0,0);app.scrollTop=0;
}
window.addEventListener('hashchange',route);
route();




// Panels let the three treatments be compared without opening the live workspace.
function show(title,html){
  modal.innerHTML=`<div class="section-title"><h2 id="panel-title">${title}</h2>${tool('Close','x')}</div><div class="panel">${html}</div>`;
  if(!modal.open) modal.showModal();
  modal.scrollTop=0;
  modal.querySelector('input,button:not([data-action="Close"])')?.focus({preventScroll:true});
}
const row=(action,label,detail='',lead='')=>btn(action,lead+'<span><b>'+label+'</b><small>'+detail+'</small></span>'+icon('chevron-right',16),'panel-row');
const risks=()=>row('job-2','Steel inspection','913 Quillan Ridge · Waiting for county sign-off')+row('job-0','Tile and coping install','740 Maple Fern Way · Tile drop-off pending');
const messages=()=>row('job-3','Rowan Pike','Could we have the second gate swing toward the shed so it clears the roses?')+row('job-5','Chris Bennett','Will the new curve still leave room for two lounge chairs by the steps?');
function jobDetail(i){
  const [addr,c,pool,pct,phase,next,crew]=jobs[i];
  const scheduled=visits.filter(v=>v[2]===i);
  show(addr,`<div class="drawing">${poolPlan(i)}</div><h3>${c}</h3><small>${pool}</small>
  <div class="percent">${phase}<b>${pct}%</b></div>${meter(pct)}
  <h4>Next step</h4>${next}
  ${i===2?'<p class="warning">County inspection moved. Hold concrete until sign-off.</p>':''}
  <h4>Crew</h4><div class="crew">${team(i)} ${crew.split(' ').map(id=>names[id]).join(' &amp; ')}</div>
  ${scheduled.length?'<h4>Scheduled visits</h4>':''}
  ${scheduled.map(([d,time,,title,,note])=>`<div class="summary"><b>${title}</b><small>${fmt(d,'short')} · ${time}</small>${note?'<small>'+note+'</small>':''}</div>`).join('')}
  ${active.includes(i)?btn('remove-'+i,'Move to available jobs','secondary'):btn('add-'+i,icon('plus',16)+'Add to active jobs','primary')}`);
}
function directory(title){
  const contacts=title==='Customers';
  show(title,'<input type="search" placeholder="Search jobs, customers…" aria-label="Search jobs and customers"><div class="matches"></div>');
  const input=modal.querySelector('input');
  function results(){
    const term=input.value.trim().toLowerCase();
    modal.querySelector('.matches').innerHTML=jobs.map(([addr,c,pool,pct],i)=>[addr,c,pool].join(' ').toLowerCase().includes(term)?
      row('job-'+i,contacts?c:addr,contacts?addr:c+' · '+pct+'%'+(active.includes(i)?' · Active':'')):'').join('')||'<p class="empty">No matching jobs</p>';
  }
  input.oninput=results;results();
}
function openCalendar(){
  show('Calendar',calendar());
}
function act(a){
  const [type,...rest]=a.split('-'),id=Number(rest.join('-'));
  if(type==='job')return jobDetail(id);
  if(type==='add'||type==='remove'){
    active=type==='add'?[...new Set([...active,id])]:active.filter(i=>i!==id);
    modal.close(); render(); return;
  }
  if(type==='day'||['Today','Previous','Next'].includes(a)){
    day=type==='day'?id:a==='Today'?0:day+(a==='Next'?7:-7);
    week=Math.floor((day+2)/7);
    if(design===2)render();
    if(modal.open)openCalendar();
    return;
  }
  switch(a){
    case 'Close':modal.close();break;
    case 'Dashboard':day=week=0;route();break;
    case 'Menu':show('Office',Object.keys(links).map(navItem).join('')+profile());break;
    case 'Jobs':case 'Customers':case 'Search':directory(a);break;
    case 'Attention':show('Blocked or at risk',risks());break;
    case 'Messages':show(a,messages());break;
    case 'Notifications':show(a,'<h4>Needs attention</h4>'+risks()+'<h4>Unread messages</h4>'+messages());break;
    case 'Materials':show('Materials due',row('job-0','Glass waterline tile','12 boxes · Triangle Tile Supply')+row('job-0','Travertine coping','96 linear ft · Piedmont Stone Yard')+row('job-3','Black aluminum fence','18 panels and gate · Oakline Fence Supply'));break;
    case 'Calendar':case 'Dispatch':day=week=0;
      if(design===2){modal.close();render();document.querySelector('.calendar').scrollIntoView({block:'nearest'})}
      else openCalendar();break;
    case 'Profile':show('Office',profile()+row('Settings','Appearance',concepts[design],icon('settings'))+row('Lobby display','Lobby display','Preview board',icon('monitor')));break;
    case 'Settings':show('Appearance',concepts.map((name,i)=>row('theme-'+i,name,design===i?'Selected':'',icon(['sun','layout-grid','moon'][i]))).join(''));break;
    case 'Lobby display':show('Lobby display','<div class="lobby-preview">'+active.map(i=>`<div><b>${jobs[i][2]}</b><small>${jobs[i][4]} · ${jobs[i][3]}%</small>${meter(jobs[i][3])}</div>`).join('')+'</div>');break;
    case 'New job':
      show(a,`<form><label>Job address<input name="address" maxlength="48" required pattern=".*\\S.*" placeholder="Street address"></label>
        <label>Customer<input name="customer" maxlength="40" required pattern=".*\\S.*" placeholder="Full name"></label>
        <label>Crew lead<select name="crew">${Object.entries(names).map(([id,name])=>'<option value="'+id+'">'+name+'</option>').join('')}</select></label>
        <small>Preview only. Reload to clear changes.</small><button class="primary">Create job</button></form>`);
      modal.querySelector('form').onsubmit=e=>{
        e.preventDefault();
        const data=new FormData(e.target);
        const clean=k=>{const el=document.createElement('span');el.textContent=data.get(k).trim();return el.innerHTML.replaceAll('"','&quot;')};
        active.unshift(jobs.push([clean('address'),clean('customer'),'New pool',0,'Planning','Site plan review',data.get('crew')])-1);
        modal.close();render();
      };break;
    default:if(type==='theme'){modal.close();location.hash=routes[id]}
  }
}
document.addEventListener('click',e=>{
  const button=e.target.closest('[data-action]');
  if(button)act(button.dataset.action);
  if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close()}
});
document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();directory('Search')}
  if(!modal.open&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&['1','2','3'].includes(e.key))location.hash=routes[Number(e.key)-1];
});
