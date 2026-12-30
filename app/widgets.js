/* Dashboard layout is a browser preference. It never changes job order or lobby data. */
(() => {
  'use strict';
  const P=globalThis.Pools;
  const key='pp.office.widgets';
  const titles={
    stats:'Job overview',active:'Active jobs',schedule:'Schedule',available:'Available jobs',
    lobby:'Lobby display',attention:'Needs attention',replies:'Customer replies'
  };
  const ids=Object.keys(titles);
  const defaults=()=>({order:[...ids],hidden:['attention','replies']});
  function read(){
    try{
      const value=JSON.parse(localStorage.getItem(key));
      if(Array.isArray(value?.order)&&value.order.length===ids.length&&ids.every(id=>value.order.includes(id))&&Array.isArray(value.hidden)){
        return {order:value.order,hidden:ids.filter(id=>value.hidden.includes(id))};
      }
    }catch{}
    return defaults();
  }

  // The overview occupies its own row. Pair adjacent panels in reading order,
  // allowing an unmatched panel to fill the row on either side of the overview.
  function grid(views){
    const {order,hidden}=read();
    const visible=order.filter(id=>!hidden.includes(id));
    const rows=[];
    for(let i=0;i<visible.length;i++){
      const id=visible[i],next=visible[i+1];
      const first=views[id]();
      if(!next||id==='stats'||next==='stats')rows.push(first);
      else{
        rows.push(`<div class="widget-pair">${first}${views[next]()}</div>`);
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
