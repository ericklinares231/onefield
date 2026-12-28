// The website's moving parts: tabs, sections that fade in, numbers that count up,
// and the "Try the math" calculator. The page reads fine without any of it.
(function () {
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Tabs (Who we serve, the videos): click, or arrow keys between tabs.
  document.querySelectorAll("[data-tabs]").forEach(function (box) {
    var tabs = Array.prototype.slice.call(box.querySelectorAll('[role="tab"]'));
    function select(tab) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute("aria-selected", on ? "true" : "false");
        t.tabIndex = on ? 0 : -1;
        var panel = document.getElementById(t.getAttribute("aria-controls"));
        panel.hidden = !on;
        // A video that's hidden stops playing.
        if (!on) panel.querySelectorAll("video").forEach(function (v) { v.pause(); });
      });
    }
    tabs.forEach(function (t, i) {
      t.addEventListener("click", function () { select(t); });
      t.addEventListener("keydown", function (e) {
        var next = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : null;
        if (next === null) return;
        e.preventDefault();
        var to = tabs[(next + tabs.length) % tabs.length];
        to.focus();
        select(to);
      });
    });
  });

  // Fade in on scroll, and count the strip's numbers up once.
  function countUp(el) {
    var end = Number(el.getAttribute("data-count"));
    var suffix = el.getAttribute("data-suffix") || "";
    if (reduce || !end) return;
    var t0 = null;
    function step(t) {
      if (t0 === null) t0 = t;
      var k = Math.min(1, (t - t0) / 900);
      el.textContent = Math.round(end * (1 - Math.pow(1 - k, 3))) + suffix;
      if (k < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  var items = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add("in");
        e.target.querySelectorAll("[data-count]").forEach(countUp);
        io.unobserve(e.target);
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    items.forEach(function (el) { io.observe(el); });
  } else {
    items.forEach(function (el) { el.classList.add("in"); });
  }

  // Try the math: the app's own formulas (lib/calc/volume.ts, fcc.ts, lib/checks/flow-drift.ts).
  // Nothing is assumed: a missing or impossible entry says so instead of a result.
  var form = document.getElementById("calc");
  if (!form) return;
  var LIMIT = 0.01, DRIFT = 0.05, AREA = 385, FIELD = 0.00785;
  var $ = function (id) { return document.getElementById(id); };
  function minutesOf(hhmm) {
    var m = /^(\d{2}):(\d{2})$/.exec(hhmm || "");
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  }
  function num(name) {
    var v = form.elements[name].value.trim();
    return v === "" ? NaN : Number(v);
  }
  var fmt = function (n, d) { return n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); };
  function litres(n) { return fmt(n, Number.isInteger(n) ? 0 : 1) + " L"; }
  function flag(kind, text) { return '<div class="out-flag ' + kind + '"><span class="m-tri">' + (kind === "ok" ? "✓" : "!") + "</span><span>" + text + "</span></div>"; }

  function work() {
    var start = minutesOf(form.elements.start.value), stop = minutesOf(form.elements.stop.value);
    var pre = num("pre"), post = num("post"), fibers = num("fibers"), fields = num("fields"), bf = num("bfibers"), bfl = num("bfields");
    var problems = [];
    if (start === null || stop === null) problems.push("Enter both pump times.");
    else if (stop <= start) problems.push("Stop pump must be after Start pump.");
    if (!(pre > 0) || !(post > 0)) problems.push("Both flows must be more than 0 LPM.");
    if (!(fibers >= 0) || fibers * 2 !== Math.round(fibers * 2)) problems.push("Fibers are counted in halves (0, 0.5, 1 ...).");
    if (!(fields > 0) || !Number.isInteger(fields)) problems.push("Fields counted must be a whole number above 0.");
    if (!(bf >= 0) || bf * 2 !== Math.round(bf * 2) || !(bfl > 0) || !Number.isInteger(bfl)) problems.push("Enter the field blank's fibers and fields.");
    if (problems.length) {
      $("o-min").textContent = "–"; $("o-vol").textContent = "–"; $("o-fcc").textContent = "–";
      $("o-how").textContent = "";
      $("o-flags").innerHTML = problems.map(function (p) { return flag("stop", p); }).join("");
      return;
    }
    var mins = stop - start;
    var avg = (pre + post) / 2;
    var vol = mins * avg;
    var drift = Math.abs(post - pre) / pre;
    var fcc = ((fibers / fields - bf / bfl) * AREA) / (FIELD * vol * 1000);
    var shown = fcc < LIMIT ? "<0.01" : fcc.toFixed(4);
    $("o-min").textContent = String(mins);
    $("o-vol").textContent = litres(vol);
    $("o-fcc").textContent = shown + " f/cc";
    $("o-how").textContent = form.elements.start.value + " → " + form.elements.stop.value + " = " + mins + " min × " + fmt(avg, Math.abs(avg * 10 - Math.round(avg * 10)) < 1e-9 ? 1 : 2) + " LPM" + (pre === post ? "" : " (average)") + " = " + litres(vol) + ". f/cc = " + fcc.toFixed(4) + ".";
    var out = [];
    if (drift > DRIFT) out.push(flag("warn", "Flow changed " + Math.round(drift * 100) + "% (" + fmt(pre, 1) + " to " + fmt(post, 1) + " LPM), over the 5% limit. Flagged for the reviewer."));
    if (fibers / fields < bf / bfl) out.push(flag("stop", "Fewer fibers per field than the field blank: flagged, and no clearance letter until the reviewer looks."));
    else if (fcc >= LIMIT) out.push(flag("stop", "At or over 0.01 f/cc: this sample doesn't pass clearance."));
    else out.push(flag("ok", "Below 0.01 f/cc: passes clearance (COMAR 26.11.21)."));
    $("o-flags").innerHTML = out.join("");
  }
  form.addEventListener("input", work);
  work();
})();
