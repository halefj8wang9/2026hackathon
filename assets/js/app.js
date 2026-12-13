// Mirai offer editor — 3-step wizard (Understand / Improve / Share).
// Supports:  app.html          new offer
//            app.html?id=...   edit offer
//            app.html?tpl=...  edit template
//            app.html?from=... new offer from template
(function () {
  'use strict';
  var U = MiraiUI, C = MiraiCalc, S = MiraiSummary;

  // Seed BEFORE routing reads the store (fresh profiles get demo data first).
  MiraiSeed.seed(MiraiStore, false);

  // ---------- routing ----------
  var params = new URLSearchParams(location.search);
  var offerId = params.get('id');
  var tplId = params.get('tpl');
  var fromTpl = params.get('from');

  var offer = null, template = null, kind = 'offer';
  if (tplId) {
    template = MiraiStore.getTemplate(tplId);
    kind = 'template';
  } else if (fromTpl) {
    var created = MiraiStore.offerFromTemplate(fromTpl);
    if (created) { history.replaceState(null, '', 'app.html?id=' + created.id); offerId = created.id; offer = created; }
  } else if (offerId) {
    offer = MiraiStore.getOffer(offerId);
  }
  if (kind === 'offer' && !offer) {
    offer = MiraiStore.createOffer({ name: '' });
    history.replaceState(null, '', 'app.html?id=' + offer.id);
  }

  var state = {
    step: 1, maxStep: 1, blockedOnce: false,
    sumLang: localStorage.getItem('mirai.v3.sumlang') || 'en',
    mode: 'current',
    saveTimer: null, optionCards: null
  };

  function doc() { return kind === 'template' ? template : offer; }
  function imp() { return doc().improvement; }

  // ---------- persistence ----------
  function autosave() {
    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(function () {
      MiraiStore.save();
      setSaved();
    }, 450);
  }
  function setSaved() {
    var el = document.getElementById('saveInd');
    if (el) el.innerHTML = '<span style="color:var(--good)">' + U.icon('check', 'inline') + ' ' + U.esc(U.t('c.saved')) + '</span>';
  }
  function persist(mutate) {
    mutate(doc());
    autosave();
  }

  // ---------- collect form values into the doc (inputs are the source of truth) ----------
  // Only fields currently present in the DOM are written back; inputs living on
  // other wizard steps keep their stored values (an absent node must not mean '').
  function collect() {
    persist(function (d) {
      ['name', 'company', 'job', 'location'].forEach(function (k) { d[k] = val('i-' + k, d[k]); });
      var inputs = d.inputs;
      ['base', 'overtime', 'taxesW', 'insuranceW', 'taxesN', 'insuranceN', 'housing', 'utilities', 'transport'].forEach(function (k) {
        inputs[k] = val('i-' + k, inputs[k]);
      });
      var im = d.improvement;
      im.budget = val('i-budget', im.budget);
      im.workers = val('i-workers', im.workers) || '1';
      im.replacementCost = val('i-replacement', im.replacementCost);
      im.oncostPct = val('i-oncost', im.oncostPct);
      im.marginalPct = val('i-marginal', im.marginalPct);
      im.precision = val('sel-precision', im.precision) || '1000';
      if (d.details) {
        Object.keys(d.details).forEach(function (k) {
          var el = document.getElementById('i-det-' + k);
          if (!el) return;
          d.details[k] = el.type === 'checkbox' ? el.checked : el.value.trim();
        });
      }
      im.salary.enabled = checked('ck-salary', im.salary.enabled); im.salary.max = val('i-max-salary', im.salary.max);
      im.housing.enabled = checked('ck-housing', im.housing.enabled); im.housing.max = val('i-max-housing', im.housing.max); im.housing.mode = val('sel-housing-mode', im.housing.mode) || 'reimb';
      im.transport.enabled = checked('ck-transport', im.transport.enabled); im.transport.max = val('i-max-transport', im.transport.max); im.transport.mode = val('sel-transport-mode', im.transport.mode) || 'reimb';
    });
  }
  function val(id, fallback) { var n = document.getElementById(id); return n ? n.value.trim() : (fallback == null ? '' : fallback); }
  function checked(id, fallback) { var n = document.getElementById(id); return n ? n.checked : !!fallback; }
  function parsed() { return C.parseInputs(doc().inputs); }
  function opts() {
    var im = imp();
    return {
      oncostPct: C.parseField(im.oncostPct), marginalPct: C.parseField(im.marginalPct)
    };
  }
  function avail() {
    var im = imp();
    return {
      salary: { enabled: im.salary.enabled, max: C.parseField(im.salary.max).value },
      housing: { enabled: im.housing.enabled, max: C.parseField(im.housing.max).value, mode: im.housing.mode },
      transport: { enabled: im.transport.enabled, max: C.parseField(im.transport.max).value, mode: im.transport.mode }
    };
  }
  function budgetVal() { return C.parseField(imp().budget); }
  function workersN() {
    var v = Math.floor(C.parseField(imp().workers).value || 0);
    return v >= 1 ? v : 1;
  }
  function validation() { return C.validate(parsed(), imp().workers); }

  // ---------- page shell ----------
  function renderShell() {
    var d = doc();
    var title = '<span class="editor-name">' + U.esc(d.name || d.job || (kind === 'template' ? d.name : U.t('s1.new.title'))) + '</span>';
    if (kind === 'offer') title += ' <span class="status-badge st-' + d.status + '">' + U.esc(U.t('status.' + d.status)) + '</span>';
    shellHolder.setTitle(title);
    var p = shellHolder.page;

    var h = '';
    h += '<div class="editor-actions" style="margin-bottom:6px">' +
      '<span class="save-ind" id="saveInd"></span>';
    if (kind === 'offer' && d.status === 'draft') h += '<button type="button" class="btn btn-sm" id="btnReady">' + U.esc(U.t('s1.markReady')) + '</button>';
    if (kind === 'offer' && d.status === 'ready') {
      h += '<button type="button" class="btn btn-sm" id="btnApprove">' + U.esc(U.t('s1.approve')) + '</button>';
      h += '<button type="button" class="btn btn-sm btn-ghost" id="btnUnready">' + U.esc(U.t('status.draft')) + '</button>';
    }
    if (kind === 'offer' && d.status === 'approved') h += '<button type="button" class="btn btn-sm btn-ghost" id="btnUnapprove">' + U.esc(U.t('status.draft')) + '</button>';
    h += '<button type="button" class="btn btn-sm" id="btnSaveTpl">' + U.esc(U.t('s1.saveTemplate')) + '</button>';
    h += '</div>';

    h += progressHTML();

    h += '<div id="stepArea"></div>';
    h += '<div class="step-actions">' +
      '<button type="button" class="btn btn-ghost" id="btnBack">' + U.icon('back') + U.esc(U.t('btn.back')) + '</button>' +
      '<button type="button" class="btn btn-primary" id="btnNext">' + U.esc(U.t('btn.continue')) + U.icon('arrow') + '</button>' +
      '</div>';
    p.innerHTML = h;

    document.getElementById('btnBack').addEventListener('click', function () { go(state.step - 1); });
    document.getElementById('btnNext').addEventListener('click', function () { go(state.step + 1); });
    document.querySelectorAll('.progress-step').forEach(function (b) {
      b.addEventListener('click', function () { go(+b.getAttribute('data-goto')); });
    });
    var br = document.getElementById('btnReady');
    if (br) br.addEventListener('click', function () { persist(function (d) { d.status = 'ready'; }); U.toast(U.t('toast.ready')); renderAll(); });
    var bu = document.getElementById('btnUnready');
    if (bu) bu.addEventListener('click', function () { persist(function (d) { d.status = 'draft'; }); renderAll(); });
    var ba = document.getElementById('btnApprove');
    if (ba) ba.addEventListener('click', function () { persist(function (d) { d.status = 'approved'; d.approvedAt = new Date().toISOString(); }); U.toast(U.t('toast.approved')); renderAll(); });
    var bua = document.getElementById('btnUnapprove');
    if (bua) bua.addEventListener('click', function () { persist(function (d) { d.status = 'draft'; delete d.approvedAt; }); renderAll(); });
    document.getElementById('btnSaveTpl').addEventListener('click', saveTemplateDialog);
  }

  function progressHTML() {
    var steps = [U.t('s1.title'), U.t('s2.title'), U.t('s3.title')];
    var h = '<div class="progress">';
    steps.forEach(function (label, i) {
      var n = i + 1;
      h += '<button type="button" class="progress-step' + (n === state.step ? ' active' : '') + (n < Math.max(state.step, state.maxStep) && n !== state.step ? ' done' : '') + '" data-goto="' + n + '">' +
        '<span class="progress-num">' + (n < state.maxStep || n < state.step ? U.icon('check') : n) + '</span>' +
        '<span class="progress-label">' + U.esc(label) + '</span></button>' + (n < 3 ? '<span class="progress-line"></span>' : '');
    });
    return h + '</div>';
  }

  function go(step) {
    if (step >= 2) {
      collect();
      var v = validation();
      var b = parsed().base;
      if (!b.provided || b.value <= 0 || b.invalid) {
        step = 1;
        var e = document.getElementById('err-base');
        if (e) e.hidden = false;
        state.blockedOnce = true;
        var inp = document.getElementById('i-base');
        if (inp) { inp.classList.add('invalid'); inp.focus(); }
      }
    }
    step = Math.max(1, Math.min(3, step));
    if (step === 3 && !state.modeTouched) { collect(); state.mode = selArr() ? 'proposed' : 'current'; }
    state.step = step;
    if (step > state.maxStep) state.maxStep = step;
    renderAll();
    window.scrollTo({ top: 0 });
  }

  // ---------- step 1 (forms + results) ----------
  function moneyField(id, label, opts) {
    opts = opts || {};
    var out = '<div class="field' + (opts.est ? ' field-est' : '') + '">' +
      '<label for="' + id + '">' + (opts.labelHtml || U.esc(label)) + (opts.req ? ' <span class="req">' + U.esc(U.t('s1.required')) + '</span>' : '') + '</label>' +
      '<div class="money"><span class="yen">¥</span><input type="text" inputmode="numeric" data-money id="' + id + '" value="' + U.esc(doc().inputs[id.replace('i-', '')] || '') + '"' + (opts.ph ? ' placeholder="' + U.esc(opts.ph) + '"' : '') + '></div>';
    if (opts.hint) out += '<p class="hint' + (opts.hintEst ? ' hint-est' : '') + '">' + U.esc(opts.hint) + '</p>';
    if (opts.errId) out += '<p class="field-error" id="' + opts.errId + '" hidden data-i18n="s1.baseError">' + U.esc(U.t('s1.baseError')) + '</p>';
    return out + '</div>';
  }
  function textField(id, label, val0, ph) {
    return '<div class="field"><label for="' + id + '">' + U.esc(label) + '</label>' +
      '<input type="text" id="' + id + '" maxlength="80" value="' + U.esc(val0 || '') + '"' + (ph ? ' placeholder="' + U.esc(ph) + '"' : '') + '></div>';
  }

  function renderStep1() {
    var d = doc();
    var h = templateStartStrip() + '<div class="grid-2"><div>';
    h += '<h2 style="margin-bottom:14px">' + U.esc(U.t('s1.title')) + '</h2><p class="muted small" style="margin-bottom:18px">' + U.esc(U.t('s1.sub')) + '</p>';

    h += '<fieldset class="fgroup"><legend>' + U.esc(U.t('s1.group.meta')) + '</legend>';
    h += textField('i-name', U.t('s1.name'), d.name);
    h += '<div class="field-row">' + textField('i-company', U.t('s1.company'), d.company) + textField('i-job', U.t('s1.job'), d.job) + '</div>';
    h += textField('i-location', U.t('s1.location'), d.location);
    h += '</fieldset>';

    h += '<fieldset class="fgroup"><legend>' + U.esc(U.t('s1.group.pay')) + '</legend>';
    h += moneyField('i-base', U.t('s1.base'), { req: true, ph: '185,000', errId: 'err-base' });
    h += moneyField('i-overtime', U.t('s1.overtime'), { est: true, ph: '28,000', hint: U.t('hint.ot'), hintEst: true });
    h += '</fieldset>';

    h += '<fieldset class="fgroup"><legend>' + U.esc(U.t('s1.group.deduct')) + '</legend><div class="field-row">';
    h += moneyField('i-taxesW', U.t('s1.taxes'), { ph: '12,000', hint: U.t('hint.payroll'), hintEst: true });
    h += moneyField('i-insuranceW', U.t('s1.insurance'), { ph: '29,000', hint: U.t('hint.payroll'), hintEst: true });
    h += '</div></fieldset>';

    h += '<details class="adv"><summary>' + U.esc(U.t('s1.group.deductN')) + '</summary><div><div class="field-row">';
    h += moneyField('i-taxesN', U.t('s1.taxesN'), { hint: U.t('hint.dedN') });
    h += moneyField('i-insuranceN', U.t('s1.insuranceN'), { hint: U.t('hint.dedN') });
    h += '</div></div></details>';

    h += '<fieldset class="fgroup"><legend>' + U.esc(U.t('s1.group.living')) + '</legend><div class="field-row-3">';
    h += moneyField('i-housing', U.t('s1.housing'), { ph: '42,000' });
    h += moneyField('i-utilities', U.t('s1.utilities'), { ph: '9,500' });
    h += moneyField('i-transport', U.t('s1.transport'), { ph: '8,000' });
    h += '</div></fieldset>';

    (function () {
      var d = doc();
      var det = d.details || {};
      h += '<details class="adv"><summary>' + U.esc(U.t('det.title')) + '</summary><div>';
      h += '<p class="hint" style="margin-bottom:10px">' + U.esc(U.t('det.note')) + '</p>';
      h += '<div class="field-row">';
      h += '<div class="field"><label for="i-det-employmentType">' + U.esc(U.t('det.employmentType')) + '</label>' +
        '<select id="i-det-employmentType">' +
        ['', 'fullTime', 'contract', 'dispatch', 'part'].map(function (v) {
          return '<option value="' + v + '"' + ((det.employmentType || '') === v ? ' selected' : '') + '>' + U.esc(v ? U.t('det.type.' + v) : U.t('det.typeUnset')) + '</option>';
        }).join('') + '</select></div>';
      h += '<div class="field"><label for="i-det-effectiveDate">' + U.esc(U.t('det.effectiveDate')) + '</label>' +
        '<input type="date" id="i-det-effectiveDate" value="' + U.esc(det.effectiveDate || '') + '"></div>';
      h += '</div><div class="field-row">';
      h += '<div class="field"><label for="i-det-contractPeriod">' + U.esc(U.t('det.contractPeriod')) + '</label>' +
        '<input type="text" id="i-det-contractPeriod" maxlength="40" value="' + U.esc(det.contractPeriod || '') + '" placeholder="' + U.esc(U.t('det.ph.period')) + '"></div>';
      h += '<div class="field"><label for="i-det-workHours">' + U.esc(U.t('det.workHours')) + '</label>' +
        '<input type="text" id="i-det-workHours" maxlength="40" value="' + U.esc(det.workHours || '') + '" placeholder="' + U.esc(U.t('det.ph.hours')) + '"></div>';
      h += '</div><div class="field-row">';
      h += '<div class="field"><label for="i-det-overtimeHours">' + U.esc(U.t('det.overtimeHours')) + '</label>' +
        '<input type="text" inputmode="decimal" id="i-det-overtimeHours" maxlength="10" value="' + U.esc(det.overtimeHours || '') + '" placeholder="20"></div>';
      h += '<div class="field"><label for="i-det-fixedOvertimeAllowance">' + U.esc(U.t('det.fixedOvertimeAllowance')) + '</label>' +
        '<div class="money"><span class="yen">¥</span><input type="text" inputmode="numeric" data-money id="i-det-fixedOvertimeAllowance" value="' + U.esc(det.fixedOvertimeAllowance || '') + '" placeholder="30,000"></div>' +
        '<p class="hint hint-est">' + U.esc(U.t('det.fixedOtNote')) + '</p></div>';
      h += '</div><div class="field-row">';
      h += '<div class="field"><label for="i-det-bonus">' + U.esc(U.t('det.bonus')) + '</label>' +
        '<div class="money"><span class="yen">¥</span><input type="text" inputmode="numeric" data-money id="i-det-bonus" value="' + U.esc(det.bonus || '') + '" placeholder="0"></div></div>';
      h += '<div class="field"><label for="i-det-transportAllowanceActual">' + U.esc(U.t('det.transportAllowanceActual')) + '</label>' +
        '<div class="money"><span class="yen">¥</span><input type="text" inputmode="numeric" data-money id="i-det-transportAllowanceActual" value="' + U.esc(det.transportAllowanceActual || '') + '" placeholder="8,000"></div></div>';
      h += '</div><div class="field-row">';
      h += '<div class="field"><label class="lever-check" style="padding-top:22px"><input type="checkbox" id="i-det-companyHousing"' + (det.companyHousing ? ' checked' : '') + '> <span>' + U.esc(U.t('det.companyHousing')) + '</span></label></div>';
      h += '<div class="field"><label for="i-det-housingDeduction">' + U.esc(U.t('det.housingDeduction')) + '</label>' +
        '<div class="money"><span class="yen">¥</span><input type="text" inputmode="numeric" data-money id="i-det-housingDeduction" value="' + U.esc(det.housingDeduction || '') + '" placeholder="0"></div></div>';
      h += '</div>';
      h += '<div class="field"><label for="i-det-contact">' + U.esc(U.t('det.contact')) + '</label>' +
        '<input type="text" id="i-det-contact" maxlength="80" value="' + U.esc(det.contact || '') + '" placeholder="HR +81-00-0000-0000"></div>';
      h += '</div></details>';
    })();

    h += '<div style="display:flex;gap:10px;flex-wrap:wrap">';
    h += '<button type="button" class="btn btn-ghost btn-sm" id="btnExample">' + U.esc(U.t('s1.loadExample')) + '</button>';
    h += '<button type="button" class="btn btn-ghost btn-sm" id="btnClear">' + U.esc(U.t('s1.clear')) + '</button>';
    h += '</div><p class="hint" style="margin-top:6px">' + U.esc(U.t('s1.example.note')) + '</p>';
    h += '</div>';

    h += '<div class="results-col"><div id="res1"></div><div id="healthBox"></div></div></div>';

    document.getElementById('stepArea').innerHTML = h;
    U.moneyifyAll(document.getElementById('stepArea'));
    wireInputs('stepArea');
    document.getElementById('btnExample').addEventListener('click', loadExample);
    document.querySelectorAll('[data-tplstart]').forEach(function (b) {
      b.addEventListener('click', function () {
        var blankId = doc().id;
        var created = MiraiStore.offerFromTemplate(b.getAttribute('data-tplstart'));
        if (created) {
          MiraiStore.removeOffer(blankId); // retire the empty draft so it never pollutes the list
          location.href = 'app.html?id=' + encodeURIComponent(created.id);
        }
      });
    });
    document.getElementById('btnClear').addEventListener('click', clearInputs);
    renderRes1();
  }

  // Only shown on a brand-new, still-empty offer: pick a template as the starting
  // point instead of typing everything. Using one retires this blank draft.
  function isEmptyOffer(d) {
    if (!d || kind !== 'offer') return false;
    if (d.name || d.company || d.job || d.location) return false;
    var blank = true;
    Object.keys(d.inputs || {}).forEach(function (k) { if (String(d.inputs[k]).trim() !== '') blank = false; });
    return blank;
  }
  function templateStartStrip() {
    var d = doc();
    if (!isEmptyOffer(d)) return '';
    var tpls = MiraiStore.listTemplates();
    if (!tpls.length) return '';
    var h = '<div class="panel tpl-strip"><p class="panel-title" data-i18n="tpl.startFrom"></p><p class="muted small" data-i18n="tpl.startSub"></p><div class="xpick">';
    tpls.forEach(function (t2) {
      h += '<button type="button" class="xpick-chip" data-tplstart="' + U.esc(t2.id) + '">' + U.esc(t2.name) + '</button>';
    });
    h += '</div></div>';
    return h;
  }

  function loadExample() {
    var ex = { base: '185000', overtime: '28000', taxesW: '12000', insuranceW: '29000', taxesN: '10500', insuranceN: '25900', housing: '42000', utilities: '9500', transport: '8000' };
    persist(function (d) { Object.keys(ex).forEach(function (k) { d.inputs[k] = ex[k]; }); });
    renderAll();
  }
  function clearInputs() {
    persist(function (d) { ['base', 'overtime', 'taxesW', 'insuranceW', 'taxesN', 'insuranceN', 'housing', 'utilities', 'transport'].forEach(function (k) { d.inputs[k] = ''; }); });
    renderStep1();
  }

  // ---------- chart helpers (common scale per group) ----------
  function barFor(sc, scaleMax) {
    var parts = [
      { k: 'taxes', v: sc.taxes }, { k: 'insurance', v: sc.insurance },
      { k: 'housing', v: sc.housing }, { k: 'utilities', v: sc.utilities }, { k: 'transport', v: sc.transport }
    ];
    var gross = Math.max(0, sc.gross || 0);
    var costTotal = parts.reduce(function (a, p) { return a + p.v; }, 0);
    var denom = Math.max(1, scaleMax);
    var deficit = sc.remaining < 0;
    var h = '<div class="bar">';
    if (gross > 0) {
      var compress = costTotal > gross ? gross / costTotal : 1;
      parts.forEach(function (p) {
        if (p.v > 0) h += '<span class="seg-' + p.k + '" style="width:' + (p.v * compress / denom * 100).toFixed(3) + '%" title="' + U.esc(U.t('legend.' + p.k) + ' ' + U.fmtYen(p.v)) + '"></span>';
      });
      if (!deficit && sc.remaining > 0) {
        h += '<span class="seg-remaining" style="width:' + (sc.remaining / denom * 100).toFixed(3) + '%" title="' + U.esc(U.t('legend.remaining') + ' ' + U.fmtYen(sc.remaining)) + '"></span>';
      }
    }
    return h + '</div>';
  }
  function legendHTML(sc) {
    var items = [
      ['taxes', sc.taxes], ['insurance', sc.insurance], ['housing', sc.housing],
      ['utilities', sc.utilities], ['transport', sc.transport], ['remaining', sc.remaining]
    ].filter(function (x) { return x[1] > 0; });
    return '<div class="legend">' + items.map(function (x) {
      return '<span class="legend-item"><span class="legend-dot seg-' + x[0] + '"></span>' + U.esc(U.t('legend.' + x[0]) + ' ' + U.fmtYen(x[1])) + '</span>';
    }).join('') + '</div>';
  }

  // ---------- step 1 results ----------
  function renderRes1() {
    collect();
    var box = document.getElementById('res1');
    if (!box) return;
    var o = parsed(), v = validation(), b = o.base;
    if (!b.provided || b.value <= 0 || b.invalid) {
      box.innerHTML = '<div class="panel empty-state">' + U.esc(b.invalid ? U.t('err.tooLarge') : state.blockedOnce ? U.t('s1.baseError') : U.t('r1.empty')) + '</div>';
      if (state.blockedOnce) { var e0i = document.getElementById('i-base'); if (e0i) e0i.classList.add('invalid'); }
      markInvalid(v);
      renderHealth();
      return;
    }
    var sc = C.scenarios(o);
    var hasOT = o.overtime.provided && o.overtime.value > 0;
    var scaleMax = Math.max(sc.withOT.gross, sc.withoutOT.gross);

    var h = '<div class="panel">';
    h += '<p class="panel-title">' + U.esc(U.t('r1.title')) + ' · ' + U.esc(U.t('r1.permonth')) + '</p>';
    h += '<div class="big-duo">';
    h += '<div class="big-box primary"><p class="big-box-label">' + U.esc(U.t('chart.withoutOT')) + '</p>' +
      '<p class="big-num' + (sc.withoutOT.remaining < 0 ? ' neg' : '') + '">' + U.esc(U.fmtYen(sc.withoutOT.remaining)) + '</p></div>';
    h += '<div class="big-box"><p class="big-box-label">' + U.esc(U.t('chart.withOT')) + '</p>' +
      '<p class="big-num' + (sc.withOT.remaining < 0 ? ' neg' : '') + '">' + U.esc(U.fmtYen(sc.withOT.remaining)) + '</p></div>';
    h += '</div>';

    h += '<div class="chart">';
    h += chartRow(U.t('chart.withoutOT'), sc.withoutOT, scaleMax);
    if (hasOT) h += chartRow(U.t('chart.withOT'), sc.withOT, scaleMax);
    else h += '<p class="hint" style="margin-top:2px">' + U.esc(U.t('chart.sameOT')) + '</p>';
    h += legendHTML(sc.withOT);
    h += '</div>';

    // notes: missing fields, validation warnings, snapshot lock
    var miss = C.missingCore(o);
    var names = { base: U.t('f.base'), taxesW: U.t('f.taxesW'), insuranceW: U.t('f.insuranceW'), housing: U.t('f.housing'), utilities: U.t('f.utilities'), transport: U.t('f.transport') };
    var missList = miss.missing.concat(miss.invalid).filter(function (k) { return k !== 'base'; });
    if (missList.length) h += '<ul class="note-list"><li>' + U.esc(U.tp('r1.missing', { list: missList.map(function (k) { return names[k] || k; }).join(', ') })) + '</li></ul>';
    v.warnings.forEach(function (w) {
      var map = { 'ot-exceeds-base': 'warn.otExceeds', 'deductions-high': 'warn.dedHigh', 'housing-high': 'warn.housingHigh', 'deficit-no-ot': 'r1.deficit' };
      var cls = w.code === 'deficit-no-ot' ? 'danger' : '';
      h += '<ul class="note-list"><li class="' + cls + '">' + U.esc(U.t(map[w.code] || 'warn.dedHigh')) + '</li></ul>';
    });
    if (kind === 'offer' && doc().snapshot) h += '<ul class="note-list"><li class="info">' + U.esc(U.t('warn.sharedLocked')) + '</li></ul>';
    h += '<ul class="note-list"><li class="info">' + U.esc(U.t('r1.excluded')) + '</li></ul>';

    var mr = C.marginalRate(o, { marginalPct: opts().marginalPct });
    h += '<details class="assume"><summary>' + U.esc(U.t('r1.assumptions')) + '</summary>' +
      '<p>' + U.esc(U.t('r1.assume.deductions')) + '</p>' +
      '<p>' + U.esc(U.t('r1.assume.noOTw')) + '</p>' +
      '<p>' + U.esc(U.tp('r1.assume.marginal', { rate: U.fmtPct(mr.rate), source: U.t(mr.source === 'entered' ? 'r1.assume.marginal.entered' : 'r1.assume.marginal.effective') })) + '</p></details>';
    h += '</div>';
    box.innerHTML = h;
    markInvalid(v);
    renderHealth();
  }
  function chartRow(title, sc, scaleMax) {
    return '<div class="chart-row"><div class="chart-head"><span class="chart-title">' + U.esc(title) + '</span>' +
      '<span class="chart-gross">' + U.esc(U.t('chart.gross')) + ' ' + U.esc(U.fmtYen(sc.gross)) + '</span></div>' + barFor(sc, scaleMax) + '</div>';
  }
  function markInvalid(v) {
    ['base', 'overtime', 'taxesW', 'insuranceW', 'taxesN', 'insuranceN', 'housing', 'utilities', 'transport'].forEach(function (k) {
      var inp = document.getElementById('i-' + k);
      if (!inp) return;
      inp.classList.toggle('invalid', v.errors.some(function (e) { return e.field === k; }));
    });
    var w = document.getElementById('i-workers');
    if (w) w.classList.toggle('invalid', v.errors.some(function (e) { return e.field === 'workers'; }));
  }

  // ---------- step 1: offer health check (rule-based, advisory) ----------
  var HC_SEV = ['critical', 'review', 'info', 'ok'];
  function renderHealth() {
    var box = document.getElementById('healthBox');
    if (!box || typeof MiraiHealth === 'undefined') return;
    var th = MiraiStore.getHealthThresholds();
    var r = MiraiHealth.check(doc(), {
      thresholds: th,
      arr: selArr(),
      modes: { housing: imp().housing.mode, transport: imp().transport.mode },
      oncostPct: imp().oncostPct, marginalPct: imp().marginalPct
    });
    var h = '<div class="panel health-panel">' +
      '<div class="health-head"><p class="panel-title">' + U.esc(U.t('hc.title')) +
      ' <span class="hc-counts">' +
      (r.counts.critical ? '<span class="hc-chip critical">' + r.counts.critical + ' ' + U.esc(U.t('hc.critical')) + '</span>' : '') +
      (r.counts.review ? '<span class="hc-chip review">' + r.counts.review + ' ' + U.esc(U.t('hc.review')) + '</span>' : '') +
      (r.counts.info ? '<span class="hc-chip info">' + r.counts.info + ' ' + U.esc(U.t('hc.info')) + '</span>' : '') +
      '<span class="hc-chip ok">' + r.counts.ok + ' ' + U.esc(U.t('hc.ok')) + '</span></span></p></div>' +
      '<p class="muted small" style="margin-bottom:10px">' + U.esc(U.t('hc.note')) + '</p>';

    HC_SEV.forEach(function (sev) {
      var items = r.findings.filter(function (f) { return f.sev === sev; });
      if (!items.length) return;
      items.forEach(function (f) {
        h += '<div class="hc-item ' + sev + '"><span class="hc-dot"></span><div class="hc-body">' +
          '<p class="hc-title">' + U.esc(U.tp('hc.' + f.id + '.title', f.vars)) + '</p>' +
          '<p class="hc-why">' + U.esc(U.tp('hc.' + f.id + '.why', f.vars)) + '</p>' +
          (f.field ? '<button type="button" class="btn btn-ghost btn-sm hc-goto" data-hc-field="' + f.step + '|' + f.field + '">' + U.esc(U.t('hc.goto')) + '</button>' : '') +
          '</div></div>';
      });
    });

    h += '<details class="adv hc-th"><summary>' + U.esc(U.t('hc.thresholdTitle')) + '</summary><div>' +
      '<div class="field-row-3">' +
      '<div class="field"><label for="hc-otShare">' + U.esc(U.t('hc.otShare')) + '</label><input type="text" inputmode="decimal" id="hc-otShare" value="' + th.otShare + '"></div>' +
      '<div class="field"><label for="hc-housingShare">' + U.esc(U.t('hc.housingShare')) + '</label><input type="text" inputmode="decimal" id="hc-housingShare" value="' + th.housingShare + '"></div>' +
      '<div class="field"><label for="hc-transportAbs">' + U.esc(U.t('hc.transportAbs')) + '</label><input type="text" inputmode="decimal" id="hc-transportAbs" value="' + th.transportAbs + '"></div>' +
      '<div class="field"><label for="hc-hourlyFloor">' + U.esc(U.t('hc.hourlyFloor')) + '</label><input type="text" inputmode="decimal" id="hc-hourlyFloor" value="' + th.hourlyFloor + '"></div>' +
      '</div><div style="display:flex;gap:8px">' +
      '<button type="button" class="btn btn-sm" id="hcApply">' + U.esc(U.t('hc.saveTh')) + '</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" id="hcReset">' + U.esc(U.t('hc.resetTh')) + '</button></div>' +
      '<p class="hint" style="margin-top:6px">' + U.esc(U.t('hc.thresholdNote')) + '</p></div></details>';
    h += '</div>';
    box.innerHTML = h;

    box.querySelectorAll('[data-hc-field]').forEach(function (b) {
      b.addEventListener('click', function () {
        var parts = b.getAttribute('data-hc-field').split('|');
        var step = +parts[0], field = parts[1];
        if (state.step !== step) go(step);
        // after go(), reveal parent details if collapsed before focusing
        var el = document.getElementById('i-' + field) || document.getElementById('i-det-' + field);
        if (el) {
          var det = el.closest('details'); if (det && !det.open) det.open = true;
          el.focus();
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      });
    });
    var ap = box.querySelector('#hcApply');
    if (ap) ap.addEventListener('click', function () {
      var v = function (id, fb) { var n = parseFloat((box.querySelector('#' + id).value || '').replace(/[,s]/g, '')); return isFinite(n) && n >= 0 ? n : fb; };
      MiraiStore.setHealthThresholds({ otShare: v('hc-otShare', th.otShare), housingShare: v('hc-housingShare', th.housingShare), transportAbs: v('hc-transportAbs', th.transportAbs), hourlyFloor: v('hc-hourlyFloor', th.hourlyFloor) });
      U.toast(U.t('toast.saved'));
      renderHealth();
    });
    var rz = box.querySelector('#hcReset');
    if (rz) rz.addEventListener('click', function () { MiraiStore.resetHealthThresholds(); renderHealth(); });
  }

  // ---------- step 2 (form) ----------
  function leverRow(key, labelKey, mode) {
    var im = imp()[key];
    var h = '<div class="lever"><label class="lever-check"><input type="checkbox" id="ck-' + key + '"' + (im.enabled ? ' checked' : '') + '> <span>' + U.esc(U.t(labelKey)) + '</span></label>';
    h += '<div class="money lever-max"><span class="yen">¥</span><input type="text" inputmode="numeric" data-money id="i-max-' + key + '" value="' + U.esc(im.max) + '" placeholder="0"></div>';
    if (mode) {
      h += '<div class="field lever-mode" style="margin:0"><select id="sel-' + key + '-mode">' +
        '<option value="reimb"' + (im.mode !== 'allow' ? ' selected' : '') + '>' + U.esc(U.t('s2.modeReimb')) + '</option>' +
        '<option value="allow"' + (im.mode === 'allow' ? ' selected' : '') + '>' + U.esc(U.t('s2.modeAllow')) + '</option>' +
        '</select></div>';
    }
    return h + '</div>';
  }

  function renderStep2() {
    var im = imp();
    var h = '<div class="grid-2"><div>';
    h += '<h2 style="margin-bottom:14px">' + U.esc(U.t('s2.title')) + '</h2><p class="muted small" style="margin-bottom:18px">' + U.esc(U.t('s2.sub')) + '</p>';

    h += '<div class="field"><label for="i-budget">' + U.esc(U.t('s2.budget')) + '</label>' +
      '<div class="money"><span class="yen">¥</span><input type="text" inputmode="numeric" data-money id="i-budget" value="' + U.esc(im.budget) + '" placeholder="25,000"></div>' +
      '<input type="range" class="budget-slider" id="i-budget-slider" min="0" max="60000" step="1000" value="' + U.esc((+String(im.budget).replace(/[^0-9]/g, '') || 0)) + '" aria-label="' + U.esc(U.t('s2.budgetSlider')) + '">' +
      '<p class="hint">' + U.esc(U.t('s2.budgetSliderNote')) + '</p></div>';

    h += '<div class="field"><label for="i-workers">' + U.esc(U.t('s2.workers')) + '</label>' +
      '<input type="text" inputmode="numeric" id="i-workers" value="' + U.esc(im.workers || '1') + '" placeholder="1">' +
      '<p class="hint">' + U.esc(U.t('s2.workersHint')) + '</p></div>';

    h += '<fieldset class="fgroup"><legend>' + U.esc(U.t('s2.avail')) + '</legend><p class="hint" style="margin-bottom:8px">' + U.esc(U.t('s2.availNote')) + '</p>';
    h += leverRow('salary', 's2.raise', false);
    h += leverRow('housing', 's2.housingSub', true);
    h += leverRow('transport', 's2.transportSub', true);
    h += '</fieldset>';

    h += '<details class="adv"><summary>' + U.esc(U.t('adv.title')) + '</summary><div>';
    h += '<div class="field"><label for="i-oncost">' + U.esc(U.t('adv.oncost')) + '</label>' +
      '<div class="money"><input type="text" inputmode="decimal" id="i-oncost" value="' + U.esc(im.oncostPct) + '" placeholder="15"><span class="yen">%</span></div>' +
      '<p class="hint">' + U.esc(U.t('adv.oncostHint')) + '</p></div>';
    h += '<div class="field"><label for="i-marginal">' + U.esc(U.t('adv.marginal')) + '</label>' +
      '<div class="money"><input type="text" inputmode="decimal" id="i-marginal" value="' + U.esc(im.marginalPct) + '" placeholder="18"><span class="yen">%</span></div>' +
      '<p class="hint">' + U.esc(U.t('adv.marginalHint')) + '</p></div>';
    h += '<div class="field"><label for="sel-precision">' + U.esc(U.t('adv.precision')) + '</label>' +
      '<select id="sel-precision">' +
      '<option value="1000"' + ((im.precision || '1000') === '1000' ? ' selected' : '') + '>¥1,000</option>' +
      '<option value="500"' + (im.precision === '500' ? ' selected' : '') + '>¥500</option>' +
      '<option value="100"' + (im.precision === '100' ? ' selected' : '') + '>¥100</option>' +
      '<option value="5000"' + (im.precision === '5000' ? ' selected' : '') + '>¥5,000</option></select>' +
      '<p class="hint">' + U.esc(U.t('adv.precisionHint')) + '</p></div>';
    h += '<div class="field"><label for="i-replacement">' + U.esc(U.t('adv.replacement')) + '</label>' +
      '<div class="money"><span class="yen">¥</span><input type="text" inputmode="numeric" data-money id="i-replacement" value="' + U.esc(im.replacementCost) + '" placeholder="900,000"></div>' +
      '<p class="hint">' + U.esc(U.t('adv.replacementHint')) + '</p></div>';
    h += '</div></details>';
    h += '</div>';

    h += '<div class="results-col"><div id="res2"></div><div id="scnBox"></div><div id="cmpBox"></div><div id="frontierBox"></div></div></div>';
    document.getElementById('stepArea').innerHTML = h;
    U.moneyifyAll(document.getElementById('stepArea'));
    wireInputs('stepArea');
    // budget field <-> slider coupling (real-time recalculation either way)
    var bf = document.getElementById('i-budget'), bs = document.getElementById('i-budget-slider');
    if (bf && bs) {
      bs.addEventListener('input', function () {
        bf.value = (+bs.value).toLocaleString('en-US');
        state.optionCards = null; renderRes2();
        var b2 = document.getElementById('i-budget'); // renderRes2 rebuilds the DOM
        bs = document.getElementById('i-budget-slider');
      });
      bf.addEventListener('input', function () {
        var p = C.parseField(bf.value);
        if (p.provided && !p.invalid) {
          bs.max = Math.max(60000, Math.ceil(p.value / 10000) * 10000);
          bs.value = Math.min(p.value, bs.max);
        }
      });
    }
    state.optionCards = null;
    renderRes2();
  }

  // ---------- step 2: options ----------
  var OPT_NAME = { maxBenefit: 'opt.name.maxBenefit', salaryFocused: 'opt.name.salaryFocused', housingFocused: 'opt.name.housingFocused', balanced: 'opt.name.balanced', custom: 'opt.custom' };
  function sameAmt(a, b) { return a && b && a.salary === b.salary && a.housing === b.housing && a.transport === b.transport; }
  function selArr() {
    var s = imp().selected;
    if (!s || !(s.salary > 0 || s.housing > 0 || s.transport > 0)) return null;
    return { salary: s.salary, housing: s.housing, transport: s.transport };
  }
  function optRate(o) { return C.marginalRate(o, { marginalPct: opts().marginalPct }).rate; }

  function computeCards() {
    var o = parsed(), b = budgetVal();
    if (!b.provided || b.value <= 0) return { cards: [], res: null };
    var res = C.optimize(o, b.value, avail(), opts(), { precision: +imp().precision || 1000 });
    var cards = res.options.slice();
    var sel = selArr();
    if (sel) {
      var match = cards.find(function (c) { return sameAmt(c, sel); });
      if (!match) {
        var cust = { name: 'custom', salary: sel.salary, housing: sel.housing, transport: sel.transport };
        var ap = C.applyArrangement(o, cust, arrOpts());
        cust.worker = ap.workerGain; cust.employer = ap.employerCost; cust.cls = 'custom';
        cards.push(cust);
      }
    }
    state.optionCards = cards;
    return { cards: cards, res: res };
  }
  function arrOpts() {
    var im = imp();
    return {
      housing: { mode: im.housing.mode }, transport: { mode: im.transport.mode },
      oncostPct: opts().oncostPct, marginalPct: opts().marginalPct
    };
  }

  function renderRes2() {
    collect();
    var box = document.getElementById('res2');
    if (!box) return;
    var o = parsed(), b = o.base;
    if (!b.provided || b.value <= 0) { box.innerHTML = ''; renderCompare(); return; }
    var bv = budgetVal();
    if (!bv.provided || bv.value <= 0) {
      box.innerHTML = '<div class="empty-state panel">' + U.esc(U.t('opt.empty')) + '</div>';
      renderCompare(); return;
    }
    // state.optionCards is a bare array (manual edits mutate it in place);
    // computeCards() returns { cards, res } and caches the array. Normalize once.
    var cached = state.optionCards ? null : computeCards();
    var cards = state.optionCards || cached.cards;
    var res = (cached && cached.res) || C.optimize(o, bv.value, avail(), opts(), { precision: +imp().precision || 1000 });

    var h = '<p class="options-head">' + U.esc(U.t('opt.title')) + '</p>';
    if (res && !res.rankable) {
      var things = [];
      if (res.dedMissing) things.push(U.t('opt.rank.deductions'));
      if (res.oncostMissing) things.push(U.t('opt.rank.oncost'));
      if (res.marginalMissing) things.push(U.t('opt.rank.marginal'));
      h += '<p class="rank-note">' + U.esc(U.tp('opt.rankNote', { things: things.join(', ') })) + '</p>';
    }
    if (!cards.length) { box.innerHTML = h + '<div class="empty-state panel">' + U.esc(U.t('opt.empty')) + '</div>'; renderCompare(); return; }

    cards.forEach(function (op, idx) {
      var sel = selArr();
      var isSel = sel && sameAmt(sel, op);
      var over = op.employer.perMonth > bv.value + 1e-9;
      h += '<div class="option' + (isSel ? ' selected' : '') + (over ? ' over' : '') + '" data-oidx="' + idx + '">';
      h += '<div class="option-top"><span class="option-name">' + U.esc(op.name && OPT_NAME[op.name] ? U.t(OPT_NAME[op.name]) : U.t('opt.custom')) + '</span>';
      h += '<span class="option-badges">';
      if (op.best) h += '<span class="badge badge-best">' + U.esc(U.t('opt.best')) + '</span>';
      if (op.edited || op.cls === 'custom') h += '<span class="badge badge-adj">' + U.esc(U.t('opt.adjusted')) + '</span>';
      if (isSel) h += '<span class="badge badge-sel">' + U.esc(U.t('opt.selected')) + '</span>';
      h += '</span></div>';

      h += '<div class="option-figures">' +
        '<div class="opt-fig"><p class="k">' + U.esc(U.t('opt.workerGains')) + '</p><p class="v good">' + U.esc(U.fmtYenSigned(op.worker.perMonth)) + '<small>' + U.esc(U.t('opt.pm')) + '</small></p></div>' +
        '<div class="opt-fig"><p class="k">' + U.esc(U.t('opt.employerPays')) + '</p><p class="v">+' + U.esc(U.fmtYen(op.employer.perMonth)) + '<small>' + U.esc(U.t('opt.pm')) + '</small> <small>· ' + U.esc(U.fmtYen(op.employer.perYear)) + U.esc(U.t('opt.py')) + '</small></p></div></div>';

      var rate = (state.optionCards && op.rate != null ? op.rate : (res ? res.rate : optRate(o)));
      h += '<p class="opt-parts">' + U.esc(U.tp('opt.wparts', { a: U.fmtYen(Math.round(op.worker.fromSalary)), b: U.fmtYen(Math.round(op.worker.fromHousing)), c: U.fmtYen(Math.round(op.worker.fromTransport)), rate: U.fmtPct(rate) })) + '</p>';
      h += '<p class="opt-parts">' + U.esc(U.tp('opt.eparts', { a: U.fmtYen(Math.round(op.employer.salary)), b: U.fmtYen(Math.round(op.employer.employerContribution)), c: U.fmtYen(Math.round(op.employer.supports)) })) + '</p>';
      var capNote = suppCapNote(op);
      if (capNote) h += '<p class="opt-parts" style="color:var(--ink-faint)">' + U.esc(capNote) + '</p>';

      var remaining = Math.max(0, bv.value - op.employer.perMonth);
      var fill = Math.min(100, op.employer.perMonth / bv.value * 100);
      h += '<div class="budget-track"><div class="budget-fill' + (over ? ' over' : '') + '" style="width:' + fill.toFixed(1) + '%"></div></div>' +
        '<p class="budget-label' + (over ? ' over' : '') + '">' + U.esc(U.fmtYen(Math.round(op.employer.perMonth))) + ' / ' + U.esc(U.fmtYen(bv.value)) + ' ' + U.esc(U.t('opt.budgetUsed')) +
        (over ? ' · ' + U.esc(U.tp('opt.over', { x: U.fmtYen(Math.round(op.employer.perMonth - bv.value)) })) : ' · ' + U.esc(U.tp('opt.remaining', { x: U.fmtYen(Math.round(remaining)) }))) + '</p>';

      if (op.employer.perMonth > 0 || op.worker.perMonth > 0) h += allocBar(op);
      h += effHTML(op) + benchHTML(op, res) + bindsHTML(op, res) + workforceLine(op);

      h += '<div class="option-edit"><div class="edit-row">' +
        editIn(idx, 'salary', 's2.raise', op.salary) +
        editIn(idx, 'housing', 's2.housingSub', op.housing) +
        editIn(idx, 'transport', 's2.transportSub', op.transport) +
        '</div><div class="option-actions"><button type="button" class="btn ' + (isSel ? 'btn-ghost' : 'btn-primary') + ' btn-sm" data-sel="' + idx + '">' + U.esc(isSel ? U.t('opt.selected') : U.t('opt.select')) + '</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-ssc="' + idx + '">' + U.esc(U.t('opt.saveScn')) + '</button></div></div>';
      h += '</div>';
    });

    if (res && res.step) h += '<p class="hint" style="margin-top:4px">' + U.esc(U.tp('opt.stepNote', { x: U.fmtNum(res.step) })) + '</p>';
    box.innerHTML = h;
    wireOptions(cards, res);
    U.moneyifyAll(box);
    renderScn();
    renderCompare();
    renderFrontier();
  }

  // Efficiency chip: yen of estimated worker benefit per yen of employer cost.
  function effHTML(op) {
    var eff = C.efficiency(op.worker.perMonth, op.employer.perMonth);
    if (eff == null) return '<p class="opt-parts opt-eff">' + U.esc(U.t('opt.effZero')) + '</p>';
    return '<p class="opt-parts opt-eff">' + U.esc(U.tp('opt.eff', { v: eff.toFixed(2) })) + '</p>';
  }
  // Delta vs the salary-only benchmark under the same budget.
  function benchHTML(op, res) {
    if (!res || !res.benchmark || !res.benchmark.worker) return '';
    var base = res.benchmark.worker.perMonth;
    var d = op.worker.perMonth - base;
    var cls = d > 1e-9 ? ' good' : d < -1e-9 ? ' bad' : '';
    return '<p class="opt-parts opt-bench"><span class="' + cls.trim() + '">' + U.esc(U.tp('opt.vsBench', { x: U.fmtYenSigned(Math.round(d)) })) + '</span></p>';
  }
  // Which constraints hold this arrangement back (plain-language).
  function bindsHTML(op, res) {
    if (!res || !op.binds || !op.binds.length || !res.levers) return '';
    var L = res.levers, bits = [];
    op.binds.forEach(function (b) {
      if (b === 'salary') bits.push(U.tp('opt.bind.salaryMax', { x: U.fmtYen(L.salary.cap) }));
      else if (b === 'housing') bits.push(U.tp(L.housing.expense <= L.housing.max ? 'opt.bind.expenseH' : 'opt.bind.maxH', { x: U.fmtYen(Math.min(L.housing.cap, L.housing.expense, L.housing.max)) }));
      else if (b === 'transport') bits.push(U.tp(L.transport.expense <= L.transport.max ? 'opt.bind.expenseT' : 'opt.bind.maxT', { x: U.fmtYen(Math.min(L.transport.cap, L.transport.expense, L.transport.max)) }));
      else if (b === 'budget') bits.push(U.t('opt.bind.budget'));
    });
    return bits.length ? '<p class="opt-parts opt-binds">' + U.esc(U.t('opt.bindTitle') + ' ' + bits.join(' · ')) + '</p>' : '';
  }
  // Employer-allocation stacked bar: raise / contributions / housing / transport.
  function allocBar(op) {
    var e = op.employer, parts = [
      ['al-salary', e.salary], ['al-oncost', e.employerContribution],
      ['al-housing', e.perMonth ? (e.supports - 0 && op.housing) : 0], ['al-transport', op.transport]
    ].filter(function (p) { return p[1] > 0; });
    var tot = Math.max(1, e.perMonth);
    var h = '<div class="alloc-bar" role="img" aria-label="' + U.esc(U.t('opt.allocTitle')) + '">';
    parts.forEach(function (p) {
      h += '<span class="' + p[0] + '" style="width:' + (p[1] / tot * 100).toFixed(2) + '%" title="' + U.esc(U.fmtYen(Math.round(p[1]))) + '"></span>';
    });
    return h + '</div>';
  }
  function workforceLine(op) {
    var n = workersN();
    if (n <= 1) return '';
    return '<p class="opt-parts opt-wf">' + U.esc(U.tp('opt.workforceLine', { n: n, m: U.fmtYen(Math.round(op.employer.perMonth * n)), y: U.fmtYen(Math.round(op.employer.perYear * n)) })) + '</p>';
  }

  function suppCapNote(op) {
    var o = parsed(), bits = [];
    var im = imp();
    if (op.housing > 0) bits.push(im.housing.mode === 'allow' ? U.t('opt.allowNote') : U.tp('opt.reimbNoteH', { x: U.fmtNum(o.housing.value) }));
    if (op.transport > 0) bits.push(im.transport.mode === 'allow' ? U.t('opt.allowNote') : U.tp('opt.reimbNoteT', { x: U.fmtNum(o.transport.value) }));
    return bits.join(' · ');
  }
  function editIn(idx, key, labelKey, val) {
    return '<div class="field"><label for="oe-' + idx + '-' + key + '">' + U.esc(U.t(labelKey)) + '</label>' +
      '<input type="text" inputmode="numeric" data-money data-ei="' + idx + '" data-ek="' + key + '" value="' + (val || 0) + '"></div>';
  }

  function wireOptions(cards, res) {
    var o = parsed(), bv = budgetVal();
    document.querySelectorAll('[data-sel]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var op = cards[+btn.getAttribute('data-sel')];
        var isSel = selArr() && sameAmt(selArr(), op);
        persist(function (d) {
          d.improvement.selected = isSel ? null : { salary: op.salary, housing: op.housing, transport: op.transport, source: op.name || 'custom' };
        });
        state.optionCards = null;
        renderRes2();
      });
    });
    document.querySelectorAll('[data-ssc]').forEach(function (btn) {
      btn.addEventListener('click', function () { saveScenarioDialog(cards[+btn.getAttribute('data-ssc')]); });
    });
    document.querySelectorAll('[data-ek]').forEach(function (inp) {
      inp.addEventListener('input', function () {
        var idx = +inp.getAttribute('data-ei'), key = inp.getAttribute('data-ek');
        var wasSel = selArr() && sameAmt(cards[idx], selArr());
        var v2 = C.parseField(inp.value);
        cards[idx][key] = v2.invalid ? 0 : v2.value;
        if (v2.value > C.MAX_MONEY) cards[idx][key] = C.MAX_MONEY;
        cards[idx].edited = true; cards[idx].name = 'custom'; cards[idx].cls = 'custom'; cards[idx].best = false;
        var ap = C.applyArrangement(parsed(), cards[idx], arrOpts());
        cards[idx].worker = ap.workerGain; cards[idx].employer = ap.employerCost;
        if (wasSel) persist(function (d) { d.improvement.selected = { salary: cards[idx].salary, housing: cards[idx].housing, transport: cards[idx].transport, source: 'custom' }; });
        renderRes2();
        // renderRes2 rebuilds the DOM; return focus to the same field so typing continues.
        var again = document.querySelector('[data-ei="' + idx + '"][data-ek="' + key + '"]');
        if (again) { again.focus(); var len = again.value.length; try { again.setSelectionRange(len, len); } catch (e) {} }
      });
    });
  }

  // ---------- step 2: comparison + retention ----------
  function renderCompare() {
    var wrap = document.getElementById('cmpBox');
    if (!wrap) return;
    var o = parsed(), arr = selArr();
    if (!o.base.provided || o.base.value <= 0 || !arr) {
      wrap.innerHTML = '<div class="panel"><p class="panel-title">' + U.esc(U.t('cmp.title')) + '</p><div class="empty-state">' + U.esc(U.t('cmp.none')) + '</div></div>';
      return;
    }
    var res = C.applyArrangement(o, arr, arrOpts());
    var sc = C.scenarios(o);
    var bv = budgetVal(), n = workersN();

    var scaleCur = Math.max(sc.withOT.gross, sc.withoutOT.gross);
    var scaleMax = Math.max(scaleCur, res.proposed.withOT.gross, res.proposed.withoutOT.gross);

    var h = '<div class="panel"><p class="panel-title">' + U.esc(U.t('cmp.title')) + '</p>';

    function propShape(withOT) {
      var entered = o.taxesW.value + o.insuranceW.value;
      var shareT = entered > 0 ? o.taxesW.value / entered : 0;
      var pp = res.proposed[withOT ? 'withOT' : 'withoutOT'];
      return { gross: pp.gross, taxes: pp.deductions * shareT, insurance: pp.deductions * (1 - shareT), housing: o.housing.value, utilities: o.utilities.value, transport: o.transport.value, remaining: pp.remaining };
    }
    function grp(titleKey, withOT) {
      var cur = sc[withOT ? 'withOT' : 'withoutOT'];
      var prop = propShape(withOT);
      var delta = prop.remaining - cur.remaining;
      return '<div class="cmp-scenario"><p class="cmp-scenario-title">' + U.esc(U.t(titleKey)) + '</p><div class="cmp-bars">' +
        '<div class="cmp-barline"><span class="tag">' + U.esc(U.t('cmp.current')) + '</span>' + barFor(cur, scaleMax) +
        '<span class="val' + (cur.remaining < 0 ? '" style="color:var(--bad)' : '') + '">' + U.esc(U.fmtYen(cur.remaining)) + '</span></div>' +
        '<div class="cmp-barline"><span class="tag">' + U.esc(U.t('cmp.proposed')) + '</span>' + barFor(prop, scaleMax) +
        '<span class="val' + (prop.remaining < 0 ? '" style="color:var(--bad)' : '') + '">' + U.esc(U.fmtYen(prop.remaining)) + '<small class="val-delta">+' + U.esc(U.fmtYen(Math.round(delta))) + '</small></span></div>' +
        '</div></div>';
    }

    h += grp('chart.withoutOT', false);
    if (o.overtime.provided && o.overtime.value > 0) h += grp('chart.withOT', true);

    h += '<div class="cmp-summary">';
    h += '<div class="cmp-sum"><p class="k">' + U.esc(U.t('cmp.worker')) + '</p><p class="v good">' + U.esc(U.fmtYenSigned(res.workerGain.perMonth)) + U.esc(U.t('opt.pm')) + '</p><p class="sub">' + U.esc(U.fmtYenSigned(res.workerGain.perYear)) + U.esc(U.t('opt.py')) + '</p></div>';
    h += '<div class="cmp-sum"><p class="k">' + U.esc(U.t('cmp.employer')) + '</p><p class="v">+' + U.esc(U.fmtYen(res.employerCost.perMonth)) + U.esc(U.t('opt.pm')) + ' <small class="sub">' + U.esc(U.t('cmp.perWorker')) + '</small></p><p class="sub">+' + U.esc(U.fmtYen(res.employerCost.perYear)) + U.esc(U.t('opt.py')) + '</p></div>';
    h += '</div>';

    if (n > 1) {
      var wf = res.employerCost.perMonth * n;
      h += '<p class="sub" style="margin-top:10px;font-size:13px;color:var(--ink-soft)">' + U.esc(U.tp('cmp.workforce', { n: n, m: '+' + U.fmtYen(wf), y: '+' + U.fmtYen(wf * 12) })) + '</p>';
    }

    var chips = [];
    if (arr.salary > 0) chips.push(U.tp('cmp.delta.base', { x: U.fmtYen(arr.salary) }));
    if (arr.housing > 0) chips.push(U.tp('cmp.delta.housing', { x: U.fmtYen(arr.housing) }));
    if (arr.transport > 0) chips.push(U.tp('cmp.delta.transport', { x: U.fmtYen(arr.transport) }));
    if (chips.length) h += '<p class="panel-title" style="margin-top:14px">' + U.esc(U.t('cmp.changes')) + '</p><div class="delta-chips">' + chips.map(function (c) { return '<span class="delta-chip">' + U.esc(c) + '</span>'; }).join('') + '</div>';

    // retention break-even
    h += '<div class="retention-box"><p class="k">' + U.esc(U.t('retention.title')) + '</p>';
    var annualAll = res.employerCost.perYear * n;
    var ret = C.retention(annualAll, imp().replacementCost);
    if (!res.hasAmounts) h += '<p class="v">' + U.esc(U.t('retention.noSelection')) + '</p>';
    else if (!ret.computable) h += '<p class="v">' + U.esc(U.t('retention.noCost')) + '</p>';
    else {
      var retParts = U.tp('retention.line', { a: U.fmtYen(ret.annualAddComp), n: n, k: '\u0001', rc: U.fmtYen(ret.replacementCost) }).split('\u0001');
      h += '<p class="v">' + U.esc(retParts[0]) + '<strong>' + ret.avoid + '</strong>' + U.esc(retParts[1] || '') + '</p>';
      if (n > 0 && ret.avoid > n) h += '<p class="n" style="color:var(--warn)">' + U.esc(U.tp('retention.capNote', { k: ret.avoid, n: n })) + '</p>';
    }
    h += '<p class="n">' + U.esc(U.t('retention.note')) + '</p></div>';

    h += sensHTML(o, arr);

    var warns = [];
    if (res.employerCost.oncostMissing) warns.push({ cls: '', txt: U.t('adv.oncostHint') });
    if (bv.provided && res.employerCost.perMonth > bv.value + 1e-9) warns.push({ cls: 'danger', txt: U.tp('opt.over', { x: U.fmtYen(Math.round(res.employerCost.perMonth - bv.value)) }) });
    if (warns.length) h += '<ul class="note-list">' + warns.map(function (w) { return '<li class="' + w.cls + '">' + U.esc(w.txt) + '</li>'; }).join('') + '</ul>';

    h += '</div>';
    wrap.innerHTML = h;
  }

  // ---------- step 2: scenarios (saved arrangements on this offer) ----------
  function scnArrOf(sc) { var a = sc.arr || {}; return { salary: +a.salary || 0, housing: +a.housing || 0, transport: +a.transport || 0 }; }
  function scnCalc(sc, o) {
    return C.applyArrangement(o, scnArrOf(sc), {
      housing: { mode: (sc.modes && sc.modes.housing) || imp().housing.mode },
      transport: { mode: (sc.modes && sc.modes.transport) || imp().transport.mode },
      oncostPct: C.parseField(sc.oncostPct || imp().oncostPct),
      marginalPct: C.parseField(sc.marginalPct || imp().marginalPct)
    });
  }

  function saveScenarioDialog(op) {
    var im = imp();
    var ov = document.createElement('div');
    ov.className = 'modal-ov';
    ov.innerHTML = '<div class="modal" role="dialog" aria-modal="true">' +
      '<div class="field"><label for="scnName">' + U.esc(U.t('scn.nameLabel')) + '</label>' +
      '<input id="scnName" type="text" maxlength="60" value="' + U.esc((op.name && OPT_NAME[op.name] ? U.t(OPT_NAME[op.name]) : U.t('opt.custom'))) + '"></div>' +
      '<div class="field"><label for="scnNotes">' + U.esc(U.t('scn.notesLabel')) + '</label>' +
      '<textarea id="scnNotes" rows="2" maxlength="300" placeholder="' + U.esc(U.t('scn.notesPh')) + '"></textarea></div>' +
      '<div class="modal-actions"><button type="button" class="btn btn-ghost" data-x>' + U.esc(U.t('c.cancel')) + '</button>' +
      '<button type="button" class="btn btn-primary" data-y>' + U.esc(U.t('c.save')) + '</button></div></div>';
    document.body.appendChild(ov);
    var nm = ov.querySelector('#scnName'); nm.focus(); nm.select();
    ov.querySelector('[data-x]').addEventListener('click', function () { ov.remove(); });
    ov.querySelector('[data-y]').addEventListener('click', function () {
      var sc = MiraiStore.createScenario(doc().id, {
        name: nm.value, notes: ov.querySelector('#scnNotes').value,
        budget: im.budget, arr: { salary: op.salary, housing: op.housing, transport: op.transport },
        oncostPct: im.oncostPct, marginalPct: im.marginalPct,
        workers: im.workers, replacementCost: im.replacementCost,
        modes: { housing: im.housing.mode, transport: im.transport.mode },
        source: op.name || 'custom'
      });
      ov.remove();
      if (sc) { U.toast(U.t('toast.scenarioSaved')); renderRes2(); }
    });
  }

  function renderScn() {
    var box = document.getElementById('scnBox');
    if (!box) return;
    if (kind !== 'offer' || !doc().scenarios) { box.innerHTML = ''; return; }
    var o = parsed();
    var list = doc().scenarios || [];
    var baseline = o.base.provided ? C.scenarios(o) : null;

    var h = '<div class="panel"><p class="panel-title">' + U.esc(U.t('scn.title')) + (list.length ? ' <span class="muted">(' + list.length + ')</span>' : '') + '</p>';
    if (!list.length) {
      h += '<div class="empty-state">' + U.esc(U.t('scn.empty')) + '</div></div>';
      box.innerHTML = h; return;
    }
    h += '<p class="muted small" style="margin-bottom:10px">' + U.esc(U.t('scn.sub')) + '</p>';

    list.forEach(function (sc) {
      var a = scnArrOf(sc);
      var chips = [];
      if (a.salary > 0) chips.push(U.tp('cmp.delta.base', { x: U.fmtYen(a.salary) }));
      if (a.housing > 0) chips.push(U.tp('cmp.delta.housing', { x: U.fmtYen(a.housing) }));
      if (a.transport > 0) chips.push(U.tp('cmp.delta.transport', { x: U.fmtYen(a.transport) }));
      h += '<div class="scn-row' + (sc.preferred ? ' preferred' : '') + '">' +
        '<label class="scn-pref" title="' + U.esc(U.t('scn.preferred')) + '"><input type="checkbox" data-pref="' + sc.id + '"' + (sc.preferred ? ' checked' : '') + '><span>' + U.esc(U.t('scn.preferred')) + '</span></label>' +
        '<div class="scn-main"><strong>' + U.esc(sc.name) + '</strong>' +
        '<div class="scn-meta"><span>' + U.esc(U.tp('dash.updatedAt', { date: U.fmtDate(sc.updatedAt, U.getLang()) })) + '</span>' +
        (String(sc.budget).replace(/[^0-9]/g, '') ? '<span>' + U.esc(U.tp('scn.budget', { x: U.fmtNum(+String(sc.budget).replace(/[^0-9]/g, '')) })) + '</span>' : '') +
        '</div>' +
        '<div class="delta-chips">' + (chips.length ? chips.map(function (c) { return '<span class="delta-chip">' + U.esc(c) + '</span>'; }).join('') : '<span class="muted small">-</span>') + '</div>' +
        (sc.notes ? '<p class="scn-notes">' + U.esc(sc.notes) + '</p>' : '') +
        '</div>' +
        '<div class="offer-actions">' +
        '<button type="button" class="btn btn-sm" data-use="' + sc.id + '">' + U.esc(U.t('scn.use')) + '</button>' +
        '<button type="button" class="btn btn-sm btn-ghost" data-ren="' + sc.id + '" title="' + U.esc(U.t('c.rename')) + '">' + U.icon('edit') + '</button>' +
        '<button type="button" class="btn btn-sm btn-ghost" data-notes="' + sc.id + '" title="' + U.esc(U.t('scn.notesLabel')) + '">' + U.icon('doc') + '</button>' +
        '<button type="button" class="btn btn-sm btn-ghost" data-dup="' + sc.id + '" title="' + U.esc(U.t('c.duplicate')) + '">' + U.icon('copy') + '</button>' +
        '<button type="button" class="btn btn-sm btn-ghost" data-del="' + sc.id + '" title="' + U.esc(U.t('c.delete')) + '">' + U.icon('trash') + '</button>' +
        '</div></div>';
    });

    // scenario comparison (baseline preserved as first column; common bar scale)
    if (o.base.provided) {
      h += '<p class="panel-title" style="margin-top:12px">' + U.esc(U.t('scn.compare')) + '</p>';
      var cols = [{ id: '_baseline', name: U.t('scn.baseWorker'), base: true }].concat(list);
      function metric(c) {
        if (c.base) return { gainM: 0, gainY: 0, costM: 0, wfY: 0, wfN: 0, eff: null, avoidTxt: '-', remN: baseline ? baseline.withoutOT.remaining : 0 };
        var res2 = scnCalc(c, o);
        var w = Math.max(1, parseInt(String(c.workers || '1').replace(/[^0-9]/g, ''), 10) || 1);
        var ret = C.retention(res2.employerCost.perYear * w, c.replacementCost);
        return { gainM: res2.workerGain.perMonth, gainY: res2.workerGain.perYear,
          costM: res2.employerCost.perMonth, wfY: res2.employerCost.perYear * w, wfN: w,
          eff: C.efficiency(res2.workerGain.perMonth, res2.employerCost.perMonth),
          avoidTxt: ret.computable ? String(ret.avoid) : '-',
          remN: res2.proposed.withoutOT.remaining };
      }
      var ms = cols.map(metric);
      var maxGain = Math.max.apply(null, ms.map(function (m) { return Math.max(0, m.gainM); }).concat([1]));
      function row(label, fn) {
        var out = '<div class="xcell metric">' + U.esc(label) + '</div>';
        ms.forEach(function (m) { out += '<div class="xcell">' + fn(m) + '</div>'; });
        return out;
      }
      var tbl = '<div class="xscroll"><div class="xgrid" style="grid-template-columns: 150px repeat(' + cols.length + ', minmax(140px, 1fr))">';
      tbl += '<div class="xcell head"></div>';
      cols.forEach(function (c) {
        tbl += '<div class="xcell head">' + U.esc(c.name) + (c.preferred ? ' <span class="status-badge st-ready">' + U.esc(U.t('scn.preferred')) + '</span>' : '') + '</div>';
      });
      tbl += row(U.t('scn.colGain'), function (m) {
        return '<span class="v' + (m.gainM > 0 ? ' good' : '') + '">' + (m.gainM > 0 ? U.esc(U.fmtYenSigned(Math.round(m.gainM))) : '-') + '</span>' +
          '<div class="xbar"><span style="width:' + Math.min(100, Math.max(0, m.gainM) / maxGain * 100).toFixed(1) + '%"></span></div>';
      });
      tbl += row(U.t('scn.colGainY'), function (m) { return '<span class="v">' + (m.gainY > 0 ? U.esc(U.fmtYenSigned(Math.round(m.gainY))) : '-') + '</span>'; });
      tbl += row(U.t('scn.colCost'), function (m) { return '<span class="v">' + (m.costM > 0 ? '+' + U.esc(U.fmtYen(Math.round(m.costM))) : '-') + '</span>'; });
      tbl += row(U.t('scn.colWf'), function (m) { return '<span class="v">' + (m.wfY > 0 ? '+' + U.esc(U.fmtYen(Math.round(m.wfY))) + ' <small class="muted">(' + m.wfN + ')</small>' : '-') + '</span>'; });
      tbl += row(U.t('scn.colEff'), function (m) { return '<span class="v">' + (m.eff == null ? '-' : m.eff.toFixed(2)) + '</span>'; });
      tbl += row(U.t('scn.colBreakEven'), function (m) { return '<span class="v">' + U.esc(m.avoidTxt) + '</span>'; });
      tbl += row(U.t('chart.withoutOT'), function (m) { return '<span class="v"' + (m.remN < 0 ? ' style="color:var(--bad)"' : '') + '>' + U.esc(U.fmtYen(Math.round(m.remN))) + '</span>'; });
      tbl += '</div></div>';
      h += tbl + '<p class="hint" style="margin-top:6px">' + U.esc(U.t('scn.compareNote')) + '</p>';
    }
    h += '</div>';
    box.innerHTML = h;

    box.querySelectorAll('[data-pref]').forEach(function (cb) {
      cb.addEventListener('change', function () {
        MiraiStore.setPreferredScenario(doc().id, cb.checked ? cb.getAttribute('data-pref') : null);
        renderRes2();
      });
    });
    box.querySelectorAll('[data-use]').forEach(function (b) {
      b.addEventListener('click', function () {
        var sc = MiraiStore.getScenario(doc().id, b.getAttribute('data-use'));
        if (!sc) return;
        var a = scnArrOf(sc);
        persist(function (d) {
          d.improvement.selected = { salary: a.salary, housing: a.housing, transport: a.transport, source: 'scenario:' + sc.id };
          if (String(sc.budget || '') !== '') d.improvement.budget = String(sc.budget);
        });
        state.optionCards = null;
        U.toast(U.t('scn.usedNote'));
        renderAll();
      });
    });
    box.querySelectorAll('[data-dup]').forEach(function (b) {
      b.addEventListener('click', function () { MiraiStore.duplicateScenario(doc().id, b.getAttribute('data-dup')); renderRes2(); });
    });
    box.querySelectorAll('[data-del]').forEach(function (b) {
      b.addEventListener('click', function () {
        var sc = MiraiStore.getScenario(doc().id, b.getAttribute('data-del'));
        U.confirmDialog(U.tp('scn.confirmDel', { name: sc ? sc.name : '-' }), U.t('c.delete'), function () {
          MiraiStore.removeScenario(doc().id, b.getAttribute('data-del'));
          U.toast(U.t('toast.deleted')); renderRes2();
        });
      });
    });
    box.querySelectorAll('[data-ren]').forEach(function (b) {
      b.addEventListener('click', function () {
        var sc = MiraiStore.getScenario(doc().id, b.getAttribute('data-ren'));
        if (!sc) return;
        textDialog(U.t('c.rename'), sc.name, function (v) {
          if (v) MiraiStore.updateScenario(doc().id, sc.id, { name: v });
          U.toast(U.t('toast.saved')); renderRes2();
        });
      });
    });
    box.querySelectorAll('[data-notes]').forEach(function (b) {
      b.addEventListener('click', function () {
        var sc = MiraiStore.getScenario(doc().id, b.getAttribute('data-notes'));
        if (!sc) return;
        textDialog(U.t('scn.notesLabel'), sc.notes || '', function (v) {
          MiraiStore.updateScenario(doc().id, sc.id, { notes: v });
          U.toast(U.t('toast.saved')); renderRes2();
        }, true);
      });
    });
  }

  function textDialog(title, initial, onSave, multiline) {
    var ov = document.createElement('div');
    ov.className = 'modal-ov';
    ov.innerHTML = '<div class="modal" role="dialog" aria-modal="true">' +
      '<div class="field"><label for="tdIn">' + U.esc(title) + '</label>' +
      (multiline ? '<textarea id="tdIn" rows="3" maxlength="300">' + U.esc(initial || '') + '</textarea>'
                 : '<input id="tdIn" type="text" maxlength="60" value="' + U.esc(initial || '') + '">') + '</div>' +
      '<div class="modal-actions"><button type="button" class="btn btn-ghost" data-x>' + U.esc(U.t('c.cancel')) + '</button>' +
      '<button type="button" class="btn btn-primary" data-y>' + U.esc(U.t('c.save')) + '</button></div></div>';
    document.body.appendChild(ov);
    var inp = ov.querySelector('#tdIn'); inp.focus();
    ov.querySelector('[data-x]').addEventListener('click', function () { ov.remove(); });
    ov.querySelector('[data-y]').addEventListener('click', function () { onSave(inp.value.trim()); ov.remove(); });
  }

  // ---------- step 2: compensation frontier (budget planning) ----------
  function renderFrontier() {
    var box = document.getElementById('frontierBox');
    if (!box) return;
    var o = parsed();
    if (!o.base.provided || o.base.value <= 0) { box.innerHTML = ''; return; }
    var im = imp();
    var anyLever = ['salary', 'housing', 'transport'].some(function (k) { return im[k].enabled && (+C.parseField(im[k].max).value || 0) > 0; });
    if (!anyLever) { box.innerHTML = ''; return; }
    var bv = budgetVal();
    var points = [5000, 10000, 15000, 20000, 25000, 30000, 40000];
    if (bv.provided && bv.value > 0 && points.indexOf(Math.round(bv.value / 1000) * 1000) < 0) {
      points.push(Math.round(bv.value / 1000) * 1000);
      points.sort(function (a, b2) { return a - b2; });
    }
    var rows = C.frontier(o, avail(), opts(), points);
    var maxV = Math.max.apply(null, rows.map(function (r) { return r.optimized; }).concat([1]));
    var h = '<div class="panel"><p class="panel-title">' + U.esc(U.t('fr.title')) + '</p>' +
      '<p class="muted small" style="margin-bottom:10px">' + U.esc(U.t('fr.sub')) + '</p>';
    h += '<div class="xscroll"><table class="fr-table"><thead><tr>' +
      '<th>' + U.esc(U.t('fr.budget')) + '</th><th>' + U.esc(U.t('fr.salaryOnly')) + '</th>' +
      '<th>' + U.esc(U.t('fr.optimized')) + '</th><th>' + U.esc(U.t('fr.diff')) + '</th></tr></thead><tbody>';
    rows.forEach(function (r) {
      var cur = bv.provided && Math.abs(r.budget - bv.value) < 1;
      h += '<tr' + (cur ? ' class="fr-current"' : '') + '>' +
        '<td>' + U.esc(U.fmtYen(r.budget)) + (cur ? ' <span class="status-badge st-ready">' + U.esc(U.t('fr.currentMark')) + '</span>' : '') + '</td>' +
        '<td>' + U.esc(U.fmtYen(Math.round(r.salaryOnly))) + '</td>' +
        '<td><span class="good">' + U.esc(U.fmtYen(Math.round(r.optimized))) + '</span>' +
        '<div class="xbar fr-bar"><span style="width:' + (r.optimized / maxV * 100).toFixed(1) + '%"></span></div></td>' +
        '<td class="' + (r.diff > 1e-9 ? 'good' : '') + '">' + (r.diff > 1e-9 ? '+' + U.esc(U.fmtYen(Math.round(r.diff))) : '±0') + '</td></tr>';
    });
    h += '</tbody></table></div>' +
      '<p class="hint" style="margin-top:6px">' + U.esc(U.t('fr.caption')) + '</p></div>';
    box.innerHTML = h;
  }

  // ---------- step 2: sensitivity of the selected arrangement ----------
  function sensHTML(o, arr) {
    if (!arr) return '';
    var sen = C.sensitivity(o, arr, {
      housing: { mode: imp().housing.mode }, transport: { mode: imp().transport.mode },
      oncostPct: opts().oncostPct, marginalPct: opts().marginalPct
    }, 5);
    var h = '<div class="sens-box"><p class="k">' + U.esc(U.t('sens.title')) + '</p>';
    h += '<div class="sens-grid">';
    sen.points.forEach(function (p) {
      var isBase = Math.abs(p.rate - sen.baseRate) < 1e-9;
      h += '<div class="sens-cell' + (isBase ? ' base' : '') + '">' +
        '<p class="r">' + U.esc(U.tp('sens.rateLabel', { rate: U.fmtPct(p.rate) })) + (isBase ? ' <span class="muted small">' + U.esc(U.t('sens.baseCol')) + '</span>' : '') + '</p>' +
        '<p class="v good">' + U.esc(U.fmtYenSigned(Math.round(p.workerGainMo))) + U.esc(U.t('opt.pm')) + '</p>' +
        '<p class="sub">' + U.esc(U.fmtYen(Math.round(p.remainingN))) + ' / ' + U.esc(U.fmtYen(Math.round(p.remainingW))) + '</p></div>';
    });
    h += '</div>';
    var bv2 = budgetVal();
    if (bv2.provided && bv2.value > 0) {
      var rk = C.sensitivityRanking(o, bv2.value, avail(), opts(), 5);
      var changed = rk.recommendationChanges;
      h += '<p class="n" style="color:' + (changed ? 'var(--warn)' : 'var(--ink-faint)') + ';font-weight:' + (changed ? '700' : '400') + '">' + U.esc(U.t(changed ? 'sens.recChanges' : 'sens.recStable')) + '</p>';
    }
    h += '<p class="n">' + U.esc(U.tp('sens.note', { src: U.t(sen.baseSource === 'entered' ? 'r1.assume.marginal.entered' : 'r1.assume.marginal.effective') })) + '</p></div>';
    return h;
  }

  // ---------- step 3 ----------
  function summaryModelDoc() {
    var d = doc();
    return S.model({ inputs: d.inputs, improvement: d.improvement, meta: { company: d.company, job: d.job, location: d.location }, status: d.status, details: d.details || {} }, state.mode);
  }

  function renderStep3() {
    var v = validation();
    var invalid = validation().errors.length > 0;
    var sel = selArr();
    var d = doc();
    var h = '<div class="grid-2"><div>';
    h += '<h2 style="margin-bottom:14px">' + U.esc(U.t('s3.title')) + '</h2><p class="muted small" style="margin-bottom:18px">' + U.esc(U.t('s3.sub')) + '</p>';

    h += '<div class="field"><label>' + U.esc(U.t('s3.language')) + '</label><div class="seg" role="group" id="segLang">';
    ['ja', 'en', 'id'].forEach(function (l) {
      var lbl = l === 'ja' ? '日本語' : l === 'en' ? 'English' : 'Bahasa';
      h += '<button type="button" class="seg-btn' + (state.sumLang === l ? ' active' : '') + '" data-sl="' + l + '">' + lbl + '</button>';
    });
    h += '</div></div>';

    h += '<div class="field"><label>' + U.esc(U.t('s3.source')) + '</label><div class="seg" role="group" id="segMode">' +
      '<button type="button" class="seg-btn' + (state.mode === 'current' ? ' active' : '') + '" data-m="current">' + U.esc(U.t('s3.current')) + '</button>' +
      '<button type="button" class="seg-btn' + (state.mode === 'proposed' && sel ? ' active' : '') + '"' + (sel ? '' : ' disabled') + ' data-m="proposed">' + U.esc(U.t('s3.proposed')) + '</button></div></div>';

    if (invalid) h += '<ul class="note-list"><li class="danger">' + U.esc(U.t('err.invalidNumber')) + ' — ' + U.esc(v.errors.map(function (e) { return e.field; }).join(', ')) + '</li></ul>';
    // Over-budget arrangements stay shareable visually but are loudly flagged.
    var sel3 = selArr();
    if (sel3) {
      var res3 = C.applyArrangement(parsed(), sel3, arrOpts());
      var b3 = budgetVal();
      if (b3.provided && res3.employerCost.perMonth > b3.value + 1e-9) {
        h += '<ul class="note-list"><li class="danger">' + U.esc(U.tp('opt.over', { x: U.fmtYen(Math.round(res3.employerCost.perMonth - b3.value)) })) + '</li></ul>';
      }
    }

    h += '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:6px">';
    h += '<button type="button" class="btn btn-primary" id="btnCopy"' + (invalid ? ' disabled' : '') + '>' + U.icon('copy') + U.esc(U.t('s3.copy')) + '</button>';
    h += '<button type="button" class="btn" id="btnPdf"' + (invalid ? ' disabled' : '') + '>' + U.icon('download') + U.esc(U.t('s3.pdf')) + '</button>';
    h += '<a class="btn" id="btnWorker" href="share.html?id=' + encodeURIComponent(doc().id) + '"' + (kind === 'template' ? ' style="display:none"' : '') + '>' + U.icon('share') + U.esc(U.t('s3.open')) + '</a>';
    if (kind === 'offer') h += '<button type="button" class="btn" id="btnOfferFile">' + U.icon('download') + U.esc(U.t('s3.offerFile')) + '</button>';
    if (kind === 'offer' && (d.status === 'ready' || d.status === 'shared')) h += '<button type="button" class="btn btn-ghost" id="btnSnapshot">' + U.esc(U.t('s3.regen')) + '</button>';
    h += '</div>';

    h += '<p class="hint" style="margin-top:14px">' + U.esc(U.t('s3.localNote')) + '</p>';
    if (kind === 'offer' && d.snapshot) h += '<p class="hint">' + U.esc(U.tp('s3.lastShared', { date: U.fmtDate(d.sharedAt || d.snapshot.capturedAt, U.getLang()) })) + (d.versions && d.versions.length ? ' · ' + U.esc(U.tp('s3.versions', { n: d.versions.length, v: d.versions[0].v })) : '') + '</p>';
    if (kind === 'offer') h += '<p class="hint">' + U.esc(U.t(d.status === 'draft' ? 'status.noteDraft' : d.status === 'shared' ? 'status.noteShared' : 's3.readyNote')) + '</p>';
    h += '</div>';

    h += '<div class="results-col"><div id="previewBox"></div></div></div>';
    document.getElementById('stepArea').innerHTML = h;

    wireInputs('stepArea');
    document.querySelectorAll('[data-sl]').forEach(function (b) {
      b.addEventListener('click', function () { state.sumLang = b.getAttribute('data-sl'); localStorage.setItem('mirai.v3.sumlang', state.sumLang); renderStep3(); });
    });
    document.querySelectorAll('[data-m]').forEach(function (b) {
      if (b.disabled) return;
      b.addEventListener('click', function () { state.mode = b.getAttribute('data-m'); state.modeTouched = true; renderStep3(); });
    });
    var bc = document.getElementById('btnCopy');
    if (bc) bc.addEventListener('click', copySummary);
    var bp = document.getElementById('btnPdf');
    if (bp) bp.addEventListener('click', printPdf);
    var bof = document.getElementById('btnOfferFile');
    if (bof) bof.addEventListener('click', function () {
      var snap = MiraiSnap.buildOfferSnapshot(doc(), MiraiStore.preferredScenario ? MiraiStore.preferredScenario(doc()) : null);
      var blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
      var lnk = document.createElement('a');
      lnk.href = URL.createObjectURL(blob);
      lnk.download = 'mirai-offer-' + (doc().company ? doc().company.replace(/[^a-z0-9]+/gi, '-').toLowerCase() : 'offer') + '.json';
      document.body.appendChild(lnk); lnk.click();
      setTimeout(function () { URL.revokeObjectURL(lnk.href); lnk.remove(); }, 400);
      U.toast(U.t('s3.fileSaved'));
    });
    var bs = document.getElementById('btnSnapshot');
    if (bs) bs.addEventListener('click', function () { MiraiStore.captureSnapshot(doc().id); U.toast(U.t('toast.snapshot')); offer = MiraiStore.getOffer(doc().id); renderAll(); });

    renderPreview();
  }

  function renderPreview() {
    var box = document.getElementById('previewBox');
    if (!box) return;
    var m = summaryModelDoc();
    box.innerHTML = '<div class="phone-wrap">' + S.phoneHTML(m, state.sumLang) + '</div>';
  }

  function copySummary() {
    var m = summaryModelDoc();
    var text = S.workerText(m, state.sumLang);
    var done = function () { U.toast(U.t('s3.copied')); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
    else { fallbackCopy(text); done(); }
  }
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
  }
  function printPdf() {
    var m = summaryModelDoc();
    document.getElementById('a4host').innerHTML = S.a4HTML(m, state.sumLang);
    window.print();
  }

  // ---------- save-as-template dialog ----------
  function saveTemplateDialog() {
    var d = doc();
    var ov = document.createElement('div');
    ov.className = 'modal-ov';
    ov.innerHTML = '<div class="modal" role="dialog" aria-modal="true">' +
      '<div class="field"><label for="tplNameIn">' + U.esc(U.t('s1.templateNamePh')) + '</label>' +
      '<input id="tplNameIn" type="text" maxlength="80" value="' + U.esc(d.name || d.job || '') + '"></div>' +
      '<div class="modal-actions"><button type="button" class="btn btn-ghost" data-x>' + U.esc(U.t('c.cancel')) + '</button>' +
      '<button type="button" class="btn btn-primary" data-y>' + U.esc(U.t('c.save')) + '</button></div></div>';
    document.body.appendChild(ov);
    var inp = ov.querySelector('#tplNameIn'); inp.focus(); inp.select();
    ov.querySelector('[data-x]').addEventListener('click', function () { ov.remove(); });
    ov.querySelector('[data-y]').addEventListener('click', function () {
      MiraiStore.createTemplate(d, inp.value.trim() || d.name || d.job || 'Template');
      U.toast(U.t('toast.templateSaved'));
      ov.remove();
    });
  }

  // ---------- input wiring + master render ----------
  function wireInputs(scopeId) {
    document.querySelectorAll('#' + scopeId + ' input, #' + scopeId + ' select').forEach(function (n) {
      if (n.hasAttribute('data-ek')) return; // manual option edits are wired by wireOptions
      var evt = n.type === 'checkbox' || n.tagName === 'SELECT' ? 'change' : 'input';
      n.addEventListener(evt, function () {
        if (state.step === 1) renderRes1();
        else if (state.step === 2) { state.optionCards = null; renderRes2(); }
        else if (state.step === 3) { collect(); renderPreview(); }
      });
    });
  }

  function renderAll() {
    if (typeof shellHolder === 'undefined' || !shellHolder) return;
    var d = doc();
    document.title = 'MIRAI — ' + (d.name || U.t('s1.new.title'));
    renderShell();
    if (state.step === 1) renderStep1();
    else if (state.step === 2) renderStep2();
    else renderStep3();
    var back = document.getElementById('btnBack');
    if (back) back.disabled = state.step === 1;
    var next = document.getElementById('btnNext');
    if (next) next.style.display = state.step === 3 ? 'none' : '';
  }

  // ---------- boot ----------
  var shellHolder = MiraiShell.mount('offers', renderAll);
  // offer editor uses the full viewport width
  document.querySelector('.main-col .page').classList.add('page-full');
  renderAll();
})();
