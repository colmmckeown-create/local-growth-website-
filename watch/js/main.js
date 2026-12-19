(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var yr = document.getElementById("yr");
  if (yr) { yr.textContent = new Date().getFullYear(); }

  /* ---------- Meta pixel + Conversions API ----------
     window.siteTrack.event(name, data, opts) fires the browser pixel AND
     posts the same event to /api/capi, both with one event_id, so Meta
     dedupes them into a single conversion. opts: { custom: true } for
     trackCustom, { id: "..." } to choose the event_id.
     window.siteTrack.identify(contact) hashes email/phone/name (SHA-256)
     and hands them to the pixel (advanced matching) and every later
     server event. The hashes are kept so a return visit still matches. */
  // CONFIG: your Meta pixel ID ("" = no pixel). CAPI_URL = your Conversions API endpoint ("" = browser pixel only).
  var PIXEL_ID = "";
  var CAPI_URL = "";
  // CONFIG: the business's country (2 letters, lower case) and its dialling code, for matching leads to Meta users
  // CONFIG: live domain(s), comma separated, subdomains included. Only these send anything to Meta,
  // so local previews, *.vercel.app links and screenshots never land in the real data. "" = any host.
  var LIVE_HOSTS = "";
  var HOSTS = LIVE_HOSTS.split(",").map(function (h) { return h.trim().toLowerCase(); }).filter(Boolean);
  var LIVE = !HOSTS.length || HOSTS.some(function (h) { var n = location.hostname.toLowerCase(); return n === h || n.slice(-(h.length + 1)) === "." + h; });
  var COUNTRY = "ie";
  var DIAL_CODE = "353";
  var AM_STORE = "lp-am-v1";
  var userData = null;

  function getCookie(name) {
    var m = document.cookie.match(new RegExp("(?:^|;\\s*)" + name + "=([^;]*)"));
    return m ? decodeURIComponent(m[1]) : "";
  }
  function setCookie(name, value) {
    document.cookie = name + "=" + value + "; max-age=7776000; path=/; SameSite=Lax";
  }

  // Same cookie formats the pixel uses, created here if it's blocked or slow
  var fbclid = new URLSearchParams(location.search).get("fbclid");
  if (fbclid && !getCookie("_fbc")) { setCookie("_fbc", "fb.1." + Date.now() + "." + fbclid); }
  function fbp() {
    var v = getCookie("_fbp");
    if (!v) {
      v = "fb.1." + Date.now() + "." + Math.floor(Math.random() * 1e10);
      setCookie("_fbp", v);
    }
    return v;
  }

  function eventId(name) {
    return name.toLowerCase() + "." + Date.now().toString(36) + "." + Math.random().toString(36).slice(2, 10);
  }

  function sendServer(payload) {
    if (!CAPI_URL || !LIVE) { return; }
    var body = JSON.stringify(payload);
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(CAPI_URL, new Blob([body], { type: "application/json" }))) { return; }
    } catch (e) { /* fall through to fetch */ }
    try {
      fetch(CAPI_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: body, keepalive: true })
        .catch(function () { /* tracking never blocks the page */ });
    } catch (e) { /* ignore */ }
  }

  function trackEvent(name, data, opts) {
    if (!PIXEL_ID && !CAPI_URL) { return ""; } // no tracking set up: set no cookies, send nothing
    opts = opts || {};
    var id = opts.id || eventId(name);
    data = data || {};
    if (window.fbq && LIVE) { window.fbq(opts.custom ? "trackCustom" : "track", name, data, { eventID: id }); }
    sendServer({
      event_name: name,
      event_id: id,
      event_source_url: location.href,
      custom_data: data,
      user_data: Object.assign({ fbp: fbp(), fbc: getCookie("_fbc") }, userData || {})
    });
    return id;
  }

  function sha256(text) {
    if (!text || !window.crypto || !crypto.subtle) { return Promise.resolve(""); }
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
    });
  }

  // Meta's normalising rules: digits only, with the country code (AU: 0412 345 678 -> 61412345678)
  function normPhone(p) {
    var d = String(p || "").replace(/\D/g, "");
    if (/^0\d{8,10}$/.test(d)) { return DIAL_CODE + d.slice(1); }
    return d;
  }
  function normName(n) { return String(n || "").trim().toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""); }

  function applyUserData(ud) {
    userData = ud;
    // Re-running init with the same ID updates the pixel's advanced matching
    if (window.fbq && PIXEL_ID) { window.fbq("init", PIXEL_ID, ud); }
  }

  function identify(contact) {
    var email = String(contact.email || "").trim().toLowerCase();
    var parts = String(contact.name || "").trim().split(/\s+/);
    var raw = {
      em: email,
      ph: normPhone(contact.phone),
      fn: normName(parts[0]),
      ln: parts.length > 1 ? normName(parts[parts.length - 1]) : "",
      external_id: email,
      country: COUNTRY
    };
    var keys = Object.keys(raw);
    return Promise.all(keys.map(function (k) { return sha256(raw[k]); })).then(function (hashes) {
      var ud = {};
      keys.forEach(function (k, i) { if (hashes[i]) { ud[k] = hashes[i]; } });
      if (!ud.em && !ud.ph) { return null; }
      applyUserData(ud);
      try { localStorage.setItem(AM_STORE, JSON.stringify(ud)); } catch (e) { /* private mode */ }
      return ud;
    }).catch(function () { return null; });
  }

  try {
    var savedUd = JSON.parse(localStorage.getItem(AM_STORE) || "null");
    if (savedUd && savedUd.em) { applyUserData(savedUd); }
  } catch (e) { /* ignore */ }

  window.siteTrack = {
    event: trackEvent,
    identify: identify,
    // for the Cal prefill, so the booking webhook can match the same browser
    ids: function () { return { fbp: fbp(), fbc: getCookie("_fbc"), ua: navigator.userAgent.slice(0, 400) }; }
  };

  /* ---------- nav: hairline once scrolled, mobile menu ---------- */
  var nav = document.getElementById("nav");
  var burger = nav && nav.querySelector(".burger");

  function onScroll() {
    if (nav) { nav.classList.toggle("is-scrolled", window.scrollY > 8); }
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  function setMenu(open) {
    nav.classList.toggle("is-open", open);
    burger.setAttribute("aria-expanded", open ? "true" : "false");
    burger.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  }
  if (burger) {
    burger.addEventListener("click", function () { setMenu(!nav.classList.contains("is-open")); });
    nav.querySelectorAll(".mobile-menu a").forEach(function (a) {
      a.addEventListener("click", function () { setMenu(false); });
    });
    document.addEventListener("click", function (e) {
      if (nav.classList.contains("is-open") && !nav.contains(e.target)) { setMenu(false); }
    });
  }

  /* ---------- video lightbox (Vimeo by default, YouTube via data-provider) ---------- */
  var modal = document.getElementById("video-modal");
  var frame = document.getElementById("modal-frame");

  function openVideo(el) {
    var id = el.dataset.video;
    var src = el.dataset.provider === "youtube"
      ? "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1&rel=0&modestbranding=1"
      : "https://player.vimeo.com/video/" + id + "?autoplay=1&title=0&byline=0&portrait=0&badge=0&dnt=1";
    frame.className = "modal-frame " + (el.dataset.ratio === "vertical" ? "is-vertical" : "is-horizontal");
    frame.innerHTML = '<iframe src="' + src + '" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen title="Video"></iframe>';
    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");
    modal.querySelector(".modal-x").focus();
  }
  function closeVideo() {
    if (!modal.classList.contains("is-open")) { return; }
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("modal-open");
    frame.innerHTML = "";
  }
  if (modal) {
    document.querySelectorAll("[data-video]").forEach(function (el) {
      el.addEventListener("click", function () { openVideo(el); });
      // the reel phone is a div acting as a button
      if (el.tagName !== "BUTTON") {
        el.addEventListener("keydown", function (e) {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openVideo(el); }
        });
      }
    });
    modal.querySelector(".modal-x").addEventListener("click", closeVideo);
    modal.addEventListener("click", function (e) { if (e.target === modal) { closeVideo(); } });
  }

  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") { return; }
    if (modal) { closeVideo(); }
    if (nav && nav.classList.contains("is-open")) { setMenu(false); }
  });

  /* ---------- reel ad: muted background loop inside the phone ----------
     Loaded after the page settles so it never slows the first paint.
     The poster image shows until the video is actually playing. */
  var reel = document.querySelector("[data-reel]");
  function loadReel() {
    var box = reel.querySelector(".reel-embed");
    if (box.firstChild) { return; }
    var iframe = document.createElement("iframe");
    iframe.src = "https://player.vimeo.com/video/" + reel.dataset.reel + "?background=1&autoplay=1&muted=1&loop=1&dnt=1";
    iframe.allow = "autoplay; picture-in-picture";
    iframe.title = "Reel ad example";
    iframe.tabIndex = -1;
    iframe.addEventListener("load", function () {
      setTimeout(function () { box.classList.add("is-ready"); }, 900);
    });
    box.appendChild(iframe);
  }
  var saveData = navigator.connection && navigator.connection.saveData;
  if (reel && !reduceMotion && !saveData) {
    var startReel = function () {
      if (window.requestIdleCallback) { requestIdleCallback(function () { loadReel(); }, { timeout: 1500 }); }
      else { setTimeout(loadReel, 400); }
    };
    if (document.readyState === "complete") { startReel(); } else { window.addEventListener("load", startReel); }
  }

  /* ---------- VSL (/getstarted): plays inline in its window ----------
     data-vsl holds the Vimeo ID. Empty means the video isn't in yet,
     so the poster stays up with its "coming soon" chip.

     With an ID it autoplays muted straight away (browsers only allow
     autoplay without sound), with the poster on top until the first frame
     is actually playing. One tap restarts it from 0:00 with sound.
     Vimeo's own controls are off (controls=0, keyboard=0), so nobody can
     scrub ahead; the video has its own progress bar burned in. Our overlay
     handles pause/play, plus full screen on phones.

     Pixel: ViewContent when they turn the sound on, then VideoWatch
     (custom) at 25/50/75/95% of the sound-on watch. Good retargeting audiences. */
  // CONFIG: where the VSL is hosted, set on the VSL button in index.html:
  //   data-vsl-host="bunny" (recommended) + data-vsl="<video ID>" + data-bunny-cdn="vz-xxxxxxxx-xxx.b-cdn.net"
  //   data-vsl-host="vimeo" + data-vsl="<Vimeo number>"
  //   data-vsl-host="file"  + data-vsl="https://.../video.mp4 or .m3u8" (any other host)
  var HLS_JS = "https://cdnjs.cloudflare.com/ajax/libs/hls.js/1.5.17/hls.min.js";
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var sc = document.createElement("script");
      sc.src = src; sc.async = true; sc.onload = res; sc.onerror = rej;
      document.head.appendChild(sc);
    });
  }
  // Wraps a <video> so it answers like the Vimeo player API below (promises + events)
  function videoPlayer(v) {
    var ok = function (x) { return Promise.resolve(x); };
    return {
      setCurrentTime: function (t) { try { v.currentTime = t; } catch (e) { /* not ready */ } return ok(); },
      setMuted: function (m) { v.muted = m; return ok(); },
      setVolume: function (x) { v.volume = x; return ok(); },
      play: function () { return v.play() || ok(); },
      pause: function () { v.pause(); return ok(); },
      getPaused: function () { return ok(v.paused); },
      requestFullscreen: function () {
        if (v.webkitEnterFullscreen) { v.webkitEnterFullscreen(); return ok(); }
        return v.requestFullscreen ? v.requestFullscreen() : ok();
      },
      on: function (ev, fn) {
        var data = function () { return { seconds: v.currentTime, duration: v.duration }; };
        v.addEventListener(ev, function () { fn(data()); });
      }
    };
  }

  document.querySelectorAll("[data-vsl]").forEach(function (btn) {
    var id = btn.dataset.vsl;
    if (!id) { btn.disabled = true; return; }
    var host = btn.dataset.vslHost || "vimeo";
    var screen = btn.parentNode;
    screen.classList.add("vsl-live");
    var tracker = window.VslTrack ? window.VslTrack.view({ video: btn.dataset.vslName || "VSL", vsl: true, el: screen }) : null;

    var iframe = null, video = null;
    if (host === "vimeo") {
      iframe = document.createElement("iframe");
      iframe.src = "https://player.vimeo.com/video/" + id +
        "?autoplay=1&muted=1&controls=0&keyboard=0&playsinline=1&autopause=0&loop=0" +
        "&title=0&byline=0&portrait=0&badge=0&dnt=1&quality=auto";
      iframe.allow = "autoplay; fullscreen; picture-in-picture";
      iframe.allowFullscreen = true;
      iframe.title = "Watch this first";
      iframe.tabIndex = -1;
      screen.insertBefore(iframe, btn);
    } else {
      video = document.createElement("video");
      video.muted = true; video.autoplay = true; video.playsInline = true;
      video.setAttribute("playsinline", ""); video.setAttribute("muted", "");
      video.preload = "auto";
      video.tabIndex = -1;
      screen.insertBefore(video, btn);
    }

    // Overlay: catches taps (the iframe itself gets none) and holds our controls
    var ui = document.createElement("div");
    ui.className = "vsl-ui";
    ui.innerHTML =
      '<button type="button" class="vsl-sound"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg><span>Tap to watch with sound</span></button>' +
      '<button type="button" class="vsl-toggle" aria-label="Pause"></button>' +
      '<span class="vsl-paused" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30"><path fill="currentColor" d="M8 5v14l11-7z"/></svg></span>' +
      '<div class="vsl-bar">' +
        '<button type="button" class="vsl-pp" aria-label="Pause or play">' +
          '<svg class="i-pause" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>' +
          '<svg class="i-play" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M8 5v14l11-7z"/></svg></button>' +
        '<button type="button" class="vsl-fs" aria-label="Full screen"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M5 5h5v2H7v3H5V5zm9 0h5v5h-2V7h-3V5zM5 14h2v3h3v2H5v-5zm12 3v-3h2v5h-5v-2h3z"/></svg></button>' +
      '</div>' +
      '<div class="vsl-end"><p>Ready when you are.</p><a class="btn btn-blue" href="#book">Book a free call <span class="arr" aria-hidden="true">→</span></a><button type="button" class="vsl-again">Watch again</button></div>';
    screen.appendChild(ui);

    var player = null;
    var soundOn = false;
    var marks = [25, 50, 75, 95];
    var furthest = 0; // furthest point actually watched, for the no-skip guard
    var sent = {};

    function state(name) { screen.dataset.state = name; }
    state("loading");

    function unmute() {
      if (!player) { return; }
      soundOn = true;
      furthest = 0;
      state("sound");
      trackEvent("ViewContent", { content_name: "VSL" });
      if (tracker) { tracker.play(); tracker.seeked(0); }
      // Restart from the top so they hear it from the first word
      player.setCurrentTime(0).catch(function () {});
      player.setMuted(false).catch(function () {});
      player.setVolume(1).catch(function () {});
      player.play().catch(function () {});
    }

    // Poster button: before the player is up (or if autoplay was blocked,
    // e.g. iPhone Low Power Mode) a tap starts it with sound
    btn.addEventListener("click", function () {
      if (player) { unmute(); } else { btn.dataset.wantSound = "1"; }
    });
    ui.querySelector(".vsl-sound").addEventListener("click", unmute);
    function togglePlay() {
      if (!player) { return; }
      if (!soundOn) { unmute(); return; }
      player.getPaused().then(function (p) { return p ? player.play() : player.pause(); }).catch(function () {});
    }
    ui.querySelector(".vsl-toggle").addEventListener("click", togglePlay);
    ui.querySelector(".vsl-pp").addEventListener("click", togglePlay);

    // Full screen is phones only (on a laptop they keep listening while they
    // book below). Android can full screen our frame, so the pause button comes
    // with it; iPhone can't, so it opens Vimeo's own player with its Done button.
    function fsEl() { return document.fullscreenElement || document.webkitFullscreenElement; }
    ui.querySelector(".vsl-fs").addEventListener("click", function () {
      if (!player) { return; }
      if (fsEl()) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
      if (!soundOn) { unmute(); }
      if (screen.requestFullscreen) { screen.requestFullscreen().catch(function () { player.requestFullscreen().catch(function () {}); }); }
      else { player.requestFullscreen().catch(function () {}); }
    });
    ["fullscreenchange", "webkitfullscreenchange"].forEach(function (ev) {
      document.addEventListener(ev, function () { screen.classList.toggle("is-fs", fsEl() === screen); wake(); });
    });

    // Buttons fade after a few still seconds while playing, back on any movement
    var idleTimer;
    function wake() {
      screen.classList.remove("is-idle");
      clearTimeout(idleTimer);
      idleTimer = setTimeout(function () {
        if (screen.dataset.state === "sound") { screen.classList.add("is-idle"); }
      }, 2800);
    }
    ["mousemove", "touchstart", "keydown"].forEach(function (ev) {
      screen.addEventListener(ev, wake, { passive: true });
    });
    // Space bar pauses in full screen, Esc is handled by the browser
    screen.addEventListener("keydown", function (e) {
      if (e.key === " " && fsEl() === screen) { e.preventDefault(); togglePlay(); }
    });

    ui.querySelector(".vsl-again").addEventListener("click", function () {
      sent = {};
      unmute();
    });

    function setup() {
      if (iframe) {
        if (!window.Vimeo || !window.Vimeo.Player) { return; }
        player = new window.Vimeo.Player(iframe);
      } else {
        player = videoPlayer(video);
      }
      player.on("playing", function () {
        screen.classList.add("is-playing");
        state(soundOn ? "sound" : "muted");
        wake();
        if (btn.dataset.wantSound && !soundOn) { unmute(); }
      });
      player.on("pause", function () { if (soundOn && screen.dataset.state !== "ended") { state("paused"); wake(); } });
      player.on("ended", function () {
        state("ended");
        if (tracker && soundOn) { tracker.end(); }
        if (fsEl() && document.exitFullscreen) { document.exitFullscreen().catch(function () {}); }
      });
      // iPhone full screen is Vimeo's native player, which always has a scrubber.
      // Rewinding is fine; dragging past what they've watched snaps back.
      player.on("seeked", function (d) {
        if (d && d.seconds > furthest + 1.5) { player.setCurrentTime(furthest).catch(function () {}); }
        if (tracker && d) { tracker.seeked(Math.min(d.seconds, furthest)); }
      });
      player.on("timeupdate", function (d) {
        if (!d) { return; }
        // only count normal playback, not a jump
        if (d.seconds > furthest && d.seconds - furthest < 2) { furthest = d.seconds; }
        if (!soundOn || !d.duration) { return; }
        if (tracker) { tracker.tick(d.seconds, d.duration); }
        // Count only what they've genuinely watched, so a skip that gets snapped back doesn't fire 50%
        var pct = (furthest / d.duration) * 100;
        marks.forEach(function (m) {
          if (pct >= m && !sent[m]) {
            sent[m] = true;
            trackEvent("VideoWatch", { content_name: "VSL", percent: m }, { custom: true });
          }
        });
      });
      // Muted autoplay never started (Low Power Mode, data saver): leave the poster's play button up
      setTimeout(function () {
        if (!screen.classList.contains("is-playing")) { state("blocked"); }
      }, 5000);
    }

    if (iframe) {
      if (window.Vimeo && window.Vimeo.Player) { setup(); }
      else { loadScript("https://player.vimeo.com/api/player.js").then(setup, function () {}); }
    } else {
      // Bunny Stream: HLS from the library's CDN, MP4 fallback. "file": the URL as given.
      var src = host === "bunny" ? "https://" + btn.dataset.bunnyCdn + "/" + id + "/playlist.m3u8" : id;
      var isHls = /\.m3u8(\?|$)/.test(src);
      var nativeHls = !!video.canPlayType("application/vnd.apple.mpegurl");
      setup();
      if (!isHls || nativeHls) { video.src = src; }
      else {
        (window.Hls ? Promise.resolve() : loadScript(HLS_JS)).then(function () {
          if (window.Hls && window.Hls.isSupported()) {
            var hls = new window.Hls({ capLevelToPlayerSize: true });
            hls.loadSource(src); hls.attachMedia(video);
          } else if (host === "bunny") {
            video.src = "https://" + btn.dataset.bunnyCdn + "/" + id + "/play_720p.mp4";
          }
        }, function () {
          if (host === "bunny") { video.src = "https://" + btn.dataset.bunnyCdn + "/" + id + "/play_720p.mp4"; }
        });
      }
      video.play().catch(function () { /* autoplay blocked: the poster's play button stays up */ });
    }
  });

  /* ---------- FAQ: smooth open/close, one at a time ---------- */
  var faqs = Array.prototype.slice.call(document.querySelectorAll(".faq details"));
  var FAQ_MS = reduceMotion ? 0 : 320;
  var FAQ_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

  function closeFaq(d) {
    var a = d.querySelector(".faq-a");
    if (!FAQ_MS || !a.animate) { d.open = false; return; }
    var anim = a.animate([{ height: a.offsetHeight + "px", opacity: 1 }, { height: "0px", opacity: 0 }], { duration: FAQ_MS, easing: FAQ_EASE, fill: "forwards" });
    d.classList.add("is-closing");
    var done = false;
    var finish = function () {
      if (done) { return; }
      done = true;
      d.open = false;
      d.classList.remove("is-closing");
      anim.cancel();
    };
    anim.onfinish = finish;
    setTimeout(finish, FAQ_MS + 60); // backstop if the animation is throttled (background tab)
  }
  function openFaq(d) {
    d.open = true;
    var a = d.querySelector(".faq-a");
    if (!FAQ_MS || !a.animate) { return; }
    a.animate([{ height: "0px", opacity: 0 }, { height: a.offsetHeight + "px", opacity: 1 }], { duration: FAQ_MS, easing: FAQ_EASE });
  }
  faqs.forEach(function (d) {
    d.querySelector("summary").addEventListener("click", function (e) {
      e.preventDefault();
      if (d.classList.contains("is-closing")) { return; }
      if (d.open) { closeFaq(d); return; }
      faqs.forEach(function (o) { if (o !== d && o.open) { closeFaq(o); } });
      openFaq(d);
    });
  });

  /* ---------- Cal.com inline embed ----------
     Loaded only when the booking section gets close, or the moment someone
     clicks a "Book" link, so the page itself stays light.
     A mount with data-gated (the /getstarted ad page) stays empty until the
     fit questions call window.siteCal.load(prefill). */
  // CONFIG: which booking tool. "cal" = Cal.com (CAL_LINK like "jane/discovery"),
  // "calendly" = Calendly (CALENDLY_URL like "https://calendly.com/jane/discovery").
  var BOOKING_PROVIDER = "ghl";
  var GHL_CALENDAR = "EakcrWWNZ55b6DJUoXNq"; // Local Growth 15-minute call, same calendar as the website
  var CAL_LINK = "your-username/your-event"; // CONFIG: your Cal.com link
  var CALENDLY_URL = ""; // CONFIG: your Calendly event link
  var calMount = document.getElementById("cal-embed");
  var calLoaded = false;

  // Calendly inline widget. Same job as the Cal.com embed below: loads in the
  // same box, prefilled from the fit check, and fires Schedule once on booking.
  function loadCalendly(prefill) {
    var p = prefill || {};
    var url = CALENDLY_URL + (CALENDLY_URL.indexOf("?") === -1 ? "?" : "&") + "hide_gdpr_banner=1";
    // Calendly hands this back to the dashboard's booking webhook as
    // tracking.salesforce_uuid, which links the booking to this VSL viewer.
    if (window.VslTrack && window.VslTrack.visitor) { url += "&salesforce_uuid=" + encodeURIComponent(window.VslTrack.visitor); }
    var start = function () {
      if (!window.Calendly) { return; }
      var loading = calMount.querySelector(".cal-loading");
      if (loading) { loading.remove(); }
      window.Calendly.initInlineWidget({
        url: url,
        parentElement: calMount,
        prefill: { name: p.name || "", email: p.email || "", customAnswers: { a1: p.notes || "" } },
        utm: { utmSource: p.utm_source || "", utmMedium: p.utm_medium || "", utmCampaign: p.utm_campaign || "", utmContent: p.utm_content || "", utmTerm: p.utm_term || "" }
      });
    };
    var css = document.createElement("link");
    css.rel = "stylesheet"; css.href = "https://assets.calendly.com/assets/external/widget.css";
    document.head.appendChild(css);
    var s = document.createElement("script");
    s.src = "https://assets.calendly.com/assets/external/widget.js"; s.async = true; s.onload = start;
    document.head.appendChild(s);
    calMount.style.minHeight = "700px";
    var booked = false;
    window.addEventListener("message", function (e) {
      if (booked || !e.data || e.data.event !== "calendly.event_scheduled") { return; }
      booked = true;
      var uri = (e.data.payload && e.data.payload.invitee && e.data.payload.invitee.uri) || "";
      var uid = uri.split("/").pop();
      trackEvent("Schedule", { content_name: "Strategy call" }, uid ? { id: "sched." + uid } : {});
      if (window.gtag) { window.gtag("event", "book_call"); }
    });
  }

  // GoHighLevel calendar: the same embed the main website uses
  function loadGhl() {
    var f = document.createElement("iframe");
    f.src = "https://go.localgrowth.ie/widget/booking/" + GHL_CALENDAR;
    f.id = GHL_CALENDAR + "_vsl"; f.title = "Pick a time"; f.setAttribute("scrolling", "no"); f.allow = "payment";
    f.addEventListener("load", function () { var l = calMount.querySelector(".cal-loading"); if (l) { l.remove(); } });
    calMount.appendChild(f);
    loadScript("https://go.localgrowth.ie/js/form_embed.js").catch(function () {});
  }

  function loadCal(prefill) {
    if (calLoaded || !calMount) { return; }
    if (calMount.dataset.gated !== undefined && !prefill) { return; }
    calLoaded = true;
    if (BOOKING_PROVIDER === "ghl") { loadGhl(); return; }
    if (BOOKING_PROVIDER === "calendly") { loadCalendly(prefill); return; }

    (function (C, A, L) {
      var p = function (a, ar) { a.q.push(ar); };
      var d = C.document;
      C.Cal = C.Cal || function () {
        var cal = C.Cal, ar = arguments;
        if (!cal.loaded) {
          cal.ns = {};
          cal.q = cal.q || [];
          d.head.appendChild(d.createElement("script")).src = A;
          cal.loaded = true;
        }
        if (ar[0] === L) {
          var api = function () { p(api, arguments); };
          var ns = ar[1];
          api.q = api.q || [];
          if (typeof ns === "string") {
            cal.ns[ns] = cal.ns[ns] || api;
            p(cal.ns[ns], ar);
            p(cal, ["initNamespace", ns]);
          } else { p(cal, ar); }
          return;
        }
        p(cal, ar);
      };
    })(window, "https://app.cal.com/embed/embed.js", "init");

    // dark by default; a page can ask for light with data-theme on the mount
    var calTheme = calMount.dataset.theme || "dark";

    // Booking conversions: pixel + /api/capi, plus gtag if it's ever added.
    // event_id is built from Cal's booking uid, the same ID /api/cal-webhook
    // uses, so all three copies of the booking count once.
    var booked = false;
    var onBooked = function (e) {
      if (booked) { return; }
      booked = true;
      var d = (e && e.detail && e.detail.data) || {};
      var uid = d.uid || (d.booking && d.booking.uid);
      trackEvent("Schedule", { content_name: "Strategy call" }, uid ? { id: "sched." + uid } : {});
      if (window.gtag) { window.gtag("event", "book_call"); }
    };

    try {
      Cal("init", { origin: "https://app.cal.com" });
      Cal("inline", {
        elementOrSelector: "#cal-embed",
        calLink: CAL_LINK,
        layout: "month_view",
        config: Object.assign({ theme: calTheme, layout: "month_view" }, prefill || {})
      });
      Cal("ui", { theme: calTheme, layout: "month_view", hideEventTypeDetails: false });
      Cal("on", { action: "bookingSuccessfulV2", callback: onBooked });
      Cal("on", { action: "bookingSuccessful", callback: onBooked });
    } catch (err) { /* the "open in a new tab" link below the window still works */ }

    // Clear the loading line once Cal's iframe arrives; nudge to the fallback link if it never does
    var loading = calMount.querySelector(".cal-loading");
    var tries = 0;
    var poll = setInterval(function () {
      tries++;
      if (calMount.querySelector("iframe")) {
        clearInterval(poll);
        if (loading) { loading.remove(); }
      } else if (tries >= 20) {
        clearInterval(poll);
        if (loading) { loading.textContent = "Calendar is taking a while. Use the link below instead."; }
      }
    }, 500);
  }

  window.siteCal = { load: loadCal, loaded: function () { return calLoaded; } };

  var book = document.getElementById("book");
  // data-eager (the /getstarted ad page) loads it straight away: booking is the whole point there
  if (calMount && calMount.dataset.gated !== undefined) {
    // nothing: js/qualify.js loads it once the visitor passes
  } else if (calMount && calMount.dataset.eager !== undefined) {
    loadCal();
  } else if (book && "IntersectionObserver" in window) {
    new IntersectionObserver(function (entries, obs) {
      if (entries[0].isIntersecting) { loadCal(); obs.disconnect(); }
    }, { rootMargin: "900px 0px" }).observe(book);
  } else {
    loadCal();
  }
  document.querySelectorAll('a[href="#book"]').forEach(function (a) {
    a.addEventListener("click", loadCal);
  });

  /* ---------- mobile sticky CTA ----------
     Shows once the hero is gone, hides again when the booking section is on screen. */
  var sticky = document.getElementById("sticky-cta");
  var hero = document.querySelector(".hero");
  if (sticky && hero && book && "IntersectionObserver" in window) {
    var pastHero = false, atBook = false;
    var update = function () { sticky.classList.toggle("is-on", pastHero && !atBook); };
    new IntersectionObserver(function (e) {
      pastHero = !e[0].isIntersecting && e[0].boundingClientRect.top < 0;
      update();
    }).observe(hero);
    new IntersectionObserver(function (e) {
      atBook = e[0].isIntersecting;
      update();
    }).observe(book);
  }
})();
