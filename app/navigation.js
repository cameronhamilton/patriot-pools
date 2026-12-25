(() => {
  'use strict';
  const P=globalThis.Pools;
  const portal=new URLSearchParams(location.search).get('c');
  const views={
    admin:{jobs:'Jobs',cal:'Calendar',log:'Messages',tv:'Lobby TV',materials:'Materials',cust:'Customers',settings:'Settings'},
    worker:{today:'Today',jobs:'My jobs',cal:'Calendar'},
    customer:{home:'Project',cupd:'Updates',cmsg:'Messages',cquo:'Quotes'}
  };
  // The remaining office pages sit under More.
  const primary=['jobs','cal','log','tv'];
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
    let route=location.hash.replace(/^#\/?/,'').split('/');
    // Bookmarks from before the dashboard was folded into Jobs and Calendar.
    if(P.role==='admin'&&route[0]==='dash')route=!route[1]||route[1]==='board'?['jobs']:['dispatch','day','week'].includes(route[1])?['cal',...route.slice(1)]:['jobs','attention'];
    if(P.role==='admin'&&route[0]==='cal'&&['risk','gaps','due','review'].includes(route[1]))route=['jobs','attention'];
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
    navigate();
  }
  Object.assign(P,{views,primary,portal,startNavigation,go,back,switchView});
})();
