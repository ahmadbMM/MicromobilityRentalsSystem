// Trusted Types, the trial (web-security-4 step 1). functions/_middleware.js adds this file, and a report-only policy, to a
// small share of page loads while MM_TT_REPORT is set, and to none otherwise. The policy names no report address: a page
// writes markup hundreds of times, and each report of the browser's own would also carry the first letters of what was
// written, a rider's name among them. This file hears the same events, keeps each place in the code once, and sends five of
// them, picked at random, once per page load: the kind of write and where it is, never what was written.
(function () {
  var seen = {}, list = [], over = false;
  function heard(e) {
    if (e.effectiveDirective !== 'require-trusted-types-for') return;
    var file = String(e.sourceFile || '').split('?')[0], at = file + ':' + e.lineNumber + ':' + e.columnNumber;
    if (seen[at] || list.length >= 300) return;
    seen[at] = 1;
    list.push({ body: { effectiveDirective: e.effectiveDirective, blockedURL: 'trusted-types-sink', sourceFile: file,
      lineNumber: e.lineNumber + ':' + e.columnNumber, sample: String(e.sample || '').split('|')[0].slice(0, 40),
      documentURL: location.origin + location.pathname } });
  }
  function send() {
    if (over || !list.length) return;
    over = true;
    document.removeEventListener('securitypolicyviolation', heard);
    var five = [];
    while (five.length < 5 && list.length) five.push(list.splice(Math.floor(Math.random() * list.length), 1)[0]);
    try { navigator.sendBeacon('/api/csp-report', JSON.stringify(five)); } catch (_) { /* a trial never breaks the page */ }
  }
  document.addEventListener('securitypolicyviolation', heard);
  setTimeout(send, 60000);
  window.addEventListener('pagehide', send);
})();
