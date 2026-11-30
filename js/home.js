/* BONFREE — Home page (index.html): live programme, drops, collections, offers. */
(function (BF) {
  "use strict";
  var esc = BF.esc;

  function quickForm() {
    var form = document.getElementById("quick-form");
    if (!form) return;
    var input = form.querySelector("input"), err = form.querySelector(".field__error");
    if (BF.card.token()) {
      var c = BF.card.cached();
      var have = c ? c.card.stamps_collected : 0, need = c ? c.card.stamps_required : 10;
      form.outerHTML = '<a class="welcome-back" href="card.html" style="margin-top:24px;max-width:520px">' +
        '<span class="welcome-back__ring" style="--p:' + Math.round(have / need * 100) + '"><span>' + have + "/" + need + "</span></span>" +
        "<span><small>Welcome back" + (c ? " · " + esc(c.masked_phone) : "") + "</small><strong>Open my stamp card →</strong></span></a>";
      return;
    }
    input.addEventListener("input", function () { if (!/[+]/.test(input.value)) input.value = BF.phone.format(input.value); err.textContent = ""; });
    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      var problem = BF.phone.validate(input.value);
      if (problem) { err.textContent = problem; input.focus(); return; }
      var btn = form.querySelector("button");
      btn.disabled = true; btn.innerHTML = '<span class="spinner" aria-hidden="true"></span> Opening';
      try {
        await BF.card.open(input.value, "web");
        location.href = "card.html";
      } catch (ex) {
        err.textContent = ex.message; btn.disabled = false; btn.textContent = "Open card";
      }
    });
  }

  function miniCard(p) {
    var el = document.getElementById("hero-minicard");
    if (!el) return;
    var c = BF.card.cached();
    var need = c ? c.card.stamps_required : (p && p.stamps_required) || 10;
    var have = c ? c.card.stamps_collected : 3;
    var cols = ["#B12E2A", "#F08E30", "#D23786", "#1F9BB0", "#6EB04D"];
    var dots = "";
    for (var i = 0; i < Math.min(need, 10); i++) dots += "<i" + (i < have ? ' class="on" style="--c:' + cols[i % 5] + ";--d:" + i + '"' : "") + "></i>";
    var top = p && p.milestones && p.milestones.length ? p.milestones[p.milestones.length - 1] : null;
    el.innerHTML = "<small>" + (c ? "Your card" : "Stamp card") + "</small><strong>" + have + " / " + need + " stamps</strong>" +
      '<div class="mini-stamps">' + dots + "</div>" + (top ? '<small style="display:block;margin-top:8px;color:var(--red)">' + top.required_stamps + " = " + esc(top.title) + "</small>" : "");
    var st = document.getElementById("hero-sticker");
    if (st && top) st.innerHTML = esc(top.required_stamps + " stamps") + "<small>" + esc(top.title).slice(0, 26) + "</small>";
  }

  async function programme() {
    var p = null;
    try { var r = await BF.sb.rpc("public_programme"); if (!r.error) p = r.data; } catch (e) { /* ignore */ }
    miniCard(p);
    var box = document.getElementById("milestones");
    if (box && p && p.milestones && p.milestones.length) {
      box.innerHTML = p.milestones.map(function (m) {
        return '<div class="milestone-pill reveal"><b>' + m.required_stamps + "</b><span>" + esc(m.title) + (m.description ? "<small>" + esc(m.description) + "</small>" : "") + "</span></div>";
      }).join("");
      BF.observeReveal(box);
    }
    var earn = document.getElementById("earn-rule");
    if (earn && p) {
      earn.textContent = p.amount_per_stamp ? "1 stamp for every " + BF.formatMoney(p.amount_per_stamp).replace(/\.00$/, "") + " spent"
        : "1 stamp per purchase" + (Number(p.min_purchase_amount) > 0 ? " over " + BF.formatMoney(p.min_purchase_amount).replace(/\.00$/, "") : "");
    }
  }

  async function section(id, loader, render, limit) {
    var wrap = document.getElementById(id);
    if (!wrap) return;
    try {
      var rows = (await loader()).slice(0, limit);
      if (!rows.length) { var sec = wrap.closest("[data-optional]"); if (sec) sec.hidden = true; return; }
      wrap.innerHTML = rows.map(render).join("");
      BF.observeReveal(wrap);
    } catch (e) {
      wrap.innerHTML = '<p class="muted">' + esc(e.message) + "</p>";
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    quickForm();
    BF.loadContent().then(function (c) {
      var bar = document.querySelector('[data-content="announcement.text"]');
      if (bar && c.announcement && c.announcement.active === false) bar.hidden = true;
    });
    miniCard(null);
    if (!BF.sb) return;
    BF.settingsReady && BF.settingsReady.then(function () { /* currency ready */ programme(); });
    section("drops-rail", function () { return BF.fetchCatalog("drop"); }, BF.ui.dropCard, 8);
    section("collections-grid", function () { return BF.fetchCatalog("collection"); }, BF.ui.collectionTile, 4);
    section("offers-grid", BF.fetchOffers, BF.ui.offerCard, 3);
  });
})(window.BF);
