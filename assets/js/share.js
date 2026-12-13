// Worker-facing offer view. Mobile-first. Immutable snapshot when shared.
(function () {
  'use strict';
  var U = MiraiUI, S = MiraiSummary;

  MiraiSeed.seed(MiraiStore, false);

  var params = new URLSearchParams(location.search);
  var id = params.get('id');
  var state = { lang: U.getLang(), mode: 'current', modeTouched: false };
  var offer = id ? MiraiStore.getOffer(id) : null;

  function source() {
    // Snapshot is immutable: later employer edits never change a shared view.
    if (offer && offer.snapshot) {
      return { inputs: offer.snapshot.inputs, selected: offer.snapshot.selected,
        meta: { company: offer.snapshot.company, job: offer.snapshot.job, location: offer.snapshot.location },
        improvement: offer.improvement, status: offer.snapshot.status || 'ready', isSnapshot: true, capturedAt: offer.snapshot.capturedAt };
    }
    if (offer) {
      // workers see only the preferred scenario (or the legacy working selection)
      var scn = MiraiStore.preferredScenario(offer);
      var imp = offer.improvement;
      return { inputs: offer.inputs, selected: scn && scn.arr ? scn.arr : null,
        scenario: scn,
        meta: { company: offer.company, job: offer.job, location: offer.location },
        details: offer.details || {},
        improvement: scn ? {
          selected: scn.arr,
          housing: { mode: (scn.modes && scn.modes.housing) || (imp.housing && imp.housing.mode) },
          transport: { mode: (scn.modes && scn.modes.transport) || (imp.transport && imp.transport.mode) },
          oncostPct: scn.oncostPct != null && scn.oncostPct !== '' ? scn.oncostPct : imp.oncostPct,
          marginalPct: scn.marginalPct != null && scn.marginalPct !== '' ? scn.marginalPct : imp.marginalPct,
          workers: scn.workers || imp.workers, replacementCost: scn.replacementCost || imp.replacementCost
        } : imp,
        status: offer.status, isSnapshot: false };
    }
    return null;
  }

  function render() {
    MiraiSeed.seed(MiraiStore, false);
    offer = id ? MiraiStore.getOffer(id) : null;
    var app = document.getElementById('app');

    if (!offer) {
      app.innerHTML = '<div class="worker-topbar"><a class="slogo" href="../index.html"><span class="brand-mark">MIRAI</span></a></div>' +
        '<div class="panel empty-state">Offer not found.</div>';
      return;
    }
    var src = source();
    var hasProposal = !!(src.selected && (src.selected.salary > 0 || src.selected.housing > 0 || src.selected.transport > 0));
    if (!hasProposal) state.mode = 'current';
    else if (!state.modeTouched) state.mode = 'proposed'; // shared offers open on the improved terms

    // Snapshot views compute from the frozen calc context; draft previews use live settings.
    var impForCalc = src.isSnapshot && offer.snapshot.calcCtx ? {
      housing: { mode: offer.snapshot.calcCtx.housingMode }, transport: { mode: offer.snapshot.calcCtx.transportMode },
      oncostPct: offer.snapshot.calcCtx.oncostPct, marginalPct: offer.snapshot.calcCtx.marginalPct,
      selected: src.selected
    } : offer.improvement;
    var m = S.model({ inputs: src.inputs, improvement: impForCalc, meta: src.meta, status: src.status }, state.mode);
    m.company = src.meta.company; m.job = src.meta.job; m.location = src.meta.location;
    m.status = src.status;
    m.details = src.details || (offer && offer.details) || {};
    if (src.scenario && src.scenario.name) m.scenarioName = src.scenario.name;

    var h = '<div class="worker-topbar">' +
      '<a class="slogo" href="../index.html"><span class="brand-mark">MIRAI</span></a>' +
      '<div class="lang-switch" role="group" aria-label="Language">' +
        '<button type="button" class="lang-btn" data-sumlang="ja">日本語</button>' +
        '<button type="button" class="lang-btn" data-sumlang="en">EN</button>' +
        '<button type="button" class="lang-btn" data-sumlang="id">ID</button>' +
      '</div></div>';

    if (hasProposal) {
      h += '<div style="display:flex;justify-content:center;margin-bottom:14px"><div class="seg" role="group">' +
        '<button type="button" class="seg-btn" data-mode="current">' + U.esc(U.t('s3.current', state.lang)) + '</button>' +
        '<button type="button" class="seg-btn" data-mode="proposed">' + U.esc(U.t('s3.proposed', state.lang)) + '</button></div></div>';
    }

    h += '<div class="phone-wrap">' + S.phoneHTML(m, state.lang) + '</div>';

    h += '<div class="worker-actions">' +
      '<button type="button" class="btn" id="wCopy">' + U.icon('copy') + U.esc(U.t('s3.copy', state.lang)) + '</button>' +
      '<button type="button" class="btn btn-primary" id="wPdf">' + U.icon('download') + U.esc(U.t('s3.pdf', state.lang)) + '</button>' +
      '</div>';
    if (src.isSnapshot) h += '<p class="local-note">' + U.esc(U.tp('s3.lastShared', { date: U.fmtDate(src.capturedAt, state.lang) }, state.lang)) + '</p>';
    else h += '<p class="local-note">' + U.esc(U.t('s3.localNote', state.lang)) + '</p>';

    app.innerHTML = h;
    document.title = 'MIRAI — ' + (src.meta.job || 'Offer');

    app.querySelectorAll('[data-sumlang]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-sumlang') === state.lang);
      b.addEventListener('click', function () { state.lang = b.getAttribute('data-sumlang'); render(); });
    });
    app.querySelectorAll('[data-mode]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-mode') === state.mode);
      b.addEventListener('click', function () { state.mode = b.getAttribute('data-mode'); state.modeTouched = true; render(); });
    });
    app.querySelector('#wCopy').addEventListener('click', function () {
      var text = S.workerText(m, state.lang);
      var done = function () { U.toast(U.t('s3.copied', state.lang)); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () { fallback(text); done(); });
      else { fallback(text); done(); }
    });
    app.querySelector('#wPdf').addEventListener('click', function () {
      document.getElementById('a4host').innerHTML = S.a4HTML(m, state.lang);
      window.print();
    });
  }

  function fallback(text) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
  }

  render();
})();
