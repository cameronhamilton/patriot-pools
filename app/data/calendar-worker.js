// Keep complex third-party recurrence rules off the UI thread. No workspace records enter the worker.
globalThis.Pools={};
importScripts('../vendor/ical.min.js','ical.js?v=20261230-tv2');
self.onmessage=({data})=>{
  try { self.postMessage(Pools.parseCalendar(data)); }
  catch(error){ self.postMessage({error:error.message || 'Cannot read this calendar.'}); }
};
