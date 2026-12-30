// Walkthrough links share their own sample records across tabs. Keep their edits,
// TV feed and preferences separate from the office and its existing backups.
(() => {
  'use strict';
  const params=new URLSearchParams(location.search);
  const requested=params.get('demo');
  const screen=!params.has('c')&&['tv','homeowner','dashboard','job','dispatch','crew'].includes(requested)?requested:null;
  const tour=!!screen||params.get('tour')==='1';
  const key=name=>tour?'pp.tour.'+name:name;
  const lobbyURL=tour?'lobby.html?tour=1':'lobby.html';
  globalThis.PoolWorkspace=Object.freeze({key,tour,screen,lobbyURL});
})();
