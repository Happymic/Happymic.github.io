document.addEventListener("DOMContentLoaded", function () {
  if (window.renderMathInElement) {
    renderMathInElement(document.body, { delimiters: [{ left: "\\[", right: "\\]", display: true }, { left: "\\(", right: "\\)", display: false }] });
  }
  document.querySelectorAll(".demo").forEach(function (card) {
    var vids = card.querySelectorAll("video"), rate = 5;
    function apply() { vids.forEach(function (v) { v.playbackRate = rate; }); }
    vids.forEach(function (v) { v.addEventListener("loadedmetadata", apply); v.addEventListener("play", function () { v.playbackRate = rate; }); });
    card.querySelectorAll(".speed button").forEach(function (b) {
      b.addEventListener("click", function () {
        rate = parseFloat(b.dataset.r);
        card.querySelectorAll(".speed button").forEach(function (x) { x.classList.toggle("on", x === b); });
        apply();
      });
    });
  });
});
