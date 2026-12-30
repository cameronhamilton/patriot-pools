(() => {
  'use strict';
  const P=globalThis.Pools, e=P.esc;
  const page=document.getElementById('page'), chrome=document.getElementById('chrome');
  const dialog=document.getElementById('dialog'), alert=document.getElementById('toast');
  const mark='<img class="brand-logo" src="assets/patriot-pools-logo.webp" width="128" height="127" alt="Patriot Pools &amp; Spas"><span class="brand-name" aria-hidden="true"><b>Patriot</b><small>Pools &amp; Spas</small></span>';
  const icons={
    sidebar:'M3 4h18v16H3zM9 4v16M15 9l-3 3 3 3',
    chevron:'M9 6l6 6-6 6',
    edit:'M4 16l12-12a2.8 2.8 0 0 1 4 4L8 20l-5 1 1-5zm10-10 4 4',
    eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
    sun:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
    route:'M8 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M21 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M8 6h9a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h9',
    dots:'M5 12h.2M12 12h.2M19 12h.2',
    bell:'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4zM10 20q2 2 4 0',
    materials:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7 5l9 5',
    warn:'M12 3 2 21h20L12 3ZM12 9v5M12 17v.1',
    moon:'M20.7 13.6A9 9 0 0 1 10.4 3.3a9 9 0 1 0 10.3 10.3ZM17 3v5M14.5 5.5h5M21 9v2M20 10h2',
    dash:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    jobs:'M3 7h18v13H3zM9 7V4h6v3M3 12h18M10 12v2h4v-2',
    cust:'M14 19v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M11.5 7A3.5 3.5 0 114.5 7a3.5 3.5 0 017 0M16 4a3 3 0 010 6M17 13q5 0 5 6',
    crew:'M3 15v-1a9 9 0 0 1 6-8.5M21 15v-1a9 9 0 0 0-6-8.5M9 11V4h6v7M2 15h20v4H2z',
    cal:'M4 5h16v16H4zM8 3v4M16 3v4M4 10h16M8 14h3M14 14h2M8 17h2',
    log:'M21 12a9 9 0 01-13 8l-5 1 1-5A9 9 0 1121 12zM8 10h8M8 14h5',
    settings:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 11-4 0 2 2 0 014 0M17 17a2 2 0 11-4 0 2 2 0 014 0',
    home:'M3 11l9-8 9 8v10H3zM10 21v-7h4v7',
    cupd:'M3 3h18v18H3zM3 17l6-6 5 5 3-3 4 4M16 8h.1',
    cquo:'M5 3h10l4 4v14H5zM9 11h6M9 15h6',
    tv:'M2 4h20v13H2zM8 21h8M12 17v4',
    cast:'M3 8V5h18v14h-6M3 11a8 8 0 0 1 8 8M3 15a4 4 0 0 1 4 4M3 19h.1',
    airplay:'M6 16H3V4h18v12h-3M12 14l-5 6h10z',
    cable:'M6 7h12v5l-3 3H9l-3-3zM9 7V3m6 4V3M12 15v6',
    help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2c-1 1-2 1-2 3M12 17h.1',
    plus:'M5 12h14M12 5v14', search:'M18 10a8 8 0 11-16 0 8 8 0 0116 0M16 16l6 6',
    arrow:'M4 12h16M14 6l6 6-6 6',menu:'M4 6h16M4 12h16M4 18h16',
    rowBelow:'M12 3v10m-4-4 4 4 4-4M3 17h18v4H3Z',
    sunrise:'M2 17h20M5 21h14M6 17a6 6 0 0 1 12 0M12 3v5m-3-2 3-3 3 3M3 10l2 2m16-2-2 2',
    up:'M6 14l6-6 6 6',down:'M6 10l6 6 6-6', close:'M6 6l12 12M6 18L18 6',
    check:'M4 13l5 5L20 6',pin:'M4 10a8 8 0 1116 0q0 4-8 12Q4 14 4 10M15 10a3 3 0 11-6 0 3 3 0 016 0',
    clock:'M21 12a9 9 0 11-18 0 9 9 0 0118 0M12 7v5l4 2'
  };
  icons.today=icons.clock;
  function icon(name) {
    return `<svg class="sym" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" aria-hidden="true"><path d="${icons[name]||icons.check}"/></svg>`;
  }
  let timer, damaged=false, outdated=false;
  function dismissToast(){
    clearTimeout(timer);
    alert.replaceChildren();
    alert.hidden=true;
  }
  function toast(text,callback,label='Undo',ms=5500) {
    clearTimeout(timer);
    alert.textContent=text;
    if(callback){
      const btn=document.createElement('button');
      btn.type='button';btn.textContent=label;
      btn.onclick=()=>{alert.hidden=true; callback()};
      alert.append(btn);
    }
    (dialog.open?dialog:document.body).append(alert);
    alert.hidden=false;
    timer=setTimeout(()=>alert.hidden=true,ms);
  }
  function close(){
    P.hideSuggestions?.();
    if(dialog.contains(alert))document.body.append(alert);
    if(dialog.open)dialog.close();
    chrome.querySelector('[data-more]')?.setAttribute('aria-expanded','false');
    dialog.replaceChildren();
    dialog.className='';
    if(outdated)refreshRecords();
  }
  function modal(title,html,footer=''){
    close();
    dialog.innerHTML=`<header class="dlg-top"><h2 id="dialog-title">${e(title)}</h2><button class="icon-btn" data-close aria-label="Close">${icon('close')}</button></header><div class="dlg-main">${html}</div>${footer?`<footer class="dlg-actions">${footer}</footer>`:''}`;
    dialog.showModal();
    dialog.scrollTop=0;
    P.hydrate(dialog);
    return dialog;
  }
  dialog.addEventListener('cancel',ev=>{ev.preventDefault();close()});
  dialog.onclick=ev=>{
    if(ev.target!==dialog)return;
    const rect=dialog.getBoundingClientRect();
    if(ev.clientY<rect.top || (dialog.classList.contains('office-more-sheet') &&
      (ev.clientX<rect.left || ev.clientX>rect.right)))close();
  };
  function commit(label,mutate,opts={}){
    if(outdated){toast('This form is out of date. Close it and reopen the latest record.');return false}
    if(P.preview||damaged||!canWrite()) {toast('This view is read-only.');return false}
    const old=P.state, next=structuredClone(old);
    try{
      if(opts.jobId && !P.canJob(P.job(opts.jobId)))throw Error('This job is unavailable.');
      mutate(next);
      if(!P.confirmBookings(old,next))return false;
      if(opts.jobId && !opts.quiet) {
        const j=next.jobs.find(x=>x.id===opts.jobId);
        j?.history.push({id:P.uid(),at:Date.now(),actor:P.actorName(),label:label+(opts.detail?' · '+opts.detail:'')});
      }
      next.board.jobIds=next.board.jobIds.filter(id=>next.jobs.some(j=>j.id===id&&!j.archived));
      P.persist(next,old.revision);
    }catch(err){
      toast(err.message||'Could not save this change.');
      return false;
    }
    P.state=next;
    if(opts.close)close();
    P.publishBoard();
    if(opts.render!==false)render();else header();
    if(!opts.quiet)toast(label,opts.undo?()=>{
      if(P.state.revision!==next.revision)return toast('The record has changed. Review it before making corrections.');
      commit('Change undone',s=>Object.assign(s,structuredClone(old)));
    }:null,'Undo',opts.undo?9000:4000);
    return true;
  }
  function replaceData(next){
    if(P.role!=='admin'||P.preview||outdated||!canWrite())return false;
    try{if(damaged)P.restoreDamaged(next);else P.persist(next,P.state.revision)}
    catch(err){toast(err.message);return false}
    P.clearSearchHistory?.();
    P.state=next;damaged=false;
    P.publishBoard();
    close();
    if(!P.route){location.reload();return true}
    P.go('settings',true);
    return true;
  }
  const sidebarKey=PoolWorkspace.key('pp.office.sidebar');
  const phone=matchMedia('(max-width:900px)');
  const moreLinks=['dash/dispatch','materials','cust','crew','settings'];
  function officeSection(){
    const [key,sub]=P.route;
    return key==='dash'&&sub&&!['board','attention'].includes(sub)?'dash/dispatch':key;
  }
  function showMore(){
    const current=officeSection();
    const links=moreLinks.map(key=>{
      const dispatch=key==='dash/dispatch';
      return `<a href="#/${key}" data-go="${key}" ${key===current?'aria-current="page"':''}>
        ${icon(dispatch?'route':key)}<span>${dispatch?'Dispatch':P.views.admin[key]}</span>${icon('chevron')}
      </a>`;
    });
    const sheet=modal('More',`<nav aria-label="More office pages">${links.join('')}</nav>`);
    sheet.classList.add('office-more-sheet');
    chrome.querySelector('[data-more]').setAttribute('aria-expanded','true');
  }
  let compact=false;
  try{compact=localStorage.getItem(sidebarKey)==='compact'}catch{}
  function setSidebar(){
    const button=chrome.querySelector('[data-sidebar]');
    if(!button)return;
    document.body.classList.toggle('compact-office',compact);
    button.setAttribute('aria-expanded',String(!compact));
    button.title=compact?'Expand sidebar':'Collapse sidebar';
    button.setAttribute('aria-label',button.title);
  }
  function officeChrome(brand,menu,switcher){
    const {theme}=P.state.settings;
    const dark=theme==='dark', mode=dark?'Use light mode':'Use dark mode';
    const alerts=P.reminders(P.state).length;
    const [key,sub]=P.route;
    const section=key==='dash'&&sub&&sub!=='board'?
      sub==='attention'?'Needs attention':'Dispatch':P.views.admin[key];
    return `<div class="office-rail" id="office-rail">${brand}${menu}</div>
      <div class="office-bar">
        <button class="bar-tool" data-sidebar aria-controls="office-rail">${icon('sidebar')}</button>
        <div class="office-path">Office ${icon('chevron')} <b>${e(section)}</b></div>
        <button class="office-search" data-find aria-label="Search jobs and customers">${icon('search')}<span>Search jobs, customers…</span><kbd>Ctrl K</kbd></button>
        <button class="bar-tool" data-theme-toggle title="${mode}" aria-label="${mode}" ${P.readOnly?'disabled':''}>${icon(dark?'sun':'moon')}</button>
        <a class="bar-tool alert-link" href="#/dash/attention" aria-label="Needs attention · ${alerts}" title="Needs attention">${icon('bell')}${alerts?`<b>${alerts}</b>`:''}</a>
        ${switcher}
      </div>`;
  }
  function findJobs(){
    const d=modal('Search jobs and customers',`<input type="search" autofocus aria-label="Search jobs and customers" placeholder="Address, customer or job number" autocomplete="off">
      <div class="office-list" id="job-results"></div>`);
    const field=d.querySelector('input'), results=d.querySelector('#job-results');
    function update(){
      const q=field.value.trim().toLowerCase();
      const matches=P.state.jobs.filter(j=>!j.archived&&(!q||P.work.searchText(j).includes(q)));
      results.innerHTML=matches.map(j=>`<a href="#/jobs/${e(j.id)}/steps"><span class="grow"><b>${e(j.address)}</b><br><small class="sub">${e(j.client)} · #${e(j.number)}</small></span>${icon('chevron')}</a>`).join('')||'<p class="empty">No matching open jobs</p>';
    }
    field.oninput=update;
    field.onkeydown=ev=>{
      if(ev.key!=='Enter'||ev.isComposing)return;
      ev.preventDefault();
      results.querySelector('a')?.click();
    };
    update();
  }
  chrome.addEventListener('click',ev=>{
    if(ev.target.closest('[data-more]'))showMore();
    if(ev.target.closest('[data-sidebar]')){
      compact=!compact;
      setSidebar();
      try{localStorage.setItem(sidebarKey,compact?'compact':'expanded')}catch{}
    }
    if(ev.target.closest('[data-find]'))findJobs();
  });
  document.addEventListener('keydown',ev=>{
    if((ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==='k'&&!dialog.open&&chrome.querySelector('[data-find]')){
      ev.preventDefault();
      findJobs();
    }
  });
  function header(){
    const company=P.companyName(P.state.settings);
    const color=P.state.settings.accent;
    PoolTheme.apply(P.state.settings.theme);
    const toggle=document.getElementById('theme-switch');
    if(toggle){
      toggle.setAttribute('aria-checked',String(P.state.settings.theme==='dark'));
      toggle.disabled=!!P.readOnly;
    }
    document.documentElement.style.setProperty('--company-color',/^#[\da-f]{6}$/i.test(color)?color:P.defaults.accent);
    const patriot=/^Patriot Pools( & Spas)?$/i.test(company);
    document.title=patriot?'Patriot Pools & Spas':company;
    const nav=P.views[P.role], badges=P.badges?.()||{};
    const current=P.route[0];
    const brand=`<a class="wordmark" data-go="${Object.keys(nav)[0]}" href="#/${Object.keys(nav)[0]}">${patriot?mark:'<span class="custom-name">'+e(company)+'</span>'}</a>`;
    const actor=P.actorName();
    const switcher=P.portal!==null?'':P.preview?'<button class="btn ghost sm" data-session="return">Return to office</button>':
      `<button type="button" class="view-as" data-session="switch" aria-haspopup="dialog" aria-controls="dialog" aria-label="Switch view" title="Switch view · ${e(actor)}">
        <span class="user-dot" aria-hidden="true">${e(actor.slice(0,1))}</span>
        <span class="view-label"><span>${e(actor)}</span><small>Switch view</small></span>
        <svg class="sym" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true"><path d="M4 8h16l-4-4M20 16H4l4 4"/></svg>
      </button>`;
    const office=P.role==='admin';
    const mobile=office&&phone.matches;
    const active=office?officeSection():current==='cupd'?'home':current;
    const more=mobile?`<button type="button" data-more aria-haspopup="dialog" aria-controls="dialog" aria-expanded="${dialog.classList.contains('office-more-sheet')}"
      ${moreLinks.includes(active)?'aria-current="page"':''}>${icon('dots')}<span>More</span></button>`:'';
    const menu=`<nav aria-label="Main navigation">${Object.entries(nav).map(([key,title])=>{
      if(mobile&&moreLinks.includes(key))return '';
      if(office&&key==='crew')title='Crew';
      const shortcut=office&&!mobile&&key==='jobs'?`<button class="dispatch-link" data-go="dash/dispatch" title="Dispatch" ${active==='dash/dispatch'?'aria-current="page"':''}>${icon('route')}<span>Dispatch</span></button>`:'';
      return shortcut+`<a data-go="${key}" title="${title}" href="#/${key}" ${active===key?'aria-current="page"':''}>${icon(key)}<span>${title}</span>${badges[key]?`<b>${badges[key]}</b>`:''}</a>`;
    }).join('')}${more}</nav>`;
    const restoreFocus=chrome.querySelector('[data-theme-toggle]')===document.activeElement;
    chrome.innerHTML=office?officeChrome(brand,menu,switcher):brand+menu+switcher;
    if(office)setSidebar();
    if(restoreFocus)chrome.querySelector('[data-theme-toggle]')?.focus({preventScroll:true});
    const notice=document.getElementById('notice');
    notice.innerHTML=P.preview?'Preview only · No decisions or read receipts will be saved.':P.readOnly?'This tab is read-only. <button data-session="take">Edit in this tab</button>':'';
  }
  function render(){
    P.hideSuggestions?.();
    if(damaged)return;
    document.body.dataset.persona=P.role;
    const [key]=P.route;
    document.body.dataset.page=key;
    if(P.role==='customer'&&!P.job(P.actor)){
      chrome.innerHTML='<div class="wordmark">'+mark+'</div>';
      document.getElementById('notice').replaceChildren();
      page.innerHTML='<section class="panel empty"><h1>Project unavailable</h1><p>This demo link only works in the browser holding the project. Contact the office for help.</p></section>';
      return;
    }
    const pages={dash:P.dashboard,materials:()=>P.operations([]),jobs:P.jobsPage,cust:P.customersPage,crew:P.crewPage,cal:P.calendarPage,log:P.inboxPage,settings:P.settingsPage,today:P.todayPage};
    page.innerHTML=P.role==='customer'?P.portalPage(P.job(P.actor)):pages[key]();
    header();
    P.hydrate(page);
    P.afterWork?.();
    P.afterComms?.();
    P.afterBoard?.();
  }
  // A single editing lease prevents stale whole-snapshot writes. Portal and office
  // tabs may explicitly transfer editing. No customer records travel over this key.
  const tab=P.uid(),leaseKey=PoolWorkspace.key('pp.editor');
  function editor(){
    try{return JSON.parse(localStorage.getItem(leaseKey))}catch{return null}
  }
  function own(force=false) {
    const lease=editor();
    P.readOnly=!!(lease&&lease.id!==tab&&Date.now()-lease.at<45000&&!force);
    if(!P.readOnly)localStorage.setItem(leaseKey,JSON.stringify({id:tab,at:Date.now()}));
  }
  function canWrite(){
    if(P.readOnly)return false;
    try{
      if(editor()?.id!==tab)own();
      if(P.readOnly&&P.route)header();
      return !P.readOnly;
    }catch{ return false }
  }
  function takeOver() {
    if(P.preview || damaged)return;
    own(true);
    outdated=false;
    close();refreshRecords();
  }
  function refreshRecords(){
    try{
      P.state=P.load({readOnly:true});
      outdated=false;
      dismissToast();
      if(P.role==='worker'&&!P.person(P.actor))P.switchView('admin');
      else render();
      if(!P.readOnly&&P.portal===null)P.publishBoard();
    }catch{outdated=true;toast('Could not load the latest records. Reload this tab.')}
  }
  function heartbeat(ev){
    if(damaged||!P.state||P.portal!==null&&!P.job(P.actor))return;
    try {
      const last=P.readOnly, resuming=ev?.persisted||editor()?.id!==tab;
      own();
      if(last!==P.readOnly)header();
      if(P.readOnly)return;
      if(resuming){
        const revision=JSON.parse(localStorage.getItem(P.KEY))?.revision;
        if(revision!==P.state.revision)outdated=true;
      }
      if(outdated&&dialog.open)return;
      if(outdated||last)refreshRecords();
      else P.publishBoard();
    }catch{}
  }
  function onData(ev) {
    if(damaged||!P.route||P.portal!==null&&!P.job(P.actor)&&ev.key!==P.KEY)return;
    if(ev.key===leaseKey){
      const before=P.readOnly;
      // Another tab can already have claimed a released lease by the time its event arrives.
      P.readOnly=editor()?.id!==tab;
      if(before!==P.readOnly)header();
    }
    if(ev.key!==P.KEY||!ev.newValue)return;
    if(dialog.open) {
      outdated=true;
      toast('This record changed in another tab. Reopen the form to update it.');
      return;
    }
    refreshRecords();
  }
  let lastCheck=0;
  async function checkUpdate(manual=false){
    if(location.protocol==='file:'){if(manual)location.reload();return}
    if(!manual && Date.now()-lastCheck<300000)return;
    lastCheck=Date.now();
    try{
      const r=await fetch(location.href.split(/[?#]/)[0],{cache:'no-store'});
      if(!r.ok)throw Error();
      const v=((await r.text()).match(/const VERSION = '([^']+)'/)||[])[1];
      if(v && v!==VERSION)toast('A newer version is available.',()=>location.reload(),'Reload',15000);
      else if(manual)toast('You have the latest version.');
    }catch{if(manual)toast('Could not check for updates.')}
  }
  Object.assign(P,{toast,dismissToast,modal,close,commit,replaceData,render,header,icon,checkUpdate});
  document.addEventListener('click',ev=>{
    const action=ev.target.closest('[data-session]')?.dataset.session;
    if(action==='switch')P.chooseView();
    if(action==='take')takeOver();
    if(action==='return')P.switchView('admin','',false,P.returnTo||'cust');
  });
  P.role='admin';
  try{
    P.state=P.load({readOnly:P.portal!==null});
  }catch(err){
    damaged=true;
    page.innerHTML=`<section class="panel stack"><h1>Unable to open this workspace</h1><p>${e(err.message)}</p>${P.portal===null?P.dataPanel(true):''}</section>`;
    return;
  }
  // Acquire the lease before the first render can acknowledge a notice.
  try{if(P.portal===null||P.job(P.portal))own()}catch{P.readOnly=true}
  P.startNavigation();
  phone.addEventListener('change',()=>{
    if(P.role!=='admin')return;
    if(dialog.classList.contains('office-more-sheet'))close();
    header();
  });
  window.addEventListener('storage',onData);
  window.addEventListener('pagehide',()=>{
    if(editor()?.id===tab)localStorage.removeItem(leaseKey);
  });
  window.addEventListener('pageshow',heartbeat);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){heartbeat();checkUpdate()}});
  heartbeat();
  setInterval(heartbeat,12000);
  checkUpdate();
})();
