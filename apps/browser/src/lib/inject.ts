import {BLOCKED_DOMAINS} from './blocklist';

// Hides common ad containers on every page. Runs before page scripts.
const AD_SELECTORS = [
  '[id^="ad-"]',
  '[id^="ad_"]',
  '[class^="ad-"]',
  '[class*=" ad-slot"]',
  '[class*="advert"]',
  '[id*="advert"]',
  '[aria-label="Advertisement"]',
  '.adsense',
  '.ad-wrapper',
  '.ad-unit',
  '.ad-slot',
  '.ad-placeholder',
  '.banner-ad',
  '.sticky-ad',
  '.video-ad',
  '.popunder',
  'iframe[src*="adserver"]',
  'a[href*="doubleclick.net"]',
  'ins.adsbygoogle',
  'iframe[src*="doubleclick.net"]',
  'iframe[src*="googlesyndication.com"]',
  'iframe[id^="google_ads"]',
  '[id^="div-gpt-ad"]',
  '[id^="taboola"]',
  '.OUTBRAIN',
  '[data-ad-slot]',
  '[data-google-query-id]',
  '.ad-banner',
  '.ad-container',
  '.adsbox',
  '.sponsored-ad',
].join(',');

export const HIDE_ADS_SCRIPT = `(function () {
  try {
    var style = document.createElement('style');
    style.setAttribute('data-orbit', 'adblock');
    style.textContent = ${JSON.stringify(
      `${AD_SELECTORS}{display:none !important;}`,
    )};
    (document.head || document.documentElement).appendChild(style);
  } catch (e) {}
})();
true;`;

// In-page ad blocker: stops pages loading ad scripts, frames and images,
// and background ad requests, from the domains on the blocklist. Runs
// before the page's own scripts.
export const AD_GUARD_SCRIPT = `(function (list) {
  try {
    if (window.__orbitAdGuard) { return; }
    window.__orbitAdGuard = true;
    var blocked = function (u) {
      if (!u) { return false; }
      try {
        var h = new URL(String(u), location.href).hostname.toLowerCase();
        for (var i = 0; i < list.length; i++) {
          if (h === list[i] || h.slice(-list[i].length - 1) === '.' + list[i]) {
            return true;
          }
        }
      } catch (e) {}
      return false;
    };
    var realFetch = window.fetch;
    if (realFetch) {
      window.fetch = function (input, init) {
        var u = typeof input === 'string' ? input : (input && input.url);
        if (blocked(u)) { return Promise.reject(new TypeError('Blocked ad')); }
        return realFetch.apply(this, arguments);
      };
    }
    var open = XMLHttpRequest.prototype.open;
    var send = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (method, url) {
      this.__orbitBlocked = blocked(url);
      return open.apply(this, arguments);
    };
    XMLHttpRequest.prototype.send = function () {
      if (this.__orbitBlocked) { return; }
      return send.apply(this, arguments);
    };
    var clean = function (node) {
      if (!node || node.nodeType !== 1) { return; }
      var tag = node.tagName;
      if ((tag === 'SCRIPT' || tag === 'IFRAME' || tag === 'IMG') &&
          blocked(node.src || node.getAttribute('src'))) {
        if (tag === 'SCRIPT') { node.type = 'javascript/blocked'; }
        node.remove();
        return;
      }
      if (node.querySelectorAll) {
        var inner = node.querySelectorAll('script[src], iframe[src], img[src]');
        for (var i = 0; i < inner.length; i++) { clean(inner[i]); }
      }
    };
    new MutationObserver(function (records) {
      for (var r = 0; r < records.length; r++) {
        var added = records[r].addedNodes;
        for (var n = 0; n < added.length; n++) { clean(added[n]); }
      }
    }).observe(document.documentElement || document, {childList: true, subtree: true});
  } catch (e) {}
})(${JSON.stringify(BLOCKED_DOMAINS)});
true;`;

