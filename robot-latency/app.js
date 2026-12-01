/* Results site. Plain JS + SVG, no dependencies; works from file:// and GitHub Pages. */
(function () {
  "use strict";
  const D = window.DATA;
  const NS = "http://www.w3.org/2000/svg";
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const cssv = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const fmt = (x, d = 1) => (x == null || isNaN(x) ? "–" : Number(x).toFixed(d));

  function svgEl(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs || {}) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function h(tag, attrs, html) {
    const e = document.createElement(tag);
    for (const k in attrs || {}) e.setAttribute(k, attrs[k]);
    if (html != null) e.innerHTML = html;
    return e;
  }
  const scale = (d0, d1, r0, r1) => (v) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);

  // ---------- tooltip ----------
  function tipFor(container) {
    let t = $(".tip", container);
    if (!t) { t = h("div", { class: "tip" }); container.appendChild(t); }
    return {
      show(evt, html) {
        t.innerHTML = html; t.style.display = "block";
        const r = container.getBoundingClientRect();
        let x = evt.clientX - r.left + 14, y = evt.clientY - r.top + 12;
        const w = t.offsetWidth, hh = t.offsetHeight;
        if (x + w > r.width) x = evt.clientX - r.left - w - 14;
        if (y + hh > r.height) y = Math.max(0, evt.clientY - r.top - hh - 10);
        t.style.left = x + "px"; t.style.top = y + "px";
      },
      hide() { t.style.display = "none"; },
    };
  }

  // ---------- tabs ----------
  const rendered = {};
  const renderers = {};
  // Four tabs; each shows one or more sections. Old links (#gpu, #thor, ...) open the
  // tab that holds that section and scroll to it.
  const GROUPS = { overview: ["overview", "methods"], rooms: ["rooms"], delay: ["latency", "replays", "thor"], chips: ["tpu", "gpu"], agents: ["agentic"] };
  const HOME = "overview";
  function groupOf(id) { for (const g in GROUPS) if (g === id || GROUPS[g].includes(id)) return g; return null; }
  function showTab(id) {
    let g = groupOf(id), target = null;
    if (!g && id) {
      // the id of something inside a section (an experiment card): open its tab and scroll to it
      const el = document.getElementById(id);
      const sec = el && el.closest("section.tab");
      if (sec) { g = groupOf(sec.id); target = el; }
    }
    if (!g) { g = HOME; id = HOME; }
    const ids = GROUPS[g];
    $$("nav.tabs button[data-tab]").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === g ? "true" : "false"));
    $$("section.tab").forEach((s) => s.classList.toggle("active", ids.includes(s.id)));
    ids.forEach((k) => { if (renderers[k] && !rendered[k]) { renderers[k](); rendered[k] = true; } });
    $$("video").forEach((v) => { if (!v.closest("section.tab.active")) v.pause(); });
    if (!target && id !== g && id !== ids[0] && $("#" + id)) target = $("#" + id);
    if (target) target.scrollIntoView(); else window.scrollTo(0, 0);
  }
  function rerenderAll() {
    for (const k in rendered) rendered[k] = false;
    showTab((location.hash || "#" + HOME).slice(1));
  }
  $$("nav.tabs button[data-tab]").forEach((b) =>
    b.addEventListener("click", () => { history.replaceState(null, "", "#" + b.dataset.tab); showTab(b.dataset.tab); })
  );
  window.addEventListener("hashchange", () => showTab(location.hash.slice(1)));
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[data-goto]");
    if (a) { e.preventDefault(); history.replaceState(null, "", "#" + a.dataset.goto); showTab(a.dataset.goto); }
  });
  // ---------- video speed ----------
  // <div class="seg speed" data-for="CSS selector of the videos"> with <button data-rate>.
  function setRate(seg, rate) {
    $$("button[data-rate]", seg).forEach((x) => x.setAttribute("aria-pressed", String(Number(x.dataset.rate) === rate)));
    $$(seg.dataset.for).forEach((v) => { v.defaultPlaybackRate = rate; v.playbackRate = rate; });
  }
  function segRate(seg) { const b = $("button[aria-pressed='true']", seg); return b ? Number(b.dataset.rate) : 1; }
  document.addEventListener("click", (e) => {
    const b = e.target.closest(".seg.speed button[data-rate]");
    if (b) setRate(b.closest(".seg.speed"), Number(b.dataset.rate));
  });
  // a video keeps the chosen speed when it loads, or when it is created after the buttons
  document.addEventListener("loadedmetadata", (e) => {
    const v = e.target;
    if (!(v instanceof HTMLVideoElement)) return;
    $$(".seg.speed").forEach((seg) => { if (v.matches(seg.dataset.for)) { const r = segRate(seg); v.defaultPlaybackRate = r; v.playbackRate = r; } });
  }, true);
  $$(".seg.speed").forEach((seg) => setRate(seg, segRate(seg)));

  const themeBtn = $("#theme");
  if (themeBtn) themeBtn.addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme");
    const dark = cur ? cur === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.setAttribute("data-theme", dark ? "light" : "dark");
    rerenderAll();
  });

  // ---------- colors ----------
  const SERIES_COLOR = { paper: "--s-ref", thor_jax: "--s-orange", thor_fp8: "--s-blue", thor_fp16: "--s-purple", thor_fp4: "--s-red" };
  const FAM_COLOR = { tpu: "--fam-tpu", gpu: "--fam-gpu", edge: "--fam-edge" };
  const FAM_NAME = { tpu: "TPU", gpu: "GPU", edge: "Edge (Jetson Thor)" };

  // ======================================================================
  // Latency vs success
  // ======================================================================
  const curveState = { on: {}, device: "thor_jax" };
  function pointAt(seriesId, ms) {
    const s = D.curve.series.find((x) => x.id === seriesId);
    return s ? s.points.find((p) => p.ms === ms) : null;
  }
  function renderCurve() {
    const box = $("#curve-chart");
    box.innerHTML = "";
    const tip = tipFor(box);
    const W = 660, H = 380, m = { l: 46, r: 150, t: 16, b: 46 };
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Task success versus delay" }, box);
    const x = scale(0, 250, m.l, W - m.r), y = scale(0, 100, H - m.b, m.t);
    // grid
    for (let v = 0; v <= 100; v += 20) {
      svgEl("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: "gridline" }, svg);
      svgEl("text", { x: m.l - 8, y: y(v) + 4, "text-anchor": "end" }, svg).textContent = v + "%";
    }
    for (let v = 0; v <= 250; v += 50) {
      svgEl("line", { x1: x(v), x2: x(v), y1: m.t, y2: H - m.b, class: "gridline" }, svg);
      svgEl("text", { x: x(v), y: H - m.b + 16, "text-anchor": "middle" }, svg).textContent = v + " ms";
      svgEl("text", { x: x(v), y: H - m.b + 30, "text-anchor": "middle", style: "font-size:10px;fill:" + cssv("--text-muted") }, svg).textContent = v / 50 + (v === 50 ? " step" : " steps");
    }
    svgEl("text", { x: m.l, y: H - 2, style: "font-size:11px" }, svg).textContent = "Delay before each new action chunk (ms), and the 50 ms control steps the arm waits";

    // device marker
    const dev = D.devices.find((d) => d.id === curveState.device);
    if (dev) {
      const col = cssv(FAM_COLOR[dev.family]);
      const sx = x(Math.min(dev.ms, 250)), tx = x(dev.steps * 50);
      svgEl("rect", { x: Math.min(sx, tx), y: m.t, width: Math.abs(tx - sx) || 1, height: H - m.b - m.t, fill: col, opacity: 0.08 }, svg);
      svgEl("line", { x1: sx, x2: sx, y1: m.t, y2: H - m.b, stroke: col, "stroke-width": 1.5 }, svg);
      svgEl("line", { x1: tx, x2: tx, y1: m.t, y2: H - m.b, stroke: col, "stroke-width": 1, opacity: 0.8 }, svg);
      const lbl = svgEl("text", { x: sx + 4, y: m.t + 11, style: "font-size:11px;fill:" + cssv("--text-primary") }, svg);
      lbl.textContent = `${dev.label}: ${fmt(dev.ms)} ms`;
      if (sx + 4 + lbl.getComputedTextLength() > W - m.r) { lbl.setAttribute("x", sx - 4); lbl.setAttribute("text-anchor", "end"); }
    }

    // series
    const offs = { paper: -5, thor_jax: 0, thor_fp8: 5, thor_fp16: 10, thor_fp4: -10 };
    const ends = [];
    D.curve.series.forEach((s) => {
      if (curveState.on[s.id] === false) return;
      const col = cssv(SERIES_COLOR[s.id] || "--s-ref");
      const g = svgEl("g", {}, svg);
      const pts = s.points.map((p) => [x(p.ms) + (offs[s.id] || 0), y(p.rate), p]);
      svgEl("path", { d: pts.map((q, i) => (i ? "L" : "M") + q[0] + " " + q[1]).join(""), fill: "none", stroke: col, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }, g);
      pts.forEach(([px, py, p]) => {
        svgEl("line", { x1: px, x2: px, y1: y(p.lo), y2: y(p.hi), stroke: col, "stroke-width": 1.2, opacity: 0.55 }, g);
        const hl = dev && p.ms === dev.steps * 50;
        svgEl("circle", { cx: px, cy: py, r: hl ? 6 : 4.5, fill: col, stroke: cssv("--surface-0"), "stroke-width": 2 }, g);
        const hit = svgEl("circle", { cx: px, cy: py, r: 11, fill: "transparent", style: "cursor:default" }, g);
        hit.addEventListener("mousemove", (e) => tip.show(e, `<b>${s.label}</b><br>${p.ms} ms delay: <b>${p.k}/${p.n}</b> = ${fmt(p.rate)}%<br><span class="r">95% CI ${fmt(p.lo)}–${fmt(p.hi)}%</span>`));
        hit.addEventListener("mouseleave", () => tip.hide());
      });
      const last = pts[pts.length - 1];
      ends.push({ y: last[1], x: last[0], label: s.label, col });
    });
    // direct end labels, de-collided
    ends.sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 15) ends[i].y = ends[i - 1].y + 15;
    ends.forEach((e) => {
      svgEl("circle", { cx: W - m.r + 14, cy: e.y - 4, r: 4, fill: e.col }, svg);
      const t = svgEl("text", { x: W - m.r + 22, y: e.y, style: "font-size:11px;fill:" + cssv("--text-primary") }, svg);
      t.textContent = e.label.replace("Ours, Jetson Thor ", "Thor ").replace("Paper, ", "Paper ");
    });
  }
  function renderCurveLegend() {
    const lg = $("#curve-legend");
    lg.innerHTML = "";
    D.curve.series.forEach((s) => {
      const id = "cv-" + s.id;
      const lab = h("label", { for: id });
      const cb = h("input", { type: "checkbox", id });
      cb.checked = curveState.on[s.id] !== false;
      cb.addEventListener("change", () => { curveState.on[s.id] = cb.checked; renderCurve(); });
      lab.appendChild(cb);
      lab.appendChild(h("span", { class: "sw", style: `background:var(${SERIES_COLOR[s.id] || "--s-ref"})` }));
      lab.appendChild(document.createTextNode(s.label));
      lg.appendChild(lab);
    });
  }
  function renderDeviceList() {
    const box = $("#device-list");
    box.innerHTML = "";
    const order = ["edge", "gpu", "tpu"];
    order.forEach((fam) => {
      const ds = D.devices.filter((d) => d.family === fam).sort((a, b) => a.ms - b.ms);
      if (!ds.length) return;
      box.appendChild(h("div", { class: "small", style: "margin:10px 0 4px;font-weight:600;color:var(--text-primary)" }, FAM_NAME[fam]));
      ds.forEach((d) => {
        const row = h("button", { class: "devrow", type: "button", "aria-pressed": String(d.id === curveState.device) });
        row.innerHTML = `<span class="dot" style="background:var(${FAM_COLOR[fam]})"></span><span class="nm">${d.label}</span><span class="ms">${fmt(d.ms)} ms</span><span class="st">${d.steps} step${d.steps > 1 ? "s" : ""}</span>`;
        row.addEventListener("click", () => { curveState.device = d.id; renderDeviceList(); renderCurve(); renderReadout(); });
        box.appendChild(row);
      });
    });
  }
  function renderReadout() {
    const d = D.devices.find((x) => x.id === curveState.device);
    const box = $("#curve-readout");
    if (!d) { box.innerHTML = ""; return; }
    const ms = d.steps * 50;
    const parts = [];
    D.curve.series.forEach((s) => {
      const p = pointAt(s.id, ms);
      if (p) parts.push(`${s.label.replace("Ours, Jetson Thor ", "Thor ")}: <b>${fmt(p.rate)}%</b> (${p.k}/${p.n})`);
    });
    box.innerHTML = `<b>${d.label}</b>: ${fmt(d.ms)} ms per call${d.p99 ? ` (p99 ${fmt(d.p99)} ms)` : ""} → the arm waits <b>${d.steps}</b> control step${d.steps > 1 ? "s" : ""} of 50 ms → it plays like the <b>${ms} ms</b> point.<br>` +
      (parts.length ? "Success at that point: " + parts.join(" · ") + "." : "No measured point at this delay.") +
      (d.scope ? `<br><span class="small">Timing scope: ${d.scope}</span>` : "") +
      (ms === 250 ? `<br><span class="small">The 250 ms point was not run on Thor; only the paper's H100 value exists.</span>` : "");
  }
  const pairedState = { engine: "fp8" };
  const sgn = (v) => (v > 0 ? "+" : "") + fmt(v);
  const p2 = (v) => (Math.round(v * 100 + 1e-6) / 100).toFixed(2);
  function renderPrecTable() {
    const tb = $("#prec-table tbody");
    if (!tb) return;
    tb.innerHTML = "";
    const E = D.curve.paired;
    const by = Object.fromEntries(E.map((e) => [e.id, e]));
    const order = ["fp16", "fp8", "nvfp4"];
    E[0].rows.forEach((r0, i) => {
      const cells = order.map((id) => {
        const e = by[id];
        if (!e) return '<td class="num muted">–</td>';
        const r = e.rows[i];
        const own = r.ms === e.own_ms;
        return '<td class="num">' + (own ? "<b>" + r.k + "</b>" : r.k) + "</td>";
      });
      tb.appendChild(h("tr", {}, '<td>' + r0.ms + ' ms</td><td class="num">' + r0.jax + "</td>" + cells.join("")));
    });
    const pooled = order.map((id) => {
      const e = by[id];
      if (!e) return '<td class="num muted">–</td>';
      const q = e.pooled;
      return '<td class="num">' + q.k + '<br><span class="small">' + sgn(q.diff) + " [" + sgn(q.lo) + ", " + sgn(q.hi) + "], p " + p2(q.p) + "</span></td>";
    });
    tb.appendChild(h("tr", { class: "total" }, '<td>Pooled, of 1,000</td><td class="num">' + E[0].pooled.jax + "</td>" + pooled.join("")));
  }
  function renderPairedTable() {
    const e = D.curve.paired.find((x) => x.id === pairedState.engine) || D.curve.paired[0];
    $("#paired-col").textContent = e.label;
    $$("#paired-engine button").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.v === e.id));
      b.onclick = () => { pairedState.engine = b.dataset.v; renderPairedTable(); };
    });
    $$("[data-engine]").forEach((el) => { el.style.display = el.dataset.engine === e.id ? "" : "none"; });
    const tb = $("#paired-table tbody");
    tb.innerHTML = "";
    const pf = (v) => (v < 0.1 ? fmt(v, 3) : p2(v));
    e.rows.forEach((r) => {
      const sig = r.lo > 0 || r.hi < 0;
      const own = r.ms === e.own_ms;
      tb.appendChild(h("tr", {}, "<td>" + r.ms + " ms" + (own ? ' <span class="small">(own step)</span>' : "") + '</td><td class="num">' + r.jax + '/200</td><td class="num">' + r.k + '/200</td><td class="num">' + sgn(r.diff) + '</td><td class="num">[' + fmt(r.lo) + ", " + fmt(r.hi) + "]" + (sig ? " *" : "") + '</td><td class="num">' + pf(r.p) + '</td><td class="num">' + r.only_new + " / " + r.only_jax + "</td>"));
    });
    const q = e.pooled;
    const qs = q.lo > 0 || q.hi < 0;
    tb.appendChild(h("tr", { class: "total" }, '<td>Pooled</td><td class="num">' + q.jax + '/1000</td><td class="num">' + q.k + '/1000</td><td class="num">' + sgn(q.diff) + '</td><td class="num">[' + sgn(q.lo) + ", " + sgn(q.hi) + "]" + (qs ? " *" : "") + '</td><td class="num">' + pf(q.p) + '</td><td class="num">–</td>'));
  }
  renderers.latency = () => { renderCurveLegend(); renderCurve(); renderDeviceList(); renderReadout(); renderPrecTable(); renderPairedTable(); };

  // ======================================================================
  // Replays
  // ======================================================================
  const rp = { episode: 127, engine: "fp8", delay: 150, compare: true, rate: 1 };
  const ENG_NAME = { jax: "openpi JAX", fp16: "FlashRT FP16", fp8: "FlashRT FP8", nvfp4: "FlashRT NVFP4" };
  function findReplay(engine, delay, episode) {
    return D.replays.find((r) => r.engine === engine && r.delay_ms === delay && r.episode === episode);
  }
  function drawTimeline(canvas, r, frac) {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, hh = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = hh * dpr;
    const c = canvas.getContext("2d");
    c.scale(dpr, dpr);
    const col = { s: cssv("--settle"), a: cssv("--act"), h: cssv("--hold") };
    const n = r.codes.length, bw = w / n;
    for (let i = 0; i < n; i++) { c.fillStyle = col[r.codes[i]]; c.fillRect(i * bw, 6, Math.max(bw, 0.6), hh - 16); }
    c.fillStyle = cssv("--text-muted");
    r.requests.forEach((s) => { c.fillRect(s * bw, hh - 9, 1, 5); });
    if (frac != null) {
      c.fillStyle = cssv("--text-primary");
      c.fillRect(Math.min(w - 2, frac * w), 0, 2, hh);
    }
  }
  function playerHTML(r, title) {
    const nAct = (r.codes.match(/a/g) || []).length, nHold = (r.codes.match(/h/g) || []).length;
    const eng = ENG_NAME[r.engine] || r.engine;
    return `<div class="head"><span><b>${title}</b> · ${eng} · ${r.delay_ms} ms delay</span><span class="badge ${r.success ? "ok" : "fail"}">${r.success ? "success" : "failed"}</span></div>
      <video muted playsinline preload="auto" src="${r.video}"></video>
      <canvas aria-label="Per-step timeline"></canvas>
      <div class="facts">${r.steps} steps (${fmt(r.steps / r.fps, 1)} s) · moving ${nAct} · waiting ${nHold} · ${r.requests.length} model calls · waits ${r.latency_steps} step${r.latency_steps === 1 ? "" : "s"} per call${!r.success && nAct >= 600 ? " · stopped at the 600-action limit" : ""}</div>`;
  }
  function renderReplays() {
    const box = $("#players");
    box.innerHTML = "";
    const list = [];
    if (rp.compare && rp.delay !== 0) list.push([findReplay(rp.engine, 0, rp.episode), "No delay"]);
    list.push([findReplay(rp.engine, rp.delay, rp.episode), rp.compare && rp.delay !== 0 ? "With delay" : "Replay"]);
    const vids = [];
    list.forEach(([r, title]) => {
      if (!r) return;
      const p = h("div", { class: "player" }, playerHTML(r, title));
      box.appendChild(p);
      const v = $("video", p), cv = $("canvas", p);
      v.playbackRate = rp.rate;
      const draw = () => drawTimeline(cv, r, v.duration ? v.currentTime / v.duration : 0);
      v.addEventListener("timeupdate", draw);
      v.addEventListener("loadedmetadata", draw);
      cv.addEventListener("click", (e) => { const b = cv.getBoundingClientRect(); if (v.duration) v.currentTime = ((e.clientX - b.left) / b.width) * v.duration; draw(); });
      requestAnimationFrame(draw);
      vids.push(v);
    });
    $("#rp-play").onclick = () => {
      const anyPaused = vids.some((v) => v.paused);
      vids.forEach((v) => { if (anyPaused) { if (v.ended) v.currentTime = 0; v.play(); } else v.pause(); });
    };
    $("#rp-restart").onclick = () => vids.forEach((v) => { v.currentTime = 0; v.play(); });
    // smooth playhead while playing
    const tick = () => {
      vids.forEach((v) => { if (!v.paused) v.dispatchEvent(new Event("timeupdate")); });
      if (vids.some((v) => !v.paused)) requestAnimationFrame(tick);
    };
    vids.forEach((v) => v.addEventListener("play", () => requestAnimationFrame(tick)));
    renderReplayGrid();
  }
  function segBind(sel, key, parse, after) {
    $$(sel + " button").forEach((b) => {
      b.setAttribute("aria-pressed", String(String(rp[key]) === b.dataset.v));
      b.onclick = () => { rp[key] = parse(b.dataset.v); $$(sel + " button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); (after || renderReplays)(); };
    });
  }
  function renderReplayGrid() {
    // outcome grid for the chosen episode: engine x delay
    const tb = $("#rp-grid tbody");
    tb.innerHTML = "";
    ["jax", "fp16", "fp8", "nvfp4"].filter((eng) => D.replays.some((r) => r.engine === eng)).forEach((eng) => {
      const tr = h("tr", {}, `<td>${ENG_NAME[eng]}</td>`);
      [0, 50, 100, 150, 200].forEach((ms) => {
        const r = findReplay(eng, ms, rp.episode);
        const td = h("td", { class: "num" });
        if (r) {
          const a = h("a", { href: "#replays" }, `<span class="badge ${r.success ? "ok" : "fail"}">${r.success ? "success" : "failed"}</span>`);
          a.addEventListener("click", (e) => { e.preventDefault(); rp.engine = eng; rp.delay = ms; renderReplayControls(); renderReplays(); });
          td.appendChild(a);
          if (eng === rp.engine && ms === rp.delay) td.style.outline = "2px solid var(--accent)";
        }
        tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
  }
  function renderReplayControls() {
    segBind("#rp-episode", "episode", Number);
    segBind("#rp-engine", "engine", String);
    segBind("#rp-delay", "delay", Number);
    segBind("#rp-speed", "rate", Number, () => $$("#players video").forEach((v) => (v.playbackRate = rp.rate)));
    const cb = $("#rp-compare");
    cb.checked = rp.compare;
    cb.onchange = () => { rp.compare = cb.checked; renderReplays(); };
  }
  renderers.replays = () => { renderReplayControls(); renderReplays(); };
  window.addEventListener("resize", () => { if ($("#replays.active")) $$("#players video").forEach((v) => v.dispatchEvent(new Event("timeupdate"))); });

  // ======================================================================
  // Jetson Thor latency (FlashRT samples)
  // ======================================================================
  const thorState = { view: "ecdf" };
  function renderThor() {
    const box = $("#thor-chart");
    box.innerHTML = "";
    const tip = tipFor(box);
    const sets = D.devices.filter((d) => d.samples).map((d) => ({ ...d, col: cssv(d.id.endsWith("fp16") ? "--s-purple" : d.id.endsWith("fp8") ? "--s-blue" : "--s-red") }));
    const W = 760, H = 330, m = { l: 52, r: 150, t: 14, b: 42 };
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}` }, box);
    if (thorState.view === "ecdf") {
      const x = scale(0, 90, m.l, W - m.r), y = scale(0, 1, H - m.b, m.t);
      for (let v = 0; v <= 90; v += 10) {
        svgEl("line", { x1: x(v), x2: x(v), y1: m.t, y2: H - m.b, class: "gridline" }, svg);
        svgEl("text", { x: x(v), y: H - m.b + 16, "text-anchor": "middle" }, svg).textContent = v;
      }
      for (let v = 0; v <= 1.0001; v += 0.25) {
        svgEl("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: "gridline" }, svg);
        svgEl("text", { x: m.l - 8, y: y(v) + 4, "text-anchor": "end" }, svg).textContent = Math.round(v * 100) + "%";
      }
      svgEl("line", { x1: x(50), x2: x(50), y1: m.t, y2: H - m.b, stroke: cssv("--text-muted"), "stroke-width": 1 }, svg);
      svgEl("text", { x: x(50) + 4, y: m.t + 10, style: "font-size:10px" }, svg).textContent = "50 ms = one control step";
      svgEl("text", { x: m.l, y: H - 4 }, svg).textContent = "Latency per call (ms); share of 1,000 calls at or below it";
      const ends = [];
      sets.forEach((s) => {
        const v = s.samples.slice().sort((a, b) => a - b), n = v.length;
        let d = `M${x(v[0])} ${y(0)}`;
        v.forEach((ms, i) => { d += `L${x(ms)} ${y(i / n)}L${x(ms)} ${y((i + 1) / n)}`; });
        svgEl("path", { d, fill: "none", stroke: s.col, "stroke-width": 2 }, svg);
        ends.push({ y: y(0.5), x: x(s.ms), s });
      });
      ends.forEach((e) => {
        const t = svgEl("text", { x: W - m.r + 22, y: 0, style: "font-size:11px;fill:" + cssv("--text-primary") }, svg);
        t.textContent = e.s.label.replace("Jetson Thor, FlashRT ", "").replace(" (ours)", "") + `  p50 ${fmt(e.s.ms, 2)} ms`;
        e.t = t;
      });
      const order = ends.slice().sort((a, b) => a.s.ms - b.s.ms);
      order.forEach((e, i) => { const yy = m.t + 30 + i * 18; e.t.setAttribute("y", yy); svgEl("circle", { cx: W - m.r + 14, cy: yy - 4, r: 4, fill: e.s.col }, svg); });
      const ov = svgEl("rect", { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b, fill: "transparent" }, svg);
      ov.addEventListener("mousemove", (e) => {
        const r = svg.getBoundingClientRect();
        const ms = ((e.clientX - r.left) / r.width * W - m.l) / (W - m.l - m.r) * 90;
        const rows = sets.map((s) => `${s.label.replace("Jetson Thor, FlashRT ", "").replace(" (ours)", "")}: <b>${fmt(100 * s.samples.filter((q) => q <= ms).length / s.samples.length, 1)}%</b> of calls`).join("<br>");
        tip.show(e, `≤ ${fmt(ms, 1)} ms<br>${rows}`);
      });
      ov.addEventListener("mouseleave", () => tip.hide());
    } else {
      const x = scale(0, 1000, m.l, W - m.r), y = scale(0, 90, H - m.b, m.t);
      for (let v = 0; v <= 90; v += 15) {
        svgEl("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: "gridline" }, svg);
        svgEl("text", { x: m.l - 8, y: y(v) + 4, "text-anchor": "end" }, svg).textContent = v + " ms";
      }
      for (let v = 0; v <= 1000; v += 200) svgEl("text", { x: x(v), y: H - m.b + 16, "text-anchor": "middle" }, svg).textContent = v;
      svgEl("text", { x: m.l, y: H - 4 }, svg).textContent = "Call number (in the order run, after 200 warm-up calls)";
      sets.forEach((s, k) => {
        s.samples.forEach((ms, i) => svgEl("circle", { cx: x(i), cy: y(ms), r: 1.3, fill: s.col, opacity: 0.8 }, svg));
        const yy = m.t + 30 + k * 18;
        svgEl("circle", { cx: W - m.r + 14, cy: yy - 4, r: 4, fill: s.col }, svg);
        svgEl("text", { x: W - m.r + 22, y: yy, style: "font-size:11px;fill:" + cssv("--text-primary") }, svg).textContent = s.label.replace("Jetson Thor, FlashRT ", "").replace(" (ours)", "");
      });
    }
  }
  function renderThorTable() {
    const tb = $("#thor-table tbody");
    tb.innerHTML = "";
    D.devices.filter((d) => d.family === "edge").sort((a, b) => b.ms - a.ms).forEach((d) => {
      const p = pointAt("paper", d.steps * 50);
      const sid = { thor_jax: "thor_jax", thor_flashrt_fp16: "thor_fp16", thor_flashrt_fp8: "thor_fp8", thor_flashrt_fp4: "thor_fp4" }[d.id];
      const c = sid ? pointAt(sid, d.steps * 50) : null;
      tb.appendChild(h("tr", {}, `<td>${d.label.replace("Jetson Thor, ", "").replace(" (ours)", "")}</td><td class="num">${fmt(d.ms, 1)}</td><td class="num">${d.p99 ? fmt(d.p99, 1) : "–"}</td><td class="num">${d.steps}</td><td class="num">${d.steps * 50} ms</td><td class="num">${p ? fmt(p.rate) + "%" : "–"}</td><td class="num">${c ? `<b>${c.k}/${c.n}</b> (${fmt(c.rate)}%)` : "not run"}</td>`));
    });
  }
  renderers.thor = () => {
    $$("#thor-view button").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.v === thorState.view));
      b.onclick = () => { thorState.view = b.dataset.v; $$("#thor-view button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); renderThor(); };
    });
    renderThor(); renderThorTable();
  };

  // ======================================================================
  // Device comparison (dot plot) — used on GPU and TPU tabs
  // ======================================================================
  function renderDeviceDots(boxSel, filterFn, note) {
    const box = $(boxSel);
    box.innerHTML = "";
    const tip = tipFor(box);
    const ds = D.devices.filter(filterFn).sort((a, b) => a.ms - b.ms);
    const rowH = 24, W = 760, m = { l: 250, r: 40, t: 22, b: 40 };
    const H = m.t + m.b + ds.length * rowH;
    const xmax = Math.max(250, Math.ceil(Math.max(...ds.map((d) => d.p99 || d.ms)) / 50) * 50);
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}` }, box);
    const x = scale(0, xmax, m.l, W - m.r);
    for (let v = 0; v <= xmax; v += 50) {
      svgEl("line", { x1: x(v), x2: x(v), y1: m.t - 6, y2: H - m.b, class: "gridline" }, svg);
      svgEl("text", { x: x(v), y: H - m.b + 15, "text-anchor": "middle" }, svg).textContent = v;
      if (v < xmax) svgEl("text", { x: x(v + 25), y: m.t - 9, "text-anchor": "middle", style: "font-size:10px;fill:" + cssv("--text-muted") }, svg).textContent = (v / 50 + 1) + (v === 0 ? " step" : " steps");
    }
    svgEl("text", { x: m.l, y: H - 6 }, svg).textContent = note || "π0.5 per-call latency, batch 1, median (ms). Bands: control steps of 50 ms the arm would wait.";
    ds.forEach((d, i) => {
      const cy = m.t + i * rowH + rowH / 2;
      const col = cssv(FAM_COLOR[d.family]);
      svgEl("text", { x: m.l - 10, y: cy + 4, "text-anchor": "end", style: "fill:" + cssv("--text-primary") }, svg).textContent = d.label;
      svgEl("line", { x1: x(0), x2: x(d.ms), y1: cy, y2: cy, stroke: cssv("--grid"), "stroke-width": 1 }, svg);
      if (d.p99) svgEl("line", { x1: x(d.ms), x2: x(d.p99), y1: cy, y2: cy, stroke: col, "stroke-width": 2, opacity: 0.45 }, svg);
      svgEl("circle", { cx: x(d.ms), cy, r: 5, fill: col, stroke: cssv("--surface-0"), "stroke-width": 2 }, svg);
      const hit = svgEl("rect", { x: 0, y: cy - rowH / 2, width: W, height: rowH, fill: "transparent" }, svg);
      hit.addEventListener("mousemove", (e) => tip.show(e, `<b>${d.label}</b><br>median ${fmt(d.ms, 2)} ms${d.p99 ? ` · p99 ${fmt(d.p99, 2)} ms` : ""}<br>${d.steps} control step${d.steps > 1 ? "s" : ""} of waiting<br><span class="r">${d.scope || ""}</span><br><span class="r">source: ${d.src}</span>`));
      hit.addEventListener("mouseleave", () => tip.hide());
    });
  }
  renderers.gpu = () => {
    renderDeviceDots("#gpu-dots", () => true);
    if (renderers.gpuExtra) renderers.gpuExtra();
  };
  renderers.tpu = () => { if (renderers.tpuExtra) renderers.tpuExtra(); };
  renderers.overview = () => { if (renderers.overviewExtra) renderers.overviewExtra(); };
  renderers.agentic = () => { if (renderers.agenticExtra) renderers.agenticExtra(); };

  window.SITE = { D, svgEl, h, $, $$, cssv, fmt, scale, tipFor, renderers, FAM_COLOR };
  document.addEventListener("DOMContentLoaded", () => showTab((location.hash || "#" + HOME).slice(1)));
  if (document.readyState !== "loading") showTab((location.hash || "#" + HOME).slice(1));
})();
