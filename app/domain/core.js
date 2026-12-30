/* Shared rules have no DOM dependencies. All IDs are scoped to one installation. */
(() => {
  'use strict';
  const P = globalThis.Pools = {};
  const uid = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36)+Math.random().toString(36).slice(2);
  const esc = str => String(str ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const pad = x => String(x).padStart(2,'0');
  function ymd(d=new Date()) {
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
  }
  function date(value) {
    if (!value) return '';
    const d = new Date(/^\d{4}-\d\d-\d\d$/.test(value) ? value+'T12:00:00' : value);
    return isNaN(d) ? '' : d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:d.getFullYear()===new Date().getFullYear()?undefined:'numeric'});
  }
  function clock(time) {
    if (!time) return 'All day';
    const [h,m]=time.split(':');
    return `${+h%12||12}:${m} ${+h<12?'AM':'PM'}`;
  }
  const money = cents => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD', minimumFractionDigits:cents%100?2:0}).format(Number(cents||0)/100);
  const MILESTONES=[
    {id:'planning',name:'Planning & permits'},
    {id:'dig',name:'Excavation'},
    {id:'structure',name:'Structure & utilities'},
    {id:'finishes',name:'Decking & finishes'},
    {id:'startup',name:'Startup & handover'},
    {id:'other',name:'Other work'}
  ];
  function phaseFor(title) {
    if (/permit|design|plan/i.test(title)) return 'planning';
    if (/steel|rebar|plumb|pipe|shotcrete|electri|gas|trench|shell|pressure/i.test(title)) return 'structure';
    if (/layout|dig|excavat|sand/i.test(title)) return 'dig';
    if (/tile|coping|concrete|deck|plaster|pad|fence|finish/i.test(title)) return 'finishes';
    if (/start|equipment|pump|school|handover/i.test(title)) return 'startup';
    return 'other';
  }
  function initJob(j,s) {
    j.tasks ||= [];
    j.history ||= [];
    j.notesList ||= [];
    j.milestones ||= structuredClone(MILESTONES);
    j.memberIds ||= [];
    j.leadId ||= '';
    j.crewAlias ||= '';
    if (!j.number) j.number = s.jobs.reduce((max,x)=> Math.max(max,Number(x.number)||0),0)+1;
    if(!j.displayLabel) {
      const label=()=> 'Pool '+String(j.number).padStart(3,'0');
      while(s.jobs.some(x=>x!==j&&x.displayLabel?.toLowerCase()===label().toLowerCase()))j.number++;
      j.displayLabel=label();
    }
    if (!j.customerId) {
      j.customerId=uid();
      s.contacts.push({id:j.customerId,client:j.client||'',phone:j.phone||'',email:j.email||'',address:j.address||'',notes:''});
    }
    for(const task of j.tasks) {
      task.milestoneId ||= phaseFor(task.title);
      if (!j.milestones.some(m=>m.id===task.milestoneId)) task.milestoneId='other';
      if (!Object.hasOwn(task,'ownerId') && task.who?.trim()) {
        const name=task.who.trim();
        let person=s.people.find(p=>p.name===name);
        if (!person) {
          person={id:uid(),name,type:/crew/i.test(name)?'crew':'subcontractor',alias:'Crew '+(s.people.length+1)};
          s.people.push(person);
        }
        task.ownerId=person.id;
      }
      task.ownerId ||= '';
    }
    return j;
  }
  function committed(item,s=P.state) {
    return !item?.quoteId || s.quotes.some(q=>q.id===item.quoteId && q.status==='accepted' && (!item.jobId||item.jobId===q.jobId));
  }
  const visibleTasks = (j,s=P.state) => j.tasks.filter(t=>!t.internal && committed(t,s));
  function publicVisits(j,s=P.state) {
    const tasks = new Set(visibleTasks(j,s).map(t=>t.id));
    return s.appts.filter(a=>a.jobId===j.id && a.date && !a.internal && committed(a,s) && (!a.taskId||tasks.has(a.taskId)))
      .sort((a,b)=>(a.date+(a.time||'')).localeCompare(b.date+(b.time||'')));
  }
  function progress(j,publicOnly=false,s=P.state) {
    const tasks = publicOnly ? visibleTasks(j,s) : j.tasks.filter(t=>committed(t,s));
    const done=tasks.filter(t=>t.status==='done').length, total=tasks.length;
    const next=['doing','blocked','next','todo'].map(key=>tasks.find(t=>t.status===key)).find(Boolean);
    return {done,total,pct:total?Math.round(100*done/total):0,next};
  }
  function canJob(j) {
    if(!j) return false;
    if(P.role==='admin') return true;
    if(!P.actor) return false;
    if(P.role==='customer') return j.id===P.actor;
    return !j.archived && (j.leadId===P.actor || j.memberIds.includes(P.actor) || j.tasks.some(t=>P.mine(t)&&committed(t)));
  }
  function changeStatus(jobId,taskId,status,reason='') {
    const current=P.job(jobId);
    if(!canJob(current)||current.archived||P.role==='customer')return false;
    const task=current.tasks.find(t=>t.id===taskId);
    if(task&&['doing','done'].includes(status)){
      const visit=P.state.appts.find(a=>a.jobId===jobId&&a.taskId===taskId&&!a.outcome);
      const [state,reason]=P.readiness(current,task,visit);
      if(['Blocked','At risk'].includes(state)&&!confirm(reason+' Continue with this step?'))return false;
    }
    return P.commit(({done:'Step completed',todo:'Step reopened',next:'Next step set',doing:'Work started',blocked:'Delay recorded'})[status]||'Step updated',s=>{
      const j=s.jobs.find(x=>x.id===jobId),t=j.tasks.find(x=>x.id===taskId);
      if(!t||!committed(t,s)||(P.role==='worker'&&!P.mine(t))) throw Error('This step is not assigned to you.');
      if(!['done','todo','next','doing','blocked'].includes(status)||t.status===status)throw Error('Choose a different status.');
      const wasDone=t.status==='done';
      t.status=status;
      t.reason=status==='blocked'?reason:'';
      if(status!=='blocked'){t.publicReason='';t.publicCheck='';}
      t.doneAt=status==='done'?Date.now():null;
      t.doneBy=t.doneAt?P.actorName():'';
      if(status==='done') {
        if (s.settings.autoNext && !j.tasks.some(t=>committed(t,s)&&['next','doing'].includes(t.status))) {
          const next=j.tasks.find(t=>t.status==='todo'&&committed(t,s));
          if(next) next.status='next';
        }
        if (!t.internal) P.queueMilestones?.(s,j,t);
      } else if(wasDone && !t.internal) {
        s.outbox=(s.outbox||[]).filter(m=>m.jobId!==j.id||m.milestoneId!==t.milestoneId||m.sentAt);
      }
    },{jobId,undo:true,detail:current.tasks.find(t=>t.id===taskId)?.title});
  }

  function moveJob(s,id,beforeId=null,remove=false) {
    if(!s.jobs.some(j=>j.id===id&&!j.archived)) throw Error('Select an open job.');
    if(id===beforeId)return;
    const ids=s.board.jobIds.filter(x=>x!==id);
    if(!remove) ids.splice(ids.includes(beforeId)?ids.indexOf(beforeId):ids.length,0,id);
    s.board.jobIds=ids;
  }
  P.isHouseCrew=name=>/^in[\s-]*house(?:\s+crew)?$/i.test(String(name||'').trim());
  // Backups can still reference groups. Keep their IDs for history, but only
  // offer individual people for new assignments.
  P.isCrewMember=p=>!!p && (!p.type || p.type==='person') && !P.isHouseCrew(p.name);
  P.crewMember=(id,s=P.state)=>id?s.people.find(p=>p.id===id && P.isCrewMember(p)):undefined;
  P.cleanMemberName=value=>String(value||'').trim().replace(/\s+/g,' ');
  P.memberNameError=name=>{
    if(!name || P.isHouseCrew(name))return 'Enter the crew member’s name.';
    if(name.length>80)return 'Use a name of 80 characters or fewer.';
    if(/@|https?:|(?:\d\D*){7}/i.test(name))return 'Enter a name without contact details.';
    return '';
  };
  // The caller supplies either the assignment draft or the pending save.
  P.addMember=(people,value)=>{
    const name=P.cleanMemberName(value),error=P.memberNameError(name);
    if(error)throw Error(error);
    const matches=people.filter(p=>P.isCrewMember(p)&&P.cleanMemberName(p.name).toLowerCase()===name.toLowerCase());
    if(matches.length>1)throw Error('Several people have this name. Select one from the list.');
    if(matches.length)return matches[0];
    const member={id:uid(),name,type:'person'};
    people.push(member);
    return member;
  };
  P.lobbyLabelAllowed=(label,s=P.state)=>{
    if(!label || typeof label!=='string' || /@|https?:|(?:\d\D*){7}/i.test(label))return false;
    const normalize=str=>String(str||'').trim().replace(/\s+/g,' ').toLowerCase();
    const text=normalize(label);
    if(!text)return false;
    const privateValues=[...s.jobs.flatMap(j=>[j.address,j.client]),...s.people.map(p=>p.name)];
    return !privateValues.map(normalize).some(value=>value===text || (value.length>3&&text.includes(value)));
  };
  const job=id=>P.state?.jobs.find(j=>j.id===id);
  const contact=id=>P.state.contacts.find(c=>c.id===id);
  const person=id=>P.state.people.find(p=>p.id===id);
  const actorName=()=>P.role==='admin'?'Office':P.role==='worker'?person(P.actor)?.name||'Crew':job(P.actor)?.client||'Customer';
  const mine=t=>!!t && !!P.actor && P.role==='worker' && t.ownerId===P.actor;
  const milestone=(j,t)=>j.milestones.find(m=>m.id===t?.milestoneId)||MILESTONES.at(-1);
  Object.assign(P,{uid,esc,ymd,date,clock,money,MILESTONES,phaseFor,initJob,committed,visibleTasks,publicVisits,progress,canJob,changeStatus,moveJob,job,contact,person,actorName,mine,milestone});
})();