export const RELOAD_SCRIPT = 'window.location.reload(); true;';


// Smooth scroll of whatever is under the pointer: an inner scrolling panel
// (a feed, a list, a comment box) if there is one, otherwise the page.
export const smoothScrollScript = (
  x: number,
  y: number,
  dx: number,
  dy: number,
): string => {
  const n = (v: number) => (Number.isFinite(v) ? Math.round(v) : 0);
  return `(function (x, y, dx, dy) {
  try {
    var el = document.elementFromPoint(x, y);
    while (el && el !== document.body && el !== document.documentElement) {
      var s = getComputedStyle(el);
      var canY = dy !== 0 && /(auto|scroll)/.test(s.overflowY) &&
        el.scrollHeight > el.clientHeight;
      var canX = dx !== 0 && /(auto|scroll)/.test(s.overflowX) &&
        el.scrollWidth > el.clientWidth;
      if (canY || canX) {
        el.scrollBy({left: dx, top: dy, behavior: 'smooth'});
        return;
      }
      el = el.parentElement;
    }
    window.scrollBy({left: dx, top: dy, behavior: 'smooth'});
  } catch (e) {}
})(${n(x)}, ${n(y)}, ${n(dx)}, ${n(dy)});
true;`;
};

// Pop-up blocker: pages cannot open new windows (a common ad trick).
export const POPUP_BLOCK_SCRIPT = `(function () {
  try {
    window.open = function () { return null; };
  } catch (e) {}
})();
true;`;

export const EDITABLE_PREFIX = 'orbit:editable:';

// After a tap, tells the app if a text box was clicked (with its current
// text), and marks that box so the app can fill it in later.
export const EDITABLE_CHECK_SCRIPT = `(function () {
  try {
    var el = document.activeElement;
    var textTypes = /^(text|search|email|url|tel|number|password|)$/i;
    var editable = el && (el.isContentEditable || el.tagName === 'TEXTAREA' ||
      (el.tagName === 'INPUT' && textTypes.test(el.type || '')));
    if (!editable || !window.ReactNativeWebView) { return; }
    var old = document.querySelectorAll('[data-orbit-target]');
    for (var i = 0; i < old.length; i++) { old[i].removeAttribute('data-orbit-target'); }
    el.setAttribute('data-orbit-target', '1');
    var value = el.isContentEditable ? el.textContent : el.value;
    window.ReactNativeWebView.postMessage(
      ${JSON.stringify(EDITABLE_PREFIX)} + (value || '').slice(0, 500));
  } catch (e) {}
})();
true;`;

export const CLICK_PREFIX = 'orbit:click:';

