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
    <label class="field">Crew member<select name="worker">${p.people.map(x=>opt(x.id,x.name,P.actor)).join('')}</select></label>
    <label class="field">Project<select name="customer">${p.jobs.map(x=>opt(x.id,[x.client,x.address].filter(Boolean).join(' · '),P.actor)).join('')}</select></label>
    <p class="sub">This switches your view for this tab. Demo actions update local records. No emails or texts leave the browser.</p>`,'Open view',v=>{
      if(v.role!=='admin'&&!v[v.role])return P.toast('Add a job or crew member first.');
      P.switchView(v.role,v[v.role]||'');
    });
    f.onchange=()=>{for(const key of ['worker','customer'])f.elements[key].parentElement.hidden=key!==f.elements.role.value};
    f.onchange();
  }
  function editPerson(id='',callback){
    const x=P.person(id)||{};
    form(id?'Edit crew member':'Add to roster',`${input('Name','name',x.name,'text','required maxlength="80"')}<label class="field">Type<select name="type">${[['person','Individual'],['crew','Crew'],['subcontractor','Subcontractor']].map(([k,n])=>opt(k,n,x.type)).join('')}</select></label>${input('Lobby TV label','alias',x.alias||'Crew '+(P.state.people.length+1),'text','maxlength="26" required')}<p class="sub">Shown on the lobby TV when crew names are turned off. Use something generic such as Crew A.</p>`,'Save',v=>{
      const name=v.name.trim(), alias=v.alias.trim();
      if(!name||!P.lobbyLabelAllowed(alias)||alias.toLowerCase()===name.toLowerCase())return P.toast('Use a separate public alias without names or contact information.');
      if(P.state.people.some(p=>p.id!==id && p.name.toLowerCase()===name.toLowerCase()))return P.toast('That name is already in the roster.');
      const nextId=id||P.uid();
      if(P.commit('Roster saved',s=>{
        if(id)Object.assign(s.people.find(p=>p.id===id),{name,type:v.type,alias});
        else s.people.push({id:nextId,name,alias,type:v.type});
        for(const j of s.jobs)for(const t of j.tasks)if(t.ownerId===nextId)t.who=name;
      },{close:true}))callback?.(nextId);
    });
  }
  // Tick people to add them. The first one ticked leads until another lead is chosen.
  function crewPicker(ids=[],lead=''){
    return `<fieldset class="crew-picker"><legend>Crew</legend>${P.state.people.map(p=>`<div>
      <label><input type="checkbox" name="members" value="${e(p.id)}" ${ids.includes(p.id)?'checked':''}> ${e(p.name)}</label>
      <label class="lead-pick"><input type="radio" name="lead" value="${e(p.id)}" aria-label="${e(p.name)} leads" ${p.id===lead?'checked':''}> Lead</label></div>`).join('')}</fieldset>`;
  }
  function wireCrew(form){
    const members=[...form.querySelectorAll('[name=members]')],leads=[...form.querySelectorAll('[name=lead]')];
    const sync=()=>{
      leads.forEach((r,i)=>{r.parentElement.hidden=!members[i].checked;if(!members[i].checked)r.checked=false});
      if(!leads.some(r=>r.checked)){const i=members.findIndex(m=>m.checked);if(i>=0)leads[i].checked=true}
    };
    members.forEach(m=>m.addEventListener('change',sync));
    sync();
  }
  const readCrew=form=>{const data=new FormData(form);return {ids:data.getAll('members'),lead:data.get('lead')||''}};
  // The lead has every open step not given to someone else, so a new lead takes over the old lead's steps.
  // Steps held by someone leaving the job go to the lead too. Visits that followed a step's owner still do.
  function setCrew(s,job,{ids,lead}){
    const removed=[job.leadId,...job.memberIds].filter(id=>id&&!ids.includes(id)), name=s.people.find(p=>p.id===lead)?.name||'';
    const moves=id=>!id||removed.includes(id)||lead!==job.leadId&&id===job.leadId, visits=s.appts.filter(a=>a.jobId===job.id&&!a.outcome);
    for(const t of job.tasks)if(t.status!=='done'&&moves(t.ownerId)){
      for(const a of visits)if(a.taskId===t.id&&a.crewId&&a.crewId===t.ownerId)a.crewId=lead;
      t.ownerId=lead;t.who=name;
    }
    for(const a of visits)if(removed.includes(a.crewId))a.crewId=lead;
    job.memberIds=ids;job.leadId=lead;
  }
  function assign(id,taskId='',initial){
    const j=P.job(id);
    if(!j||j.archived||P.role!=='admin')return;
    const task=taskId&&j.tasks.find(t=>t.id===taskId);
    const place=`<div><h3>${e(j.address)}</h3><p class="sub">${e(task?task.title:j.client)}</p></div>`;
    const add='<button type="button" id="addCrew" class="office-back">+ Add a person or crew</button>';
    let f;
    if(task)f=form('Assign step',`${place}<label class="field">Assigned to<select name="owner">${opt('','Unassigned',initial?.owner??task.ownerId)}${P.state.people.map(p=>opt(p.id,p.name,initial?.owner??task.ownerId)).join('')}</select></label>
      ${add}<p class="sub">Visits for this step follow its owner.</p>`,'Save',v=>P.commit('Step assigned',s=>{
        const t=s.jobs.find(x=>x.id===id).tasks.find(t=>t.id===task.id);
        for(const a of s.appts)if(a.jobId===id&&a.taskId===t.id&&!a.outcome&&(!a.crewId||a.crewId===t.ownerId))a.crewId=v.owner;
        t.ownerId=v.owner;t.who=s.people.find(x=>x.id===v.owner)?.name||'';
      },{jobId:id,close:true,undo:true,detail:task.title}));
    else{
      f=form('Assign crew',`${place}${crewPicker(initial?.ids||[...new Set([j.leadId,...j.memberIds].filter(Boolean))],initial?.lead??j.leadId)}
        ${add}<p class="sub">The lead has every open step you haven’t given to someone else. To give one away, select its owner on the job.</p>`,'Save',(_,form)=>{
          const crew=readCrew(form);
          P.commit('Crew updated',s=>setCrew(s,s.jobs.find(x=>x.id===id),crew),{jobId:id,close:true,undo:true,detail:crew.ids.map(x=>P.person(x).name).join(', ')});
        });
      wireCrew(f);
    }
    f.querySelector('#addCrew').onclick=()=>{
      const crew=task?null:readCrew(f);
      editPerson('',added=>assign(id,taskId,task?{owner:added}:{ids:[...crew.ids,added],lead:crew.lead||added}));
    };
  }
  function customerPanel(j){
    const c=P.contact(j.customerId),waiting=P.waiting(j).length,updates=P.state.updates.filter(u=>u.jobId===j.id&&!u.sentAt).length;
    const quotes=P.state.quotes.filter(q=>q.jobId===j.id),answered=quotes.filter(q=>q.answeredAt&&!q.ackAt).length,sent=quotes.filter(q=>q.status==='sent').length;
    const row=(title,note,tab,urgent)=>`<a href="#/cust/${j.id}/${tab}" data-go="cust/${j.id}/${tab}"><div class="grow"><strong>${title}</strong><div class="sub">${note}</div></div>${urgent?`<span class="pill red">${urgent} to review</span>`:''}${P.icon('arrow')}</a>`;
    return `<section class="panel stack"><div class="spread"><div><h2>${e(c?.client||j.client||'Customer')}</h2>
      <p class="row">${c?.phone?`<a href="tel:${e(c.phone.replace(/[^\d+]/g,''))}">${e(c.phone)}</a>`:''}${c?.email?`<a href="mailto:${e(c.email)}">${e(c.email)}</a>`:''}</p></div>
      ${button('See what the homeowner sees','preview',j.id)}</div>
      <div class="office-list">${row('Messages',waiting?'Waiting for a reply':'All answered','msgs',waiting)}${row('Updates','Photos and notes shared with the homeowner','upd',updates)}
      ${row('Quotes',sent?sent+' waiting for the homeowner':quotes.length?quotes.length+' on file':'None yet','quo',answered)}${row('Contact details','Notes and other jobs','over')}</div></section>`;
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
        return `<a href="#/${path}" data-go="${path}"><span class="office-avatar">${e(name.split(/\s+/).slice(0,2).map(n=>n[0]).join(''))}</span><div class="grow"><strong>${e(name)}</strong><div class="sub">${e(address)}${c.phone?' · '+e(c.phone):''}</div></div>
          ${count?'<span class="pill red">Needs reply</span>':''}<span class="pill">${j?j.archived?'Closed':'Open job':'Contact'}</span>${P.icon('arrow')}</a>`;
      }).join('');
    }).join('')||'<p class="empty">No matching customers.</p>';
  }
  function customersPage(){
    const [,id,tab='over']=P.route;
    if(!id)return `<div class="stack"><div class="spread"><h1>Customers</h1>${button('+ New customer','contact','','accent')}</div>
      <section class="panel stack"><input id="contactSearch" type="search" aria-label="Search customers" placeholder="Search name, address, email or phone" value="${e(search)}"><div class="office-list" id="contactRows">${customerRows()}</div></section></div>`;
    const j=P.job(id), c=P.contact(j?.customerId||tab);
    if(!c)return '<a href="#/cust">View all customers</a>';
    const jobs=related(c);
    const tabs=[['over','Overview',0],['msgs','Messages',j&&P.waiting(j).length],['upd','Updates',j&&P.state.updates.filter(u=>u.jobId===j.id&&!u.sentAt).length],['quo','Quotes',j&&P.state.quotes.filter(q=>q.jobId===j.id&&q.answeredAt&&!q.ackAt).length]];
    const visit=j&&P.publicSchedule(j)[0];
    const tabsHtml=j?`<div class="office-tabs">${tabs.map(([k,n,count])=>`<a class="${k===tab?'on':''}" data-go="cust/${id}/${k}" href="#/cust/${id}/${k}">${n}${count?' ('+count+')':''}</a>`).join('')}</div>`:'';
    const decision=j&&P.state.quotes.filter(q=>q.jobId===id&&q.status==='sent').length;
    return `<div class="stack"><button class="btn ghost sm office-back" data-back="cust">← Back</button><section class="panel stack">
      <div class="spread contact-summary"><div class="grow"><h1>${e(c.client||c.address||'Customer')}</h1><p class="sub">${e(j?.address||c.address)}</p></div>
      <div class="row">${button('Edit contact','contact',c.id)}${j?button('Preview project','preview',id):''}</div></div>${tabsHtml}</section>
      ${j&&tab!=='over'?P.customerTab(j,tab):`<div class="office-columns">
        <section class="panel stack">
          ${j?`<div class="spread"><h2>Project</h2><a data-go="jobs/${id}/steps" href="#/jobs/${id}/steps">Open job →</a></div>
          <div><div class="sub">Next homeowner visit</div><b>${visit?e(visit.title)+' · '+P.date(visit.date)+' · '+P.clock(visit.time):'No visit booked'}</b></div>
          ${decision?`<a href="#/cust/${id}/quo">${decision} awaiting approval</a>`:''}
          <div class="row">${['materials','notes','history'].map(k=>`<a class="btn ghost sm" href="#/jobs/${id}/${k}">${k[0].toUpperCase()+k.slice(1)}</a>`).join('')}</div>`:''}
          <div class="spread"><h3>Jobs for this customer</h3>${button('+ Start a job','start',c.id)}</div>
          ${jobs.map(job=>`<a href="#/cust/${job.id}/over">${e(job.address)} · ${job.archived?'Closed':'Open'}</a>`).join('')}
        </section>
        <section class="panel stack"><h2>Contact</h2>
          ${c.phone?`<a href="tel:${e(c.phone.replace(/[^\d+]/g,''))}">${e(c.phone)}</a>`:'No phone saved'}
          ${c.email?`<a href="mailto:${e(c.email)}">${e(c.email)}</a>`:'No email saved'}
          ${c.notes?`<p>Office notes · ${e(c.notes)}</p>`:''}
          ${j?button('Message customer','message',id,'accent'):''}
          ${P.state.contacts.length>1?button('Merge duplicate contacts','merge',c.id):''}
        </section></div>`}</div>`;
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
    return `<div class="stack"><div class="spread"><h1>Settings</h1>${button('Switch demo view','view')}</div>
      <section class="panel appearance" aria-labelledby="theme-name">
        <span class="appearance-icon">${P.icon('moon')}</span>
        <div class="theme-copy"><h2 id="theme-name">Dark mode</h2>
          <p id="theme-help" class="sub">Applies immediately to the office, crew, homeowner and lobby TV views.</p></div>
        <button type="button" id="theme-switch" role="switch" aria-checked="${s.theme==='dark'}" aria-labelledby="theme-name" aria-describedby="theme-help"><span></span></button>
        <button type="button" class="btn ghost sm" data-board="preview">${P.icon('tv')} Preview lobby display</button>
      </section>
      <div class="office-columns">
      <form class="panel stack" id="prefs"><h2>Company</h2>
        ${input('Business name','company',P.companyName(s),'text','required maxlength="60"')}
        <div class="form-grid">${input('Office phone','phone',s.phone,'tel')}${input('Reply-to email','replyTo',s.replyTo,'email')}</div>
        ${input('Sender name','senderName',s.senderName)}${input('Sign-off','signoff',s.signoff)}
        <label class="row">Brand color <input type="color" name="accent" value="${e(s.accent)}"></label>
        <label><input type="checkbox" name="autoNext" ${s.autoNext?'checked':''}> Suggest the next step after completion</label>
        <label><input type="checkbox" name="showCrew" ${s.showCrew?'checked':''}> Show assigned crew names on customer steps and progress updates</label>
        <details class="job-facts"><summary>Default steps for new jobs</summary>
        <label class="field">New job checklist · one step per line<textarea name="template" rows="8">${e(s.template)}</textarea></label>
        <p class="sub">New jobs group steps by milestone. Edit the suggested milestone on any step.</p></details>
        <button class="btn accent">Save settings</button>
      </form>
      <div class="stack">
        <details class="panel people-panel"><summary>People & crews · ${P.state.people.length}</summary><div class="row">${button('+ Add','person')}</div><div class="office-list">${P.state.people.map(p=>`<div><div class="grow"><b>${e(p.name)}</b><div class="sub">${e(p.type)} · ${e(p.alias)}</div></div>${button('Edit','person',p.id)}</div>`).join('')}</div></details>
        ${P.dataPanel()}
        <div class="panel spread"><span class="sub">Version ${VERSION}</span>${button('Check for updates','version')}</div>
      </div></div></div>`;
  }
  document.addEventListener('input',ev=>{if(ev.target.id==='contactSearch'){search=ev.target.value;document.getElementById('contactRows').innerHTML=customerRows()}});
  document.addEventListener('submit',ev=>{
    if(ev.target.id!=='prefs'||P.role!=='admin')return;
    ev.preventDefault();const values=Object.fromEntries(new FormData(ev.target));
    P.commit('Settings saved',s=>Object.assign(s.settings,values,{autoNext:!!values.autoNext,showCrew:!!values.showCrew}));
  });
  document.addEventListener('click',ev=>{
    if(ev.target.closest('#theme-switch')&&P.role==='admin'){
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
  Object.assign(P,{assign,crewPicker,wireCrew,readCrew,setCrew,customerPanel,customersPage,settingsPage,chooseView});
})();
