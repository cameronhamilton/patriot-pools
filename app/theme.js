// Use the public snapshot for first paint so the TV never reads the private workspace.
(() => {
  'use strict';
  const displayKey=PoolWorkspace.key('pp.lobby.1');
  const chromeColor=document.querySelector('meta[name="theme-color"]');
  const lightColor=chromeColor.content;
  // The TV sets a permanent theme in its HTML, including in preview and before a snapshot arrives.
  const fixedTheme=document.documentElement.dataset.theme;
  const normalize=value=>value==='dark'?'dark':'light';
  function apply(value){
    const theme=normalize(fixedTheme||value);
    if(document.documentElement.dataset.theme===theme)return;
    document.documentElement.dataset.theme=theme;
    chromeColor.content=theme==='dark'?'#0d1625':lightColor;
  }
  let snapshot;
  try{snapshot=JSON.parse(localStorage.getItem(displayKey))}catch{}
  apply(snapshot?.version===1?snapshot.theme:'light');
  globalThis.PoolTheme=Object.freeze({displayKey,normalize,apply});
})();