// Dates are site-local. A scheduled start without a time is a date marker.
(() => {
  const P=globalThis.Pools;
  const dayOffset=(days,base=P.ymd())=>{
    const d=new Date(base+'T12:00:00');
    d.setDate(d.getDate()+days);
    return P.ymd(d);
  };
  const slot=a=>a.date+(a.time||'99:99');
  const bySlot=(a,b)=>slot(a).localeCompare(slot(b));
  function upcoming(a,now=new Date()){
    return !!a.date && !a.outcome && slot(a)>=P.ymd(now)+now.toTimeString().slice(0,5);
  }
  function publicSchedule(j,s=P.state){
    const now=new Date();
    const visits=P.publicVisits(j,s);
    return visits.filter(a=>upcoming(a,now)&&!(a.id===j.startApptId&&!a.time&&
      visits.some(v=>v.date===a.date&&v.time&&v.outcome!=='Cancelled'))).sort(bySlot);
  }
  function crewFor(a,s=P.state){
    if(a.crewId)return a.crewId;
    const j=s.jobs.find(j=>j.id===a.jobId);
    return (a.taskId && j?.tasks.find(t=>t.id===a.taskId)?.ownerId) || (j?.startApptId===a.id && j.leadId) || '';
  }
  function conflicts(a,s=P.state){
    const crew=crewFor(a,s);
    if(!a.time||!crew||a.outcome)return [];
    const minute=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
    const end=v=>minute(v.time)+Math.max(1,Number(v.duration)||1);
    return s.appts.filter(b=>a.id!==b.id&&b.time&&b.date===a.date&&!b.outcome&&crewFor(b,s)===crew&&
      !s.jobs.some(j=>j.id===b.jobId&&j.archived)&&P.committed(b,s)&&minute(a.time)<end(b)&&minute(b.time)<end(a));
  }
  function confirmBookings(old,s){
    const before=new Map(old.appts.map(a=>[a.id,a]));
    for(const a of s.appts){
      const was=before.get(a.id);
      if(was && ['date','time','duration','jobId'].every(k=>was[k]===a[k]) && crewFor(a,s)===crewFor(was,old))continue;
      const hits=conflicts(a,s);
      if(!hits.length)continue;
      const name=s.people.find(p=>p.id===crewFor(a,s))?.name;
      const describe=v=>{
        const j=s.jobs.find(j=>j.id===v.jobId);
        const label=j&&P.canJob(j)?j.address:P.role==='admin'?v.title:'Another site';
        return label+' · '+P.date(v.date)+' '+P.clock(v.time);
      };
      if(!confirm(name+' has overlapping visits.\n'+[a,...hits].map(describe).join('\n')+'\nKeep both bookings?'))return false;
    }
    return true;
  }
  const completeQty=m=>!!String(m.qty||'').trim()&&(!/^[\d.,\s]+$/.test(m.qty)||Number(String(m.qty).replaceAll(',',''))>0&&!!m.unit?.trim());
  function readiness(j,t,visit,s=P.state){
    if(t?.status==='blocked')return ['Blocked',t.reason||'Resolve the reported delay.'];
    if(visit?.changeRequest||visit?.needsReview)return ['At risk','Review the visit date.'];
    if(visit&&conflicts(visit,s).length)return ['At risk','Overlapping crew visits.'];
    if(!t)return ['Check',visit?'Confirm site requirements.':'Review the project.'];
    const required=j.tasks.find(x=>x.id===t.dependsOn&&P.committed(x,s));
    if(required&&required.status!=='done')return ['Blocked','Waiting for '+required.title];
    const materials=s.materials.filter(m=>m.jobId===j.id&&m.taskId===t.id&&P.committed(m,s)&&m.status!=='delivered');
    for(const m of materials){
      const due=visit?.date||m.needBy;
      if(m.status==='order'||!m.deliveryDate||m.deliveryDate<P.ymd()||due&&m.deliveryDate>due)
        return ['At risk',m.name+' · '+(m.status==='order'?'Not ordered':m.deliveryDate?'Check delivery '+P.date(m.deliveryDate):'Delivery unconfirmed')];
    }
    if(materials.length)return ['Delivery due','Confirm receipt of '+materials[0].name];
    if(!P.crewMember(visit?.crewId||t.ownerId,s))return ['Unassigned','Choose a crew member.'];
    return ['Ready','No recorded blockers.'];
  }
  Object.assign(P,{dayOffset,bySlot,upcoming,publicSchedule,crewFor,conflicts,confirmBookings,completeQty,readiness});
})();