// Snap-to-click: clicks the link/button under the pointer, or the nearest
// one within a small radius, with the same events a real mouse sends.
// Text boxes open the app's typing box instead. Reports 'hit' or 'miss'
// so the app can fall back to a plain tap when nothing clickable is near.
export const clickScript = (x: number, y: number): string => {
  const n = (v: number) => (Number.isFinite(v) ? Math.round(v) : 0);
  return `(function (x, y) {
  var post = function (m) {
    try { window.ReactNativeWebView.postMessage(m); } catch (e) {}
  };
  try {
    var CLICKABLE = 'a[href], button, input, select, textarea, summary, label,' +
      ' video, audio, [role="button"], [role="link"], [role="tab"],' +
      ' [role="menuitem"], [role="option"], [role="checkbox"],' +
      ' [onclick], [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';
    var find = function (px, py) {
      var el = document.elementFromPoint(px, py);
      return el && el.closest ? el.closest(CLICKABLE) : null;
    };
    var target = find(x, y);
    if (!target) {
      // Near miss: look in small rings around the pointer.
      var rings = [10, 20, 30];
      for (var r = 0; r < rings.length && !target; r++) {
        for (var a = 0; a < 8 && !target; a++) {
          var ang = a * Math.PI / 4;
          target = find(x + rings[r] * Math.cos(ang), y + rings[r] * Math.sin(ang));
        }
      }
    }
    if (!target) { post(${JSON.stringify('orbit:click:miss')}); return; }
    var textTypes = /^(text|search|email|url|tel|number|password|)$/i;
    var editable = target.isContentEditable || target.tagName === 'TEXTAREA' ||
      (target.tagName === 'INPUT' && textTypes.test(target.type || ''));
    if (editable) {
      var old = document.querySelectorAll('[data-orbit-target]');
      for (var i = 0; i < old.length; i++) { old[i].removeAttribute('data-orbit-target'); }
      target.setAttribute('data-orbit-target', '1');
      target.focus();
      var value = target.isContentEditable ? target.textContent : target.value;
      post(${JSON.stringify(EDITABLE_PREFIX)} + (value || '').slice(0, 500));
      return;
    }
    var rect = target.getBoundingClientRect();
    var cx = Math.min(Math.max(x, rect.left + 1), rect.right - 1);
    var cy = Math.min(Math.max(y, rect.top + 1), rect.bottom - 1);
    var opts = {bubbles: true, cancelable: true, view: window, clientX: cx, clientY: cy, button: 0};
    var fire = function (type, Ctor) {
      try { target.dispatchEvent(new Ctor(type, opts)); } catch (e) {}
    };
    var P = window.PointerEvent || MouseEvent;
    fire('pointerover', P); fire('mouseover', MouseEvent);
    fire('pointerdown', P); fire('mousedown', MouseEvent);
    if (target.focus) { target.focus({preventScroll: true}); }
    fire('pointerup', P); fire('mouseup', MouseEvent);
    if (target.tagName === 'VIDEO' || target.tagName === 'AUDIO') {
      if (target.paused) { target.play(); } else { target.pause(); }
    } else {
      target.click();
    }
    post(${JSON.stringify('orbit:click:hit')});
  } catch (e) { post(${JSON.stringify('orbit:click:miss')}); }
})(${n(x)}, ${n(y)});
true;`;
};

// Puts typed text into the clicked box and, if asked, submits it the way
// pressing Enter would (search boxes, login forms, and so on).
export const fillTextScript = (text: string, submit: boolean): string => `(function (v, submit) {
  try {
    var el = document.querySelector('[data-orbit-target]') || document.activeElement;
    if (!el) { return; }
    el.focus();
    if (el.isContentEditable) {
      el.textContent = v;
    } else {
      var proto = el.tagName === 'TEXTAREA' ?
        HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      var desc = Object.getOwnPropertyDescriptor(proto, 'value');
      if (desc && desc.set) { desc.set.call(el, v); } else { el.value = v; }
    }
    el.dispatchEvent(new Event('input', {bubbles: true}));
    el.dispatchEvent(new Event('change', {bubbles: true}));
    if (!submit) { return; }
    ['keydown', 'keypress', 'keyup'].forEach(function (t) {
      el.dispatchEvent(new KeyboardEvent(t, {key: 'Enter', code: 'Enter',
        keyCode: 13, which: 13, bubbles: true, cancelable: true}));
    });
    var form = el.form;
    if (form) {
      setTimeout(function () {
        if (form.requestSubmit) { form.requestSubmit(); } else { form.submit(); }
      }, 50);
    }
  } catch (e) {}
})(${JSON.stringify(text)}, ${submit ? 'true' : 'false'});
true;`;

export const ZOOM_LEVELS = [1, 1.25, 1.5, 1.75];

// Page zoom for reading from the sofa. 1 restores the site's own size.
export const zoomScript = (zoom: number): string => {
  const value = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  return `(function () {
  try {
    document.documentElement.style.zoom = ${value === 1 ? "''" : `'${value}'`};
  } catch (e) {}
})();
true;`;
};

