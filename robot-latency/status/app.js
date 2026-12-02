(function () {
  var tabs = document.querySelectorAll('.tabs button');
  var sections = document.querySelectorAll('section.tab');

  function show(id, scrollTo) {
    var found = false;
    sections.forEach(function (s) {
      var on = s.id === id;
      s.classList.toggle('on', on);
      if (on) found = true;
    });
    if (!found) { show('overview'); return; }
    tabs.forEach(function (b) { b.classList.toggle('on', b.dataset.tab === id); });
    if (scrollTo) {
      var el = document.getElementById(scrollTo);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      window.scrollTo(0, 0);
    }
  }

  function route() {
    var h = (location.hash || '#overview').slice(1);
    var el = document.getElementById(h);
    if (el && !el.classList.contains('tab')) {
      var sec = el.closest('section.tab');
      if (sec) { show(sec.id, h); return; }
    }
    show(h);
  }

  tabs.forEach(function (b) {
    b.addEventListener('click', function () { location.hash = b.dataset.tab; });
  });
  window.addEventListener('hashchange', route);
  route();

  // Video speed: 5x by default, per card.
  document.querySelectorAll('.demo').forEach(function (card) {
    var vids = card.querySelectorAll('video');
    var rate = 5;
    function apply() { vids.forEach(function (v) { v.playbackRate = rate; }); }
    vids.forEach(function (v) {
      v.addEventListener('loadedmetadata', apply);
      v.addEventListener('play', function () { v.playbackRate = rate; });
    });
    card.querySelectorAll('.speed button[data-r]').forEach(function (b) {
      b.addEventListener('click', function () {
        rate = parseFloat(b.dataset.r);
        card.querySelectorAll('.speed button[data-r]').forEach(function (x) { x.classList.toggle('on', x === b); });
        apply();
      });
    });
    var play = card.querySelector('.speed .play');
    if (play) play.addEventListener('click', function () {
      vids.forEach(function (v) { v.currentTime = 0; v.playbackRate = rate; v.play(); });
    });
  });
})();
