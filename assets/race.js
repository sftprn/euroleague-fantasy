/* Teams race: the first table on the Teams page as a live race, its play history, and a full-screen view.
   window.Race:
     render(list, rows, opts)   draws / updates the race in `list` (the #lgList box)
        rows: [{n, team, face, rd, sum, live, on:[{name, pir}]}]   rd = this round, sum = season total
        opts: {mode: "round"|"total", round, title}
     pills(items)               plays rising above the bars: [{n, d, name, act}]
     history(items)             the round's plays, newest first: [{n, team, name, img, act, d, per, clock}]
     openFs() / closeFs() / isFs()
   Events back to the page (set once with Race.init): onTeam(n), onMode(mode)
   Rows keep their place in the DOM and only move (top), so places change smoothly. */
(function(){
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const fmt = v => (Math.round(v * 100) / 100).toFixed(1);
  const RH = 78;                                        // row height in the table
  let cb = {onTeam: () => {}, onMode: () => {}}, state = {rows: [], mode: "round", round: 0, title: ""}, hist = [];
  let boxView = "race", fsView = "race", fsOn = false, bFilter = "all", fFilter = "all";
  const els = {}, fsEls = {}, ranks = {}, fsRanks = {};
  const WIN = 10 * 60e3, series = {};               // each team's round points over the last 10 minutes (full screen line)
  function track(rows){
    const now = Date.now();
    rows.forEach(r => {
      const a = series[r.n] = series[r.n] || [];
      if (!a.length || a[a.length - 1].v !== r.rd) a.push({t: now, v: r.rd});
      while (a.length > 2 && a[1].t < now - WIN) a.shift();      // keep one point from before the window, so the line starts at its edge
    });
  }
  function sparkPath(n){
    const a = series[n] || [], now = Date.now(); if (!a.length) return "";
    // the last 10 minutes; until the page has watched that long, the line spans what it has seen (at least a minute)
    const first = Math.min(...Object.values(series).map(x => x[0]?.t ?? now)), win = Math.min(WIN, Math.max(60e3, now - first));
    const pts = a.map(p => ({x: Math.max(0, 100 - (now - p.t) / win * 100), v: p.v}));
    pts.push({x: 100, v: a[a.length - 1].v});
    const lo = Math.min(...pts.map(p => p.v)), hi = Math.max(...pts.map(p => p.v), lo + 1);
    const y = v => 28 - (v - lo) / (hi - lo) * 26;
    let d = `M${pts[0].x},${y(pts[0].v)}`;
    for (let i = 1; i < pts.length; i++) d += `H${pts[i].x}V${y(pts[i].v)}`;   // steps: points arrive in jumps
    return d;
  }

  const CSS = `
  .lgs .rc{position:relative}
  .lgs .rc .th{gap:6px}
  .rc-race{position:relative;transition:height .3s}
  .rc-row{position:absolute;left:0;right:0;height:${RH}px;display:grid;grid-template-columns:auto auto minmax(0,1fr) auto;grid-template-areas:"av rk nm gap" "av lane lane lane";
    align-content:center;column-gap:10px;row-gap:6px;padding:0 16px 0 12px;border-top:1px solid var(--line);isolation:isolate;cursor:pointer;
    transition:top .9s cubic-bezier(.6,0,.2,1),background .4s;-webkit-tap-highlight-color:transparent}
  .rc-row.r0{border-top:0}
  .rc-row:active{background:#1F1F23}
  .rc-row.p1{background:#FFFFFF14}.rc-row.p2{background:#FFFFFF0C}.rc-row.p3{background:#FFFFFF07}
  .rc-row::after,.rc-fr::after{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;opacity:0}
  .rc-row.fu::after,.rc-fr.fu::after{background:#3DDC8438;animation:rcflash 1.1s ease-out .9s forwards}
  .rc-row.fd::after,.rc-fr.fd::after{background:#FF4D4D38;animation:rcflash 1.1s ease-out .9s forwards}
  @keyframes rcflash{0%{opacity:0}15%{opacity:1}45%{opacity:1}100%{opacity:0}}
  .rc-face{grid-area:av;height:52px;aspect-ratio:.66;align-self:center;margin:0 5px}   /* a little room either side of the face */
  .rc-face img{width:100%;height:100%;object-fit:contain;display:block;filter:drop-shadow(0 3px 8px #000A);-webkit-user-drag:none}
  .rc-rk{grid-area:rk;align-self:center;display:grid;place-items:center;width:22px;height:22px;border-radius:50%;font-size:12px;font-weight:800;background:#FFFFFF0F;border:1px solid var(--line);transition:background .4s,color .4s}
  :is(.rc-row,.rc-fr):is(.p1,.p2,.p3) .rc-rk{color:#1A1A1A;border-color:transparent}
  :is(.rc-row,.rc-fr).p1 .rc-rk{background:#F5C542} :is(.rc-row,.rc-fr).p2 .rc-rk{background:#C9CED6} :is(.rc-row,.rc-fr).p3 .rc-rk{background:#CD7F32}
  .rc-nm{grid-area:nm;align-self:center;display:flex;align-items:center;gap:6px;font-weight:700;font-size:15.5px;min-width:0}
  .rc-nm span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .rc-nm i{display:none;flex:none;width:7px;height:7px;border-radius:50%;background:var(--win);box-shadow:0 0 6px #3DDC8499}
  .rc-nm.on i{display:block}
  .rc-gap{grid-area:gap;align-self:center;text-align:right;font-size:14px;font-weight:700;color:#C9C9CF;white-space:nowrap}
  .rc-row.p1 .rc-gap,.rc-fr.p1 .rc-gap{color:var(--orange)}
  .rc-lane{grid-area:lane;position:relative;height:22px;border-radius:7px;background:#FFFFFF0D}
  .rc-fill{position:absolute;inset:0 auto 0 0;border-radius:inherit;display:flex;align-items:center;justify-content:flex-end;padding-right:7px;min-width:4.8em;
    font-size:13px;font-weight:800;color:#0B0B0D;font-variant-numeric:tabular-nums;transition:width .9s cubic-bezier(.6,0,.2,1)}
  .rc-pop{position:absolute;bottom:calc(100% + 2px);display:inline-flex;align-items:baseline;gap:5px;white-space:nowrap;padding:3px 9px 4px;border-radius:999px;background:#0B0B0D;
    border:1px solid #FFFFFF2E;font-size:12px;pointer-events:none;transform:translateX(-50%);animation:rcrise 2.4s cubic-bezier(.2,.7,.2,1) forwards;z-index:3}
  .rc-pop b{font-weight:800;font-size:13.5px} .rc-pop .up{color:var(--win)} .rc-pop .dn{color:var(--loss)} .rc-pop .pn{font-weight:700} .rc-pop .act{color:#FFFFFF99}
  @keyframes rcrise{0%{opacity:0;transform:translate(-50%,8px) scale(.85)}12%{opacity:1;transform:translate(-50%,0) scale(1.04)}20%{transform:translate(-50%,0) scale(1)}75%{opacity:1;transform:translate(-50%,-3px)}100%{opacity:0;transform:translate(-50%,-10px)}}
  /* plays (in the table box and in full screen) */
  .rc-filters{display:flex;gap:6px;padding:10px 12px;overflow-x:auto;scrollbar-width:none;border-bottom:1px solid var(--line)}
  .rc-filters::-webkit-scrollbar{display:none}
  .rc-filters button{flex:none;display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px;border-radius:10px;border:1px solid #FFFFFF22;background:#00000059;font:700 13px/1 Inter,system-ui,sans-serif;color:#FFFFFFB3;white-space:nowrap;cursor:pointer}
  .rc-filters button.on{background:#FFFFFF24;color:#fff}
  .rc-hlist{max-height:${RH * 6}px;overflow-y:auto;overscroll-behavior:contain}
  .rc-ev{display:grid;grid-template-columns:auto minmax(0,1fr) auto;grid-template-areas:"av pl d" "av act act";column-gap:12px;row-gap:2px;align-items:center;padding:10px 16px 10px 12px;border-top:1px solid var(--line)}
  .rc-ev:first-child{border-top:0}
  .rc-ev .pic{grid-area:av;align-self:end;margin-bottom:-10px;width:64px;height:54px;position:relative;overflow:hidden;flex:none}
  .rc-ev .pic img{position:absolute;top:0;left:50%;height:215%;width:auto;max-width:none;transform:translateX(-50%)}   /* like the player sheet: head and shoulders */
  .rc-ev .pl{grid-area:pl;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .rc-ev .pl small{font-weight:500;color:var(--muted);font-size:12px;margin-left:6px}
  .rc-ev .act{grid-area:act;font-size:13px;color:#FFFFFFB3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .rc-ev .act em{font-style:normal;color:var(--dim);margin-right:6px}
  .rc-ev .d{grid-area:d;text-align:right;font-weight:800;font-size:16px}
  .rc-ev .d.up{color:var(--win)} .rc-ev .d.dn{color:var(--loss)}
  .rc-empty{padding:28px 16px;color:var(--muted);text-align:center;font-size:14px}
  /* full screen */
  #fsWrap{position:fixed;inset:0;z-index:30;display:none;flex-direction:column;background:#000;isolation:isolate;--cir:clamp(34px,3.2vw,52px);--frh:80px}
  #fsWrap.open{display:flex}
  #fsWrap::before{content:"";position:absolute;left:0;right:0;top:0;height:max(300px,42vh);z-index:-1;opacity:.5;pointer-events:none;
    background-image:linear-gradient(180deg,#00000026 0%,#0000008C 47%,#000000E6 77%,#000 100%),url("assets/bg.jpg");background-size:100% 100%,max(100vw,520px) auto;background-position:center top,center -30px;background-repeat:no-repeat}
  .fs-top{position:relative;display:flex;align-items:center;gap:10px;padding:calc(12px + var(--sat, env(safe-area-inset-top))) 3vw 12px}
  .fs-top img{width:32px;height:32px;flex:none}
  .fs-top h2{flex:1 1 0;min-width:0;font-size:20px;font-weight:800;letter-spacing:.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .fs-acts{display:flex;gap:8px;flex:none}
  .fs-acts .hd-btn{height:36px;padding:0 14px}
  .fs-ib.fs-more{display:none}
  .fs-top.tight .fs-ib.fs-more{display:grid}
  .fs-top.tight .fs-acts{display:none;position:absolute;right:calc(3vw + 52px);top:calc(100% - 4px);z-index:5;flex-direction:column;padding:6px;border-radius:14px;background:#0B0B0DF2;border:1px solid #FFFFFF22;box-shadow:0 16px 40px #000C}
  .fs-top.tight.open .fs-acts{display:flex}
  .fs-ib{flex:none;width:44px;height:44px;border-radius:16px;border:1px solid #FFFFFF22;background:#00000080;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);display:grid;place-items:center;color:#fff;cursor:pointer;padding:0}
  .fs-ib:active{background:#FFFFFF24}
  .fs-stage{position:relative;flex:1;min-height:0;border-top:1px solid #FFFFFF1F;margin-bottom:var(--sab, env(safe-area-inset-bottom))}
  .fs-race{position:absolute;inset:0}
  .rc-fr{position:absolute;left:0;right:0;height:var(--frh);display:grid;grid-template-columns:var(--cir) auto minmax(0,22vw) minmax(0,1fr) 9vw 7vw;grid-template-areas:"rk av nm lane spark gap";
    column-gap:1.4vw;align-items:center;padding:0 3vw;border-bottom:1px solid #FFFFFF1F;isolation:isolate;transition:top .9s cubic-bezier(.6,0,.2,1),background .4s}
  .rc-fr.p1{background:#FFFFFF12}.rc-fr.p2{background:#FFFFFF0C}.rc-fr.p3{background:#FFFFFF07}
  .rc-fr .rc-rk{width:var(--cir);height:var(--cir);font-size:calc(var(--cir)*.42)}
  .rc-fr .rc-face{height:calc(var(--frh)*.8)}
  .rc-fr .ftx{grid-area:nm;display:flex;flex-direction:column;min-width:0}
  .rc-fr .rc-nm{font-weight:800;font-size:calc(var(--frh)*.26);gap:.3em;align-self:flex-start;max-width:100%}
  .rc-fr .rc-nm i{width:.32em;height:.32em}
  .rc-fr .foc{margin-top:.3em;font-size:calc(var(--frh)*.14);color:#FFFFFFCC;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .rc-fr .foc span{margin-right:.9em} .rc-fr .foc i{display:inline-block;width:.5em;height:.5em;border-radius:50%;background:var(--win);margin-right:.35em;vertical-align:.1em} .rc-fr .foc em{font-style:normal;color:#FFFFFF8C;margin-left:.25em}
  .rc-fr .rc-lane{height:calc(var(--frh)*.5);border-radius:calc(var(--frh)*.16)}
  .rc-fr .rc-fill{font-size:calc(var(--frh)*.3);padding-right:.5em;min-width:4.6em}
  .rc-fr .rc-pop{font-size:calc(var(--frh)*.17)} .rc-fr .rc-pop b{font-size:1.2em}
  .rc-fr .rc-gap{font-size:calc(var(--frh)*.22);color:#FFFFFF8C}
  .rc-spark{grid-area:spark}
  .rc-spark svg{width:100%;height:calc(var(--frh)*.45);overflow:visible;display:block}
  .fs-hist{position:absolute;inset:0;display:flex;flex-direction:column}
  .fs-hist[hidden],.fs-race[hidden]{display:none}
  .fs-hist .rc-filters{padding:12px 3vw}
  .fs-list{flex:1;overflow-y:auto;overscroll-behavior:contain}
  .fs-list .rc-ev{padding:12px 3vw;font-size:clamp(14px,1.1vw,20px)}
  .fs-list .rc-ev .pic{width:clamp(64px,5vw,88px);height:calc(clamp(64px,5vw,88px)*.843);margin-bottom:-12px}
  @media (max-width:700px){
    .rc-fr{grid-template-columns:auto auto minmax(0,1fr) auto;grid-template-areas:"av rk nm gap" "av lane lane lane";align-content:center;row-gap:8px;column-gap:10px;padding:0 4vw}
    .rc-fr .rc-rk{width:24px;height:24px;font-size:12px}
    .rc-fr .rc-face{height:calc(var(--frh)*.7)}
    .rc-fr .rc-nm{font-size:16px} .rc-fr .foc{display:none} .rc-spark{display:none}
    .rc-fr .rc-lane{height:22px;border-radius:7px} .rc-fr .rc-fill{font-size:13px} .rc-fr .rc-gap{font-size:14px} .rc-fr .rc-pop{font-size:12px}
    .fs-top{padding:calc(12px + var(--sat, env(safe-area-inset-top))) 4vw 12px}
  }
  @media (prefers-reduced-motion:reduce){.rc-row,.rc-fr,.rc-fill{transition:none}.rc-pop{animation-duration:.01s}}`;

  const EXP = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg>';
  const COL = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14h6v6M20 10h-6V4M10 14l-7 7M14 10l7-7"/></svg>';
  const MORE = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>';
  window.RACE_EXPAND_ICON = EXP;

  function injectCSS(){ if (document.getElementById("raceCss")) return; const s = document.createElement("style"); s.id = "raceCss"; s.textContent = CSS; document.head.appendChild(s); }
  const faceHTML = r => `<div class="rc-face">${r.face ? `<img src="${esc(r.face)}" alt="" draggable="false">` : ""}</div>`;
  const modeLabel = () => state.mode === "round" ? "Show Total" : `Show Round${state.round ? " " + state.round : ""}`;
  const val = r => state.mode === "round" ? r.rd : r.sum;
  const scale = sorted => {                      // round: bars from 0; total: zoomed in on the gaps
    const lead = val(sorted[0]), mn = Math.min(...sorted.map(val));
    const lo = state.mode === "round" ? Math.min(0, mn) : mn - Math.max(5, (lead - mn) * .35);
    return v => lead <= lo ? 100 : Math.max(0, (v - lo) / (lead - lo) * 100);
  };
  const flash = (el, moved) => { if (!moved) return; el.classList.remove("fu", "fd"); void el.offsetWidth; el.classList.add(moved > 0 ? "fu" : "fd"); clearTimeout(el._ft); el._ft = setTimeout(() => el.classList.remove("fu", "fd"), 2100); };

  /* ── the table box ── */
  function skeleton(list){
    list._html = null;                             // the page's setHTML cache: this list is written here now
    list.innerHTML = `<div class="list tbl rc"><div class="th"><span class="lt" id="rcHdr"></span><button class="hd-btn" type="button" id="rcMode"></button><button class="hd-btn" type="button" id="rcView">Show History</button></div>
      <div class="rc-race" id="rcRace" style="height:${RH * 6}px"></div>
      <div id="rcHist" hidden><div class="rc-filters" id="rcFil"></div><div class="rc-hlist" id="rcList"></div></div></div>`;
    list._race = true;
    for (const k in els) delete els[k];
    for (const k in ranks) delete ranks[k];
    list.querySelector("#rcMode").onclick = e => { e.stopPropagation(); cb.onMode(state.mode === "round" ? "total" : "round"); };
    list.querySelector("#rcView").onclick = e => { e.stopPropagation(); boxView = boxView === "race" ? "hist" : "race"; drawBox(); };
    list.querySelector("#rcFil").onclick = e => { const b = e.target.closest("[data-f]"); if (!b) return; e.stopPropagation(); bFilter = b.dataset.f; drawHist("rcFil", "rcList", bFilter); };
  }
  function drawBox(){
    const race = document.getElementById("rcRace"), h = document.getElementById("rcHist"); if (!race) return;
    race.hidden = boxView !== "race"; h.hidden = boxView !== "hist";
    document.getElementById("rcView").textContent = boxView === "race" ? "Show History" : "Show Points";
    document.getElementById("rcMode").textContent = modeLabel();
    const live = state.rows.some(r => r.live);
    document.getElementById("rcHdr").innerHTML = `${live ? '<i class="live-dot"></i> ' : ""}${boxView === "hist" ? "Plays" : state.mode === "round" ? `Round${state.round ? " " + state.round : ""}` : "Total"}`;
    if (boxView === "hist") drawHist("rcFil", "rcList", bFilter);
  }
  function render(list, rows, opts){
    injectCSS();
    state = {...state, ...opts, rows};
    track(rows);
    if (!list._race || !list.querySelector("#rcRace")) skeleton(list);
    const race = list.querySelector("#rcRace");
    const sorted = [...rows].sort((a, b) => val(b) - val(a) || b.sum - a.sum), w = scale(sorted), lead = val(sorted[0]);
    sorted.forEach((r, i) => {
      let el = els[r.n];
      if (!el){
        el = els[r.n] = document.createElement("div"); el.className = "rc-row"; el.dataset.team = r.n; el.setAttribute("role", "button"); el.tabIndex = 0;
        el.innerHTML = `${faceHTML(r)}<span class="rc-rk"></span><div class="rc-nm"><span></span><i title="Players on court"></i></div><div class="rc-gap"></div><div class="rc-lane"><div class="rc-fill"></div></div>`;
        race.appendChild(el);
      }
      const was = ranks[r.n]; ranks[r.n] = i;
      flash(el, was == null ? 0 : was - i);
      el.style.top = i * RH + "px";
      el.className = `rc-row${i === 0 ? " r0 p1" : i === 1 ? " p2" : i === 2 ? " p3" : ""}${el.classList.contains("fu") ? " fu" : ""}${el.classList.contains("fd") ? " fd" : ""}`;
      el.querySelector(".rc-rk").textContent = i + 1;
      const nm = el.querySelector(".rc-nm"); nm.classList.toggle("on", r.on.length > 0); nm.querySelector("span").textContent = r.team;
      el.setAttribute("aria-label", `${i + 1}. ${r.team}, ${fmt(val(r))}`);
      const f = el.querySelector(".rc-fill"); f.style.width = w(val(r)) + "%"; f.textContent = fmt(val(r));
      f.style.background = `linear-gradient(90deg,${r.color}55,${r.color}CC)`;
      el._w = w(val(r));
      el.querySelector(".rc-gap").textContent = i === 0 ? "Leader" : "−" + fmt(lead - val(r));
    });
    drawBox();
    if (fsOn) renderFs();
  }

  /* ── plays rising above the bars ── */
  function popIn(el, p){
    if (!el) return;
    const lane = el.querySelector(".rc-lane"), s = document.createElement("div");
    s.className = "rc-pop";
    s.innerHTML = `<b class="${p.d > 0 ? "up" : "dn"}">${p.d > 0 ? "+" : ""}${fmt(p.d).replace(/\.0$/, "")}</b><span class="pn">${esc(p.name)}</span>${p.act ? `<span class="act">${esc(p.act)}</span>` : ""}`;
    lane.appendChild(s);
    const lw = lane.clientWidth, pw = s.offsetWidth, x = Math.min(Math.max(lw * (el._w || 0) / 100, pw / 2), lw - pw / 2);
    s.style.left = x + "px";
    el.style.zIndex = 2; clearTimeout(el._zt); el._zt = setTimeout(() => el.style.zIndex = "", 2500);
    setTimeout(() => s.remove(), 2500);
  }
  function pills(items){
    items.forEach((p, k) => setTimeout(() => { popIn(els[p.n], p); if (fsOn && fsView === "race") popIn(fsEls[p.n], p); }, k * 700));
  }

  /* ── the round's plays ── */
  function evHTML(e){
    return `<div class="rc-ev"><div class="pic">${e.img ? `<img src="${esc(e.img)}" alt="" loading="lazy" onerror="this.remove()">` : ""}</div>
      <div class="pl">${esc(e.name)}<small>${esc(e.team)}</small></div>
      <div class="act"><em>${esc(e.per)}${e.clock ? " " + esc(e.clock) : ""}</em>${esc(e.act)}</div>
      <div class="d ${e.d > 0 ? "up" : "dn"}">${e.d > 0 ? "+" : ""}${e.d}</div></div>`;
  }
  function drawHist(filId, listId, f){
    const fil = document.getElementById(filId), list = document.getElementById(listId); if (!fil || !list) return;
    const chips = `<button data-f="all" class="${f === "all" ? "on" : ""}">All teams</button>` + state.rows.map(r => `<button data-f="${esc(r.n)}" class="${f === r.n ? "on" : ""}">${esc(r.team)}</button>`).join("");
    if (fil._html !== chips){ fil.innerHTML = chips; fil._html = chips; }
    const rows = hist.filter(e => f === "all" || e.n === f).slice(0, 300);
    const html = rows.length ? rows.map(evHTML).join("") : `<div class="rc-empty">No plays yet this round.</div>`;
    if (list._html !== html){ list.innerHTML = html; list._html = html; }
  }
  function history(items){
    hist = items;
    if (boxView === "hist") drawHist("rcFil", "rcList", bFilter);
    if (fsOn && fsView === "hist") drawHist("fsFil", "fsList", fFilter);
  }

  /* ── full screen ── */
  function buildFs(){
    let w = document.getElementById("fsWrap"); if (w) return w;
    w = document.createElement("div"); w.id = "fsWrap"; w.setAttribute("role", "dialog"); w.setAttribute("aria-label", "Full-screen race");
    w.innerHTML = `<div class="fs-top"><img src="assets/euroleague.svg" alt="EuroLeague"><h2 id="fsTitle"></h2>
        <div class="fs-acts"><button class="hd-btn" type="button" id="fsMode"></button><button class="hd-btn" type="button" id="fsView">Show History</button></div>
        <button class="fs-ib fs-more" type="button" id="fsMore" aria-label="More" aria-expanded="false">${MORE}</button>
        <button class="fs-ib" type="button" id="fsClose" aria-label="Exit full screen" title="Exit full screen">${COL}</button></div>
      <div class="fs-stage"><div class="fs-race" id="fsRace"></div><div class="fs-hist" id="fsHist" hidden><div class="rc-filters" id="fsFil"></div><div class="fs-list" id="fsList"></div></div></div>`;
    document.body.appendChild(w);
    const top = w.querySelector(".fs-top");
    w.querySelector("#fsClose").onclick = closeFs;
    w.querySelector("#fsMode").onclick = () => { top.classList.remove("open"); cb.onMode(state.mode === "round" ? "total" : "round"); };
    w.querySelector("#fsView").onclick = () => { top.classList.remove("open"); fsView = fsView === "race" ? "hist" : "race"; renderFs(); };
    w.querySelector("#fsMore").onclick = e => { e.stopPropagation(); const o = top.classList.toggle("open"); w.querySelector("#fsMore").setAttribute("aria-expanded", o); };
    w.addEventListener("click", e => { if (top.classList.contains("open") && !e.target.closest(".fs-acts,#fsMore")) top.classList.remove("open"); });
    w.querySelector("#fsFil").onclick = e => { const b = e.target.closest("[data-f]"); if (!b) return; fFilter = b.dataset.f; drawHist("fsFil", "fsList", fFilter); };
    addEventListener("resize", () => { if (fsOn){ renderFs(true); fit(); } });
    addEventListener("keydown", e => { if (e.key === "Escape" && fsOn) closeFs(); });
    return w;
  }
  function fit(){                                   // the two buttons sit left of exit when they fit, else they go into a ⋮ menu
    const top = document.querySelector("#fsWrap .fs-top"); if (!top) return;
    top.classList.remove("tight", "open");
    const h = top.querySelector("h2");
    if (h.scrollWidth > h.clientWidth + 1 || h.clientWidth < 60) top.classList.add("tight");
  }
  function renderFs(noFlash){
    const w = buildFs(), rows = state.rows; if (!rows.length) return;
    w.querySelector("#fsTitle").textContent = state.title || "Teams";
    w.querySelector("#fsMode").textContent = modeLabel();
    w.querySelector("#fsView").textContent = fsView === "race" ? "Show History" : "Show Points";
    w.querySelector("#fsRace").hidden = fsView !== "race"; w.querySelector("#fsHist").hidden = fsView !== "hist";
    if (fsView === "hist"){ drawHist("fsFil", "fsList", fFilter); return; }
    const race = w.querySelector("#fsRace"), h = race.clientHeight / rows.length || 80;
    w.style.setProperty("--frh", Math.min(h, 130) + "px");
    const sorted = [...rows].sort((a, b) => val(b) - val(a) || b.sum - a.sum), sc = scale(sorted), lead = val(sorted[0]);
    sorted.forEach((r, i) => {
      let el = fsEls[r.n];
      if (!el){
        el = fsEls[r.n] = document.createElement("div"); el.className = "rc-fr";   // full screen: rows are for watching, tapping does nothing
        el.innerHTML = `<span class="rc-rk"></span>${faceHTML(r)}<div class="ftx"><div class="rc-nm"><span></span><i></i></div><div class="foc"></div></div><div class="rc-lane"><div class="rc-fill"></div></div><div class="rc-spark" title="Last 10 minutes"><svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><path fill="none" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg></div><div class="rc-gap"></div>`;
        race.appendChild(el);
      }
      const was = fsRanks[r.n]; fsRanks[r.n] = i;
      if (!noFlash) flash(el, was == null ? 0 : was - i);
      el.style.top = i * h + "px"; el.style.height = h + "px";
      el.classList.toggle("p1", i === 0); el.classList.toggle("p2", i === 1); el.classList.toggle("p3", i === 2);
      el.querySelector(".rc-rk").textContent = i + 1;
      const nm = el.querySelector(".rc-nm"); nm.classList.toggle("on", r.on.length > 0); nm.querySelector("span").textContent = r.team;
      el.querySelector(".foc").innerHTML = r.on.map(p => `<span><i></i>${esc(p.name)}<em>(${fmt(p.pir).replace(/\.0$/, "")})</em></span>`).join("");
      const f = el.querySelector(".rc-fill"); f.style.width = sc(val(r)) + "%"; f.textContent = fmt(val(r));
      f.style.background = `linear-gradient(90deg,${r.color}55,${r.color}CC)`;
      el._w = sc(val(r));
      const sp = el.querySelector(".rc-spark path"); sp.setAttribute("stroke", r.color); sp.setAttribute("d", sparkPath(r.n));
      el.querySelector(".rc-gap").textContent = i === 0 ? "Leader" : "−" + fmt(lead - val(r));
    });
  }
  function openFs(){
    buildFs(); fsOn = true;
    document.getElementById("fsWrap").classList.add("open");
    for (const k in fsRanks) delete fsRanks[k];
    renderFs(true); fit();
    try{ document.documentElement.requestFullscreen?.()?.catch?.(() => {}); }catch{}
  }
  function closeFs(){
    fsOn = false;
    document.getElementById("fsWrap")?.classList.remove("open");
    try{ if (document.fullscreenElement) document.exitFullscreen(); }catch{}
  }

  window.Race = {init: o => { cb = {...cb, ...o}; }, render, pills, history, openFs, closeFs, isFs: () => fsOn,
                 reset: () => { for (const k in els) delete els[k]; for (const k in ranks) delete ranks[k]; }};
})();
