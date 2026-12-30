(()=>{
  'use strict';
  const P=globalThis.Pools, C=P.comm;
  const {esc:e,button:b,go,pill,actions,submits,getJob,modal,editor,area,choice}=C;
  const officePath=j=>'cust/'+j.id+'/upd';
  const canPost=(t,s=P.state)=>P.committed(t,s)&&(P.role==='admin'||P.mine(t));
  const missingRecipient='Add a phone number or valid email address to the customer contact first.';
  function notificationOptions(j){
    const options=[];
    if(String(j.phone||'').trim())options.push(['text','SMS · '+j.phone]);
    if(C.validEmail(j.email))options.push(['email','Email · '+j.email]);
    return options;
  }
  function requireNotification(j,channel){
    const options=notificationOptions(j);
    C.require(options.length,missingRecipient);
    C.require(options.some(([kind])=>kind===channel),'Select an available SMS or email recipient.');
  }
  function stepPicker(j,current,publicOnly=false) {
    const steps=publicOnly ? P.visibleTasks(j) : j.tasks.filter(t=>canPost(t));
    return choice('Link to a step','taskId',[['','General project update'],...steps.map(t=>[t.id,t.title+(t.internal?' (internal)':'')])],current);
  }
  function openPost(jobId,taskId='') {
    const j=getJob(P.state,jobId,['worker','admin']);
    if(j.archived) return P.toast('Reopen the job before posting an update.');
    if(taskId&&!j.tasks.some(t=>t.id===taskId&&canPost(t))) return P.toast('This step is no longer assigned to you.');
    const dialog=editor('Post an update','post',jobId,'',
      `<strong>${e(j.address)}</strong>`+stepPicker(j,taskId)+area('What happened?','text','','required maxlength="5000"')+
      `<label class="field">Add photos<input type="file" multiple accept="image/*" name="photos"></label>
      <div class="cm-photos" data-picks></div><small>Private until the office reviews and publishes it.</small>`,
      P.role==='worker'?'Submit for review':'Save for review');
    const input=dialog.querySelector('[name=photos]'), preview=dialog.querySelector('[data-picks]');
    const urls=[];
    const release=()=>urls.splice(0).forEach(url=>URL.revokeObjectURL(url));
    input.addEventListener('change',()=>{
      release();
      preview.replaceChildren();
      for(const file of input.files) {
        const thumb=document.createElement('img');
        thumb.className='cm-thumb'; thumb.alt=file.name; thumb.src=URL.createObjectURL(file);
        urls.push(thumb.src); preview.append(thumb);
      }
    });
    dialog.addEventListener('close',release,{once:true});
  }
  actions.post=id=>openPost(id);
  submits.post=async (id,v,form)=>{
    const taskId=form.elements.taskId.value,text=form.elements.text.value.trim(), actor=P.actor;
    const j=getJob(P.state,id,['worker','admin']);
    C.require(!j.archived && text,'Enter a note for review.');
    const photos=[];
    for(const file of form.elements.photos.files) photos.push(await P.savePhoto(file));
    if(!form.isConnected || !form.closest('dialog[open]')) return;
    const newId=P.uid();
    const ok=P.commit('Update submitted for review',s=>{
      const current=getJob(s,id,['worker','admin']);
      C.require(actor===P.actor && !current.archived && (!taskId || current.tasks.some(t=>t.id===taskId && canPost(t,s))));
      s.updates.push({id:newId,jobId:id,taskId,text,photos,at:Date.now(),by:P.actorName(),authorId:actor});
    },{jobId:id,close:true,detail:text});
    if(ok && P.role==='admin') P.go(officePath(j)+'/'+newId);
  };
  const compare=(photos,id)=>`<div class="op-compare">${photos.map((key,i)=>`<button type="button" data-cm="gallery" data-id="${e(id)}" data-value="${i}" ${id?'':'disabled'}>
    <img data-file="${e(key)}:t" alt=""><b>${i?'After':'Before'}</b></button>`).join('')}</div>`;
  const thumbs=u=>u.comparison&&u.photos.length===2?compare(u.photos,u.id):u.photos.length ? `<div class="cm-photos">${u.photos.map((id,i)=>
    `<button type="button" class="cm-photo" data-cm="gallery" data-id="${e(u.id)}" data-value="${i}" aria-label="Open photo ${i+1}"><img data-file="${e(id)}:t" alt="Project photo ${i+1}"></button>`).join('')}</div>`:'';
  const visibleUpdate=(j,id)=>C.published(P.state,j).find(u=>u.id===id);
  actions.gallery=(id,n)=>{
    const u=P.role==='admin' ? [...P.state.publications,...P.state.updates].find(x=>x.id===id) : P.role==='customer' && visibleUpdate(P.job(P.actor),id);
    C.require(u && u.photos[+n]);
    const dialog=modal('Project photos',`<img class="cm-image" alt=""><div class="cm-row cm-between">
      <button class="btn ghost" type="button" data-prev>Previous</button><span data-counter></span><button class="btn ghost" type="button" data-next>Next</button>
      </div><p class="cm-copy">${e(u.text)}</p>`,'<button class="btn" data-close>Return to note</button>');
    const img=dialog.querySelector('.cm-image'),prev=dialog.querySelector('[data-prev]'),next=dialog.querySelector('[data-next]');
    let index=+n;
    const paint=async delta=>{
      index=Math.max(0,Math.min(u.photos.length-1,index+delta));
      const k=index;
      prev.disabled=!k; next.disabled=k===u.photos.length-1;
      dialog.querySelector('[data-counter]').textContent=`${k+1} of ${u.photos.length}`;
      img.alt=`Project photo ${k+1}`;
      const url=await P.fileUrl(u.photos[k]);
      if(k===index && url) img.src=url;
    };
    prev.onclick=()=>paint(-1);next.onclick=()=>paint(1);
    dialog.onkeydown=ev=>{ if(ev.key==='ArrowLeft')paint(-1); if(ev.key==='ArrowRight')paint(1); };
    dialog.addEventListener('close',()=>{ dialog.onkeydown=null; },{once:true});
    paint(0);
  };
  function publication(j,u,linkStep=true,linkPost=false) {
    const t=j.tasks.find(x=>x.id===u.taskId);
    const title=t ? `${P.milestone(j,t).name} · ${t.title}`:'Project update';
    return `<article class="cm-stack" id="published-${e(u.id)}">
      <div class="cm-tight"><h3>${e(title)}</h3><small>${C.date(u.at,true)}${u.photos.length ? ` · ${u.photos.length} photo${u.photos.length>1?'s':''}`:''}</small></div>
      <p class="cm-copy">${e(u.text)}</p>${thumbs(u)}
      ${linkStep&&t || linkPost ? `<div class="cm-row">${linkStep&&t?go('home/'+t.id,'View step'):''}${linkPost?go('cupd/'+u.id,'Open update'):''}</div>`:''}
    </article>`;
  }
  function feed(j,id) {
    const posts=C.published(P.state,j).filter(u=>!id||u.id===id);
    return `<div class="cm cm-page cm-feed">
      ${id?go('cupd','‹ All updates'):''}
      <h1>${id?'Project update':'Updates'}</h1>
      ${posts.map(u=>`<div class="cm-box">${publication(j,u,true,!id)}</div>`).join('') || '<p class="cm-box">No shared updates here yet.</p>'}
    </div>`;
  }
  function officeUpdates(j,target) {
    const s=P.state, submissions=s.updates.filter(u=>u.jobId===j.id);
    const list=submissions.filter(u=>!target||u.id===target||s.publications.some(p=>p.id===target&&p.jobId===j.id&&p.submissionId===u.id))
      .sort((a,b)=>Number(!!a.sentAt)-Number(!!b.sentAt)||b.at-a.at);
    return `<section class="cm-stack">
      <div class="cm-row cm-between">${target?go(officePath(j),'‹ All updates'):'<h2>Project updates</h2>'}
      ${j.archived?'':b('post','Post update',j.id,'','btn accent')}</div>
      ${list.map(u=>{
        const t=j.tasks.find(x=>x.id===u.taskId), pub=s.publications.find(p=>p.jobId===j.id&&p.submissionId===u.id);
        const visible=pub&&!!visibleUpdate(j,pub.id);
        return `<article class="cm-box cm-submission">
          <div class="cm-row cm-between"><strong>${e(t?.title||'Project update')}</strong>${pub?pill(visible?'Published':'Hidden',visible?'success':'warn'):pill('Needs review','warn')}</div>
          <div class="cm-versions">
            <div class="cm-tight"><strong>Internal submission</strong><small>${e(u.by||'Office')} · ${C.date(u.at,true)}</small>
            <p class="cm-copy">${e(u.text)}</p>${thumbs(u)}</div>
            ${pub?`<div class="cm-tight"><strong>Customer version</strong><small>${C.date(pub.at,true)} · ${e(j.tasks.find(x=>x.id===pub.taskId)?.title || 'General project update')} · ${pub.photos.length} photo${pub.photos.length===1?'':'s'}</small>
            <p class="cm-copy">${e(pub.text)}</p>${thumbs(pub)}</div>`:''}
          </div>
          ${j.archived?'':`<div class="cm-row">${pub?b('link-update','Assign to step',j.id,pub.id):b('review-update','Review for customer',j.id,u.id,'btn accent')}</div>`}
        </article>`;
      }).join('') || '<div class="cm-box">No updates here yet.</div>'}
    </section>`;
  }
  actions['link-update']=(id,pid)=>{
    const j=getJob(P.state,id), pub=P.state.publications.find(p=>p.jobId===id&&p.id===pid);
    C.require(pub&&!j.archived);
    editor('Assign update','link-update',id,pid,stepPicker(j,pub.taskId,true)+'<small>This change will be visible on the customer’s timeline.</small>','Save');
  };
  submits['link-update']=(id,pid,form)=>P.commit('Update linked',s=>{
    const j=getJob(s,id), pub=s.publications.find(p=>p.jobId===id&&p.id===pid), tid=form.elements.taskId.value;
    C.require(pub&&!j.archived&&(!tid||P.visibleTasks(j,s).some(t=>t.id===tid)));
    pub.taskId=tid;
  },{jobId:id,close:true});
  actions['review-update']=(id,uid)=>{
    const j=getJob(P.state,id), u=P.state.updates.find(x=>x.id===uid&&x.jobId===id);
    C.require(u&&!u.sentAt&&!j.archived);
    const options=notificationOptions(j);
    const dialog=editor('Review for customer','publish',id,uid,
      `<section data-edit class="cm-stack">${stepPicker(j,u.taskId,true)}
        ${area('Customer note','text',u.text,'required maxlength="5000"')}
        ${u.photos.length ? `<div class="cm-photos">${u.photos.map((photo,k)=>`<label class="cm-tight"><img class="cm-thumb" data-file="${e(photo)}:t" alt="Photo ${k+1}">
          <span class="cm-choice"><input name="photo" type="checkbox" value="${k}" checked>Photo ${k+1}</span></label>`).join('')}</div>`:''}
        ${u.photos.length>=2?'<label class="cm-choice"><input name="compare" type="checkbox"> Show two selected photos as Before and After, in upload order</label>':''}
        ${options.length?choice('Notify customer (simulated)','channel',options):`<p class="cm-callout cm-warning">${missingRecipient}</p>`}
        <small>The original submission stays private. Check the note and selected photos before publishing.</small></section>
      <section data-preview hidden class="cm-stack"></section>`,'Preview');
    dialog.querySelector('[form="cm-form"]').disabled=!options.length;
    dialog.querySelector('[data-preview]').addEventListener('click',ev=>{
      if(!ev.target.matches('[data-edit-again]')) return;
      dialog.querySelector('[data-edit]').hidden=false;
      dialog.querySelector('[data-preview]').hidden=true;
      dialog.querySelector('[form="cm-form"]').textContent='Preview';
    });
  };
  function publish(s,j,uid,tid,text,indices,channel,comparison=false) {
    const u=s.updates.find(x=>x.id===uid&&x.jobId===j.id);
    C.require(u&&!u.sentAt&&!j.archived&&text&&(!tid||P.visibleTasks(j,s).some(t=>t.id===tid)));
    const photos=indices.map(i=>u.photos[i]);
    C.require(photos.every(Boolean),'Select available photos.');
    requireNotification(j,channel);
    const at=Date.now(), pub={id:P.uid(),jobId:j.id,taskId:tid,at,text,photos,comparison,submissionId:u.id};
    u.sentAt=at; u.ackAt=at;
    s.publications.push(pub);
    const notice={id:P.uid(),jobId:j.id,at,from:'office',senderName:C.sender(s),body:text,updId:pub.id};
    s.log.unshift({...notice,photos:[...photos],...C.notification(s,j,channel,text+'\n'+C.portalUrl(j,'cupd/'+pub.id),'Project update')});
    return notice.id;
  }
  submits.publish=(id,uid,form)=>{
    const values=new FormData(form),tid=values.get('taskId'),text=values.get('text').trim(),indices=values.getAll('photo').map(Number),channel=values.get('channel');
    const j=getJob(P.state,id), u=P.state.updates.find(x=>x.id===uid&&x.jobId===id);
    C.require(text,'Enter a customer note.');
    requireNotification(j,channel);
    const comparison=values.has('compare');
    C.require(!comparison||indices.length===2,'Select two photos for the comparison.');
    const preview=form.querySelector('[data-preview]');
    if(preview.hidden) {
      const selected=indices.map(i=>u.photos[i]),t=j.tasks.find(t=>t.id===tid);
      preview.innerHTML=`<p class="cm-label">Customer preview</p><strong>${e(t?.title||'Project update')}</strong>
        <p class="cm-copy">${e(text)}</p>${comparison?compare(selected,''):`<div class="cm-photos">${selected.map((p,i)=>`<img class="cm-thumb" data-file="${e(p)}:t" alt="Selected photo ${i+1}">`).join('')}</div>`}
        <small>Simulated ${channel==='text'?'SMS · '+e(j.phone):'email · '+e(j.email)}</small>
        <small class="cm-copy">The notification includes a link to this update and the following signature.\n${e(C.signature(P.state,channel))}</small>
        <button type="button" class="btn ghost" data-edit-again>Edit selection</button>`;
      P.hydrate(preview);
      form.querySelector('[data-edit]').hidden=true; preview.hidden=false;
      form.closest('dialog').querySelector('[form="cm-form"]').textContent='Publish';
      return;
    }
    C.commitMessage('Update published',s=>publish(s,getJob(s,id),uid,tid,text,indices,channel,comparison),{jobId:id,detail:text,close:true});
  };
  Object.assign(C,{publication,feed,officeUpdates,publish,notificationOptions,requireNotification,missingRecipient});
  P.openPost=openPost;
})();
