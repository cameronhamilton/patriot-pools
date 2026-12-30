(() => {
  'use strict';
  const P=globalThis.Pools;
  const portal=new URLSearchParams(location.search).get('c');
  const views={
    admin:{dash:'Dashboard',jobs:'Jobs',cal:'Calendar',materials:'Materials',cust:'Customers',crew:'Crew members',log:'Messages',settings:'Settings'},
    worker:{today:'Today',jobs:'My jobs',cal:'Calendar'},
    customer:{home:'Project',cupd:'Updates',cmsg:'Messages',cquo:'Quotes'}
  };
  const home=()=>Object.keys(views[P.role])[0];
  function session() {
    let stored;
    try { stored=JSON.parse(sessionStorage.getItem('pp.view')); }catch{}
    if(portal!==null)return {role:'customer',actor:portal,preview:false};
    if(stored?.role==='worker'&&P.person(stored.actor) || stored?.role==='customer'&&P.job(stored.actor))return stored;
    return {role:'admin',actor:'',preview:false};
  }
  function switchView(role,actor='',preview=false,route='') {
    if(portal!==null)return;
    const info={role,actor,preview};
    if(preview) info.returnTo=P.route.join('/');
    Object.assign(P,info);
    sessionStorage.setItem('pp.view',JSON.stringify(info));
    P.close();
    P.dismissToast();
    history.replaceState({depth:0},'','#/'+(route||home()));
    navigate();
  }
  function readRoute() {
    const route=location.hash.replace(/^#\/?/,'').split('/');
    if(!Object.hasOwn(views[P.role],route[0]))return [home()];
    return route;
  }
  function navigate() {
    P.close();
    P.route=readRoute();
    P.render();
    const state=history.state;
    const focused=state?.focus && document.getElementById(state.focus);
    if(focused) focused.focus({preventScroll:true});
    window.scrollTo(0,state?.y||0);
  }
  function go(route,replace=false) {
    const current=history.state||{depth:0};
    const hash='#/'+route.replace(/^#?\//,'');
    if(location.hash===hash)replace=true;
    if(!replace)history.replaceState({...current,y:scrollY,focus:document.activeElement?.id},'');
    history[replace?'replaceState':'pushState']({depth:(current.depth||0)+(replace?0:1)},'',hash);
    navigate();
  }
  function back(fallback) {
    if(history.state?.depth>0)history.back();
    else go(fallback||home(),true);
  }
  function openDemo() {
    const url=new URL(location.href);
    const screen=url.searchParams.get('demo');
    if(portal!==null||!['homeowner','dashboard','job','dispatch','crew'].includes(screen))return false;
    // Consume the shortcut once so reloads keep subsequent view changes.
    url.searchParams.delete('demo');
    history.replaceState(null,'',url);
    if(screen==='dashboard'||screen==='dispatch'){
      switchView('admin','',false,screen==='dispatch'?'dash/dispatch':'dash');
    }else{
      const {jobId,crewId}=P.sampleTour(P.state);
      if(screen==='homeowner'&&jobId)switchView('customer',jobId);
      else if(screen==='job'&&jobId)switchView('admin','',false,'jobs/'+jobId+'/steps/dates');
      else if(screen==='crew'&&crewId)switchView('worker',crewId);
      else{
        navigate();
        P.toast('This sample is unavailable in this browser. Use Switch view to choose a different example.');
      }
    }
    return true;
  }
  function startNavigation() {
    Object.assign(P,session());
    history.scrollRestoration='manual';
    window.addEventListener('popstate',navigate);
    window.addEventListener('hashchange',()=>{
      if(readRoute().join('/')!==P.route.join('/'))navigate();
    });
    document.addEventListener('click',event=>{
      if(event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)return;
      const el=event.target.closest('[data-go],[data-close],[data-back],a[href^="#/"]');
      if(!el)return;
      event.preventDefault();
      if(el.hasAttribute('data-close'))P.close();
      else if(el.hasAttribute('data-back'))back(el.dataset.back);
      else go(el.dataset.go??el.getAttribute('href').slice(2));
    });
    if(!openDemo())navigate();
  }
  Object.assign(P,{views,portal,startNavigation,go,back,switchView});
})();
