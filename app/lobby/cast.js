/* Casts lobby.html, and only lobby.html, to a TV. A cast page runs in its own browser profile
   with no access to this one's storage, so the public snapshot is sent over the connection. */
(() => {
  'use strict';
  const P=globalThis.Pools, SAVED='pp.cast';
  let connection=null, latest='';
  let request=null;
  try{
    if(P.portal===null)request=new PresentationRequest([new URL('lobby.html',location.href.split(/[?#]/)[0]).href]);
  }catch{}
  const live=()=>connection?.state==='connected';
  function remember(id){
    try{if(id)sessionStorage.setItem(SAVED,id);else sessionStorage.removeItem(SAVED)}catch{}
  }
  function send(){
    if(live()&&latest)try{connection.send(latest)}catch{}
  }
  function attach(c){
    if(connection===c)return;
    connection=c;
    remember(c.id);
    c.onconnect=()=>{send();P.castStatus?.()};
    c.onmessage=send; // The TV page asks for the board once it has loaded.
    c.onclose=c.onterminate=ev=>{
      if(connection!==c)return;
      connection=null;
      if(ev.type==='terminate')remember('');
      P.castStatus?.();
    };
    send();
    P.castStatus?.();
  }
  async function cast(){
    if(live()){connection.terminate();return}
    const fallback='Use “Open in a tab”, then Chrome’s Cast menu.';
    if(!request)return P.toast('One-click casting needs Chrome or Edge. '+fallback,null,'',9000);
    try{attach(await request.start())}
    catch(err){
      if(['NotAllowedError','AbortError'].includes(err.name))return; // The owner closed the TV picker.
      P.toast((err.name==='NotFoundError'?'No TV found. Check that it is on and on the same Wi-Fi. ':'Could not start casting. ')+fallback,null,'',9000);
    }
  }
  if(request){
    request.onconnectionavailable=ev=>attach(ev.connection);
    // Chrome's own Cast menu then offers the lobby board for this page.
    try{navigator.presentation.defaultRequest=request}catch{}
    let id='';
    try{id=sessionStorage.getItem(SAVED)||''}catch{}
    if(id)request.reconnect(id).then(attach,()=>remember(''));
  }
  Object.assign(P,{cast,casting:live,castBoard:text=>{latest=text;send()}});
})();
