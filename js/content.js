/* ==========================================================================
   BONFREE — Public content helpers (catalogue, offers, store info)
   Everything here is read live from the database (published rows only) and
   is edited by admins in Admin → Website Content / Offers / Settings.
   ========================================================================== */
window.BF = window.BF || {};

(function (BF) {
  "use strict";
  var esc = BF.esc;
  BF.ui = BF.ui || {};

  function img(url, alt, eager) {
    if (!url) return '<div class="halftone" style="width:100%;height:100%;background-color:var(--cream)"></div>';
    return '<img src="' + esc(url) + '" alt="' + esc(alt || "") + '" loading="' + (eager ? "eager" : "lazy") + '" decoding="async">';
  }

  BF.fetchCatalog = async function (kind) {
    if (!BF.sb) return [];
    var q = BF.sb.from("catalog_items").select("id, kind, title, subtitle, description, category, image_url, badge, price_label, release_at, sort_order")
      .eq("is_published", true).order("sort_order", { ascending: true }).order("created_at", { ascending: false }).limit(60);
    if (kind) q = q.eq("kind", kind);
    var res = await q;
    if (res.error) throw new Error(BF.friendlyError(res.error));
    return res.data || [];
  };

  BF.fetchOffers = async function () {
    if (!BF.sb) return [];
    var now = new Date().toISOString();
    var res = await BF.sb.from("campaigns")
      .select("id, title, description, campaign_type, stamp_multiplier, bonus_stamps, starts_at, ends_at, audience, image_url, terms, badge")
      .lte("starts_at", now).gt("ends_at", now).order("ends_at", { ascending: true }).limit(30);
    if (res.error) throw new Error(BF.friendlyError(res.error));
    return (res.data || []).filter(function (o) { return o.audience !== "members"; });
  };

  BF.ui.dropCard = function (d, i) {
    var upcoming = d.release_at && new Date(d.release_at) > new Date();
    return '<article class="drop-card reveal' + (i % 4 ? " reveal-delay-" + (i % 4) : "") + '">' +
      '<div class="drop-card__img">' + (d.badge || upcoming ? '<span class="drop-card__badge">' + esc(upcoming ? "Drops " + BF.formatDate(d.release_at) : d.badge) + "</span>" : "") + img(d.image_url, d.title) + "</div>" +
      '<div class="drop-card__body">' + (d.category ? '<span class="drop-card__cat">' + esc(d.category) + "</span>" : "") +
        "<h3>" + esc(d.title) + "</h3>" + (d.subtitle ? "<p>" + esc(d.subtitle) + "</p>" : "") +
        '<div class="drop-card__foot"><span class="in-store">' + (upcoming ? "Coming soon" : "In store now") + "</span>" + (d.price_label ? "<span>" + esc(d.price_label) + "</span>" : "") + "</div>" +
        (!upcoming && d.price_label
          ? '<button class="btn-add-cart" data-id="' + esc(d.id) + '" data-title="' + esc(d.title) + '" data-price="' + esc(d.price_label) + '" data-image="' + esc(d.image_url || "") + '" data-action="pick-size">+ Add to Cart</button>'
          : (!upcoming ? '<a class="btn-add-cart btn-add-cart--wa" href="https://wa.me/919967600799?text=' + encodeURIComponent("Hi! I'm interested in: " + d.title) + '" target="_blank" rel="noopener">💬 Ask on WhatsApp</a>' : "")) +
      "</div></article>";
  };

  BF.ui.collectionTile = function (c) {
    return '<a class="collection-tile reveal" href="drops.html?cat=' + encodeURIComponent(c.category || "") + '#drops">' + img(c.image_url, c.title) +
      '<span class="arrow" aria-hidden="true">' + BF.icons.arrow + "</span>" +
      '<div class="collection-tile__body"><h3>' + esc(c.title) + "</h3>" + (c.subtitle ? "<p>" + esc(c.subtitle) + "</p>" : "") + "</div></a>";
  };

  BF.ui.offerCard = function (o) {
    var perk = "";
    if (o.campaign_type === "loyalty_offer") {
      perk = (Number(o.stamp_multiplier) > 1 ? "×" + Number(o.stamp_multiplier) : "") + (o.bonus_stamps ? (Number(o.stamp_multiplier) > 1 ? " +" : "+") + o.bonus_stamps : "");
    }
    var members = o.audience === "members";
    return '<article class="offer reveal' + (members ? " offer--members" : "") + '">' +
      (o.image_url ? '<div class="offer__img">' + img(o.image_url, o.title) + "</div>" : "") +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
        '<span class="badge ' + (members ? "badge--orange" : "badge--red") + '">' + esc(o.badge || (members ? "Members only" : o.campaign_type === "loyalty_offer" ? "Bonus stamps" : o.campaign_type === "announcement" ? "News" : "In-store offer")) + "</span></div>" +
      (perk ? '<div class="offer__perk">' + esc(perk) + ' <span style="font-size:.4em">stamps</span></div>' : "") +
      "<h3>" + esc(o.title) + "</h3>" +
      (o.description ? '<p class="' + (members ? "" : "muted") + '">' + esc(o.description) + "</p>" : "") +
      (o.terms ? '<p class="small muted">' + esc(o.terms) + "</p>" : "") +
      '<div class="offer__meta"><span>Ends ' + BF.formatDate(o.ends_at) + "</span><span>In store only</span></div>" +
    "</article>";
  };

  /* Fill store details: <span data-biz="address|hours|phone|email|name|tagline"></span>,
     <a data-biz-link="phone|email|whatsapp|instagram|maps|review">. Hides links that aren't configured. */
  BF.fillBusiness = function () {
    var b = (window.BF_CONFIG && window.BF_CONFIG.business) || {};
    var s = b.socials || {};
    var configured = function (u) { return u && !/^https?:\/\/[^/]+\/?$/.test(u); };
    document.querySelectorAll("[data-biz]").forEach(function (el) {
      var v = b[el.getAttribute("data-biz")];
      if (v) el.textContent = v;
    });
    var links = {
      phone: b.phone && !/0{5}/.test(b.phone) ? "tel:" + String(b.phone).replace(/[^0-9+]/g, "") : "",
      email: b.email ? "mailto:" + b.email : "",
      whatsapp: configured(s.whatsapp) ? s.whatsapp : "",
      instagram: configured(s.instagram) ? s.instagram : "",
      maps: b.mapsUrl || (b.address ? "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(b.address) : ""),
      review: b.googleReviewUrl || ""
    };
    document.querySelectorAll("[data-biz-link]").forEach(function (el) {
      var k = el.getAttribute("data-biz-link");
      if (links[k]) { el.href = links[k]; el.hidden = false; }
      else if (el.hasAttribute("data-hide-empty")) el.hidden = true;
    });
    // Local-business structured data: enrich the static JSON-LD with live store details.
    var ld = document.getElementById("ld-store");
    if (ld) {
      try {
        var data = JSON.parse(ld.textContent);
        if (b.address) data.address = { "@type": "PostalAddress", streetAddress: b.address, addressCountry: "IN" };
        if (b.phone && !/0{5}/.test(b.phone)) data.telephone = b.phone;
        if (b.email) data.email = b.email;
        if (b.hours) data.openingHours = b.hours;
        if (b.latitude != null && b.longitude != null) data.geo = { "@type": "GeoCoordinates", latitude: Number(b.latitude), longitude: Number(b.longitude) };
        if (b.mapsUrl) data.hasMap = b.mapsUrl;
        data.sameAs = [s.instagram, s.whatsapp].filter(configured);
        ld.textContent = JSON.stringify(data);
      } catch (e) { /* keep static data */ }
    }
    var handle = configured(s.instagram) ? "@" + s.instagram.replace(/\/+$/, "").split("/").pop() : "";
    document.querySelectorAll("[data-ig-handle]").forEach(function (el) { if (handle) el.textContent = handle; });
  };
  document.addEventListener("DOMContentLoaded", function () { BF.fillBusiness(); });
  document.addEventListener("bf:settings", function () { BF.fillBusiness(); });
})(window.BF);
