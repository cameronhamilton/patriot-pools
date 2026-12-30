// A pasted worksheet and an uploaded CSV go through the same parse, map and preview path.
(() => {
  'use strict';
  const P = globalThis.Pools;
  const norm = text => String(text ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const fields = {
    address: ['Address', /^(address( (line )?1)?|street( address)?|job( address| site)?|site( address)?|service address|property( address)?)$/],
    client: ['Customer name', /^(full ?name|name|customer( name)?|client( name)?|contact( name)?|homeowner)$/],
    first: ['First name', /^first( name)?$/], last: ['Last name', /^(last( name)?|surname)$/],
    city: ['City', /^(city|town)$/], region: ['State', /^(state|province|region)$/], zip: ['ZIP', /^(zip|postal|post)( ?code)?$/],
    email: ['Email', /^e-?mail( address)?$/], phone: ['Phone', /^(mobile |cell )?(phone|mobile|cell|telephone|tel)( number)?$/],
    notes: ['Contact notes', /^(notes?|contact notes|comments?|memo|description)$/],
    step: ['Step', /^(step|task|work)( name| title)?$/], who: ['Assigned to', /^(who|assigned to|crew|assignee|subcontractor|worker|owner)$/],
    status: ['Step status', /^(step |task )?status$/], visible: ['Shown to customer', /^(shown to (client|customer)|visible)$/]
  };
  const columns = {
    jobs: ['address', 'step', 'who', 'status', 'visible', 'client', 'email', 'phone'],
    customers: ['client', 'address', 'email', 'phone', 'notes', 'first', 'last', 'city', 'region', 'zip']
  };
  const labels = {todo: 'To do', next: 'Next up', doing: 'In progress', blocked: 'Waiting', done: 'Complete'};
  const statusCodes = new Map(Object.entries({
    todo: 'todo', 'to do': 'todo', incomplete: 'todo', 'not complete': 'todo', open: 'todo', 'not started': 'todo',
    next: 'next', 'next up': 'next', doing: 'doing', 'in progress': 'doing', waiting: 'blocked', blocked: 'blocked',
    done: 'done', complete: 'done', completed: 'done'
  }));

  function parseTable(text) {
    text = text.replace(/^\uFEFF/, '');
    const first = text.split(/[\r\n]/, 1)[0];
    const delimiter = first.includes('\t') ? '\t' : first.split(';').length > first.split(',').length ? ';' : ',';
    let row = [], cell = '', quoted = false;
    const rows = [];
    function addCell() { row.push(cell.trim()); cell = ''; }
    function addRow() { addCell(); if (row.some(Boolean)) rows.push(row); row = []; }
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c !== '"') cell += c;
        else if (text[i+1] === '"') { cell += c; i++; }
        else quoted = false;
      } else if (c === '"' && !cell) quoted = true;
      else if (c === delimiter) addCell();
      else if (c === '\r' || c === '\n') {
        if (c === '\r' && text[i+1] === '\n') i++;
        addRow();
      } else cell += c;
    }
    if (quoted) throw Error('The last quoted cell is incomplete.');
    addRow();
    return rows;
  }
  function readSheet(text, mode, header) {
    const raw = parseTable(text);
    const first = raw[0] || [], map = {};
    const keys = columns[mode];
    for (const key of keys) {
      const col = first.findIndex(value => fields[key][1].test(norm(value)));
      if (col >= 0) map[key] = col;
    }
    const hasHeader = header ?? (Object.keys(map).length >= 2 || (first.length === 1 && Object.keys(map).length === 1));
    const width = raw.reduce((n,row) => Math.max(n,row.length),0);
    const names = Array.from({length:width}, (_,n) => (hasHeader && first[n]) || 'Column ' + (n+1));
    return {
      mode, hasHeader, names, rows: raw.slice(hasHeader ? 1 : 0),
      map: hasHeader ? map : Object.fromEntries(keys.slice(0, Math.min(width, mode === 'jobs' ? 4 : 5)).map((k,i) => [k,i]))
    };
  }
  function planImport(state, sheet, options = {}) {
    const {mode, map, rows} = sheet;
    const jobsMode = mode === 'jobs';
    if (new Set(Object.values(map)).size !== Object.keys(map).length) throw Error('Each source column can be mapped only once.');
    if (jobsMode && (map.address == null || map.step == null)) throw Error('Choose columns for job address and step.');
    if (!jobsMode && !['client','first','last','address'].some(k => map[k] != null)) throw Error('Choose a name or address column.');
    const next = structuredClone(state), changes = [], seen = new Set();
    let previousAddress = '';
    rows.forEach((row, i) => {
      const get = field => row[map[field]] || '';
      const client = get('client') || [get('first'), get('last')].filter(Boolean).join(' ');
      const address = [get('address'), get('city'), [get('region'),get('zip')].filter(Boolean).join(' ')].filter(Boolean).join(', ')
        || (jobsMode ? previousAddress : '');
      const step = get('step'), who = P.cleanMemberName(get('who')), status = norm(get('status')), visible = norm(get('visible'));
      const target = jobsMode ? [address,step].filter(Boolean).join(' · ') : client || address;
      const line = i + (sheet.hasHeader ? 2 : 1);
      const skipped = reason => changes.push({line,target,reason,skip:true});
      if (jobsMode) previousAddress = address;
      if (jobsMode && (!address || !step)) return skipped('Missing address or step');
      if (!address && !client) return skipped('Missing name or address');
      if (status && !statusCodes.has(status)) return skipped('Unknown status “' + get('status') + '”');
      if (visible && !['yes','no'].includes(visible)) return skipped('Visibility must be Yes or No');
      const key = JSON.stringify([norm(address || client),norm(step)]);
      if (seen.has(key)) return skipped('Duplicate row');
      seen.add(key);
      const fields = {client, address, email:get('email'), phone:get('phone'), notes:get('notes')};
      const matches = next.contacts.filter(c => address ? norm(c.address) === norm(address) : norm(c.client) === norm(client));
      let job;
      if (jobsMode) {
        const jobs = next.jobs.filter(j => norm(j.address) === norm(address));
        if (jobs.length > 1) return skipped('Multiple jobs at this address');
        job = jobs[0];
        if (job?.archived) return skipped('Archived job');
      }
      if (!job && matches.length > 1) return skipped('Multiple matching contacts');
      let contact = job ? next.contacts.find(c => c.id === job.customerId) : matches[0];
      if (contact && ['client','email'].some(k => contact[k] && fields[k] && norm(contact[k]) !== norm(fields[k]))) {
        return skipped('Conflicting contact details');
      }
      const existing = job?.tasks.filter(t => norm(t.title) === norm(step)) || [];
      if (existing.length > 1) return skipped('Multiple steps match');
      if (existing[0] && !P.committed(existing[0],next)) return skipped('Scope still needs approval');
      const matchesByName = who ? next.people.filter(p => norm(p.name) === norm(who)) : [];
      const crew = matchesByName.filter(P.isCrewMember);
      if (crew.length > 1) return skipped('Multiple matching crew names');
      if (who && (P.memberNameError(who) || (matchesByName.length && !crew.length))) return skipped('Enter an individual crew member’s name');
      const newContact = !contact;
      if (!contact) {
        contact = {id:P.uid(), ...fields};
        next.contacts.push(contact);
      } else {
        for (const [k,v] of Object.entries(fields)) if (v && !contact[k]) contact[k] = v;
        for (const j of next.jobs.filter(j => j.customerId === contact.id)) {
          for (const k of ['client','phone','email']) if (!j[k]) j[k] = contact[k];
        }
      }
      if (!jobsMode) {
        changes.push({line,target,reason:newContact ? 'Add contact' : 'Match contact, fill empty fields only'});
        return;
      }
      let reason = 'Add step';
      if (!job) {
        job = {id:P.uid(),customerId:contact.id,client:contact.client,phone:contact.phone,email:contact.email,
          address,notes:'',archived:false,clientSeenAt:Date.now(),tasks:[]};
        next.jobs.push(job);
        reason = 'Create job and step';
      }
      let task = existing[0];
      if (!task) {
        task = {id:P.uid(),title:step,who:'',status:'todo',createdAt:Date.now(),doneAt:null,notified:true,internal:!!options.internal};
        job.tasks.push(task);
      } else reason = 'Update step';
      const oldOwner = task.ownerId;
      if (who) {
        const member = crew[0] || P.addMember(next.people,who);
        task.who = member.name;
        task.ownerId = member.id;
      }
      if (status) {
        task.status = statusCodes.get(status);
        if (task.status !== 'done') { task.doneAt = null; delete task.doneBy; }
      }
      if (visible) task.internal = visible === 'no';
      P.initJob(job,next);
      if (who && oldOwner !== task.ownerId) {
        for (const visit of next.appts) {
          if (visit.jobId === job.id && visit.taskId === task.id && (!visit.crewId || visit.crewId === oldOwner)) visit.crewId = task.ownerId;
        }
      }
      job.history.push({id:P.uid(),at:Date.now(),actor:'Office',label:'Imported step',detail:step});
      changes.push({line,target,reason:reason + ' · ' + labels[task.status] + (task.who ? ' · ' + task.who : '') + (task.internal ? ' · Internal' : ' · Customer visible')});
    });
    return {next,changes,count:changes.filter(c => !c.skip).length};
  }

  function csvRows(s, type) {
    const address = row => s.jobs.find(j => j.id === row.jobId)?.address || row.address || '';
    const worker = id => s.people.find(p => p.id === id)?.name || '';
    const day = value => value ? P.ymd(new Date(value)) : '';
    const yesNo = value => value ? 'Yes' : 'No';
    switch(type) {
      case 'customers': return [['Name','Address','Email','Phone','Contact notes'], ...s.contacts.map(c => [c.client,c.address,c.email,c.phone,c.notes])];
      case 'jobs': return [['Address','Customer','Job number','Lead','Members','Proposed start','Proposed end','Scheduled start','Board priority','Archived','Closed','Notes'],
        ...s.jobs.map(j => [j.address,j.client,j.number,worker(j.leadId),j.memberIds.map(worker).join(', '),j.proposedStart,j.proposedEnd,
          s.appts.find(a => a.id === j.startApptId)?.date,s.board.jobIds.indexOf(j.id)+1 || '',yesNo(j.archived),day(j.closedAt),j.notes])];
      case 'steps': return [['Address','Customer','Step','Assigned to','Status','Completed','Shown to customer','Milestone','Scope status'],
        ...s.jobs.flatMap(j => j.tasks.map(t => [j.address,j.client,t.title,worker(t.ownerId) || t.who,labels[t.status],day(t.doneAt),
          yesNo(!t.internal && P.committed(t,s)),P.milestone(j,t).name,P.committed(t,s)?'Included':'On hold']))];
      case 'materials': return [['Address','Material','Quantity','Unit','Supplier','Order reference','Step','Needed by','Confirmed delivery','Status','Installed product','Installed date','Serial','Lot','Model','Notes','Scope status'],
        ...s.materials.map(m => [address(m),m.name,m.qty,m.unit,m.supplier,m.orderRef,s.jobs.find(j => j.id===m.jobId)?.tasks.find(t => t.id===m.taskId)?.title,
          m.needBy,m.deliveryDate,m.status,m.installedProduct,m.installedDate,m.serial,m.lot,m.model,m.notes,P.committed(m,s)?'Included':'On hold'])];
      case 'quotes': return [['Address','Quote','Revision','Amount','Status','Date','Answered','Scope','Schedule impact','Notes'],
        ...s.quotes.map(q => [address(q),q.title,q.version,q.cents == null ? '' : (q.cents/100).toFixed(2),q.status,q.date,day(q.answeredAt),q.scope,q.impact,q.notes])];
      case 'messages': return [['Date','Address','Channel','Direction','Subject','Message'],
        ...[...s.log,...s.dms].sort((a,b) => a.at-b.at).map(m => [new Date(m.at).toISOString(),address(m),m.crew?'Crew':m.kind||'App',m.from==='client'?'Received':'Sent',m.subject,m.body || m.text])];
      case 'history': return [['Address','Date','Actor','Action','Detail'], ...s.jobs.flatMap(j => j.history.map(h => [j.address,day(h.at),h.actor,h.label,h.detail]))];
      case 'visits': return [['Address','Appointment','Date','Time','Crew','Type','Private'], ...s.appts.map(a => [address(a),a.title,a.date,a.time,worker(a.crewId),a.type,yesNo(a.internal)])];
      default: throw Error('Choose an export.');
    }
  }
  function csvText(rows) {
    return '\uFEFF' + rows.map(row => row.map(value => {
      let text = String(value ?? '');
      if (typeof value === 'string' && /^[\s]*[=+@-]/.test(text) && !/^-\d+(\.\d+)?$/.test(text)) text = "'" + text;
      return /[",\r\n]/.test(text) ? '"' + text.replaceAll('"','""') + '"' : text;
    }).join(',')).join('\r\n');
  }
  Object.assign(P, {parseTable,readSheet,planImport,csvRows,csvText});

  const e = value => P.esc(value);
  function action(name, label, style = 'ghost') {
    return '<button type="button" class="btn ' + style + '" data-dt="' + name + '">' + label + '</button>';
  }
  function dataPanel(recovery = false) {
    if (recovery || !P.state) return action('restore','Restore backup');
    const roster = P.state.people.filter(P.isCrewMember);
    const names = roster.map(person => norm(person.name));
    const ambiguous = roster.filter((person,i) => names.indexOf(names[i]) !== names.lastIndexOf(names[i]));
    return `<section class="panel stack">
      <h2>Import and export</h2>
      ${ambiguous.length ? '<p>Review similar crew names under Crew members. These assignments were kept separate. ' +
        ambiguous.map(person => e(person.name)).join(', ') + '</p>' : ''}
      <p class="sub">Paste rows from a spreadsheet or choose a CSV. Review the changes before saving.</p>
      <div class="row">${action('customers','Import customers')}${action('jobs','Import jobs and steps')}</div>
      <div class="row"><label class="field grow">Spreadsheet
        <select id="dt-export"><option value="customers">Customers</option><option value="jobs">Jobs</option>
        <option value="steps">Steps</option><option value="materials">Materials</option><option value="quotes">Quotes</option>
        <option value="visits">Appointments</option><option value="messages">Messages</option><option value="history">History</option></select></label>
        ${action('csv','Download CSV')}</div>
      </section><section class="panel stack"><h2>Backups</h2>
      <p class="sub">Records and files live in this browser. Save a full backup before changing computers, clearing site data or switching to another web address. Backups contain private information.</p>
      <div class="row">${action('backup','Download backup','')}${action('restore','Restore backup')}</div>
      <details><summary>Reset demo data</summary><p>Replace records with sample projects. Company settings stay in place.</p>
      ${action('reset','Reset demo','danger')}</details></section>`;
  }
  P.dataPanel = dataPanel;
  if (typeof document === 'undefined') return;
  const cancel = '<button type="button" class="btn ghost" data-close>Cancel</button>';
  const canEdit = () => P.role === 'admin' && !P.preview && !P.readOnly;
  function download(name, data, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data],{type}));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  function openImport(mode) {
    const jobs = mode === 'jobs';
    const example = jobs ? 'Address,Step,Assigned to,Status' : 'Name,Address,Email,Phone,Notes';
    const dialog = P.modal(jobs ? 'Import jobs and steps' : 'Import customers', `<div class="stack">
      <p class="sub">${jobs ? 'Use one row per step. A blank address continues the previous job. Matching steps take the supplied owner and status.' : 'Save contacts without creating jobs. For matching contacts, fill empty details only.'}</p>
      <label class="field">Choose a CSV or TSV<input type="file" id="dt-file" accept=".csv,.tsv,.txt"></label>
      <label class="field">Or paste spreadsheet rows<textarea rows="4" id="dt-table" placeholder="${example}"></textarea></label>
      <label><input type="checkbox" id="dt-head"> First row contains column headings</label>
      ${jobs ? '<label><input type="checkbox" id="dt-internal" checked> Keep new steps internal unless visibility is specified</label>' : ''}
      <details hidden id="dt-columns"><summary>Match columns</summary><div class="form-grid" id="dt-map"></div></details>
      <div id="dt-preview" aria-live="polite"></div></div>`,
      cancel + '<button type="button" id="dt-go" class="btn" disabled>Import</button>');
    const find = id => dialog.querySelector('#dt-'+id);
    const input = find('table'), header = find('head'), preview = find('preview'), button = find('go');
    let sheet, plan;
    function notice(error) {
      plan = null;
      button.disabled = true;
      preview.textContent = error.message;
    }
    function draw() {
      try {
        if (!sheet?.rows.length) throw Error('Add at least one data row to preview changes.');
        plan = planImport(P.state,sheet,{internal:find('internal')?.checked});
        const skipped = plan.changes.length - plan.count;
        preview.innerHTML = `<strong>${plan.count} to import · ${skipped} skipped</strong>
          <ol style="max-height:220px;overflow:auto;padding-left:1.7rem">${plan.changes.map(c => `<li value="${c.line}">${e(c.target)} <span class="sub">${c.skip ? 'Skipped · ' : ''}${e(c.reason)}</span></li>`).join('')}</ol>`;
        button.disabled = !plan.count;
        button.textContent = plan.count ? 'Import ' + plan.count : 'Import';
      } catch (err) { notice(err); }
    }
    function read(hasHeader) {
      find('columns').hidden = true;
      try {
        sheet = readSheet(input.value,mode,hasHeader);
        header.checked = sheet.hasHeader;
        find('columns').hidden = !sheet.names.length;
        find('map').innerHTML = columns[mode].map(key => `<label class="field">${fields[key][0]}<select data-column="${key}"><option value="">Ignore</option>${sheet.names.map((name,i) =>
          `<option value="${i}" ${sheet.map[key] === i ? 'selected' : ''}>${e(name)}</option>`).join('')}</select></label>`).join('');
        draw();
      } catch (err) { sheet = null; notice(err); }
    }
    find('file').onchange = async event => {
      const file = event.target.files[0];
      if (!file) return;
      try { input.value = await file.text(); if (input.isConnected) read(); }
      catch (err) { notice(err); }
    };
    input.oninput = () => read();
    header.onchange = () => read(header.checked);
    if (jobs) find('internal').onchange = draw;
    find('map').onchange = event => {
      const key = event.target.dataset.column;
      if (!key || !sheet) return;
      if (event.target.value === '') delete sheet.map[key];
      else sheet.map[key] = Number(event.target.value);
      draw();
    };
    button.onclick = () => {
      if (!plan?.count || !canEdit()) return;
      if (plan.next.revision !== P.state.revision) {
        draw();
        return P.toast('Records changed. Review this updated preview before importing.');
      }
      P.commit('Imported ' + plan.count + (plan.count === 1 ? ' row' : ' rows'),
        draft => Object.assign(draft,plan.next), {undo:true,close:true});
    };
  }
  function openRestore() {
    const revision = P.state?.revision;
    const dialog = P.modal('Restore backup', `<div class="stack">
        <p>Restore replaces all current records. Save a backup of this browser first. Files are checked before any records are replaced. Queued emails will wait for office review.</p>
      <label class="field">Choose a backup<input type="file" id="dt-restore-file" accept=".json,application/json"></label>
      <p id="dt-restore-info" role="status"></p></div>`,
      cancel + '<button type="button" id="dt-replace" class="btn danger" disabled>Replace records</button>');
    const input = dialog.querySelector('#dt-restore-file'), info = dialog.querySelector('#dt-restore-info'), button = dialog.querySelector('#dt-replace');
    let backup;
    input.onchange = async () => {
      button.disabled = true;
      backup = null;
      const file = input.files[0];
      if (!file) return;
      input.disabled = true;
      try {
        const parsed = JSON.parse(await file.text());
        const copy = P.migrate(parsed);
        info.textContent = copy.jobs.length + ' jobs · ' + copy.contacts.length + ' contacts · ' + copy.quotes.length + ' quotes';
        backup = parsed;
        button.disabled = false;
      } catch (err) { info.textContent = err instanceof SyntaxError ? 'Choose a valid JSON backup.' : err.message; }
      finally { input.disabled = false; }
    };
    button.onclick = async () => {
      if (!backup || !canEdit()) return;
      button.disabled = input.disabled = true;
      info.textContent = 'Checking records and attachments…';
      try {
        const next = await P.stageRestore(backup);
        if (!button.isConnected || !canEdit()) return;
        if (P.state?.revision !== revision) throw Error('Records changed. Reopen Restore backup to try again.');
        if (P.replaceData(next)) P.toast('Backup restored.');
        else info.textContent = 'Restore failed. The current records are unchanged.';
      } catch (err) { info.textContent = err.message; }
      finally { button.disabled = input.disabled = false; }
    };
  }
  document.addEventListener('click',async event => {
    const button = event.target.closest('button[data-dt]');
    if (!button || P.role !== 'admin' || P.preview) return;
    const action = button.dataset.dt;
    if (action !== 'backup' && action !== 'csv' && !canEdit()) return P.toast('Use the editing tab for this change.');
    try {
      switch (action) {
        case 'jobs': case 'customers': return openImport(action);
        case 'csv': {
          const name = document.getElementById('dt-export').value;
          return download(name + '-' + P.ymd() + '.csv',csvText(csvRows(P.state,name)),'text/csv;charset=utf-8');
        }
        case 'backup': {
          button.disabled = true;
          const copy = await P.createBackup();
          return download('patriot-pools-' + P.ymd() + '.json',JSON.stringify(copy),'application/json');
        }
        case 'restore': return openRestore();
        case 'reset': {
          const dialog = P.modal('Reset demo data?', '<p>This replaces all records with sample projects. Your company settings will be kept.</p>',
            cancel + '<button id="dt-reset" class="btn danger">Replace with sample data</button>');
          dialog.querySelector('#dt-reset').onclick = () => {
            if (canEdit() && P.replaceData(P.resetData(P.state.settings))) P.toast('Sample projects restored.');
          };
        }
      }
    } catch (err) { P.toast(err.message); }
    finally { button.disabled = false; }
  });
})();
