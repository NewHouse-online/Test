(function () {
  // ---- Live verversen van de openbare stand ----
  var live = document.getElementById('live');
  if (live) {
    var secs = parseInt(live.getAttribute('data-refresh'), 10) || 30;
    setInterval(function () {
      if (document.hidden) return;
      fetch(location.pathname + '?partial=1', { cache: 'no-store' })
        .then(function (r) { return r.ok ? r.text() : null; })
        .then(function (html) {
          if (!html) return;
          var before = {};
          live.querySelectorAll('tr[data-id]').forEach(function (tr) { before[tr.dataset.id] = tr.dataset.total; });
          live.classList.add('refreshed');
          live.innerHTML = html;
          live.querySelectorAll('tr[data-id]').forEach(function (tr) {
            if (before[tr.dataset.id] !== undefined && before[tr.dataset.id] !== tr.dataset.total) tr.classList.add('flashrow');
          });
        })
        .catch(function () {});
    }, secs * 1000);
  }

  // ---- Getallen optellen bij laden (podium & kpi's) ----
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.querySelectorAll('[data-count]').forEach(function (el) {
      var target = parseInt(el.getAttribute('data-count'), 10);
      var small = el.querySelector('small');
      if (!target) return;
      var t0 = null, dur = 1100;
      var step = function (ts) {
        if (!t0) t0 = ts;
        var p = Math.min(1, (ts - t0) / dur);
        var v = Math.round(target * (1 - Math.pow(1 - p, 3)));
        el.firstChild.nodeValue = v;
        if (p < 1) requestAnimationFrame(step);
      };
      el.firstChild.nodeValue = '0';
      requestAnimationFrame(step);
      void small;
    });
  }

  // ---- Spelers aanvinken bij nieuwe speeldag ----
  var form = document.getElementById('newday');
  if (form) {
    var boxes = form.querySelectorAll('input[name="players[]"]');
    var count = document.getElementById('pickcount');
    var info = document.getElementById('pickinfo');
    var update = function () {
      var n = 0;
      boxes.forEach(function (b) { if (b.checked) n++; });
      count.textContent = n + ' geselecteerd';
      var k = parseInt(form.matches_per_player.value, 10) || 0;
      var boards = parseInt(form.boards.value, 10) || 1;
      if (n >= 2) {
        var matches = Math.floor(n * k / 2);
        var maxB = Math.max(1, Math.floor(n / 3));
        var b = Math.min(boards, maxB);
        info.textContent = n + ' spelers × ' + k + ' wedstrijden = ' + matches + ' wedstrijden. Met ' + b + ' bord(en) tegelijk ± ' +
          Math.ceil(matches / b) + ' rondes.' + (boards > maxB ? ' (Max. ' + maxB + ' borden tegelijk omdat er per wedstrijd ook een schrijver nodig is.)' : '') +
          ((n * k) % 2 ? ' Eén speler speelt één wedstrijd minder (oneven aantal).' : '');
      } else {
        info.textContent = '';
      }
    };
    form.addEventListener('change', update);
    form.addEventListener('input', update);
    form.querySelectorAll('[data-pick]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var mode = btn.getAttribute('data-pick');
        var ids = (btn.getAttribute('data-ids') || '').split(',');
        boxes.forEach(function (b) {
          b.checked = mode === 'all' ? true : mode === 'none' ? false : ids.indexOf(b.value) !== -1;
        });
        update();
      });
    });
    update();
  }

  // ---- Uitslag invoeren: legs + puntenvoorbeeld ----
  var rf = document.getElementById('resultform');
  if (rf) {
    var p1 = rf.getAttribute('data-p1'), p2 = rf.getAttribute('data-p2');
    var W = parseInt(rf.getAttribute('data-w'), 10);
    var shortT = JSON.parse(rf.getAttribute('data-short') || '[]');
    var finT = JSON.parse(rf.getAttribute('data-finish') || '[]');
    var ptsT = JSON.parse(rf.getAttribute('data-points') || '{}');
    var p180 = parseInt(rf.getAttribute('data-p180'), 10) || 0;
    var names = {}; names[p1] = rf.getAttribute('data-n1'); names[p2] = rf.getAttribute('data-n2');
    var shortPts = function (d) { var b = 0; shortT.forEach(function (r) { if (d && d <= r.max_darts) b = Math.max(b, r.points); }); return b; };
    var finPts = function (f) { var b = 0; finT.forEach(function (r) { if (f && f >= r.min) b = Math.max(b, r.points); }); return b; };
    var preview = document.getElementById('preview');

    var calc = function () {
      var legs = { }; legs[p1] = 0; legs[p2] = 0;
      var bonus = {}; bonus[p1] = 0; bonus[p2] = 0;
      var decided = false;
      rf.querySelectorAll('.leg').forEach(function (row) {
        var checked = row.querySelector('input[type=radio]:checked');
        var win = checked ? checked.value : '0';
        var d = parseInt(row.querySelector('input[name^=darts]').value, 10) || 0;
        var f = parseInt(row.querySelector('input[name^=finish]').value, 10) || 0;
        row.classList.toggle('leg-disabled', decided && win === '0');
        var out = row.querySelector('.leg-bonus');
        out.textContent = '';
        if (win !== '0') {
          legs[win]++;
          var sb = shortPts(d), fb = finPts(f);
          bonus[win] += sb + fb;
          var parts = [];
          if (sb) parts.push('+' + sb + ' snelle leg');
          if (fb) parts.push('+' + fb + ' finish');
          if (parts.length) out.textContent = '🎯 ' + names[win] + ': ' + parts.join(', ');
        }
        if (legs[p1] >= W || legs[p2] >= W) decided = true;
      });
      [p1, p2].forEach(function (p) {
        var inp = rf.querySelector('input[name="s180[' + p + ']"]');
        bonus[p] += (parseInt(inp.value, 10) || 0) * p180;
      });
      if (!legs[p1] && !legs[p2]) { preview.textContent = ''; return; }
      var txt = names[p1] + ' ' + legs[p1] + ' - ' + legs[p2] + ' ' + names[p2];
      if (decided) {
        var t1 = (ptsT[legs[p1] + '-' + legs[p2]] || 0) + bonus[p1];
        var t2 = (ptsT[legs[p2] + '-' + legs[p1]] || 0) + bonus[p2];
        txt += '  →  ' + names[p1] + ' ' + t1 + ' pnt, ' + names[p2] + ' ' + t2 + ' pnt';
      } else {
        txt += '  (nog bezig)';
      }
      preview.textContent = txt;
    };
    rf.addEventListener('input', calc);
    rf.addEventListener('change', calc);
    calc();
  }
})();
