/* ==========================================================================
   BONFREE — Public site layout
   --------------------------------------------------------------------------
   Fills <header id="site-header">, <footer id="site-footer"> and adds the
   mobile bottom navigation (Home · Drops · CARD · Offers · Review).
   <body data-page="home|drops|card|rewards|offers|review|about|contact|scan|legal">
   ========================================================================== */

window.BF = window.BF || {};

(function (BF) {
  "use strict";

  BF.icons = {
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    back: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/></svg>',
    hanger: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M12 7.5a2 2 0 1 1 2-2M12 7.5v2L3 16.2a1.3 1.3 0 0 0 .8 2.3h16.4a1.3 1.3 0 0 0 .8-2.3L12 9.5"/></svg>',
    gift: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="3" y="8" width="18" height="13" rx="1"/><path d="M3 12h18M12 8v13M12 8S10.5 3 7.8 3.6C5.5 4.1 6.4 8 12 8zM12 8s1.5-5 4.2-4.4C18.5 4.1 17.6 8 12 8z"/></svg>',
    tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/></svg>',
    cake: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M4 21V12a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v9M2 21h20M4 15.5c1.3 0 1.3 1 2.7 1s1.3-1 2.6-1 1.4 1 2.7 1 1.3-1 2.7-1 1.3 1 2.6 1 1.4-1 2.7-1M12 11V7M12 4.5v-.01"/></svg>',
    spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8"/></svg>',
    qr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 17h4v4h-4"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/></svg>',
    bag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M5 8h14l-1 13H6L5 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
    mail: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="1"/><path d="M3 7l9 6 9-6"/></svg>',
    phone: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>',
    pin: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg>',
    clock: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    eyeOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A9.7 9.7 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.9 8.4 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 5.4-1.6"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    inbox: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M3 13l3-8h12l3 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M3 13h5l1 3h6l1-3h5"/></svg>',
    instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="0.6" fill="currentColor"/></svg>',
    facebook: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M15 3h-2.5A3.5 3.5 0 0 0 9 6.5V9H6.5v3.5H9V21h3.5v-8.5H15l.5-3.5h-3V7a1 1 0 0 1 1-1H15z"/></svg>',
    tiktok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5M14 3c.4 2.6 2.2 4.4 5 4.6"/></svg>',
    whatsapp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3.5 20.5l1.3-4.2A8.5 8.5 0 1 1 8 19.3z"/><path d="M9 8.5c0 3.5 2.9 6.5 6.5 6.5l1-1.6-2-1-1 .8c-1-.4-2.3-1.7-2.7-2.7l.8-1-1-2z"/></svg>'
  };
  BF.icons.home = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5L12 3l9 7.5V21h-6v-6H9v6H3z"/></svg>';
  BF.icons.fire = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 22c4.4 0 7-2.9 7-6.6 0-4.3-3.4-6.6-4.3-10.4-1.9 1.4-3 3.4-3.1 5.6C10.4 9.4 9.6 8 9.4 6.6 6.8 8.6 5 11.4 5 15.4 5 19.1 7.6 22 12 22z"/></svg>';
  BF.icons.card = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><circle cx="7.5" cy="12" r="1.7" fill="currentColor"/><circle cx="12" cy="12" r="1.7" fill="currentColor"/><circle cx="16.5" cy="12" r="1.7"/></svg>';
  BF.icons.percent = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M19 5L5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/></svg>';
  BF.icons.starO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"/></svg>';
  BF.icons.scan = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 8V4h4M17 4h4v4M21 16v4h-4M7 20H3v-4M7 12h10"/></svg>';
  BF.icons.download = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M4 21h16"/></svg>';
  BF.icons.refresh = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>';
  BF.icons.external = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/></svg>';
  BF.icons.google = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3z"/><path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z"/><path fill="#FBBC05" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2z"/><path fill="#EA4335" d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.8-2.8A10 10 0 0 0 3.1 7.4L6.4 10c.8-2.4 3-4.1 5.6-4.1z"/></svg>';

  var LOGO = '<img src="assets/brand/logo.png" alt="BONFREE — The Bornfree Hub" width="421" height="267" decoding="async">';

  var NAV = [
    { key: "drops",   label: "Drops",       href: "drops.html" },
    { key: "collections", label: "Collections", href: "drops.html#collections" },
    { key: "offers",  label: "Offers",      href: "offers.html" },
    { key: "rewards", label: "Rewards",     href: "rewards.html" },
    { key: "review",  label: "Review",      href: "review.html" },
    { key: "about",   label: "About",       href: "about.html" },
    { key: "contact", label: "Visit",       href: "contact.html" }
  ];

  var BOTTOM = [
    { key: "home",   label: "Home",   href: "index.html",  icon: "home" },
    { key: "drops",  label: "Drops",  href: "drops.html",  icon: "fire" },
    { key: "card",   label: "Card",   href: "card.html",   icon: "card", main: true },
    { key: "offers", label: "Offers", href: "offers.html", icon: "percent" },
    { key: "review", label: "Review", href: "review.html", icon: "starO" }
  ];

  function renderHeader() {
    var el = document.getElementById("site-header");
    if (!el) return;
    var page = document.body.dataset.page;
    el.className = "site-header";
    el.innerHTML =
      '<div class="container site-header__bar">' +
        '<a class="brand" href="index.html" aria-label="BONFREE home">' + LOGO + "</a>" +
        '<nav class="main-nav" id="main-nav" aria-label="Main navigation">' +
          NAV.map(function (n) {
            return '<a href="' + n.href + '"' + (n.key === page ? ' aria-current="page"' : "") + ">" + n.label + "</a>";
          }).join("") +
        "</nav>" +
        '<div class="site-header__actions">' +
          '<a class="btn btn-primary btn-sm header-card-btn" href="card.html">' + BF.icons.card + "<span>My Card</span></a>" +
          '<button class="menu-toggle" type="button" aria-label="Open menu" aria-expanded="false" aria-controls="mobile-menu"><span></span><span></span></button>' +
        "</div>" +
      "</div>" +
      '<div class="mobile-menu" id="mobile-menu" hidden>' +
        '<nav aria-label="Menu">' +
          [{ key: "home", label: "Home", href: "index.html" }, { key: "card", label: "My Stamp Card", href: "card.html" }].concat(NAV).map(function (n, i) {
            return '<a href="' + n.href + '" style="--i:' + i + '"' + (n.key === page ? ' aria-current="page"' : "") + ">" + n.label + "</a>";
          }).join("") +
        "</nav>" +
      "</div>";

    var toggle = el.querySelector(".menu-toggle");
    var menu = el.querySelector("#mobile-menu");
    function setOpen(open) {
      document.body.classList.toggle("menu-open", open);
      menu.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    }
    toggle.addEventListener("click", function () { setOpen(menu.hidden); });
    menu.addEventListener("click", function (e) { if (e.target.closest("a")) setOpen(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !menu.hidden) setOpen(false); });

    var onScroll = function () { el.classList.toggle("is-scrolled", window.scrollY > 10); };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  function renderBottomNav() {
    if (!document.getElementById("site-header") || document.body.classList.contains("no-bottom-nav")) return;
    var page = document.body.dataset.page;
    var nav = document.createElement("nav");
    nav.className = "bottom-nav";
    nav.setAttribute("aria-label", "Quick navigation");
    nav.innerHTML = BOTTOM.map(function (n) {
      return '<a href="' + n.href + '" class="bottom-nav__item' + (n.main ? " bottom-nav__item--main" : "") + '"' +
        (n.key === page ? ' aria-current="page"' : "") + ">" +
        '<span class="bottom-nav__icon">' + BF.icons[n.icon] + "</span><span>" + n.label + "</span></a>";
    }).join("");
    document.body.appendChild(nav);
  }

  function renderFooter() {
    var el = document.getElementById("site-footer");
    if (!el) return;
    var b = (window.BF_CONFIG && window.BF_CONFIG.business) || {};
    var s = b.socials || {};
    var esc = BF.esc;
    var social = function (url, label, icon) {
      return url && !/^https?:\/\/[^/]+\/?$/.test(url)
        ? '<a href="' + esc(url) + '" target="_blank" rel="noopener" aria-label="' + label + '">' + BF.icons[icon] + "</a>" : "";
    };
    el.className = "site-footer grain";
    el.innerHTML =
      '<div class="footer-marquee marquee marquee--sun" aria-hidden="true"><div class="marquee__track">' +
        new Array(4).join("<span>Born free</span><span>Scan · Stamp · Unlock</span><span>Streetwear for the block</span>") +
        new Array(4).join("<span>Born free</span><span>Scan · Stamp · Unlock</span><span>Streetwear for the block</span>") +
      "</div></div>" +
      '<div class="container footer-grid">' +
        '<div class="footer-brand">' +
          '<a class="footer-logo" href="index.html" aria-label="BONFREE home">' + LOGO + "</a>" +
          "<p>" + esc(b.tagline || "Streetwear. Rewarded.") + "</p>" +
          '<div class="socials">' + social(s.instagram, "Instagram", "instagram") + social(s.whatsapp, "WhatsApp", "whatsapp") + "</div>" +
        "</div>" +
        '<div><h4>Shop the store</h4><ul>' +
          '<li><a href="drops.html">Latest drops</a></li><li><a href="drops.html#collections">Collections</a></li>' +
          '<li><a href="offers.html">Exclusive offers</a></li><li><a href="about.html">About BONFREE</a></li></ul></div>' +
        '<div><h4>Loyalty</h4><ul>' +
          '<li><a href="card.html">My stamp card</a></li><li><a href="rewards.html">My rewards</a></li>' +
          '<li><a href="index.html#how">How it works</a></li><li><a href="review.html">Review our store</a></li>' +
          '<li><a href="my-orders.html">My orders</a></li></ul></div>' +
        '<div><h4>Visit</h4><ul class="footer-contact">' +
          (b.address ? "<li>" + BF.icons.pin + "<span>" + esc(b.address) + "</span></li>" : "") +
          (b.hours ? "<li>" + BF.icons.clock + "<span>" + esc(b.hours) + "</span></li>" : "") +
          (b.phone ? "<li>" + BF.icons.phone + '<a href="tel:' + esc(String(b.phone).replace(/[^0-9+]/g, "")) + '">' + esc(b.phone) + "</a></li>" : "") +
          (b.email ? "<li>" + BF.icons.mail + '<a href="mailto:' + esc(b.email) + '">' + esc(b.email) + "</a></li>" : "") +
        "</ul></div>" +
      "</div>" +
      '<div class="container footer-bottom">' +
        "<span>© " + new Date().getFullYear() + " " + esc(b.name || "BONFREE") + "</span>" +
        '<span><a href="privacy.html">Privacy</a> · <a href="terms.html">Terms</a> · <a href="admin/login.html" rel="nofollow">Staff</a></span>' +
      "</div>";
  }

  BF.renderLayout = function () { renderHeader(); renderFooter(); renderBottomNav(); };
  BF.renderLayout.footerOnly = renderFooter;
})(window.BF);
