/* Overtake banner: a one-row notification that drops in at the top of the screen, over any page, without hiding it.
   It shows the team about to be passed, then the team that passes it slides up into its place (the place circle stays put).
   One at a time: later ones wait until the current one times out (4 s) or is closed with ✕.
   window.Overtake.show({place, up: {team, face}, down: {team, face}})
   The app shell (index.html) loads this and shows banners for every tab; the Teams page sends them there
   ({elf: "overtake", …}) and only shows them itself when it is opened on its own. */
(function(){
  if (window.Overtake) return;
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const CSS = `
  .ot{position:fixed;left:50%;top:calc(10px + var(--sat, env(safe-area-inset-top)));z-index:60;width:min(calc(100vw - 24px),448px);display:flex;align-items:center;border-radius:18px;overflow:hidden;
    background:#0B0B0D;border:1px solid #FFFFFF2E;box-shadow:0 18px 48px -8px #000E;transform:translate(-50%,calc(-100% - 24px));opacity:0;pointer-events:none;
    transition:transform .5s cubic-bezier(.2,.9,.25,1.05),opacity .3s ease;font-family:Inter,system-ui,sans-serif;color:#fff}
  .ot.on{transform:translate(-50%,0);opacity:1;pointer-events:auto}
  .ot.snap{transition:none}
  .ot-w{position:relative;flex:1;min-width:0;height:70px}
  .ot-b{position:absolute;inset:0;display:grid;grid-template-columns:32px auto minmax(0,1fr);align-items:center;gap:12px;padding:0 12px;background:#0B0B0D}
  .ot-f{height:46px;aspect-ratio:.66}
  .ot-f img{width:100%;height:100%;object-fit:contain;display:block}
  .ot-n{display:flex;align-items:center;gap:7px;min-width:0;font-size:19px;font-weight:800;letter-spacing:-.01em}
  .ot-n span:last-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .ot-i{flex:none;font-size:14px}
  .ot-b.up .ot-i{color:#3DDC84} .ot-b.down .ot-i{color:#FF5A4E}
  .ot-b.up{transform:translateY(105%);z-index:2}
  .ot-w.go .ot-b.up{animation:otUp .9s cubic-bezier(.65,0,.3,1) .7s forwards}
  .ot-w.go .ot-b.down{animation:otDown .9s cubic-bezier(.65,0,.3,1) .7s forwards}
  @keyframes otUp{from{transform:translateY(105%)}to{transform:none}}
  @keyframes otDown{from{transform:none;opacity:1}to{transform:translateY(105%);opacity:0}}
  .ot-p{position:absolute;left:12px;top:50%;transform:translateY(-50%);z-index:4;width:32px;height:32px;border-radius:50%;display:grid;place-items:center;font-size:16px;font-weight:800;background:#FFFFFF14;border:1.5px solid #FFFFFF2E}
  .ot-p:is(.c1,.c2,.c3){color:#1A1A1A;border-color:transparent}
  .ot-p.c1{background:#F5C542}.ot-p.c2{background:#C9CED6}.ot-p.c3{background:#CD7F32}
  .ot-x{flex:none;width:34px;height:34px;margin-right:10px;border-radius:50%;display:grid;place-items:center;background:#FFFFFF14;border:1px solid #FFFFFF22;color:#FFFFFFCC;cursor:pointer;padding:0}
  .ot-x svg{width:15px;height:15px}
  @media (prefers-reduced-motion:reduce){.ot{transition:opacity .2s}.ot-w.go .ot-b{animation-duration:.01s}}`;
  let el, q = [], busy = false, t = 0;
  function mount(){
    if (el) return el;
    const s = document.createElement("style"); s.textContent = CSS; document.head.appendChild(s);
    el = document.createElement("div"); el.className = "ot"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite");
    document.body.appendChild(el);
    el.addEventListener("click", e => { if (e.target.closest(".ot-x")) hide(true); });
    return el;
  }
  const face = s => `<div class="ot-f">${s.face ? `<img src="${esc(s.face)}" alt="">` : ""}</div>`;
  function next(){
    const o = q.shift(); if (!o){ busy = false; return; }
    busy = true; mount();
    el.setAttribute("aria-label", o.place === 1 ? `${o.up.team} takes the lead` : `${o.up.team} overtakes ${o.down.team}`);
    el.innerHTML = `<div class="ot-w"><div class="ot-b down"><span></span>${face(o.down)}<div class="ot-n"><span class="ot-i">▼</span><span>${esc(o.down.team)}</span></div></div>
      <div class="ot-b up"><span></span>${face(o.up)}<div class="ot-n"><span class="ot-i">▲</span><span>${esc(o.up.team)}</span></div></div>
      <span class="ot-p c${o.place}" aria-hidden="true">${o.place}</span></div>
      <button class="ot-x" type="button" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
    el.classList.remove("on"); void el.offsetWidth; el.classList.add("on");
    clearTimeout(t); t = setTimeout(() => hide(false), 4000);
    const w = el.querySelector(".ot-w"); requestAnimationFrame(() => requestAnimationFrame(() => w.classList.add("go")));
  }
  function hide(instant){
    clearTimeout(t); if (!el) return;
    if (instant){ el.classList.add("snap"); el.classList.remove("on"); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove("snap"))); t = setTimeout(next, 150); }
    else { el.classList.remove("on"); t = setTimeout(next, 550); }
  }
  function show(o){ if (q.length > 5) q.shift(); q.push(o); if (!busy) next(); }   // never let a backlog build up
  window.Overtake = {show};
})();
