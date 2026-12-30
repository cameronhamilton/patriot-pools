'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
globalThis.Pools={};
globalThis.ICAL=require('../app/vendor/ical.min.js');
require('../app/data/ical.js');
const parse=Pools.parseCalendar;
const event=(...fields)=>['BEGIN:VEVENT',...fields,'END:VEVENT'].join('\r\n');
const calendar=(...entries)=>['BEGIN:VCALENDAR','VERSION:2.0',...entries,'END:VCALENDAR',''].join('\r\n');
const local=iso=>{
  const d=new Date(iso),pad=n=>String(n).padStart(2,'0');
  return [d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),pad(d.getHours())+':'+pad(d.getMinutes())];
};
const when=entry=>[entry.date,entry.time];

test('Reads folded Google text, nested alarms, escaped notes, UTC times and explicit duration',()=>{
  const input=calendar(event('UID:gcal-14','DTSTART:20290503T235500Z','DURATION:PT1H5M',
    'SUMMARY:Tile\\, coping and ',' finishing','LOCATION:Rear\\; gate','DESCRIPTION:Bring key\\nUse side door',
    'BEGIN:VALARM','DESCRIPTION:Ignore alarm','TRIGGER:-PT15M','ACTION:DISPLAY','END:VALARM'));
  const {events,warnings}=parse('\ufeff'+input);
  assert.equal(events.length,1);
  assert.deepEqual(warnings,[]);
  assert.equal(events[0].title,'Tile, coping and finishing');
  assert.equal(events[0].notes,'Location: Rear; gate\nBring key\nUse side door');
  assert.equal(events[0].duration,65);
  assert.deepEqual(when(events[0]),local('2029-05-03T23:55:00Z'));
  const changed=parse(input.replace('235500','114500').replace('Tile','Pavers'));
  assert.equal(events[0].importKey,changed.events[0].importKey);
});

test('Preserves all-day dates and floating local times, warns about longer events and orders visits',()=>{
  const {events,warnings}=parse(calendar(
    event('DTSTART:20270102T093000','DTEND:20270102T102000','SUMMARY:Inspection'),
    event('DTSTART;VALUE=DATE:20270102','DTEND;VALUE=DATE:20270103','SUMMARY:Holiday'),
    event('DTSTART;VALUE=DATE:20270105','DTEND;VALUE=DATE:20270108','SUMMARY:Show')
  ));
  assert.deepEqual(events.map(when),[['2027-01-02',''],['2027-01-02','09:30'],['2027-01-05','']]);
  assert.deepEqual(events.map(v=>v.duration),[null,50,null]);
  assert.match(warnings.join(' '),/Multi-day/);
  assert.equal(new Set(events.map(v=>v.importKey)).size,3);
});

test('Apple TZID weekly visits respect daylight saving, exclusions, moves and cancellations',()=>{
  const master=event('UID:apple-1','SUMMARY:Install','DTSTART;TZID="America/New_York":20260302T090000',
    'DTEND;TZID=America/New_York:20260302T094500','RRULE:FREQ=WEEKLY;BYDAY=MO;COUNT=5',
    'EXDATE;TZID=America/New_York:20260316T090000');
  const moved=event('UID:apple-1','SUMMARY:Moved install','RECURRENCE-ID:20260323T130000Z','DTSTART:20260324T140000Z');
  const cancelled=event('UID:apple-1','STATUS:CANCELLED','RECURRENCE-ID;TZID=America/New_York:20260330T090000');
  const {events,warnings}=parse(calendar(moved,cancelled,master));
  assert.deepEqual(events.map(when),['2026-03-02T14:00:00Z','2026-03-09T13:00:00Z','2026-03-24T14:00:00Z'].map(local));
  assert.equal(events[0].duration,45);
  assert.equal(events[2].title,'Moved install');
  assert.equal(events[2].importKey,parse(calendar(master)).events[2].importKey);
  assert.match(warnings.join(' '),/Cancelled/);
});

test('Ignores invalid and unknown-zone dates without losing valid events',()=>{
  const {events,warnings}=parse(calendar(
    event('DTSTART;TZID=Mars/Olympus:20260102T090000'),
    event('DTSTART:20260230T090000Z'),event('DTSTART:20260601T240000Z'),
    event('DTSTART:20260202T140000','DTEND:20260202T130000'),
    event('SUMMARY:No date'),event('DTSTART:20260601T131500','SUMMARY:Valid')
  ));
  assert.equal(events.length,1);
  assert.equal(events[0].title,'Valid');
  assert.match(warnings.join(' '),/invalid dates/);
  assert.match(warnings.join(' '),/time zones/);
});

test('Limits recurrence expansion and skips complex rules with a warning',()=>{
  const {events,warnings}=parse(calendar(
    event('DTSTART:20990101T090000','RRULE:FREQ=DAILY'),
    event('DTSTART:20990101T090000','RRULE:FREQ=SECONDLY'),
    event('DTSTART:20990101T090000','RRULE:FREQ=MONTHLY;BYDAY=5TU;BYMONTHDAY=1')
  ));
  assert.ok(events.length>360&&events.length<=367);
  assert.match(warnings.join(' '),/one year/);
  assert.match(warnings.join(' '),/unsupported recurrence/);
  const old=parse(calendar(event('DTSTART:19200101T090000','RRULE:FREQ=DAILY')));
  assert.match(old.warnings.join(' '),/limit reached/);
  const until=parse(calendar(event('DTSTART:20260301T090000Z','RRULE:FREQ=DAILY;UNTIL=20260303T090000Z')));
  assert.equal(until.events.length,3);
});

test('Rejects unrelated, incomplete and oversized calendar files with readable errors',()=>{
  for(const input of ['','not a calendar','BEGIN:VCALENDAR\nBEGIN:VEVENT','BEGIN:VCALENDAR\nEND:VEVENT','BEGIN:VCARD\nEND:VCARD']){
    assert.throws(()=>parse(input),/iCalendar/);
  }
  assert.throws(()=>parse('x'.repeat(5*1024*1024+1)),/5 MB/);
  assert.throws(()=>parse(calendar(...Array(5001).fill(event('DTSTART:20260201T093000')))),/5,000/);
});
