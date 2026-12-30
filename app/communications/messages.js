(()=>{
  'use strict';
  const P = globalThis.Pools, C = P.comm;
  const {esc:e,button:b,go,back,pill,actions,submits,getJob,modal,editor,field,area,choice} = C;
  const draftKey = id => PoolWorkspace.key(`patriot.draft.${P.role}.${id}`);
  const drafts = new Map(), searches = new Map();
  const draft = id => {
    const k = draftKey(id);
    if (!drafts.has(k)) {
      try { drafts.set(k,JSON.parse(sessionStorage.getItem(k)) || {}); } catch { drafts.set(k,{}); }
    }
    return drafts.get(k);
  };
  function keep(id,data) {
    if (P.preview) return;
    const k = draftKey(id);
    drafts.set(k,data);
    try { if (Object.keys(data).length) sessionStorage.setItem(k,JSON.stringify(data)); else sessionStorage.removeItem(k); } catch { /* memory fallback */ }
  }
  function ask(j,label,topic) {
    if (P.preview) return;
    const key=j.id+'.'+topic;
    const dialog=editor('Email the office','question',j.id,topic,
      `<strong data-topic>${e(label)}</strong>`+area('Your question','body',draft(key).body,'required maxlength="5000"'),
      'Simulate email');
    const form=dialog.querySelector('form');
    form.dataset.suggest='reply';
    form.addEventListener('input',()=>keep(key,{body:form.elements.body.value}));
    form.elements.body.focus();
  }
  submits.question = (id,topic,form) => {
    const body=form.elements.body.value.trim();
    C.require(body,'Enter a question.');
    const subject=form.querySelector('[data-topic]').textContent;
    const ok=P.commit('Simulated email saved',s=>{
      const j=getJob(s,id,['customer']);
      s.dms.push({id:P.uid(),jobId:j.id,at:Date.now(),from:'client',kind:'email',simulated:true,subject,body});
    },{close:true,render:false});
    if(ok)keep(id+'.'+topic,{});
  };
  const channels = [['sms','SMS'],['email','Email']];
  const replyMode = (j,mode) => channels.some(([id])=>id===mode) ? mode :
    !j.phone && C.validEmail(j.email) ? 'email' : 'sms';
  // Older saved emails have html and text but no kind. Only render the text.
  const channelName = m => m.kind==='text' || m.kind==='sms' ? 'SMS' :
    m.kind==='email' || m.html ? 'Email' : '';
  const sendLabel = mode => mode === 'email' ? 'Simulate email' : 'Simulate SMS';
  function reply(s,j,mode,body,subject,answerIds) {
    C.require(P.role==='admin');
    C.require(body.trim(),'Enter a message.');
    const at = Date.now();
    C.require(channels.some(([id])=>id===mode),'Choose SMS or email.');
    C.require(mode === 'email' ? C.validEmail(j.email) : !!j.phone,'Save a valid contact first.');
    const entry = {id:P.uid(),jobId:j.id,at,body,from:'office'};
    s.log.unshift({...entry,...C.notification(s,j,mode,body,mode==='email'?subject:''),replyText:body});
    for (const m of P.waiting(j,s)) if (answerIds.includes(m.id)) {
      m.handledAt = at;
      m.replyId = entry.id;
    }
    return entry.id;
  }
  function messageCard(m,j) {
    const mine = m.from !== 'client';
    const label = m.from === 'client' ? (j.client || 'Homeowner') : (m.senderName || C.sender(P.state));
    const update = m.updId && C.published(P.state,j).find(u => u.id === m.updId);
    const task = update && j.tasks.find(t => t.id === update.taskId);
    const name = update ? task?.title || 'Project update' : m.subject || '';
    const link = update ? go(`cust/${j.id}/upd/${update.id}`,`View update${update.photos.length ? ' and photos':''}`) :
      m.quoteId ? go(`cust/${j.id}/quo/${m.quoteId}`,'Review quote') : '';
    const channel=channelName(m);
    const replay = mine && channel ? b('sent',channel==='SMS'?'View SMS':'View email',m.id,'','cm-text') : '';
    return `<article class="cm-bubble cm-tight ${mine ? 'mine':''}">
      <small>${e(mine ? 'You':label)}${channel?' · '+channel+' · Simulated':''} · ${C.date(m.at,true)}</small>
      ${name ? `<strong>${e(name)}</strong>`:''}
      <p class="cm-copy">${e(update ? update.text : m.body || m.text || '')}</p>
      ${link||replay?`<div class="cm-row">${link}${replay}</div>`:''}
    </article>`;
  }
  function conversation(j) {
    const messages = C.thread(j), unanswered = P.waiting(j);
    const d = P.preview ? {} : draft(j.id), mode = replyMode(j,d.mode);
    const channelsUI = channels.map(([id,label])=>b('mode',label,j.id,id,'btn sm '+(mode === id ? 'accent':'ghost'))).join('');
    return `<section class="cm-box cm-conversation" aria-label="Messages">
      <div class="cm-row cm-between cm-thread-heading"><h2>Conversation</h2>
      ${unanswered.length ? `<div class="cm-row">${pill(unanswered.length===1?'Needs reply':unanswered.length+' need a reply','warn')}${b('handled','Mark handled',j.id)}</div>`:''}</div>
      <div class="cm-thread" role="log" aria-label="Conversation" tabindex="0">${messages.map(m=>messageCard(m,j)).join('') || '<p class="cm-quiet">No messages yet</p>'}</div>
      ${P.preview ? '<small>Read-only preview</small>' : `<form class="cm-stack" data-cm-form="reply" data-id="${e(j.id)}" data-answers="${e(JSON.stringify(unanswered.map(m=>m.id)))}">
        <div class="cm-row cm-reply-channel"><div class="cm-channels" role="group" aria-label="Reply channel">${channelsUI}</div>
          <small data-recipient aria-live="polite"></small></div>
        <div data-subject>${field('Subject','subject',d.subject ?? 'Your project at '+j.address)}</div>
        <label class="field cm-reply"><span>Reply</span><textarea name="body" rows="3" aria-label="Reply" placeholder="Write a reply…" required maxlength="5000">${e(d.body)}</textarea></label>
        <div class="cm-row cm-between cm-reply-actions">
          <details data-signature hidden><summary>Included signature</summary><small class="cm-copy"></small></details>
          <small>Draft saved in this tab</small><button type="submit" class="btn accent">${sendLabel(mode)}</button>
        </div>
      </form>`}
    </section>`;
  }
  function setMode(form,j,mode) {
    const to = mode === 'email' ? j.email : j.phone;
    form.dataset.mode = mode;
    form.querySelectorAll('[data-cm=mode]').forEach(el => {
      el.classList.toggle('accent',el.dataset.value === mode);
      el.classList.toggle('ghost',el.dataset.value !== mode);
      el.setAttribute('aria-pressed',el.dataset.value === mode);
    });
    if(P.role==='admin'){
      form.querySelector('[data-subject]').hidden = mode !== 'email';
      const signature=form.querySelector('[data-signature]');
      signature.hidden=false;
      signature.querySelector('small').textContent=C.signature(P.state,mode);
    }
    const send = form.querySelector('[type=submit]');
    send.textContent = sendLabel(mode);
    send.disabled = !to || mode === 'email' && !C.validEmail(to);
    form.querySelector('[data-recipient]').textContent = send.disabled ? 'Missing contact details. Choose another channel.' : `To ${to} · Simulated only`;
  }
  if (typeof document !== 'undefined') document.addEventListener('input',ev => {
    const f = ev.target.closest('[data-cm-form=reply]');
    if (f) keep(f.dataset.id,{mode:f.dataset.mode,...Object.fromEntries(new FormData(f))});
    if (ev.target.matches('[data-search-conversations]')) {
      searches.set(P.route[1] || 'all',ev.target.value);
      filterInbox(ev.target.value);
    }
  });
  function filterInbox(value) {
    const q = value.trim().toLowerCase();
    const rows = Array.from(document.querySelectorAll('[data-search-row]'));
    for (const el of rows) el.hidden = !el.dataset.searchRow.includes(q);
    const empty = document.querySelector('[data-no-results]');
    if (empty) empty.hidden = !rows.length || rows.some(el=>!el.hidden);
  }
  // Some phone keyboards shrink only the visual viewport. Reveal the send
  // action if there is room, while keeping the active input on screen.
  const replyScroll=new WeakMap();
  function revealReply(form) {
    if(!form?.isConnected || !matchMedia('(max-width: 900px)').matches)return;
    const view=window.visualViewport;
    const nav=document.querySelector('#chrome nav').getBoundingClientRect();
    const bottom=Math.min(nav.top,view ? view.offsetTop+view.height : innerHeight)-10;
    const field=form.querySelector('input:focus,textarea:focus') || form.elements.body;
    const top=Math.max(view?.offsetTop||0,document.querySelector('.app-header').getBoundingClientRect().bottom)+6;
    const dy=Math.min(form.getBoundingClientRect().bottom-bottom,field.getBoundingClientRect().top-top);
    // Restore only scrolling we caused. Leave manual scrolling alone.
    const prior=replyScroll.get(form);
    const start=prior?.end===scrollY ? prior.start : scrollY;
    const next=Math.max(start,scrollY+Math.ceil(dy));
    if(next!==scrollY)window.scrollTo(0,next);
    replyScroll.set(form,{start,end:scrollY});
  }
  if(typeof window!=='undefined')window.visualViewport?.addEventListener('resize',()=>{
    const form=document.querySelector('[data-cm-form=reply]');
    if(form && (form.contains(document.activeElement)||replyScroll.has(form)))requestAnimationFrame(()=>revealReply(form));
  });
  actions.mode = (id,mode,el) => {
    const j = getJob(P.state,id);
    const form=el.closest('form');
    setMode(form,j,mode);
    revealReply(form);
    keep(id,{...draft(id),mode});
  };
  submits.reply = (id,v,form) => {
    const d = Object.fromEntries(new FormData(form));
    const ok = commitMessage('Message saved',s => {
      const j = getJob(s,id);
      return reply(s,j,form.dataset.mode,d.body.trim(),d.subject || '',JSON.parse(form.dataset.answers));
    },{quiet:true,render:false});
    if (ok) {
      keep(id,{}); P.render();
    }
  };
  actions.handled = id => P.commit('Marked handled',s=>{
    const j=getJob(s,id);
    for (const d of P.waiting(j,s)) d.handledAt=Date.now();
  },{undo:true});
  function inboxPage() {
    const s = P.state, tab = P.route[1] || 'all';
    const rows = s.jobs.map(j=>({j,last:C.thread(j).at(-1),count:P.waiting(j).length})).filter(x=>x.last)
      .sort((a,b)=>Number(!!b.count)-Number(!!a.count) || b.last.at-a.last.at);
    const active = rows.filter(r=>r.count);
    const tabs = [['all','Conversations'],['wait',`Needs reply (${active.length})`],['crew','Crew job sheets'],['sent','Sent']];
    const sent = tab === 'crew' || tab === 'sent';
    const data = sent ? [...s.log,...s.dms.filter(m=>m.from==='office')].filter(m=>tab!=='crew'||m.crew).sort((a,b)=>b.at-a.at)
      .map(m=>({j:P.job(m.jobId),last:m,count:0})).filter(r=>r.j) : tab==='wait' ? active:rows;
    const short={all:'All',crew:'Crew'};
    return `<div class="cm cm-stack cm-messages">
      <div class="cm-row cm-between"><h1>Messages</h1>${b('new-message','Compose','','','btn accent')}</div>
      <div class="tabs" role="group" aria-label="Message folders">${tabs.map(([k,label])=>`<button type="button" data-cm="go" data-id="log/${k}" aria-label="${e(label)}" aria-pressed="${k===tab}" class="${k===tab?'on':''}">${short[k]?`<span class="cm-full">${e(label)}</span><span class="cm-short">${short[k]}</span>`:e(label)}</button>`).join('')}</div>
      ${s.outbox.length?`<details class="cm-box"><summary>Milestone email delivery · ${s.outbox.filter(o=>o.status!=='sent').length} pending</summary>
      ${s.outbox.map(o=>`<div class="cm-row">${go('cust/'+o.jobId+'/msgs',P.job(o.jobId)?.address)} ${pill(mailLabel[o.status]||'Pending')} ${e(P.job(o.jobId)?.milestones.find(m=>m.id===o.milestoneId)?.name)}</div>`).join('')}</details>`:''}
      <div class="cm-box cm-inbox"><input type="search" data-search-conversations aria-label="Search messages" placeholder="Search messages or contacts" value="${e(searches.get(tab))}">
      <small data-no-results hidden>No messages match this search</small>
      <div class="cm-list">${data.map(({j,last:m,count})=>{
        const title = m.crew ? 'Crew · '+m.to : j.client || 'Homeowner';
        const search = [title,j.address,m.body,m.text,m.subject].join(' ').toLowerCase();
        return `<button type="button" class="cm-linkrow" data-search-row="${e(search)}" data-cm="${sent ? 'sent':'go'}" data-id="${e(sent ? m.id : `cust/${j.id}/msgs`)}">
          <span class="cm-grow cm-inbox-row">
            <span class="cm-row"><strong>${e(title)}</strong>${count ? pill('Needs reply','warn'):channelName(m) ? pill('Simulated'):''}</span>
            <small>${e(j.address)}</small><small class="cm-when">${[channelName(m),C.date(m.at,true)].filter(Boolean).join(' · ')}</small>
            <span class="cm-truncate">${e(m.subject || m.body || m.text)}</span>
          </span></button>`;
      }).join('') || `<p class="cm-quiet">${tab==='wait'?'Everyone has a reply':'Nothing here yet'}</p>`}</div></div></div>`;
  }
  // Only explicit customer sends open a preview. Background deliveries stay in Sent.
  function commitMessage(label,send,options) {
    let messageId;
    const ok=P.commit(label,s=>{ messageId=send(s); },options);
    if(ok && messageId) actions.sent(messageId);
    return ok;
  }
  actions.sent = id => {
    C.require(P.role==='admin');
    const m=[...P.state.log,...P.state.dms].find(x=>x.id===id);
    C.require(m && m.from!=='client');
    if(channelName(m) && !m.crew) {
      modal(channelName(m)+' preview',deliveryPreview(m)+
        '<small class="cm-simulation">Simulation only. No message was sent.</small>');
    } else {
      modal(m.subject || channelName(m) || 'Message',`<small>${m.to?e(m.to)+' · ':''}${C.date(m.at,true)}${m.kind?' · Simulated':''}</small>`+
        (m.senderName?`<strong>From ${e(m.senderName)}</strong>`:'')+`<p class="cm-copy">${e(m.body || m.text)}</p>`);
    }
  };
  actions['new-message'] = () => {
    C.require(P.role === 'admin');
    const jobs=P.state.jobs.map(j=>[j.id,[j.client,j.address].filter(Boolean).join(' · ')]);
    C.require(jobs.length,'Start a job first.');
    editor('New message','pick-recipient','','',choice('Project','jobId',jobs),'Open conversation');
  };
  submits['pick-recipient'] = (id,v,form) => {
    const j=getJob(P.state,form.elements.jobId.value);
    P.close(); P.go('cust/'+j.id+'/msgs');
  };
  function sendCrew(id,body) {
    const j=getJob(P.state,id);
    const people=[...new Set([...j.memberIds,j.leadId,...j.tasks.filter(t=>P.committed(t)).map(t=>t.ownerId)])].filter(x=>P.crewMember(x));
    C.require(people.length,'Assign a crew member first.');
    // Add emphasis without changing the text copied to the simulated SMS.
    const sheet=body.split('\n').map((line,i,lines)=>line&&(i===0||!lines[i-1])?`<strong>${e(line)}</strong>`:e(line)).join('\n');
    editor('Preview crew sheet','sheet',id,'',choice('Recipient','to',[['','Choose a named recipient'],...people.map(x=>[x,P.person(x).name])])+
      `<small>Internal instructions · Simulated SMS</small><p class="cm-copy cm-sheet">${sheet}</p>`,'Simulate SMS').querySelector('select').required=true;
  }
  submits.sheet = (id,v,form) => P.commit('Simulated crew sheet saved',s=>{
    const j=getJob(s,id), recipient=P.crewMember(form.elements.to.value,s);
    C.require(recipient && (j.memberIds.includes(recipient.id)||j.leadId===recipient.id||j.tasks.some(t=>P.committed(t,s)&&t.ownerId===recipient.id)), 'Select an assigned crew member.');
    s.log.unshift({id:P.uid(),at:Date.now(),jobId:id,address:j.address,kind:'text',crew:true,simulated:true,to:recipient.name,body:form.querySelector('.cm-copy').textContent});
  },{jobId:id,close:true});
  const mailLabel = {sent:'Simulated',queued:'Queued',missing:'Missing address',paused:'Paused',held:'Check milestone',failed:'Retry needed'};
  const linkText=text=>e(text).replace(/\bhttps?:\/\/[^\s<]+/gi,url=>
    `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`);
  function emailAction(url,label) {
    // Only turn links to this project's portal into action buttons.
    if(typeof url!=='string'||!url.startsWith(location.href.split(/[?#]/)[0]+'?'))return '';
    return `<a class="cm-mail-action" href="${e(url)}" target="_blank" rel="noopener noreferrer">${e(label)} ${P.icon('arrow')}</a>`;
  }
  function emailBody(record) {
    const raw=String(record.body||record.text||'');
    const closing=typeof record.emailSignature==='string'?record.emailSignature:'';
    const signed=closing&&raw.endsWith('\n\n'+closing);
    const sign=signed?`<span class="cm-mail-signature">${linkText(closing)}</span>`:'';
    const r=record.report;
    if(r && Number.isSafeInteger(r.done) && Number.isSafeInteger(r.total) && r.done>=0 &&
      r.total>=r.done && Array.isArray(r.completed)){
      const pct=r.total?Math.round(100*r.done/r.total):0;
      const item=(name,value)=>value?`<div><small>${e(name)}</small><strong>${e(value)}</strong></div>`:'';
      return `<div class="cm-copy cm-report">
        <div class="cm-report-heading">
          <h3>${e(record.address||'Your project')}</h3>
          ${r.phase?`<p>${e(r.phase)} is complete</p>`:''}
          ${r.total?`<div class="cm-row cm-between"><span>${r.done} of ${r.total} steps complete</span><strong>${pct}%</strong></div>
            <div class="cm-report-meter" aria-hidden="true"><i style="width:${pct}%"></i></div>`:'<p>Your plan is being prepared.</p>'}
        </div>
        ${r.next||r.visit?`<div class="cm-report-next">${item(r.status,r.next)}${item('Next visit',r.visit)}</div>`:''}
        ${r.completed.length?`<div class="cm-report-done"><strong>Completed</strong><p>${e(r.completed.join(', '))}</p></div>`:''}
        ${emailAction(r.url,r.phase?'View milestone':'View project')}
        ${sign}
      </div>`;
    }
    // Old messages retain their original text. Never render stored HTML.
    let text=signed?raw.slice(0,-closing.length-2):raw;
    const target=text.match(/\n(\S+[?&]c=\S+#\/(cquo|cupd)\/\S+)$/i);
    const action=target?emailAction(target[1],target[2]==='cquo'?'Review quote':'View update'):'';
    if(action)text=text.slice(0,target.index);
    return `<div class="cm-copy cm-mail-note">${linkText(text)}${action}${sign?'\n\n'+sign:''}</div>`;
  }
  function deliveryPreview(record) {
    const {toName,to,senderName,replyTo,subject,attach}=record;
    const when=record.at || record.sentAt;
    const stamp=when?`<small>${C.date(when,true)}</small>`:'';
    const photos=Array.isArray(record.photos)?record.photos:[];
    const files=(photos.length?`<div class="cm-row">${photos.map((id,i)=>
      `<img class="cm-thumb" data-file="${e(id)}:t" alt="Shared photo ${i+1}">`).join('')}</div>`:'')+
      (attach?`<small class="cm-attachment">Attachment · ${e(attach)}</small>`:'');
    if(channelName(record)==='SMS'){
      const initials=String(toName||'').trim().split(/\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase();
      return `<section class="cm-delivery cm-sms" aria-label="SMS">
        <div class="cm-sms-contact">
          <span aria-hidden="true">${e(initials)||P.icon('cust')}</span>
          <strong>${e(toName||to)}</strong>${toName&&to?`<small>${e(to)}</small>`:''}
        </div>
        <div class="cm-sms-content">${stamp}${files}<p class="cm-copy">${linkText(record.body||record.text)}</p></div>
      </section>`;
    }
    const accent=/^#[\da-f]{6}$/i.test(record.accent)?record.accent:'var(--navy)';
    const company=record.company || senderName || P.defaults.company;
    return `<section class="cm-delivery cm-email" aria-label="Email" style="--mail-accent:${accent}">
      <div class="cm-email-brand">${company==='Patriot Pools'?'<img src="assets/patriot-pools-logo.webp" alt="">':''}${e(company)}</div>
      <div class="cm-email-envelope">
        <strong>${e(subject||'(No subject)')}</strong>
        ${senderName?`<small>From ${e(senderName)}</small>`:''}
        <small>To ${e([toName,to].filter(Boolean).join(' · '))}</small>
        ${replyTo?`<small>Reply to ${e(replyTo)}</small>`:''}${stamp}
      </div>
      <div class="cm-stack cm-email-content">${emailBody(record)}${files}</div>
    </section>`;
  }
  function template(s,j,name,kind) {
    if(name==='progress'&&kind==='email')return C.progressEmail(s,j);
    const visit=P.publicSchedule(j,s)[0];
    const first=String(j.client||'').trim().split(/\s+/)[0];
    const hi='Hi '+(first||'there')+', ';
    let subject='Project update',body,quoteId;
    if(name==='progress'){
      const {done,total,next}=P.progress(j,true,s);
      body=[hi+done+' of '+total+' steps complete.',next&&(next.status==='blocked'?'Waiting on ':'Next · ')+next.title,visit&&C.visitLabel(visit),C.portalUrl(j,'home')].filter(Boolean).join('\n');
    }
    else if(name==='onway') {
      subject='On our way';
      body=hi+'our crew is on the way to '+j.address+'.';
    } else if(name==='remind') {
      C.require(visit,'There is no upcoming customer visit.');
      subject='Appointment reminder';
      body=hi+'your next appointment is '+C.visitLabel(visit)+'. Please reply if this time no longer works for you.';
    } else {
      const q=C.visibleQuotes(s,j).find(x=>x.status==='sent'&&name==='quote/'+x.id&&!x.reviewLink);
      C.require(q,'Choose a sent quote for this project.');
      subject='Quote ready · '+q.title;
      quoteId=q.id;
      body=C.quoteMessage({...q,previousCents:q.previousCents??C.baseTotal(s,q)})+'\n'+C.portalUrl(j,'cquo/'+q.id);
    }
    return {...C.notification(s,j,kind,body,kind==='email'?subject:''),...(quoteId?{quoteId}:{})};
  }
  function summaries(j) {
    const out = P.state.outbox.filter(o=>o.jobId===j.id);
    return `<section class="cm-box cm-progress">
      <div class="cm-row cm-between"><h2>Progress updates</h2>${pill('Simulated')}</div>
      <p class="cm-quiet">Email a summary when a milestone is complete. Preview a manual update, visit reminder or quote notification without clearing unanswered questions.</p>
      <div class="cm-row cm-progress-actions">${b('pause',j.pauseEmail ? 'Resume automatic email':'Pause automatic email',j.id)}
      ${b('summary','Preview email',j.id,'email')}${b('summary','Preview SMS',j.id,'sms')}</div>
      ${out.length ? `<div class="cm-list">${out.map(o=>`<div class="cm-row">
        <div class="cm-grow cm-tight"><strong>${e(j.milestones.find(m=>m.id===o.milestoneId)?.name || 'Project milestone')}</strong>
        <small>${C.date(o.sentAt || o.queuedAt,true)}</small></div>
        ${pill(mailLabel[o.status]||'Pending',o.status==='sent'?'success':'warn')}${b('summary','Preview',j.id,o.key)}</div>`).join('')}</div>`:''}
    </section>`;
  }
  actions.pause = id=> P.commit('Email preferences saved',s=>{
    const j=getJob(s,id);
    j.pauseEmail=!j.pauseEmail;
    for(const o of s.outbox.filter(x=>x.jobId===id&&x.status!=='sent')) {
      o.status=j.pauseEmail?'paused':C.validEmail(j.email)?'queued':'missing';
    }
  });
  const previews=new WeakMap();
  actions.summary = (id,mode)=>{
    const j=getJob(P.state,id);
    const o=P.state.outbox.find(x=>x.jobId===id&&x.key===mode);
    C.require(o||['email','sms'].includes(mode));
    const sms=mode==='sms', to=o?.sentAt?o.to:sms?j.phone:j.email;
    const ready=sms?!!to:C.validEmail(to);
    const options=[['progress','Progress update'],['onway','On my way']];
    if(P.publicSchedule(j).length) options.push(['remind','Appointment reminder']);
    for(const q of C.visibleQuotes(P.state,j).filter(q=>q.status==='sent'&&!q.reviewLink))
      options.push(['quote/'+q.id,'Quote ready · '+q.title+' · revision '+q.version]);
    const record=!o ? template(P.state,j,'progress',mode) : o.sentAt ?
      P.state.log.find(m=>m.deliveryKey===o.key) || {...o,subject:'Milestone complete'} :
      C.progressEmail(P.state,j,o.milestoneId);
    const html=`<small>Simulated ${sms?'SMS':'email'}${ready?'':' · Save a valid recipient on this contact first.'}</small>
      ${o?'':choice('Message template','template',options,'progress')}
      <div data-delivery>${deliveryPreview(record)}</div>`;
    const dialog=o?.status==='sent'||o&&j.pauseEmail||!ready ? modal('Progress summary',html)
      : editor('Progress summary','summary',id,mode,html,o && !['queued','paused'].includes(o.status)?'Retry simulation':'Simulate send');
    const delivery=dialog.querySelector('[data-delivery]');
    previews.set(delivery,record);
    if(!o) dialog.querySelector('[name=template]').onchange=ev=>{
      const next=template(P.state,j,ev.target.value,mode);
      previews.set(delivery,next);
      delivery.innerHTML=deliveryPreview(next);
    };
  };
  submits.summary=(id,mode,form)=>commitMessage('Progress summary simulated',s=>{
    const j=getJob(s,id);
    if(mode!=='email'&&mode!=='sms') {
      C.require(s.outbox.some(x=>x.jobId===id&&x.key===mode));
      C.sendQueued(s,mode);
      C.require(s.outbox.find(x=>x.key===mode).status==='sent','Review the milestone and contact before sending.');
      return s.log.find(m=>m.deliveryKey===mode)?.id;
    }
    const sms=mode==='sms';
    C.require(sms?!!j.phone:C.validEmail(j.email),'Missing recipient.');
    const record=template(s,j,form.elements.template.value,mode);
    C.require(JSON.stringify(previews.get(form.querySelector('[data-delivery]')))===JSON.stringify(record),
      'The project changed. Reopen the preview.');
    const messageId=P.uid();
    s.log.unshift({id:messageId,at:Date.now(),jobId:id,...record});
    return messageId;
  },{close:true,quiet:true});
  let timer;
  function schedule() {
    clearTimeout(timer);
    if (P.readOnly || P.preview || P.role==='customer') return;
    const o=P.state.outbox.find(x=>x.status==='queued');
    if (!o) return;
    // Preserve the Undo window. Background delivery is simulated only in the editing tab.
    timer=setTimeout(()=>{
      if(P.readOnly||P.role==='customer'||P.preview) return;
      if(document.querySelector('dialog[open]')) {
        timer=setTimeout(schedule,1500);
        return;
      }
      const ok=P.commit('Simulated milestone email',s=>{ C.sendQueued(s,o.key); },{quiet:true});
      if(!ok) P.commit('Email needs retry',s=>{
        const row=s.outbox.find(x=>x.key===o.key && x.status==='queued');
        if(row) row.status='failed';
      },{quiet:true});
    },Math.max(250,o.queuedAt+10500-Date.now()));
  }
  let threadObserver;
  function afterMessages() {
    const search=document.querySelector('[data-search-conversations]');
    if(search) filterInbox(search.value);
    const f=document.querySelector('form[data-cm-form=reply]');
    if(f) {
      const signature=f.querySelector('[data-signature]');
      if(signature){
        signature.open=matchMedia('(min-width: 901px)').matches;
        signature.ontoggle=()=>revealReply(f);
      }
      const job=P.job(f.dataset.id);
      setMode(f,job,replyMode(job,draft(job.id).mode));
      requestAnimationFrame(()=>{if(!scrollY)revealReply(f)});
    }
    // Follow the latest message when changing channel or opening the keyboard.
    // Keep the reader's place if they have scrolled up to an earlier message.
    threadObserver?.disconnect();
    const thread=document.querySelector('.cm-thread');
    if(thread){
      let latest=true,width,height;
      const follow=()=>{
        width=thread.clientWidth;
        height=thread.clientHeight;
        if(latest)thread.scrollTop=thread.scrollHeight;
      };
      follow();
      thread.addEventListener('scroll',()=>{
        thread.classList.toggle('cm-has-earlier',thread.scrollTop>8);
        if(width===thread.clientWidth && height===thread.clientHeight)
          latest=thread.scrollHeight-thread.scrollTop-height<3;
      });
      threadObserver=new ResizeObserver(follow);
      threadObserver.observe(thread);
    }
    schedule();
  }
  Object.assign(C,{conversation,summaries,afterMessages,ask,reply,template,deliveryPreview,commitMessage});
  Object.assign(P,{sendCrew,inboxPage});
})();
