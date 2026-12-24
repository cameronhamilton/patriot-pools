/* Small isometric diagrams for the public milestones. */
(() => {
  const plan=`<path fill="#acc7df" d="M12 40 64 14l44 21v6L56 68 12 46Z"/>
    <path fill="#e2f2ff" d="M12 40 64 13l44 21-52 28Z"/>
    <path d="m24 40 39-20 32 15-39 20zM38 47l18-10 12 6m-5-23 6 3-39 20" fill="none" stroke="#87b3d5"/>
    <path d="M44 36 69 24l16 8-25 13Z" fill="#65d4e5"/>
    <path d="M70 29 50 39m24-8L54 41" stroke="#e0ffff"/>
    <path d="M16 33 56 12l6 3-40 21-10 1Z" fill="#fcbd58"/><path d="M15 33 23 36l-11 1Z" fill="#214777"/>
    <path fill="#fff" d="M77 43a13 13 0 1 0 26 0 13 13 0 1 0-26 0"/>
    <path stroke="#149abe" stroke-width="4" fill="none" stroke-linecap="round" d="m84 43 4 4 8-9"/>`;
  const deck=`<path fill="#afcfdf" d="m5 40 63-31 47 23v7L52 71 5 47Z"/>
    <path fill="#deecf4" d="m5 40 63-31 47 23-63 32Z"/>
    <path d="m15 35 47 24m-36-29 47 23m-34-30 46 24M54 16l46 24M16 46l62-32M29 52l62-32M42 59l62-32" stroke="#b1cedf" fill="none" stroke-width=".85"/>`;
  const shell=`<path fill="#5686ae" d="M23 40 68 18l29 14-45 23Z"/><path fill="#2a5785" d="M68 18v13L36 46l-13-6Z"/><path fill="#98bfd8" d="m36 46 32-15 16 8-32 16Z"/>`;
  const sunshade=`<path stroke="#385a76" stroke-width="2" d="M25 33V13"/>
    <path fill="#fdf9ee" d="m6 20 19-12 19 12-19 6Z"/><path fill="#d43749" d="M6 20 25 8l-9 15Zm19-12 9 15-9 3Zm0 0 19 12-6 2Z"/>
    <path fill="#168372" d="M95 25q-12-9-12-13 8 0 12 8-3-11 1-16 6 6 3 16 7-10 12-8-4 9-16 13Z"/>`;
  const water=`<path d="M26 42 68 21l26 13-42 21Z" fill="#1eadd5"/><path fill="#5cd9e8" d="M36 46 68 30l16 9-32 16Z"/>
    <path d="m40 42 10-5m-3 11 14-7m10-4 6-3m-15 1 10-5" fill="none" stroke="#d3feff" stroke-width="1.7" stroke-linecap="round"/>
    <path d="M72 49v-9a3 3 0 0 1 6 0v6m2-1v-9a3 3 0 0 1 6 0v6m-8 4 8-4m-8-1 8-4" stroke="#1a4a71" stroke-width="1.8" fill="none"/>`;
  const art={
    planning:plan,
    dig:`<path fill="#c78b49" d="m5 40 63-31 47 23v9L52 72 5 49Z"/><path fill="#f5ce8a" d="m5 40 63-31 47 23-63 32Z"/>
      <path fill="#925636" d="M23 40 68 18l29 14-45 23Z"/><path fill="#603e36" d="M68 18v13L36 46l-13-6Z"/><path fill="#d19a5f" d="m36 46 32-15 16 8-32 16Z"/>
      <path d="M25 29 43 19l15 8-18 10-18-6Z" fill="#26446c"/><path d="M23 25v-8L39 9l14 6v8l-16 9Z" fill="#f6a324"/><path d="M24 19V7l9-4 10 5v12l-9 4Z" fill="#fcbb3e"/><path d="M27 17V9l6 3v8Zm9-5 5-3v9l-5 2Z" fill="#27527b"/>
      <path d="m43 17 17-9 8 20" fill="none" stroke="#f8b735" stroke-width="5"/><path d="m65 25 9 4-13 5Z" fill="#234263"/>`,
    structure:deck+shell+`<path d="M23 32 68 10l29 14-45 23Z M23 36 68 14l29 14-45 23Z M23 40V29m45-11V7m29 25V20m-45 35V43M35 35V23m13 4V17m32 7V13m-13 34V36m15 3V28" fill="none" stroke="#234977" stroke-width="1.4"/>`,
    finishes:deck+shell+`<path d="M26 42 68 21l26 13" stroke="#1caed0" stroke-width="5" fill="none"/><path d="M60 21v5m-7-1v5m-7-1v5m-7-1v5m-7-1v5m43-21v6m7-2v5m7-1v5" stroke="#d5fffe" stroke-width="1.3"/>
      <path d="m12 27 18-9 12 6v6l-18 9-12-6z" fill="#5987ab"/><path d="m12 27 18-9 12 6-18 9z" fill="#9fe2fc"/>
      <path d="m12 30 12 6 18-9" stroke="#fff" fill="none"/>`,
    startup:deck+shell+water+sunshade
  };
  Pools.stageArt=id=>`<svg viewBox="0 0 120 76" aria-hidden="true" class="stage-art">${Object.hasOwn(art,id)?art[id]:deck+shell+water}</svg>`;
})();
