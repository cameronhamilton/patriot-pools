// Both startup and restore pass through this migration. The old snapshot remains available for rollback.
(() => {
  'use strict';
  const P = globalThis.Pools;
  const key = globalThis.PoolWorkspace?.key ?? (name=>name);
  const SCHEMA = 5, KEY = key('pools-and-spa.v5'), LEGACY_KEY = key('pools-and-spa.v4');
  const collections = ['jobs', 'contacts', 'people', 'materials', 'appts', 'updates', 'quotes', 'publications', 'dms', 'log', 'outbox'];
  const record = x => x && typeof x === 'object' && !Array.isArray(x);
  const validId = x => typeof x === 'string' && /^[a-zA-Z0-9_.:-]+$/.test(x);

  function check(condition, message) {
    if (!condition) throw Error(message);
  }
  function index(rows, label) {
    const byId = new Map();
    for (const row of rows) {
      check(record(row) && validId(row.id) && !byId.has(row.id), 'Missing, invalid or duplicate ID in ' + label + '.');
      byId.set(row.id, row);
    }
    return byId;
  }

  function validate(s) {
    check(record(s) && s.schemaVersion === SCHEMA && Number.isSafeInteger(s.revision) && s.revision >= 0, 'Unsupported or missing data version.');
    check(record(s.settings) && typeof s.settings.template === 'string' && Array.isArray(s.board?.jobIds), 'Settings or board data is missing.');
    for (const key of collections) check(Array.isArray(s[key]) && s[key].every(record), 'Invalid or missing ' + key + ' records.');
    const jobs = index(s.jobs, 'jobs'), people = index(s.people, 'crew'), contacts = index(s.contacts, 'contacts');
    const visits = index(s.appts, 'appointments'), quotes = index(s.quotes, 'quotes');
    const submissions = index(s.updates, 'crew updates');
    for (const p of s.people) check(typeof p.name === 'string' && p.name.trim(), 'Missing crew name.');
    for (const quote of quotes.values()) {
      check(['draft','sent','accepted','declined','superseded'].includes(quote.status), 'Unknown quote status.');
      check(quote.cents === null || Number.isSafeInteger(quote.cents), 'Invalid quote amount.');
      check(!quote.baseId || (quote.baseId !== quote.id && quotes.get(quote.baseId)?.jobId === quote.jobId), 'Invalid original quote.');
    }
    for (const post of s.publications) {
      const source = submissions.get(post.submissionId);
      check(source && source.jobId === post.jobId && Array.isArray(post.photos) &&
        post.photos.every(id => source.photos?.includes(id)), 'The published update must use photos from the original submission for this job.');
    }
    for (const a of s.appts) {
      check(!a.outcome || ['Visited','Cancelled'].includes(a.outcome),'Unknown visit status.');
      check(a.duration==null || Number.isInteger(a.duration)&&a.duration>=0&&a.duration<=1440,'Invalid appointment duration.');
      check(!a.shareRequested || a.internal===true,'Keep requested visits private until review.');
      check(!a.crewId || people.has(a.crewId), 'Missing appointment crew.');
      check(!orphanedVisit(a) || a.internal === true, 'Review the detached visit before sharing it.');
    }
    check(new Set(s.outbox.map(o => o.key)).size === s.outbox.length, 'Duplicate summary in the outbox.');
    const tasks = new Map();
    for (const j of s.jobs) {
      check(Array.isArray(j.tasks) && Array.isArray(j.history) && Array.isArray(j.milestones) && Array.isArray(j.notesList), 'Incomplete job data.');
      check(typeof j.address === 'string' && j.notesList.every(record), 'Invalid job address or notes.');
      check(j.history.every(event => record(event) && typeof event.label === 'string' && event.label.trim()), 'Missing job history label.');
      check(j.closeouts === undefined || Array.isArray(j.closeouts), 'Invalid job closeouts.');
      for (const closeout of j.closeouts || []) {
        check(record(closeout) && Array.isArray(closeout.products) &&
          closeout.products.every(p => record(p) && typeof p.name === 'string'), 'Invalid closeout products.');
      }
      const milestones = index(j.milestones,'milestones');
      check(contacts.has(j.customerId), 'A job is missing its contact.');
      check(Array.isArray(j.memberIds) && j.memberIds.every(id => people.has(id)) && (!j.leadId || people.has(j.leadId)), 'A job references an unknown crew member.');
      check(!j.startApptId || visits.get(j.startApptId)?.jobId === j.id, 'The confirmed start belongs to a different job.');
      check(!j.proposedStart || !j.proposedEnd || j.proposedEnd >= j.proposedStart, 'Proposed end must be on or after the start.');
      if(j.partial)check(people.has(j.partial.ownerId)&&typeof j.partial.date==='string'&&!!j.partial.note,'Incomplete partial handover.');
      tasks.set(j.id, index(j.tasks, 'steps'));
      const checked=new Set();
      for(const t of j.tasks){
        const path=new Set();
        for(let key=t.id;key&&!checked.has(key);key=tasks.get(j.id).get(key).dependsOn){
          check(!path.has(key)&&tasks.get(j.id).has(key),'Invalid step prerequisite.');
          path.add(key);
        }
        for(const key of path)checked.add(key);
      }
      for (const t of j.tasks) {
        check(typeof t.title === 'string' && milestones.has(t.milestoneId), 'Missing step title or milestone.');
        check(['todo', 'next', 'doing', 'blocked', 'done'].includes(t.status), 'Unknown step status.');
        check(!t.ownerId || people.has(t.ownerId), 'Unknown step owner.');
        check(!t.quoteId || quotes.get(t.quoteId)?.jobId === j.id, 'A step references the wrong quote.');
      }
    }
    const ids = s.board.jobIds;
    check(new Set(ids).size === ids.length && ids.every(id => jobs.has(id) && !jobs.get(id).archived), 'Active Jobs must contain unique, open jobs.');
    for (const key of ['materials', 'publications', 'dms']) index(s[key], key);
    for (const key of ['materials', 'updates', 'publications', 'dms', 'quotes', 'outbox', 'appts']) {
      for (const item of s[key]) {
        if (key === 'appts' && !item.jobId && !item.taskId) continue;
        check(jobs.has(item.jobId), 'Missing job for ' + key + '.');
        check(!item.taskId || tasks.get(item.jobId).has(item.taskId), 'A record in ' + key + ' references an unrelated step.');
        if (key === 'materials') {
          check(!item.quoteId || quotes.get(item.quoteId)?.jobId === item.jobId, 'A material references an unrelated quote.');
          check(['order','ordered','delivered'].includes(item.status), 'Unknown material status.');
        }
        if (key === 'updates' || key === 'publications') check(Array.isArray(item.photos) && item.photos.every(validId), 'Invalid photo list.');
      }
    }
    return s;
  }

  const orphanedVisit = visit => visit.previousTaskId && !visit.taskId && visit.needsReview;
  function normalizeOptionalFields(s) {
    if (record(s.settings) && s.settings.theme !== 'dark') s.settings.theme = 'light';
    // Earlier backups omitted empty lists. Preserve the distinction between absent and malformed data.
    for (const job of s.jobs) {
      check(record(job), 'Invalid job record.');
      for (const key of ['notesList','history','memberIds','closeouts']) if (job[key] === undefined) job[key] = [];
      if (Array.isArray(job.closeouts)) {
        for (const closeout of job.closeouts) {
          if (record(closeout) && closeout.products === undefined) closeout.products = [];
        }
      }
    }
    // Also protect visits detached by an earlier v5 migration until office review.
    if (Array.isArray(s.appts)) {
      for (const visit of s.appts) if (record(visit) && orphanedVisit(visit)) visit.internal = true;
    }
    return validate(s);
  }

  function linkSteps(s) {
    // Existing v4 cards could be deleted or renamed without updating related visits or orders.
    const jobs = new Map(s.jobs.map(j => [j.id, j]));
    for (const row of [...s.appts, ...s.materials]) {
      const job = jobs.get(row.jobId);
      if (row.taskId && !job?.tasks.some(t => t.id === row.taskId)) {
        row.previousTaskId = row.taskId;
        row.taskId = '';
        row.needsReview = true;
      }
    }
  }

  function migrate(raw) {
    check(record(raw), 'This file is not a Patriot Pools backup.');
    const version = raw.schemaVersion ?? 4;
    check(version <= SCHEMA, 'This backup needs a newer version of the app.');
    check(version === SCHEMA || version === 4, 'Unsupported backup version.');
    check(Array.isArray(raw.jobs), 'Missing job records.');
    const {files, ...snapshot} = raw;
    const s = structuredClone(snapshot);
    if (version === SCHEMA) return normalizeOptionalFields(s);
    s.schemaVersion = SCHEMA;
    s.revision = 0;
    s.settings = {...P.defaults, ...s.settings};
    for (const field of ['persona', 'personaWho', 'personaJobId', 'hideDone']) delete s.settings[field];
    s.board = {jobIds: []};
    for (const key of collections) {
      if (key === 'publications' && !s[key]) continue; // initComms distinguishes legacy posts by the absent feed.
      s[key] ??= [];
      check(Array.isArray(s[key]) && s[key].every(record), 'Invalid ' + key + ' records.');
    }
    index(s.jobs, 'jobs');
    for (const job of s.jobs) {
      check(Array.isArray(job.tasks), 'Each job needs a checklist.');
      job.notesList ??= [];
      job.updSeenAt ??= job.clientSeenAt ?? 0;
      P.initJob(job, s);
    }
    for (const log of s.log) {
      if (log.jobId) continue;
      const matches = s.jobs.filter(j => j.address === log.address);
      if (matches.length === 1) log.jobId = matches[0].id;
    }
    for (const m of s.materials) {
      m.qty = String(m.qty ?? '');
      for (const field of ['unit', 'orderRef', 'deliveryDate', 'installedProduct', 'installedDate', 'serial', 'lot', 'model', 'quoteId']) m[field] ??= '';
    }
    linkSteps(s);
    P.initComms(s);
    return normalizeOptionalFields(s);
  }

  function resetData(settings) {
    return validate(P.sampleData(settings));
  }
  function parseSnapshot(raw) {
    try { return JSON.parse(raw); }
    catch { throw Error('The saved data could not be read. Restore a verified backup.'); }
  }
  let failedRead;
  function restoreDamaged(next, storage = localStorage) {
    check(failedRead && storage.getItem(KEY) === failedRead.current && storage.getItem(LEGACY_KEY) === failedRead.old,
      'The stored copy has changed. Reload before attempting recovery.');
    const {current} = failedRead;
    let oldRevision = 0;
    if (current !== null) {
      let parsed;
      try { parsed = JSON.parse(current); } catch { /* preserve even unreadable bytes */ }
      check(!(parsed?.schemaVersion > SCHEMA), 'This data needs a newer version of the app.');
      if (Number.isSafeInteger(parsed?.revision)) oldRevision = parsed.revision;
    }
    const snapshot = validate({...next,revision:Math.max(oldRevision,next.revision)+1});
    if (current !== null) storage.setItem(KEY + '.recovery.' + P.uid(), current);
    storage.setItem(KEY, JSON.stringify(snapshot));
    next.revision = snapshot.revision;
    failedRead = null;
    return next;
  }
  function persist(next, expectedRevision, storage = localStorage) {
    if (expectedRevision === null) return restoreDamaged(next,storage);
    const current = storage.getItem(KEY);
    const saved = current === null ? null : parseSnapshot(current);
    check(current === null || saved?.schemaVersion === SCHEMA, 'Saved data has changed version. Reload before saving.');
    const version = current === null ? 0 : saved.revision;
    check(Number.isSafeInteger(expectedRevision) && version === expectedRevision, 'Data changed in another tab. Reload before saving.');
    const snapshot = validate({...next, revision: expectedRevision + 1});
    try { storage.setItem(KEY, JSON.stringify(snapshot)); }
    catch { throw Error('Save failed. Check available browser storage and try again.'); }
    next.revision = snapshot.revision;
    return next;
  }
  function load({readOnly = false, storage = localStorage} = {}) {
    const current = storage.getItem(KEY), old = storage.getItem(LEGACY_KEY);
    failedRead = null;
    try {
      if (current !== null) return migrate(parseSnapshot(current));
      const s = old !== null ? migrate(parseSnapshot(old)) : readOnly ? migrate({jobs: []}) : resetData();
      return readOnly ? s : persist(s, 0, storage);
    } catch (err) {
      if (!readOnly) failedRead = {current,old};
      throw err;
    }
  }

  Object.assign(P, {KEY, LEGACY_KEY, SCHEMA, load, persist, migrate, validate, resetData, restoreDamaged});
})();
