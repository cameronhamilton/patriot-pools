// Reuse saved entries without keeping a second copy of private records.
// The form's purpose matters: a roster "name" must never suggest a product.
(() => {
  'use strict';
  const P=globalThis.Pools, W=P.work;
  const searches=new Map();
  P.clearSearchHistory=()=>searches.clear();
  const searchKey=field=>JSON.stringify([P.role,P.actor,field.id,field.getAttribute('aria-label'),field.placeholder]);
  const values=(rows,key)=>rows.map(row=>row?.[key]);
  const newest=rows=>rows.slice().reverse();

  function candidates(field){
    const s=P.state, f=field.form, key=field.name;
    if(P.preview || !s) return [];
    if(field.type==='search') return searches.get(searchKey(field)) || [];
    if(!f || !key || P.readOnly) return [];
    const {suggest,cmForm,id,mode='app'}=f.dataset;
    const scope=suggest || cmForm || f.id;
    const admin=W.admin(), worker=W.worker(), customer=P.role==='customer';
    if(admin && key==='memberName')return values(s.people.filter(P.isCrewMember),'name');
    if(scope==='reply' && (admin || (customer && id===P.actor))){
      if(mode==='app'){
        const sender=customer?'client':'office';
        return values(newest(s.dms).filter(m=>m.jobId===id && m.from===sender &&
          !m.updId && !m.quoteId && !m.milestoneId),key);
      }
      if(!admin) return [];
      return values(s.log.filter(m=>m.jobId===id && m.kind===(mode==='sms'?'text':'email') &&
        m.from==='office' && m.replyText),key==='body'?'replyText':key);
    }
    if(customer && scope==='decide'){
      return values(newest(s.quotes).filter(q=>q.jobId===P.actor && q.status==='declined'),'reason');
    }
    if(!admin && !worker) return [];
    if(scope==='post' && W.allowed(P.job(id))){
      return values(newest(s.updates).filter(u=>u.jobId===id && u.authorId===P.actor),key);
    }
    if(scope==='change' || scope==='visit'){
      const appts=newest(s.appts).filter(a=>admin || (W.owns(a,P.job(a.jobId)) && P.committed(a)));
      return values(scope==='visit'?appts:appts.map(a=>a.changeRequest).filter(r=>r?.by===P.actor),key);
    }
    const jobs=s.jobs.filter(W.allowed);
    if(scope==='note') return values(jobs.flatMap(j=>newest(W.visibleNotes(j)))
      .filter(n=>admin || n.by===P.actorName()),key);
    if(scope==='delay') return values(jobs.flatMap(j=>W.tasks(j)).filter(t=>admin || P.mine(t)),key);
    if(!admin) return [];
    switch(scope){
      case 'off-form': return values(f.elements.namedItem('client')?s.contacts:s.people.filter(P.isCrewMember),key);
      case 'prefs': return [s.settings[key],...(s.previousSettings?.[key] || [])];
      case 'labels': return values(jobs,'displayLabel').filter(label=>label && P.lobbyLabelAllowed(label));
      case 'job':
        if(key==='scheduledStart') return jobs.map(j=>W.start(j)?.date);
        return values(['client','email','phone'].includes(key)?s.contacts:jobs,key);
      case 'step': {
        const entries=values(jobs.flatMap(j=>W.tasks(j)),key);
        return key==='title'?entries.concat(s.settings.template.split(/\r?\n/)):entries;
      }
      case 'milestone': return jobs.map(j=>j.milestones[Number(key.slice(5))]?.name);
      case 'material': {
        const historical=jobs.flatMap(j=>(j.closeouts || []).flatMap(c=>c.products));
        return values(newest(s.materials).concat(historical),key);
      }
      case 'closeout': return jobs.flatMap(j=>newest(j.closeouts || [])).map(c=>key==='followDate'?c.partial?.date:c.note);
      case 'publish': return values(newest(s.publications).filter(u=>u.jobId===id),key);
      case 'save-quote': {
        const quotes=newest(s.quotes);
        const line=/^(qty|rate)(\d+)$/.exec(key);
        if(line) return quotes.map(q=>q.estimate?.[line[2]]?.[line[1]]);
        if(key==='amount') return quotes.map(q=>q.cents==null?q.amount:(q.cents/100).toFixed(2));
        return values(quotes,key);
      }
      default: return [];
    }
  }

  const popup=document.createElement('div');
  popup.id='entry-suggestions';
  popup.setAttribute('role','listbox');
  popup.setAttribute('aria-label','Previous entries');
  popup.setAttribute('popover','manual');
  let active, index=-1, applying=false;
  // Job assignment can include new people staged in this dialog. Keep their
  // IDs through selection so two people with the same name stay distinct.
  const crewPickers=new WeakMap();
  P.bindCrewPicker=(field,people,toggle)=>{
    crewPickers.set(field,people);
    field.addEventListener('input',()=>{if(!applying)delete field.dataset.memberId});
    toggle.onmousedown=ev=>ev.preventDefault();
    toggle.onclick=()=>{
      if(active===field)return hide();
      field.focus();
      show(field,true);
    };
  };
  function hide(){
    if(!active) return;
    active.removeAttribute('aria-controls');
    active.removeAttribute('aria-activedescendant');
    if(crewPickers.has(active))active.setAttribute('aria-expanded','false');
    else active.removeAttribute('aria-autocomplete');
    popup.remove();
    popup.replaceChildren();
    active=null;
    index=-1;
  }
  P.hideSuggestions=hide;

  function position(){
    if(!active) return;
    const rect=active.getBoundingClientRect(), view=window.visualViewport;
    const left=view?.offsetLeft||0, top=view?.offsetTop||0;
    const width=view?.width||innerWidth, height=view?.height||innerHeight;
    const above=rect.top-top-10, below=top+height-rect.bottom-10;
    const up=below<180 && above>below;
    const w=Math.min(Math.max(rect.width,190),width-20);
    Object.assign(popup.style,{
      width:w+'px',left:Math.max(left+10,Math.min(rect.left,left+width-w-10))+'px',
      maxHeight:Math.min(238,Math.max(40,up?above:below))+'px'
    });
    popup.style.top=(up?rect.top-5-popup.offsetHeight:rect.bottom+5)+'px';
  }
  function show(field,all=false){
    hide();
    if(field.disabled || field.readOnly || document.activeElement!==field) return;
    const current=field.value.trim().toLowerCase(), query=all?'':current;
    if(!all && !query) return;
    const crew=crewPickers.get(field);
    const seen=new Set([current,'']), matches=[];
    if(crew){
      for(const person of crew){
        if(person.name.toLowerCase().includes(query))matches.push(person);
      }
      matches.sort((a,b)=>a.name.localeCompare(b.name));
    }else for(const value of candidates(field)){
      if(typeof value!=='string' && typeof value!=='number') continue;
      const text=String(value).trim(), lower=text.toLowerCase();
      if(seen.has(lower) || !lower.includes(query) || (field.maxLength>0 && text.length>field.maxLength)) continue;
      seen.add(lower);
      matches.push(text);
    }
    if(!matches.length) return;
    if(!crew)matches.sort((a,b)=>a.toLowerCase().indexOf(query)-b.toLowerCase().indexOf(query));
    active=field;
    if(crew)field.setAttribute('aria-expanded','true');
    matches.slice(0,crew?matches.length:12).forEach((item,i)=>{
      const option=document.createElement('div');
      option.id=popup.id+'-'+i;
      option.setAttribute('role','option');
      option.setAttribute('aria-selected','false');
      option.textContent=crew?item.name:item;
      if(crew)option.dataset.memberId=item.id;
      popup.append(option);
    });
    field.setAttribute('aria-autocomplete','list');
    field.setAttribute('aria-controls',popup.id);
    (field.closest('dialog')||document.body).append(popup);
    popup.showPopover?.();
    popup.scrollTop=0;
    position();
  }
  function accept(option){
    const field=active;
    if(!field || !option) return;
    const value=option.textContent;
    hide();
    applying=true;
    try{
      field.value=value;
      if(option.dataset.memberId)field.dataset.memberId=option.dataset.memberId;
      field.dispatchEvent(new Event('input',{bubbles:true}));
      field.dispatchEvent(new Event('change',{bubbles:true}));
      field.focus({preventScroll:true});
    }finally{ applying=false; }
  }
  const eligible=field=>field.matches('textarea[name],input[name],input[type=search]') &&
    ['text','tel','email','number','date','time','textarea','search'].includes(field.type);
  popup.addEventListener('mousedown',ev=>ev.preventDefault());
  popup.addEventListener('click',ev=>accept(ev.target.closest('[role=option]')));
  document.addEventListener('focusin',({target})=>{
    if(eligible(target)) target.autocomplete='off';
  });
  document.addEventListener('focusout',({target})=>{
    if(target===active) hide();
    if(target.type==='search' && target.value.trim() && !P.preview){
      const key=searchKey(target);
      searches.set(key,[...new Set([target.value.trim(),...(searches.get(key)||[])])].slice(0,8));
    }
  });
  document.addEventListener('input',({target,isComposing})=>{
    if(target.type==='search') return hide();
    if(!applying && !isComposing && eligible(target)) show(target,!target.value&&crewPickers.has(target));
  });
  document.addEventListener('click',({target})=>{
    if(eligible(target) && target.type!=='search' && !target.value) show(target,true);
  });
  document.addEventListener('keydown',ev=>{
    if(ev.isComposing || !eligible(ev.target)) return;
    if(ev.key==='ArrowDown' && (ev.altKey || active!==ev.target && crewPickers.has(ev.target))){
      show(ev.target,true);
    }else if(active!==ev.target) return;
    else if(ev.key==='Escape') hide();
    else if(ev.key==='Enter' && index>=0) accept(popup.children[index]);
    else if(ev.key==='ArrowDown' || ev.key==='ArrowUp'){
      const count=popup.childElementCount;
      popup.children[index]?.setAttribute('aria-selected','false');
      index=ev.key==='ArrowDown'?(index+1)%count:index<=0?count-1:index-1;
      const option=popup.children[index];
      option.setAttribute('aria-selected','true');
      active.setAttribute('aria-activedescendant',option.id);
      option.scrollIntoView({block:'nearest'});
    }else return;
    ev.preventDefault();
    ev.stopPropagation();
  },true);
  // Only scrolling a container of the field can move it away from the popup.
  // The conversation scrolls to the latest message independently of the reply.
  document.addEventListener('scroll',ev=>{ if(active && ev.target.contains(active)) hide(); },true);
  window.addEventListener('resize',position);
  window.visualViewport?.addEventListener('resize',position);
})();
