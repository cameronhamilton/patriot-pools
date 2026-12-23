/* The standalone display deliberately has no app shell, job store or write path. */
(() => {
  const KEY=PoolTheme.displayKey;
  const ROTATE=12000, TIMEOUT=60000;
  function valid(data){
    return data?.version===1 && Number.isFinite(data.at) && Array.isArray(data.cards) &&
      data.cards.every(c=>c && Number.isInteger(c.progress) && c.progress>=0 && c.progress<=100 &&
        ['label','phase','crew'].every(k=>typeof c[k]==='string' && c[k].length<=60));
  }
  function read(){
    try{
      const data=JSON.parse(localStorage.getItem(KEY));
      return valid(data)?data:null;
    }catch{return null}
  }
  function node(tag,text,cls=''){
    const n=document.createElement(tag);
    n.className=cls;n.textContent=text;return n;
  }
  function mount(root){
    let page=0,snapshot,lastDraw,stale;
    const render=()=>{
      const cards=snapshot?.cards||[], pages=Math.max(1,Math.ceil(cards.length/6));
      const perPage=Math.ceil(cards.length/pages);
      page%=pages;
      const now=new Date(), date=now.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'});
      stale=!snapshot||now-snapshot.at>TIMEOUT;
      const stamp=snapshot?new Date(snapshot.at).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}):'';
      const signature=JSON.stringify([snapshot,stale,page,date]);
      if(lastDraw===signature)return;
      lastDraw=signature;
      const grid=node('section',''),footer=node('footer','');
      document.getElementById('display-date').textContent=date;
      const title=node('div','','title');
      title.append(node('h1','Active jobs'),node('span',`Page ${page+1} of ${pages}`));
      if(!cards.length)grid.append(node('p',snapshot?'No active projects on display':'Waiting for the project board','blank'));
      const visible=cards.slice(page*perPage,(page+1)*perPage);
      grid.dataset.count=visible.length;
      for(const c of visible){
        const tile=node('article',''),meter=node('div','','bar'), bar=node('i','');
        bar.style.width=c.progress+'%';meter.append(bar);
        const bottom=node('div','','bottom');
        bottom.append(node('span',c.crew),node('b',c.progress+'%'));
        tile.append(node('h2',c.label),node('p',c.phase),meter,bottom);
        grid.append(tile);
      }
      footer.append(node('span',stale?'Updates paused · Check the office tab':'Live project board',stale?'paused':'live'),node('span',stamp?'Last refresh '+stamp:''));
      root.replaceChildren(title,grid,footer);
    };
    const update=()=>{
      snapshot=read();
      if(snapshot && window.top===window)ack?.postMessage(snapshot.at);
      if(snapshot)PoolTheme.apply(snapshot.theme);
      render();
    };
    window.addEventListener('storage',ev=>{if(ev.key===KEY||!ev.key)update()});
    window.addEventListener('pageshow',update);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)update()});
    setInterval(()=>{page++;render()},ROTATE);
    setInterval(update,5000);
    update();
  }
  const ack=typeof BroadcastChannel==='function'?new BroadcastChannel('pp.lobby.ack'):null;
  const root=document.getElementById('lobby');
  if(!root&&globalThis.Pools){
    let last=0;
    const update=()=>{
      const el=document.getElementById('lobbyAck');
      if(el)el.textContent=Date.now()-last<20000?'Lobby tab active · '+new Date(last).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}):'Lobby tab unconfirmed';
    };
    if(ack)ack.onmessage=ev=>{if(Number.isFinite(ev.data)&&Math.abs(Date.now()-ev.data)<60000){last=Date.now();update()}};
    globalThis.Pools.lobbyAck=update;
    setInterval(update,5000);
  }
  if(root)mount(root);
  else if(globalThis.Pools)globalThis.Pools.displayKey=KEY;
})();
