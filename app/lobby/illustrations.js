/* Isometric illustrations, built exclusively from fixed shapes and palettes.
   X follows the long edge of the pool, Y the short edge, Z the elevation. */
(() => {
  'use strict';
  const pt=(x,y,z=0)=>[16+.88*(x+y),131+.43*(y-x)-z];
  const group=(x,y,z,content)=>`<g transform="translate(${pt(x,y,z)})">${content}</g>`;
  const plane=(x,y,z,content)=>group(x,y,z,`<g transform="matrix(.88 -.43 .88 .43 0 0)">${content}</g>`);
  const rect=(w,h,color,r=0)=>`<rect width="${w}" height="${h}" rx="${r}" fill="${color}"/>`;
  const poly=(fill,...points)=>`<polygon fill="${fill}" points="${points.map(p=>pt(...p)).join(' ')}"/>`;
  function box(x,y,w,h,z,d,top,end='#a4b4bc',side='#c3ced3'){
    return poly(end,[x,y,z],[x,y+h,z],[x,y+h,z-d],[x,y,z-d])+
      poly(side,[x,y+h,z],[x+w,y+h,z],[x+w,y+h,z-d],[x,y+h,z-d])+
      plane(x,y,z,rect(w,h,top));
  }
  const shrub=(x,y,size=1)=>group(x,y,1,`<g transform="scale(${size})">
    <ellipse rx="13" ry="6" fill="#123e4f" opacity=".24"/>
    <circle cy="-7" r="10" fill="#167969"/><circle cx="3" cy="-10" r="8" fill="#28a779"/>
    <circle cx="1" cy="-13" r="5" fill="#72cc7b"/></g>`);
  const palms=(x,y,s=1)=>group(x,y,0,`<g transform="scale(${s})">
    <ellipse rx="10" ry="4" fill="#073559" opacity=".19"/>
    <path d="M-3 1Q-14-35 0-60Q-8-33 4 0Z" fill="#ac7145"/>
    <path d="M0-59Q-23-66-31-43L-17-51l2-5 1 4Z" fill="#0a846d"/>
    <path d="M0-59Q-6-78-29-71L-19-66l6 1-3 1Z" fill="#44bc84"/>
    <path d="M0-59Q7-82 22-80L8-65Z" fill="#128369"/>
    <path d="M0-59Q19-72 35-53L23-55l-5-5 1 5Z" fill="#50bc70"/>
    <path d="M0-59Q22-59 22-35L10-47v-6l-3 3Z" fill="#148568"/>
    <path d="M0-59Q-22-51-14-34L-5-45l-1-5 3 2Z" fill="#41b76e"/>
  </g>`);
  const umbrella=(x,y,color)=>group(x,y,1,`<ellipse rx="26" ry="12" fill="#133854" opacity=".2"/>
    <path d="M0 0v-43" stroke="#806855" stroke-width="3"/>
    <path d="m-30-36 9-8 21-9 21 9 9 8-8 8-22 3-22-3Z" fill="#fff8e8"/>
    <path d="m0-53-30 17 8 8Zm0 0L-8-26l16 0Zm0 0 30 17-8 8Z" fill="${color}"/>
    <path d="M-30-36l8 8 22 3 22-3 8-8-8 11L0-21l-22-4Z" fill="#153355" opacity=".22"/>`);
  const chair=(x,y)=>box(x,y,34,12,3,3,'#fffdf4','#b58d62','#cfa679')+
    poly('#eef3ed',[x,y,3],[x+11,y,3],[x+11,y+12,3],[x,y+12,3])+
    poly('#fffefa',[x+22,y,3],[x+32,y,13],[x+32,y+12,13],[x+22,y+12,3])+
    plane(x+8,y,3.2,rect(6,12,'#2b87aa'));
  function art(type,id){
    const lap=type==='lap',falls=type==='falls',spa=type==='spa',terrace=type==='terrace';
    const x=lap?9:17,y=lap?37:24,w=lap?182:166,h=lap?50:74;
    const depth=lap?'#096abb':falls?'#107a9f':'#028ac5';
    const water=`url(#sea${id})`;
    let svg=`<svg viewBox="0 0 314 208" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="sea${id}" x2=".8" y2=".9"><stop stop-color="#69ebe2"/><stop offset=".55" stop-color="#1bc2d9"/><stop offset="1" stop-color="${depth}"/></linearGradient>
      <pattern id="glint${id}" width="32" height="17" patternUnits="userSpaceOnUse">
        <path d="M0 5Q8 2 12 6T32 5M2 14l8-1m8-4 12 4" fill="none" stroke="#fff" stroke-width="1.5" opacity=".27"/>
      </pattern></defs>`;
    svg+=box(0,0,200,124,-3,11,'#fff','#8496a1','#a9b7ba');
    svg+=box(0,0,200,124,0,4,terrace?'#eec48d':'#ede8d9','#c5baa5','#fffbeb');
    let seams='';
    for(let i=0;i<200;i+=20)seams+=`M${i} 0v124`;
    for(let i=0;i<124;i+=terrace?7:20)seams+=`M0 ${i}h200`;
    svg+=plane(0,0,0,`<path d="${seams}" stroke="#816f52" opacity=".26" stroke-width=".85"/>`);
    svg+=plane(x-5,y-5,0,rect(w+10,h+10,'#fffcf3',7)+
      `<g transform="translate(5 5)">${rect(w,h,'#006f96',4)}<g transform="translate(0 4)">${rect(w-4,h-4,water,3)}${'<g class="glints">'+rect(w-4,h-4,'url(#glint'+id+')',3)+'</g>'}</g></g>`);
    for(let i=0;i<3;i++)svg+=plane(x+i*7,y+5,0,rect(7,h-6,['#abf3ec','#78e5e8','#55d5e6'][i]));
    if(lap){
      for(let n=1;n<=2;n++)svg+=plane(42,y+n*17,0,rect(135,2,'#067eac'));
      for(const pos of [55,110,165])svg+=chair(pos,99);
      svg+=umbrella(46,103,'#1d729d');
    }else if(spa){
      svg+=group(157,49,0,`<path d="M-29-12v13a29 14 0 0 0 58 0v-13Z" fill="#a7a295"/>
        <ellipse cy="-13" rx="29" ry="15" fill="#fff9e9"/><ellipse cy="-13" rx="23" ry="11" fill="${water}"/>
        <path d="M-16-12q15 10 30 0m-20-4h8" stroke="#fff" stroke-width="2" opacity=".65" fill="none"/>
        <path d="M-19-2q-1 6-5 13l18 4L-3 2Z" fill="#81e5ed" opacity=".88"/>`);
      svg+=chair(65,105)+umbrella(112,114,'#e45550');
    }else if(terrace){
      svg+=chair(35,105)+chair(92,105)+umbrella(83,108,'#ee6249');
    }else{
      svg+=chair(35,105)+chair(78,105);
    }
    if(falls){
      for(const [i,z] of [[30,16],[66,27],[102,21],[138,14]]){
        svg+=box(i,4,36,22,z,z,'#cfd1ca','#728492','#889da3');
        svg+=box(i-1,3,38,24,z+3,3,'#eee7d7');
        svg+=poly('#87e5f8',[i+6,27,z],[i+28,27,z],[i+28,35,0],[i+6,35,0]);
        svg+=plane(i+5,34,0,rect(24,4,'#caffff',2));
      }
    }else{
      svg+=box(30,1,127,11,3,3,'#469879');
      for(let i=33;i<158;i+=15)svg+=shrub(i,7,.8);
    }
    if(terrace){
      for(const cx of [11,62])for(const cy of [3,19])svg+=box(cx,cy,4,4,36,36,'#f9efdb','#8e6447','#bc8752');
      for(let i=7;i<72;i+=8)svg+=box(i,-1,5,28,39,4,'#ffdfaf','#c28450','#976442');
    }else if(!falls)svg+=palms(51,9,.9);
    svg+=palms(182,10,.68)+shrub(181,13,.85)+shrub(194,22,.6);
    if(falls)svg+=palms(23,15,.8);
    for(const [i,k,s] of [[8,78,.8],[7,92,.6],[8,108,1.1],[19,117,.8],[183,115,1],[195,110,.76]])svg+=shrub(i,k,s);
    if(!lap)svg+=group(143,97,0,`<path d="M-7 3v-12q0-8 7-3v9M3-2v-12q0-8 7-3v10M-7-2 3-7M-7-7 3-12" fill="none" stroke="#45738b" stroke-width="2.3"/>`);
    return svg+'</svg>';
  }
  globalThis.lobbyArt=(scene,index)=>{
    const div=document.createElement('div');
    div.className='scene';
    div.innerHTML=art(scene,index);
    return div;
  };
})();
