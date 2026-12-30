// Fictional projects for a fresh workspace or an explicit demo reset.
// Make each relationship by ID at creation time, independent of display names.
(function(P) {
'use strict';

const DEFAULTS = {company: 'Patriot Pools', senderName: '', replyTo: '', phone: '', accent: '#1b2a4e', theme:'light',
  signoff: 'Thank you for building with us,', showCrew: false, autoEmail: true, autoNext: true, hideDone: false,
  template: ['Permitting', 'Layout and dig', 'Steel and rebar', 'Long plumb', 'Electrical connections', 'Gas line', 'Shotcrete', 'Backfill trenches',
    'Tile and coping install', 'Concrete pad and decking', 'Set equipment', 'Build fence', 'Plaster', 'Start-up and pool school'].join('\n')};

P.defaults = DEFAULTS;
P.companyName = settings => !settings.company || settings.company === 'Pools & Spa Co.' ? DEFAULTS.company : settings.company;

function demoData(settings) {
  const {uid} = P;
  const s = {schemaVersion:P.SCHEMA, revision:0, settings:{...DEFAULTS,...settings}, board:{jobIds:[]},
    jobs:[], contacts:[], people:[], appts:[], materials:[], quotes:[], updates:[], publications:[], dms:[], log:[], outbox:[]};

  // Anchor once in local time. Nonzero offsets count working days. Keep today's
  // appointments on the day of the demo, even for a weekend walkthrough.
  const today = new Date();
  function day(offset, hour = 12, minute = 0) {
    const d = new Date(today);
    d.setHours(hour,minute,0,0);
    const direction = Math.sign(offset);
    while (offset) {
      d.setDate(d.getDate()+direction);
      const thanksgiving = d.getMonth()===10 && d.getDay()===4 && d.getDate()>=22 && d.getDate()<=28;
      if (thanksgiving || [0,6].includes(d.getDay()) || ['01-01','07-04','12-25'].includes(P.ymd(d).slice(5))) continue;
      offset -= direction;
    }
    return d;
  }
  const date = offset => P.ymd(day(offset));
  const at = (offset,hour,minute) => day(offset,hour,minute).getTime();

  function person(name,lastCrewRole,line) {
    const p = {id:uid(),name,type:'person',lastCrewRole,phone:'(919) 555-'+line,
      email:name.toLowerCase().replace(' ','.')+'@example.com'};
    s.people.push(p);
    return p;
  }
  const jordan = person('Jordan Lee','Equipment installer','0101');
  const marcus = person('Marcus Hill','Foreman','0102');
  const elena = person('Elena Torres','Project manager','0103');
  const ben = person('Ben Walker','Foreman','0104');
  const casey = person('Casey Morgan','Equipment operator','0105');
  const diego = person('Diego Ramirez','Concrete finisher','0106');
  const priya = person('Priya Shah','Plumber','0107');
  const theo = person('Theo Nguyen','Electrician','0108');

  function event(j,time,label,detail,actor='Office') {
    j.history.unshift({id:uid(),at:time,actor,label,detail});
  }
  function visit(j,task,when,time,title,type,notes='',owner) {
    const a = {id:uid(),jobId:j.id,taskId:task?.id || '',crewId:owner?.id || task?.ownerId || j.leadId,
      date:typeof when==='string'?when:date(when),time,title,type,notes,internal:false};
    s.appts.push(a);
    return a;
  }
  function project(number,address,client,phone,label,team,proposed,end,start,roles={}) {
    const email = client.toLowerCase().replace(' ','.')+'@example.com';
    const j = P.initJob({id:uid(),number,address,client,email,phone,displayLabel:label,
      memberIds:team.map(p=>p.id),leadId:team[0].id,proposedStart:date(proposed),proposedEnd:date(end),
      memberRoles:Object.fromEntries(team.map(p=>[p.id,roles[p.id]||p.lastCrewRole])),
      notes:'',closeouts:[],archived:false,clientSeenAt:+today,updSeenAt:+today},s);
    s.jobs.push(j);
    if (start != null) {
      j.startApptId = visit(j,null,start,'','Scheduled start','install').id;
      event(j,at(start-4,10,15),'Start confirmed',P.date(date(start)));
    }
    return j;
  }
  // A numeric state is the day a step was finished. Open steps carry the
  // same workflow status as steps created in the job editor.
  function step(j,phase,title,owner,state,description='',preparation='',internal=false) {
    const done = typeof state === 'number';
    const t = {id:uid(),title,milestoneId:phase,ownerId:owner.id,who:owner.name,internal,
      status:done?'done':state,description,preparation,createdAt:s.quotes.find(q=>q.jobId===j.id).sentAt,
      doneAt:done?at(state,14,30):null,doneBy:done?owner.name:''};
    j.tasks.push(t);
    return t;
  }
  function note(j,kind,text,important=false,quote=null) {
    j.notesList.push({id:uid(),kind,text,important,quoteId:quote?.id || ''});
  }
  function quote(j,title,amount,scope,sent,accepted,base=null,impact='') {
    const id = uid();
    const q = {id,jobId:j.id,title,amount,cents:amount*100,scope,impact,version:1,familyId:id,
      baseId:base?.id || '',previousCents:base?.cents || 0,date:date(sent),sentAt:at(sent,10,25),
      status:accepted!=null?'accepted':'sent',notes:'',fileId:'',fileType:'',fileName:''};
    if (accepted!=null) {
      q.answeredAt = q.releasedAt = at(accepted,11,18);
      q.decisionBy = j.customerId;
      q.decisionName = j.client;
      if (accepted < -1) q.ackAt = at(accepted,13,5);
    }
    s.quotes.push(q);
    return q;
  }
  function material(j,t,name,qty,unit,supplier,need,orderRef='',ordered=null,delivery=null,info={}) {
    const arrived = delivery!=null && delivery<0;
    s.materials.push({id:uid(),jobId:j.id,taskId:t?.id || '',name,qty:String(qty),unit,supplier,orderRef,
      status:arrived?'delivered':ordered!=null?'ordered':'order',needBy:date(need),
      orderedAt:ordered!=null?at(ordered,9,35):null,deliveryDate:delivery!=null?date(delivery):'',
      deliveredAt:arrived?at(delivery,8,20):null,quoteId:'',notes:'',installedProduct:'',installedDate:'',
      model:'',serial:'',lot:'',...info});
  }
  function update(j,t,person,offset,text,approved,photos=[]) {
    const u = {id:uid(),jobId:j.id,taskId:t.id,authorId:person.id,by:person.name,at:at(offset,15,12),text,photos};
    s.updates.push(u);
    if (!approved) return;
    u.sentAt = at(offset,16,5);
    s.publications.push({id:uid(),submissionId:u.id,jobId:j.id,taskId:t.id,at:u.sentAt,text:approved,
      photos:[...photos],seenAt:at(offset,18,42)});
  }
  function mail(j,offset,subject,body,kind='email') {
    const time = at(offset,16,20);
    if (kind==='email') j.lastEmailAt = Math.max(j.lastEmailAt || 0,time);
    s.log.push({id:uid(),jobId:j.id,at:time,kind,body,subject,simulated:true,senderName:P.companyName(s.settings),
      address:j.address,toName:j.client,to:kind==='email'?j.email:j.phone});
  }
  function question(j,offset,body,reply) {
    const msg = {id:uid(),jobId:j.id,from:'client',kind:'text',simulated:true,at:at(offset,16,41),body};
    s.dms.push(msg);
    if (!reply) return;
    msg.handledAt = msg.readAt = at(offset,17,8);
    s.dms.push({id:uid(),jobId:j.id,from:'office',at:msg.handledAt,body:reply,kind:'text',simulated:true,to:j.phone,toName:j.client});
  }
  function archive(j,offset,note) {
    j.handoverAt = at(offset,10,45);
    j.closedAt = at(offset,15,10);
    j.archived = true;
    j.closeouts.push({at:j.closedAt,by:'Office',archived:true,handoverAt:j.handoverAt,note,address:j.address,
      client:j.client,products:structuredClone(s.materials.filter(m=>m.jobId===j.id))});
    event(j,j.closedAt,'Handover complete',note);
  }

  // A pool and raised spa, ready for the tile delivery.
  const maple = project(2417,'740 Maple Fern Way','Delia Fairmont','(919) 555-0142','Courtyard Spa',
    [jordan,marcus,casey,priya,diego],-35,21,-33,{[jordan.id]:'Project manager',[marcus.id]:'Tile installer',[diego.id]:'Shotcrete installer'});
  const pool = quote(maple,'Pool, spa and decking',68500,
    '14 × 28 ft pool with a raised spillover spa, travertine coping, a brushed concrete deck and startup service.',-54,-51);
  const lights = quote(maple,'Waterfall lights add-on',2350,
    'Add two dimmable LED fixtures below the spa spillway, including wiring, controls and installation.',-2,null,pool,
    'We can fit the lights during tile work if you approve before the crew sets the coping.');
  step(maple,'finishes','Order coping tile and splitface',jordan,-22,'','',true);
  step(maple,'finishes','Order decking',jordan,-15,'','',true);
  step(maple,'startup','Order equipment',marcus,-13,'','',true);
  step(maple,'planning','Design and finish selections',jordan,-47,'Confirm the pool layout, spa height and finish samples against the signed plan.');
  step(maple,'planning','Permit approval',jordan,-38,'The county reviews the site plan and issues the building permit.');
  const dig = step(maple,'dig','Layout and excavation',casey,-31,'We mark the waterline and dig the pool, spa and shallow sun shelf.');
  step(maple,'structure','Steel reinforcement',casey,-28,'Steel follows the shape of the benches, steps and raised spa.');
  const pipes = step(maple,'structure','Long plumb',priya,-26,'Run the underground lines from the pool and spa to the equipment pad, then pressure test each line.');
  const shell = step(maple,'structure','Shotcrete shell',diego,-23,'After inspection, the crew sprays concrete over the steel and shapes the steps and benches.');
  const pad = step(maple,'finishes','Concrete pad',diego,-3,'Pour the new seating area between the house and pool, keeping the edges clear for the stone border.');
  const drop = step(maple,'finishes','Drop off tile',jordan,'next',
    'We’ll check the blue glass tile against your sample and stage the coping by the side gate.',
    'Please leave the left side of the driveway clear. You don’t need to be home.');
  const tile = step(maple,'finishes','Tile and coping install',marcus,'todo',
    'Set the waterline tile, wrap the spa face and fit the stone edge around the pool.','Keep the side gate unlocked and the dogs inside while the crew is here.');
  const deck = step(maple,'finishes','Pour the remaining deck',marcus,'todo','We’ll check the patio transition with you before the concrete truck arrives.');
  step(maple,'finishes','Plaster and fill',marcus,'todo','Apply the midnight blue interior finish and begin filling the pool.');
  const startup = step(maple,'startup','Equipment startup',jordan,'todo','Start the pump and heater, test the spa controls and check the water balance.');
  step(maple,'startup','Pool school',jordan,'todo','Walk through the controls, cleaning routine and warranty documents together.');
  lights.taskId=tile.id;
  tile.dependsOn=drop.id;
  visit(maple,drop,1,'08:00','Tile drop-off','delivery','Driver will call before unloading.');
  visit(maple,tile,3,'09:00','Tile and coping install','install','Start with the spa face and waterline.');
  note(maple,'crew','Gate code 4816. Use the side gate left of the garage. Latch it every time so the dogs stay in.',true);
  note(maple,'req','Midnight blue plaster. Match the spa grout to the warm gray sample Delia signed off on.');
  note(maple,'req','Waterfall lights on the spa spillway. Confirm the switch location with Delia.',false,lights);
  material(maple,drop,'Glass waterline tile',12,'boxes','Triangle Tile Supply',1,'PP-2417-06',-22,1,{notes:'Harbor Blue, 1 × 2 in. Keep one box aside for future repairs.'});
  material(maple,drop,'Travertine coping',96,'linear ft','Piedmont Stone Yard',1,'PP-2417-07',-22,1,{notes:'Ivory bullnose, 12 × 24 in.'});
  material(maple,tile,'LED waterfall lights',2,'fixtures','Blue Heron Pool Supply',3,'',null,null,{quoteId:lights.id});
  material(maple,deck,'Ready-mix concrete',8,'cu yd','Summit Concrete Co.',8,'PP-2417-08',-15);
  material(maple,startup,'Variable-speed pump',1,'unit','Blue Heron Pool Supply',12,'PP-2417-09',-13,10);
  update(maple,dig,jordan,-31,'Dig complete. Sun shelf moved to signed layout.',
    'The pool and spa are dug. The sun shelf faces the kitchen windows, as we marked it out together.');
  update(maple,pipes,priya,-26,'Pool and spa loops held on the second check. Tagged lines at pad.',
    'Both sets of underground lines passed the pressure test. The pool and spa will have separate controls.');
  update(maple,shell,marcus,-23,'Shell shot. Steps trimmed, raised wall formed.',
    'The steps and spa bench are in place. We’ll give the shell time to cure before we start the tile.');
  update(maple,pad,diego,-3,'Patio pad poured. Forms stay in place until the concrete crew returns.',
    'The new patio pad is in place. This view looks back toward the spa from the house. We’ll finish the rest of the deck after the tile and stone border go in.',['asset:concrete-pad.jpg']);
  mail(maple,-3,'Your new patio is taking shape','Hi Delia, the concrete crew finished up this afternoon. You can see the first section of patio in the photo under Concrete pad. I’ll confirm the delivery window once the tile yard calls back.\n\nJordan');
  question(maple,-2,'Can the driver leave the tile outside? I’ll be at work until 3.',
    'Yes, we’ll meet the driver and put the boxes inside the side gate. No need to leave the garage open.');
  mail(maple,-1,'','Delia, the tile yard confirmed 8 AM on '+P.date(date(1))+'. Please keep the left side of the driveway clear. Jordan, Patriot Pools','text');

  // A shorter fence and utility contract, with a just-approved second gate.
  const bramble = project(2423,'482 Bramblewood Court','Rowan Pike','(984) 555-0187','Terrace Pool',
    [elena,ben,priya,casey,diego,theo],-12,9,-11);
  const fence = quote(bramble,'Fence and gas line',6800,'Extend the gas line to the heater, connect the equipment and install 108 ft of black aluminum fencing with one walk gate.',-26,-24);
  const gate = quote(bramble,'Add a second walk gate',645,'Install a matching 48-inch gate on the garden side for mower access.',-3,-1,fence,'Install with the original fence. No additional site visit.');
  step(bramble,'planning','Approve fence line and finish',elena,-20);
  step(bramble,'planning','Locate underground utilities',ben,-14);
  const gas = step(bramble,'structure','Gas line',priya,-9);
  step(bramble,'structure','Backfill trenches',casey,-8);
  step(bramble,'finishes','Concrete pad',diego,-6);
  step(bramble,'structure','Electrical connections',theo,-4);
  const layout = step(bramble,'finishes','Confirm gate locations',elena,'doing','We’ll mark the fence line with you and check the opening for your mower.');
  const build = step(bramble,'finishes','Build fence',ben,'todo');
  const second = step(bramble,'finishes','Fit garden gate',ben,'todo');
  Object.assign(second,{quoteId:gate.id,createdAt:gate.releasedAt});
  const checks = step(bramble,'startup','Test heater and gate latches',elena,'todo');
  visit(bramble,layout,0,'09:00','Fence layout walk-through','meeting','Meet at the garden path.');
  visit(bramble,build,3,'08:30','Set fence posts','install');
  visit(bramble,checks,6,'11:00','Heater and fence walkthrough','meeting');
  note(bramble,'req','Keep the garden gate wide enough for the riding mower. Rowan will mark the irrigation heads.');
  material(bramble,build,'Black aluminum fence','18 panels + gate','','Oakline Fence Supply',3,'PP-2423-03',-6,2);
  material(bramble,second,'48-inch garden gate',1,'kit','Oakline Fence Supply',3,'',null,null,{quoteId:gate.id});
  material(bramble,gas,'Heater connection kit',1,'kit','Capital Pipe & Valve',-9,'PP-2423-01',-15,-10);
  update(bramble,gas,priya,-9,'Heater stub in place. Ready for backfill.',
    'The gas line is in place along the back fence. We’ve marked the path so the fence crew can avoid it.');
  mail(bramble,-3,'Garden gate options','Hi Rowan, I added a separate price for a second gate by the garden. If that spot works, we can set both gates during the same visit.\n\nElena');
  question(bramble,-1,'I approved the second gate. Could we have it swing toward the shed so it clears the roses?');

  const lark = project(2421,'2206 Larkspur Hollow','Lena Okafor','(919) 555-0163','Lap Pool',
    [marcus,jordan,casey,priya],-21,27,-19);
  quote(lark,'Pool and equipment package',54200,'Build a 10 × 38 ft lap pool with a recessed cover track, cartridge filter and narrow broom-finished deck.',-41,-39);
  step(lark,'planning','Site plan and permits',marcus,-23);
  step(lark,'dig','Excavation and soil removal',casey,-17);
  const runs = step(lark,'structure','Long plumb',priya,-9);
  step(lark,'structure','Pressure test and inspection',marcus,-2);
  const fill = step(lark,'structure','Backfill trenches',jordan,'next','Once the lines have been checked, we’ll fill the trenches and grade the path to the equipment pad.','Please move the trailer off the gravel strip before lunch.');
  step(lark,'structure','Reinforce and shoot the shell',marcus,'todo');
  step(lark,'finishes','Cover track and coping',marcus,'todo');
  step(lark,'finishes','Deck and interior finish',marcus,'todo');
  const equip = step(lark,'startup','Set equipment',jordan,'todo');
  step(lark,'startup','Cover test and owner walkthrough',jordan,'todo');
  visit(lark,fill,0,'13:30','Backfill trenches','install','Access from the gravel strip by the garage.');
  visit(lark,null,2,'10:30','Check steel layout','visit');
  note(lark,'crew','Park along the curb. The driveway was just sealed.',true);
  note(lark,'req','Leave a clear path between the pump and the existing cedar fence.');
  material(lark,fill,'Backfill sand',14,'cu yd','Falls River Sand & Gravel',0,'PP-2421-04',-5,-1);
  material(lark,equip,'Cartridge filter',1,'unit','Blue Heron Pool Supply',18,'PP-2421-05',-7,15);
  update(lark,runs,priya,-9,'Lines capped at the cedar fence.',
    'The plumbing now runs along the fence. There’s still room to walk behind the equipment.');
  update(lark,fill,jordan,-1,'Sand arrived by the side gate. Inspection sticker is on the post. Bring the small compactor for the narrow run behind the garage.');
  mail(lark,-1,'','Lena, we’re set for backfill at 1:30 PM on '+P.date(date(0))+'. Could you move the trailer to the street before lunch? Thanks, Jordan','text');

  const ridge = project(2425,'913 Quillan Ridge','Gus Albright','(919) 555-0129','Hillside Pool',
    [ben,casey],-10,36,-9,{[casey.id]:'Steel installer'});
  quote(ridge,'Pool build',74950,'Build a 16 × 32 ft pool with a deep-end bench, raised bond beam and stone coping on the uphill side.',-35,-31);
  step(ridge,'planning','County permit',ben,-15);
  step(ridge,'dig','Excavation and grading',casey,-7);
  const steel = step(ridge,'structure','Tie reinforcing steel',casey,-3);
  const inspection = step(ridge,'structure','Steel inspection',ben,'blocked','The county inspector checks the reinforcement before we cover it with concrete.');
  inspection.reason = 'County moved the inspection. Hold the concrete truck until sign-off.';
  inspection.publicCheck = date(2);
  inspection.publicReason = 'The county moved our inspection to '+P.date(date(2))+'. We’ll confirm the concrete pour after the inspector signs off.';
  const shoot = step(ridge,'structure','Shoot pool shell',casey,'todo');
  shoot.dependsOn=inspection.id;
  step(ridge,'finishes','Install coping and stone veneer',casey,'todo');
  step(ridge,'finishes','Pour the deck',casey,'todo');
  step(ridge,'finishes','Apply interior finish',casey,'todo');
  step(ridge,'startup','Start equipment and check water',ben,'todo');
  step(ridge,'startup','Owner walkthrough',ben,'todo');
  visit(ridge,inspection,2,'14:00','Steel inspection','inspection','Meet the inspector by the uphill retaining wall.');
  note(ridge,'crew','Keep the inspection card in the weatherproof box by the driveway. Leave all steel visible.',true);
  material(ridge,steel,'#4 rebar',2,'tons','Triangle Rebar Works',-4,'PP-2425-02',-12,-6);
  material(ridge,shoot,'Shotcrete',32,'cu yd','Summit Concrete Co.',6,'',null,null,{notes:'Confirm volume after inspection.'});
  update(ridge,steel,ben,-3,'Steel tied. Raised beam follows the slope.',
    'The steel is in. The taller section you see on the uphill side will become the stone wall behind the bench.');
  mail(ridge,-1,'Steel inspection moved to '+P.date(date(2)),'Hi Gus, the county moved our visit to 2 PM on '+P.date(date(2))+'. I’ll be on site to meet the inspector. You don’t need to leave work.\n\nBen');
  event(ridge,at(-1,14,10),'Inspection rescheduled','County confirmed the new afternoon slot.',ben.name);

  // Construction is complete. Leave the office handover open until the walkthrough.
  const garden = project(2409,'163 Windrow Drive','Nina Patel','(984) 555-0116','Garden Plunge',
    [elena,casey],-52,2,-51,{[elena.id]:'Service technician'});
  quote(garden,'Plunge pool and seating ledge',42650,'Install an 8 × 14 ft plunge pool with a full-width bench, privacy screen and equipment enclosure.',-71,-68);
  step(garden,'planning','Finish selections and permit',elena,-56);
  step(garden,'dig','Excavate and prepare the base',casey,-48);
  step(garden,'structure','Set shell and connect plumbing',casey,-34);
  step(garden,'finishes','Stone surround and privacy screen',casey,-15);
  const heater = step(garden,'startup','Set heat pump',elena,-8);
  const balance = step(garden,'startup','Test controls and balance water',elena,-2);
  visit(garden,null,0,'15:30','Pool school and key handoff','meeting','Bring the filter guide and both enclosure keys.');
  material(garden,heater,'Compact heat pump',1,'unit','Blue Heron Pool Supply',-8,'PP-2409-11',-24,-10,
    {installedProduct:'Bayside Compact 55',installedDate:date(-8),model:'BC55',serial:'BC55-20941'});
  update(garden,balance,elena,-2,'All controls tested. Two keys ready.',
    'The pool is running and the water is clear. At pool school we’ll set the daily schedule on your phone and practice cleaning the filter.');
  question(garden,-1,'Should I download anything before the walkthrough?',
    'Just have your phone and Wi-Fi password handy. We’ll set up the controller together.');

  const oak = project(2429,'3509 White Oak Bend','Chris Bennett','(919) 555-0171','Oak Courtyard',
    [elena,casey,priya,diego],12,61,null,{[diego.id]:'Mason'});
  quote(oak,'Pool design and construction',81375,'Freeform pool, tanning ledge and paver patio. Retain the existing oak and route the equipment lines around its roots.',-12,-9);
  step(oak,'planning','Approve layout and finishes',elena,-6);
  const permit = step(oak,'planning','Site plan review',elena,'doing','We’re checking the revised deck outline with the county before confirming a start date.');
  step(oak,'dig','Stake out the pool and excavate',casey,'todo');
  step(oak,'structure','Install plumbing and shell',priya,'todo');
  step(oak,'finishes','Fit coping and lay pavers',diego,'todo');
  step(oak,'startup','Startup and pool school',elena,'todo');
  visit(oak,permit,4,'15:00','Review revised patio plan','meeting','Walk the new deck outline with Chris.');
  note(oak,'req','Keep a planting bed between the pavers and the oak. Show the revised curve at the next walk-through.');
  mail(oak,-2,'Revised patio plan','Hi Chris, we moved the patio edge back two feet to keep the oak in place. We can walk the new line together before the county review.\n\nElena');
  question(oak,-1,'Will the new curve still leave room for two lounge chairs by the steps?');

  const cove = project(2430,'86 Heron Point Lane','Maya Brooks','(984) 555-0154','Spillway Repair',
    [ben,diego],5,10,6,{[ben.id]:'Mason'});
  quote(cove,'Spa spillway repair',3275,'Remove loose veneer, repair the spillway edge, match the surrounding stone and check flow after curing.',-11,-8);
  const match = step(cove,'planning','Match stone samples',ben,-5);
  step(cove,'planning','Stage mortar and setting tools',diego,'todo','','',true);
  const remove = step(cove,'finishes','Remove loose spillway stone',ben,'next','Lift the loose pieces along the spa lip and check the bed below.','Please move planters away from the spa steps.');
  const repair = step(cove,'finishes','Reset the stone edge',ben,'todo');
  step(cove,'startup','Test spillway flow',ben,'todo');
  visit(cove,remove,6,'08:30','Spillway repair','install');
  material(cove,repair,'Honed limestone caps',5,'pieces','Piedmont Stone Yard',6,'PP-2430-01',-4,5);
  update(cove,match,ben,-5,'Client chose the light sample.',
    'We found a close match for the original limestone. We’ll use the lighter sample you picked by the spa.');

  // Closed jobs retain product details as they were at handover.
  const pump = project(2396,'1720 Laurel Creek Road','Daniel Kim','(919) 555-0138','Pump Replacement',[jordan,theo],-64,-60,-63);
  quote(pump,'Pump replacement and programming',2640,'Remove the failed single-speed pump, install a variable-speed unit and program the pool and spa schedules.',-70,-68);
  step(pump,'planning','Check existing equipment',jordan,-66);
  step(pump,'structure','Verify pump circuit and bonding',theo,-63,'','',true);
  const install = step(pump,'structure','Replace circulation pump',jordan,-63);
  step(pump,'startup','Program pump and demonstrate controls',jordan,-62);
  material(pump,install,'Variable-speed circulation pump',1,'unit','Blue Heron Pool Supply',-63,'PP-2396-01',-66,-64,
    {installedProduct:'Tideway VS 2.7',installedDate:date(-63),model:'TW-VS27',serial:'TW27-63851',notes:'Register under the serial on the drive housing.'});
  update(pump,install,jordan,-63,'New unions installed. Dry at full speed.',
    'The new pump is in place. We’ll go over the quieter morning setting with you at the walkthrough.');
  archive(pump,-61,'Daniel has the registration receipt and controller guide. Saved the spa schedule on preset 2.');

  const finish = project(2381,'605 Juniper Trace','Adrienne Walsh','(984) 555-0196','Pool Resurface',
    [marcus,casey],-112,-91,-110,{[marcus.id]:'Plasterer'});
  quote(finish,'Resurface pool and replace waterline',13750,'Remove old plaster, replace the waterline tile and apply a quartz finish. Includes startup visits.',-130,-125);
  step(finish,'planning','Approve tile and quartz samples',marcus,-119);
  step(finish,'finishes','Drain pool and remove old plaster',casey,-109);
  const mosaic = step(finish,'finishes','Set ceramic waterline',marcus,-105);
  const quartz = step(finish,'finishes','Apply quartz finish',marcus,-101);
  step(finish,'startup','Check startup chemistry',marcus,-94);
  material(finish,mosaic,'Ceramic mosaic',10,'boxes','Lakeside Ceramics',-105,'PP-2381-02',-117,-108,
    {installedProduct:'Sound Blue 2 × 2',installedDate:date(-105),lot:'SB-4186',notes:'Two spare sheets left with owner.'});
  material(finish,quartz,'Quartz aggregate',24,'bags','Carolina Finish Supply',-101,'PP-2381-03',-113,-103,
    {installedProduct:'Pearl Gray quartz',installedDate:date(-101),lot:'PG-2751'});
  archive(finish,-92,'Spare mosaic sheets are in the pool shed. Use lot SB-4186 if more are needed.');

  s.board.jobIds = [maple,lark,ridge,bramble].map(j=>j.id);
  // Extra site visits sit alongside the existing scheduled starts and task bookings.
  // Stable keys let an older demo preview this same schedule on another day.
  function stop(job,owner,when,time,duration,title,type='visit'){
    const row=visit(job,null,when,time,title,type,'',owner);
    Object.assign(row,{duration,internal:true,sampleKey:`demo:${job.number}:${when}:${time}`});
    if(row.date<P.ymd(today))row.outcome='Visited';
  }
  stop(maple,jordan,-20,'08:30',45,'Check spa shell curing');
  stop(garden,elena,-19,'13:00',60,'Measure equipment enclosure');
  stop(lark,marcus,-18,'09:00',60,'Mark excavation limits');
  stop(lark,jordan,-17,'07:30',90,'Meet excavation crew');
  stop(maple,marcus,-16,'10:00',45,'Verify patio elevations');
  stop(garden,elena,-15,'08:00',90,'Inspect privacy screen posts','inspection');
  stop(bramble,ben,-14,'11:30',45,'Confirm utility markings');
  stop(lark,marcus,-13,'08:30',60,'Check subgrade and drainage');
  stop(maple,jordan,-12,'14:00',45,'Confirm coping dimensions');
  stop(bramble,elena,-11,'09:30',60,'Walk heater line route');
  stop(lark,jordan,-10,'08:00',45,'Stage plumbing supplies','delivery');
  stop(bramble,ben,-9,'09:00',45,'Inspect gas line trench','inspection');
  stop(lark,marcus,-9,'14:00',60,'Verify plumbing runs');
  stop(garden,elena,-8,'08:30',90,'Check heat pump clearance');
  stop(ridge,ben,-7,'10:00',60,'Check grading at retaining wall');
  stop(oak,elena,-6,'11:00',45,'Review paver samples','meeting');
  stop(cove,ben,-5,'09:00',30,'Match limestone caps','meeting');
  stop(maple,marcus,-5,'13:30',60,'Mark concrete forms');
  stop(bramble,elena,-4,'15:30',45,'Verify heater connections');
  stop(ridge,ben,-3,'08:00',60,'Review steel placement');
  stop(maple,jordan,-3,'11:00',45,'Check patio pour');
  stop(lark,marcus,-2,'09:00',60,'Witness pressure test','inspection');
  stop(garden,elena,-2,'14:00',30,'Test water balance');
  stop(lark,jordan,-1,'13:00',30,'Receive backfill sand','delivery');
  stop(ridge,ben,1,'13:30',45,'Prepare inspection paperwork');
  stop(bramble,elena,2,'08:00',45,'Receive fence panels','delivery');
  stop(oak,elena,3,'13:00',45,'Check setback dimensions');
  stop(maple,marcus,4,'09:00',60,'Check spa coping alignment');
  stop(bramble,ben,5,'08:30',60,'Inspect gate swing','inspection');
  stop(cove,ben,5,'14:00',30,'Receive limestone caps','delivery');
  stop(lark,jordan,6,'14:30',45,'Review shell access');
  stop(maple,marcus,7,'09:00',45,'Check deck reinforcement');
  stop(cove,ben,7,'13:30',60,'Set spillway edge','install');
  stop(maple,marcus,8,'07:30',90,'Meet concrete truck','delivery');
  stop(cove,ben,9,'10:30',45,'Test repaired spillway');
  stop(maple,jordan,10,'08:00',45,'Receive pump and controls','delivery');
  stop(oak,elena,11,'11:00',30,'Follow up on county review','meeting');
  stop(maple,jordan,12,'09:00',90,'Check pump pad connections');
  stop(lark,marcus,13,'14:00',60,'Measure cover track');
  stop(maple,marcus,14,'10:30',45,'Review plaster finish');
  stop(lark,jordan,15,'08:30',30,'Receive cartridge filter','delivery');
  stop(maple,marcus,16,'09:00',60,'Check fill level');
  stop(lark,marcus,17,'11:00',45,'Review coping layout');
  stop(lark,jordan,18,'08:30',90,'Fit filter and valves','install');
  stop(maple,jordan,19,'14:00',45,'Check startup chemistry');
  stop(maple,jordan,20,'10:00',60,'Demonstrate spa controls','meeting');

  // Fixed dates also appear when the demo opens outside these two months.
  // Times leave each person's rolling bookings above available on any start date.
  stop(maple,jordan,'2027-01-04','15:30',45,'Match glass tile to the approved sample');
  stop(ridge,casey,'2027-01-06','09:00',60,'Mark shotcrete truck access');
  stop(bramble,elena,'2027-01-07','10:30',30,'Check garden gate hardware');
  stop(lark,marcus,'2027-01-08','15:30',45,'Verify lap lane dimensions');
  stop(ridge,casey,'2027-01-11','07:30',90,'Meet shotcrete truck','delivery');
  stop(bramble,ben,'2027-01-12','15:00',45,'Test both gate latches','inspection');
  stop(maple,marcus,'2027-01-13','15:30',45,'Inspect deck drains','inspection');
  stop(cove,ben,'2027-01-15','12:30',30,'Check limestone joints after curing');
  stop(oak,elena,'2027-01-19','10:30',30,'Mark the oak root protection zone');
  stop(ridge,casey,'2027-01-20','08:30',60,'Measure the raised bond beam');
  stop(lark,marcus,'2027-01-21','12:00',45,'Receive recessed cover track','delivery');
  stop(garden,elena,'2027-01-22','16:30',30,'Review heat pump settings','meeting');
  stop(oak,elena,'2027-01-25','07:30',30,'Meet the excavation crew');
  stop(ridge,casey,'2027-01-26','09:00',120,'Set stone veneer on the uphill wall','install');
  stop(lark,marcus,'2027-01-27','15:00',60,'Check cover track alignment','inspection');
  stop(maple,jordan,'2027-01-29','15:30',30,'Hand over spa warranty records','meeting');

  stop(ridge,casey,'2027-02-01','08:00',90,'Set deck forms','install');
  stop(lark,marcus,'2027-02-02','12:00',45,'Check lap pool finish','inspection');
  stop(oak,elena,'2027-02-03','10:30',30,'Verify plumbing route around the oak');
  stop(ridge,casey,'2027-02-04','07:30',60,'Receive deck concrete','delivery');
  stop(lark,jordan,'2027-02-05','15:30',45,'Test cover and show emergency release','meeting');
  stop(oak,elena,'2027-02-08','07:00',60,'Receive plumbing supplies','delivery');
  stop(ridge,casey,'2027-02-09','09:30',90,'Prepare shell for plaster');
  stop(bramble,ben,'2027-02-10','15:00',30,'Check gate alignment after settling');
  stop(ridge,casey,'2027-02-11','08:00',120,'Apply interior finish','install');
  stop(ridge,ben,'2027-02-12','15:30',45,'Check water level and prime pump');
  stop(ridge,ben,'2027-02-16','12:30',45,'Test circulation and water balance');
  stop(oak,elena,'2027-02-16','16:30',30,'Review tanning ledge depth','meeting');
  stop(cove,ben,'2027-02-17','15:00',30,'Inspect spillway seal','inspection');
  stop(oak,elena,'2027-02-18','10:30',30,'Check shell forms before inspection');
  stop(ridge,ben,'2027-02-19','15:30',60,'Walk through equipment controls','meeting');
  stop(oak,elena,'2027-02-22','07:30',30,'Meet shell crew at the side gate');
  stop(lark,jordan,'2027-02-23','15:30',45,'Check cartridge filter pressure');
  stop(ridge,casey,'2027-02-24','09:00',60,'Inspect deck joints','inspection');
  stop(oak,elena,'2027-02-25','12:00',45,'Confirm patio border pattern','meeting');
  stop(maple,jordan,'2027-02-26','15:30',45,'Check spa jet flow and water balance');
  for (const records of [s.log,s.updates,s.publications]) records.sort((a,b)=>b.at-a.at);
  // Short recurring rounds can be scheduled on weekends, too.
  const rounds = [
    [maple,jordan,['Check spa water level','Inspect tile protection','Check spa cover fit','Clear the deck drains']],
    [ridge,casey,['Check hillside runoff','Inspect safety fencing','Clear the access path','Check the retaining wall']],
    [oak,elena,['Inspect tree protection','Check the work zone','Verify survey stakes','Clear the patio access path']],
    [lark,marcus,['Check trench drainage','Inspect temporary barriers','Check the equipment pad','Secure cover track materials']],
    [bramble,ben,['Check the gate swing','Inspect heater clearance','Test the gate latch','Check fence alignment']],
    [garden,elena,['Test pool chemistry','Clean the filter basket','Check heat pump operation','Inspect the privacy screen']],
    [cove,ben,['Check spillway flow','Inspect the stone edge','Clear spillway debris','Check the spa return jets']]
  ];
  return {s,rounds,maple,jordan};
}

// Older demos have different random IDs. Never match by a person's name alone.
function matchingJob(workspace,source) {
  const jobs=workspace.jobs.filter(j=>!!j.archived===!!source.archived&&j.number===source.number&&
    j.address===source.address&&j.client===source.client&&j.email===source.email);
  if(jobs.length===1)return jobs[0];
}
function assignment(workspace,source,name) {
  const job=matchingJob(workspace,source);
  if(!job)return;
  const owners=workspace.people.filter(p=>P.isCrewMember(p)&&p.name===name&&job.memberIds.includes(p.id));
  if(owners.length===1)return {jobId:job.id,crewId:owners[0].id};
}

// Resolve the sample tour against this browser's records, without resetting edits.
P.sampleTour=workspace=>{
  const {maple,jordan}=demoData();
  return {jobId:matchingJob(workspace,maple)?.id,crewId:assignment(workspace,maple,jordan.name)?.crewId};
};

// Run on a copy for the Settings preview, then on the pending save after approval.
P.fillSampleAssignments=s=>{
  const {s:demo}=demoData();
  const changes=[];
  for(const source of demo.jobs){
    const job=matchingJob(s,source);
    if(!job)continue;
    const members=new Map(), names=new Set();
    for(const id of source.memberIds){
      const example=P.crewMember(id,demo);
      const matches=s.people.filter(p=>P.cleanMemberName(p.name).toLowerCase()===example.name.toLowerCase());
      if(matches.length>1||matches.length&&(!P.isCrewMember(matches[0])||matches[0].name!==example.name))continue;
      const person=matches[0]||{...example,id:P.uid()};
      if(!matches.length)s.people.push(person);
      members.set(id,person);
      if(!Object.hasOwn(person,'lastCrewRole')){
        person.lastCrewRole=example.lastCrewRole;
        names.add(person.name);
      }
      if(!job.memberIds.includes(person.id)){
        job.memberIds.push(person.id);
        names.add(person.name);
      }
      if(!job.leadId&&source.leadId===id){
        job.leadId=person.id;
        names.add(person.name);
      }
      // A blank role saved in the editor is an explicit choice.
      if(!Object.hasOwn(job.memberRoles||{},person.id)){
        (job.memberRoles??={})[person.id]=source.memberRoles[id];
        names.add(person.name);
      }
    }
    const original=s.quotes.find(q=>q.jobId===job.id&&!q.baseId);
    for(const example of source.tasks){
      const owner=members.get(example.ownerId);
      const matches=job.tasks.filter(t=>t.title===example.title);
      if(!owner||matches.length!==1)continue;
      const task=matches[0];
      if(task.ownerId||task.who||!P.committed(task,s)||!original||task.createdAt!==original.sentAt||
        ['status','milestoneId','description','preparation','internal'].some(k=>task[k]!==example[k])||
        task.dependsOn||task.publicReason||task.publicCheck||
        job.history.some(event=>event.label.split(' · ')[1]===task.title))continue;
      task.ownerId=owner.id;
      task.who=owner.name;
      names.add(owner.name);
    }
    if(names.size)changes.push({address:job.address,names:[...names]});
  }
  return changes;
};

// Fill gaps in the next nine weeks without moving existing bookings. Dispatch
// keys stay separate from the calendar importer's selectable sample events.
function sampleDispatch(s,rounds=demoData().rounds,through='') {
  const choices=[];
  for(const [job,owner,titles] of rounds){
    const match=assignment(s,job,owner.name);
    if(match)choices.push({...match,number:job.number,titles});
  }
  if(!choices.length)return [];
  const open=new Set(s.jobs.filter(j=>!j.archived).map(j=>j.id));
  const scheduled=s.appts.filter(a=>a.time&&!a.outcome&&open.has(a.jobId)&&P.committed(a,s));
  const used=new Set(s.appts.map(a=>a.dispatchKey));
  const today=P.ymd(), extra=[];
  for(let d=0;d<63;d++){
    const date=P.dayOffset(d,today);
    if(date<=through)continue;
    const booked=scheduled.filter(a=>a.date===date);
    // Rotate by calendar date, independent of when the sample was generated.
    const day=Date.parse(date)/86400000;
    for(let i=0;i<choices.length&&booked.length<3;i++){
      const {jobId,crewId,number,titles}=choices[(day*3+i)%choices.length];
      const dispatchKey=`dispatch:${number}:${date}`;
      if(used.has(dispatchKey)||booked.some(a=>a.jobId===jobId))continue;
      const visit={id:P.uid(),jobId,crewId,dispatchKey,date,duration:30,title:titles[day%titles.length],
        type:'visit',internal:true,taskId:'',notes:''};
      const time=['08:00','10:30','13:30','15:30'].find(time=>
        !booked.some(a=>a.time===time)&&!P.conflicts({...visit,time},s).length);
      if(!time)continue;
      visit.time=time;
      booked.push(visit);
      extra.push(visit);
    }
  }
  return extra;
}

P.sampleDispatch=sampleDispatch;
// The original demo numbered these four projects 1–4 and used company names
// for crews. Only recognize the complete fictional set, never an address alone.
function legacyRounds(s,rounds){
  const originals=[2417,2423,2421,2425].map((number,i)=>{
    const [source,owner,titles]=rounds.find(([job])=>job.number===number);
    const matches=s.jobs.filter(j=>j.number===i+1&&j.client===source.client&&j.address===source.address&&
      j.email===source.email&&j.phone==='(555) 010-'+source.phone.slice(-4));
    if(matches.length===1)return [matches[0],owner,titles];
  });
  if(originals.some(row=>!row))return [];
  const result=[];
  for(const [job,example,titles] of originals){
    if(job.archived)continue;
    let owner=job.memberIds.map(id=>P.crewMember(id,s)).find(Boolean);
    if(!owner){
      if(job.memberIds.length||job.leadId||s.people.some(p=>p.name===example.name))continue;
      owner=example;
      s.people.push(owner);
      job.memberIds.push(owner.id);
      job.leadId=owner.id;
      (job.memberRoles??={})[owner.id]=owner.lastCrewRole;
    }
    result.push([job,owner,titles]);
  }
  return result;
}

// Called on a draft when the office opens Dispatch. Protect the original
// coverage even if a stop was moved, deleted or completed in the meantime.
P.extendSampleDispatch=s=>{
  const end=P.dayOffset(62);
  let through=s.demoDispatchThrough||'';
  if(!through)for(const a of s.appts){
    const original=a.dispatchKey?.match(/^dispatch:\d+:(\d{4}-\d\d-\d\d)$/)?.[1];
    if(original>through)through=original;
  }
  if(through>=end)return 0;
  const {rounds}=demoData();
  const standard=rounds.filter(([job])=>matchingJob(s,job));
  const eligible=standard.length>=3?standard:legacyRounds(s,rounds);
  if(!eligible.length)return 0;
  const visits=sampleDispatch(s,eligible,through);
  if(!visits.length)return 0;
  s.appts.push(...visits);
  s.demoDispatchThrough=end;
  return visits.length;
};
P.sampleData=settings=>{
  const {s,rounds}=demoData(settings);
  s.appts.push(...sampleDispatch(s,rounds));
  s.demoDispatchThrough=P.dayOffset(62);
  return s;
};

P.sampleCalendar = workspace => {
  const {s:demo}=demoData();
  return demo.appts.filter(a=>a.sampleKey).map(a=>{
    const source=demo.jobs.find(j=>j.id===a.jobId);
    const name=demo.people.find(p=>p.id===a.crewId).name;
    const match=assignment(workspace,source,name);
    if(match)return {...a,...match};
    return {...a,jobId:'',crewId:'',title:'Sample · '+a.title,notes:'Fictional job · '+source.address};
  });
};
})(globalThis.Pools);
