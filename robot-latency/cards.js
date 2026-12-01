/* One card per experiment: the same questions in the same order, and one loop diagram.
   Also the call-by-call view of one real episode (data in calls.js). */
(function () {
  "use strict";
  const { h, $, $$, svgEl } = window.SITE;
  const ax = (id) => `<a href="https://arxiv.org/abs/${id}">arXiv:${id}</a>`;

  // fam: chip family, colours the chip band (tpu, gpu, edge, cpu)
  const X = [
    { id: "x-agent", goto: "rooms", fam: "tpu", badge: ["measured", "our system"],
      name: "Four rooms, agent path",
      ix: ["Our testbed. Loop from Apple AMP1", "Qwen3.5-9B, Qwen3.6-35B", "Cloud TPU v6e-1, Jetson Thor", "factory 1 of 3 (TPU), 4 of 5 (Thor)"],
      facts: [
        ["Follows", `Apple AMP1 (${ax("2611.09892")}): look, reason, write code, run it. The rooms and the serving are ours.`],
        ["Model", "Qwen3.5-9B (BF16) on the TPU. Qwen3.6-35B-A3B (Q8) on the Thor, used for development."],
        ["Chip", "One Cloud TPU v6e-1 chip, or the Jetson Thor's own GPU."],
        ["Test", "4 MuJoCo rooms at once, in real time. Each room's own checker decides. Limit: 20 calls or 900 s."],
        ["Robot sends", "HTTP POST in OpenAI chat format: the rules and the robot functions, the task, what the last code printed, 2 new camera images."],
        ["Robot gets", "Text with one Python block. The room checks the code, then runs it on the arm."],
        ["Answer arrives", "1.9 to 8.4 s after sending (TPU run below). Almost all of it is the model writing its answer."],
        ["How it is served", "Thor → PC → vllm-mot router → one engine (vLLM on TorchTPU) on the chip. The four robots share this one model."],
        ["Result", "Factory: 1 of 3 on the TPU, 4 of 5 on the Thor. The other rooms: 0 in real time."],
      ],
      dia: { robot: ["Robot", "4 MuJoCo rooms", "on a Jetson Thor"], model: ["Qwen3.5-9B", "vllm-mot + TorchTPU"], chip: "Cloud TPU v6e-1",
             req: ["task, last result,", "2 camera images"], ans: ["Python code", "after 1.9–8.4 s"] } },
    { id: "x-action", goto: "rooms", fam: "edge", badge: ["measured", "our system"],
      name: "Four rooms, action path",
      ix: ["π0.5 as the action model in our rooms", "π0.5 (pi05_libero)", "Jetson Thor", "kitchen 3 of 3"],
      facts: [
        ["Uses", "π0.5 from Physical Intelligence (openpi), the released LIBERO checkpoint."],
        ["Model", "π0.5 pi05_libero (3.35B), openpi JAX."],
        ["Chip", "Jetson Thor GPU. Not yet served from the TPU in this loop."],
        ["Test", "Kitchen room (a LIBERO-10 scene), in real time, 3 seeds."],
        ["Robot sends", "HTTP POST: 2 camera images (front and wrist, 224×224), 8 state numbers, the task sentence."],
        ["Robot gets", "10 actions of 7 numbers each. The arm runs the first 5 at 20 Hz, then asks again."],
        ["Answer arrives", "0.22 to 0.24 s after sending. A new call every 0.55 s."],
        ["Result", "3 of 3 (24, 43 and 41 s)."],
      ],
      dia: { robot: ["Robot", "kitchen room", "on a Jetson Thor"], model: ["π0.5", "openpi JAX"], chip: "Jetson Thor GPU",
             req: ["2 camera images,", "8 state numbers, task"], ans: ["10 arm actions", "after 0.22 s"] } },
    { id: "x-lag", goto: "latency", fam: "edge", badge: ["reproduced", "reproduction"],
      name: "Task success against delay",
      ix: [`VLALagBench (${ax("2611.03103")})`, "π0.5", "Jetson Thor", "471 of 1,000 (paper: 436)"],
      facts: [
        ["Reproduces", `VLALagBench (${ax("2611.03103")}): how much success π0.5 loses when its answer is late and the target moves.`],
        ["Model", "π0.5, released weights, openpi JAX."],
        ["Chip", "Jetson AGX Thor runs the model. LIBERO (MuJoCo) is the simulator."],
        ["Test", "LIBERO-Spatial task 9: put the black bowl on a plate that moves at 0.1 m/s. 200 episodes at each of 5 delays."],
        ["Robot sends", "2 camera images and the joint state, every 5 control steps (50 ms each)."],
        ["Robot gets", "10 actions; the arm runs 5."],
        ["Answer arrives", "After the injected delay d (0 to 200 ms). The arm holds still for ⌈d / 50 ms⌉ steps while the plate moves."],
        ["How it is served", "The model is called inside the same program. The benchmark adds the delay; there is no network."],
        ["Result", "471 of 1,000 episodes, against 436 of 1,000 in the paper (H100)."],
      ],
      dia: { robot: ["Robot", "LIBERO (MuJoCo)", "20 Hz control"], model: ["π0.5", "openpi JAX"], chip: "Jetson AGX Thor",
             req: ["2 camera images,", "joint state"], ans: ["10 actions, arm runs 5", "after the delay d"] } },
    { id: "x-so101", goto: "latency", fam: "cpu", badge: ["simulated", "our simulation"],
      name: "SO-101 arm and a moving cube",
      ix: ["Our own MuJoCo test", "none (scripted)", "PC", "fails once the cube moves 1 cm"],
      facts: [
        ["What", "Our own MuJoCo test with no model: a scripted controller whose view of the cube is delayed."],
        ["Model", "None. A scripted 50 Hz controller."],
        ["Chip", "A PC. The delay is injected."],
        ["Test", "Grasp a 2.5 cm cube riding a plate. 6 cube speeds × 9 delays × 3 modes, 50 episodes each."],
        ["Sends and gets", "Stream: acts at every tick on a view that is d old. Sync: sends one request and waits. Stream + predict: shifts the target by cube speed × d."],
        ["Result", "The grasp fails once the cube moves about 1 cm during the delay. Predicting the cube's position moves that limit out."],
      ],
      dia: { robot: ["SO-101 arm", "MuJoCo"], model: ["scripted", "controller"], chip: "PC, no model",
             req: ["cube position,", "d old"], ans: ["grasp target", "after the delay d"] } },
    { id: "x-tail", goto: "latency", fam: "gpu", badge: ["simulated", "simulation"],
      name: "Same average delay, heavier tail",
      ix: [`Real-Time Chunking (${ax("2506.07339")}) in Kinetix`, "authors' RTC policies", "RTX 3070", "84.8% → 59.7%"],
      facts: [
        ["Uses", `Real-Time Chunking (${ax("2506.07339")}) in the Kinetix simulator, with the authors' checkpoints.`],
        ["Model", "The authors' RTC policies."],
        ["Chip", "RTX 3070 for compute. The delays are synthetic."],
        ["Test", "The mean delay stays at 2 control steps; only the shape of the delay distribution changes. 12,288 episodes per cell."],
        ["Result", "With a heavier tail at the same mean, success falls from 84.8% to 59.7%."],
      ],
      dia: { robot: ["Kinetix", "simulated tasks"], model: ["RTC policy"], chip: "RTX 3070",
             req: ["observation"], ans: ["action chunk", "after a random delay"] } },
    { id: "x-thor", goto: "thor", fam: "edge", badge: ["measured", "our measurement"],
      name: "Engines on the robot's own computer",
      ix: ["openpi JAX against FlashRT", "π0.5", "Jetson Thor", "223.7 ms → 42.0 ms per call"],
      facts: [
        ["What", "Our measurement: the same π0.5 on a Jetson Thor with stock openpi JAX and with FlashRT, an optimized engine with FP16, FP8 and NVFP4 builds."],
        ["Model", "π0.5, the same checkpoint for every engine."],
        ["Chip", "Jetson AGX Thor, 120 W mode."],
        ["Test", "Time per call: 1,000 calls per build on real LIBERO frames. Then the closed loop above on the same 200 episodes per delay."],
        ["Answer arrives", "openpi JAX 223.7 ms (the arm waits 5 control steps). FlashRT FP16 71.5 ms (2 steps), FP8 42.0 ms (1), NVFP4 23.8 ms (1)."],
        ["Result", "FP8 is the best choice: 111 of 200 at its own delay."],
      ],
      dia: { robot: ["Robot", "LIBERO (MuJoCo)"], model: ["π0.5", "openpi JAX or FlashRT"], chip: "Jetson AGX Thor",
             req: ["2 camera images,", "joint state"], ans: ["10 actions", "after 24–224 ms"] } },
    { id: "x-tpucall", goto: "tpu", fam: "tpu", badge: ["measured", "our measurement"],
      name: "One π0.5 call: TPU chip against B200 GPU",
      ix: ["Same openpi code on both chips", "π0.5 (3.35B)", "TPU v6e-1, B200", "22.65 ms against 33.98 ms"],
      facts: [
        ["What", "Our measurement: the same openpi code and checkpoint on one TPU chip and on one B200 GPU."],
        ["Model", "π0.5 pi05_libero (3.35B), 10 denoising steps, one robot."],
        ["Chip", "TPU v6e-1 (europe-west4) and one B200 in a shared server."],
        ["Test", "200 timed calls per stage. No robot and no network: the model is called directly."],
        ["Result", "A whole call takes 22.65 ms on the v6e and 33.98 ms on the B200 (same JAX version)."],
      ],
      dia: { robot: ["Test program", "no robot"], model: ["π0.5", "openpi JAX"], chip: "TPU v6e-1 or B200",
             req: ["images and state"], ans: ["10 actions", "after 22.65 ms (v6e)"] } },
    { id: "x-three", goto: "tpu", fam: "tpu", badge: ["measured", "our measurement"],
      name: "Three robot models on one TPU chip",
      ix: ["Our sharing test", "π0.5, V-JEPA 2-AC, OpenWAM", "TPU v6e-1", "π0.5 p99 18.9 ms with a timetable"],
      facts: [
        ["What", "Our test: three released models loaded on one chip and running at the same time."],
        ["Model", "π0.5, the V-JEPA 2-AC planner and OpenWAM."],
        ["Chip", "One TPU v6e-1 chip. 24.3 of 31.24 GiB of memory used."],
        ["Test", "π0.5 is called every 100 ms, 1,000 calls per mode, while the other two models run."],
        ["How it is served", "One program holds the three models. A fixed timetable decides which one runs when."],
        ["Result", "With the timetable π0.5 is as fast as when alone (p99 18.9 ms). Without it: 66.4 ms."],
      ],
      dia: { robot: ["Test program", "a π0.5 call", "every 100 ms"], model: ["π0.5 + V-JEPA 2-AC", "+ OpenWAM"], chip: "one TPU v6e-1",
             req: ["images and state"], ans: ["10 actions", "p99 18.9 ms"] } },
    { id: "x-gpucall", goto: "gpu", fam: "gpu", badge: ["measured", "measured and published"],
      name: "One π0.5 call on each device",
      ix: ["Per-call time by device", "π0.5", "9 GPUs, TPU, Thor", "B200 43.5 ms, v6e 32.5 ms"],
      facts: [
        ["What", "The time of one π0.5 call on each device, against the 50 ms control step the arm waits in."],
        ["Chips", "Ours: B200, TPU v6e-1, Jetson Thor. From the VLALagBench repo's own tool: H100, RTX 5090, 4090, 3090, A40, L4."],
        ["Result", "B200 43.5 ms and TPU v6e 32.5 ms for the same code (Policy.infer)."],
      ] },
    { id: "x-gpushare", goto: "gpu", fam: "gpu", badge: ["measured", "our measurement"],
      name: "Two models sharing one GPU",
      ix: ["Our sharing test, synthetic models", "random weights, real shapes", "RTX 3070, B200", "1.2 to 2.1× slower"],
      facts: [
        ["What", "Our test: a world-model block next to one planner decode step on the same GPU."],
        ["Model", "Synthetic models with random weights at real shapes: an OpenWAM-shaped block and a Qwen-shaped planner for 8 robots."],
        ["Chip", "RTX 3070 (scaled down) and B200 (full size)."],
        ["Test", "100,000 requests per setup."],
        ["Result", "The world-model block runs 1.2 to 2.1 times slower than when alone."],
      ] },
    { id: "x-pear", goto: "agentic", fam: "edge", badge: ["reproduced", "reproduction"],
      name: "PEAR: a reasoning model drives the robot",
      ix: [`PEAR, MIT (${ax("2611.18562")})`, "Qwen3.8-27B-PEAR", "Jetson Thor", "19 of 21 episodes"],
      facts: [
        ["Reproduces", `PEAR (MIT, ${ax("2611.18562")}): Qwen3.8-27B trained in simulation to drive a robot directly. Camera frames in, next arm pose out.`],
        ["Model", "The released PEAR weights (Qwen3.8-27B, LIBERO), Q8 GGUF, llama.cpp with a draft model."],
        ["Chip", "Jetson Thor runs the model. LIBERO runs on a PC."],
        ["Test", "LIBERO, 21 episodes. The simulator is paused while the model thinks."],
        ["Robot sends", "The new camera image. All earlier rounds stay in the prompt, which grows to as much as 258,000 tokens."],
        ["Robot gets", "The model's reasoning, then one small arm motion."],
        ["Answer arrives", "About 3 minutes per round, at 15.8 to 18.3 tokens per second."],
        ["Result", "19 of 21 episodes."],
      ],
      dia: { robot: ["Robot", "LIBERO on a PC", "paused while thinking"], model: ["Qwen3.8-27B-PEAR", "llama.cpp"], chip: "Jetson Thor",
             req: ["camera image", "+ all earlier rounds"], ans: ["reasoning + one motion", "after about 3 min"] } },
    { id: "x-twoarm", goto: "agentic", fam: "cpu", badge: ["simulated", "our simulation"],
      name: "Two arms sharing one slow planner",
      ix: ["Our own MuJoCo test", "stub planner", "virtual clock", "61% shared, 100% with one each"],
      facts: [
        ["What", "Our own MuJoCo test: two arms ask one planner which cube to take next."],
        ["Model", "No real model: a stub planner that answers after a fixed delay of 0 to 8 s."],
        ["Chip", "MuJoCo with a virtual clock; checked in real time on a Jetson Thor."],
        ["Test", "Two SO-101 arms sort cubes from a belt at 5 cm/s. 50 episodes per point."],
        ["Result", "At 4 s per answer and one shared planner the arms sort 61% of the cubes; with one planner per arm, 100%."],
      ] },
    { id: "x-amp", goto: "agentic", fam: "edge", badge: ["reproduced", "reproduction"],
      name: "AMP1 harness with an open model",
      ix: [`Apple AMP1 (${ax("2611.09892")})`, "Qwen3.6-35B-A3B", "Jetson Thor", "7 of 16 episodes"],
      facts: [
        ["Reproduces", `Apple AMP1 (${ax("2611.09892")}): a general model controls the arm by writing Python at every round. No robot training.`],
        ["Model", "Qwen3.6-35B-A3B (Q8), llama.cpp, reasoning off."],
        ["Chip", "Jetson Thor runs the model. CaP-Gym (robosuite) runs on a PC."],
        ["Test", "3 tasks, 16 episodes. The simulator is paused while the model thinks."],
        ["Robot sends", "The whole history again at every call: 30,000 to 43,000 tokens."],
        ["Robot gets", "Python code for the next step."],
        ["Answer arrives", "8 to 18 s per call (median per task); 43 to 61 calls per episode."],
        ["Result", "7 of 16 episodes. Model time is 9 to 21 times the motion time."],
      ],
      dia: { robot: ["Robot", "CaP-Gym on a PC", "paused while thinking"], model: ["Qwen3.6-35B-A3B", "llama.cpp"], chip: "Jetson Thor",
             req: ["whole history,", "30–43k tokens"], ans: ["Python code", "after 8–18 s"] } },
  ];
  const byId = Object.fromEntries(X.map((x) => [x.id, x]));
  const FAM = { tpu: "var(--fam-tpu)", gpu: "var(--fam-gpu)", edge: "var(--fam-edge)", cpu: "var(--text-muted)" };

  // ---------- loop diagram: robot -> request -> model on a chip -> answer -> robot ----------
  function diagram(x) {
    const d = x.dia;
    const svg = svgEl("svg", { viewBox: "0 0 560 168", role: "img",
      "aria-label": `${d.robot.join(" ")} sends ${d.req.join(" ")} to ${d.model.join(" ")} on ${d.chip} and gets ${d.ans.join(" ")}` });
    const defs = svgEl("defs", {}, svg);
    const mk = svgEl("marker", { id: "ar-" + x.id, viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse" }, defs);
    svgEl("path", { d: "M0,0 L10,5 L0,10 z", fill: "var(--text-secondary)" }, mk);
    const text = (xx, yy, s, o) => { const t = svgEl("text", Object.assign({ x: xx, y: yy, "text-anchor": "middle", "font-size": 12.5, fill: "var(--text-secondary)" }, o || {}), svg); t.textContent = s; return t; };
    const box = (xx, lines) => {
      svgEl("rect", { x: xx, y: 24, width: 168, height: 120, fill: "var(--surface-0)", stroke: "var(--text-secondary)", "stroke-width": 1 }, svg);
      lines.forEach((s, i) => text(xx + 84, 50 + i * 19, s, i === 0 ? { "font-size": 14.5, "font-weight": 600, fill: "var(--text-primary)" } : {}));
    };
    box(6, d.robot);
    box(386, d.model);
    svgEl("rect", { x: 386, y: 114, width: 168, height: 30, fill: "var(--accent-fill)", stroke: FAM[x.fam], "stroke-width": 1.6 }, svg);
    text(470, 134, d.chip, { "font-size": 12.5, "font-weight": 600, fill: "var(--text-primary)" });
    svgEl("line", { x1: 178, y1: 62, x2: 382, y2: 62, stroke: "var(--text-secondary)", "stroke-width": 1.3, "marker-end": `url(#ar-${x.id})` }, svg);
    d.req.forEach((s, i) => text(280, 54 - (d.req.length - 1 - i) * 16, s, { fill: "var(--text-primary)" }));
    svgEl("line", { x1: 382, y1: 104, x2: 178, y2: 104, stroke: "var(--text-secondary)", "stroke-width": 1.3, "marker-end": `url(#ar-${x.id})` }, svg);
    d.ans.forEach((s, i) => text(280, 122 + i * 16, s, i === 0 ? { fill: "var(--text-primary)" } : { "font-size": 12 }));
    text(280, 80, "sends", { "font-size": 10.5, fill: "var(--text-muted)" });
    text(280, 98, "gets", { "font-size": 10.5, fill: "var(--text-muted)" });
    return svg;
  }
  function facts(x) {
    const dl = h("dl", { class: "xfacts" });
    x.facts.forEach(([k, v]) => { dl.appendChild(h("dt", {}, k)); dl.appendChild(h("dd", {}, v)); });
    return dl;
  }
  $$(".xcard[data-exp]").forEach((el) => {
    const x = byId[el.dataset.exp];
    if (!x) return;
    el.id = x.id;
    if (x.dia) { const w = h("div", { class: "xdia" }); w.appendChild(diagram(x)); el.appendChild(w); } else el.classList.add("nodia");
    el.appendChild(facts(x));
  });
  $$(".xdia-only[data-exp]").forEach((el) => { const x = byId[el.dataset.exp]; if (x && x.dia) el.appendChild(diagram(Object.assign({}, x, { id: x.id + "-o" }))); });

  // ---------- index of experiments (overview) ----------
  const tb = $("#x-index tbody");
  if (tb) X.forEach((x) => {
    const tr = h("tr", {}, `<td><a href="#${x.id}" data-goto="${x.id}"><b>${x.name}</b></a><br><span class="badge ${x.badge[0]}">${x.badge[1]}</span></td>
      <td>${x.ix[0]}</td><td>${x.ix[1]}</td><td>${x.ix[2]}</td><td>${x.ix[3]}</td>`);
    tb.appendChild(tr);
  });

  // ---------- one real episode, call by call ----------
  const C = window.CALLS;
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const cut = (s, n) => (s.length > n ? s.slice(0, n).trimEnd() + " …" : s);
  const f1 = (v) => Number(v).toFixed(1);
  const f2 = (v) => Number(v).toFixed(2);
  const num = (v) => Number(v).toLocaleString("en-US");
  function bar(total, segs, ticks) {
    const b = h("div", { class: "cv-bar" });
    segs.forEach((s) => { const e = h("span", { class: "cv-seg " + s.cls, title: s.title || "" }); e.style.left = (100 * s.a / total) + "%"; e.style.width = Math.max(0.25, 100 * (s.b - s.a) / total) + "%"; b.appendChild(e); });
    const ax2 = h("div", { class: "cv-axis" });
    ticks.forEach((t) => { const e = h("span", {}, t + " s"); e.style.left = (100 * t / total) + "%"; ax2.appendChild(e); });
    const w = h("div", { class: "cv-barwrap" }); w.appendChild(b); w.appendChild(ax2);
    return w;
  }
  const tickList = (total, step) => { const o = []; for (let t = 0; t <= total + 1e-6; t += step) o.push(t); return o; };

  const agentBox = $("#cv-agent");
  if (agentBox && C) {
    const a = C.agent;
    agentBox.appendChild(h("p", { class: "cv-sum" }, `<b>${a.model}</b> on ${a.chip}. Room: ${a.room}. ${a.turns} calls, done in <b>${f1(a.episode_s)} s</b>: ${f1(a.model_wait_s)} s waiting for the model, ${f1(a.exec_s)} s running its code.`));
    const segs = [];
    a.calls.forEach((c) => {
      segs.push({ a: c.sent_s, b: c.got_s, cls: "wait", title: `call ${c.n}: waiting for the model ${f2(c.took_s)} s` });
      segs.push({ a: c.run_from_s, b: c.run_to_s, cls: "run", title: `call ${c.n}: arm runs the code ${f2(c.run_s)} s` });
    });
    agentBox.appendChild(bar(a.episode_s, segs, tickList(a.episode_s, 10)));
    agentBox.appendChild(h("p", { class: "small cv-key" }, `<span class="cv-sw wait"></span> waiting for the model &nbsp; <span class="cv-sw run"></span> arm runs the code it got &nbsp; <span class="cv-sw gap"></span> taking camera images and building the next request`));
    a.calls.forEach((c) => {
      const el = h("details", c.n === 2 ? { class: "cv-call", open: "" } : { class: "cv-call" });
      const badge = c.deadline_s == null ? "" : ` <span class="badge ${c.late ? "fail" : "ok"}">${c.late ? "late" : "in time"}</span>`;
      const dl = c.deadline_s == null ? "" : `${badge} <span class="small">the next red cube leaves the arm's reach ${f1(c.deadline_s)} s after sending</span>`;
      const imgs = c.images.map((i) => `<figure><img loading="lazy" src="${i.src}" alt="${i.cam} image sent in call ${c.n}"><figcaption>${i.cam}</figcaption></figure>`).join("");
      const rc = c.robot_calls.map((r) => `${r.call} ${f2(r.s)} s`).join(", ");
      el.innerHTML = `<summary><b>Call ${c.n}</b> &nbsp; sent at ${f1(c.sent_s)} s → answer at ${f1(c.got_s)} s (${f2(c.took_s)} s later, ${c.output_tokens} tokens) → arm ran it for ${f2(c.run_s)} s${badge}</summary>
        <div class="cv-body">
        <div class="cv-imgs">${imgs}</div>
        <div class="cv-io">
          <div class="cv-row"><span class="cv-k">Robot sent</span><span><b>at ${f1(c.sent_s)} s</b> · the task, the robot functions, what the last code printed, 2 new images · ${num(c.prompt_tokens)} tokens, ${c.request_kb} kB${c.images_in_request > 2 ? `, ${c.images_in_request} images with the earlier ones` : ""}</span></div>
          <div class="cv-row"><span class="cv-k">Robot got</span><span><b>at ${f1(c.got_s)} s</b>, ${f2(c.took_s)} s later · ${c.output_tokens} tokens${dl}</span></div>
          <div class="cv-row small"><span class="cv-k"></span><span>On the server: ${f2(c.server_first_token_s)} s until the first token, ${f2(c.server_writing_s)} s writing, ${f2(c.outside_server_s)} s network. ${c.in_flight} other call${c.in_flight === 1 ? "" : "s"} in flight.</span></div>
          <pre class="cv-code">${esc(c.reply)}</pre>
          <div class="cv-row"><span class="cv-k">Robot ran it</span><span><b>${f1(c.run_from_s)} to ${f1(c.run_to_s)} s</b> (${f2(c.run_s)} s): ${rc}</span></div>
          <pre class="cv-out">${esc(cut(c.printed, 330))}</pre>
        </div></div>`;
      agentBox.appendChild(el);
    });
  }
  const actBox = $("#cv-action");
  if (actBox && C) {
    const a = C.action;
    actBox.appendChild(h("p", { class: "cv-sum" }, `<b>π0.5</b> on the ${a.chip}. Room: ${a.room}. ${a.n_calls} calls, done in <b>${f1(a.episode_s)} s</b>. Each answer takes ${f2(a.took_min_s)} to ${f2(a.took_max_s)} s; a new call starts every ${f2(a.gap_p50_s)} s.`));
    const asegs = [];
    a.calls.forEach((c, i) => {
      const got = c.sent_s + c.took_s, next = i + 1 < a.calls.length ? a.calls[i + 1].sent_s : a.episode_s;
      asegs.push({ a: c.sent_s, b: got, cls: "wait", title: `call ${c.n}: waiting for the model ${c.took_s} s` });
      asegs.push({ a: got, b: Math.min(next, got + 0.25), cls: "run", title: `call ${c.n}: arm runs 5 actions (0.25 s)` });
    });
    actBox.appendChild(bar(a.episode_s, asegs, tickList(a.episode_s, 5)));
    actBox.appendChild(h("p", { class: "small cv-key" }, `<span class="cv-sw wait"></span> waiting for the model (${a.n_calls} short waits) &nbsp; <span class="cv-sw run"></span> arm runs the 5 actions it got (0.25 s) &nbsp; <span class="cv-sw gap"></span> taking new camera images. This bar is ${f1(a.episode_s)} s long; the agent's bar above is ${f1(C.agent.episode_s)} s long.`));
    const c = a.calls[0], c2 = a.calls[1];
    const el = h("details", { class: "cv-call", open: "" });
    el.innerHTML = `<summary><b>Call 1</b> &nbsp; sent at ${f2(c.sent_s)} s → answer at ${f2(c.sent_s + c.took_s)} s (${f2(c.took_s)} s later) → arm ran 5 actions (0.25 s)</summary>
      <div class="cv-body">
      <div class="cv-imgs"><figure><img loading="lazy" src="${a.image}" alt="front camera image sent to pi0.5"><figcaption>front camera, as sent</figcaption></figure></div>
      <div class="cv-io">
        <div class="cv-row"><span class="cv-k">Robot sent</span><span><b>at ${f2(c.sent_s)} s</b> · 2 camera images (front and wrist, 224×224), 8 state numbers (hand position, hand rotation, gripper), the task: "${a.task}"</span></div>
        <div class="cv-row"><span class="cv-k">Robot got</span><span><b>at ${f2(c.sent_s + c.took_s)} s</b>, ${f2(c.took_s)} s later · 10 actions of 7 numbers each (hand motion, hand rotation, gripper)</span></div>
        <div class="cv-row"><span class="cv-k">Robot ran it</span><span>the first 5 actions at 20 Hz (0.25 s), then sent call 2 at ${f2(c2.sent_s)} s with new images</span></div>
        <div class="cv-row small"><span class="cv-k"></span><span>The action values themselves were not saved in this run; the times are from its log.</span></div>
      </div></div>`;
    actBox.appendChild(el);
  }
})();
