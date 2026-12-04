(function () {
  var tv = document.getElementById('tv');
  var slidesEl = document.getElementById('tv-slides');
  var dotsEl = document.getElementById('tv-dots');
  var titleEl = document.getElementById('tv-title');
  var timerEl = document.getElementById('tv-timer');
  var mode = tv.getAttribute('data-mode');
  var seconds = parseInt(tv.getAttribute('data-seconds'), 10) || 20;
  var titles = JSON.parse(tv.getAttribute('data-titles') || '{}');
  var src = tv.getAttribute('data-src');
  var current = null;      // naam van het actieve scherm
  var shownAt = Date.now();

  function slides() { return Array.prototype.slice.call(slidesEl.querySelectorAll('.slide')); }
  function names() { return slides().map(function (s) { return s.getAttribute('data-slide'); }); }

  function show(name, resetTimer) {
    var list = names();
    if (list.indexOf(name) === -1) name = list[0];
    current = name;
    slides().forEach(function (s) { s.classList.toggle('active', s.getAttribute('data-slide') === name); });
    titleEl.textContent = titles[name] || '';
    dotsEl.innerHTML = list.length > 1 ? list.map(function (n) {
      return '<span class="' + (n === name ? 'on' : '') + '">' + (n === 'stand' ? 'Stand' : 'Wedstrijden') + '</span>';
    }).join('') : '';
    if (resetTimer) {
      shownAt = Date.now();
      timerEl.style.transition = 'none';
      timerEl.style.width = '0%';
      if (list.length > 1) {
        void timerEl.offsetWidth;
        timerEl.style.transition = 'width ' + seconds + 's linear';
        timerEl.style.width = '100%';
      }
    }
  }

  function next() {
    var list = names();
    if (list.length < 2) return;
    tv.classList.remove('quiet');
    show(list[(list.indexOf(current) + 1) % list.length], true);
  }

  // Wisselen van scherm
  setInterval(function () {
    if (names().length > 1 && Date.now() - shownAt >= seconds * 1000) next();
  }, 500);

  // Data verversen (elke 10 seconden)
  function refresh() {
    fetch(src, { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d) return;
        var changedTiming = d.seconds !== seconds;
        mode = d.mode; seconds = d.seconds; titles = d.titles;
        tv.classList.add('quiet');
        slidesEl.innerHTML = d.html;
        show(current, changedTiming);
      })
      .catch(function () {});
  }
  setInterval(refresh, 10000);

  // Klok
  setInterval(function () {
    var d = new Date();
    document.getElementById('tv-time').textContent = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }, 1000);

  // Volledig scherm & cursor verbergen
  var hint = document.getElementById('tv-hint');
  document.addEventListener('click', function () {
    var el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen().catch(function () {});
  });
  setTimeout(function () { hint.classList.add('gone'); }, 6000);
  var idle;
  document.addEventListener('mousemove', function () {
    document.body.classList.remove('nocursor');
    clearTimeout(idle);
    idle = setTimeout(function () { document.body.classList.add('nocursor'); }, 3000);
  });
  document.body.classList.add('nocursor');

  // Eens per 6 uur volledig herladen (pakt eventuele updates op)
  setTimeout(function () { location.reload(); }, 6 * 3600 * 1000);

  show(names()[0], true);
})();
