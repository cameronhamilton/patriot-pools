(() => {
  'use strict';
  const P=globalThis.Pools,e=P.esc;
  const button=(label,action,id='',css='ghost sm')=>`<button type="button" data-office="${action}" data-ref="${id}" class="btn ${css}">${e(label)}</button>`;
  const input=(label,key,value='',type='text',attrs='')=>`<label class="field">${e(label)}<input name="${key}" type="${type}" value="${e(value)}" ${attrs}></label>`;
  function form(title,html,submit,onSave){
    const d=P.modal(title,`<form id="off-form" class="stack">${html}</form>`,`<button type="button" class="btn ghost" data-close>Cancel</button><button class="btn accent" form="off-form">${submit}</button>`);
    const f=d.querySelector('form');
    f.onsubmit=ev=>{ev.preventDefault();onSave(Object.fromEntries(new FormData(f)),f)};
    return f;
  }
  const opt=(k,name,v)=>`<option value="${e(k)}" ${k===v?'selected':''}>${e(name)}</option>`;
  function chooseView(){
    const p=P.state;
    const f=form('View as',`<label class="field">Demo view<select name="role">${Object.entries({admin:'Office',worker:'Crew',customer:'Homeowner'}).map(([k,name])=>opt(k,name,P.role)).join('')}</select></label>
    <label class="field">Crew member<select name="worker">${p.people.filter(P.isCrewMember).map(x=>opt(x.id,x.name,P.actor)).join('')}</select></label>
    <label class="field">Project<select name="customer">${p.jobs.map(x=>opt(x.id,[x.client,x.address].filter(Boolean).join(' · '),P.actor)).join('')}</select></label>
    <p class="sub">This switches your view for this tab. Demo actions update local records. No emails or texts leave the browser.</p>`,'Open view',v=>{
      if(v.role!=='admin'&&!v[v.role])return P.toast('Add a job or crew member first.');
      P.switchView(v.role,v[v.role]||'');
    });
    f.onchange=()=>{for(const key of ['worker','customer'])f.elements[key].parentElement.hidden=key!==f.elements.role.value};
    f.onchange();
  }
  function editPerson(id=''){
    const f=form(id?'Edit crew member':'Add crew member',`${input('Name','name',P.crewMember(id)?.name,'text','required maxlength="80"')}<p class="sub">Assigned names appear on the lobby TV. Leave out contact details.</p>`,'Save',v=>{
      const name=P.cleanMemberName(v.name);
      const duplicate=P.state.people.some(p=>p.id!==id && P.isCrewMember(p) && P.cleanMemberName(p.name).toLowerCase()===name.toLowerCase());
      const field=f.elements.namedItem('name');
      field.setCustomValidity(P.memberNameError(name)||(duplicate?'That name is already in the roster.':''));
      if(!field.reportValidity())return;
      P.commit('Roster saved',s=>{
        if(!id)return P.addMember(s.people,name);
        P.crewMember(id,s).name=name;
        for(const j of s.jobs)for(const t of j.tasks)if(t.ownerId===id)t.who=name;
      },{close:true});
    });
    f.elements.namedItem('name').oninput=ev=>ev.target.setCustomValidity('');
  }
  function assign(id,taskId=''){
    const j=P.job(id);
    if(!j||j.archived||P.role!=='admin')return;
    const task=taskId?j.tasks.find(t=>t.id===taskId):P.progress(j).next;
    if(taskId&&!task)return;
    const list=P.state.people.filter(P.isCrewMember).sort((a,b)=>a.name.localeCompare(b.name));
    const selected=new Set([...j.memberIds,j.leadId].filter(Boolean));
    const previous=j.memberIds.filter(id=>!P.crewMember(id));
    const choice=p=>`<label><input type="checkbox" name="members" value="${e(p.id)}" ${selected.has(p.id)?'checked':''}><span>${e(p.name)}</span></label>`;
    const choices=value=>P.work.options(P.work.memberOptions(value),value);
    const f=form(taskId?'Assign step':'Assign crew',`<div><h3>${e(j.address)}</h3><p class="sub">${e(j.client)}</p></div>
      ${taskId?'':`<div class="crew-roster"><div class="spread"><strong>Crew members</strong><span class="sub" id="crew-count" aria-live="polite"></span></div>
        <div class="form-grid crew-choices">${list.map(choice).join('')}</div>
        ${previous.length?'<label class="sub"><input type="checkbox" name="removeGroups">Remove previous group assignments from this job</label>':''}</div>`}
      ${taskId?'':`<label class="field">Job lead<select name="lead">${choices(j.leadId)}</select></label>`}
      ${task?`<label class="field">Step owner · ${e(task.title)}<select name="owner">${choices(task.ownerId)}</select></label>`:''}
      <div class="crew-entry">${input('Add a crew member','memberName','','text','maxlength="80" placeholder="Enter a name"')}<button type="button" id="addCrew" class="btn ghost" disabled>+ Add</button></div>
      <p class="sub">${taskId?'Linked visits follow the step owner unless separately assigned.':'The lobby TV lists names with the lead first.'}</p>`,'Save assignment',save);
    const {lead,owner,memberName,removeGroups}=f.elements;
    const addButton=f.querySelector('#addCrew');
    const grid=f.querySelector('.crew-choices');
    const boxes=()=>[...f.querySelectorAll('[name=members]')];
    const count=()=>{if(grid)f.querySelector('#crew-count').textContent=boxes().filter(cb=>cb.checked).length+' selected'};
    if(lead){
      grid.onchange=ev=>{
        if(!ev.target.checked && ev.target.value===lead.value)lead.value='';
        count();
      };
      lead.onchange=()=>{
        const box=boxes().find(cb=>cb.value===lead.value);
        if(box)box.checked=true;
        if(removeGroups && previous.includes(lead.value))removeGroups.checked=false;
        count();
      };
      if(removeGroups)removeGroups.onchange=()=>{if(removeGroups.checked && previous.includes(lead.value))lead.value=''};
      count();
    }
    function add(){
      let person;
      try{person=P.addMember(list,memberName.value)}
      catch(err){memberName.setCustomValidity(err.message);memberName.reportValidity();return false}
      for(const field of [lead,owner]){
        if(field && ![...field.options].some(o=>o.value===person.id))field.add(new Option(person.name,person.id));
      }
      if(taskId)owner.value=person.id;
      else{
        if(!boxes().some(cb=>cb.value===person.id))grid.insertAdjacentHTML('afterbegin',choice(person));
        const box=boxes().find(cb=>cb.value===person.id);
        box.checked=true;
        grid.scrollTop=box.closest('label').offsetTop-grid.offsetTop;
        count();
      }
      memberName.value='';
      addButton.disabled=true;
      memberName.focus();
      return true;
    }
    addButton.onclick=add;
    memberName.oninput=()=>{
      memberName.setCustomValidity('');
      addButton.disabled=!memberName.value.trim();
    };
    memberName.onkeydown=ev=>{
      if(ev.key==='Enter'&&!ev.isComposing){ev.preventDefault();if(!addButton.disabled)add()}
    };
    function save(){
      if(memberName.value.trim() && !add())return;
      const ids=new Set(new FormData(f).getAll('members'));
      if(!taskId && !removeGroups?.checked)for(const key of previous)ids.add(key);
      if(lead?.value)ids.add(lead.value);
      const assigned=list.filter(p=>ids.has(p.id)||p.id===owner?.value);
      P.commit('Assignment updated',s=>{
        for(const p of assigned)if(!P.person(p.id))s.people.push(p);
        const job=s.jobs.find(x=>x.id===id);
        if(!taskId){job.memberIds=[...ids];job.leadId=lead.value}
        if(task){
          const t=job.tasks.find(t=>t.id===task.id);
          t.ownerId=owner.value;t.who=s.people.find(x=>x.id===owner.value)?.name||'';
          for(const a of s.appts)if(a.jobId===id&&a.taskId===task.id&&!a.outcome&&(!a.crewId||a.crewId===task.ownerId))a.crewId=t.ownerId;
        }
      },{jobId:id,close:true,undo:true,detail:taskId?task.title:assigned.filter(p=>ids.has(p.id)).map(p=>p.name).join(', ')});
    }
    return f;
  }

  let search='';
  const related=c=>P.state.jobs.filter(j=>j.customerId===c.id);
  function customerRows(){
    const q=search.toLowerCase().trim();
    const rows=P.state.contacts.slice().sort((a,b)=>(a.client||a.address||'').localeCompare(b.client||b.address||''));
    return rows.map(c=>{
      const jobs=related(c), records=jobs.length?jobs:[null];
      return records.map(j=>{
        const name=c.client||c.address||'Unnamed customer',address=j?.address||c.address||'No address';
        if(q&&![name,address,c.email,c.phone].join(' ').toLowerCase().includes(q)&&(!/^\d+$/.test(q)||!String(c.phone||'').replace(/\D/g,'').includes(q)))return '';
        const count=j?P.waiting(j).length:0;
        const path='cust/'+(j?j.id+'/'+(count?'msgs':'over'):'contact/'+c.id);
        return `<a href="#/${path}" data-go="${path}">
          <span class="office-avatar" aria-hidden="true">${e(name.trim().split(/\s+/).slice(0,2).map(n=>n[0]).join(''))}</span>
          <strong>${e(name)}</strong><span class="sub">${e(address)}</span><span class="sub">${e(c.phone||'')}</span>
          <span class="contact-flags">${count?'<span class="pill red">Needs reply</span>':''}<span class="pill">${j?j.archived?'Archived':'Open job':'Contact'}</span></span>
          ${P.icon('chevron')}</a>`;
      }).join('');
    }).join('')||'<p class="empty">No matching customers.</p>';
  }
  function customersPage(){
    const [,id,tab='over']=P.route;
    if(!id)return `<div class="stack"><div class="spread"><h1>Customers</h1>${button('+ New customer','contact','','accent')}</div>
      <div class="contact-filter">${P.icon('search')}<input id="contactSearch" type="search" aria-label="Search customers" placeholder="Name, address, email or phone" value="${e(search)}"></div>
      <div class="panel office-list" id="contactRows">${customerRows()}</div></div>`;
    const j=P.job(id), c=P.contact(j?.customerId||tab);
    if(!c)return '<a href="#/cust">View all customers</a>';
    const jobs=related(c);
    const tabs=[['over','Overview',0],['msgs','Messages',j&&P.waiting(j).length],['upd','Updates',j&&P.state.updates.filter(u=>u.jobId===j.id&&!u.sentAt).length],['quo','Quotes',j&&P.state.quotes.filter(q=>q.jobId===j.id&&q.answeredAt&&!q.ackAt).length]];
    const visit=j&&P.publicSchedule(j)[0];
    const tabsHtml=j?`<nav aria-label="Customer sections" class="office-tabs">${tabs.map(([k,n,count])=>`<a ${k===tab?'aria-current="page"':''} data-go="cust/${id}/${k}" href="#/cust/${id}/${k}">${n}${count?' ('+count+')':''}</a>`).join('')}</nav>`:'';
    const decision=j&&P.state.quotes.filter(q=>q.jobId===id&&q.status==='sent').length;
    const tool=(label,icon,action,ref)=>`<button type="button" class="btn ghost sm" data-office="${action}" data-ref="${ref}" aria-label="${label}" title="${label}">${P.icon(icon)}<span>${label}</span></button>`;
    const head=`<header class="contact-head">
      <div class="spread"><button class="office-back" data-back="cust" aria-label="← Back">${P.icon('arrow')}<span>← Back</span></button>
        <div class="row">${tool('Edit contact','edit','contact',c.id)}${j?tool('Preview project','eye','preview',id):''}</div></div>
      <div class="contact-summary"><h1>${e(c.client||c.address||'Customer')}</h1><p class="sub">${e(j?.address||c.address)}</p></div>
      ${tabsHtml}</header>`;
    if(j&&tab!=='over')return P.customerTab(j,tab,head);
    return `<div class="stack contact-detail">${head}<div class="office-columns contact-overview">
        <section class="panel stack">
          ${j?`<div class="spread"><h2>Project</h2><a data-go="jobs/${id}/steps" href="#/jobs/${id}/steps">Open job →</a></div>
          <div><div class="sub">Next homeowner visit</div><b>${visit?e(visit.title)+' · '+P.date(visit.date)+' · '+P.clock(visit.time):'No visit booked'}</b></div>
          ${decision?`<a href="#/cust/${id}/quo">${decision} awaiting approval</a>`:''}
          <div class="row">${['materials','notes','history'].map(k=>`<a class="btn ghost sm" href="#/jobs/${id}/${k}">${k[0].toUpperCase()+k.slice(1)}</a>`).join('')}</div>`:''}
          <div class="spread contact-jobs"><h3>Jobs for this customer</h3>${button('+ Start a job','start',c.id)}</div>
          ${jobs.map(job=>`<a href="#/cust/${job.id}/over">${e(job.address)} · ${job.archived?'Archived':'Open'}</a>`).join('')}
        </section>
        <section class="panel stack"><h2>Contact</h2>
          ${c.phone?`<a href="tel:${e(c.phone.replace(/[^\d+]/g,''))}">${e(c.phone)}</a>`:'No phone saved'}
          ${c.email?`<a href="mailto:${e(c.email)}">${e(c.email)}</a>`:'No email saved'}
          ${c.notes?`<p>Office notes · ${e(c.notes)}</p>`:''}
          ${j?button('Message customer','message',id,'accent'):''}
          ${P.state.contacts.length>1?button('Merge duplicate contacts','merge',c.id):''}
        </section></div></div>`;
  }
  function editContact(id){
    const c=P.contact(id)||{};
    form(id?'Edit contact':'New customer',`${input('Customer name','client',c.client,'text','required')}${input('Address','address',c.address)}
      <div class="form-grid">${input('Mobile phone','phone',c.phone,'tel')}${input('Email','email',c.email,'email')}</div>
      <label class="field">Office notes<textarea name="notes">${e(c.notes)}</textarea></label>
      ${id?'':'<p class="sub">Save the contact first. Start a job when the project is ready.</p>'}`,'Save contact',v=>{
      if(!v.client.trim())return P.toast('Enter a customer name.');
      const cid=id||P.uid();
      if(P.commit('Contact saved',s=>{
        if(id)Object.assign(s.contacts.find(c=>c.id===id),v);
        else s.contacts.push({id:cid,...v});
        for(const j of s.jobs.filter(x=>x.customerId===cid))sync(j,v);
      },{close:true})&&!id)P.go('cust/contact/'+cid);
    });
  }
  function sync(j,c){Object.assign(j,{client:c.client,phone:c.phone,email:c.email})}
  function merge(id){
    const c=P.contact(id);
    const f=form('Review contact merge',`<div>Keep <b>${e(c.client)}</b> · ${e(c.email||c.phone||c.address)}</div><label class="field">Move jobs from<select name="from" required><option value="">Select duplicate</option>${P.state.contacts.filter(x=>x.id!==id).map(x=>opt(x.id,[x.client,x.address,x.email].join(' · '))).join('')}</select></label>
      <div id="mergeList" class="sub"></div><p>Uses the kept contact’s details, filling any blanks. Each job retains its own address, messages and files.</p>`,'Confirm merge',v=>{
      P.commit('Contacts merged',s=>{
        const target=s.contacts.find(x=>x.id===id),source=s.contacts.find(x=>x.id===v.from);
        for(const k of ['client','phone','email','address'])target[k]||=source[k];
        target.notes=[target.notes,source.notes].filter(Boolean).join('\n');
        for(const j of s.jobs.filter(j=>[id,v.from].includes(j.customerId))){j.customerId=id;sync(j,target)}
        s.contacts=s.contacts.filter(x=>x.id!==v.from);
      },{undo:true,close:true});
    });
    f.onchange=()=>{f.querySelector('#mergeList').textContent=related({id:f.elements.from.value}).map(j=>j.address).join(' · ')||'No jobs'};
  }
  function settingsPage(){
    const s=P.state.settings;
    const roster=P.state.people.filter(P.isCrewMember);
    return `<div class="stack settings-page"><div class="spread"><h1>Settings</h1>${button('Switch demo view','view')}</div>
      <section class="panel appearance" aria-labelledby="theme-name">
        <span class="appearance-icon">${P.icon('moon')}</span>
        <div class="theme-copy"><h2 id="theme-name">Dark mode</h2>
          <p id="theme-help" class="sub">Applies to office, crew and homeowner views. The TV display always uses a dark background.</p></div>
        <button type="button" id="theme-switch" role="switch" aria-checked="${s.theme==='dark'}" aria-labelledby="theme-name" aria-describedby="theme-help"><span></span></button>
        <button type="button" class="btn ghost sm" data-board="preview">${P.icon('tv')} Preview lobby display</button>
      </section>
      <div class="office-columns">
      <form class="panel stack" id="prefs"><h2>Company</h2>
        <div class="company-name">${input('Business name','company',P.companyName(s),'text','required maxlength="60"')}
          <label class="field">Brand color<input type="color" name="accent" value="${e(s.accent)}"></label></div>
        <div class="form-grid">${input('Office phone','phone',s.phone,'tel')}${input('Reply-to email','replyTo',s.replyTo,'email')}</div>
        <div class="form-grid">${input('Sender name','senderName',s.senderName)}${input('Sign-off','signoff',s.signoff)}</div>
        <label class="job-pref"><input type="checkbox" name="autoNext" ${s.autoNext?'checked':''}> Suggest the next step after completion</label>
        <label class="job-pref"><input type="checkbox" name="showCrew" ${s.showCrew?'checked':''}> Show assigned crew names on customer steps and progress updates</label>
        <details class="job-facts"><summary>Default steps for new jobs</summary>
        <label class="field">New job checklist · one step per line<textarea name="template" rows="8">${e(s.template)}</textarea></label>
        <p class="sub">New jobs group steps by milestone. Edit the suggested milestone on any step.</p></details>
        <button class="btn accent">Save settings</button>
      </form>
      <div class="stack">
      <details class="panel people-panel"><summary>Crew members · ${roster.length}</summary><div class="row">${button('+ Add crew member','person')}</div><div class="office-list">${roster.map(p=>`<div><b class="grow">${e(p.name)}</b>${button('Edit','person',p.id)}</div>`).join('')}</div></details>
        ${P.dataPanel()}
        <div class="panel spread"><span class="sub">Version ${VERSION}</span>${button('Check for updates','version')}</div>
      </div></div></div>`;
  }
  document.addEventListener('input',ev=>{if(ev.target.id==='contactSearch'){search=ev.target.value;document.getElementById('contactRows').innerHTML=customerRows()}});
  document.addEventListener('submit',ev=>{
    if(ev.target.id!=='prefs'||P.role!=='admin')return;
    ev.preventDefault();const values=Object.fromEntries(new FormData(ev.target));
    P.commit('Settings saved',s=>{
      const previous=s.previousSettings ||= {};
      for(const key of ['company','phone','replyTo','senderName','signoff','template']){
        const old=s.settings[key];
        if(old && old!==values[key]) previous[key]=[...new Set([old,...(previous[key]||[])])].slice(0,5);
      }
      Object.assign(s.settings,values,{autoNext:!!values.autoNext,showCrew:!!values.showCrew});
    });
  });
  document.addEventListener('click',ev=>{
    if(ev.target.closest('#theme-switch,[data-theme-toggle]')&&P.role==='admin'){
      // The rest of the Settings form may contain unsaved company edits.
      P.commit('Appearance saved',s=>{s.settings.theme=s.settings.theme==='dark'?'light':'dark'}, {render:false,quiet:true});
      return;
    }
    const el=ev.target.closest('[data-office]');
    if(!el||P.role!=='admin')return;
    const id=el.dataset.ref;
    const actions={view:chooseView,version:()=>P.checkUpdate(true),person:()=>editPerson(id),contact:()=>editContact(id),merge:()=>merge(id),
      start:()=>P.editJob('',id),preview:()=>P.switchView('customer',id,true),message:()=>P.go('cust/'+id+'/msgs')};
    actions[el.dataset.office]?.();
  });
  Object.assign(P,{assign,customersPage,settingsPage,chooseView});
})();
