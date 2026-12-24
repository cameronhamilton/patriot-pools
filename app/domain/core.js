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
    return P.commit(({done:'Step completed',todo:'Step reopened',next:'Next step set',doing:'Work started',blocked:'Delay recorded'})[status]||'Step updated',s=>{
      const j=s.jobs.find(x=>x.id===jobId),t=j.tasks.find(x=>x.id===taskId);
      if(!t||!committed(t,s)||(P.role==='worker'&&!P.mine(t))) throw Error('This step is not assigned to you.');
      if(!['done','todo','next','doing','blocked'].includes(status)||t.status===status)throw Error('Choose a different status.');
      const wasDone=t.status==='done';
      t.status=status;
      t.reason=status==='blocked'?reason:'';
      if(status!=='blocked')t.publicReason='';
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
