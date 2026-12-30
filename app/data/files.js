// Immutable attachment IDs let v4, the active snapshot and a staged restore coexist.
(() => {
  'use strict';
  const P = globalThis.Pools;
  const urls = new Map();
  const bundled = new Map([['asset:concrete-pad.jpg', 'sample/concrete-pad.jpg'], ['asset:concrete-pad.jpg:t', 'sample/concrete-pad.thumb.jpg']]);
  let opening;

  function database() {
    if (!opening) {
      opening = new Promise((resolve, reject) => {
        const name='pools-and-spa-files';
        const request = indexedDB.open(globalThis.PoolWorkspace?.key(name) ?? name, 1);
        request.onupgradeneeded = () => request.result.createObjectStore('files');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      }).catch(err => { opening = null; throw err; });
    }
    return opening;
  }
  async function transaction(mode, start) {
    const db = await database();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('files', mode);
      tx.onabort = () => reject(tx.error || Error('File storage is unavailable.'));
      let request;
      try { request = start(tx.objectStore('files')); }
      catch (e) { tx.abort(); reject(e); }
      tx.oncomplete = () => resolve(request?.result);
    });
  }
  const store = {
    get: id => transaction('readonly', files => files.get(id)),
    addAll: batch => transaction('readwrite', files => {
      for (const [id, file] of batch) files.add(file, id);
    })
  };
  const fileRecord = (blob, name) => ({blob, name, type: blob.type});
  const fileId = prefix => prefix + P.uid() + P.uid();
  const imageType = /^image\/(jpeg|png|webp|gif|bmp|avif|heic|heif)$/i;
  function checkFile(file, photo = false) {
    if (!file || file.size < 1 || !(imageType.test(file.type) || (!photo && file.type === 'application/pdf'))) {
      throw Error(photo ? 'Choose an image file.' : 'Choose a PDF or an image.');
    }
  }
  async function saveFile(file) {
    checkFile(file);
    const id = fileId('q');
    await store.addAll([[id, fileRecord(file, file.name)]]);
    return id;
  }
  async function shrink(bitmap, max, quality) {
    const ratio = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve, reject) => canvas.toBlob(
      blob => blob ? resolve(blob) : reject(Error('Cannot prepare this image.')), 'image/jpeg', quality));
  }
  async function savePhoto(file) {
    checkFile(file, true);
    const id = fileId('p');
    const bitmap = await createImageBitmap(file, {imageOrientation: 'from-image'});
    try {
      const full = await shrink(bitmap, 1600, 0.82), thumb = await shrink(bitmap, 420, 0.72);
      await store.addAll([[id, fileRecord(full, file.name)], [id + ':t', fileRecord(thumb, file.name)]]);
      return id;
    } finally { bitmap.close(); }
  }
  async function fileUrl(id) {
    if (!id) return '';
    if (bundled.has(id)) return bundled.get(id);
    if (urls.has(id)) return urls.get(id);
    const file = await store.get(id).catch(() => null);
    if (!file?.blob) return '';
    if (!urls.has(id)) urls.set(id, URL.createObjectURL(file.blob));
    return urls.get(id);
  }
  async function hydrate(root) {
    const images = Array.from(root.querySelectorAll('img[data-file]'));
    await Promise.all(images.map(async img => {
      const id = img.dataset.file;
      const src = await fileUrl(id);
      if (img.dataset.file !== id) return;
      if (src) img.src = src;
      else img.alt = 'Photo unavailable';
    }));
  }

  // Visit every attachment-bearing field, including published subsets, prior quote revisions and history.
  function walkFiles(node, map) {
    if (!node || typeof node !== 'object') return;
    for (const [key, value] of Object.entries(node)) {
      if (key === 'fileId' && value) node[key] = map(value, false);
      else if (key === 'photos' || key === 'photoIds') {
        if (!Array.isArray(value)) throw Error('Invalid image references.');
        node[key] = value.map(id => map(id, true));
      } else if (typeof value === 'object') walkFiles(value, map);
    }
  }
  function references(snapshot) {
    const refs = new Map();
    walkFiles(snapshot, (id, photo) => {
      if (bundled.has(id)) return id;
      if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(id)) throw Error('Invalid attachment reference.');
      refs.set(id, photo || refs.get(id) || false);
      return id;
    });
    return refs;
  }
  const parts = photo => photo ? ['', ':t'] : [''];
  async function createBackup(state = P.state, storage = store) {
    const snapshot = structuredClone(P.validate(state));
    const files = Object.create(null);
    for (const [id, photo] of references(snapshot)) {
      for (const suffix of parts(photo)) {
        const key = id + suffix;
        const entry = await storage.get(key);
        if (!entry?.blob?.size) throw Error('Backup stopped. Missing attachment ' + key + '.');
        const {name, blob} = entry;
        checkFile(blob, photo);
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let binary = '';
        for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        files[key] = {name, type: blob.type, size: blob.size, data: 'data:' + blob.type + ';base64,' + btoa(binary)};
      }
    }
    return {...snapshot, files};
  }
  async function readAttachment(entry, key, photo) {
    if (!entry?.data) throw Error('Backup is missing attachment ' + key + '.');
    try {
      const header = 'data:' + entry.type + ';base64,';
      if (!entry.data.startsWith(header)) throw Error();
      const bytes = Uint8Array.from(atob(entry.data.slice(header.length)), c => c.charCodeAt(0));
      const blob = new Blob([bytes], {type: entry.type});
      checkFile(blob, photo);
      if (entry.size != null && entry.size !== blob.size) throw Error();
      if (blob.type === 'application/pdf') {
        if (await blob.slice(0, 5).text() !== '%PDF-') throw Error();
      } else if (typeof createImageBitmap === 'function') {
        const image = await createImageBitmap(blob);
        image.close();
      }
      return fileRecord(blob, entry.name);
    } catch { throw Error('Could not read attachment ' + key + '.'); }
  }
  async function stageRestore(backup, storage = store) {
    const next = P.migrate(backup);
    // A backup can predate a delivery on the original workspace. Require review
    // of pending summaries so restoring it never starts another automatic send.
    for (const entry of next.outbox) if (entry.status === 'queued') entry.status = 'held';
    const remap = new Map(), staged = new Map();
    for (const [id, photo] of references(next)) {
      const fresh = fileId(photo ? 'p' : 'q');
      remap.set(id, fresh);
      for (const suffix of parts(photo)) {
        const key = id + suffix;
        staged.set(fresh + suffix, await readAttachment(backup.files?.[key], key, photo));
      }
    }
    if (staged.size) {
      await storage.addAll(staged);
      for (const [key, entry] of staged) {
        const saved = await storage.get(key);
        if (saved?.blob?.size !== entry.blob.size || saved.blob.type !== entry.blob.type) {
          throw Error('File verification failed. The existing records are unchanged.');
        }
      }
    }
    walkFiles(next, id => remap.get(id) || id);
    return P.validate(next);
  }
  Object.assign(P, {saveFile, savePhoto, fileUrl, hydrate, createBackup, stageRestore});
})();
