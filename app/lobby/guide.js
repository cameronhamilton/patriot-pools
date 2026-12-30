// Each method shares the separate display opened in the current browser profile.
(() => {
  'use strict';
  const P=globalThis.Pools;

  function methods(os){
    const mac=os==='Mac';
    const method=(id,title,content,expanded=false)=>`
      <details name="cast-${os}" ${expanded?'open':''}>
        <summary>${P.icon(id)}${title}${P.icon('down')}</summary>
        <div class="cast-instructions">${content}</div>
      </details>`;
    const google=method('cast','Google Cast',`
      <ol class="cast-steps">
        <li>Connect your computer and Google Cast TV or Chromecast to the same Wi-Fi.</li>
        <li>Choose <b>Open TV display</b>. In the new lobby tab in Chrome, select <b>⋮ → Cast, save, and share → Cast…</b></li>
        <li>Choose <b>Sources → Cast tab</b>, then select your TV. Check that only the board is visible.</li>
      </ol>
      <p class="sub">To stop, select the Cast icon by the address bar → <b>Stop casting</b>.</p>`,!mac);
    const apple=method('airplay','Apple TV · AirPlay',mac?`
      <ol class="cast-steps">
        <li>Join the same Wi-Fi as Apple TV. Choose <b>Open TV display</b> and drag the new tab into its own window.</li>
        <li>On your Mac, open <b>Control Center → Screen Mirroring</b> and choose your Apple TV.</li>
        <li>Share only the lobby window. If window sharing is unavailable, extend your display and move that window onto the TV.</li>
      </ol>
      <p class="sub">To disconnect, open <b>Screen Mirroring</b> and stop sharing.</p>`
      :`<p>Windows needs additional software to share a window with Apple TV over AirPlay. If the TV also supports Google Cast, use Chrome. Otherwise, connect your PC directly to the TV with HDMI.</p>`,mac);
    const hdmi=method('cable','HDMI cable',`
      <ol class="cast-steps">
        <li>Choose <b>Open TV display</b>. Drag the new tab into its own window and hide any private work before connecting.</li>
        <li>Connect the HDMI cable and select that input on your TV. ${mac?
          'In <b>System Settings → Displays</b>, select the TV and set <b>Use as</b> to extend the desktop.':
          'Press <b>Windows + P</b> and choose <b>Extend</b>.'}</li>
        <li>Move just the lobby window to the TV and make it full screen. Check the TV before returning to the office window.</li>
      </ol>`);
    const help=method('help','Troubleshooting',`
      <p><b>TV missing?</b> Check the input or Wi-Fi network and confirm the TV supports the selected method.${mac?' Allow Chrome access to the local network if prompted.':''}</p>
      <p><b>Wrong screen?</b> Stop sharing immediately. Choose only the lobby tab or window, or extend your desktop.</p>
      <p><b>Updates paused?</b> Reopen the board from the office dashboard in the same browser profile. “Lobby tab active” confirms the tab is open. Check the TV to confirm the connection.</p>`);
    return (mac?apple+google:google+apple)+hdmi+help;
  }

  P.castGuide=(addressControl,footer)=>{
    const platforms=['Windows','Mac'];
    const dlg=P.modal('How to cast',`
      <div class="cast-tabs" role="tablist" aria-label="Computer">
        ${platforms.map(os=>`<button role="tab" id="cast-tab-${os}" aria-controls="cast-panel-${os}">${os}</button>`).join('')}
      </div>
      ${platforms.map(os=>`<section role="tabpanel" id="cast-panel-${os}" aria-labelledby="cast-tab-${os}" hidden>
        ${methods(os)}</section>`).join('')}
      <p class="sub cast-power">${P.icon('clock')} Keep both tabs open and your computer awake.</p>
      <div>${addressControl}<p class="sub">Turn off addresses to use project labels. Assigned names stay visible.</p></div>
      <p class="cast-privacy">${P.icon('warn')}<span>Never share the office tab or your entire desktop.</span></p>`,footer);
    dlg.classList.add('cast-guide');
    const tabs=[...dlg.querySelectorAll('[role=tab]')];
    function selectTab(index){
      tabs.forEach((tab,i)=>{
        tab.setAttribute('aria-selected',i===index);
        tab.tabIndex=i===index?0:-1;
        document.getElementById(tab.getAttribute('aria-controls')).hidden=i!==index;
      });
    }
    tabs.forEach((tab,index)=>{
      tab.onclick=()=>selectTab(index);
      tab.onkeydown=ev=>{
        if(!['ArrowLeft','ArrowRight','Home','End'].includes(ev.key))return;
        ev.preventDefault();
        const next=ev.key==='Home'?0:ev.key==='End'?1:1-index;
        selectTab(next);
        tabs[next].focus();
      };
    });
    selectTab(/Macintosh|Mac OS|macOS|MacIntel/i.test(navigator.userAgentData?.platform||navigator.userAgent)?1:0);
  };
})();
