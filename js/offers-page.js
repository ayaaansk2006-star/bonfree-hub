/* BONFREE — Exclusive offers (offers.html): public offers + member-only offers on a trusted device. */
(function (BF) {
  "use strict";
  var esc = BF.esc;
  document.addEventListener("DOMContentLoaded", async function () {
    var pub = document.getElementById("offers-public"), mem = document.getElementById("offers-members");
    if (!BF.sb) { pub.innerHTML = '<p class="notice notice--warning">Offers not connected.</p>'; return; }
    try {
      var list = await BF.fetchOffers();
      pub.innerHTML = list.length ? list.map(BF.ui.offerCard).join("")
        : '<div class="empty" style="grid-column:1/-1">' + BF.icons.tag + "<h3>No public offers right now</h3><p>New offers drop regularly — check back soon or follow us on Instagram.</p></div>";
      BF.observeReveal(pub);
    } catch (e) { pub.innerHTML = '<p class="notice notice--error">' + esc(e.message) + "</p>"; }

    if (BF.card.token()) {
      try {
        var card = BF.card.cached() || await BF.card.get();
        var m = (card.offers || []).filter(function (o) { return o.audience === "members"; });
        mem.innerHTML = m.length ? m.map(BF.ui.offerCard).join("") : '<div class="empty" style="grid-column:1/-1"><h3>No member-only offers live</h3><p>You\'ll see them here first when they drop.</p></div>';
        BF.observeReveal(mem);
        BF.card.get().then(function (fresh) {
          var mm = (fresh.offers || []).filter(function (o) { return o.audience === "members"; });
          if (mm.length) { mem.innerHTML = mm.map(BF.ui.offerCard).join(""); BF.observeReveal(mem); }
        }).catch(function () { /* cached is fine */ });
      } catch (e) {
        mem.innerHTML = '<p class="muted">' + esc(e.message) + "</p>";
      }
    } else {
      mem.innerHTML = '<div class="cta-band cta-band--sun" style="grid-column:1/-1"><h3 style="font-size:2rem">Members see more</h3>' +
        '<p>Open your free stamp card with your mobile number to unlock member-only offers.</p><a class="btn btn-dark" href="card.html">' + BF.icons.card + "Open my card</a></div>";
    }
  });
})(window.BF);
