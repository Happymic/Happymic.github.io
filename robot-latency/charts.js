/* Tab-specific charts beyond the core ones in app.js. */
(function () {
  "use strict";
  const { D, svgEl, h, $, $$, cssv, fmt, scale, tipFor, renderers, FAM_COLOR } = window.SITE;

  // generic horizontal grouped bars: rows [{label, values:[{key, v, lo?, hi?}]}], series [{key,label,color}]
  function hbars(box, rows, series, opt) {
    box.innerHTML = "";
    const tip = tipFor(box);
    const W = 760, barH = 9, gap = 3, groupGap = 12, m = { l: opt.left || 230, r: 60, t: 10, b: 36 };
    const gh = series.length * (barH + gap) - gap;
    const H = m.t + m.b + rows.length * (gh + groupGap);
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}` }, box);
    const xmax = opt.xmax || Math.max(...rows.flatMap((r) => r.values.map((v) => v.v))) * 1.08;
    const xmin = opt.xmin || 0;
    const x = opt.log ? (v) => m.l + (Math.log10(v) - Math.log10(xmin)) / (Math.log10(xmax) - Math.log10(xmin)) * (W - m.l - m.r) : scale(xmin, xmax, m.l, W - m.r);
    (opt.ticks || []).forEach((v) => {
      svgEl("line", { x1: x(v), x2: x(v), y1: m.t - 4, y2: H - m.b, class: "gridline" }, svg);
      svgEl("text", { x: x(v), y: H - m.b + 14, "text-anchor": "middle" }, svg).textContent = opt.tickFmt ? opt.tickFmt(v) : v;
    });
    if (opt.refLine != null) svgEl("line", { x1: x(opt.refLine), x2: x(opt.refLine), y1: m.t - 4, y2: H - m.b, stroke: cssv("--text-muted"), "stroke-width": 1 }, svg);
    if (opt.xlabel) svgEl("text", { x: m.l, y: H - 4 }, svg).textContent = opt.xlabel;
    rows.forEach((r, i) => {
      const y0 = m.t + i * (gh + groupGap);
      svgEl("text", { x: m.l - 10, y: y0 + gh / 2 + 4, "text-anchor": "end", style: "fill:" + cssv("--text-primary") }, svg).textContent = r.label;
      series.forEach((s, j) => {
        const v = r.values.find((q) => q.key === s.key);
        if (!v || v.v == null) return;
        const y = y0 + j * (barH + gap);
        const x0 = x(opt.log ? xmin : xmin), x1 = x(Math.max(v.v, opt.log ? xmin : xmin));
        const rr = Math.min(4, barH / 2);
        const wdt = Math.max(1, x1 - x0);
        svgEl("path", { d: `M${x0} ${y}H${x0 + wdt - rr}A${rr} ${rr} 0 0 1 ${x0 + wdt} ${y + rr}V${y + barH - rr}A${rr} ${rr} 0 0 1 ${x0 + wdt - rr} ${y + barH}H${x0}Z`, fill: cssv(s.color) }, svg);
        if (v.hi != null) svgEl("line", { x1: x(v.lo), x2: x(v.hi), y1: y + barH / 2, y2: y + barH / 2, stroke: cssv("--text-secondary"), "stroke-width": 1 }, svg);
        if (opt.valueLabels) svgEl("text", { x: x0 + wdt + 4, y: y + barH - 1, style: "font-size:10px" }, svg).textContent = opt.valFmt ? opt.valFmt(v.v) : v.v;
        const hit = svgEl("rect", { x: m.l, y: y - 1, width: W - m.l - m.r, height: barH + 2, fill: "transparent" }, svg);
        hit.addEventListener("mousemove", (e) => tip.show(e, `<b>${r.label}</b><br>${s.label}: <b>${opt.valFmt ? opt.valFmt(v.v) : v.v}</b>${v.note ? `<br><span class="r">${v.note}</span>` : ""}`));
        hit.addEventListener("mouseleave", () => tip.hide());
      });
    });
  }
  function legend(box, series) {
    box.innerHTML = series.map((s) => `<span class="item"><span class="dot" style="background:var(${s.color})"></span>${s.label}</span>`).join("");
  }

  // ======================================================================
  // Overview
  // ======================================================================
  renderers.overviewExtra = function () {
    const c = D.curve.series;
    const paper = c.find((s) => s.id === "paper").points, thor = c.find((s) => s.id === "thor_jax").points;
    const sum = (ps) => ps.filter((p) => p.ms <= 200).reduce((a, p) => a + p.k, 0);
    $("#tile-repro").textContent = `${sum(thor)} / 1000`;
    $("#tile-repro-d").textContent = `vs ${sum(paper)} / 1000 in the paper (H100), five delays 0–200 ms`;
    const tj = D.devices.find((d) => d.id === "thor_jax"), f8 = D.devices.find((d) => d.id === "thor_flashrt_fp8"), v6 = D.devices.find((d) => d.id === "v6e");
    $("#tile-thor").textContent = `${fmt(tj.ms)} ms → ${fmt(f8.ms)} ms`;
    $("#tile-thor-d").textContent = `π0.5 per call on Jetson Thor: stock openpi JAX vs FlashRT FP8 (${tj.steps} vs ${f8.steps} control steps of waiting)`;
    $("#tile-tpu").textContent = `${fmt(v6.ms)} ms`;
    const b2 = D.devices.find((d) => d.id === "b200");
    $("#tile-tpu-d").textContent = `π0.5 Policy.infer on one TPU v6e chip (B200, same code: ${fmt(b2.ms)} ms)`;
    const co = D.colocate;
    $("#tile-co").textContent = `${fmt(co[1].pi05[1])} vs ${fmt(co[3].pi05[1])} ms`;
    $("#tile-co-d").textContent = "π0.5 p99 on a v6e shared with two other real models: fixed timetable vs uncoordinated";
  };

  // ======================================================================
  // Latency tab extras: SO-101 heatmap + Kinetix tail bars
  // ======================================================================
  const soState = { mode: "stream" };
  function renderSo101() {
    const box = $("#so101-heat");
    box.innerHTML = "";
    const tip = tipFor(box);
    const rows = D.so101.filter((r) => r.mode === soState.mode);
    const speeds = [...new Set(D.so101.map((r) => r.speed))].sort((a, b) => b - a);
    const delays = [...new Set(D.so101.map((r) => r.delay))].sort((a, b) => a - b);
    const W = 760, m = { l: 92, r: 20, t: 26, b: 40 }, cw = (W - m.l - m.r) / delays.length, ch = 34;
    const H = m.t + m.b + speeds.length * ch;
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}` }, box);
    const ramp = ["#f4f1ec", "#d9e5f3", "#a9c6e8", "#6fa1d8", "#3a78c2", "#1f4f8f"];
    const dark = document.documentElement.getAttribute("data-theme") === "dark" || (!document.documentElement.getAttribute("data-theme") && matchMedia("(prefers-color-scheme: dark)").matches);
    const rampD = ["#2a2a28", "#1e3048", "#24426a", "#2f5c93", "#4a86cc", "#86b6ef"];
    const R = dark ? rampD : ramp;
    delays.forEach((d, j) => svgEl("text", { x: m.l + j * cw + cw / 2, y: m.t - 9, "text-anchor": "middle" }, svg).textContent = d + " ms");
    speeds.forEach((sp, i) => {
      svgEl("text", { x: m.l - 10, y: m.t + i * ch + ch / 2 + 4, "text-anchor": "end", style: "fill:" + cssv("--text-primary") }, svg).textContent = (sp * 100).toFixed(1).replace(".0", "") + " cm/s";
      delays.forEach((d, j) => {
        const r = rows.find((q) => q.speed === sp && q.delay === d);
        if (!r) return;
        const p = r.k / r.n;
        const idx = Math.min(R.length - 1, Math.round(p * (R.length - 1)));
        const x0 = m.l + j * cw, y0 = m.t + i * ch;
        svgEl("rect", { x: x0 + 1, y: y0 + 1, width: cw - 2, height: ch - 2, rx: 3, fill: R[idx] }, svg);
        svgEl("text", { x: x0 + cw / 2, y: y0 + ch / 2 + 4, "text-anchor": "middle", style: `font-size:11px;fill:${idx >= 4 ? (dark ? "#0b0b0b" : "#ffffff") : cssv("--text-primary")}` }, svg).textContent = r.k;
        const hit = svgEl("rect", { x: x0, y: y0, width: cw, height: ch, fill: "transparent" }, svg);
        hit.addEventListener("mousemove", (e) => tip.show(e, `cube ${(sp * 100).toFixed(1)} cm/s, delay ${d} ms<br><b>${r.k}/${r.n}</b> grasps succeed<br><span class="r">cube moves ${(sp * d / 10).toFixed(1)} cm during the delay</span>`));
        hit.addEventListener("mouseleave", () => tip.hide());
      });
    });
    svgEl("text", { x: m.l, y: H - 8 }, svg).textContent = "Delay between what the arm sees and what it does. Each cell: successful grasps out of 50 episodes.";
  }
  function renderKinetix() {
    const names = { det: "Constant delay", jitter: "± 1 step jitter", spike: "1% spikes", "lognorm0.5": "Lognormal σ = 0.5", "lognorm1.0": "Lognormal σ = 1.0" };
    const order = ["det", "jitter", "spike", "lognorm0.5", "lognorm1.0"];
    const series = [{ key: "rtc", label: "Real-time chunking (RTC)", color: "--s-blue" }, { key: "promise", label: "RTC told the exact delay in advance", color: "--s-purple" }, { key: "naive", label: "No chunk blending", color: "--s-orange" }];
    const rows = order.map((d) => ({
      label: names[d],
      values: series.map((s) => { const r = D.kinetix.find((k) => k.dist === d && k.mean === 2 && k.method === s.key); return r ? { key: s.key, v: r.success, lo: r.success - r.ci, hi: r.success + r.ci, note: `${r.episodes.toLocaleString()} episodes · ${r.stall}% of episodes stall` } : { key: s.key, v: null }; }),
    }));
    legend($("#kin-legend"), series);
    hbars($("#kin-chart"), rows, series, { xmin: 0, xmax: 100, ticks: [0, 20, 40, 60, 80, 100], tickFmt: (v) => v + "%", valFmt: (v) => fmt(v) + "%", valueLabels: true, xlabel: "Success, Kinetix, mean delay 2 control steps, 12,288 episodes per bar (95% CI)", left: 150 });
  }
  const baseLatency = renderers.latency;
  renderers.latency = () => {
    baseLatency();
    $$("#so101-mode button").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.v === soState.mode));
      b.onclick = () => { soState.mode = b.dataset.v; $$("#so101-mode button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); renderSo101(); };
    });
    renderSo101(); renderKinetix();
  };

  // ======================================================================
  // Replays: SO-101 section
  // ======================================================================
  const baseReplays = renderers.replays;
  renderers.replays = () => {
    baseReplays();
    const box = $("#so101-players");
    box.innerHTML = "";
    D.so101_videos.forEach((v) => {
      const title = v.delay === 0 ? "No delay" : `${v.delay} ms delay${v.predict ? ", controller aims ahead by measured cube speed × delay" : ""}`;
      const p = h("div", { class: "player" }, `<div class="head"><span><b>${title}</b></span><span class="badge ${v.success ? "ok" : "fail"}">${v.success ? "lifted " + v.lift_cm + " cm" : "missed"}</span></div>
        <video muted playsinline preload="auto" controls src="${v.video}" style="aspect-ratio:4/3"></video>
        <div class="facts">cube at ${v.speed * 100} cm/s · cube moves ${(v.speed * v.delay / 10).toFixed(1)} cm during the delay · seed ${v.seed} · ${v.matches_log ? "re-simulated, matches the logged run" : "does not match log"}</div>`);
      box.appendChild(p);
    });
    $("#so101-playall").onclick = () => $$("#so101-players video").forEach((v) => { v.currentTime = 0; v.play(); });
  };

  // ======================================================================
  // GPU tab: co-location tail
  // ======================================================================
  const gpuState = { gpu: "rtx3070" };
  renderers.gpuExtra = function () {
    const draw = () => {
      const rows = D.gpu_coloc[gpuState.gpu].filter((r) => r.id !== "serial").map((r) => ({ label: r.label, values: [{ key: "p50", v: r.p50, note: `${r.n.toLocaleString()} requests` }, { key: "p9999", v: r.p9999, note: `${r.n.toLocaleString()} requests` }] }));
      const series = [{ key: "p50", label: "Median", color: "--s-orange" }, { key: "p9999", label: "p99.99 (1 in 10,000)", color: "--s-red" }];
      legend($("#coloc-legend"), series);
      hbars($("#coloc-chart"), rows, series, { xmin: 0, xmax: 2.4, ticks: [0, 0.5, 1, 1.5, 2], tickFmt: (v) => v + "×", valFmt: (v) => fmt(v, 2) + "×", valueLabels: true, refLine: 1, xlabel: "Slowdown of the world-model block when it shares the GPU with a planner decode (GPU clock; 1× = alone)", left: 200 });
    };
    $$("#coloc-gpu button").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.v === gpuState.gpu));
      b.onclick = () => { gpuState.gpu = b.dataset.v; $$("#coloc-gpu button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); draw(); };
    });
    draw();
  };

  // ======================================================================
  // TPU tab
  // ======================================================================
  renderers.tpuExtra = function () {
    // stages
    const series = [{ key: "v6e", label: "TPU v6e (JAX 0.5.3)", color: "--fam-tpu" }, { key: "b200", label: "B200 (JAX 0.5.3)", color: "--fam-gpu" }, { key: "b200_new", label: "B200 (JAX 0.10.2, best correct setting)", color: "--s-orange" }];
    const rows = D.tpu_vs_b200.stages.map((s) => ({ label: s.label, values: series.map((q) => ({ key: q.key, v: s[q.key] ? s[q.key][0] : null, note: s[q.key] ? `median ${fmt(s[q.key][0], 2)} ms · p99 ${fmt(s[q.key][1], 2)} ms · n = ${D.tpu_vs_b200.n}` : "" })) }));
    legend($("#stage-legend"), series);
    hbars($("#stage-chart"), rows, series, { xmin: 0, xmax: 50, ticks: [0, 10, 20, 30, 40, 50], tickFmt: (v) => v + " ms", valFmt: (v) => fmt(v, 2) + " ms", valueLabels: true, xlabel: "π0.5 batch 1, same openpi JAX code and checkpoint, median of 200 calls", left: 250 });

    // colocate: median, p99 and max as dots on one line per mode (log scale, so no bars)
    const cs = [{ key: 0, label: "Median", color: "--s-blue" }, { key: 1, label: "p99", color: "--s-purple" }, { key: 2, label: "Max", color: "--s-red" }];
    legend($("#co-legend"), cs);
    (function () {
      const box = $("#co-chart");
      box.innerHTML = "";
      const tip = tipFor(box);
      const rowH = 30, W = 760, m = { l: 250, r: 30, t: 10, b: 40 };
      const H = m.t + m.b + D.colocate.length * rowH;
      const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}` }, box);
      const lo = Math.log10(10), hi = Math.log10(1000);
      const x = (v) => m.l + (Math.log10(v) - lo) / (hi - lo) * (W - m.l - m.r);
      [10, 20, 50, 100, 200, 500, 1000].forEach((v) => {
        svgEl("line", { x1: x(v), x2: x(v), y1: m.t, y2: H - m.b, class: "gridline" }, svg);
        svgEl("text", { x: x(v), y: H - m.b + 15, "text-anchor": "middle" }, svg).textContent = v + " ms";
      });
      svgEl("line", { x1: x(100), x2: x(100), y1: m.t, y2: H - m.b, stroke: cssv("--text-muted"), "stroke-width": 1 }, svg);
      svgEl("text", { x: x(100) + 4, y: m.t + 10, style: "font-size:10px" }, svg).textContent = "control period 100 ms";
      svgEl("text", { x: m.l, y: H - 4 }, svg).textContent = "π0.5 latency as the robot sees it, 1,000 calls per mode (log scale)";
      D.colocate.forEach((r, i) => {
        const cy = m.t + i * rowH + rowH / 2;
        svgEl("text", { x: m.l - 10, y: cy + 4, "text-anchor": "end", style: "fill:" + cssv("--text-primary") + (r.kind === "ours" ? ";font-weight:600" : "") }, svg).textContent = r.mode;
        svgEl("line", { x1: x(r.pi05[0]), x2: x(r.pi05[2]), y1: cy, y2: cy, stroke: cssv("--line"), "stroke-width": 3, "stroke-linecap": "round" }, svg);
        cs.slice().reverse().forEach((c) => svgEl("circle", { cx: x(r.pi05[c.key]), cy, r: 5, fill: cssv(c.color), stroke: cssv("--surface-0"), "stroke-width": 2 }, svg));
        svgEl("text", { x: x(r.pi05[2]) + 9, y: cy + 4, style: "font-size:10px" }, svg).textContent = `p99 ${fmt(r.pi05[1], 1)} ms`;
        const hit = svgEl("rect", { x: 0, y: cy - rowH / 2, width: W, height: rowH, fill: "transparent" }, svg);
        hit.addEventListener("mousemove", (e) => tip.show(e, `<b>${r.mode}</b><br>median ${fmt(r.pi05[0], 1)} · p99 ${fmt(r.pi05[1], 1)} · max ${fmt(r.pi05[2], 1)} ms`));
        hit.addEventListener("mouseleave", () => tip.hide());
      });
    })();

    // batch scaling
    const box = $("#batch-chart");
    box.innerHTML = "";
    const tip = tipFor(box);
    const B = D.tpu_batch, W = 760, H = 300, m = { l: 56, r: 170, t: 14, b: 44 };
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}` }, box);
    const lx = (v) => m.l + (Math.log2(v) / 8) * (W - m.l - m.r);
    const y = scale(0, 30, H - m.b, m.t);
    for (let v = 0; v <= 30; v += 5) { svgEl("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: "gridline" }, svg); svgEl("text", { x: m.l - 8, y: y(v) + 4, "text-anchor": "end" }, svg).textContent = v + " ms"; }
    B.forEach((b) => svgEl("text", { x: lx(b.robots), y: H - m.b + 16, "text-anchor": "middle" }, svg).textContent = b.robots);
    svgEl("text", { x: m.l, y: H - 6 }, svg).textContent = "Robots served in one batched call (log scale). Y: chip time per robot (ms), from the profiler";
    const lines = [{ key: "whole", label: "Whole call", color: "--s-blue" }, { key: "prefix", label: "Prefix", color: "--s-purple" }, { key: "expert", label: "Action expert", color: "--s-orange" }, { key: "image", label: "Image encoder", color: "--s-red" }];
    lines.forEach((L, k) => {
      const col = cssv(L.color);
      const pts = B.map((b) => [lx(b.robots), y(b[L.key] / b.robots), b]);
      svgEl("path", { d: pts.map((p, i) => (i ? "L" : "M") + p[0] + " " + p[1]).join(""), fill: "none", stroke: col, "stroke-width": 2 }, svg);
      pts.forEach(([px, py, b]) => {
        svgEl("circle", { cx: px, cy: py, r: 4, fill: col, stroke: cssv("--surface-0"), "stroke-width": 2 }, svg);
        const hit = svgEl("circle", { cx: px, cy: py, r: 10, fill: "transparent" }, svg);
        hit.addEventListener("mousemove", (e) => tip.show(e, `<b>${L.label}</b>, ${b.robots} robot${b.robots > 1 ? "s" : ""}<br>${fmt(b[L.key], 2)} ms per call · <b>${fmt(b[L.key] / b.robots, 2)} ms per robot</b>`));
        hit.addEventListener("mouseleave", () => tip.hide());
      });
      const last = pts[pts.length - 1];
      svgEl("circle", { cx: W - m.r + 14, cy: m.t + 20 + k * 18 - 4, r: 4, fill: col }, svg);
      svgEl("text", { x: W - m.r + 22, y: m.t + 20 + k * 18, style: "font-size:11px;fill:" + cssv("--text-primary") }, svg).textContent = L.label;
    });
  };

  // ======================================================================
  // Agentic tab: PEAR storyboard + two-arm planner
  // ======================================================================
  const pear = { ep: 0, i: 0, timer: null };
  function renderBoard() {
    const b = D.pear.boards[pear.ep];
    const r = b.rows[pear.i];
    $("#pear-head").innerHTML = `<b>${b.instruction}</b> · ${b.rounds} rounds · ${fmt(b.wall_s / 60, 1)} min · <span class="badge ${b.success ? "ok" : "fail"}">${b.success ? "success" : "not solved"}</span>`;
    $("#pear-img").src = r.frame || "";
    $("#pear-round").textContent = `Round ${r.round} of ${b.rounds}`;
    let act = r.action;
    try { const a = typeof act === "string" ? JSON.parse(act) : act; act = `move x ${a.arm.x}, y ${a.arm.y}, z ${a.arm.z} mm; roll ${a.arm.roll}, pitch ${a.arm.pitch}, yaw ${a.arm.yaw}; gripper width ${a.gripper.width}`; } catch (e) { act = String(act); }
    $("#pear-facts").innerHTML = `<table class="t"><tr><th>Thinking time on Thor</th><td class="num">${fmt(r.wall_s, 1)} s</td></tr><tr><th>Tokens generated</th><td class="num">${r.gen_tokens.toLocaleString()}</td></tr><tr><th>Prompt (context) tokens</th><td class="num">${r.prompt_tokens.toLocaleString()}</td></tr><tr><th>Action sent</th><td>${act}</td></tr><tr><th>Result</th><td>${r.outcome}, ${r.executed} control steps${r.success ? " · task solved" : ""}</td></tr></table>`;
    $("#pear-excerpt").textContent = r.excerpt || "";
    // timeline of round wall times
    const box = $("#pear-timeline");
    box.innerHTML = "";
    const tip = tipFor(box);
    const W = 760, H = 74, m = { l: 8, r: 8, t: 8, b: 22 };
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}` }, box);
    const total = b.rows.reduce((a, q) => a + q.wall_s, 0);
    let acc = 0;
    b.rows.forEach((q, k) => {
      const x0 = m.l + (acc / total) * (W - m.l - m.r), wd = Math.max(2, (q.wall_s / total) * (W - m.l - m.r) - 2);
      acc += q.wall_s;
      const rect = svgEl("rect", { x: x0, y: m.t, width: wd, height: H - m.t - m.b, rx: 2, fill: cssv(k === pear.i ? "--accent" : "--s-blue"), opacity: k === pear.i ? 1 : 0.45, style: "cursor:pointer" }, svg);
      rect.addEventListener("click", () => { pear.i = k; renderBoard(); });
      rect.addEventListener("mousemove", (e) => tip.show(e, `Round ${q.round}: ${fmt(q.wall_s, 1)} s, ${q.gen_tokens.toLocaleString()} tokens`));
      rect.addEventListener("mouseleave", () => tip.hide());
    });
    svgEl("text", { x: m.l, y: H - 6 }, svg).textContent = `Each block is one decision round, width = time the model spent thinking (total ${fmt(total / 60, 1)} min). Click a block.`;
  }
  function renderTwoArm() {
    const box = $("#twoarm-chart");
    box.innerHTML = "";
    const tip = tipFor(box);
    const series = [
      { label: "One server per arm, waits for the answer", f: (t) => t.mode === "blocking" && t.server === "dedicated" && t.arms === "ab", color: "--s-blue" },
      { label: "One shared server, waits for the answer", f: (t) => t.mode === "blocking" && t.server === "shared", color: "--s-red" },
      { label: "One server per arm, asks early", f: (t) => t.mode === "overlap" && t.server === "dedicated" && t.arms === "ab", color: "--s-purple" },
      { label: "One shared server, asks early", f: (t) => t.mode === "overlap" && t.server === "shared", color: "--s-orange" },
    ];
    const W = 760, H = 320, m = { l: 50, r: 230, t: 14, b: 42 };
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}` }, box);
    const x = scale(0, 8, m.l, W - m.r), y = scale(0, 100, H - m.b, m.t);
    for (let v = 0; v <= 100; v += 20) { svgEl("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: "gridline" }, svg); svgEl("text", { x: m.l - 8, y: y(v) + 4, "text-anchor": "end" }, svg).textContent = v + "%"; }
    for (let v = 0; v <= 8; v += 1) svgEl("text", { x: x(v), y: H - m.b + 16, "text-anchor": "middle" }, svg).textContent = v + " s";
    svgEl("text", { x: m.l, y: H - 6 }, svg).textContent = "Planner time per call (s); share of cubes sorted (8 per episode, 50 episodes per point, planner knows its delay)";
    series.forEach((s, k) => {
      const col = cssv(s.color);
      const pts = D.two_arm.filter((t) => t.rule === "aware" && s.f(t)).sort((a, b) => a.latency - b.latency).map((t) => [x(t.latency), y((100 * t.sorted) / t.of), t]);
      svgEl("path", { d: pts.map((p, i) => (i ? "L" : "M") + p[0] + " " + p[1]).join(""), fill: "none", stroke: col, "stroke-width": 2 }, svg);
      pts.forEach(([px, py, t]) => {
        svgEl("circle", { cx: px, cy: py, r: 4, fill: col, stroke: cssv("--surface-0"), "stroke-width": 2 }, svg);
        const hit = svgEl("circle", { cx: px, cy: py, r: 10, fill: "transparent" }, svg);
        hit.addEventListener("mousemove", (e) => tip.show(e, `<b>${s.label}</b><br>${t.latency} s per call: <b>${t.sorted}/${t.of}</b> cubes (${fmt((100 * t.sorted) / t.of)}%)`));
        hit.addEventListener("mouseleave", () => tip.hide());
      });
      svgEl("circle", { cx: W - m.r + 14, cy: m.t + 20 + k * 18 - 4, r: 4, fill: col }, svg);
      svgEl("text", { x: W - m.r + 22, y: m.t + 20 + k * 18, style: "font-size:11px;fill:" + cssv("--text-primary") }, svg).textContent = s.label;
    });
  }
  renderers.agenticExtra = function () {
    $$("#pear-ep button").forEach((b) => {
      b.setAttribute("aria-pressed", String(Number(b.dataset.v) === pear.ep));
      b.onclick = () => { pear.ep = Number(b.dataset.v); pear.i = 0; $$("#pear-ep button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); renderBoard(); };
    });
    $("#pear-prev").onclick = () => { pear.i = Math.max(0, pear.i - 1); renderBoard(); };
    $("#pear-next").onclick = () => { pear.i = Math.min(D.pear.boards[pear.ep].rows.length - 1, pear.i + 1); renderBoard(); };
    $("#pear-play").onclick = () => {
      if (pear.timer) { clearInterval(pear.timer); pear.timer = null; $("#pear-play").textContent = "Play rounds"; return; }
      $("#pear-play").textContent = "Pause";
      pear.timer = setInterval(() => { const n = D.pear.boards[pear.ep].rows.length; pear.i = (pear.i + 1) % n; renderBoard(); }, 1600);
    };
    renderBoard();
    const tb = $("#pear-suite tbody");
    tb.innerHTML = "";
    const paper = { libero_spatial: "85.8%", libero_object: "97.0%", libero_goal: "61.4%" };
    Object.entries(D.pear.by_suite).forEach(([k, v]) => tb.appendChild(h("tr", {}, `<td>${k.replace("libero_", "LIBERO-")}</td><td class="num">${v}</td><td class="num">${paper[k] || "–"}</td>`)));
    const rs = D.pear.round_stats;
    $("#pear-stats").innerHTML = `Over ${rs.rounds} finished rounds: median ${fmt(rs.round_wall_s_p50, 1)} s per round (p90 ${fmt(rs.round_wall_s_p90, 0)} s, max ${fmt(rs.round_wall_s_max, 0)} s); generated tokens median ${rs.gen_tokens_p50}, p90 ${rs.gen_tokens_p90.toLocaleString()}, max ${rs.gen_tokens_max.toLocaleString()}; decode ${rs.decode_tok_s_mean} tokens/s on Thor.`;
    renderTwoArm();
    const at = $("#amp-table tbody");
    at.innerHTML = "";
    D.amp.forEach((a) => at.appendChild(h("tr", {}, `<td>${a.task}</td><td class="num">${a.success}/${a.episodes}</td><td class="num">${fmt(a.calls, 1)}</td><td class="num">${fmt(a.lat_p50, 1)} s / ${fmt(a.lat_p90, 1)} s</td><td class="num">${Math.round(a.model_s).toLocaleString()} s</td><td class="num">${fmt(a.sim_s, 1)} s</td>`)));
  };
})();
