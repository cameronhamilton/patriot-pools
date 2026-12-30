(()=>{
  'use strict';
  const P=globalThis.Pools, C=P.comm;
  const {esc:e,button:b,go,pill,actions,submits,getJob,editor,modal,field,choice,area,money}=C;
  const route=j=>'cust/'+j.id+'/quo';
  const status={draft:'Draft',sent:'Waiting for a decision',accepted:'Accepted',declined:'Declined',superseded:'Superseded'};
  const byId=(s,j,id)=>s.quotes.find(q=>q.id===id&&q.jobId===j.id);
  const allowed=(j,id)=>P.role==='admin'?byId(P.state,j,id):C.visibleQuotes(P.state,j).find(q=>q.id===id);
  const acceptedBases=(s,j)=>s.quotes.filter(q=>q.jobId===j.id&&q.status==='accepted'&&!q.baseId);
  function breakdown(s,q) {
    // A migrated accepted add-on is already included in the aggregate.
    const prior=q.previousCents??(C.baseTotal(s,q)-(q.baseId&&q.status==='accepted'?(q.cents||0):0));
    const fact=(title,value)=>`<div class="cm-tight"><small>${e(title)}</small><strong>${e(value)}</strong></div>`;
    return `<div class="cm-tight"><h3>${e(q.title)}</h3><small>Revision ${q.version} · ${C.date(q.date)}</small></div>
      <div class="cm-tight"><strong>${q.baseId?'Changes to scope':'Scope of work'}</strong><p class="cm-copy">${e(q.scope||q.title)}</p></div>
      ${q.baseId?`<small>Original agreement · ${e(s.quotes.find(x=>x.id===q.baseId&&x.jobId===q.jobId)?.title||'Review required')}</small>`:''}
      <div class="cm-facts">${q.baseId ? fact('Before this change',money(prior))+fact('Price difference',money(q.cents))+
        fact('Revised total',money(q.cents==null?null:prior+q.cents)):fact('Quote amount',money(q.cents))}</div>
      <div class="cm-tight"><strong>Schedule impact</strong><p class="cm-copy">${e(q.impact||'No change specified')}</p></div>
      ${q.fileId?b('quote-file','Open '+(q.fileName||'attachment'),q.jobId,q.id):''}`;
  }
  function quoteMessage(q) {
    return `${q.title} · revision ${q.version}\n${q.scope||q.title}\n${q.baseId?
      `Price difference: ${money(q.cents)}\nRevised total: ${money(q.cents==null?null:q.previousCents+q.cents)}`:`Amount: ${money(q.cents)}`}\nSchedule impact: ${q.impact||'No change specified.'}`;
  }
  function saveRevision(s,j,previousId,values,file) {
    const old=previousId&&byId(s,j,previousId);
    C.require(!j.archived&&(!previousId||old&&!old.supersededBy&&old.status!=='accepted'));
    const base=values.baseId&&acceptedBases(s,j).find(x=>x.id===values.baseId);
    C.require(!values.baseId||base,'Select an accepted original quote.');
    C.require(!old?.baseId || values.baseId===old.baseId,'A change must stay linked to its original quote.');
    C.require(!values.taskId||(!values.proposedTask.trim()&&P.visibleTasks(j,s).some(t=>t.id===values.taskId)),'Choose one existing public step or enter a new step.');
    const cents=C.cents(values.amount);
    C.require(values.title.trim() && (base||cents>=0),'Enter a title and a valid price.');
    const id=P.uid();
    const q={id,jobId:j.id,familyId:old?.familyId||id,baseId:values.baseId || '',version:(old?.version||0)+1,
      title:values.title.trim(),cents,amount:cents/100,date:P.ymd(),scope:values.scope.trim(),impact:values.impact.trim(),
      taskId:values.taskId||'',estimate:values.estimate||[],proposedTask:values.proposedTask.trim(),proposedMaterial:values.proposedMaterial.trim(),proposedQty:values.proposedQty.trim(),
      proposedMilestone:values.proposedMilestone||'other',needBy:values.needBy,status:'draft',fileId:'',fileName:'',fileType:'',...file};
    q.previousCents=q.baseId?C.baseTotal(s,q):0;
    C.require(q.previousCents+cents>=0,'This change would reduce the total below zero.');
    if(old) {
      if(old.status!=='declined') old.status='superseded';
      old.supersededBy=id;
      // Preserve the captured decision and migrate only still-unreleased dependencies.
      for (const item of [...j.tasks,...j.notesList,...s.materials.filter(m=>m.jobId===j.id)]) {
        if(item.quoteId===old.id){item.quoteId=q.id;if(s.materials.includes(item)&&q.taskId)item.taskId=q.taskId;}
      }
    }
    s.quotes.push(q);
    return q;
  }
  // Office-only worksheet. Rates are entered by the estimator for this draft.
  const items=['Pool shell','Decking','Interior finish','Equipment','Extras'];
  function estimateFields(q){
    const lines=q?.estimate||[];
    return `<details class="op-estimate"><summary>Initial estimate calculator</summary>
    <p>Enter your own quantities and rates. Only the quote amount and scope go to the customer.</p>
    ${items.map((name,i)=>`<div class="op-est-line"><b>${name}</b>
      ${field('Quantity','qty'+i,lines[i]?.qty,'min="0" step=".01"','number')}
      ${field('Rate ($)','rate'+i,lines[i]?.rate,'min="0" step=".01"','number')}</div>`).join('')}
    <div class="spread"><output id="estimateTotal"></output><button type="button" class="btn ghost sm" id="useEstimate">Use estimate</button></div></details>`;
  }
  function worksheet(form){
    return items.map((name,i)=>({name,qty:form.elements['qty'+i].value,rate:form.elements['rate'+i].value}));
  }
  function quoteEditor(j,q,baseId) {
    const bases=acceptedBases(P.state,j);
    const linked=q?.baseId||baseId||'';
    const related=P.state.materials.filter(m=>m.jobId===j.id&&m.quoteId&&m.quoteId===q?.id);
    const fields=choice('Original quote','baseId',[['','New base quote'],...bases.map(x=>[x.id,x.title+' · '+money(x.cents)])],linked)+
      field('Title','title',q?.title,'required maxlength="180"')+area('Scope of work or changes','scope',q?.scope,'maxlength="3000"')+
      field('Amount or price difference ($)','amount',q?.cents!=null?(q.cents/100).toFixed(2):'','required step="0.01" inputmode="decimal"','number')+
      (!linked?estimateFields(q):'')+area('Schedule impact','impact',q?.impact)+
      `<details><summary>Work and materials to release on approval</summary><div class="cm-stack">
        ${choice('Existing public step','taskId',[['','No linked step'],...P.visibleTasks(j).map(t=>[t.id,t.title])],q?.taskId||related[0]?.taskId)}
        ${field('New step','proposedTask',q?.proposedTask)}
        ${choice('Milestone','proposedMilestone',j.milestones.map(m=>[m.id,m.name]),q?.proposedMilestone||'other')}
        ${related.length?`<small>Linked material · ${e(related.map(m=>m.name).join(', '))}</small>`:
          field('New material','proposedMaterial',q?.proposedMaterial)+field('Quantity and unit','proposedQty',q?.proposedQty)+field('Needed by','needBy',q?.needBy,'','date')}
      </div></details>`+
      (q?.fileId?`<label class="cm-choice"><input type="checkbox" name="remove"> Remove ${e(q.fileName)}</label>`:'')+
      `<label class="field">Attach a PDF or photo<input type="file" name="file" accept="application/pdf,image/*"></label>
      <small>Saving creates a new revision. A previous offer becomes unavailable for approval.</small>`;
    const dialog=editor(q?'Revise quote':linked?'New scope change':'New quote','save-quote',j.id,q?.id||'',fields,'Save & preview');
    const form=dialog.querySelector('form'),apply=form.querySelector('#useEstimate');
    if(apply){
      const sum=()=>{
        const rows=worksheet(form);
        const cents=rows.reduce((n,x)=>n+Math.round(Number(x.qty)*Math.round(Number(x.rate)*100)),0);
        const valid=Number.isSafeInteger(cents)&&cents>0&&rows.every(x=>!x.qty&&!x.rate||Number(x.qty)>0&&Number(x.rate)>0);
        apply.disabled=!valid||!!form.elements.baseId.value;
        form.querySelector('#estimateTotal').textContent=form.elements.baseId.value?'For base quotes only':valid?money(cents):'Enter quantity and rate together';
        return cents;
      };
      form.addEventListener('input',sum);
      apply.onclick=()=>{form.elements.amount.value=(sum()/100).toFixed(2)};
      sum();
    }
    if(q?.baseId) dialog.querySelector('select[name=baseId]').disabled=true;
  }
  actions['new-quote']=(id,baseId)=>quoteEditor(getJob(P.state,id),null,baseId);
  actions['revise-quote']=(id,qid)=>{
    const j=getJob(P.state,id),q=byId(P.state,j,qid);
    C.require(q&&!q.supersededBy&&q.status!=='accepted');
    quoteEditor(j,q);
  };
  submits['save-quote']=async (id,qid,form)=>{
    const values=Object.fromEntries(new FormData(form)),j=getJob(P.state,id),old=qid&&byId(P.state,j,qid);
    values.baseId=form.elements.baseId.value;
    if(!values.baseId&&form.querySelector('#useEstimate'))values.estimate=worksheet(form);
    for(const k of ['proposedTask','proposedMaterial','proposedQty','needBy']) values[k]??='';
    const file=values.file;
    let attach=!values.remove&&old?.fileId ? {fileId:old.fileId,fileName:old.fileName,fileType:old.fileType}:{};
    if(file?.size) {
      C.require(file.size<=25*1024*1024,'Choose a file under 25 MB.');
      attach={fileId:await P.saveFile(file),fileName:file.name,fileType:file.type};
    }
    if(!form.isConnected || !form.closest('dialog[open]')) return;
    let newId;
    const ok=P.commit('Draft revision saved',s=>{
      newId=saveRevision(s,getJob(s,id),qid,values,attach).id;
    },{jobId:id,detail:values.title,close:true,render:false});
    if(ok) {
      P.go(route(j)+'/'+newId,!!P.route[3]);
      preview(id,newId);
    }
  };
  function quoteNotification(s,j,q,kind) {
    return {...C.notification(s,j,kind,quoteMessage(q)+'\n'+C.portalUrl(j,'cquo/'+q.id),'Quote · '+q.title),attach:q.fileName};
  }
  function preview(id,qid) {
    const j=getJob(P.state,id),q=byId(P.state,j,qid);
    C.require(q && q.status==='draft'&&!q.supersededBy&&!q.reviewLink&&!j.archived);
    const options=C.notificationOptions(j);
    const dialog=editor('Preview quote','send-quote',id,qid,breakdown(P.state,q)+
      (options.length?choice('Share with '+(j.client||'the homeowner'),'mode',options)+
        `<small>Simulated delivery · The exact revision above will appear under Quotes.</small><div data-notification></div>`:
        `<p class="cm-callout cm-warning">${C.missingRecipient}</p>`),'Send to client');
    if(!options.length){
      dialog.querySelector('[form="cm-form"]').disabled=true;
      return;
    }
    const mode=dialog.querySelector('[name=mode]');
    const render=()=>{
      dialog.querySelector('[data-notification]').innerHTML=C.deliveryPreview(quoteNotification(P.state,j,q,mode.value));
    };
    mode.onchange=render;
    render();
  }
  actions['preview-quote']=preview;
  submits['send-quote']=(id,qid,form)=>C.commitMessage('Quote shared · Simulated',s=>{
    const j=getJob(s,id),q=byId(s,j,qid),mode=form.elements.mode?.value;
    C.require(q?.status==='draft'&&!q.supersededBy&&!q.reviewLink&&!j.archived);
    C.require(!q.baseId||C.baseTotal(s,q)===q.previousCents,'The accepted total changed. Revise the quote first.');
    C.requireNotification(j,mode);
    q.status='sent';
    q.sentAt=Date.now();
    const msg={id:P.uid(),jobId:id,from:'office',senderName:C.sender(s),at:q.sentAt,body:quoteMessage(q),quoteId:q.id};
    s.log.unshift({...msg,...quoteNotification(s,j,q,mode)});
    return msg.id;
  },{jobId:id,close:true,detail:qid});
  actions['quote-file']=async (id,qid)=>{
    const j=getJob(P.state,id,['admin','customer'],false),q=allowed(j,qid);
    C.require(q?.fileId);
    const url=await P.fileUrl(q.fileId);
    C.require(url,'Attachment is unavailable.');
    const a=document.createElement('a');
    a.href=url; a.rel='noopener'; a.target='_blank'; a.click();
  };
  actions['quote-question']=(id,qid)=>{
    const j=getJob(P.state,id,['customer']),q=allowed(j,qid);
    C.require(q);
    C.ask(j,q.title+' (revision '+q.version+')','quote.'+q.id);
  };
  actions['quote-decision']=(qid,answer)=>{
    const j=getJob(P.state,P.actor,['customer']),q=allowed(j,qid);
    C.require(q?.status==='sent');
    const yes=answer==='yes';
    editor(yes?'Confirm acceptance':'Confirm decline','decide',qid,answer,breakdown(P.state,q)+
      (yes?'<small>Accepting this revision authorizes the work above.</small>':area('Reason (optional)','reason','','maxlength="1000"')),
      yes?'Confirm acceptance':'Confirm decline');
  };
  submits.decide=(qid,answer,form)=>{
    const id=P.actor,yes=answer==='yes',q=byId(P.state,getJob(P.state,id,['customer']),qid);
    C.require(q);
    P.commit(yes?'Quote accepted':'Quote declined',s=>{
      getJob(s,id,['customer']);
      C.decide(s,id,qid,yes,form.elements.reason?.value,P.actor);
    },{jobId:id,close:true,detail:`${q.title} · revision ${q.version} · ${money(q.cents)}`});
  };
  actions['schedule-reviewed']=(id,qid)=>{
    if(P.role!=='admin')return;
    P.commit('Scope schedule reviewed',s=>{
      const q=s.quotes.find(x=>x.jobId===id&&x.id===qid&&x.reviewSchedule);
      C.require(q);
      q.reviewSchedule=false;
    },{jobId:id,undo:true});
  };
  function quoteDetail(j,q,client) {
    const decision=['accepted','declined'].includes(q.status);
    const stale=q.status==='sent'&&q.baseId&&q.previousCents!=null&&q.previousCents!==C.baseTotal(P.state,q);
    const canDecide=q.status==='sent'&&!q.reviewLink&&!q.supersededBy&&!j.archived;
    const allowEdit=!client&&!q.supersededBy&&!j.archived;
    return `<div class="cm-box">
      <div class="cm-row cm-between">${go(client?'cquo':route(j),'‹ All quotes')}${pill(status[q.status],q.status==='accepted'?'success':q.status==='sent'?'warn':'')}</div>
      ${breakdown(P.state,q)}
      ${q.reviewLink?'<div class="cm-callout cm-warning">Original agreement needs office review.</div>':''}
      ${stale?'<div class="cm-callout cm-warning">The accepted project total has changed. The office needs to issue a revised offer before acceptance.</div>':''}
      ${decision?`<div class="cm-callout cm-tight"><strong>${status[q.status]}${q.decisionName?' by '+e(q.decisionName):''}</strong>
        <span>${q.answeredAt?C.date(q.answeredAt,true):'Decision date unavailable'}</span>
        ${q.reason?`<p class="cm-copy">${e(q.reason)}</p>`:''}</div>`:''}
      <div class="cm-row cm-quote-actions">
        ${decision&&q.status==='accepted'&&client&&P.visibleTasks(j).some(t=>t.id===q.taskId)?go('home/'+q.taskId,'View updated plan'):''}
        ${!client&&q.reviewSchedule?`<div class="cm-callout">Check the dates for this approved change. ${go('jobs/'+j.id+'/visits','Open visits')} ${b('schedule-reviewed','Dates reviewed',j.id,q.id)}</div>`:''}
        ${client&&!P.preview ? b('quote-question','Ask a question',j.id,q.id):''}
        ${client&&canDecide&&!P.preview?b('quote-decision','Decline',q.id,'no')+(stale?'':b('quote-decision','Accept',q.id,'yes','btn accent')):''}
        ${allowEdit&&q.status!=='accepted'?b('revise-quote',q.status==='draft'?'Edit draft':'Revise quote',j.id,q.id):''}
        ${allowEdit&&q.status==='draft'&&!q.reviewLink?b('preview-quote','Preview & send',j.id,q.id,'btn accent'):''}
        ${allowEdit&&q.status==='accepted'&&!q.baseId?b('new-quote','Add scope change',j.id,q.id,'btn accent'):''}
        ${!client&&q.supersededBy?go(route(j)+'/'+q.supersededBy,'View later revision'):''}
      </div>
    </div>`;
  }
  function quotes(j,client,target) {
    const list=(client?C.visibleQuotes(P.state,j):P.state.quotes.filter(q=>q.jobId===j.id))
      .sort((a,b)=>Number(b.status==='sent')-Number(a.status==='sent')||b.date.localeCompare(a.date)||b.version-a.version);
    const total=list.filter(q=>q.status==='accepted').reduce((v,q)=>v+(q.cents||0),0);
    const current=target&&list.find(q=>q.id===target);
    if(target) return current?quoteDetail(j,current,client):`<div class="cm-box">Revision unavailable. ${go(client?'cquo':route(j),'View current quotes')}</div>`;
    return `<section class="cm-box">
      <div class="cm-row cm-between"><div class="cm-tight"><small>Accepted total</small><h2>${money(total)}</h2></div>
        ${!client&&!j.archived?b('new-quote','New quote',j.id,'','btn accent'):''}</div>
      <div class="cm-list cm-quotes">${list.map(q=>`<div class="cm-quote">
        <div class="cm-tight"><strong>${e(q.title)}</strong><small>Revision ${q.version} · ${C.date(q.date)}</small></div>
        <div class="cm-row">${pill(q.reviewLink?'Review link':status[q.status],q.status==='accepted'?'success':q.status==='sent'?'warn':'')}${!client&&q.answeredAt&&!q.ackAt?pill('New','active'):''}</div>
        <strong>${money(q.cents)}</strong>
        ${go((client?'cquo':route(j))+'/'+q.id,client&&q.status==='sent'?(q.baseId?'Review changes':'Review quote'):'View revision',client&&q.status==='sent'?'btn accent sm':'btn ghost sm')}
      </div>`).join('') || '<p>No quotes yet</p>'}</div>
    </section>`;
  }
  Object.assign(C,{saveRevision,quoteMessage,quotes});
})();
