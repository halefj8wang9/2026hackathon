// Portable offer snapshot: the ONLY employer data allowed into the worker
// namespace. Private employer fields (budgets, on-costs, marginal rates,
// workforce sizes, replacement costs, scenario internals) never leave.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.MiraiSnap = factory(); }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var FORMAT = 'mirai-offer-snapshot';
  var VERSION = 1;
  // Whitelist: what a worker may receive about an offer.
  function buildOfferSnapshot(offer, preferred) {
    var sel = preferred && preferred.arr ? preferred.arr : (offer.improvement && offer.improvement.selected && (offer.improvement.selected.salary > 0 || offer.improvement.selected.housing > 0 || offer.improvement.selected.transport > 0) ? offer.improvement.selected : null);
    return {
      kind: FORMAT, v: VERSION,
      exportedAt: new Date().toISOString(),
      offer: {
        name: offer.name || '', company: offer.company || '', job: offer.job || '', location: offer.location || '',
        status: offer.status || 'draft',
        inputs: JSON.parse(JSON.stringify(offer.inputs || {})),
        details: JSON.parse(JSON.stringify(offer.details || {})),
        selected: sel ? { salary: sel.salary || 0, housing: sel.housing || 0, transport: sel.transport || 0 } : null,
        modes: preferred && preferred.modes ? preferred.modes : (offer.improvement ? { housing: offer.improvement.housing && offer.improvement.housing.mode, transport: offer.improvement.transport && offer.improvement.transport.mode } : null)
      }
    };
  }
  function parseSnapshot(text) {
    var d;
    try { d = JSON.parse(text); } catch (e) { return { ok: false, error: 'not-json' }; }
    if (!d || d.kind !== FORMAT || d.v !== VERSION || !d.offer) return { ok: false, error: 'bad-format' };
    // hard deny-list: refuse payloads carrying employer-private fields
    var forbidden = ['budget', 'oncostPct', 'marginalPct', 'replacementCost', 'workers', 'scenarios'];
    forbidden.forEach(function (k) { if (k in d.offer) delete d.offer[k]; });
    return { ok: true, snapshot: d };
  }
  return { buildOfferSnapshot: buildOfferSnapshot, parseSnapshot: parseSnapshot, FORMAT: FORMAT, VERSION: VERSION };
}));