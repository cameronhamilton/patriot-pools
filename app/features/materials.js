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
    const when = onsite ? [m.deliveredAt && 'Received '+date(m.deliveredAt)] :
      [m.needBy && 'Needed by '+date(m.needBy),m.status === 'ordered' && m.deliveryDate && 'Delivery '+date(m.deliveryDate)];
    return `<div class="wk-row wk-split"><div class="wk-fill wk-stack wk-compact">
      <div class="wk-line"><span class="wk-title">${e(m.name)}</span>${quantity(m) ? e(quantity(m)) : ''}
        ${badge(statuses.find(([k]) => k === m.status)?.[1] || 'To order',onsite?'good':m.status==='order'?'warn':'sky')}
        ${m.qtyPending?badge('Quantity pending · '+date(m.qtyDue),'warn'):late ? badge('Overdue','alert') : ''}${admin() && m.needsReview ? badge('Review date','warn') : ''}</div>
      ${muted([m.supplier,admin() && m.orderRef ? 'Order '+m.orderRef : '',t?.title,...when].filter(Boolean).join(' · '))}
      ${productInfo(m) && !compact ? hint(productInfo(m)) : ''}
      ${admin() && !compact && m.notes ? muted(m.notes) : ''}
      </div><div class="wk-line">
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
      ${admin() && !j.archived ? btn('+ Add material','addMaterial',j.id,'accent sm') : ''}</div>
      ${rows.map(m => materialRow(m)).join('') || empty('No materials on this job yet.')}
      ${admin() && held.length ? `<div class="wk-row">${muted((held.length === 1 ? '1 item is' : held.length+' items are')+' waiting for the homeowner to approve a quote.')}
        ${link('View quotes','cust/'+j.id+'/quo')}</div>` : ''}</section>`;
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
      const status=document.querySelector('#workForm [name=status]');
      status.value='ordered';
      status.dispatchEvent(new Event('input',{bubbles:true}));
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
  function suggestions(key,id) {
    const names = [...new Set(P.state.materials.map(m => m[key]).filter(Boolean))].sort();
    return `<datalist id="${id}">${names.map(n => `<option value="${e(n)}"></option>`).join('')}</datalist>`;
  }
  function editMaterial(id='',jobId='') {
    const m = P.state.materials.find(x => x.id===id);
    const j = P.job(m?.jobId || jobId);
    if (!allowed(j) || (id && (!m || !materials(j).includes(m)))) return;
    if (worker() || j.archived) {
      if (!m) return;
      return P.modal('Material details',`<div class="work"><b>${e(j.address)}</b>${materialRow(m)}
        <div class="wk-line">${link('Open materials','jobs/'+j.id+'/materials')}
        <a class="wk-link" href="https://maps.google.com/?q=${encodeURIComponent(j.address)}" target="_blank" rel="noopener">Directions</a></div></div>`);
    }
    const f = dialog(m ? 'Edit material':'Add material', muted(j.address) +
      (m?.needsReview ? hint('Check the needed-by and delivery dates after the schedule change. Save to clear this reminder.','warn') : '') +
      input('Item name','name',m?.name,'text',req+' list="wkProducts" autocomplete="off"') + suggestions('name','wkProducts') +
      `<div class="wk-fields">
        ${input('Quantity','qty',m?.qty,'text','placeholder="e.g. 12"')}
        ${input('Unit','unit',m?.unit,'text','placeholder="boxes, ft, sets…"')}
        ${input('Supplier','supplier',m?.supplier,'text','list="wkSuppliers"')}${input('Order reference','orderRef',m?.orderRef)}
        ${select('For step','taskId',[['','No step'],...tasks(j).map(t => [t.id,t.title])],m?.taskId,true)}
        ${input('Needed by','needBy',m?.needBy,'date')}${input('Confirmed delivery','deliveryDate',m?.deliveryDate,'date')}
      </div>` + suggestions('supplier','wkSuppliers') +
      '<div id="wkDeliveryHint"></div>' +
      select('Order status','status',statuses,m?.status || 'order') +
      `<div id="wkQtyPending" class="wk-stack">${check('Quantity still to be confirmed','qtyPending',m?.qtyPending)}<div>${input('Check the quantity by','qtyDue',m?.qtyDue,'date')}</div></div>` +
      `<details class="wk-detail" ${m?.status === 'delivered' || m?.installedProduct ? 'open':''}>
        <summary>Installation &amp; warranty</summary>
        <div class="wk-fields">
          ${input('Installed product','installedProduct',m?.installedProduct,'text','',true)}
          ${input('Installation date','installedDate',m?.installedDate,'date')}${input('Model','model',m?.model)}
          ${input('Serial number','serial',m?.serial)}${input('Lot number','lot',m?.lot)}
        </div></details>` + area('Order notes','notes',m?.notes), 'Save material', data => {
        ensure(data.name,'Enter a product name.');
        data.qtyPending=data.status!=='order'&&!P.completeQty(data)&&!!data.qtyPending;
        ensure(data.status==='order'||P.completeQty(data)||data.qtyPending&&data.qtyDue>=P.ymd(),
          'Enter an amount and unit, or mark quantity pending and set a follow-up date.');
        if(!data.qtyPending)data.qtyDue='';
        ensure(data.status !== 'order' || !data.deliveryDate, 'Mark the material Ordered before confirming a delivery.');
        ensure(!data.installedDate || data.installedProduct,'Enter the installed product for this date.');
        ensure(!data.installedDate || data.status === 'delivered','Mark the product On site before recording installation.');
        return P.commit(m ? 'Material updated':'Material added',s => {
          const job = current(s,j.id,true);
          const row = m ? materials(job,s).find(x => x.id === id) : {id:P.uid(),jobId:j.id,status:'order'};
          ensure(row && (!data.taskId || tasks(job,s).some(t => t.id===data.taskId)));
          const {status,...detail} = data;
          mark(row,status);
          Object.assign(row,detail,{needsReview:false});
          if (!m) s.materials.push(row);
        },{jobId:j.id,detail:materialText(data),undo:true,close:true});
      }, m && m.status === 'order' && !m.quoteId ? btn('Remove item','removeMaterial',m.id,'danger sm') : '');
    const fields = f.elements;
    const showHint = () => {
      const a = fields.taskId.value && W.visits(j).find(v => v.taskId === fields.taskId.value);
      const box = f.querySelector('#wkDeliveryHint');
      box.hidden = !a;
      if (!a) return;
      const before = new Date(a.date+'T12:00:00');
      before.setDate(before.getDate()-1);
      box.innerHTML = muted('Scheduled for '+date(a.date)) + '<button type="button" class="wk-link">Use previous day for needed by</button>';
      box.querySelector('button').onclick = () => { fields.needBy.value = P.ymd(before); };
    };
    // An order without an amount needs a date to confirm it. Nothing else does.
    const pending = f.querySelector('#wkQtyPending');
    const showPending = () => {
      pending.hidden = fields.status.value === 'order' || (!!P.completeQty({qty:fields.qty.value,unit:fields.unit.value}) && !fields.qtyPending.checked);
      pending.lastElementChild.hidden = !fields.qtyPending.checked;
    };
    f.addEventListener('input',showPending);
    showPending();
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
    const count = (n,one,many=one+'s') => n ? n+' '+(n===1?one:many) : '';
    const f = dialog(j.handoverAt?'Close job':'Hand over or close',`<div class="wk-title">${e(j.address)}</div>`+
      (open ? hint('Still open · '+[count(pending,'step'),count(remaining,'material'),count(scheduled,'visit'),count(decisions,'quote'),count(materials(j).filter(m=>m.qtyPending).length,'unconfirmed quantity','unconfirmed quantities')].filter(Boolean).join(', '),'warn') : '')+
      (j.handoverAt ? hint('Handover recorded '+date(j.handoverAt),'good') :
        check('Handed over to the homeowner','handover',!open)) +
      check('Close job','archive',!!j.handoverAt) +
      (open ? '<div id="wkFollow" class="wk-stack">'+hint('Choose who finishes the open work and when.')+
        select('Follow-up owner','followOwner',[['','Choose a person'],...W.people()],j.partial?.ownerId||j.leadId)+
        input('Follow-up date','followDate',j.partial?.date,'date')+
        '</div><div id="wkSettled">'+check('The remaining work is settled or no longer needed','resolved',false)+'</div>' : '')+
      area('Notes','note')+
      muted('A closed job keeps its history, visits and warranty details. You can reopen it at any time.'),
      'Save',data => {
        ensure(data.handover || data.archive,'Choose handed over, close job, or both.');
        if(open){
            ensure(data.note,'Note what happens to the open work.');
            if(data.archive)ensure(!data.handover&&data.resolved,'A job handed over with open work stays open. To close it instead, untick handed over and confirm the remaining work is settled.');
            else ensure(data.followOwner&&data.followDate>=P.ymd(),'Choose who follows up and a date.');
          }
        return P.commit(data.archive ? 'Job closed' : 'Handover recorded',s => {
          const job = current(s,id,true), at = Date.now();
          if(data.handover && open)job.partial={ownerId:data.followOwner,date:data.followDate,at,note:data.note};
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
    // Ask only for what the chosen outcome needs.
    const sync = () => {
      const handover = !!f.elements.handover?.checked, archive = f.elements.archive.checked;
      f.querySelector('#wkFollow').hidden = !handover;
      f.querySelector('#wkSettled').hidden = handover || !archive;
    };
    if (open) { f.addEventListener('change',sync); sync(); }
  }
  function reopen(id) {
    if (!admin()) return;
    P.commit('Job reopened',s => {
      const j = s.jobs.find(x => x.id===id);
      ensure(j?.archived);
      if (!(j.closeouts || []).some(x => x.archived && x.at===j.closedAt)) {
        (j.closeouts ||= []).push({at:j.closedAt || null,archived:true,client:j.client,address:j.address,
          handoverAt:j.handoverAt,products:structuredClone(materials(j,s)),note:'Closed earlier'});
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
      events.push({label:'Site update · '+u.text,at:u.at,actor:u.by,link:link('View update'+(u.photos.length ? ' · '+u.photos.length+(u.photos.length===1?' photo':' photos'):''),'cust/'+j.id+'/upd/'+u.id)});
    }
    for (const q of P.state.quotes.filter(q => q.jobId === j.id && ['accepted','declined'].includes(q.status))) {
      events.push({label:q.title+' · '+q.status,at:q.answeredAt,link:link('View decision','cust/'+j.id+'/quo/'+q.id)});
    }
    for (const t of tasks(j).filter(t => t.status === 'done' && !events.some(x => x.at===t.doneAt && x.label.includes(t.title)))) {
      events.push({label:'Completed · '+t.title,at:t.doneAt,actor:t.doneBy || ''});
    }
    events.sort((a,b) => (b.at||0)-(a.at||0));
    const feed = list => list.map(x => `<div><strong>${e(x.label)}</strong>${muted([fullDate(x.at),x.actor].filter(Boolean).join(' · '))}${x.link || ''}</div>`).join('');
    const products = list => list.map(m => `<div class="wk-row">${e(materialText(m))}
      ${muted([m.orderedAt && 'Ordered '+date(m.orderedAt),m.deliveredAt && 'Received '+date(m.deliveredAt)].filter(Boolean).join(' · '))}</div>`).join('');
    return `<div class="wk-stack">
      ${found.length?`<section class="wk-section wk-pad"><h2>Matching products</h2>${products([...new Map(found.map(m=>[materialText(m),m])).values()])}</section>`:''}
      <section class="wk-section wk-pad wk-stack"><div class="wk-split"><h2>Handover</h2>
        ${!j.archived ? btn('Hand over or close','closeout',j.id) : badge('Read-only','good')}</div>
        ${closeouts(j).reverse().map(x => `<details class="wk-detail wk-rule">
          <summary>${x.archived?'Closed':x.partial?'Partial handover':'Handover'} · ${e(fullDate(x.at))} ${e(x.by)}</summary>
          ${muted([x.client,x.address].filter(Boolean).join(' · '))}${x.partial?muted('Follow up · '+(P.person(x.partial.ownerId)?.name||'Office')+' · '+date(x.partial.date)):''}${x.note ? hint(x.note) : ''}${products(snapshot(x))}</details>`).join('') ||
          muted(j.archived ? 'Closed · '+fullDate(j.closedAt) : 'Not handed over yet.')}
      </section>
      <details class="wk-section wk-fold" ${j.archived || query ? 'open' : ''}><summary>Materials &amp; warranty · ${materials(j).length}</summary>
        ${products(materials(j)) || empty('No products recorded.')}</details>
      <section class="wk-section wk-pad wk-stack"><h2>Job activity</h2><div class="wk-event-feed">
        ${feed(events.slice(0,6)) || muted('No activity yet.')}</div>
        ${events.length > 6 ? `<details class="wk-older"><summary>Earlier activity · ${events.length-6}</summary><div class="wk-event-feed">${feed(events.slice(6))}</div></details>` : ''}</section>
    </div>`;
  }
  Object.assign(W,{materialText,materials,materialRow,materialPanel,historyPanel,searchText,quantity});
  Object.assign(W.actions,{material:id => editMaterial(id),addMaterial:id => editMaterial('',id),
    received:id => receive(id,'delivered'),ordered:id => receive(id,'ordered'),removeMaterial,closeout,reopen});
  P.editMaterial = editMaterial;
})();
