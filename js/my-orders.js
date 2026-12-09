/* ==========================================================================
   BONFREE — My Orders Page
   ========================================================================== */
(function () {
  "use strict";

  function esc(s) {
    return (window.BF && BF.esc) ? BF.esc(s)
      : String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  }

  function fmt(n) { return "₹" + Number(n).toLocaleString("en-IN"); }

  function fmtDate(iso) {
    try {
      return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
    } catch(e) { return iso || ""; }
  }

  function render() {
    var listEl = document.getElementById("mo-list");
    if (!listEl) return;

    var orders = [];
    try { orders = JSON.parse(localStorage.getItem("bf_orders")) || []; } catch(e) {}

    if (orders.length === 0) {
      listEl.innerHTML =
        '<div class="mo-empty">' +
        '<h2>No orders yet</h2>' +
        '<a href="drops.html">Start shopping →</a>' +
        '</div>';
      return;
    }

    listEl.innerHTML = orders.map(function (order, idx) {
      var status = order.status || "Pending";
      var badgeClass = status.toLowerCase() === "fulfilled" ? "fulfilled" : "pending";
      var itemLines = (order.items || []).map(function (i) {
        return '<div class="mo-item-line">• ' + esc(i.title) + ' × ' + i.qty + '</div>';
      }).join("");

      return '<div class="mo-card">' +
        '<div class="mo-card-head">' +
          '<div><div class="mo-ref">' + esc(order.ref || "—") + '</div><div class="mo-date">' + fmtDate(order.date) + '</div></div>' +
          '<span class="mo-badge ' + badgeClass + '">' + esc(status) + '</span>' +
        '</div>' +
        '<div class="mo-items">' + itemLines + '</div>' +
        '<div class="mo-total">Total: ' + fmt(order.total || 0) + '</div>' +
        '<button class="btn-reorder" data-order-idx="' + idx + '">🔁 Reorder</button>' +
      '</div>';
    }).join("");
  }

  document.addEventListener("DOMContentLoaded", function () {
    render();

    document.addEventListener("click", function (e) {
      var btn = e.target.closest(".btn-reorder");
      if (!btn) return;
      var idx = Number(btn.dataset.orderIdx);
      var orders = [];
      try { orders = JSON.parse(localStorage.getItem("bf_orders")) || []; } catch(e) {}
      var order = orders[idx];
      if (!order || !order.items) return;
      order.items.forEach(function (item) {
        BF.cart.add({ id: item.id, title: item.title, price_label: String(item.price), image_url: item.image_url });
      });
      window.location.href = "cart.html";
    });
  });
})();
