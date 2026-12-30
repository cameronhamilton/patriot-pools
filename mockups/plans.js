// Original plan-view illustrations for the four sample builds.
function poolPlan(index) {
  const id = 'pool' + index;
  const layouts = [
    ['M106 30H257V105H156V86H106Z','M116 30V86M126 30V86M136 30V86M156 86V72H220V105M220 72H257','<circle cx="238" cy="52" r="25" fill="#fafcff" stroke-width="5"/><circle cx="238" cy="52" r="21" fill="#9fdafa"/><circle cx="238" cy="52" r="14"/>'],
    ['M70 39H289V95H70Z','M79 39V95M88 39V95M97 39V95M275 39V95M119 67H256M119 61V73M256 61V73',''],
    ['M100 30H218A39 39 0 0 1 218 108H100Z','M100 54Q124 54 124 30M100 63Q133 63 133 30M100 72Q142 72 142 30M218 30V108M218 40A29 29 0 0 1 218 98',''],
    ['M87 31H198V54H270V105H122V83H87Z','M98 31V83M109 31V83M120 31V83M238 54V105M249 54V105M260 54V105','<path d="M136 31V60H198V54M136 51H198M136 42H198"/>']
  ];
  const [shape,steps,feature]=layouts[index%4];
  const shrub=(x,y,r)=>`<g transform="translate(${x} ${y}) scale(${r/16})" stroke="#72a4c4" stroke-width=".85">
    <circle r="16" fill="#e3f3f8"/>${Array.from({length:12},(_,i)=>`<path transform="rotate(${i*30})" d="M0 0Q-5-10 0-${i%2?12:16}Q5-7 0 0" fill="#d2eaf3"/>`).join('')}</g>`;
  const loungers=(x,y,angle)=>`<g transform="translate(${x} ${y}) rotate(${angle})" fill="#fff" stroke="#81a9c7" stroke-width=".9">
    ${[0,22].map(z=>`<rect x="${z}" width="15" height="35" rx="2"/><rect x="${z+2}" y="2" width="11" height="8" rx="1"/><path d="M${z+1} 14h13m-13 4h13m-13 4h13m-13 4h13m-13 4h13"/>`).join('')}</g>`;
  const east=index%2;
  return `<svg viewBox="0 0 360 136" aria-hidden="true" class="plan">
    <defs><pattern id="${id}Grid" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M0 10V0H10" fill="none" stroke="#a5c7e8" stroke-width=".55"/></pattern>
    <linearGradient id="${id}Fill" x2="0.25" y2="1"><stop stop-color="#bce9fe"/><stop offset="1" stop-color="#75c7f1"/></linearGradient></defs>
    <rect x="-250" width="860" height="136" fill="url(#${id}Grid)"/>
    <g stroke="#80abcd" stroke-width=".85" fill="none">
      <path d="M-80 26H${east?53:80}V12H309V116H38V56H-80M380 65H335V94H410M45 126H313M50 122l-8 8M311 122l-8 8M323 10V119M319 16l8-8M319 119l8-8"/>
      <path d="M20 16V128M-40 69H400M179 0V160" stroke-dasharray="6 4"/>
    </g>
    ${east? shrub(292,24,14)+shrub(312,33,9)+shrub(51,98,14)+loungers(134,22,-90) : shrub(67,42,20)+shrub(49,60,12)+shrub(292,90,18)+shrub(271,104,10)+loungers(41,79,-9)}
    <g stroke="#2d78aa" fill="none" stroke-width="1">
      <path d="${shape}" stroke-width="14" stroke="#719ec1"/><path d="${shape}" stroke-width="12" stroke="#fff"/>
      <path d="${shape}" fill="url(#${id}Fill)" stroke-width="2"/>
      <path d="${shape}" stroke-dasharray=".8 5" stroke-width="10" stroke="#4484ad" opacity=".45"/>
      <path d="${steps}" opacity=".75"/>${feature}
    </g>
  </svg>`;
}
