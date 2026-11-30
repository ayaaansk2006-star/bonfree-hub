/* ==========================================================================
   BONFREE — Shared site behaviour
   --------------------------------------------------------------------------
   Load order on every page (all with `defer`):
     supabase-js CDN → config.js → supabase.js → layout.js → main.js → page script

   Provides:
     BF.esc(str)                 escape text before inserting into HTML (prevents XSS)
     BF.toast(msg, type)         small notification ("success" | "error" | "warning" | "")
     BF.formatDate(iso)          human date
     BF.formatMoney(n)           currency formatting
     BF.animateCount(el, to)     animated number counter
     BF.observeReveal(root)      scroll-in animations
   ========================================================================== */

window.BF = window.BF || {};

(function (BF) {
  "use strict";

  /* ---------- Helpers ---------- */

  // Always use this when putting user/database text into innerHTML.
  BF.esc = function (value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  };

  BF.formatDate = function (iso, withTime) {
    if (!iso) return "—";
    var d = new Date(iso);
    if (isNaN(d)) return "—";
    var opts = { day: "2-digit", month: "short", year: "numeric" };
    if (withTime) { opts.hour = "2-digit"; opts.minute = "2-digit"; }
    return d.toLocaleString(undefined, opts);
  };

  // Default store currency (Admin → Settings overrides it once connected).
  BF.CURRENCY = "INR";
  BF.formatMoney = function (n) {
    var num = Number(n);
    if (!isFinite(num)) return "—";
    try {
      return new Intl.NumberFormat(undefined, { style: "currency", currency: BF.CURRENCY }).format(num);
    } catch (e) {
      return num.toFixed(2);
    }
  };

  /* ---------- Toasts ---------- */
  BF.toast = function (message, type, ms) {
    var region = document.querySelector(".toast-region");
    if (!region) {
      region = document.createElement("div");
      region.className = "toast-region";
      region.setAttribute("role", "status");
      region.setAttribute("aria-live", "polite");
      document.body.appendChild(region);
    }
    var t = document.createElement("div");
    t.className = "toast" + (type ? " toast--" + type : "");
    t.textContent = message;
    region.appendChild(t);
    setTimeout(function () {
      t.classList.add("is-leaving");
      setTimeout(function () { t.remove(); }, 400);
    }, ms || 4200);
  };

  /* ---------- Animated counters ---------- */
  BF.animateCount = function (el, to, duration) {
    var target = Number(to);
    if (!isFinite(target)) { el.textContent = to; return; }
    var suffix = el.dataset.suffix || "";
    var start = performance.now();
    var dur = duration || 1600;
    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { el.textContent = target.toLocaleString() + suffix; return; }
    function frame(now) {
      var p = Math.min((now - start) / dur, 1);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(target * eased).toLocaleString() + suffix;
      if (p < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  };

  /* ---------- Scroll reveal + counters + progress bars ---------- */
  BF.observeReveal = function (root) {
    var scope = root || document;
    var items = scope.querySelectorAll(".reveal:not(.is-visible), [data-count]:not([data-counted]), [data-progress]:not([data-progressed])");
    if (!("IntersectionObserver" in window)) {
      items.forEach(activate);
      return;
    }
    // Anything already on screen is shown straight away (no waiting for the observer).
    var viewH = window.innerHeight || document.documentElement.clientHeight;
    var pending = [];
    items.forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.top < viewH && r.bottom > 0 && (r.width || r.height)) activate(el);
      else pending.push(el);
    });
    items = pending;

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          activate(entry.target);
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -40px 0px" });
    items.forEach(function (el) { io.observe(el); });

    function activate(el) {
      if (el.classList.contains("reveal")) el.classList.add("is-visible");
      if (el.hasAttribute("data-count")) {
        el.setAttribute("data-counted", "");
        BF.animateCount(el, el.getAttribute("data-count"));
      }
      if (el.hasAttribute("data-progress")) {
        el.setAttribute("data-progressed", "");
        var pct = Math.max(0, Math.min(100, Number(el.getAttribute("data-progress")) || 0));
        el.style.width = pct + "%";
      }
    }
  };

  /* ---------- Header behaviour ---------- */
  function initHeader() {
    var header = document.querySelector(".site-header");
    if (!header) return;

    var onScroll = function () {
      header.classList.toggle("is-scrolled", window.scrollY > 40);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    var toggle = header.querySelector(".nav-toggle");
    if (toggle) {
      toggle.addEventListener("click", function () {
        var open = document.body.classList.toggle("nav-open");
        toggle.setAttribute("aria-expanded", String(open));
        toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
        document.body.style.overflow = open ? "hidden" : "";
      });
      // Close menu after clicking a link (important for #anchors on the same page)
      header.querySelectorAll(".nav-links a").forEach(function (a) {
        a.addEventListener("click", function () {
          document.body.classList.remove("nav-open");
          document.body.style.overflow = "";
          toggle.setAttribute("aria-expanded", "false");
        });
      });
    }
  }

  /* Store settings (currency, contact details) live in the database table
     app_settings so the admin can change them in Admin → Settings. */
  BF.loadSettings = async function () {
    if (!BF.sb) return null;
    try {
      var res = await BF.sb.from("app_settings").select("*").eq("id", 1).maybeSingle();
      if (res.error || !res.data) return null;
      var s = res.data, b = window.BF_CONFIG.business;
      if (s.store_name) b.name = s.store_name;
      if (s.tagline) b.tagline = s.tagline;
      if (s.google_review_url) b.googleReviewUrl = s.google_review_url;
      if (s.maps_url) b.mapsUrl = s.maps_url;
      if (s.instagram_url) b.socials.instagram = s.instagram_url;
      if (s.whatsapp_number) b.socials.whatsapp = "https://wa.me/" + String(s.whatsapp_number).replace(/[^0-9]/g, "");
      if (s.latitude != null) b.latitude = s.latitude;
      if (s.longitude != null) b.longitude = s.longitude;
      if (s.currency) BF.CURRENCY = s.currency;
      if (s.contact_email) b.email = s.contact_email;
      if (s.contact_phone) b.phone = s.contact_phone;
      if (s.address) b.address = s.address;
      if (s.opening_hours) b.hours = s.opening_hours;
      BF.settings = s;
      return s;
    } catch (e) { return null; }
  };

  /* Any element with data-action="logout" signs the user out */
  function initLogout() {
    document.addEventListener("click", function (e) {
      var btn = e.target.closest('[data-action="logout"]');
      if (!btn) return;
      e.preventDefault();
      BF.signOut("index.html");
    });
  }

  /* Password show / hide buttons */
  function initPasswordToggles() {
    document.querySelectorAll(".toggle-pass").forEach(function (btn) {
      btn.innerHTML = BF.icons.eye;
      btn.addEventListener("click", function () {
        var input = btn.parentElement.querySelector("input");
        var show = input.type === "password";
        input.type = show ? "text" : "password";
        btn.innerHTML = show ? BF.icons.eyeOff : BF.icons.eye;
        btn.setAttribute("aria-label", show ? "Hide password" : "Show password");
      });
    });
  }

  /* Insert icons declared as <span data-icon="gift"></span> */
  function initIcons() {
    document.querySelectorAll("[data-icon]").forEach(function (el) {
      var svg = BF.icons[el.getAttribute("data-icon")];
      if (svg) el.innerHTML = svg;
    });
  }

  function hideLoader() {
    var loader = document.querySelector(".page-loader");
    if (loader) {
      loader.classList.add("is-hidden");
      setTimeout(function () { loader.remove(); }, 700);
    }
  }

  /* Website content blocks (Admin → Website Content). Cached per page load. */
  var contentCache = null;
  BF.loadContent = function () {
    if (contentCache) return contentCache;
    contentCache = (async function () {
      if (!BF.sb) return {};
      try {
        var res = await BF.sb.from("site_content").select("key, value");
        if (res.error) return {};
        var out = {};
        (res.data || []).forEach(function (r) { out[r.key] = r.value || {}; });
        return out;
      } catch (e) { return {}; }
    })();
    return contentCache;
  };

  /* Fill [data-content="home.title"] elements with editable text. */
  BF.applyContent = async function () {
    var els = document.querySelectorAll("[data-content]");
    if (!els.length) return;
    var c = await BF.loadContent();
    els.forEach(function (el) {
      var path = el.getAttribute("data-content").split(".");
      var v = c[path[0]] && c[path[0]][path[1]];
      if (typeof v === "string" && v.trim()) el.textContent = v;
    });
  };

  /* ---------- Boot ---------- */
  document.addEventListener("DOMContentLoaded", function () {
    if (BF.renderLayout) BF.renderLayout();
    document.body.classList.add("page-enter");
    initHeader();
    initIcons();
    initPasswordToggles();
    initLogout();
    // Pull live store settings, then refresh anything that shows them.
    BF.settingsReady = BF.loadSettings().then(function (st) {
      if (st && BF.renderLayout && document.getElementById("site-footer")) BF.renderLayout.footerOnly();
      document.dispatchEvent(new CustomEvent("bf:settings", { detail: st }));
      return st;
    });
    BF.observeReveal();
    BF.applyContent();
    // Failsafe: if scrolling/observer misbehaves, never leave content invisible.
    setTimeout(function () {
      document.querySelectorAll(".reveal:not(.is-visible)").forEach(function (el) {
        if (el.getBoundingClientRect().top < window.innerHeight) el.classList.add("is-visible");
      });
    }, 3000);
    document.querySelectorAll("[data-year]").forEach(function (el) { el.textContent = new Date().getFullYear(); });
  });

  // Hide the loader once images/fonts are ready, with a safety timeout.
  window.addEventListener("load", hideLoader);
  setTimeout(hideLoader, 2500);
})(window.BF);
