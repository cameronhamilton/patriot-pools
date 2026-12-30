(() => {
  'use strict';
  const P=globalThis.Pools,e=P.esc;
  const button=(label,action,id='',css='ghost sm',name='')=>`<button type="button" data-office="${action}" data-ref="${id}" class="btn ${css}"${name?` aria-label="${e(name)}"`:''}>${e(label)}</button>`;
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
    const member=id?P.crewMember(id):{};
    if(!member || P.role!=='admin')return;
    const roles=new Set([...crewRoles,member.lastCrewRole].filter(Boolean));
    const f=form(id?'Edit crew member':'Add crew member',`
      ${input('Name','name',member.name,'text','required maxlength="80"')}
      <label class="field">Default role<select name="role">${opt('','No role',member.lastCrewRole)}${[...roles].map(r=>opt(r,r,member.lastCrewRole)).join('')}</select></label>
      <div class="form-grid">${input('Phone','phone',member.phone,'tel','maxlength="30"')}${input('Email','email',member.email,'email','maxlength="254"')}</div>
      <p class="sub">Only the name is required. Contact details stay in the office. The default role applies to new assignments.</p>`,'Save',v=>{
      const name=P.cleanMemberName(v.name);
      const phone=v.phone.trim(),email=v.email.trim();
      const duplicate=P.state.people.some(p=>p.id!==id && P.isCrewMember(p) && P.cleanMemberName(p.name).toLowerCase()===name.toLowerCase());
      const field=f.elements.namedItem('name');
      field.setCustomValidity(P.memberNameError(name)||(duplicate?'That name is already in the roster.':''));
      f.elements.phone.setCustomValidity(phone && (!/^\+?[\d().\s-]+$/.test(phone)||!/^\d{7,15}$/.test(phone.replace(/\D/g,'')))?'Enter a phone number with 7 to 15 digits.':'');
      f.elements.email.setCustomValidity(email && !P.comm.validEmail(email)?'Enter a valid email address.':'');
      if(!f.reportValidity())return;
      P.commit(id?'Crew member updated':'Crew member added',s=>{
        const p=id?P.crewMember(id,s):P.addMember(s.people,name);
        Object.assign(p,{name,phone,email,lastCrewRole:v.role});
        if(id)for(const j of s.jobs)for(const t of j.tasks)if(t.ownerId===id)t.who=name;
      },{close:true,undo:true});
    });
    f.oninput=ev=>ev.target.setCustomValidity('');
  }

  let crewSearch='';
  function crewJobs(id){
    return P.state.jobs.filter(j=>!j.archived && (j.leadId===id || j.memberIds.includes(id) ||
      j.tasks.some(t=>t.ownerId===id && P.committed(t))));
  }
  function showCrewJobs(id){
    const p=P.crewMember(id);
    if(!p)return;
    P.modal(p.name+' · Open jobs',`<div class="office-list">${crewJobs(id).map(j=>
      `<a href="#/jobs/${e(j.id)}/steps"><span class="grow"><b>${e(j.address)}</b>
        <br><span class="sub">${e([j.client,j.memberRoles?.[id]].filter(Boolean).join(' · '))}</span></span>${P.icon('chevron')}</a>`
    ).join('')}</div>`);
  }
  function crewRows(){
    const query=crewSearch.trim().toLowerCase();
    const people=P.state.people.filter(P.isCrewMember).sort((a,b)=>a.name.localeCompare(b.name));
    const rows=people.filter(p=>[p.name,p.lastCrewRole,p.email,p.phone].join(' ').toLowerCase().includes(query) ||
      (/^\d+$/.test(query)&&String(p.phone||'').replace(/\D/g,'').includes(query)));
    if(!rows.length)return `<p class="empty">${query?'No crew members match your search':'Add your first crew member to start assigning jobs'}</p>`;
    return rows.map(p=>{
      const count=crewJobs(p.id).length;
      const initials=p.name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase();
      return `<article class="roster-row">
        <span class="office-avatar" aria-hidden="true">${e(initials)}</span>
        <div class="roster-name"><strong>${e(p.name)}</strong>${p.lastCrewRole?`<span class="sub">${e(p.lastCrewRole)}</span>`:''}</div>
        <div class="roster-contact">
          ${p.phone?`<a href="tel:${e(String(p.phone).replace(/[^\d+]/g,''))}">${e(p.phone)}</a>`:''}
          ${p.email?`<a href="mailto:${e(p.email)}">${e(p.email)}</a>`:''}
        </div>
        ${count?`<button type="button" data-office="crewJobs" data-ref="${e(p.id)}" class="roster-jobs">${count} open job${count===1?'':'s'}${P.icon('chevron')}</button>`:'<span class="roster-jobs sub">No open jobs</span>'}
        <button type="button" class="icon-btn" data-office="person" data-ref="${e(p.id)}" aria-label="Edit ${e(p.name)}" title="Edit crew member">${P.icon('edit')}</button>
      </article>`;
    }).join('');
  }
  function crewPage(){
    if(P.role!=='admin')return '';
    return `<div class="stack crew-directory">
      <div class="spread"><h1>Crew members</h1>${button('+ Add','person','','accent','+ Add crew member')}</div>
      <div class="contact-filter">${P.icon('search')}<input type="search" id="crewSearch" aria-label="Search crew members" placeholder="Search name, role or contact" value="${e(crewSearch)}"></div>
      <section class="panel" aria-label="Crew members" id="crewRows">${crewRows()}</section>
    </div>`;
  }
  // Step assignments are independent of the project's crew and roles.
  function assignStep(j,t,adding) {
    const W=P.work;
    const f=form('Assign step',`<div><h3>${e(t.title)}</h3><p class="sub">${e(j.address)}</p></div>
      <div class="work">${W.memberSelect('Crew member','owner',adding?W.newMember:t.ownerId)}</div>
      <p class="sub">Linked visits follow this crew member unless separately assigned.</p>`,'Save assignment',data=>{
      P.commit('Assignment updated',s=>{
        const item=W.current(s,j.id,true).tasks.find(x=>x.id===t.id);
        const owner=W.memberId(s,data.owner,data);
        for(const a of s.appts)if(a.jobId===j.id&&a.taskId===t.id&&!a.outcome&&(!a.crewId||a.crewId===item.ownerId))a.crewId=owner;
        item.ownerId=owner;
        item.who=P.crewMember(owner,s)?.name||'';
      },{jobId:j.id,close:true,undo:true,detail:t.title});
    });
    f.elements.owner.onchange=()=>W.syncMemberEntry(f);
    W.syncMemberEntry(f);
    return f;
  }
  const crewRoles=['Foreman','Project manager','Equipment operator','Laborer','Plumber','Electrician','Steel installer',
    'Shotcrete installer','Mason','Tile installer','Concrete finisher','Plasterer','Equipment installer','Service technician'];
  function assign(id,taskId='',adding=false){
    const j=P.job(id);
    if(!j||j.archived||P.role!=='admin')return;
    if(taskId){
      const t=j.tasks.find(t=>t.id===taskId);
      return t && assignStep(j,t,adding);
    }
    const list=P.state.people.filter(P.isCrewMember);
    const person=key=>list.find(p=>p.id===key);
    const ids=[...new Set([j.leadId,...j.memberIds].filter(Boolean))];
    const previous=ids.filter(key=>!person(key));
    const members=new Map(ids.filter(person).map(key=>[key,j.memberRoles?.[key]]));
    const touched=new Set();
    const roles=new Set([...crewRoles,...list.map(p=>p.lastCrewRole),...members.values()].filter(Boolean));
    const f=form('Assign crew',`<div><h3>${e(j.address)}</h3><p class="sub">${e(j.client)}</p></div>
      <div class="crew-entry">
        <div class="field"><label for="crew-name">Crew member</label>
          <div class="crew-combo"><input id="crew-name" name="memberName" maxlength="80" placeholder="Find or add a name" role="combobox" aria-autocomplete="list" aria-expanded="false" autocomplete="off">
          <button type="button" aria-label="Show crew members" tabindex="-1" data-show-members>${P.icon('down')}</button></div>
        </div>
        <label class="field"><span>Role <span class="sub">(optional)</span></span>
          <select name="role"><option value="">No role</option>${[...roles].map(r=>opt(r,r)).join('')}</select>
        </label>
        <button type="button" id="addCrew" class="btn ghost" disabled>+ Add</button>
      </div>
      <div class="crew-roster" aria-live="polite"></div>
      ${previous.length?'<label class="sub"><input type="checkbox" name="removeGroups">Remove previous group assignments from this job</label>':''}`,'Save assignment',save);
    const {memberName,role,removeGroups}=f.elements;
    const addButton=f.querySelector('#addCrew'),roster=f.querySelector('.crew-roster');
    P.bindCrewPicker(memberName,list,f.querySelector('[data-show-members]'));
    function render(){
      roster.hidden=!members.size;
      roster.innerHTML=[...members].map(([key,value])=>{
        const name=person(key).name;
        const initials=name.split(/\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase();
        return `<div class="crew-assignment">
          <button type="button" data-edit-member="${e(key)}" aria-label="Edit role for ${e(name)}">
            <span class="crew-initials" aria-hidden="true">${e(initials)}</span>
            <span class="grow">${e(name)}</span>${value?`<span class="pill">${e(value)}</span>`:''}${P.icon('edit')}
          </button>
          <button type="button" data-remove-member="${e(key)}" aria-label="Remove ${e(name)}">${P.icon('close')}</button>
        </div>`;
      }).join('');
    }
    function selected(){
      const name=P.cleanMemberName(memberName.value).toLowerCase();
      return person(memberName.dataset.memberId) || list.find(p=>P.cleanMemberName(p.name).toLowerCase()===name);
    }
    function sync(){
      memberName.setCustomValidity('');
      const p=selected();
      role.value=members.get(p?.id) ?? p?.lastCrewRole ?? '';
      role.disabled=addButton.disabled=!memberName.value.trim();
      addButton.textContent=members.has(p?.id)?'Update':'+ Add';
    }
    function reset(){
      memberName.value='';
      delete memberName.dataset.memberId;
      P.hideSuggestions();
      sync();
      render();
    }
    function add(){
      let p=person(memberName.dataset.memberId);
      try{p ||= P.addMember(list,memberName.value)}
      catch(err){memberName.setCustomValidity(err.message);memberName.reportValidity();return false}
      members.set(p.id,role.value);
      touched.add(p.id);
      reset();
      memberName.focus();
      return true;
    }
    roster.onclick=ev=>{
      const btn=ev.target.closest('button');
      if(!btn)return;
      const {editMember,removeMember}=btn.dataset;
      if(removeMember){
        if(selected()?.id===removeMember)reset();
        members.delete(removeMember);
        render();
      }else{
        memberName.value=person(editMember).name;
        memberName.dataset.memberId=editMember;
        sync();
        role.focus();
      }
    };
    memberName.oninput=sync;
    memberName.onkeydown=ev=>{
      if(ev.key==='Enter'&&!ev.isComposing){ev.preventDefault();if(!addButton.disabled)add()}
    };
    addButton.onclick=add;
    reset();
    function save(){
      if(memberName.value.trim() && !add())return;
      const names=[...members].map(([key,value])=>[person(key).name,value].filter(Boolean).join(' · '));
      P.commit('Assignment updated',s=>{
        const job=P.work.current(s,id,true);
        for(const key of touched){
          if(!members.has(key))continue;
          const p=P.crewMember(key,s) || {...person(key)};
          p.lastCrewRole=members.get(key);
          if(!s.people.includes(p))s.people.push(p);
        }
        const kept=removeGroups?.checked?[]:previous;
        job.memberIds=[...members.keys(),...kept];
        job.memberRoles=Object.fromEntries([...members].filter(([,value])=>value!==undefined));
        // Preserve older group links. New jobs use the first person for scheduling.
        if(!kept.includes(job.leadId))job.leadId=members.keys().next().value || '';
      },{jobId:id,close:true,undo:true,detail:names.join(', ')});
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
    }).join('')||'<p class="empty">No matching customers</p>';
  }
  function customersPage(){
    const [,id,tab='over']=P.route;
    if(!id)return `<div class="stack"><div class="spread"><h1>Customers</h1>${button('+ Add','contact','','accent','+ Add customer')}</div>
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
  function sampleAssignments(){
    if(P.role!=='admin'||P.preview||P.readOnly)return [];
    return P.fillSampleAssignments(structuredClone(P.state));
  }
  function reviewAssignments(){
    const changes=sampleAssignments();
    if(!changes.length)return;
    form('Fill sample assignments?',`<p>Complete missing crew, roles and step owners on these sample jobs. Existing assignments and roles stay in place.</p>
      <div class="office-list">${changes.map(c=>`<div><div><b>${e(c.address)}</b><p class="sub">${e(c.names.join(' · '))}</p></div></div>`).join('')}</div>
      <p class="sub">Assigned crew can see their jobs. Names appear on the lobby display for active jobs.</p>`,
      'Apply assignments',()=>P.commit('Sample assignments added',P.fillSampleAssignments,{close:true,undo:true}));
  }
  const defaultSignature=settings=>P.comm.signature({settings:{...settings,emailSignature:''}},'email');
  function settingsPage(){
    const s=P.state.settings,timer=LobbyCatalog.pageTimer;
    return `<div class="stack settings-page"><div class="spread"><h1>Settings</h1>${button('Switch demo view','view')}</div>
      <section class="panel appearance" aria-labelledby="theme-name">
        <span class="appearance-icon">${P.icon('moon')}</span>
        <div class="theme-copy"><h2 id="theme-name">Dark mode</h2>
          <p id="theme-help" class="sub">Applies to office, crew and homeowner views. The TV display always uses a dark background.</p></div>
        <button type="button" id="theme-switch" role="switch" aria-checked="${s.theme==='dark'}" aria-labelledby="theme-name" aria-describedby="theme-help"><span></span></button>
      </section>
      <div class="office-columns">
      <form class="panel stack" id="prefs"><h2>Company</h2>
        <div class="company-name">${input('Business name','company',P.companyName(s),'text','required maxlength="60"')}
          <label class="field">Brand color<input type="color" name="accent" value="${e(s.accent)}"></label></div>
        <div class="form-grid">${input('Office phone','phone',s.phone,'tel')}${input('Reply-to email','replyTo',s.replyTo,'email')}</div>
        <div class="form-grid">${input('Sender name','senderName',s.senderName)}${input('Sign-off','signoff',s.signoff)}</div>
        <div class="field">
          <label for="email-signature">Email signature</label>
          <textarea id="email-signature" name="emailSignature" rows="4" maxlength="1200" aria-describedby="signature-help" placeholder="${e(defaultSignature(s))}">${e(s.emailSignature)}</textarea>
          <p class="sub" id="signature-help">Leave blank to use the sign-off, sender and office contact details above.</p>
        </div>
        <label class="job-pref"><input type="checkbox" name="autoNext" ${s.autoNext?'checked':''}> Suggest the next step after completion</label>
        <label class="job-pref"><input type="checkbox" name="showCrew" ${s.showCrew?'checked':''}> Show assigned crew names on customer steps and progress updates</label>
        <details class="job-facts"><summary>Default steps for new jobs</summary>
        <label class="field">New job checklist · one step per line<textarea name="template" rows="8">${e(s.template)}</textarea></label>
        <p class="sub">New jobs group steps by milestone. Edit the suggested milestone on any step.</p></details>
        <button class="btn accent">Save settings</button>
      </form>
      <div class="stack">
        <form id="lobby-timer" class="panel stack">
          <div class="spread"><h2>Lobby display</h2>
            <button type="button" class="btn ghost sm" data-board="preview">${P.icon('tv')} Preview lobby display</button>
          </div>
          <p id="timer-help" class="sub">With more than six active jobs, the TV cycles through pages. Choose a duration from ${timer.min} to ${timer.max} seconds.</p>
          <div class="row">
            ${input('Seconds per page','lobbyPageSeconds',timer.normalize(s.lobbyPageSeconds),'number',
              `min="${timer.min}" max="${timer.max}" step="1" required aria-describedby="timer-help"`)}
            <button type="submit" class="btn accent">Save timer</button>
          </div>
        </form>
        ${sampleAssignments().length?`<section class="panel spread"><p class="sub">Complete the crew details on existing demo jobs.</p>${button('Fill sample assignments','sampleAssignments')}</section>`:''}
        ${P.dataPanel()}
        <div class="panel spread"><span class="sub">Version ${VERSION}</span>${button('Check for updates','version')}</div>
      </div></div></div>`;
  }
  document.addEventListener('input',ev=>{if(ev.target.id==='contactSearch'){search=ev.target.value;document.getElementById('contactRows').innerHTML=customerRows()}});
  document.addEventListener('input',ev=>{if(ev.target.id==='crewSearch' && P.role==='admin'){crewSearch=ev.target.value;document.getElementById('crewRows').innerHTML=crewRows()}});
  document.addEventListener('input',ev=>{
    const form=ev.target.form;
    if(form?.id!=='prefs'||!['company','phone','replyTo','senderName','signoff'].includes(ev.target.name))return;
    form.elements.emailSignature.placeholder=defaultSignature(Object.fromEntries(new FormData(form)));
  });
  document.addEventListener('submit',ev=>{
    if(ev.target.id==='lobby-timer'){
      ev.preventDefault();
      if(P.role!=='admin'||!ev.target.reportValidity())return;
      const seconds=ev.target.elements.lobbyPageSeconds.valueAsNumber;
      P.commit('TV timer saved',s=>{s.settings.lobbyPageSeconds=seconds},{render:false});
      return;
    }
    if(ev.target.id!=='prefs'||P.role!=='admin')return;
    ev.preventDefault();const values=Object.fromEntries(new FormData(ev.target));
    P.commit('Settings saved',s=>{
      const previous=s.previousSettings ||= {};
      for(const key of ['company','phone','replyTo','senderName','signoff','emailSignature','template']){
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
    const actions={view:chooseView,sampleAssignments:reviewAssignments,version:()=>P.checkUpdate(true),person:()=>editPerson(id),crewJobs:()=>showCrewJobs(id),contact:()=>editContact(id),merge:()=>merge(id),
      start:()=>P.editJob('',id),preview:()=>P.switchView('customer',id,true),message:()=>P.go('cust/'+id+'/msgs')};
    actions[el.dataset.office]?.();
  });
  Object.assign(P,{assign,customersPage,crewPage,settingsPage,chooseView});
})();
