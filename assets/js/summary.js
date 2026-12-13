// Mirai summary engine — one model powers Step 3 preview, worker page, copy and A4 PDF.
// Never shows employer budgets, on-cost, or optimization internals.
(function () {
  'use strict';
  var C = MiraiCalc;

  // offerLike: { inputs:rawStrings, improvement:{selected, housing:{mode}, transport:{mode}, marginalPct, oncostPct},
  //              meta:{company, job, location}, status, snapshot? }
  function model(offerLike, mode) {
    var o = C.parseInputs(offerLike.inputs || {});
    var sel = offerLike.improvement && offerLike.improvement.selected;
    var useProposed = mode === 'proposed' && sel && (sel.salary > 0 || sel.housing > 0 || sel.transport > 0);
    var sc = C.scenarios(o);
    var imp = offerLike.improvement || {};

    var m = {
      proposed: !!useProposed,
      company: (offerLike.meta && offerLike.meta.company) || '',
      job: (offerLike.meta && offerLike.meta.job) || '',
      location: (offerLike.meta && offerLike.meta.location) || '',
      status: offerLike.status || 'draft',
      base: o.base.value, overtime: o.overtime.value,
      hasOT: o.overtime.provided && o.overtime.value > 0,
      dedW: sc.withOT.deductions, dedN: sc.withoutOT.deductions, dedNoteN: sc.withoutOT.dedNote,
      housing: o.housing.value, utilities: o.utilities.value, transport: o.transport.value, living: sc.withOT.living,
      supportH: 0, supportT: 0, supportHMode: 'reimb', supportTMode: 'reimb', supportNet: 0,
      remainingW: sc.withOT.remaining, remainingN: sc.withoutOT.remaining,
      raise: 0,
      details: offerLike.details || {},
      scenarioName: offerLike.scenarioName || ''
    };
    if (!useProposed) return m;

    var res = C.applyArrangement(o, sel, {
      housing: { mode: imp.housing && imp.housing.mode },
      transport: { mode: imp.transport && imp.transport.mode },
      oncostPct: C.parseField(imp.oncostPct),
      marginalPct: C.parseField(imp.marginalPct)
    });
    m.raise = sel.salary || 0;
    m.base = o.base.value + m.raise;
    m.supportH = sel.housing || 0; m.supportT = sel.transport || 0;
    m.supportHMode = imp.housing && imp.housing.mode === 'allow' ? 'allow' : 'reimb';
    m.supportTMode = imp.transport && imp.transport.mode === 'allow' ? 'allow' : 'reimb';
    m.supportNet = res.workerGain.fromHousing + res.workerGain.fromTransport;
    var allowTax = res.workerGain.supportTax; // tax on cash allowances only (reimbursements untaxed)
    m.dedW = sc.withOT.deductions + m.raise * res.marginalRate + allowTax;
    m.dedN = sc.withoutOT.deductions + m.raise * res.marginalRate + allowTax;
    m.remainingW = res.proposed.withOT.remaining;
    m.remainingN = res.proposed.withoutOT.remaining;
    return m;
  }

  function dateStr(lang) {
    var loc = lang === 'ja' ? 'ja-JP' : lang === 'id' ? 'id-ID' : 'en-US';
    return new Intl.DateTimeFormat(loc, { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date());
  }

  function rowHTML(main, sub, val, cls) {
    return '<tr class="' + (cls || '') + '"><th scope="row"><span>' + MiraiUI.esc(main) + '</span>' +
      (sub ? '<small>' + MiraiUI.esc(sub) + '</small>' : '') + '</th><td>' + MiraiUI.esc(val) + '</td></tr>';
  }

  function supportNote(m) {
    var modes = [];
    if (m.supportH > 0) modes.push(m.supportHMode);
    if (m.supportT > 0) modes.push(m.supportTMode);
    return modes.indexOf('allow') >= 0 ? 'allow' : 'reimb';
  }

  // Employment-detail meta lines shared by the phone preview and A4 PDF.
  function detailMeta(m, lang, cls) {
    var U = MiraiUI, t = U.t, tp = U.tp, d = m.details || {};
    var bits = [];
    if (d.employmentType) bits.push(t('det.type.' + d.employmentType, lang));
    if (d.contractPeriod) bits.push(d.contractPeriod);
    if (d.effectiveDate) bits.push(tp('sum.effective', { date: d.effectiveDate }, lang));
    if (d.workHours) bits.push(tp('sum.hours', { x: d.workHours }, lang));
    if (d.overtimeHours) bits.push(tp('sum.otHours', { x: d.overtimeHours }, lang));
    if (d.bonus && C.parseField(d.bonus).value > 0) bits.push(tp('sum.bonus', { x: U.fmtYen(C.parseField(d.bonus).value) }, lang));
    if (d.companyHousing) bits.push(t('sum.companyHousing', lang));
    var h = '';
    if (bits.length) h += '<p class="' + (cls || 'sum-meta') + '">' + U.esc(bits.join(' · ')) + '</p>';
    if (d.contact) h += '<p class="' + (cls || 'sum-meta') + '">' + U.esc(tp('sum.contact', { x: d.contact }, lang)) + '</p>';
    return h;
  }

  // Shared rows used by both the preview and the PDF.
  function rows(m, lang) {
    var U = MiraiUI, t = U.t;
    var out = [];
    out.push({ main: t('sum.base', lang), sub: t('sum.guaranteed', lang), v: U.fmtYen(m.base) });
    out.push({ main: t('sum.ot', lang), sub: t('sum.ot.note', lang), v: U.fmtYen(m.overtime) });
    out.push({ main: t('sum.deductions', lang), sub: t('sum.est', lang), v: '-' + U.fmtYen(m.dedW), cls: 'neg' });
    out.push({ main: t('sum.living', lang), sub: t('sum.est', lang), v: '-' + U.fmtYen(m.living), cls: 'neg' });
    if (m.supportH + m.supportT > 0) {
      var noteKey = supportNote(m) === 'allow' ? 'sum.supportAllow' : 'sum.supportReimb';
      out.push({ main: t('sum.support', lang), sub: t(noteKey, lang), v: '+' + U.fmtYen(m.supportH + m.supportT), cls: 'pos' });
    }
    return out;
  }

  function workerText(m, lang) {
    var U = MiraiUI, t = U.t, tp = U.tp;
    var L = [];
    L.push(t('sum.title', lang));
    L.push(m.company ? tp('sum.prepared', { company: m.company, date: dateStr(lang) }, lang) : tp('sum.prepared.nocompany', { date: dateStr(lang) }, lang));
    if (m.job) L.push(tp('sum.job', { title: m.job }, lang));
    if (m.location) L.push(tp('sum.location', { loc: m.location }, lang));
    if (m.status === 'draft') L.push('[' + t('sum.draft', lang) + ']');
    else if (m.proposed) L.push('[' + t('sum.changed', lang) + ']');
    L.push('');
    rows(m, lang).forEach(function (r) { L.push(r.main + ' (' + r.sub + '): ' + r.v); });
    L.push('   ' + tp('sum.living.breakdown', { housing: U.fmtNum(m.housing), utilities: U.fmtNum(m.utilities), transport: U.fmtNum(m.transport) }, lang));
    L.push('');
    L.push(t('sum.remaining', lang) + ':');
    L.push('   ' + t('sum.withoutOT', lang) + ': ' + U.fmtYen(m.remainingN));
    if (m.hasOT) L.push('   ' + t('sum.withOT', lang) + ': ' + U.fmtYen(m.remainingW));
    if (m.hasOT && Math.abs(m.dedN - m.dedW) > 0.5) L.push('   ' + tp('sum.dedN', { x: U.fmtYen(Math.round(m.dedN)) }, lang));
    L.push('');
    L.push(t('sum.excluded', lang));
    L.push(t('sum.disclaimer', lang));
    return L.join('\n');
  }

  // ---------- A4 PDF document ----------
  function a4HTML(m, lang) {
    var U = MiraiUI, t = U.t, tp = U.tp;
    var h = '<div class="a4">';
    h += '<header class="a4-head"><div><div class="a4-brand">MIRAI</div>' +
      '<div class="a4-brand-sub">' + MiraiUI.esc(t('sum.title', lang)) + '</div></div>' +
      '<div class="a4-meta">' + MiraiUI.esc(m.company ? tp('sum.prepared', { company: m.company, date: dateStr(lang) }, lang) : tp('sum.prepared.nocompany', { date: dateStr(lang) }, lang)) + '</div></header>';

    h += '<section class="a4-kv">';
    if (m.job) h += '<div><strong>' + MiraiUI.esc(t('sum.job', lang).replace('{title}', '')) + '</strong> ' + MiraiUI.esc(m.job) + '</div>';
    if (m.location) h += '<div><strong>' + MiraiUI.esc(t('sum.location', lang).replace('{loc}', '')) + '</strong> ' + MiraiUI.esc(m.location) + '</div>';
    h += detailMeta(m, lang, '');
    if (m.scenarioName) h += '<div><strong>MIRAI</strong> ' + MiraiUI.esc(tp('sum.proposalNote', { name: m.scenarioName }, lang)) + '</div>';
    h += '</section>';

    if (m.status === 'draft') h += '<p class="a4-banner">' + MiraiUI.esc(t('sum.draft', lang)) + '</p>';
    else if (m.proposed) h += '<p class="a4-banner info">' + MiraiUI.esc(t('sum.changed', lang)) + '</p>';

    h += '<table class="a4-table"><tbody>';
    rows(m, lang).forEach(function (r) {
      h += '<tr><th scope="row">' + MiraiUI.esc(r.main) + ' <small>' + MiraiUI.esc(r.sub) + '</small></th>' +
           '<td class="' + (r.cls || '') + '">' + MiraiUI.esc(r.v) + '</td></tr>';
    });
    h += '<tr class="sub"><td colspan="2">' + MiraiUI.esc(tp('sum.living.breakdown', { housing: U.fmtNum(m.housing), utilities: U.fmtNum(m.utilities), transport: U.fmtNum(m.transport) }, lang)) + '</td></tr>';
    h += '</tbody></table>';

    h += '<section class="a4-total"><p class="a4-total-cap">' + MiraiUI.esc(t('sum.remaining', lang)) + '</p>';
    h += '<div class="a4-scen' + (m.remainingN < 0 ? ' neg' : '') + '"><span>' + MiraiUI.esc(t('sum.withoutOT', lang)) + '</span><strong>' + MiraiUI.esc(U.fmtYen(m.remainingN)) + '</strong></div>';
    if (m.hasOT) h += '<div class="a4-scen' + (m.remainingW < 0 ? ' neg' : '') + '"><span>' + MiraiUI.esc(t('sum.withOT', lang)) + '</span><strong>' + MiraiUI.esc(U.fmtYen(m.remainingW)) + '</strong></div>';
    h += '</section>';

    if (m.hasOT && Math.abs(m.dedN - m.dedW) > 0.5) h += '<p class="a4-excluded">' + MiraiUI.esc(tp('sum.dedN', { x: U.fmtYen(Math.round(m.dedN)) }, lang)) + '</p>';

    h += '<p class="a4-excluded">' + MiraiUI.esc(t('sum.excluded', lang)) + '</p>';
    h += '<p class="a4-disc">' + MiraiUI.esc(t('sum.disclaimer', lang)) + '</p>';
    h += '<footer class="a4-foot">MIRAI — ' + MiraiUI.esc(t('foot.note', lang)) + '</footer>';
    h += '</div>';
    return h;
  }


  // ---------- phone-style preview renderer (step 3 + worker page) ----------
  function phoneHTML(m, lang, opts) {
    opts = opts || {};
    var U = MiraiUI, t = U.t, tp = U.tp;
    var h = '<div class="phone">';
    h += '<p class="sum-title">' + U.esc(t('sum.title', lang)) + '</p>';
    h += '<p class="sum-meta">' + U.esc(m.company ? tp('sum.prepared', { company: m.company, date: dateStr(lang) }, lang) : tp('sum.prepared.nocompany', { date: dateStr(lang) }, lang)) + '</p>';
    if (m.job) h += '<p class="sum-meta">' + U.esc(tp('sum.job', { title: m.job }, lang)) + (m.location ? ' · ' + U.esc(tp('sum.location', { loc: m.location }, lang)) : '') + '</p>';
    h += detailMeta(m, lang, 'sum-meta');
    if (m.scenarioName) h += '<p class="sum-meta" style="color:var(--blue-ink)">' + U.esc(tp('sum.proposalNote', { name: m.scenarioName }, lang)) + '</p>';
    if (m.status === 'draft') h += '<p class="sum-changed draft">' + U.esc(t('sum.draft', lang)) + '</p>';
    else if (m.proposed) h += '<p class="sum-changed">' + U.esc(t('sum.changed', lang)) + '</p>';

    h += '<table class="sum-table"><tbody>';
    rows(m, lang).forEach(function (r) {
      h += '<tr><th scope="row"><span>' + U.esc(r.main) + '</span><small>' + U.esc(r.sub) + '</small></th>' +
           '<td class="' + (r.cls || '') + '">' + U.esc(r.v) + '</td></tr>';
    });
    h += '<tr class="sub"><td colspan="2">' + U.esc(tp('sum.living.breakdown', { housing: U.fmtNum(m.housing), utilities: U.fmtNum(m.utilities), transport: U.fmtNum(m.transport) }, lang)) + '</td></tr>';
    h += '</tbody></table>';

    h += '<div class="sum-total"><p class="sum-total-cap">' + U.esc(t('sum.remaining', lang)) + '</p>';
    h += '<div class="sum-total-line primary"><span class="k">' + U.esc(t('sum.withoutOT', lang)) + '</span><span class="v' + (m.remainingN < 0 ? ' neg' : '') + '">' + U.esc(U.fmtYen(m.remainingN)) + '</span></div>';
    if (m.hasOT) h += '<div class="sum-total-line"><span class="k">' + U.esc(t('sum.withOT', lang)) + '</span><span class="v' + (m.remainingW < 0 ? ' neg' : '') + '">' + U.esc(U.fmtYen(m.remainingW)) + '</span></div>';
    if (m.hasOT && Math.abs(m.dedN - m.dedW) > 0.5) h += '<div class="sum-total-line"><span class="k" style="font-weight:400;color:var(--ink-faint);font-size:11px">' + U.esc(tp('sum.dedN', { x: U.fmtYen(Math.round(m.dedN)) }, lang)) + '</span></div>';
    h += '</div>';

    h += '<p class="sum-disclaimer">' + U.esc(t('sum.excluded', lang)) + '<br>' + U.esc(t('sum.disclaimer', lang)) + '</p>';
    h += '<p class="sum-brand">MIRAI</p></div>';
    return h;
  }

  window.MiraiSummary = { model: model, rows: rows, workerText: workerText, a4HTML: a4HTML, phoneHTML: phoneHTML, dateStr: dateStr };
})();
