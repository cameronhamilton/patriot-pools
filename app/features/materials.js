(() => {
  'use strict';
  const P = globalThis.Pools, W = P.work;
  const {admin,worker,allowed,current,ensure,tasks,owner,lead,date,e,btn,link,badge,empty,muted,hint,
    input,area,select,check,req,dialog} = W;
  const statuses = [['order','To order'],['ordered','Ordered'],['delivered','On site']];
  const quantity = m => [m.qty,m.unit].filter(Boolean).join(' ');
  const productInfo = m => [m.installedProduct,m.installedDate && date(m.installedDate),
    m.model && 'Model '+m.model,m.serial && 'Serial '+m.serial,m.lot && 'Lot '+m.lot].filter(Boolean).join(' · ');
  const materials = (j,s=P.state) => s.materials.filter(m => m.jobId === j.id && P.committed(m,s) &&
    (!m.taskId || tasks(j,s).some(t => t.id === m.taskId))).sort((a,b) =>
    Number(a.status === 'delivered') - Number(b.status === 'delivered') || (a.needBy || 'z').localeCompare(b.needBy || 'z'));
  function materialText(m) {
    return [m.name,quantity(m),m.supplier,m.orderRef,productInfo(m)].filter(Boolean).join(' · ');
  }
  function year(at) { return at ? new Date(at).getFullYear() : ''; }
  // Older closeout summaries may not have a product snapshot.
  const closeouts = j => Array.isArray(j.closeouts) ? j.closeouts.filter(Boolean) : [];
  const snapshot = x => Array.isArray(x.products) ? x.products.filter(Boolean) : [];
  function searchText(j) {
    const names = j.memberIds.map(id => P.person(id)?.name);
    const all = [j.address,j.client,j.number,j.displayLabel,...j.milestones.filter(m=>tasks(j).some(t=>t.milestoneId===m.id)).map(m=>m.name),lead(j),...names,...tasks(j).flatMap(t => [t.title,owner(t)]),
      ...W.visibleNotes(j).map(n => n.text),...materials(j).map(m => worker() ? m.name : materialText(m))];
    if (admin()) all.push(j.email,j.phone,j.notes,year(j.closedAt),year(j.handoverAt),
      ...closeouts(j).flatMap(x => [year(x.at),x.address,x.client,...snapshot(x).map(materialText)]));
    return all.filter(Boolean).join(' ').toLowerCase();
  }
  function materialRow(m,compact=false) {
    const j = P.job(m.jobId);
    const t = j.tasks.find(t => t.id === m.taskId);
    const onsite = m.status === 'delivered';
    const canEdit = admin() && !j.archived;
    const late = m.needBy && !onsite && m.needBy < P.ymd();
    const delivery = !onsite && m.status === 'ordered' && m.deliveryDate;
    const when = onsite ? [m.deliveredAt && 'Received '+date(m.deliveredAt)] :
      [m.needBy && m.needBy!==delivery && 'Needed by '+date(m.needBy),delivery && (delivery===m.needBy?'Delivery due ':'Delivery ')+date(delivery)];
    return `<div class="wk-row material-row">
      <div class="material-copy"><div class="wk-line"><span class="wk-title">${e(m.name)}</span>${quantity(m) ? e(quantity(m)) : ''}
        ${badge(statuses.find(([k]) => k === m.status)?.[1] || 'To order',onsite?'good':m.status==='order'?'warn':'sky')}
        ${m.qtyPending?badge('Quantity pending · '+date(m.qtyDue),'warn'):late ? badge('Overdue','alert') : ''}${admin() && m.needsReview ? badge('Review date','warn') : ''}</div>
      ${muted([m.supplier,admin() && m.orderRef ? 'Order '+m.orderRef : '',t?.title,...when].filter(Boolean).join(' · '))}
      ${productInfo(m) && !compact ? hint(productInfo(m)) : ''}
      ${admin() && !compact && m.notes ? muted(m.notes) : ''}</div>
      <div class="wk-line material-actions">
        ${canEdit ? btn(onsite && !m.installedProduct ? 'Record installation':'Edit material','material',m.id) : ''}
        ${canEdit && m.status==='order' ? btn('Mark ordered','ordered',m.id) : ''}
        ${!j.archived && m.status==='ordered' ? btn('Mark on site','received',m.id) : ''}
      </div>
    </div>`;
  }
  function materialPanel(j) {
    const rows = materials(j);
    const held = P.state.materials.filter(m => m.jobId === j.id && !rows.includes(m) && P.state.quotes.find(q => q.id === m.quoteId)?.status !== 'declined');
    return `<section class="wk-section">
      <div class="wk-panel-head wk-split"><h2>Materials · ${rows.length}</h2>
      ${admin() && !j.archived ? W.addButton('material','addMaterial',j.id) : ''}</div>
      ${rows.map(m => materialRow(m)).join('') || empty('No materials on this job yet.')}
      ${admin() && held.length ? `<div class="wk-row wk-split material-review">
        <span>${held.length} proposed ${held.length===1?'item is':'items are'} awaiting approval before ordering.</span>
        ${link('Review scope','cust/'+j.id+'/quo')}</div>` : ''}</section>`;
  }
  function mark(m,status) {
    if (m.status !== status) {
      if (status === 'ordered') m.orderedAt = Date.now();
      if (status === 'order') {
        m.orderedAt = null;
        m.deliveryDate = '';
      }
      m.deliveredAt = status === 'delivered' ? Date.now() : null;
      m.status = status;
    }
  }
  function receive(id,status) {
    const m = P.state.materials.find(x => x.id === id);
    if (!m || !allowed(P.job(m.jobId))) return;
    if(status==='ordered' && !P.completeQty(m)){
      editMaterial(id);
      document.querySelector('#workForm [name=status]').value='ordered';
      document.querySelector('#workForm [name=qty]').focus();
      return;
    }
    P.commit(status === 'ordered' ? 'Material ordered' : 'Delivery received',s => {
      const j = current(s,m.jobId);
      const row = materials(j,s).find(x => x.id === id);
      ensure(row && ((status === 'ordered' && admin() && row.status === 'order') ||
        (status === 'delivered' && row.status === 'ordered')), 'The order status changed. Review this item.');
      mark(row,status);
    },{jobId:m.jobId,detail:[m.name,quantity(m),m.supplier].filter(Boolean).join(' · '),undo:true,close:true});
  }
  function editMaterial(id='',jobId='') {
    const m = P.state.materials.find(x => x.id===id);
    const j = P.job(m?.jobId || jobId);
    const pickJob = !id && !jobId && admin();
    if (!pickJob && (!allowed(j) || (id && (!m || !materials(j).includes(m))))) return;
    if (worker() || j?.archived) {
      if (!m) return;
      return P.modal('Material details',`<div class="work"><b>${e(j.address)}</b>${materialRow(m)}
        <div class="wk-line">${link('Open materials','jobs/'+j.id+'/materials')}
        <a class="wk-link" href="https://maps.google.com/?q=${encodeURIComponent(j.address)}" target="_blank" rel="noopener">Directions</a></div></div>`);
    }
    const jobs = pickJob ? P.state.jobs.filter(job=>!job.archived) : [];
    if (pickJob && !jobs.length) {
      return P.modal('Add material','<p>Create an open job first so its materials and orders stay together.</p>',
        '<button type="button" class="btn ghost" data-close>Cancel</button>'+btn('+ New job','job','','accent'));
    }
    const jobField = pickJob ? select('Job','jobId',[['','Choose an open job'],
      ...jobs.map(job=>[job.id,[job.address,job.client].filter(Boolean).join(' · ')])],'',false,'required') : muted(j.address);
    const steps = job => [['','No step'],...(job ? tasks(job).map(t => [t.id,t.title]) : [])];
    const f = dialog('material', m ? 'Edit material':'Add material', jobField +
      (m?.needsReview ? hint('Check the needed-by and delivery dates after the schedule change. Save to clear this reminder.','warn') : '') +
      input('Item name','name',m?.name,'text',req) +
      `<div class="wk-fields">
        ${select(m ? 'Order status · corrections':'Order status','status',statuses,m?.status || 'order')}
        ${select('For step','taskId',steps(j),m?.taskId,false,pickJob?'disabled':'')}
        ${input('Quantity','qty',m?.qty,'text','placeholder="e.g. 12"')}
        ${input('Unit','unit',m?.unit,'text','placeholder="boxes, ft, sets…"')}
        ${input('Supplier','supplier',m?.supplier)}${input('Order reference','orderRef',m?.orderRef)}
        ${input('Needed by','needBy',m?.needBy,'date')}${input('Confirmed delivery','deliveryDate',m?.deliveryDate,'date')}
      </div>` +
      check('Quantity pending · set a follow-up date','qtyPending',m?.qtyPending)+
      input('Quantity follow-up','qtyDue',m?.qtyDue,'date')+
      '<div id="wkDeliveryHint"></div>' +
      `<details class="wk-detail" ${m?.status === 'delivered' || m?.installedProduct ? 'open':''}>
        <summary>Installation &amp; warranty</summary>
        <div class="wk-fields">
          ${input('Installed product','installedProduct',m?.installedProduct,'text','',true)}
          ${input('Installation date','installedDate',m?.installedDate,'date')}${input('Model','model',m?.model)}
          ${input('Serial number','serial',m?.serial)}${input('Lot number','lot',m?.lot)}
        </div></details>` + area('Order notes','notes',m?.notes), 'Save material', data => {
        const selectedId = j?.id || data.jobId;
        ensure(selectedId,'Choose an open job.');
        ensure(data.name,'Enter a product name.');
        data.qtyPending=data.status!=='order'&&!P.completeQty(data)&&!!data.qtyPending;
        ensure(data.status==='order'||P.completeQty(data)||data.qtyPending&&data.qtyDue>=P.ymd(),
          'Enter an amount and unit, or mark quantity pending and set a follow-up date.');
        if(!data.qtyPending)data.qtyDue='';
        ensure(data.status !== 'order' || !data.deliveryDate, 'Mark the material Ordered before confirming a delivery.');
        ensure(!data.installedDate || data.installedProduct,'Enter the installed product for this date.');
        ensure(!data.installedDate || data.status === 'delivered','Mark the product On site before recording installation.');
        const saved = P.commit(m ? 'Material updated':'Material added',s => {
          const job = current(s,selectedId,true);
          const row = m ? materials(job,s).find(x => x.id === id) : {id:P.uid(),jobId:job.id,status:'order'};
          ensure(row && (!data.taskId || tasks(job,s).some(t => t.id===data.taskId)));
          const {status,jobId,...detail} = data;
          mark(row,status);
          Object.assign(row,detail,{needsReview:false});
          if (!m) s.materials.push(row);
        },{jobId:selectedId,detail:materialText(data),undo:true,close:true});
        if (saved && pickJob && P.route[1]!=='all') {
          const received = data.status==='delivered';
          if (received !== (P.route[1]==='received')) P.go(received?'materials/received':'materials',true);
        }
        return saved;
      }, m && m.status === 'order' && !m.quoteId ? btn('Remove item','removeMaterial',m.id,'danger sm') : '');
    const fields = f.elements;
    const showHint = () => {
      const job = j || P.job(fields.jobId.value);
      const a = job && fields.taskId.value && W.visits(job).find(v => v.taskId === fields.taskId.value);
      const box = f.querySelector('#wkDeliveryHint');
      box.hidden = !a;
      if (!a) return;
      const before = new Date(a.date+'T12:00:00');
      before.setDate(before.getDate()-1);
      box.innerHTML = muted('Scheduled for '+date(a.date)) + '<button type="button" class="wk-link">Use previous day for needed by</button>';
      box.querySelector('button').onclick = () => { fields.needBy.value = P.ymd(before); };
    };
    if (pickJob) fields.jobId.onchange = () => {
      const job = P.job(fields.jobId.value);
      fields.taskId.innerHTML = W.options(steps(job));
      fields.taskId.disabled = !job;
      showHint();
    };
    fields.taskId.onchange = showHint;
    showHint();
  }
  function removeMaterial(id) {
    const m = P.state.materials.find(x => x.id === id);
    if (!m || !admin()) return;
    P.commit('Material removed',s => {
      const item = materials(current(s,m.jobId,true),s).find(x => x.id===id);
      ensure(item && item.status==='order' && !item.quoteId);
      s.materials = s.materials.filter(x => x.id !== id);
    },{jobId:m.jobId,detail:m.name,undo:true,close:true});
  }

  function closeout(id) {
    const j = P.job(id);
    if (!admin() || !j || j.archived) return;
    const pending = tasks(j).filter(t => t.status !== 'done').length;
    const remaining = materials(j).filter(m => m.status !== 'delivered').length;
    const scheduled = W.visits(j).filter(a => !a.outcome && (a.date>=P.ymd() || a.type==='inspection' && !j.tasks.some(t=>t.id===a.taskId&&t.status==='done'))).length;
    const decisions=P.state.quotes.filter(q=>q.jobId===j.id&&q.status==='sent').length;
    const open = pending || remaining || scheduled || decisions || materials(j).some(m=>m.qtyPending);
    dialog('closeout', 'Job closeout',`<div class="wk-title">${e(j.address)}</div>`+
      (open ? hint([pending+' open steps',remaining+' outstanding materials',scheduled+' scheduled visits',decisions+' pending quotes',materials(j).filter(m=>m.qtyPending).length+' unconfirmed quantities'].join(' · '),'warn') : '')+
      (j.handoverAt ? hint('Handover recorded '+date(j.handoverAt),'good') :
        check('Record handover to the homeowner','handover',!open)) +
      check('Archive job and remove from Active Jobs','archive',!!j.handoverAt) +
      (open ? hint('Open work requires a partial handover with an owner and follow-up. For archive only, document how remaining work was resolved or transferred.')+
        W.memberSelect('Follow-up owner','followOwner',j.partial?.ownerId||P.crewMember(j.leadId)?.id,'Choose a person')+
        input('Follow-up date','followDate',j.partial?.date,'date')+
        check('For archive only · remaining work resolved or transferred','resolved',false) : '')+
      area('Handover or closeout notes','note')+
      muted('Archiving retains the project history, appointments and warranty details. Reopen the job to make further changes.'),
      'Save closeout',data => {
        ensure(data.handover || data.archive,'Select handover or archive.');
        if(open){
            ensure(data.note,'Record a disposition for each outstanding item.');
            if(data.archive)ensure(!data.handover&&data.resolved,'Keep a partial handover open. Confirm disposition to archive without handover.');
            else ensure(data.followOwner&&data.followDate>=P.ymd(),'Choose a follow-up owner and date for partial handover.');
          }
        return P.commit(data.archive ? 'Job archived' : 'Handover recorded',s => {
          const job = current(s,id,true), at = Date.now();
          if(data.handover && open)job.partial={ownerId:W.memberId(s,data.followOwner,data),date:data.followDate,at,note:data.note};
          else if(data.handover)job.handoverAt=at;
          if(!open||data.archive)delete job.partial;
          if (data.archive) {
            job.archived = true;
            job.closedAt = at;
            s.board.jobIds = s.board.jobIds.filter(x => x !== id);
          }
          (job.closeouts ||= []).push({at,partial:job.partial,by:P.actorName(),handoverAt:job.handoverAt,archived:job.archived,
            note:data.note,address:job.address,client:job.client,products:structuredClone(materials(job,s))});
        },{jobId:id,close:true,undo:true,detail:data.note});
      });
  }
  function reopen(id) {
    if (!admin()) return;
    P.commit('Job reopened',s => {
      const j = s.jobs.find(x => x.id===id);
      ensure(j?.archived);
      if (!(j.closeouts || []).some(x => x.archived && x.at===j.closedAt)) {
        (j.closeouts ||= []).push({at:j.closedAt || null,archived:true,client:j.client,address:j.address,
          handoverAt:j.handoverAt,products:structuredClone(materials(j,s)),note:'Previous closeout'});
      }
      j.archived=false;
      j.closedAt=null;
      j.handoverAt=null;
    },{jobId:id,undo:true});
  }
  const fullDate = at => at ? new Date(at).toLocaleString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}) : 'Date unavailable';
  function historyPanel(j) {
    let query='';
    if(P.route[3]==='product'){
      try{query=decodeURIComponent(P.route.slice(4).join('/')).toLowerCase()}catch{}
    }
    const found=query?[...closeouts(j).flatMap(snapshot),...materials(j)].filter(m=>materialText(m).toLowerCase().includes(query)):[];
    if (!admin()) return '';
    const events = j.history.map(({label,detail,actor,at}) => ({
      label:[label,detail].filter(Boolean).join(' · ') || 'Job updated', actor, at
    }));
    for (const u of P.state.updates.filter(u => u.jobId === j.id)) {
      events.push({label:'Site update · '+u.text,at:u.at,actor:u.by,link:link('View update'+(u.photos.length ? ' · '+u.photos.length+' photos':''),'cust/'+j.id+'/upd/'+u.id)});
    }
    for (const q of P.state.quotes.filter(q => q.jobId === j.id && ['accepted','declined'].includes(q.status))) {
      events.push({label:q.title+' · '+q.status,at:q.answeredAt,link:link('View decision','cust/'+j.id+'/quo/'+q.id)});
    }
    for (const t of tasks(j).filter(t => t.status === 'done' && !events.some(x => x.at===t.doneAt && x.label.includes(t.title)))) {
      events.push({label:'Completed · '+t.title,at:t.doneAt,actor:t.doneBy || ''});
    }
    events.sort((a,b) => (b.at||0)-(a.at||0));
    const products = list => list.map(m => {
      const supply = [quantity(m),m.supplier,m.orderRef].filter(Boolean).join(' · ');
      const dates = [m.orderedAt && 'Ordered '+date(m.orderedAt),m.deliveredAt && 'Received '+date(m.deliveredAt)].filter(Boolean);
      return `<div class="wk-row warranty-row">
        <div><b>${e(m.name)}</b>${supply?muted(supply):''}</div>
        ${productInfo(m)?`<div>${e(productInfo(m))}</div>`:''}
        ${dates.length?muted(dates.join(' · ')):''}
      </div>`;
    }).join('');
    return `<div class="wk-stack job-history">
      ${found.length?`<section class="wk-section wk-pad"><h2>Matching products</h2>${products([...new Map(found.map(m=>[materialText(m),m])).values()])}</section>`:''}
      <section class="wk-section wk-pad wk-stack"><div class="wk-split"><h2>Handover &amp; closeout</h2>
        ${!j.archived ? btn('Review handover & archive','closeout',j.id,'accent sm') : badge('Read-only','good')}</div>
        ${closeouts(j).reverse().map(x => `<details class="wk-detail wk-rule">
          <summary>${x.archived?'Archived':x.partial?'Partial handover':'Handover'} · ${e(fullDate(x.at))} ${e(x.by)}</summary>
          ${muted([x.client,x.address].filter(Boolean).join(' · '))}${x.partial?muted('Follow up · '+(P.person(x.partial.ownerId)?.name||'Office')+' · '+date(x.partial.date)):''}${x.note ? hint(x.note) : ''}${products(snapshot(x))}</details>`).join('') ||
          muted(j.archived ? 'Archived · '+fullDate(j.closedAt) : 'No prior handover recorded.')}
      </section>
      <section class="wk-section"><div class="wk-panel-head"><h2>Materials &amp; warranty</h2></div>
        ${products(materials(j)) || empty('No products recorded.')}</section>
      <section class="wk-section wk-pad wk-stack"><h2>Job activity</h2><div class="wk-event-feed">
        ${events.map(x => `<div><strong>${e(x.label)}</strong>${muted([fullDate(x.at),x.actor].filter(Boolean).join(' · '))}${x.link || ''}</div>`).join('') || muted('No activity yet.')}</div></section>
    </div>`;
  }
  Object.assign(W,{materialText,materials,materialRow,materialPanel,historyPanel,searchText,quantity});
  Object.assign(W.actions,{material:id => editMaterial(id),addMaterial:id => editMaterial('',id),
    received:id => receive(id,'delivered'),ordered:id => receive(id,'ordered'),removeMaterial,closeout,reopen});
  P.editMaterial = editMaterial;
})();
