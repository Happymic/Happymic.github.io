/* Under the 2x2 video: what each robot is doing at the video's current time, what it last sent,
   what it last got, what its arm last did, and which requests the TPU is answering.
   Data: live.js, generated from the run's own logs. */
(function () {
  "use strict";
  const L = window.LIVE, box = document.getElementById("live-2x2"), v = document.getElementById("v-2x2");
  if (!L || !box || !v) return;
  const ROOMS = ["kitchen", "factory", "workbench", "assembly"];
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const f1 = (x) => Number(x).toFixed(1);
  const num = (x) => Number(x).toLocaleString("en-US");
  const clock = (tau) => new Date((L.t0_epoch + tau) * 1000).toISOString().slice(11, 19);
  const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : NaN; };
  const reqs = {}, arm = {};
  ROOMS.forEach((r) => { reqs[r] = L.requests.filter((q) => q.room === r); arm[r] = L.calls.filter((c) => c.room === r && c.call !== "locate"); });
  const WHY = { max_turns: "all 20 calls used", model_done: "the model said it was done", success: "" };

  // ---- fixed part: where things run, and the whole run in one table
  const sumRows = ROOMS.map((r) => {
    const R = L.rooms[r], code = reqs[r].filter((q) => q.kind === "policy"), loc = reqs[r].filter((q) => q.kind === "locate");
    const res = R.success ? '<span class="badge ok">finished</span>' : `<span class="badge fail">not finished</span> <span class="small">${WHY[R.why] || ""}</span>`;
    return `<tr><td><b>${r}</b></td><td class="num">${code.length}</td><td class="num">${loc.length || "–"}</td><td class="num">${f1(med(code.map((q) => q.recv - q.send)))} s</td><td class="num">${arm[r].length}</td><td>${res}</td></tr>`;
  }).join("");
  box.innerHTML = `
    <div class="tablewrap"><table class="t live-where"><tbody>
      <tr><th>The four simulations (MuJoCo)</th><td>run on the Jetson Thor, in real time</td></tr>
      <tr><th>The model</th><td>${L.model} on ${L.chip}, served by ${L.server}. One model answers all four robots.</td></tr>
      <tr><th>A request travels</th><td>robot on the Thor → PC → Cloud TPU, and the answer comes back the same way</td></tr>
    </tbody></table></div>
    <h4 class="cv-title">The whole run</h4>
    <div class="tablewrap"><table class="t"><thead><tr><th>Robot</th><th class="num">Requests for code</th><th class="num">Requests to find an object</th><th class="num">Median wait for code</th><th class="num">Arm commands run</th><th>Result</th></tr></thead><tbody>${sumRows}</tbody></table></div>
    <h4 class="cv-title">At this moment of the video: <span id="lv-t">0.0 s</span>, <span id="lv-clock"></span> UTC</h4>
    <p class="live-tpu" id="lv-tpu"></p>
    <div class="tablewrap"><table class="t live-t"><thead><tr><th>Robot</th><th>Now</th><th>Last request it sent</th><th>Last answer it got</th><th>Last arm command</th></tr></thead>
      <tbody>${ROOMS.map((r) => `<tr><td><b>${r}</b></td><td id="lv-now-${r}"></td><td id="lv-sent-${r}"></td><td id="lv-got-${r}"></td><td id="lv-arm-${r}"></td></tr>`).join("")}</tbody></table></div>
    <p class="small">The lower table follows the video: press play or drag the video's slider. Everything is read from this run's logs.</p>`;
  const $ = (id) => document.getElementById(id);
  const lastBefore = (a, key, t) => { let out = null; for (const x of a) { if (x[key] <= t) out = x; else if (key === "send" || key === "a") break; } return out; };
  const lastGot = (a, t) => { let out = null; a.forEach((x) => { if (x.recv <= t && (!out || x.recv > out.recv)) out = x; }); return out; };

  function update() {
    const t = v.currentTime || 0;
    $("lv-t").textContent = f1(t) + " s";
    $("lv-clock").textContent = clock(t);
    const fly = L.requests.filter((q) => q.send <= t && t < q.recv);
    const answered = L.requests.filter((q) => q.recv <= t).length;
    $("lv-tpu").innerHTML = (fly.length
      ? `<b>The TPU is answering ${fly.length} request${fly.length === 1 ? "" : "s"} now:</b> ` + fly.map((q) => `${q.room} (${q.kind === "policy" ? "code" : "find “" + esc(q.ask) + "”"}, ${f1(t - q.send)} s so far)`).join(", ") + "."
      : "<b>The TPU is idle now:</b> no request in flight.") + ` Answered so far: ${answered} of ${L.requests.length}.`;
    ROOMS.forEach((r) => {
      const R = L.rooms[r];
      const cur = reqs[r].find((q) => q.send <= t && t < q.recv);
      const armNow = arm[r].find((c) => c.a <= t && t < c.b);
      let now;
      if (t < R.start) now = "starting";
      else if (t >= R.end) now = R.success ? '<span class="badge ok">finished the task</span>' : `<span class="badge fail">stopped, not finished</span><br><span class="small">${WHY[R.why] || ""}</span>`;
      else if (cur) now = `waiting for the TPU<br><span class="small">${f1(t - cur.send)} s so far</span>`;
      else if (armNow) now = `arm runs <code>${esc(armNow.call)}</code>`;
      else now = "between two steps of its code";
      $("lv-now-" + r).innerHTML = now;
      const sent = lastBefore(reqs[r], "send", t);
      $("lv-sent-" + r).innerHTML = !sent ? "–" : (sent.kind === "policy"
        ? `call ${sent.n}: asks for code<br><span class="small">${num(sent.ptok)} tokens, ${sent.imgs} images, ${sent.kb} kB · ${clock(sent.send)}</span>`
        : `asks where the “${esc(sent.ask)}” is<br><span class="small">${num(sent.ptok)} tokens, 1 image · ${clock(sent.send)}</span>`);
      const got = lastGot(reqs[r], t);
      $("lv-got-" + r).innerHTML = !got ? "–" : (got.kind === "policy"
        ? `after ${f1(got.recv - got.send)} s: ${got.otok} tokens of Python<br><code>${esc(got.code[0] || "")}</code>${got.lines > 1 ? ` <span class="small">+ ${got.lines - 1} more lines</span>` : ""}`
        : `after ${f1(got.recv - got.send)} s: a box around the “${esc(got.ask)}”${got.point ? `<br><span class="small">→ point [${got.point.join(", ")}] m</span>` : ""}`);
      const al = lastBefore(arm[r], "a", t);
      $("lv-arm-" + r).innerHTML = !al ? "–" : `<code>${esc(al.call)}${esc(al.args)}</code><br><span class="small">${t < al.b ? "running" : esc(al.out)}</span>`;
    });
  }
  let last = 0, raf = 0;
  const tick = (ts) => { if (ts - last > 150) { last = ts; update(); } if (!v.paused && !v.ended) raf = requestAnimationFrame(tick); };
  v.addEventListener("play", () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); });
  ["timeupdate", "seeked", "loadedmetadata", "pause", "ended"].forEach((e) => v.addEventListener(e, update));
  update();
})();
