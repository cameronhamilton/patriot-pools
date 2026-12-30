// Shared, side-effect free formatting and customer communication rules.
(() => {
  'use strict';
  const P = globalThis.Pools;
  const C = P.comm = {};
  const currency = new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'});
  C.money = cents => cents == null ? 'Price to be confirmed' : currency.format(cents / 100);
  C.cents = value => {
    const text = String(value).trim();
    const parts = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(text);
    if (!parts) throw Error('Enter a dollar amount with up to two decimal places.');
    const amount = Number(parts[2] + (parts[3] || '').padEnd(2, '0'));
    if (!Number.isSafeInteger(amount)) throw Error('This amount is too large.');
    return parts[1] ? -amount : amount;
  };
  C.date = (value, withTime = false) => {
    if (!value) return 'Date to be confirmed';
    const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value + 'T12:00' : value);
    return Number.isNaN(+date) ? 'Date to be confirmed' : date.toLocaleString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric',
      ...(withTime ? {hour: 'numeric', minute: '2-digit'} : {})
    });
  };
  C.time = value => value ? new Date('2000-01-01T' + value).toLocaleTimeString('en-US', {
    hour: 'numeric', minute: '2-digit'
  }) : '';
  C.visitLabel = visit => [visit.title, C.date(visit.date), C.time(visit.time)].filter(Boolean).join(' · ');
  C.validEmail = address => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address || '');
  C.require = (ok, message = 'This item has changed. Open it again.') => {
    if (!ok) throw Error(message);
  };
})();
(()=>{
  'use strict';
  const P = globalThis.Pools, C = P.comm;
  const esc = value => P.esc(String(value ?? ''));
  const publicSteps = (s, j) => P.visibleTasks(j, s);
  const published = (s, j) => {
    const ids = new Set(publicSteps(s,j).map(t => t.id));
    return s.publications.filter(u => u.jobId === j.id && (!u.taskId || ids.has(u.taskId))).sort((a,b) => b.at - a.at);
  };
  const visibleQuotes = (s,j) => s.quotes.filter(q => q.jobId === j.id && ['sent','accepted','declined'].includes(q.status));
  const baseTotal = (s,q) => s.quotes.filter(x => x.jobId === q.jobId && x.status === 'accepted' && (x.id === q.baseId || x.baseId === q.baseId && x.baseId)).reduce((n,x) => n + (x.cents || 0),0);
  const waiting = (j,s=P.state) => s.dms.filter(d => d.jobId === j.id && d.from === 'client' && !d.handledAt);
  const thread = (j,s=P.state) => {
    const posts = new Set(published(s,j).map(u => u.id));
    const quotes = new Set(visibleQuotes(s,j).map(q => q.id));
    return [...s.log, ...s.dms].filter(m => m.jobId === j.id && !m.crew &&
      (!m.updId || posts.has(m.updId)) && (!m.quoteId || quotes.has(m.quoteId)))
      .sort((a,b) => a.at - b.at);
  };
  function badges() {
    const s = P.state, j = P.role === 'customer' && P.job(P.actor);
    return {
      log: P.role === 'admin' ? s.jobs.filter(x => waiting(x).length).length : 0,
      cupd: j ? published(s,j).filter(u => !u.seenAt).length : 0,
      cquo: j ? visibleQuotes(s,j).filter(q => q.status === 'sent').length : 0
    };
  }
  function initComms(s) {
    const legacy = !Array.isArray(s.publications);
    s.outbox ??= [];
    s.publications ??= [];
    for (const m of [...s.log,...s.dms]) m.id ||= P.uid();
    for (const q of s.quotes) {
      q.cents ??= q.amount == null || q.amount === '' ? null : Math.round(Number(q.amount) * 100);
      q.version ||= 1;
      q.familyId ||= q.id;
      q.baseId ||= '';
      q.scope ??= '';
      q.impact ??= '';
    }
    for (const j of s.jobs) {
      if(legacy && s.settings?.autoEmail===false) j.pauseEmail ??= true;
      const quotes = s.quotes.filter(q => q.jobId === j.id);
      const demo = j.address === '740 Maple Fern Way';
      const base = demo && quotes.find(q => q.title === 'Pool, spa and decking' && q.status === 'accepted');
      const lights = base && quotes.find(q => q.title === 'Waterfall lights add-on' && !q.supersededBy);
      if (lights) {
        lights.baseId ||= base.id;
        lights.scope ||= 'Supply and install two LED waterfall lights on the spa spillway.';
        for (const m of s.materials.filter(m => m.jobId === j.id && m.name === 'LED waterfall lights')) m.quoteId ||= lights.id;
        for (const n of j.notesList || []) if (/^Waterfall lights on the spa spillway/i.test(n.text)) n.quoteId ||= lights.id;
      }
      if (legacy) {
        for (const q of quotes) if (q.id !== lights?.id && !q.baseId && /upgrade|add-on|scope change/i.test(q.title)) q.reviewLink = true;
        for (const u of s.updates.filter(u => u.jobId === j.id && u.sentAt)) {
          if (demo && !u.taskId && u.photos?.includes('asset:concrete-pad.jpg')) {
            u.taskId = j.tasks.find(t => t.title === 'Concrete pad')?.id || '';
          }
          s.publications.push({id:u.id, submissionId:u.id, jobId:j.id, taskId:u.taskId || '',
            at:u.sentAt, text:u.text, photos:[...(u.photos || [])], seenAt:u.sentAt <= (j.updSeenAt ?? j.clientSeenAt ?? 0) ? u.sentAt : null});
        }
        // A legacy in-app office reply resolves earlier questions. Broadcasts do not.
        const last = Math.max(0,...s.dms.filter(m => m.jobId === j.id && m.from === 'office' && !m.updId && !m.quoteId).map(m => m.at));
        for (const m of waiting(j,s)) if (m.at < last) m.handledAt = last;
      }
    }
  }
  function milestoneSteps(s,j,id) { return publicSteps(s,j).filter(t => t.milestoneId === id); }
  function crewName(s,t) {
    if (s.settings.showCrew !== true || !t || t.internal || !P.committed(t,s)) return '';
    return P.crewMember(t.ownerId,s)?.name || '';
  }
  const sender=s=>s.settings.senderName || P.companyName(s.settings);
  // Capture contact and branding values when sending so a later Settings edit
  // cannot change a previous message's sender or reply address.
  function senderFields(s,kind) {
    const st=s.settings, mail=kind==='email';
    return {senderName:sender(s),company:mail ? P.companyName(st) : '',replyTo:mail ? st.replyTo || '' : '',
      accent:mail && /^#[\da-f]{6}$/i.test(st.accent) ? st.accent : ''};
  }
  function signature(s,kind) {
    const st=s.settings;
    if (kind!=='email') return sender(s);
    if (typeof st.emailSignature==='string' && st.emailSignature.trim()) return st.emailSignature.trim();
    return [st.signoff,sender(s),P.companyName(st)!==sender(s)&&P.companyName(st),
      [st.phone,st.replyTo].filter(Boolean).join(' · ')].filter(Boolean).join('\n');
  }
  function outgoing(s,kind,body) {
    const closing=signature(s,kind);
    return {...senderFields(s,kind),body:body.trim()+'\n\n'+closing,...(kind==='email'?{emailSignature:closing}:{})};
  }
  function notification(s,j,channel,body,subject='') {
    const kind=channel==='sms'?'text':channel;
    return {...outgoing(s,kind,body),kind,subject,simulated:true,
      to:kind==='email'?j.email:j.phone,toName:j.client,address:j.address};
  }
  function progressReport(s,j,id) {
    const all = publicSteps(s,j), done = all.filter(t => t.status === 'done');
    const phase = j.milestones.find(m => m.id === id);
    const finished = (phase ? milestoneSteps(s,j,id) : done).filter(t => t.status === 'done');
    const next = P.progress(j,true,s).next;
    const visit = P.publicSchedule(j,s)[0];
    const label=t=>[t.title,crewName(s,t)].filter(Boolean).join(' · ');
    return {
      phase:phase?.name||'',done:done.length,total:all.length,completed:finished.map(label),
      status:next?.status==='doing'?'In progress':next?.status==='blocked'?'Waiting':'Up next',
      next:next?label(next):'',visit:visit?C.visitLabel(visit):'',
      url:C.portalUrl(j,phase?'home/milestone/'+id:'home')
    };
  }
  function summary(s,j,id='',report=progressReport(s,j,id)) {
    const {phase,done,total,completed,status,next,visit,url}=report;
    return [
      phase ? `${phase} is complete.` : `Project update for ${j.address}`,
      total ? `${done} of ${total} steps complete.` : 'Your plan is being prepared.',
      completed.length && `Completed: ${completed.join(', ')}.`,
      next && `${status}: ${next}.`,
      visit && `Next visit: ${visit}.`,
      `View your ${phase ? 'milestone' : 'project'}: ${url}`
    ].filter(Boolean).join('\n');
  }
  // Preserve the same public details in the formatted preview and plain text,
  // even after project steps, visits or company settings change.
  function progressEmail(s,j,id='') {
    const report=progressReport(s,j,id);
    return {...notification(s,j,'email',summary(s,j,id,report),id?'Milestone complete':'Project update'),report};
  }
  function queueMilestones(s,j,t) {
    if (t.status !== 'done' || !t.milestoneId || j.archived) return;
    const steps = milestoneSteps(s,j,t.milestoneId);
    if (!steps.some(x => x.id === t.id) || steps.some(x => x.status !== 'done')) return;
    const key = `${j.id}:${t.milestoneId}`;
    if (s.outbox.some(o => o.key === key)) return;
    s.outbox.push({key,jobId:j.id,milestoneId:t.milestoneId,...outgoing(s,'email',summary(s,j,t.milestoneId)),to:j.email,queuedAt:Date.now(),
      status:j.pauseEmail ? 'paused' : C.validEmail(j.email) ? 'queued' : 'missing'});
  }
  function sendQueued(s,key) {
    const o = s.outbox.find(x => x.key === key);
    C.require(o && o.status !== 'sent');
    const j = s.jobs.find(x => x.id === o.jobId);
    C.require(j);
    if (j.pauseEmail) return o.status = 'paused';
    if (!C.validEmail(j.email)) return o.status = 'missing';
    const steps = milestoneSteps(s,j,o.milestoneId);
    if (!steps.length || j.archived || steps.some(t => t.status !== 'done')) return o.status = 'held';
    if (!s.log.some(m => m.deliveryKey === key)) {
      const message=progressEmail(s,j,o.milestoneId);
      Object.assign(o,message);
      o.sentAt = Date.now();
      s.log.unshift({id:P.uid(),at:o.sentAt,jobId:j.id,...message,deliveryKey:key,milestoneId:o.milestoneId});
    }
    o.status = 'sent';
  }
  function decide(s,jobId,id,accept,reason,actor) {
    const j = s.jobs.find(x => x.id === jobId), q = s.quotes.find(x => x.id === id && x.jobId === jobId);
    C.require(j && !j.archived && actor === jobId && q?.status === 'sent' && !q.supersededBy && !q.reviewLink,
      'This revision is no longer available for a decision.');
    if (q.baseId) {
      C.require(s.quotes.some(x => x.id === q.baseId && x.jobId === jobId && x.status === 'accepted'), 'The original quote needs review.');
      if (accept && q.previousCents != null) C.require(baseTotal(s,q) === q.previousCents, 'The project price has changed. Ask the office for a revised quote.');
    }
    q.previousCents ??= q.baseId ? baseTotal(s,q) : 0;
    q.answeredAt = Date.now();
    q.decisionBy = j.customerId || j.id;
    q.decisionName = j.client;
    q.reason = accept ? '' : String(reason || '').trim();
    q.status = accept ? 'accepted' : 'declined';
    delete q.ackAt;
    if (!accept) return;
    q.releasedAt = q.answeredAt;
    let taskId = q.taskId||s.materials.find(m=>m.jobId===j.id&&m.quoteId===id&&m.taskId)?.taskId||'';
    if (q.proposedTask && !j.tasks.some(t => t.quoteId === id)) {
      taskId = P.uid();
      j.tasks.push({id:taskId,title:q.proposedTask,quoteId:id,milestoneId:q.proposedMilestone || P.phaseFor(q.proposedTask),
        ownerId:'',who:'',createdAt:q.answeredAt,status:'todo',description:'',internal:false});
    }
    if(taskId){
      q.taskId=taskId;
      for(const m of s.materials)if(m.jobId===j.id&&m.quoteId===id)m.taskId=taskId;
    }
    if(q.baseId){
      q.reviewSchedule=true;
      for(const a of s.appts.filter(a=>a.jobId===j.id&&a.taskId===taskId&&taskId&&P.upcoming(a)))a.needsReview=true;
    }
    if (q.proposedMaterial && !s.materials.some(m => m.jobId === j.id && m.quoteId === id)) {
      s.materials.push({id:P.uid(),jobId:j.id,taskId,quoteId:id,name:q.proposedMaterial,qty:q.proposedQty || '',
        supplier:'',needBy:q.needBy || '',status:'order',notes:''});
    }
  }
  Object.assign(C,{esc,publicSteps,published,visibleQuotes,baseTotal,thread,summary,milestoneSteps,sendQueued,decide,
    crewName,sender,senderFields,signature,outgoing,notification,progressEmail,
    portalUrl:(j,route) => (typeof location === 'undefined' ? '' : location.href.split(/[?#]/)[0]) +
      (globalThis.PoolWorkspace?.tour?'?tour=1&c=':'?c=')+encodeURIComponent(j.id)+'#/'+route});
  Object.assign(P,{initComms,waiting,badges,queueMilestones});
})();
(()=>{
  'use strict';
  const P = globalThis.Pools, C = P.comm, e = C.esc;
  const actions = {}, submits = {};
  const button = (name,label,id='',value='',style='btn ghost sm') =>
    `<button type="button" class="${style}" data-cm="${e(name)}" data-id="${e(id)}" data-value="${e(value)}">${e(label)}</button>`;
  const go = (path,label,style='cm-text') => button('go',label,path,'',style);
  const back = (path,label) => button('back','‹ '+label,path,'','cm-text');
  const pill = (label,variant='') => `<span class="cm-status ${variant}">${e(label)}</span>`;
  const field = (label,name,value='',extra='',type='text') =>
    `<label class="field">${e(label)}<input type="${type}" name="${name}" value="${e(value)}" ${extra}></label>`;
  const area = (label,name,value='',extra='') => `<label class="field">${e(label)}<textarea name="${name}" rows="3" ${extra}>${e(value)}</textarea></label>`;
  const option = (id,label,current) => `<option value="${e(id)}"${current === id ? ' selected':''}>${e(label)}</option>`;
  const choice = (label,name,choices,current) => `<label class="field">${e(label)}<select name="${name}">${choices.map(([id,label])=>option(id,label,current)).join('')}</select></label>`;
  const footer = (id,label) => `<button type="button" class="btn ghost" data-close>Cancel</button><button class="btn accent" type="submit" form="${e(id)}">${e(label)}</button>`;
  const modal = (title,body,buttons) => P.modal(title,`<div class="cm cm-stack">${body}</div>`,buttons);
  const editor = (title,cmd,jid,id,fields,submit) =>
    modal(title,`<form id="cm-form" data-cm-form="${cmd}" data-id="${e(jid)}" data-value="${e(id)}" class="cm-stack">${fields}</form>`,footer('cm-form',submit));
  const getJob = (s,id,roles=['admin'],write=true) => {
    const j = s.jobs.find(x => x.id === id);
    C.require(j && roles.includes(P.role) && (P.role === 'admin' || (P.role === 'customer' ? P.actor === id : P.canJob(j))) && (!write || !P.preview), 'This project is unavailable.');
    return j;
  };
  actions.back = path => P.back(path);
  Object.assign(C,{actions,submits,button,go,back,pill,field,area,option,choice,footer,modal,editor,getJob});
  if (typeof document === 'undefined') return;
  const handle = async (fn,el) => {
    try { await fn(el.dataset.id,el.dataset.value,el); }
    catch (err) { P.toast(err.message || 'Please try again.'); }
  };
  document.addEventListener('click',event => {
    const b = event.target.closest('button[data-cm]');
    if (b && actions[b.dataset.cm]) handle(actions[b.dataset.cm],b);
  });
  document.addEventListener('submit',event => {
    const form = event.target, fn = submits[form.dataset.cmForm];
    if (!fn) return;
    event.preventDefault();
    if (form.dataset.busy) return;
    form.dataset.busy = 'true';
    handle(fn,form).finally(() => delete form.dataset.busy);
  });
})();
