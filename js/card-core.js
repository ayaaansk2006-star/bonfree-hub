/* ==========================================================================
   BONFREE — Digital stamp card core (customer side)
   --------------------------------------------------------------------------
   BF.card.*        talks to the database functions card_open / card_get /
                    card_link_status / card_forget / card_rotate_qr.
   BF.stampCard()   renders the stamp card (HTML string).
   BF.confetti()    celebration burst.
   BF.renderQRText(el, text, size)

   SECURITY: the browser only stores a random device token (and a cached copy
   of the card for instant display). Stamps and rewards are computed and
   changed only by the database; this file can never add stamps.
   ========================================================================== */

window.BF = window.BF || {};

(function (BF) {
  "use strict";

  var KEY_DEVICE = "bf.device";
  var KEY_PENDING = "bf.pending";
  var KEY_CACHE = "bf.cardCache";
  var KEY_SEEN = "bf.seen";

  function read(key) {
    try { return JSON.parse(localStorage.getItem(key) || "null"); } catch (e) { return null; }
  }
  function write(key, val) {
    try {
      if (val == null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(val));
    } catch (e) { /* private mode: card still works for this visit */ }
  }

  function deviceLabel() {
    var ua = navigator.userAgent || "";
    var os = /iPhone|iPad|iPod/.test(ua) ? "iPhone" : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : "Device";
    var br = /CriOS|Chrome\//.test(ua) && !/Edg\//.test(ua) ? "Chrome" : /Edg\//.test(ua) ? "Edge" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
    return os + " / " + br;
  }

  /* Phone number: mirrors public.canonical_phone() for instant feedback. */
  BF.phone = {
    clean: function (v) { return String(v || "").replace(/[^0-9+]/g, ""); },
    validate: function (v) {
      var raw = String(v || "").trim();
      var d = raw.replace(/[^0-9]/g, "");
      if (!d) return "Please enter your mobile number.";
      if (/^(\+|00)/.test(raw)) {
        if (raw.indexOf("00") === 0) d = d.slice(2);
        if (/^91/.test(d) && d.length === 12) d = d.slice(2); else return /^[1-9][0-9]{7,14}$/.test(d) ? "" : "Enter a valid international number.";
      }
      d = d.replace(/^0+/, "");
      if (d.length === 12 && d.indexOf("91") === 0) d = d.slice(2);
      if (d.length !== 10) return "Mobile numbers have 10 digits.";
      if (!/^[6-9]/.test(d)) return "Indian mobile numbers start with 6, 7, 8 or 9.";
      return "";
    },
    format: function (v) { // "98765 43210" while typing
      var d = String(v || "").replace(/[^0-9]/g, "").slice(0, 10);
      return d.length > 5 ? d.slice(0, 5) + " " + d.slice(5) : d;
    }
  };

  function rpcError(err) {
    var e = new Error(BF.friendlyError(err));
    e.code = err && (err.hint || err.code);
    return e;
  }
  async function rpc(name, args) {
    if (!BF.sb) throw new Error("The loyalty service is not connected yet. Please ask a member of staff.");
    var res = await BF.sb.rpc(name, args || {});
    if (res.error) throw rpcError(res.error);
    return res.data;
  }

  BF.card = {
    token: function () { return read(KEY_DEVICE); },
    pending: function () {
      var p = read(KEY_PENDING);
      if (p && p.expires_at && new Date(p.expires_at) < new Date()) { write(KEY_PENDING, null); return null; }
      return p;
    },
    cached: function () { return read(KEY_CACHE); },
    seen: function () { return read(KEY_SEEN); },
    markSeen: function (card) {
      if (!card) return;
      write(KEY_SEEN, {
        total: Number(card.total_stamps) || 0,
        completed: Number(card.completed_cards) || 0,
        rewards: (card.rewards || []).map(function (r) { return r.id; }).concat((card.reward_history || []).map(function (r) { return r.voucher_code; }))
      });
    },
    hasCard: function () { return Boolean(read(KEY_DEVICE)); },

    /** Enter a phone number. Returns the server result (status: created | ok | verify_required). */
    open: async function (phone, source) {
      var r = await rpc("card_open", {
        p_phone: phone, p_device_token: read(KEY_DEVICE), p_device_label: deviceLabel(), p_source: source || "web"
      });
      if (r.status === "created" || r.status === "ok") {
        write(KEY_DEVICE, r.device_token);
        write(KEY_PENDING, null);
        write(KEY_CACHE, r.card);
      } else if (r.status === "verify_required") {
        write(KEY_PENDING, { token: r.device_token, code: r.link_code, expires_at: r.expires_at, masked_phone: r.masked_phone });
      }
      return r;
    },

    /** Load the card for this trusted device. Throws with code DEVICE_NOT_TRUSTED if not trusted. */
    get: async function () {
      var t = read(KEY_DEVICE);
      if (!t) { var e = new Error("No card on this device."); e.code = "DEVICE_NOT_TRUSTED"; throw e; }
      try {
        var r = await rpc("card_get", { p_device_token: t });
        write(KEY_CACHE, r.card);
        return r.card;
      } catch (err) {
        if (err.code === "DEVICE_NOT_TRUSTED" || err.code === "CARD_INACTIVE") { write(KEY_DEVICE, null); write(KEY_CACHE, null); }
        throw err;
      }
    },

    /** Poll a pending device. Returns { status: pending | ok | expired | invalid, card? } */
    linkStatus: async function () {
      var p = read(KEY_PENDING);
      if (!p) return { status: "invalid" };
      var r = await rpc("card_link_status", { p_device_token: p.token });
      if (r.status === "ok") {
        write(KEY_DEVICE, p.token);
        write(KEY_PENDING, null);
        write(KEY_CACHE, r.card);
      } else if (r.status !== "pending") {
        write(KEY_PENDING, null);
      }
      return r;
    },

    forget: async function () {
      var tokens = [read(KEY_DEVICE), (read(KEY_PENDING) || {}).token].filter(Boolean);
      write(KEY_DEVICE, null); write(KEY_PENDING, null); write(KEY_CACHE, null); write(KEY_SEEN, null);
      for (var i = 0; i < tokens.length; i++) {
        try { await rpc("card_forget", { p_device_token: tokens[i] }); } catch (e) { /* already gone */ }
      }
    },

    rotateQR: async function () {
      var r = await rpc("card_rotate_qr", { p_device_token: read(KEY_DEVICE) });
      var c = read(KEY_CACHE);
      if (c) { c.qr_payload = r.qr_payload; write(KEY_CACHE, c); }
      return r.qr_payload;
    }
  };

  /* ---------- Stamp artwork ---------- */
  var COLORS = ["#B12E2A", "#F08E30", "#D23786", "#1F9BB0", "#6EB04D", "#2E536D", "#5B4A8F", "#D9432F", "#AC744B", "#B12E2A"];
  var uid = 0;

  function ensureInkFilter() {
    if (document.getElementById("bf-ink-defs")) return;
    var div = document.createElement("div");
    div.innerHTML = '<svg id="bf-ink-defs" width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>' +
      '<filter id="bf-ink" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="1.3" numOctaves="2" seed="7" result="n"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="n" scale="1.8" xChannelSelector="R" yChannelSelector="G" result="d"/>' +
      '<feComponentTransfer in="n" result="speck"><feFuncA type="discrete" tableValues="1 1 1 1 1 0 1 1 1 1 1 1"/></feComponentTransfer>' +
      '<feComposite in="d" in2="speck" operator="in"/></filter></defs></svg>';
    document.body.appendChild(div.firstChild);
  }

  /** A BONFREE rubber stamp (people emblem from the logo + ring text). */
  BF.stampSVG = function (i) {
    var c = COLORS[i % COLORS.length];
    var id = "bfp" + (++uid);
    return '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><g filter="url(#bf-ink)" opacity=".93">' +
      '<circle cx="50" cy="50" r="46" fill="' + c + '" fill-opacity=".1" stroke="' + c + '" stroke-width="4.5"/>' +
      '<circle cx="50" cy="50" r="35" fill="none" stroke="' + c + '" stroke-width="2"/>' +
      '<path id="' + id + '" d="M50 50 m-40 0 a40 40 0 1 1 80 0 a40 40 0 1 1 -80 0" fill="none"/>' +
      '<text font-family="Anton, Impact, sans-serif" font-size="9.2" letter-spacing="1.6" fill="' + c + '"><textPath href="#' + id + '" startOffset="0">BORN FREE ✶ BONFREE ✶ BORN FREE ✶</textPath></text>' +
      '<circle cx="50" cy="35" r="6.2" fill="' + c + '"/>' +
      '<path d="M37 41 Q50 74 63 41" fill="none" stroke="' + c + '" stroke-width="7.5" stroke-linecap="round"/>' +
      '<circle cx="33" cy="45" r="4.4" fill="' + c + '"/><path d="M26 51 Q33 68 40 52" fill="none" stroke="' + c + '" stroke-width="5" stroke-linecap="round"/>' +
      '<circle cx="67" cy="45" r="4.4" fill="' + c + '"/><path d="M60 52 Q67 68 74 51" fill="none" stroke="' + c + '" stroke-width="5" stroke-linecap="round"/>' +
      "</g></svg>";
  };

  function shortReward(title) {
    var t = String(title || "Reward");
    var m = t.match(/\d+\s?%/);
    if (m) return m[0].replace(" ", "") + " off";
    if (/free/i.test(t)) return "Free gift";
    return t.split(" ").slice(0, 2).join(" ");
  }

  /**
   * opts: { collected, required, milestones:[{required_stamps,title}], membership, phone,
   *         animateFrom: index of the first NEW stamp (or -1), sample: bool, programme }
   */
  BF.stampCard = function (opts) {
    ensureInkFilter();
    var have = Math.max(0, Number(opts.collected) || 0);
    var need = Math.max(2, Number(opts.required) || 10);
    var ms = {};
    (opts.milestones || []).forEach(function (m) { if (m.required_stamps) ms[m.required_stamps] = m; });
    var slots = "";
    for (var i = 1; i <= need; i++) {
      var on = i <= have;
      var isNew = on && opts.animateFrom > 0 && i >= opts.animateFrom;
      var m = ms[i];
      var rot = ((i * 37) % 30) - 15;
      slots += '<div class="slot' + (on ? " slot--on" : "") + (m ? " slot--milestone" : "") + (isNew ? " slot--new" : "") + '" style="--r:' + rot + "deg;--d:" + (isNew ? i - opts.animateFrom : 0) + '"' +
        ' role="img" aria-label="Stamp ' + i + (on ? " collected" : " empty") + (m ? ", reward: " + BF.esc(m.title) : "") + '">' +
        '<span class="slot__ring">' + (m ? BF.icons.gift : i) + "</span>" +
        (on ? '<span class="slot__stamp">' + BF.stampSVG(i - 1) + "</span>" : "") +
        (m ? '<span class="slot__tag">' + BF.esc(shortReward(m.title)) + "</span>" : "") +
        "</div>";
    }
    var pct = Math.min(100, Math.round((have / need) * 100));
    var next = (opts.milestones || []).filter(function (m) { return m.required_stamps > have; })[0];
    var nextText = next
      ? (next.required_stamps - have) + " more to unlock " + next.title
      : (have >= need ? "Card complete — reward unlocked!" : (need - have) + " more stamps to complete your card");
    return '<article class="stamp-card' + (opts.sample ? " stamp-card--sample" : "") + '" aria-label="Digital stamp card">' +
      '<header class="stamp-card__head"><span class="stamp-card__logo"><img src="assets/brand/logo.png" alt="BONFREE" width="421" height="267"></span>' +
        '<span class="stamp-card__title"><strong>Stamp card</strong><span>' + BF.esc(opts.programme || "Loyalty club") + "</span></span></header>" +
      '<div class="stamp-card__body">' +
        '<div class="stamp-card__meta"><div class="who"><small>Member</small><strong>' + BF.esc(opts.phone || "+91 ••••• •••••") + "</strong></div>" +
          '<div class="stamp-card__count tabular" aria-label="' + have + " of " + need + ' stamps">' + have + "<small>/" + need + "</small></div></div>" +
        '<div class="slots">' + slots + "</div>" +
      "</div>" +
      '<footer class="stamp-card__foot">' +
        '<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="' + need + '" aria-valuenow="' + have + '" aria-label="Card progress"><div class="progress__bar" data-progress="' + pct + '"></div></div>' +
        '<div class="progress-meta"><span class="next">' + BF.esc(nextText) + "</span><span>" + BF.esc(opts.membership || "") + "</span></div>" +
      "</footer></article>";
  };

  /* ---------- QR ---------- */
  BF.renderQRText = function (el, text, size) {
    if (!el) return false;
    el.innerHTML = "";
    if (typeof window.QRCode !== "function") {
      el.innerHTML = '<p class="small muted">QR could not load. Check your connection and refresh.</p>';
      return false;
    }
    /* global QRCode */
    new QRCode(el, { text: text, width: size || 256, height: size || 256, colorDark: "#1B1414", colorLight: "#ffffff", correctLevel: QRCode.CorrectLevel.M });
    el.removeAttribute("title");
    return true;
  };

  BF.showQRFullscreen = function (payload, label) {
    var wrap = document.createElement("div");
    wrap.className = "qr-full";
    wrap.setAttribute("role", "dialog");
    wrap.setAttribute("aria-modal", "true");
    wrap.setAttribute("aria-label", "Membership QR code");
    wrap.innerHTML = '<h2>Show at the counter</h2><div class="qr-box qr-box--lg" id="qr-full-box"></div>' +
      '<p class="who">' + BF.esc(label || "") + "</p><p>Turn your screen brightness up. Staff will scan this to add stamps or redeem rewards.</p>" +
      '<button type="button" class="btn btn-dark btn-lg">Done</button>';
    document.body.appendChild(wrap);
    BF.renderQRText(wrap.querySelector("#qr-full-box"), payload, 600);
    var btn = wrap.querySelector("button");
    var close = function () { wrap.remove(); document.removeEventListener("keydown", onKey); };
    var onKey = function (e) { if (e.key === "Escape") close(); };
    btn.addEventListener("click", close);
    document.addEventListener("keydown", onKey);
    btn.focus();
  };

  /* ---------- Confetti ---------- */
  BF.confetti = function (ms) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var c = document.createElement("canvas");
    c.className = "confetti";
    document.body.appendChild(c);
    var ctx = c.getContext("2d");
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var W = c.width = innerWidth * dpr, H = c.height = innerHeight * dpr;
    var cols = ["#B12E2A", "#F08E30", "#D23786", "#1F9BB0", "#6EB04D", "#F6C343", "#5B4A8F"];
    var parts = [];
    for (var i = 0; i < 170; i++) {
      parts.push({
        x: W / 2 + (Math.random() - .5) * W * .3, y: H * .35,
        vx: (Math.random() - .5) * 26 * dpr, vy: (-Math.random() * 22 - 8) * dpr,
        s: (6 + Math.random() * 8) * dpr, r: Math.random() * 6, vr: (Math.random() - .5) * .4,
        c: cols[i % cols.length], shape: i % 3
      });
    }
    var start = performance.now(), dur = ms || 2600;
    (function frame(now) {
      var t = now - start;
      ctx.clearRect(0, 0, W, H);
      parts.forEach(function (p) {
        p.vy += .7 * dpr; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
        ctx.globalAlpha = Math.max(0, 1 - t / dur);
        ctx.fillStyle = p.c;
        if (p.shape === 0) ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
        else if (p.shape === 1) { ctx.beginPath(); ctx.arc(0, 0, p.s / 2.4, 0, 6.3); ctx.fill(); }
        else { ctx.beginPath(); ctx.moveTo(0, -p.s / 2); ctx.lineTo(p.s / 2, p.s / 2); ctx.lineTo(-p.s / 2, p.s / 2); ctx.fill(); }
        ctx.restore();
      });
      if (t < dur) requestAnimationFrame(frame); else c.remove();
    })(start);
  };

  /** Small modal helper for public pages. */
  BF.modal = function (html, opts) {
    opts = opts || {};
    var wrap = document.createElement("div");
    wrap.className = "modal";
    wrap.setAttribute("role", "dialog");
    wrap.setAttribute("aria-modal", "true");
    wrap.innerHTML = '<div class="modal__box">' + (opts.noClose ? "" : '<button type="button" class="modal__close" aria-label="Close">&times;</button>') + html + "</div>";
    var prev = document.activeElement;
    function close() { wrap.remove(); document.removeEventListener("keydown", onKey); if (prev && prev.focus) prev.focus(); if (opts.onClose) opts.onClose(); }
    function onKey(e) { if (e.key === "Escape") close(); }
    wrap.addEventListener("click", function (e) { if (e.target === wrap || e.target.closest(".modal__close,[data-close]")) close(); });
    document.addEventListener("keydown", onKey);
    document.body.appendChild(wrap);
    var f = wrap.querySelector("[data-autofocus], .btn, .modal__close");
    if (f) f.focus();
    return { el: wrap, close: close };
  };

  BF.rewardValue = function (r) {
    if (r.reward_type === "percentage_discount" && r.value) return { big: Math.round(r.value) + "%", small: "off" };
    if (r.reward_type === "fixed_discount" && r.value) return { big: BF.formatMoney(r.value).replace(/\.00$/, ""), small: "off" };
    if (r.reward_type === "free_product") return { big: "Free", small: "item" };
    if (r.reward_type === "birthday") return { big: "B'day", small: "treat" };
    return { big: "VIP", small: "offer" };
  };
})(window.BF);
