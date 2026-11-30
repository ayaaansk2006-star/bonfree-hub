/* ==========================================================================
   BONFREE-HUB — Shared layout (header + footer)
   --------------------------------------------------------------------------
   Every public page contains two empty placeholders:
       <header id="site-header"></header>
       <footer id="site-footer"></footer>
   This file fills them, so the navigation is edited in ONE place only.

   <body> attributes used:
       data-page="home|about|loyalty|how|contact|dashboard|legal"
           → highlights the current nav link
       data-header="transparent"
           → header starts transparent over a dark hero image
   ========================================================================== */

window.BF = window.BF || {};

(function (BF) {
  "use strict";

  /* Small inline SVG icon set (stroke icons, inherit currentColor) */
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

  var NAV = [
    { key: "home",    label: "Home",          href: "index.html" },
    { key: "about",   label: "About Us",      href: "about.html" },
    { key: "loyalty", label: "Loyalty Club",  href: "loyalty.html" },
    { key: "how",     label: "How It Works",  href: "loyalty.html#how-it-works" },
    { key: "contact", label: "Contact",       href: "contact.html" }
  ];

  function renderHeader() {
    var el = document.getElementById("site-header");
    if (!el) return;

    var page = document.body.dataset.page;
    var links = NAV.map(function (n) {
      var current = n.key === page ? ' aria-current="page"' : "";
      return '<a href="' + n.href + '"' + current + ">" + n.label + "</a>";
    }).join("");

    el.className = "site-header" + (document.body.dataset.header === "transparent" ? " is-transparent" : "");
    el.innerHTML =
      '<div class="container nav">' +
        '<a class="logo" href="index.html" aria-label="BONFREE-HUB home">BONFREE<span>-HUB</span></a>' +
        '<nav class="nav-links" id="nav-links" aria-label="Main navigation">' +
          links +
          // Shown only inside the mobile menu; text swapped by main.js when signed in
          '<a class="nav-mobile-only" href="login.html" data-auth="guest">Login</a>' +
          '<a class="nav-mobile-only" href="register.html" data-auth="guest">Join Now</a>' +
          '<a class="nav-mobile-only" href="customer-dashboard.html" data-auth="member" hidden>My Card</a>' +
          '<a class="nav-mobile-only" href="#" data-action="logout" data-auth="member" hidden>Logout</a>' +
        "</nav>" +
        '<div class="nav-actions">' +
          '<a class="btn btn-nav-outline" href="login.html" data-auth="guest"><span>Login</span></a>' +
          '<a class="btn btn-nav-solid" href="register.html" data-auth="guest">Join Now</a>' +
          '<a class="btn btn-nav-outline" href="#" data-action="logout" data-auth="member" hidden><span>Logout</span></a>' +
          '<a class="btn btn-nav-solid" href="customer-dashboard.html" data-auth="member" hidden>My Card</a>' +
          '<button class="nav-toggle" type="button" aria-label="Open menu" aria-expanded="false" aria-controls="nav-links"><span></span><span></span><span></span></button>' +
        "</div>" +
      "</div>";
  }

  function renderFooter() {
    var el = document.getElementById("site-footer");
    if (!el) return;
    var b = (window.BF_CONFIG && window.BF_CONFIG.business) || {};
    var s = b.socials || {};
    var esc = BF.esc;

    el.className = "site-footer";
    el.innerHTML =
      '<div class="container">' +
        '<div class="footer-grid">' +
          "<div>" +
            '<a class="logo" href="index.html">BONFREE<span>-HUB</span></a>' +
            '<p style="max-width:32ch">' + esc(b.tagline || "") + " Every purchase brings you closer to something exclusive.</p>" +
            '<div class="socials">' +
              '<a href="' + esc(s.instagram || "#") + '" target="_blank" rel="noopener" aria-label="Instagram">' + BF.icons.instagram + "</a>" +
              '<a href="' + esc(s.facebook || "#") + '" target="_blank" rel="noopener" aria-label="Facebook">' + BF.icons.facebook + "</a>" +
              '<a href="' + esc(s.tiktok || "#") + '" target="_blank" rel="noopener" aria-label="TikTok">' + BF.icons.tiktok + "</a>" +
              '<a href="' + esc(s.whatsapp || "#") + '" target="_blank" rel="noopener" aria-label="WhatsApp">' + BF.icons.whatsapp + "</a>" +
            "</div>" +
          "</div>" +
          "<div><h4>Explore</h4><ul>" +
            '<li><a href="index.html">Home</a></li>' +
            '<li><a href="about.html">About Us</a></li>' +
            '<li><a href="loyalty.html">Loyalty Club</a></li>' +
            '<li><a href="loyalty.html#how-it-works">How It Works</a></li>' +
            '<li><a href="contact.html">Contact</a></li>' +
          "</ul></div>" +
          "<div><h4>Members</h4><ul>" +
            '<li><a href="register.html">Join the Club</a></li>' +
            '<li><a href="login.html">Member Login</a></li>' +
            '<li><a href="customer-dashboard.html">My Loyalty Card</a></li>' +
            '<li><a href="forgot-password.html">Reset Password</a></li>' +
          "</ul></div>" +
          '<div><h4>Visit Us</h4><ul class="footer-contact">' +
            "<li>" + BF.icons.pin + "<span>" + esc(b.address || "") + "</span></li>" +
            "<li>" + BF.icons.clock + "<span>" + esc(b.hours || "") + "</span></li>" +
            "<li>" + BF.icons.mail + '<a href="mailto:' + esc(b.email || "") + '">' + esc(b.email || "") + "</a></li>" +
            "<li>" + BF.icons.phone + '<a href="tel:' + esc((b.phone || "").replace(/\s/g, "")) + '">' + esc(b.phone || "") + "</a></li>" +
          "</ul></div>" +
        "</div>" +
        '<div class="footer-bottom">' +
          "<span>&copy; <span data-year></span> BONFREE-HUB. All rights reserved.</span>" +
          '<nav aria-label="Legal"><a href="privacy.html">Privacy Policy</a><a href="terms.html">Terms &amp; Conditions</a></nav>' +
        "</div>" +
      "</div>";
  }

  BF.renderLayout = function () {
    renderHeader();
    renderFooter();
  };
  BF.renderLayout.footerOnly = function () {
    renderFooter();
    document.querySelectorAll("[data-year]").forEach(function (el) { el.textContent = new Date().getFullYear(); });
  };
})(window.BF);
