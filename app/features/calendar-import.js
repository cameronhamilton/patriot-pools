(() => {
  'use strict';
  const P=globalThis.Pools, W=P.work;

  // Loading an HTML file directly disallows local workers. Keep that demo mode usable too.
  let localParser;
  async function loadLocalParser(){
    for(const path of ['app/vendor/ical.min.js','app/data/ical.js']){
      await new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.src=path;
        script.onload=resolve;
        script.onerror=()=>reject(Error('Open the app using the local server to import a calendar.'));
        document.head.append(script);
      });
    }
  }

  W.actions.importCalendar=()=>{
    if(!W.admin() || P.preview || P.readOnly)return;
    const dialog=P.modal('Import calendar',`
      <form id="calendar-import" class="work wk-stack">
        <p>Import a copy of events from Google Calendar or Apple Calendar. You can review them before saving.</p>
        <details class="calendar-instructions"><summary>Where do I get the file?</summary>
          <p><b>Google Calendar</b> · On a computer, open the calendar’s menu, then Settings and sharing → Export calendar. If you receive a ZIP file, extract it first.</p>
          <p><b>Apple Calendar</b> · On a Mac, select one calendar and choose File → Export → Export.</p>
        </details>
        <label class="field">Calendar file (.ics, up to 5 MB)
          <input type="file" accept=".ics,text/calendar"></label>
        <div><button type="button" class="btn ghost sm" data-sample-calendar>Preview sample events</button></div>
        <div class="wk-callout wk-alert" role="alert" hidden></div>
        <div role="status" class="sub"></div>
        <div class="calendar-warnings" hidden></div>
        <div class="calendar-preview" hidden>
          <div class="wk-split"><b class="calendar-count"></b>
            <div class="wk-line"><button type="button" data-pick="all">Select all</button>
              <button type="button" data-pick="future">Today onward</button>
              <button type="button" data-pick="none">Clear</button></div></div>
          <div class="calendar-list"></div>
        </div>
        <p class="sub" data-calendar-help>New appointments are visible only to the office. Open an appointment to link it to a job or assign crew. Changes in the original calendar won’t sync.</p>
      </form>`,`<button type="button" class="btn ghost" data-close>Cancel</button>
      <button type="submit" class="btn accent" form="calendar-import" disabled>Import selected</button>`);
    const form=dialog.querySelector('form'), file=form.querySelector('[type=file]');
    const submit=dialog.querySelector('[form=calendar-import]');
    const status=form.querySelector('[role=status]'), alert=form.querySelector('[role=alert]');
    const preview=form.querySelector('.calendar-preview'), list=form.querySelector('.calendar-list');
    const warnings=form.querySelector('.calendar-warnings'), count=form.querySelector('.calendar-count');
    const help=form.querySelector('[data-calendar-help]'), fileHelp=help.textContent;
    const eventKey=a=>a.sampleKey||a.importKey;
    let worker, timer, request=0, events=[];
    function stop(){
      clearTimeout(timer);
      worker?.terminate();
      worker=null;
    }
    dialog.addEventListener('close',stop,{once:true});
    function update(){
      const n=list.querySelectorAll(':checked').length;
      count.textContent=n+' of '+events.length+' selected';
      submit.disabled=!n;
    }
    function review(data,samples=false){
      stop();
      const seen=new Set(P.state.appts.map(eventKey).filter(Boolean));
      events=data.events.filter(a=>{
        if(seen.has(eventKey(a)))return false;
        seen.add(eventKey(a));
        return true;
      });
      const skipped=data.events.length-events.length;
      status.textContent=[!events.length?'No new events to import':'Times shown in '+Intl.DateTimeFormat().resolvedOptions().timeZone,
        skipped?skipped+' duplicate'+(skipped===1?'':'s')+' skipped':''].filter(Boolean).join(' · ');
      warnings.hidden=!data.warnings.length;
      warnings.textContent=data.warnings.join(' ');
      if(samples)help.textContent='Sample visits are shared with crew on matching demo jobs. Unmatched events stay office only. Homeowners won’t see these entries.';
      preview.hidden=!events.length;
      list.innerHTML=events.map((v,i)=>`<label>
        <input type="checkbox" value="${i}" checked>
        <span><b>${P.esc(v.title)}</b><small>${P.date(v.date)} · ${P.clock(v.time)}${v.duration?' · '+v.duration+' min':''}</small>
        ${samples?`<small>${v.jobId?P.esc(P.job(v.jobId).address+' · '+P.person(v.crewId).name):'Office only'}</small>`:''}
        ${v.notes?`<small class="calendar-note">${P.esc(v.notes)}</small>`:''}</span></label>`).join('');
      update();
    }
    function fail(message){
      stop();
      status.textContent='';
      alert.hidden=false;
      alert.textContent=message;
    }
    function reset(){
      request++;
      stop();
      events=[];
      list.replaceChildren();
      submit.disabled=alert.hidden=preview.hidden=warnings.hidden=true;
      status.textContent='';
      help.textContent=fileHelp;
    }
    form.querySelector('[data-sample-calendar]').onclick=()=>{
      reset();
      file.value='';
      review({events:P.sampleCalendar(P.state),warnings:[]},true);
    };
    file.onchange=async()=>{
      reset();
      const id=request, selected=file.files[0];
      if(!selected)return;
      if(!/\.ics$/i.test(selected.name))return fail('Choose a .ics calendar file. Extract ZIP downloads first.');
      if(selected.size>5*1024*1024)return fail('Choose a calendar file smaller than 5 MB.');
      status.textContent='Reading events…';
      try{
        const text=await selected.text();
        if(id!==request || !form.isConnected)return;
        if(location.protocol==='file:'){
          await (localParser ||= loadLocalParser());
          if(id===request && form.isConnected)review(P.parseCalendar(text));
          return;
        }
        worker=new Worker('app/data/calendar-worker.js?v=20261230-tv2');
        worker.onmessage=({data})=>data.error?fail(data.error):review(data);
        worker.onerror=()=>fail('Could not read this file. Try exporting the calendar again.');
        timer=setTimeout(()=>fail('This file took too long to process. Try a smaller calendar.'),10000);
        worker.postMessage(text);
      }catch(err){ if(id===request && form.isConnected)fail(err.message); }
    };
    list.onchange=update;
    preview.onclick=ev=>{
      const choice=ev.target.dataset.pick;
      if(!choice)return;
      const today=P.ymd();
      for(const box of list.querySelectorAll('input')){
        box.checked=choice==='all'||(choice==='future' && events[box.value].date>=today);
      }
      update();
    };
    form.onsubmit=ev=>{
      ev.preventDefault();
      const chosen=[...list.querySelectorAll(':checked')].map(box=>events[box.value]);
      if(!chosen.length || !W.admin())return;
      const saved=P.commit(chosen.length===1?'Appointment imported':chosen.length+' appointments imported',s=>{
        const keys=new Set(s.appts.map(eventKey));
        for(const v of chosen){
          if(keys.has(eventKey(v)))throw Error('Appointments changed. Preview the events again.');
          const assignment=v.sampleKey?{jobId:v.jobId,crewId:v.crewId,type:v.type}:{jobId:'',crewId:'',type:'visit'};
          s.appts.push({...v,...assignment,id:P.uid(),taskId:'',internal:true});
        }
      },{close:true,undo:true,render:false});
      if(saved)P.go('cal/'+chosen[0].date);
    };
  };
})();
