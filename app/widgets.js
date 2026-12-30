/* Dashboard layout is a browser preference. It never changes job order or lobby data. */
(() => {
  'use strict';
  const P=globalThis.Pools, W=P.work, e=P.esc;
  const key=PoolWorkspace.key('pp.office.widgets');
  const titles={
    stats:'Job overview',active:'Active jobs',available:'Available jobs',attention:'Needs attention',
    schedule:'Schedule',lobby:'Lobby display',replies:'Customer replies',
    materials:'Materials due',gaps:'Crew gaps',approvals:'Pending approvals'
  };
  const ids=Object.keys(titles);
  const optional=['lobby','replies','materials','gaps','approvals'];
  const widths=[[2,'1/3'],[3,'1/2'],[4,'2/3'],[6,'Full']];
  const initial={stats:[6,1],active:[4,5],available:[2,5],attention:[2,4],schedule:[4,4],lobby:[2,4]};
  const minRows=id=>id==='stats'?1:['active','schedule'].includes(id)?4:3;
  function size(id,w,h){
    const [cols,rows]=initial[id]||[3,5];
    const width=widths.some(([n])=>n===w)?w:cols;
    return {w:width,h:Math.max(minRows(id),Math.min(10,Number.isInteger(h)?h:rows))};
  }
  const sizes=saved=>Object.fromEntries(ids.map(id=>[id,size(id,saved?.[id]?.w,saved?.[id]?.h)]));
  const defaults=()=>({order:[...ids],hidden:[...optional],sizes:sizes(),rowStarts:[]});
  // Update only exact copies of either six-widget preset. Keep explicit row breaks
  // and any layouts saved after Lobby display became optional.
  function previousDefault(value){
    const prior=['stats','active','schedule','attention','available',...optional];
    const paired=value.order.join()===ids.join();
    if(value.version>=3||value.rowStarts?.length||value.hidden.join()!==optional.slice(1).join())return false;
    if(!paired&&(value.version||value.order.join()!==prior.join()))return false;
    if(!value.sizes)return true;
    const height=value.sizes.active?.h;
    if(height!==5&&(paired||height!==6))return false;
    const old=paired?{...initial,schedule:[2,4]}:{...initial,active:[4,height],schedule:[2,height],available:[2,4]};
    return ids.every(id=>{
      const [w,h]=old[id]||[3,5];
      return value.sizes[id]?.w===w&&value.sizes[id].h===h;
    });
  }
  function read(){
    try{
      const value=JSON.parse(localStorage.getItem(key));
      if(Array.isArray(value?.order)&&Array.isArray(value.hidden)&&
         value.order.every(id=>ids.includes(id))&&new Set(value.order).size===value.order.length){
        if(previousDefault(value))return defaults();
        // Older layouts stored order and visibility only. Keep explicit choices.
        const missing=ids.filter(id=>!value.order.includes(id));
        if(missing.every(id=>optional.includes(id)||id==='attention')){
          const rowStarts=Array.isArray(value.rowStarts)?value.order.filter(id=>value.rowStarts.includes(id)):[];
          return {order:value.order.concat(missing),sizes:sizes(value.sizes),rowStarts,
            hidden:ids.filter(id=>value.hidden.includes(id)||missing.includes(id)&&optional.includes(id))};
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

  const span=({w,h})=>`--columns:${w};--rows:${h};--tablet:${w===4?'var(--tablet-wide,2)':w===6?2:1}`;
  // Fill gaps within each grid, never across a manual row break.
  function groups({order,rowStarts}){
    const rows=[];
    for(const id of order){
      if(!rows.length||rowStarts.includes(id))rows.push([]);
      rows.at(-1).push(id);
    }
    return rows;
  }
  const visibleGroups=layout=>groups(layout).map(group=>group.filter(id=>!layout.hidden.includes(id))).filter(group=>group.length);
  function grid(views,records){
    const panels={...views,materials:()=>materials(records),gaps:()=>gaps(records),approvals:()=>approvals(records)};
    const layout=read(),{hidden,sizes}=layout;
    const cell=id=>`<div class="widget-slot" data-slot="${id}" style="${span(sizes[id])}">${panels[id]()}</div>`;
    const visible=visibleGroups(layout);
    const grids=(visible.length?visible:[[]]).map(group=>`<div class="board-grid">${group.map(cell).join('')||
      '<div class="panel empty">No widgets selected. Use Customize to add widgets to your dashboard.</div>'}</div>`);
    return `<div class="widget-groups">${grids.join('')}</div>
      <template data-hidden-widgets>${hidden.map(cell).join('')}</template>`;
  }

  function customize(){
    const board=document.querySelector('.board-home');
    if(!board||board.classList.contains('widget-editing'))return;
    const grid=board.querySelector('.widget-groups');
    let draft=read();
    board.classList.add('widget-editing');
    board.querySelector('.board-heading').outerHTML=`
      <div class="widget-toolbar">
        <div class="widget-intro"><h1>Customize dashboard</h1>
          <span class="sub">Drag widgets to move. Pull an edge or corner to resize.</span></div>
        <button class="btn ghost" data-widget-action="options" aria-controls="widget-settings" aria-expanded="false">${P.icon('settings')} Widgets</button>
        <button class="btn ghost" data-widget-action="cancel">Cancel</button>
        <button class="btn" data-widget-action="save">Save layout</button>
        <span class="widget-phone-help">Drag the grip to move or the bottom edge to resize.</span>
        <div id="widget-settings" hidden>
          <div class="widget-labels"><b>Widgets</b><span>Width</span><span>Rows</span><span>Move</span></div>
          <ol class="widget-options"></ol>
          <div class="widget-summary"><button class="widget-reset" data-widget-action="reset">Reset defaults</button>
            <span>Saved in this browser</span></div>
        </div>
        <span class="widget-feedback" role="status"></span>
      </div>`;
    const toolbar=board.querySelector('.widget-toolbar');
    const list=toolbar.querySelector('.widget-options'),settings=toolbar.querySelector('#widget-settings');
    const toggle=toolbar.querySelector('[data-widget-action=options]');
    const status=toolbar.querySelector('[role=status]');
    const row=id=>list.querySelector(`[data-widget-row="${id}"]`);
    const hidden=board.querySelector('[data-hidden-widgets]').content;
    const slots=new Map([...grid.querySelectorAll('[data-slot]'),...hidden.children].map(n=>[n.dataset.slot,n]));
    grid.querySelector('.board-grid > .empty')?.remove();
    const drop=document.createElement('div');
    drop.className='widget-new-row';
    drop.innerHTML=P.icon('rowBelow')+'Drop here to start a new row';
    grid.after(drop);
    for(const [id,box] of slots){
      // Block job actions and native job dragging only for the lifetime of this edit.
      box.firstElementChild.inert=true;
      box.insertAdjacentHTML('beforeend',`
        <span class="widget-grab" title="Drag ${titles[id]} to move"><i class="grip"></i></span>
        <button class="widget-hide" aria-label="Hide ${titles[id]}" title="Hide widget">${P.icon('close')}</button>
        <i data-edge="w"></i><i data-edge="e"></i><i data-edge="s"></i>
        <i data-edge="se" title="Drag to resize ${titles[id]}"></i>`);
    }
    const empty=document.createElement('div');
    empty.className='panel empty';
    empty.innerHTML='<button class="btn ghost">Choose widgets</button>';
    empty.firstChild.onclick=()=>showOptions(true);
    function showOptions(open){
      settings.hidden=!open;
      toggle.setAttribute('aria-expanded',String(open));
      if(open)settings.scrollTop=0;
    }
    toggle.onclick=()=>showOptions(settings.hidden);
    function layout(){
      const rows=visibleGroups(draft);
      for(const id of draft.hidden)hidden.append(slots.get(id));
      empty.remove();
      rows.forEach((group,i)=>{
        const cells=grid.children[i]||grid.appendChild(document.createElement('div'));
        cells.className='board-grid';
        group.forEach((id,index)=>{
          const slot=slots.get(id);
          if(cells.children[index]!==slot)cells.insertBefore(slot,cells.children[index]||null);
          slot.style.cssText=span(draft.sizes[id]);
        });
      });
      while(grid.children.length>Math.max(1,rows.length))grid.lastElementChild.remove();
      if(!rows.length)grid.firstElementChild.append(empty);
      const count=ids.length-draft.hidden.length;
      drop.hidden=count<2;
      status.textContent=`${count} of ${ids.length} visible`;
    }
    const options=(items,current)=>items.map(([n,label])=>
      `<option value="${n}" ${current===n?'selected':''}>${label}</option>`).join('');
    const heights=(id,{h})=>{
      const min=minRows(id);
      return options(Array.from({length:11-min},(_,i)=>[i+min,i+min]),h);
    };
    function draw(){
      list.innerHTML=draft.order.map((id,i)=>{
        const name=titles[id],checked=!draft.hidden.includes(id),size=draft.sizes[id];
        const arrow=(dir,disabled)=>`<button type="button" data-widget-action="${dir}"
          aria-label="Move ${name} ${dir}" title="Move ${dir}" ${disabled?'disabled':''}>${P.icon(dir)}</button>`;
        return `<li data-widget-row="${id}">
          <label><input type="checkbox" ${checked?'checked':''}> ${name}</label>
          <select aria-label="${name} width" data-size="w" ${checked?'':'disabled'}>${options(widths,size.w)}</select>
          <select aria-label="${name} height in rows" data-size="h" ${checked?'':'disabled'}>${heights(id,size)}</select>
          <div>${arrow('up',i===0)}${arrow('down',i===ids.length-1)}
            <button type="button" data-widget-action="new-row" aria-label="Move ${name} to a new row below"
              title="Move to a new row below" ${checked?'':'disabled'}>${P.icon('rowBelow')}</button></div>
        </li>`;
      }).join('');
      layout();
    }
    function move(id,to,action){
      const from=draft.order.indexOf(id);
      const newRow=action==='new-row';
      if(from<0||(!newRow&&(to<0||to>=ids.length||from===to)))return;
      const rows=groups(draft);
      const source=rows.find(group=>group.includes(id));
      source.splice(source.indexOf(id),1);
      if(newRow)rows.push([id]);
      else{
        const target=draft.order[to],dest=rows.find(group=>group.includes(target));
        dest.splice(dest.indexOf(target)+(from<to?1:0),0,id);
      }
      draft.order=rows.flat();
      draft.rowStarts=rows.filter(group=>group.length).slice(1).map(group=>group[0]);
      draw();
      if(newRow){
        if(!settings.hidden){
          showOptions(false);
          toggle.focus({preventScroll:true});
        }
        slots.get(id).scrollIntoView({block:'nearest'});
        status.textContent=`${titles[id]} moved to a new row`;
        return;
      }
      if(action){
        const focus=row(id).querySelector(`[data-widget-action="${action}"]:enabled`)||row(id).querySelector('input');
        focus.focus({preventScroll:true});
        row(id).scrollIntoView({block:'nearest'});
      }
      status.textContent=`${titles[id]} · ${to+1} of ${ids.length}`;
    }
    function resize(id,w,h){
      const prev=draft.sizes[id],next=size(id,w,h);
      if(prev.w===next.w&&prev.h===next.h)return;
      draft.sizes[id]=next;
      const [width,height]=row(id).querySelectorAll('select');
      width.value=next.w;
      height.innerHTML=heights(id,next);
      slots.get(id).style.cssText=span(next);
      status.textContent=`${titles[id]} · ${width.selectedOptions[0].text} width · ${next.h} row${next.h===1?'':'s'}`;
    }
    draw();
    toggle.focus({preventScroll:true});
    list.onchange=ev=>{
      const el=ev.target,item=el.closest('li'),id=item.dataset.widgetRow;
      if(el.dataset.size){
        const {w,h}={...draft.sizes[id],[el.dataset.size]:Number(el.value)};
        resize(id,w,h);
        return;
      }
      draft.hidden=el.checked?draft.hidden.filter(k=>k!==id):[...draft.hidden,id];
      for(const control of item.querySelectorAll('select,[data-widget-action="new-row"]'))control.disabled=!el.checked;
      layout();
    };
    list.onclick=ev=>{
      const action=ev.target.closest('button')?.dataset.widgetAction;
      if(!action)return;
      const id=ev.target.closest('li').dataset.widgetRow;
      move(id,draft.order.indexOf(id)+(action==='up'?-1:1),action);
    };
    grid.onclick=ev=>{
      const button=ev.target.closest('.widget-hide');
      if(!button)return;
      const id=button.closest('[data-slot]').dataset.slot;
      draft.hidden.push(id);
      draw();
      toggle.focus({preventScroll:true});
    };
    // A drag on a handle belongs to the grid. Keep normal page scrolling everywhere else.
    grid.addEventListener('touchstart',ev=>{
      if(ev.target.closest('.widget-grab,[data-edge]')&&ev.cancelable)ev.preventDefault();
    },{passive:false});
    grid.onpointerdown=ev=>{
      if(!settings.hidden)showOptions(false);
      const slot=ev.target.closest('[data-slot]');
      if(!slot||ev.button!==0||!ev.isPrimary||ev.target.closest('button'))return;
      const edge=ev.target.dataset.edge;
      if(!edge&&ev.pointerType==='touch'&&!ev.target.closest('.widget-grab'))return;
      ev.preventDefault();
      const id=slot.dataset.slot;
      const gesture=edge?resizeDrag(slot.parentElement,slot,edge,ev,draft.sizes,resize):
        moveDrag(grid,slot,ev,drop,target=>{
          if(target===drop)move(id,null,'new-row');
          else move(id,draft.order.indexOf(target.dataset.slot));
        });
      grid.setPointerCapture(ev.pointerId);
      grid.onpointermove=e=>{if(e.pointerId===ev.pointerId)gesture.update(e)};
      function finish(e){
        if(e.pointerId!==ev.pointerId)return;
        grid.onpointermove=grid.onpointerup=grid.onlostpointercapture=null;
        gesture.finish(e.type!=='pointerup');
      }
      grid.onpointerup=grid.onlostpointercapture=finish;
    };
    toolbar.querySelector('[data-widget-action=reset]').onclick=()=>{draft=defaults();draw();showOptions(false)};
    function finish(){
      P.render();
      document.querySelector('[data-board=customize]')?.focus({preventScroll:true});
    }
    toolbar.querySelector('[data-widget-action=cancel]').onclick=finish;
    toolbar.querySelector('[data-widget-action=save]').onclick=()=>{
      try{localStorage.setItem(key,JSON.stringify({...draft,version:3}))}
      catch{P.toast('Could not save the layout. Check available browser storage.');return}
      finish();
    };
  }

  // A pair that fills a row shares its divider. Full-width tiles push others down.
  function resizeDrag(grid,slot,edge,start,sizes,resize){
    const style=getComputedStyle(grid),tracks=style.gridTemplateColumns.split(' ').length;
    const pitch=(grid.clientWidth+parseFloat(style.columnGap))/tracks;
    const step=parseFloat(style.gridAutoRows)+parseFloat(style.rowGap);
    const id=slot.dataset.slot,{w,h}=sizes[id];
    const left=edge==='w',vertical=edge.includes('s'),horizontal=edge!=='s'&&tracks>1;
    const peer=horizontal&&tracks===6&&[...grid.children].find(el=>el!==slot&&el.offsetTop===slot.offsetTop&&
      (left?el.offsetLeft<slot.offsetLeft:el.offsetLeft>slot.offsetLeft)&&sizes[el.dataset.slot].w+w===6);
    const other=peer&&peer.dataset.slot,initial=other&&sizes[other];
    const y=start.pageY;
    slot.classList.add('resizing');
    return {
      update(event){
        const dx=(event.clientX-start.clientX)*(left?-1:1);
        let width=w;
        if(horizontal&&tracks===6){
          const want=w+dx/pitch;
          width=widths.map(([n])=>n).reduce((a,b)=>Math.abs(want-a)<Math.abs(want-b)?a:b);
        }else if(horizontal&&Math.abs(dx)>pitch/3){
          width=dx>0?6:3;
        }
        const delta=vertical?Math.round((event.pageY-y)/step):0;
        const height=h+delta;
        if(other)resize(other,width===6?initial.w:6-width,initial.h);
        resize(id,width,height);
        const count=sizes[id].h;
        const label=tracks===6?widths.find(([n])=>n===width)[1]+' width · ':'';
        slot.dataset.dimensions=label+count+(count===1?' row':' rows');
      },
      finish(cancel){
        if(cancel){
          if(other)resize(other,initial.w,initial.h);
          resize(id,w,h);
        }
        slot.classList.remove('resizing');
        delete slot.dataset.dimensions;
      }
    };
  }

  function moveDrag(grid,slot,start,drop,move){
    let target,frame,x=start.clientX,y=start.clientY;
    const initialY=start.pageY;
    const box=slot.getBoundingClientRect(),bounds=grid.getBoundingClientRect();
    const bottom=drop.hidden?bounds.bottom:drop.getBoundingClientRect().bottom;
    const scrollEdge=matchMedia('(max-width:900px)').matches?120:65;
    const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
    function position(){
      const dx=clamp(x-start.clientX,bounds.left-box.left,bounds.right-box.right);
      const dy=clamp(y+window.scrollY-initialY,bounds.top-box.top,bottom-box.bottom);
      slot.style.translate=`${dx}px ${dy}px`;
      target?.classList.remove('widget-target');
      // Auto-scroll can carry the last row past a stationary pointer. Keep the
      // bottom margin in the drop area, even when the mobile nav overlaps it.
      const below=!drop.hidden&&x>=bounds.left&&x<=bounds.right&&y>=drop.getBoundingClientRect().top-8;
      target=below?drop:document.elementFromPoint(x,y)?.closest('[data-slot]');
      target?.classList.add('widget-target');
    }
    function scroll(){
      if(!grid.isConnected)return;
      const top=grid.previousElementSibling.getBoundingClientRect().bottom;
      const distance=y<top+28?-12:y>innerHeight-scrollEdge?12:0;
      if(distance){
        window.scrollBy(0,distance);
        position();
      }
      frame=requestAnimationFrame(scroll);
    }
    return {
      update(event){
        x=event.clientX;y=event.clientY;
        if(!frame){
          if(Math.hypot(x-start.clientX,y-start.clientY)<4)return;
          slot.classList.add('widget-drag');
          frame=requestAnimationFrame(scroll);
        }
        position();
      },
      finish(cancel){
        cancelAnimationFrame(frame);
        slot.style.translate='';
        slot.classList.remove('widget-drag');
        target?.classList.remove('widget-target');
        if(!cancel&&target)move(target);
      }
    };
  }
  document.addEventListener('keydown',ev=>{
    if(ev.key!=='Escape'||document.querySelector('dialog[open]'))return;
    const bar=document.querySelector('.widget-toolbar');
    if(!bar)return;
    const toggle=bar.querySelector('[data-widget-action=options]');
    if(toggle.getAttribute('aria-expanded')==='true'){
      toggle.click();
      toggle.focus();
    }else bar.querySelector('[data-widget-action=cancel]').click();
  });
  P.widgets={grid,customize};
})();
