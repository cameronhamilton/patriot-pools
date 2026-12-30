// Load app/vendor/ical.min.js first. It exposes ICAL as a classic browser script.
// Unmodified dist/ical.es5.min.cjs from ical.js 2.2.1, MPL 2.0 (app/vendor/ical-LICENSE.txt).
// https://registry.npmjs.org/ical.js/-/ical.js-2.2.1.tgz
(() => {
  'use strict';
  const P=globalThis.Pools;
  const LIMIT=5000, DAY=86400000, MAX_SIZE=5*1024*1024;
  const pad=n=>String(n).padStart(2,'0');
  const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  const property=(event,key)=>event.find(p=>p[0]===key);
  const value=(event,key)=>property(event,key)?.[3];
  const field=(event,key)=>String(value(event,key)??'').trim();
  const invalid=()=>{throw Error('Choose a valid iCalendar (.ics) file with complete calendar entries.')};

  // ical.js tolerates mismatched END tags. Reject these before extracting records.
  function calendarText(text){
    if(typeof text!=='string')invalid();
    if(text.length>MAX_SIZE||new TextEncoder().encode(text).length>MAX_SIZE)throw Error('Choose a smaller calendar export (up to 5 MB).');
    const source=text.replace(/^\uFEFF/,'').trim().replace(/\r\n?/g,'\n').replace(/\n[ \t]/g,'');
    const stack=[];
    for(const [,tag,kind] of source.matchAll(/^(BEGIN|END):([^\n]+)$/gim)){
      if(tag.toUpperCase()==='BEGIN')stack.push(kind.toUpperCase());
      else if(stack.pop()!==kind.toUpperCase())invalid();
      if(stack.length>20)invalid();
    }
    if(stack.length)invalid();
    return source;
  }

  // ICAL.parse returns wall-clock fields in jCal format. Use the browser's timezone
  // database, including when an export omits the optional VTIMEZONE component.
  function dateReader(){
    const zones=new Map();
    function zoned(wall,tz){
      if(!zones.has(tz)){
        if(zones.size>=100)throw Error();
        zones.set(tz,new Intl.DateTimeFormat('en-GB',{
          timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',
          hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'
        }));
      }
      let instant=wall;
      for(let i=0;i<3;i++){
        const parts={};
        for(const {type,value} of zones.get(tz).formatToParts(instant))parts[type]=Number(value);
        const offset=Date.UTC(parts.year,parts.month-1,parts.day,parts.hour,parts.minute,parts.second)-wall;
        if(!offset)return instant;
        instant-=offset;
      }
      throw Error(); // A skipped local time at the spring DST transition.
    }
    return function read(raw,tz){
      if(typeof raw!=='string'||!/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d:\d\dZ?)?$/.test(raw))throw Error();
      const allDay=raw.length===10;
      const utc=raw.endsWith('Z');
      const iso=allDay?raw+'T00:00:00':raw.replace(/Z$/,'');
      const wall=Date.parse(iso+'Z');
      if(new Date(wall).toISOString().slice(0,19)!==iso)throw Error();
      const stamp=utc||allDay?wall:tz?zoned(wall,tz):Date.parse(raw);
      const d=new Date(stamp);
      const date=allDay?raw:ymd(d);
      const time=allDay?'':pad(d.getHours())+':'+pad(d.getMinutes());
      if(date.length!==10||(!tz&&!utc&&!allDay&&date+'T'+time!==raw.slice(0,16)))throw Error();
      return {stamp,date,time};
    };
  }

  // Keep the iterator to predictable calendar-day rules. Reject sub-day frequencies,
  // intersecting filters and large combinations before they can do unbounded work.
  function supported(rule){
    const {freq,count,interval=1,byday,bymonthday}=rule;
    if(!['DAILY','WEEKLY','MONTHLY','YEARLY'].includes(freq)||interval<1||interval>365)return false;
    if(count!=null&&(!Number.isSafeInteger(count)||count<1))return false;
    if(Object.keys(rule).some(k=>!['freq','count','until','interval','wkst','byday','bymonthday'].includes(k)))return false;
    if(bymonthday!=null)return freq==='MONTHLY'&&!byday&&Number.isInteger(bymonthday)&&Math.abs(bymonthday)>=1&&Math.abs(bymonthday)<=31;
    if(!byday)return true;
    if(freq==='MONTHLY')return /^-?[1-4](MO|TU|WE|TH|FR|SA|SU)$/.test(byday);
    const days=[].concat(byday);
    return (freq==='WEEKLY'||freq==='DAILY'&&interval===1)&&days.length<=7&&days.every(d=>/^(MO|TU|WE|TH|FR|SA|SU)$/.test(d));
  }

  function parseCalendar(text){
    const source=calendarText(text);
    const ICAL=globalThis.ICAL;
    if(!ICAL)throw Error('The calendar reader did not load. Reload this page and try again.');
    let calendar;
    try{
      calendar=ICAL.parse(source);
    }catch{invalid()}
    if(calendar[0]!=='vcalendar')invalid();
    const entries=calendar[2].filter(c=>c[0]==='vevent').map(c=>c[1]);
    if(entries.length>LIMIT)throw Error('Choose a smaller export with up to 5,000 calendar entries.');
    const events=[],counts=new Map(),read=dateReader();
    const warn=message=>counts.set(message,(counts.get(message)||0)+1);
    const cancelled=field(calendar[1],'method').toUpperCase()==='CANCEL';
    const today=ymd(new Date());
    const overrides=new Set();
    const key=(uid,date)=>JSON.stringify([uid,date?.stamp??'']);
    const fromProp=p=>read(p[3],p[1].tzid);
    // A moved or cancelled instance replaces the original time in its master series.
    for(const entry of entries){
      const original=property(entry,'recurrence-id');
      if(original){
        try{overrides.add(key(field(entry,'uid'),fromProp(original)))}catch{/* Report malformed events below. */}
      }
    }
    let budget=20000,remainingText=MAX_SIZE;
    for(const entry of entries){
      if(events.length>=LIMIT){warn('Preview limited to the first 5,000 visits.');break}
      if(cancelled||field(entry,'status').toUpperCase()==='CANCELLED'){
        warn('Cancelled events skipped.');continue;
      }
      try{
        const start=property(entry,'dtstart'),end=property(entry,'dtend'),durationText=field(entry,'duration');
        const original=property(entry,'recurrence-id');
        const first=fromProp(start),tz=start[1].tzid;
        const title=field(entry,'summary')||'Untitled event';
        const location=field(entry,'location');
        const notes=[location&&'Location: '+location,field(entry,'description')].filter(Boolean).join('\n');
        const uid=field(entry,'uid')||JSON.stringify([title.slice(0,300),start[3],location.slice(0,100)]);
        if(uid.length>1024||title.length>500||notes.length>16000){
          warn('Events with unusually long IDs, titles or notes skipped.');continue;
        }
        let duration=null;
        if(end||durationText){
          const minutes=end?(fromProp(end).stamp-first.stamp)/60000:ICAL.Duration.fromString(durationText).toSeconds()/60;
          if(!Number.isFinite(minutes)||minutes<0)throw Error();
          if(minutes>1440)warn('Multi-day events imported on their start date only.');
          else if(first.time&&minutes>0)duration=Math.ceil(minutes);
        }
        const add=(date,occurrence)=>{
          const importKey=key(uid,occurrence);
          remainingText-=title.length+notes.length+importKey.length;
          if(remainingText<0)throw Error();
          events.push({title,date:date.date,time:date.time,duration,notes,importKey});
        };
        const rule=value(entry,'rrule');
        if(property(entry,'rdate')||property(entry,'exrule')||entry.filter(p=>p[0]==='rrule').length>1||rule&&!supported(rule)){
          warn('Events with unsupported recurrence rules skipped.');continue;
        }
        if(!rule){add(first,original&&fromProp(original));continue}
        if(budget<=0){warn('Recurrence processing limit reached. Some visits were skipped.');continue}
        const excluded=new Set();
        for(const p of entry.filter(p=>p[0]==='exdate')){
          for(const raw of p.slice(3))excluded.add(read(raw,p[1].tzid||tz).stamp);
        }
        const {until,...parts}=rule;
        const infinite=!until&&!rule.count;
        const stop=until?read(until,tz).stamp:infinite?Math.max(first.stamp,Date.parse(today))+366*DAY:Infinity;
        if(infinite)warn('Open-ended recurring events limited to one year from today or the series start, whichever is later.');
        const iter=new ICAL.Recur(parts).iterator(ICAL.Time.fromString(start[3]));
        let generated=0;
        while(true){
          if(generated>=LIMIT||budget<=0||events.length>=LIMIT){warn('Recurrence processing limit reached. Some visits were skipped.');break}
          budget--;
          const next=iter.next();
          if(!next)break;
          generated++;
          const date=read(next.toString(),tz);
          if(date.stamp>stop)break;
          if(infinite&&date.date<today||excluded.has(date.stamp)||overrides.has(key(uid,date)))continue;
          add(date,date);
        }
      }catch{
        if(remainingText<0)throw Error('The expanded calendar is too large. Try a smaller export.');
        warn('Events with invalid dates, unsupported time zones or invalid durations skipped.');
      }
    }
    events.sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
    const warnings=Array.from(counts,([message,n])=>n>1?message+' ('+n+')':message);
    return {events,warnings};
  }
  P.parseCalendar=parseCalendar;
})();
