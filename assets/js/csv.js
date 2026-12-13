// Mirai CSV: export/import of offers for employers who live in Excel.
// UTF-8 BOM for Excel Japanese support; formula-injection defense on export;
// preview + per-row validation before anything is saved.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.MiraiCSV = factory(); }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var FIELDS = ['name', 'company', 'job', 'location', 'base', 'overtime', 'taxesW', 'insuranceW', 'taxesN', 'insuranceN', 'housing', 'utilities', 'transport', 'workers', 'status'];
  var INPUT_KEYS = ['base', 'overtime', 'taxesW', 'insuranceW', 'taxesN', 'insuranceN', 'housing', 'utilities', 'transport'];
  // Spreadsheet formula-injection defense: cells that start with = + - @ or
  // a tab get a leading apostrophe so Excel shows them as text.
  function sanitize(cell) {
    var s = cell == null ? '' : String(cell);
    if (/^[=+-@	]/.test(s)) s = "'" + s;
    if (/[\r\n"]/.test(s)) s = s.replace(/"/g, '""');
    return /[,"\r\n]/.test(s) ? '"' + s + '"' : s;
  }
  function header() { return FIELDS.map(sanitize).join(','); }
  function toRows(offers) {
    return offers.map(function (o) {
      return FIELDS.map(function (f) {
        if (f === 'workers') return sanitize((o.improvement && o.improvement.workers) || '');
        if (f === 'status') return sanitize(o.status || 'draft');
        if (INPUT_KEYS.indexOf(f) >= 0) return sanitize(o.inputs && o.inputs[f]);
        return sanitize(o[f]);
      }).join(',');
    });
  }
  function buildCSV(offers) {
    // BOM so Excel opens Japanese text correctly
    return '\ufeff' + [header()].concat(toRows(offers)).join('\r\n');
  }
  function template() {
    return '\ufeff' + header() + '\r\n' + 'Line operators,Nagoya Precision Parts Co.,Line operator,Toyota City Aichi,185000,28000,12000,29000,10500,25900,42000,9500,8000,12,draft';
  }
  // Full CSV parser: quoted fields, escaped quotes, CRLF.
  function parse(text) {
    text = String(text || '').replace(/^\ufeff/, '');
    var rows = [], field = '', inQ = false, row = [];
    function pushF() { row.push(field); field = ''; }
    function pushR() { if (row.length) { rows.push(row); } row = []; }
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (inQ) {
        if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false; }
        else field += ch;
      } else if (ch === '"') inQ = true;
      else if (ch === ',') pushF();
      else if (ch === '\n') { pushF(); pushR(); }
      else if (ch !== '\r') field += ch;
    }
    pushF(); pushR();
    return rows.filter(function (r) { return r.join('').trim() !== ''; });
  }
  // Map a parsed row to an offer-like object with validation issues noted.
  function rowToOffer(row, C) {
    var o = {}, issues = [];
    FIELDS.forEach(function (f, i) { o[f] = (row[i] || '').replace(/^'/, ''); });
    if (!o.name && !o.job) issues.push('missing-name');
    var baseP = C.parseField(o.base);
    if (!o.base) issues.push('missing-base');
    else if (baseP.invalid) issues.push('invalid-base');
    INPUT_KEYS.forEach(function (k) { var p = C.parseField(o[k]); if (o[k] && p.invalid) issues.push('invalid-' + k); });
    var w = parseFloat(String(o.workers || '1').replace(/[,\s]/g, ''));
    if (!isFinite(w) || w < 1 || Math.floor(w) !== w) o.workers = '1';
    return { errors: issues, record: {
      name: o.name || o.job || '', company: o.company || '', job: o.job || '', location: o.location || '',
      status: ['draft', 'ready', 'shared', 'archived', 'approved'].indexOf(o.status) >= 0 ? (o.status === 'shared' ? 'ready' : o.status) : 'draft',
      inputs: (function () { var m = {}; INPUT_KEYS.forEach(function (k) { m[k] = o[k] || ''; }); return m; })(),
      workers: o.workers || '1'
    } };
  }
  return { buildCSV: buildCSV, template: template, parse: parse, rowToOffer: rowToOffer, FIELDS: FIELDS, sanitize: sanitize };
}));