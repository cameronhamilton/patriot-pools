/* The standalone display deliberately has no app shell, job store or write path. */
(() => {
  const KEY=PoolTheme.displayKey;
  const ROTATE=12000, TIMEOUT=60000;
  const {activities,scenes}=LobbyCatalog;
  const statusLabels={next:'Up next',doing:'Underway',waiting:'Awaiting',complete:'Complete',planning:'Planning',handover:'Up next'};
  const known=(set,value)=>typeof value==='string'&&Object.hasOwn(set,value);
  function validCard(c){
    if(!c||!Number.isInteger(c.progress)||c.progress<0||c.progress>100||
      !['label','phase','crew'].every(k=>typeof c[k]==='string'&&c[k].length<=60))return false;
    if(c.team!==undefined&&!(Array.isArray(c.team)&&c.team.length<=3&&c.team.every(n=>typeof n==='string'&&n&&n.length<=28)&&
      Number.isSafeInteger(c.extra)&&c.extra>=0))return false;
    // Existing tabs can still publish the four-field, 5.5.0 snapshot.
    if(c.total===undefined)return Object.keys(c).length===4;
    return Number.isSafeInteger(c.total)&&Number.isSafeInteger(c.done)&&c.done>=0&&c.total>=c.done&&
      known(scenes,c.scene)&&known(statusLabels,c.status)&&['last','current'].every(k=>c[k]===''||known(activities,c[k]));
  }
  function valid(data){
    return data?.version===1 && Number.isFinite(data.at) && Array.isArray(data.cards) && data.cards.every(validCard);
  }
  let received; // Set only on a cast TV, which cannot read this browser's storage.
  function parse(text){
    try{
      const data=JSON.parse(text);
      return valid(data)?data:null;
    }catch{return null}
  }
  function read(){
    if(received)return received;
    try{return parse(localStorage.getItem(KEY))}catch{return null}
  }
  function receive(update){
    const listen=c=>{
      c.onmessage=ev=>{const data=parse(ev.data);if(data){received=data;update()}};
      const ready=()=>{try{c.send('ready')}catch{}};
      c.onconnect=ready;
      if(c.state==='connected')ready();
    };
    navigator.presentation?.receiver?.connectionList.then(list=>{
      list.connections.forEach(listen);
      list.onconnectionavailable=ev=>listen(ev.connection);
    }).catch(()=>{});
  }
  function node(tag,text,cls=''){
    const n=document.createElement(tag);
    n.className=cls;n.textContent=text;return n;
  }
  function icon(kind){
    const paths={crew:'M3 20v-2q0-5 6-5t6 5v2M9 10a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7m6-6a3 3 0 1 1 0 6m2 3q4 0 4 6',done:'M4 12l5 5L20 6',next:'M4 12h16m-6-6 6 6-6 6',waiting:'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18m0 5v4l3 2'};
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    const path=document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d',paths[kind]);
    svg.append(path);
    return svg;
  }
  function event(kind,label,text){
    const row=node('div','','event '+kind);
    const mark=node('i','');mark.append(icon(kind));
    row.append(mark,node('span',label),node('b',text));
    return row;
  }
  function card(c,index){
    const tile=node('article','');
    if(c.scene&&c.scene!=='none')tile.append(lobbyArt(c.scene,index));
    else tile.classList.add('plain');
    const heading=node('div','','heading');
    const title=node('h2',c.label);
    if(c.label.length>17)title.className='long';
    heading.append(title,node('p',c.phase));
    const body=node('div','','activity');
    if(c.last)body.append(event('done','Completed',activities[c.last]));
    if(c.current)body.append(event(c.status==='waiting'?'waiting':'next',statusLabels[c.status],activities[c.current]));
    else if(c.status==='handover')body.append(event('next','Up next','Final handover'));
    const bottom=node('div','','bottom'),crew=node('div','','crew');
    if(c.team?.length){
      crew.classList.add('team');
      for(const name of c.team){
        const person=node('span','','member');
        person.append(node('i',name.split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase()),node('span',name));
        crew.append(person);
      }
      if(c.extra)crew.append(node('span','+'+c.extra,'member'));
    }else crew.append(icon('crew'),node('span',c.crew));
    const progress=node('div','','progress'),meter=node('div','','bar'),bar=node('i','');
    bar.style.width=c.progress+'%';meter.append(bar);
    if(c.total)progress.append(node('span',c.done+' of '+c.total+' steps'));
    progress.append(meter,node('b',c.progress+'%'));
    bottom.append(progress);
    tile.append(heading,body,crew,bottom);
    return tile;
  }
  function metric(number,caption){
    const cell=node('div','','metric');
    cell.append(node('b',number),node('span',caption));
    return cell;
  }
  function mount(root){
    let page=0,snapshot,lastDraw;
    const time=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit'});
    const render=()=>{
      const cards=snapshot?.cards||[], pages=Math.max(1,Math.ceil(cards.length/6));
      const perPage=Math.ceil(cards.length/pages);
      page%=pages;
      const now=new Date(), date=now.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'});
      const stale=!snapshot||now-snapshot.at>TIMEOUT;
      const stamp=snapshot?time.format(snapshot.at):'';
      document.getElementById('display-time').textContent=time.format(now);
      document.getElementById('display-date').textContent=date;
      const signature=JSON.stringify([cards,stale,page]);
      if(lastDraw===signature){
        root.querySelector('.refresh').textContent=stamp?'Last refresh '+stamp:'';
        return;
      }
      lastDraw=signature;
      const grid=node('section',''),footer=node('footer','');
      const totals=document.getElementById('totals');
      totals.replaceChildren(metric(cards.length,cards.length===1?'Active job':'Active jobs'));
      if(!cards.length)grid.append(node('p',snapshot?'No active projects on display':'Waiting for the project board','blank'));
      const visible=cards.slice(page*perPage,(page+1)*perPage);
      grid.dataset.count=visible.length;
      visible.forEach((c,i)=>grid.append(card(c,i)));
      const pageInfo=node('span',pages>1?`Page ${page+1} of ${pages}`:'','pages');
      if(pages>1){
        const dots=node('span','','dots');
        for(let i=0;i<pages;i++)dots.append(node('i','',i===page?'on':''));
        pageInfo.prepend(dots);
      }
      footer.append(node('span',stale?'Updates paused · Check the office tab':'Live project board',stale?'paused':'live'),pageInfo,node('span',stamp?'Last refresh '+stamp:'','refresh'));
      root.replaceChildren(grid,footer);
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
    receive(update);
    update();
  }
  const ack=typeof BroadcastChannel==='function'?new BroadcastChannel('pp.lobby.ack'):null;
  const root=document.getElementById('lobby');
  if(!root&&globalThis.Pools){
    let last=0;
    const update=()=>{
      const el=document.getElementById('lobbyAck');
      if(!el)return;
      const casting=globalThis.Pools.casting?.(), open=Date.now()-last<20000;
      const text=casting?'Casting now':open?'Open in another tab':'Not showing right now';
      if(el.textContent!==text)el.textContent=text;
      el.classList.toggle('on',!!(casting||open));
      document.getElementById('castLabel').textContent=casting?'Stop casting':'Cast to TV';
    };
    if(ack)ack.onmessage=ev=>{if(Number.isFinite(ev.data)&&Math.abs(Date.now()-ev.data)<60000){last=Date.now();update()}};
    globalThis.Pools.castStatus=update;
    setInterval(update,5000);
  }
  if(root)mount(root);
  else if(globalThis.Pools)globalThis.Pools.displayKey=KEY;
})();
