// Question suggestions generated from missing information and detected concerns.
// Respectful, practical wording in three languages. Never accuses the employer.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.MiraiWQGen = factory(); }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // Each rule: id -> { en: fn(vars), ja: fn(vars), id: fn(vars) }
  var RULES = [
    { id: 'w.missing-ded', ap: function (o, w) { return w.dedMiss; },
      en: function () { return 'Could you tell me the estimated monthly amounts for income tax, resident tax and social insurance for this position?'; },
      ja: function () { return 'このポジションの所得税・住民税・社会保険料の月額見込みを教えていただけますか？'; },
      id: function () { return 'Bolehkah Anda memberi tahu perkiraan bulanan pajak penghasilan, pajak daerah, dan asuransi sosial untuk posisi ini?'; } },
    { id: 'w.missing-living', ap: function (o, w) { return w.livMiss; },
      en: function () { return 'Are housing, utilities and transportation costs paid by the company, the dormitory or by me? I would like to plan my monthly budget.'; },
      ja: function () { return '住宅費・光熱費・交通費は会社・寮負担ですか、それとも自己負担ですか？毎月の予算を立てたいです。'; },
      id: function () { return 'Apakah biaya perumahan, utilitas, dan transportasi ditanggung perusahaan/asrama atau oleh saya sendiri? Saya ingin merencanakan anggaran bulanan.'; } },
    { id: 'w.ot-share', ap: function (o, w, s) { return s && o.overtime > 0; },
      en: function (v) { return 'The offer includes estimated overtime of ¥' + v.ot + ' per month. How many hours of overtime per month is this based on, and how much overtime was actually worked recently?'; },
      ja: function (v) { return 'オファーには月' + v.ot + '円の残業見込みがあります。月平均の残業時間はどのくらいで、直近の実績はどれくらいですか？'; },
      id: function (v) { return 'Penawaran mencantumkan lembur estimasi ¥' + v.ot + ' per bulan. Ini berdasarkan berapa jam lembur per bulan, dan berapa lembur aktual baru-baru ini?'; } },
    { id: 'w.no-separate-n', ap: function (o, w) { return !o.taxesN && !o.insuranceN && (o.taxesW || o.insuranceW); },
      en: function () { return 'If a month has no overtime, will the salary deductions (taxes, social insurance) stay the same or change?'; },
      ja: function () { return '残業がない月の場合、給与からの控除（税金・社会保険料）は同じですか、それとも変わりますか？'; },
      id: function () { return 'Jika suatu bulan tidak ada lembur, apakah potongan gaji (pajak, asuransi sosial) tetap sama atau berubah?'; } },
    { id: 'w.allow-note', ap: function (o) { return o.snapshotModes && (o.snapshotModes.housing === 'allow' || o.snapshotModes.transport === 'allow'); },
      en: function () { return 'Is the housing/transport support paid as a cash allowance or as a reimbursement of actual costs? Will it be taxed?'; },
      ja: function () { return '住居・交通のサポートは現金手当ですか、実費支給ですか？課税対象になりますか？'; },
      id: function () { return 'Apakah dukungan perumahan/transportasi dibayar sebagai tunjangan tunai atau reimbursement biaya aktual? Apakah dikenakan pajak?'; } },
    { id: 'w.deficit', ap: function (o, w, s) { return s && s.remainingN != null && s.remainingN < 0; },
      en: function () { return 'Based on my current assumptions, my listed costs may exceed my income without overtime. Are there options to reduce housing costs, such as a cheaper room or a housing subsidy?'; },
      ja: function () { return '私の前提では、残業なしの月は掲載費用が収入を超える可能性があります。より安い部屋や住宅補助など、住居費を抑える選択肢はありますか？'; },
      id: function () { return 'Berdasarkan asumsi saya saat ini, biaya tercantum saya mungkin melebihi pendapatan tanpa lembur. Apakah ada opsi mengurangi biaya perumahan, misalnya kamar lebih murah atau subsidi perumahan?'; } },
    { id: 'w.reloc-unset', ap: function () { return true; },
      en: function () { return 'Are there any initial costs when starting (airfare, dormitory deposit, equipment) and does the company offer any support for them?'; },
      ja: function () { return '入社時の初期費用（渡航費・寮の敷金・備品など）はありますか？また、会社からのサポートはありますか？'; },
      id: function () { return 'Apakah ada biaya awal saat mulai (tiket pesawat, deposit asrama, perlengkapan) dan apakah perusahaan memberikan dukungan untuk itu?'; } },
    { id: 'w.save-gap', ap: function (o, w, s, goals) { return goals && goals.monthlySave; },
      en: function () { return 'I am planning my savings carefully. Are there review schedules or conditions under which the base salary could increase?'; },
      ja: function () { return '貯金計画を立てています。基本給が上がる可能性のある見直し時期や条件はありますか？'; },
      id: function () { return 'Saya merencanakan tabungan dengan hati-hati. Apakah ada jadwal peninjauan atau kondisi di mana gaji pokok bisa dinaikkan?'; } }
  ];

  function wflags(offer) {
    var o = offer.inputs || {};
    return { dedMiss: (!o.taxesW || !o.insuranceW), livMiss: (!o.housing || !o.utilities || !o.transport) };
  }

  function suggest(offer, summaryC, goals, lang) {
    lang = lang || 'en';
    var w = wflags(offer);
    var out = [];
    RULES.forEach(function (r) {
      try {
        var vars = { ot: (String(offer.inputs.overtime || '').replace(/[^0-9]/g, '') || '') };
        if (r.ap(offer, w, summaryC, goals)) out.push({ id: r.id, text: r[lang] ? r[lang](vars) : r.en(vars) });
      } catch (e) {}
    });
    return out;
  }
  return { suggest: suggest, RULES: RULES };
}));