const DARK_CSS =
  'html{filter:invert(1) hue-rotate(180deg) !important;' +
  'background:#111 !important;}' +
  'img,video,picture,canvas,iframe,svg image,[style*="background-image"]' +
  '{filter:invert(1) hue-rotate(180deg) !important;}';

// Dark mode for sites without one: inverts the page, then flips images
// and video back so they look normal. Recolouring every video frame is
// heavy for the stick, so dark mode pauses while a video is playing.
export const darkScript = (on: boolean): string => `(function (on) {
  try {
    var w = window;
    var apply = function (enable) {
      var old = document.getElementById('orbit-dark');
      if (old) { old.remove(); }
      if (enable) {
        var style = document.createElement('style');
        style.id = 'orbit-dark';
        style.textContent = ${JSON.stringify(DARK_CSS)};
        (document.head || document.documentElement).appendChild(style);
      }
    };
    w.__orbitDark = on;
    if (!w.__orbitDarkWatch) {
      w.__orbitDarkWatch = true;
      var playing = function () {
        var vids = document.querySelectorAll('video');
        for (var i = 0; i < vids.length; i++) {
          if (!vids[i].paused && !vids[i].ended) { return true; }
        }
        return false;
      };
      var update = function () { apply(w.__orbitDark && !playing()); };
      ['play', 'playing', 'pause', 'ended'].forEach(function (t) {
        document.addEventListener(t, update, true);
      });
    }
    var vids2 = document.querySelectorAll('video');
    var busy = false;
    for (var j = 0; j < vids2.length; j++) {
      if (!vids2[j].paused && !vids2[j].ended) { busy = true; }
    }
    apply(on && !busy);
  } catch (e) {}
})(${on ? 'true' : 'false'});
true;`;

// ---------------------------------------------------------------------
// Safe volume booster.
// On this stick, sound routed through the browser's audio engine comes
// out late (the stick reported ~1 s), so the booster is NEVER applied by
// itself: the user turns it on per video, it resets on every new page,
// it checks that sound really reaches it, and it reports the delay.
export const BOOST_MIN = 1;
export const BOOST_MAX = 3;
export const BOOST_PREFIX = 'orbit:boost:';

export const stepBoost = (current: number, direction: 1 | -1): number => {
  const base = Number.isFinite(current) ? current : BOOST_MIN;
  const next = Math.round((base + direction * 0.1) * 10) / 10;
  return Math.min(BOOST_MAX, Math.max(BOOST_MIN, next));
};

