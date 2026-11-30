/* BONFREE — Drops & collections (drops.html). Browsing only — no e-commerce. */
(function (BF) {
  "use strict";
  var esc = BF.esc;
  document.addEventListener("DOMContentLoaded", async function () {
    var grid = document.getElementById("drops-grid"), chips = document.getElementById("drop-chips"), cols = document.getElementById("collections-grid");
    if (!BF.sb) { grid.innerHTML = '<p class="notice notice--warning">Catalogue not connected.</p>'; return; }
    try {
      var all = await BF.fetchCatalog();
      var drops = all.filter(function (x) { return x.kind === "drop"; });
      var collections = all.filter(function (x) { return x.kind === "collection"; });
      var cats = [];
      drops.forEach(function (d) { if (d.category && cats.indexOf(d.category) === -1) cats.push(d.category); });
      var current = new URLSearchParams(location.search).get("cat") || "";
      if (current && cats.indexOf(current) === -1) current = "";
      function draw() {
        chips.innerHTML = [""].concat(cats).map(function (c) {
          return '<button type="button" class="chip" aria-pressed="' + (c === current) + '" data-cat="' + esc(c) + '">' + esc(c || "All") + "</button>";
        }).join("");
        var list = drops.filter(function (d) { return !current || d.category === current; });
        grid.innerHTML = list.length ? list.map(BF.ui.dropCard).join("")
          : '<div class="empty" style="grid-column:1/-1">' + BF.icons.hanger + "<h3>New drops landing soon</h3><p>Follow us on Instagram to see them first.</p></div>";
        BF.observeReveal(grid);
      }
      chips.addEventListener("click", function (e) {
        var b = e.target.closest("[data-cat]");
        if (!b) return;
        current = b.dataset.cat;
        history.replaceState(null, "", current ? "?cat=" + encodeURIComponent(current) + "#drops" : location.pathname + "#drops");
        draw();
      });
      draw();
      cols.innerHTML = collections.length ? collections.map(BF.ui.collectionTile).join("") : '<p class="muted">Collections coming soon.</p>';
      BF.observeReveal(cols);
    } catch (e) {
      grid.innerHTML = '<p class="notice notice--error">' + esc(e.message) + "</p>";
    }
  });
})(window.BF);
