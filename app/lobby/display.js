/* The standalone display deliberately has no app shell, job store or write path. */
(() => {
  const KEY=PoolTheme.displayKey;
  const TIMEOUT=60000, PAGE_SIZE=6;
  const {activities,scenes}=LobbyCatalog;
  const statusLabels={next:'Up next',doing:'Underway',waiting:'Awaiting',complete:'Complete',planning:'Planning',handover:'Up next'};
  const known=(set,value)=>typeof value==='string'&&Object.hasOwn(set,value);
  function validCard(c){
    if(!c||!Number.isInteger(c.progress)||c.progress<0||c.progress>100||
      typeof c.label!=='string'||c.label.length>180||
      typeof c.phase!=='string'||c.phase.length>60)return false;
    // Earlier workspaces sent a single crew string.
    if(Array.isArray(c.crew)){
      if(!c.crew.every(name=>typeof name==='string'&&name.trim()&&name.length<=80))return false;
    }else if(c.crew!==null&&(typeof c.crew!=='string'||c.crew.length>60))return false;
    // Existing tabs can still publish the four-field, 5.5.0 snapshot.
    if(c.total===undefined)return Object.keys(c).length===4;
    return Number.isSafeInteger(c.total)&&Number.isSafeInteger(c.done)&&c.done>=0&&c.total>=c.done&&
      known(scenes,c.scene)&&known(statusLabels,c.status)&&['last','current'].every(k=>c[k]===''||known(activities,c[k]));
  }
  function valid(data){
    return data?.version===1 && Number.isFinite(data.at) && Array.isArray(data.cards) && data.cards.every(validCard);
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
    if(c.label.length>38)title.className='long';
    heading.append(title,node('p',c.phase));
    const body=node('div','','activity');
    if(c.last)body.append(event('done','Completed',activities[c.last]));
    if(c.current)body.append(event(c.status==='waiting'?'waiting':'next',statusLabels[c.status],activities[c.current]));
    else if(c.status==='handover')body.append(event('next','Up next','Final handover'));
    const bottom=node('div','','bottom');
    // null means only unnamed staff. An empty list is actually unassigned.
    if(c.crew!==null){
      const assigned=Array.isArray(c.crew)?c.crew:[c.crew];
      const names=assigned.length?assigned.filter(name=>!/^in[- ]house crew$/i.test(name.trim())):['Unassigned'];
      if(names.length){
        const crew=node('div','','crew'),roster=node('div','','roster');
        for(const name of names)roster.append(node('span',name));
        crew.append(icon('crew'),roster);
        bottom.append(crew);
      }
    }
    const progress=node('div','','progress'),meter=node('div','','bar'),bar=node('i','');
    bar.style.width=c.progress+'%';meter.append(bar);
    if(c.total)progress.append(node('span',c.done+' of '+c.total+' steps'));
    progress.append(meter,node('b',c.progress+'%'));
    bottom.append(progress);
    tile.append(heading,body,bottom);
    return tile;
  }
  function metric(number,caption){
    const cell=node('div','','metric');
    cell.append(node('b',number),node('span',caption));
    return cell;
  }
  function mount(root){
    let page=0,snapshot,lastDraw,round=0;
    // Keep the default large type for short addresses. Only reduce a heading
    // when it would push that card's progress or crew outside its bounds.
    function fitTitles(){
      for(const tile of root.querySelectorAll('article')){
        const title=tile.querySelector('h2');
        title.style.fontSize='';
        if(tile.scrollHeight<=tile.clientHeight)continue;
        const max=parseFloat(getComputedStyle(title).fontSize);
        let low=0,high=max;
        for(let step=0;step<8;step++){
          const size=(low+high)/2;
          title.style.fontSize=size+'px';
          if(tile.scrollHeight>tile.clientHeight)high=size;
          else low=size;
        }
        title.style.fontSize=low+'px';
      }
    }
    // Wrap names into lines at the TV's actual width. Show another line halfway
    // through each page, continuing where that group of projects left off.
    function showNames(line){
      for(const roster of root.querySelectorAll('.roster')){
        const height=parseFloat(getComputedStyle(roster).lineHeight);
        const lines=Math.round(roster.scrollHeight/height);
        if(lines>1)roster.scrollTop=Math.round((line%lines)*height);
      }
    }
    const time=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit'});
    const render=(rotating=false)=>{
      const cards=snapshot?.cards||[], pages=Math.max(1,Math.ceil(cards.length/PAGE_SIZE));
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
      const grid=node('section','',rotating&&pages>1?'page-enter':''),footer=node('footer','');
      const totals=document.getElementById('totals');
      totals.replaceChildren(metric(cards.length,cards.length===1?'Active job':'Active jobs'));
      if(cards.length&&cards.every(c=>c.total!==undefined)){
        const done=cards.reduce((n,c)=>n+c.done,0);
        totals.append(metric(done,done===1?'Step complete':'Steps complete'));
      }
      if(!cards.length)grid.append(node('p',snapshot?'No active projects on display':'Waiting for the project board','blank'));
      const visible=cards.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE);
      grid.dataset.count=visible.length;
      visible.forEach((c,i)=>grid.append(card(c,i)));
      const pageInfo=node('span',`Page ${page+1} of ${pages}`,'pages');
      if(pages>1){
        const dots=node('span','','dots');
        for(let i=0;i<pages;i++)dots.append(node('i','',i===page?'on':''));
        pageInfo.prepend(dots);
      }
      footer.append(node('span',stale?'Updates paused · Check the office tab':'Live project board',stale?'paused':'live'),pageInfo,node('span',stamp?'Last refresh '+stamp:'','refresh'));
      root.replaceChildren(grid,footer);
      fitTitles();
    };
    let intervalMs,pageTimer,namesTimer;
    function setRotation(seconds){
      const ms=LobbyCatalog.pageTimer.normalize(seconds)*1000;
      // A heartbeat updates the board without restarting the current page.
      if(ms===intervalMs)return;
      intervalMs=ms;
      clearInterval(pageTimer);
      function startPage(){
        clearTimeout(namesTimer);
        showNames(round*2);
        namesTimer=setTimeout(()=>showNames(round*2+1),ms/2);
      }
      startPage();
      pageTimer=setInterval(()=>{
        page++;
        if(page*PAGE_SIZE>=(snapshot?.cards.length||0))round++;
        render(true);
        startPage();
      },ms);
    }
    const update=()=>{
      snapshot=read();
      if(snapshot && window.top===window)ack?.postMessage(snapshot.at);
      if(snapshot)PoolTheme.apply(snapshot.theme);
      render();
      setRotation(snapshot?.pageSeconds);
    };
    window.addEventListener('storage',ev=>{if(ev.key===KEY||!ev.key)update()});
    window.addEventListener('pageshow',update);
    window.addEventListener('resize',fitTitles);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)update()});
    setInterval(update,5000);
    update();
    document.fonts.ready.then(fitTitles);
  }
  const ack=typeof BroadcastChannel==='function'?new BroadcastChannel(PoolWorkspace.key('pp.lobby.ack')):null;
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