// guard=false is 'boost anyway': louder even though sound lags (~0.4 s
// on this stick), meant for music and talk.
export const boostScript = (gain: number, guard = true): string => `(function (g, guardOn) {
  var w = window;
  var post = function (o) {
    try { w.ReactNativeWebView.postMessage(${JSON.stringify(BOOST_PREFIX)} + JSON.stringify(o)); } catch (e) {}
  };
  try {
    if (!w.__orbitBoost && g <= 1) { return; }
    if (!w.__orbitBoost) {
      var Ctx = w.AudioContext || w.webkitAudioContext;
      if (!Ctx) { post({type: 'unsupported'}); return; }
      // Use the audio mode with the smallest delay the stick offers.
      var hints = ['interactive', 'balanced', 'playback', 0.01];
      var ctx = null, best = 1e9, tried = [];
      for (var h = 0; h < hints.length; h++) {
        try {
          var c = new Ctx({latencyHint: hints[h]});
          var lat = (c.baseLatency || 0) + (c.outputLatency || 0);
          tried.push(String(hints[h]) + '=' + Math.round(lat * 1000));
          if (lat < best) { if (ctx) { ctx.close(); } ctx = c; best = lat; } else { c.close(); }
        } catch (e) {}
      }
      if (!ctx) { post({type: 'unsupported'}); return; }
      // Kept as light as possible: the stick's audio thread fell behind
      // (audio glitches, growing delay) with more processing.
      var amp = ctx.createGain();
      var limiter = ctx.createDynamicsCompressor();
      limiter.knee.value = 0; limiter.attack.value = 0.002; limiter.release.value = 0.12;
      amp.connect(limiter); limiter.connect(ctx.destination);
      var sources = [];
      var pre = ctx.createAnalyser();
      pre.fftSize = 2048;
      var seen = new WeakSet();
      var media = function () {
        var found = Array.prototype.slice.call(document.querySelectorAll('video, audio'));
        var frames = document.querySelectorAll('iframe');
        for (var f = 0; f < frames.length; f++) {
          try {
            var d = frames[f].contentDocument;
            if (d) { found = found.concat(Array.prototype.slice.call(d.querySelectorAll('video, audio'))); }
          } catch (e) {}
        }
        return found;
      };
      var hook = function () {
        media().forEach(function (m) {
          if (seen.has(m)) { return; }
          try {
            var src = ctx.createMediaElementSource(m);
            src.connect(amp);
            if (!meterOff) { src.connect(pre); }
            sources.push(src);
            seen.add(m);
          } catch (e) {}
        });
      };
      var peakDb = function () {
        var buf = new Float32Array(pre.fftSize);
        pre.getFloatTimeDomainData(buf);
        var p = 0;
        for (var i = 0; i < buf.length; i++) { var v = Math.abs(buf[i]); if (v > p) { p = v; } }
        return p > 0 ? 20 * Math.log(p) / Math.LN10 : -120;
      };
      var meterOff = false;
      var stopMeter = function () {
        meterOff = true;
        sources.forEach(function (sn) { try { sn.disconnect(pre); } catch (e) {} });
      };
      var delayMs = function () {
        return Math.round(((ctx.baseLatency || 0) + (ctx.outputLatency || 0)) * 1000);
      };
      // Sync guard: while boosting, watch the delay the stick reports and
      // tell the app to switch back to normal sound if it grows too large.
      var startGuard = function () {
        var guard = setInterval(function () {
          if (!w.__orbitBoost || !w.__orbitBoost.guardOn) { return; }
          var d = delayMs();
          if (d > 200) {
            clearInterval(guard);
            post({type: 'drift', delayMs: d});
          }
        }, 5000);
      };
      w.__orbitBoost = {ctx: ctx, amp: amp, limiter: limiter, hook: hook};
      document.addEventListener('play', function () {
        if (ctx.state === 'suspended') { ctx.resume(); }
        hook();
      }, true);
      // Self-check for ~6 s: is sound really reaching the booster?
      var checks = 0, silent = 0, done = false;
      var timer = setInterval(function () {
        if (done) { clearInterval(timer); return; }
        hook();
        var playing = media().some(function (m) { return !m.paused && !m.ended; });
        if (!playing) { return; }
        checks++;
        if (peakDb() <= -100) { silent++; } else {
          done = true;
          clearInterval(timer);
          stopMeter();
          post({type: 'ok', delayMs: delayMs(), modes: tried.join(' ')});
          if (w.__orbitBoost.guardOn && delayMs() > 200) {
            post({type: 'drift', delayMs: delayMs()});
          } else {
            startGuard();
          }
          return;
        }
        if (silent >= 4) {
          done = true;
          clearInterval(timer);
          post({type: 'silent', modes: tried.join(' ')});
        }
      }, 1500);
    }
    var b = w.__orbitBoost;
    b.guardOn = guardOn;
    var now = b.ctx.currentTime;
    b.amp.gain.cancelScheduledValues(now);
    b.amp.gain.setTargetAtTime(g, now, 0.05);
    b.limiter.threshold.value = g > 1 ? -1 : 0;
    b.limiter.ratio.value = g > 1 ? 20 : 1;
    b.hook();
    if (b.ctx.state === 'suspended') { b.ctx.resume(); }
  } catch (e) { post({type: 'error'}); }
})(${Number.isFinite(gain) ? gain : 1}, ${guard ? 'true' : 'false'});
true;`;

export const DESKTOP_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
