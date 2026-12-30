/* Dashboard layout is a browser preference. It never changes job order or lobby data. */
(() => {
  'use strict';
  const P=globalThis.Pools, W=P.work, e=P.esc;
  const key='pp.office.widgets';
  const titles={
    stats:'Job overview',active:'Active jobs',schedule:'Schedule',available:'Available jobs',
    lobby:'Lobby display',attention:'Needs attention',replies:'Customer replies',
    materials:'Materials due',gaps:'Crew gaps',approvals:'Pending approvals'
  };
  const ids=Object.keys(titles);
  const optional=['attention','replies','materials','gaps','approvals'];
  const defaults=()=>({order:[...ids],hidden:[...optional]});
  function read(){
    try{
      const value=JSON.parse(localStorage.getItem(key));
      if(Array.isArray(value?.order)&&Array.isArray(value.hidden)&&
         value.order.every(id=>ids.includes(id))&&new Set(value.order).size===value.order.length){
        // Keep saved layouts intact when new optional widgets become available.
        const missing=ids.filter(id=>!value.order.includes(id));
        if(missing.every(id=>optional.includes(id))){
          return {order:value.order.concat(missing),hidden:ids.filter(id=>value.hidden.includes(id)||missing.includes(id))};
        }
      }
    }catch{}
    return defaults();
  }

  function listWidget(id,rows,empty,route,link='View all'){
    const count=id==='materials'?rows.length+(rows.length===1?' item':' items'):rows.length;
    return `<section class="board-inbox widget-list" data-widget="${id}" aria-label="${titles[id]}">
      <div class="spread"><h2>${titles[id]} <span>${count}</span></h2>
        ${route?`<a href="#/${route}">${link} ${P.icon('arrow')}</a>`:''}
      </div>
      <div class="inbox-rows">${rows.map(({j,title,detail,status,late,action})=>`
        <div data-w-job="${e(j.id)}">
          <div><b>${e(title)}</b><small>${e(j.address)}</small></div>
          <div><span class="${late?'widget-late':''}">${e(status)}</span>${detail?`<small>${e(detail)}</small>`:''}</div>
          ${action}
        </div>`).join('')||`<p class="empty">${empty}</p>`}</div>
    </section>`;
  }
  const byDate=(a,b)=>(a.date||'~').localeCompare(b.date||'~');
  function materials(records){
    const today=P.ymd();
    const rows=records.flatMap(({j,due})=>due.map(m=>{
      const late=m.needBy && m.needBy<today && m.status!=='delivered';
      const status=m.needBy?(late?'Overdue · ':'Needed by ')+P.date(m.needBy):'Date needed';
      return {j,title:m.name,detail:m.supplier||'Supplier pending',date:m.needBy,status,late,
        action:W.btn('Review','material',m.id)};
    }));
    return listWidget('materials',rows.sort(byDate),'No orders or deliveries need attention.','dash/due');
  }
  function gaps(records){
    const rows=[];
    for(const {j,future,gaps:hasGap} of records){
      if(!hasGap)continue;
      const tasks=W.tasks(j).filter(t=>t.status!=='done');
      const unowned=tasks.filter(t=>!P.crewMember(t.ownerId));
      const visits=future.filter(a=>!P.crewMember(P.crewFor(a))&&a.id!==j.startApptId);
      const add=(title,status,a,action)=>rows.push({j,title,status,date:a?.date,
        detail:a&&W.when(a),action});
      if(!P.crewMember(j.leadId) && (tasks.length||future.length)){
        add('Job lead',future.length?'Next visit':'No visit scheduled',future[0],W.btn('Assign','assign'));
      }
      for(const t of unowned){
        add(t.title,'Step owner needed',future.find(a=>a.taskId===t.id),W.btn('Assign','assign',t.id));
      }
      // Assigning a step already covers its linked visits.
      for(const a of visits)if(!unowned.some(t=>t.id===a.taskId)){
        add(a.title,'Visit crew needed',a,W.btn('Assign','visit',a.id));
      }
    }
    return listWidget('gaps',rows.sort(byDate),'No crew gaps on upcoming work.','dash/gaps','Dispatch');
  }
  function approvals(records){
    const jobs=new Map(records.map(({j})=>[j.id,j]));
    const rows=P.state.quotes.filter(q=>jobs.has(q.jobId)&&q.status==='sent'&&!q.reviewLink&&!q.supersededBy)
      .map(q=>{
        const j=jobs.get(q.jobId),date=q.sentAt?P.ymd(new Date(q.sentAt)):q.date;
        return {j,date,title:q.title,status:(q.baseId?'Scope change':'Quote')+' · '+P.comm.money(q.cents),
          detail:[j.client,date&&'Sent '+P.date(date)].filter(Boolean).join(' · '),
          action:W.link('Review','cust/'+j.id+'/quo/'+q.id,'btn ghost sm')};
      });
    return listWidget('approvals',rows.sort(byDate),'No quotes or scope changes are awaiting approval.');
  }

  // The overview occupies its own row. Pair adjacent panels in reading order,
  // allowing an unmatched panel to fill the row on either side of the overview.
  function grid(views,records){
    const panels={...views,materials:()=>materials(records),gaps:()=>gaps(records),approvals:()=>approvals(records)};
    const {order,hidden}=read();
    const visible=order.filter(id=>!hidden.includes(id));
    const rows=[];
    for(let i=0;i<visible.length;i++){
      const id=visible[i],next=visible[i+1];
      const first=panels[id]();
      if(!next||id==='stats'||next==='stats')rows.push(first);
      else{
        rows.push(`<div class="widget-pair">${first}${panels[next]()}</div>`);
        i++;
      }
    }
    return `<div class="board-grid">${rows.join('')||
      '<div class="panel empty">No widgets selected. Use Customize to add widgets to your dashboard.</div>'}</div>`;
  }

  function customize(){
    let draft=read();
    const dlg=P.modal('Customize dashboard',`
      <p class="sub">Choose what to show. Drag widgets or use the arrows to change their order.</p>
      <ol class="widget-options"></ol>
      <div class="widget-summary"><span role="status"></span><span>Saved in this browser</span></div>`,
      `<button class="widget-reset" data-widget-action="reset">Reset defaults</button>
      <button class="btn ghost" data-close>Cancel</button>
      <button class="btn" data-widget-action="save">Save layout</button>`);
    dlg.classList.add('widget-editor');
    const list=dlg.querySelector('.widget-options');
    const status=dlg.querySelector('[role=status]');
    function update(message=''){
      status.textContent=message||`${ids.length-draft.hidden.length} of ${ids.length} visible`;
    }
    function draw(){
      list.innerHTML=draft.order.map((id,i)=>{
        const name=titles[id];
        const arrow=(dir,disabled)=>`<button type="button" data-widget-action="${dir}"
          aria-label="Move ${name} ${dir}" title="Move ${dir}" ${disabled?'disabled':''}>${P.icon(dir)}</button>`;
        return `<li draggable="true" data-widget-row="${id}">
          <span class="grip" aria-hidden="true"></span>
          <label><input type="checkbox" ${draft.hidden.includes(id)?'':'checked'}> ${name}</label>
          ${arrow('up',i===0)}${arrow('down',i===ids.length-1)}
        </li>`;
      }).join('');
      update();
    }
    function move(id,to,action){
      const from=draft.order.indexOf(id);
      if(from<0||to<0||to>=ids.length||from===to)return;
      draft.order.splice(from,1);
      draft.order.splice(to,0,id);
      draw();
      const row=list.querySelector(`[data-widget-row="${id}"]`);
      const focus=row.querySelector(`[data-widget-action="${action}"]:enabled`)||row.querySelector('input');
      focus.focus({preventScroll:true});
      row.scrollIntoView({block:'nearest'});
      update(`${titles[id]} · ${to+1} of ${ids.length}`);
    }
    draw();
    list.onchange=ev=>{
      const id=ev.target.closest('li').dataset.widgetRow;
      draft.hidden=ev.target.checked?draft.hidden.filter(k=>k!==id):[...draft.hidden,id];
      update();
    };
    list.onclick=ev=>{
      const action=ev.target.closest('button')?.dataset.widgetAction;
      if(!action)return;
      const id=ev.target.closest('li').dataset.widgetRow;
      move(id,draft.order.indexOf(id)+(action==='up'?-1:1),action);
    };
    let dragging;
    const clear=()=>list.querySelectorAll('.widget-target').forEach(el=>el.classList.remove('widget-target'));
    list.ondragstart=ev=>{
      const row=ev.target.closest('li');
      dragging=row.dataset.widgetRow;
      ev.dataTransfer.effectAllowed='move';
      ev.dataTransfer.setData('text/plain',dragging);
      row.classList.add('widget-drag');
    };
    list.ondragover=ev=>{
      if(!dragging)return;
      ev.preventDefault();
      const row=ev.target.closest('li');
      clear();
      if(row&&row.dataset.widgetRow!==dragging)row.classList.add('widget-target');
    };
    list.ondrop=ev=>{
      if(!dragging)return;
      ev.preventDefault();
      const to=ev.target.closest('li')?.dataset.widgetRow;
      move(dragging,draft.order.indexOf(to));
      dragging=null;
    };
    list.ondragend=()=>{
      dragging=null;
      clear();
      list.querySelector('.widget-drag')?.classList.remove('widget-drag');
    };
    dlg.querySelector('[data-widget-action=reset]').onclick=()=>{draft=defaults();draw()};
    dlg.querySelector('[data-widget-action=save]').onclick=()=>{
      try{localStorage.setItem(key,JSON.stringify(draft))}
      catch{P.toast('Could not save the layout. Check available browser storage.');return}
      P.close();
      P.render();
      document.querySelector('[data-board=customize]')?.focus({preventScroll:true});
    };
  }
  P.widgets={grid,customize};
})();
