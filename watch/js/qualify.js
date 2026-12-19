/* Quick check: 3 taps, then the calendar opens. No personal details are asked for or
   stored here: the booking calendar takes the name, phone and email. */
(function () {
  "use strict";
  // Answers that rule someone out: question (data-q) -> options (data-v)
  var DISQUALIFY = { business: ["shop"], trading: ["under-1"], budget: ["no"] };
  var root = document.getElementById("qz"), cal = document.getElementById("lp-cal");
  if (!root || !cal) { return; }
  var steps = [].slice.call(root.querySelectorAll(".qz-step"));
  var qs = steps.filter(function (s) { return s.dataset.q; });
  var end = steps.indexOf(root.querySelector(".qz-no"));
  var bar = root.querySelector(".qz-prog span"), count = root.querySelector(".qz-count");
  var answers = {}, current = 0, busy = false, stoppedAt = 0;

  function show(i, quiet) {
    current = i;
    steps.forEach(function (s, n) { s.hidden = n !== i; });
    bar.style.width = Math.min(i, qs.length) / qs.length * 100 + "%";
    count.hidden = i >= qs.length;
    count.textContent = "Question " + (i + 1) + " of " + qs.length;
    if (quiet) { return; }
    if (root.getBoundingClientRect().top < 0) { root.scrollIntoView({ behavior: "smooth", block: "start" }); }
    var t = steps[i].querySelector("legend, .qz-legend");
    if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); }
  }
  function track(name, data) { if (window.siteTrack) { window.siteTrack.event(name, data || {}, { custom: name !== "Lead" }); } }
  function finish() {
    var why = Object.keys(DISQUALIFY).filter(function (k) { return DISQUALIFY[k].indexOf(answers[k]) > -1; })[0];
    if (why) {
      root.querySelectorAll("[data-why]").forEach(function (p) { p.hidden = p.dataset.why !== why; });
      track("NotAFit", { reason: why });
      stoppedAt = qs.findIndex(function (s) { return s.dataset.q === why; });
      show(end);
      return;
    }
    track("Lead", { content_name: "Quick check passed" });
    root.hidden = true; cal.hidden = false;
    window.siteCal.load({});
    cal.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  qs.forEach(function (step, i) {
    step.querySelectorAll(".qz-opt").forEach(function (o) {
      o.addEventListener("click", function () {
        if (busy || current !== i) { return; }
        busy = true;
        step.querySelectorAll(".qz-opt").forEach(function (x) { x.setAttribute("aria-pressed", x === o ? "true" : "false"); });
        answers[step.dataset.q] = o.dataset.v;
        // An answer that rules someone out stops right there, so it's clear which answer did it
        var out = (DISQUALIFY[step.dataset.q] || []).indexOf(o.dataset.v) > -1;
        setTimeout(function () { busy = false; if (!out && i + 1 < qs.length) { show(i + 1); } else { finish(); } }, 220);
      });
    });
  });
  root.querySelectorAll("[data-back]").forEach(function (b) {
    b.addEventListener("click", function () { show(current === end ? stoppedAt : Math.max(0, current - 1)); });
  });
  cal.querySelector("[data-redo]").addEventListener("click", function () { cal.hidden = true; root.hidden = false; show(0); });
  show(0, true);
})();
