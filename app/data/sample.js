// The bundled demo starts with the same records and relative dates as an existing v4 installation.
(function(P) {
'use strict';

const uid = () => P.uid();
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
const DEFAULTS = {company: 'Patriot Pools', senderName: '', replyTo: '', phone: '', accent: '#1b2a4e', theme:'light',
  signoff: 'Thank you for building with us,', showCrew: false, autoEmail: true, autoNext: true, hideDone: false,
  template: ['Permitting', 'Layout and dig', 'Steel and rebar', 'Long plumb', 'Electrical connections', 'Gas line', 'Shotcrete', 'Backfill trenches',
    'Tile and coping install', 'Concrete pad and decking', 'Set equipment', 'Build fence', 'Plaster', 'Start-up and pool school'].join('\n')};

function seed() {
  const T = (title, who = '', status = 'todo') => ({id: uid(), title, who, status, createdAt: Date.now(), doneAt: null, notified: true});
  const J = (address, client, email, tasks) => ({id: uid(), address, client, email, notes: '', archived: false, lastEmailAt: null, tasks});
  const jobs = [
    J('740 Maple Fern Way', 'Delia Fairmont', 'delia.fairmont@example.com', [
      T('Order coping tile and splitface', 'In-house crew', 'done'), T('Order decking', 'In-house crew', 'done'),
      T('Order equipment', 'In-house crew', 'done'), T('Long plumb', 'Brightline Builders', 'done'),
      T('Concrete pad', 'Summit Concrete Co.', 'done'), T('Drop off tile', '', 'next'), T('Tile and coping install')]),
    J('482 Bramblewood Court', 'Rowan Pike', 'rowan.pike@example.com', [
      T('Backfill trenches', 'In-house crew', 'done'), T('Concrete pad', 'Summit Concrete Co.', 'done'),
      T('Build fence', 'Summit Concrete Co.'), T('Electrical connections', 'Ellison Electric'), T('Gas line', '', 'done')]),
    J('2206 Larkspur Hollow', 'Lena Okafor', 'lena.okafor@example.com', [
      T('Long plumb', 'Brightline Builders', 'done'), T('Move dirt', 'Redstone Hauling', 'done'),
      T('Get sand delivered', 'In-house crew', 'done'), T('Backfill trenches', 'In-house crew', 'next'),
      T('Order equipment', 'In-house crew', 'done'), T('Concrete pad', 'Summit Concrete Co.', 'done')]),
    J('913 Quillan Ridge', 'Gus Albright', 'gus.albright@example.com', [T('In permitting', '', 'done'), T('Dig rebar', '', 'done')]),
  ];
  jobs.forEach(j => j.tasks.forEach(t => { if (/^(order |move dirt|get sand)/i.test(t.title)) t.internal = true; }));   // the builder's own chores: not shown to the client
  const A = (n, time, title, type, j) => ({id: uid(), title, type, jobId: jobs[j].id, date: ymd(addDays(n)), time, notes: ''});
  const appts = [
    A(1, '08:00', 'Tile drop-off', 'delivery', 0), A(0, '13:30', 'Backfill trenches', 'install', 2),
    A(3, '10:00', 'Fence layout walk-through', 'meeting', 1), A(6, '09:00', 'Tile and coping install', 'install', 0),
    A(8, '11:00', 'Electrical inspection', 'inspection', 1), A(10, '14:00', 'Steel inspection', 'inspection', 3),
    A(15, '09:30', 'Design review', 'visit', 2), A(-2, '09:00', 'Concrete pad pour', 'install', 2)];
  return {jobs, appts};
}

const SAMPLE_PAD = 'asset:concrete-pad.jpg';
function seedCustomers(state) {
  const D = 864e5, now = Date.now();
  const info = {
    '740 Maple Fern Way': ['(555) 010-0142', [['Pool, spa and decking', 68500, 'accepted', -60], ['Waterfall lights add-on', 2350, 'sent', -2]],
      [[1, 'Concrete pad is poured and curing. Tile delivery is next.'], [8, 'Long plumb finished and pressure tested. Everything held.']]],
    '482 Bramblewood Court': ['(555) 010-0187', [['Fence and gas line', 6800, 'accepted', -40]],
      [[6, 'Gas line is in and the trenches are backfilled. Fence posts go in next.']]],
    '2206 Larkspur Hollow': ['(555) 010-0163', [['Pool and equipment package', 54200, 'accepted', -75]],
      [[3, 'Sand delivered and the equipment is ordered. Backfill is booked for this week.']]],
    '913 Quillan Ridge': ['(555) 010-0129', [['Pool build', 49900, 'accepted', -30], ['Spa upgrade', 9400, 'draft', -1]],
      [[9, 'Permit approved. The dig is done and the rebar is set.']]],
  };
  state.jobs.forEach(j => {
    const x = info[j.address]; if (!x) return;
    if (!j.phone) j.phone = x[0];
    x[1].forEach(([title, amount, status, d]) => state.quotes.push({id: uid(), jobId: j.id, title, amount, status, date: ymd(addDays(d)), notes: '', fileId: '', fileName: '', fileType: ''}));
    x[2].forEach(([d, text]) => state.updates.push({id: uid(), jobId: j.id, at: now - d * D - 5 * 36e5, sentAt: now - d * D - 4 * 36e5, text, photos: /^Concrete pad is poured/.test(text) ? [SAMPLE_PAD] : []}));
  });
  const dj = state.jobs.find(j => info[j.address]);
  if (dj && !state.dms.length) state.dms.push({id: uid(), jobId: dj.id, at: now - 2 * D - 2 * 36e5, from: 'client', body: 'Hi, will the tile crew need to get into the garage on install day?', readAt: now - 2 * D},
    {id: uid(), jobId: dj.id, at: now - 2 * D - 36e5, from: 'office', body: 'No need. The side gate is all they will use. We will text you when they are on the way.', readAt: null});
  state.custSeeded = true;
}

function seedSite(state) {
  const info = {
    '740 Maple Fern Way': {notes: [['crew', 'Gate code 1234. Use the side gate to the left of the garage.', 1], ['crew', 'Two dogs in the backyard. Keep the gate shut at all times.', 1],
        ['req', 'Plaster colour: Pebble Tec Midnight Blue.'], ['req', 'Waterfall lights on the spa spillway (add-on quote).'], ['crew', 'No work before 8 AM; the neighbours have complained about noise.']],
      mats: [['Travertine coping', '64 linear ft', 'Stone yard', 1, 'ordered', 'Drop off tile'], ['Glass waterline tile', '12 boxes', 'Tile supply', 1, 'ordered', 'Drop off tile'],
        ['LED waterfall lights', '2', 'Pool supply', 9, 'order', 'Tile and coping install'], ['Plaster: Pebble Tec Midnight Blue', '1 pool', 'Pebble Tec', 24, 'order', ''], ['Pump, filter and heater', '1 set', 'Pool supply', -10, 'delivered', 'Order equipment']]},
    '482 Bramblewood Court': {notes: [['crew', 'Gas meter is on the north side. Call Ellison Electric before digging near it.', 1], ['req', 'Fence: 5 ft black aluminium with a self-closing gate.']],
      mats: [['Aluminium fence panels', '18 panels + gate', 'Fence supply', 2, 'ordered', 'Build fence'], ['Gas pipe and fittings', '1 kit', 'Plumbing supply', -8, 'delivered', 'Gas line']]},
    '2206 Larkspur Hollow': {notes: [['crew', 'Park on the street; the driveway was just sealed.', 1], ['req', 'Hide the equipment pad behind the side fence.']],
      mats: [['Backfill sand', '20 yards', 'Sand and gravel', -4, 'delivered', 'Get sand delivered'], ['Pool equipment package', '1 set', 'Pool supply', 12, 'ordered', '']]},
    '913 Quillan Ridge': {notes: [['req', 'Spa upgrade under review: hold the spa plumbing until the quote is signed.', 1], ['crew', 'Steel inspection is booked. Leave the rebar uncovered.']],
      mats: [['#4 rebar', '2 tons', 'Steel supply', -6, 'delivered', 'Dig rebar'], ['Shotcrete', '28 yards', 'Concrete supply', 16, 'order', '']]},
  };
  state.jobs.forEach(j => {
    const x = info[j.address]; if (!x) return;
    j.notesList = x.notes.map(([kind, text, imp]) => ({id: uid(), kind, text, important: !!imp}));
    x.mats.forEach(([name, qty, supplier, d, status, step]) => {
      const t = step && j.tasks.find(t => t.title === step);
      state.materials.push({id: uid(), jobId: j.id, name, qty, supplier, needBy: ymd(addDays(d)), status, taskId: t ? t.id : '', notes: ''});
    });
  });
  state.siteSeeded = true;
}
function seedLog(state) {
  const samples = [
    ['740 Maple Fern Way', 1, 'The concrete pad is poured and curing. Tile is being dropped off next, with the tile and coping install to follow.'],
    ['2206 Larkspur Hollow', 3, 'Sand has been delivered and your equipment is ordered. Backfilling the trenches is next.'],
    ['482 Bramblewood Court', 6, 'The gas line is in and the trenches are backfilled. The fence and electrical connections are coming up.'],
    ['913 Quillan Ridge', 9, 'Your permit is approved and the dig and rebar are complete. We will be in touch with the next steps.']];
  state.log = samples.map(([address, days, note]) => {
    const j = state.jobs.find(x => x.address === address);
    if (!j || !j.email) return null;
    const at = Date.now() - days * 864e5 - 3 * 36e5;
    j.lastEmailAt = Math.max(j.lastEmailAt || 0, at);
    return {at, address, jobId: j.id, to: j.email, subject: 'Project update: ' + address, kind: 'email', text: note};
  }).filter(Boolean);
  state.logSeeded = true;
}

P.defaults = DEFAULTS;
// Keep custom business names and historical messages intact in older demos.
P.companyName = settings => !settings.company || settings.company === 'Pools & Spa Co.' ? DEFAULTS.company : settings.company;
P.legacySample = () => {
  const state = {...seed(), settings: {...DEFAULTS}, quotes: [], updates: [], materials: [], dms: [], log: []};
  seedCustomers(state);
  // These dates are illustrative and apply only to a new sample workspace.
  const daysAgo=[[25,20,15,8,1],[6,4,null,null,6],[12,9,5,null,8,2],[18,9]];
  state.jobs.forEach((j,i)=>j.tasks.forEach((t,k)=>{
    t.createdAt=addDays(-30).getTime();
    if(t.status==='done')t.doneAt=addDays(-daysAgo[i][k]).getTime();
  }));
  seedSite(state);
  seedLog(state);
  state.jobs.forEach(j => { j.clientSeenAt = Date.now(); });
  state.seenSeeded = state.picSeeded = true;
  return state;
};
})(globalThis.Pools);
