/* ==========================================================================
   BONFREE — Order Confirmation Page
   ========================================================================== */
(function () {
  "use strict";

  function esc(s) {
    return (window.BF && BF.esc) ? BF.esc(s)
      : String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  }

  function fmt(n) { return "₹" + Number(n).toLocaleString("en-IN"); }

  function getRefFromURL() {
    var m = window.location.search.match(/[?&]ref=([^&]+)/);
    return m ? decodeURIComponent(m[1]) : null;
  }

  document.addEventListener("DOMContentLoaded", function () {
    var urlRef = getRefFromURL();
    var orders = [];
    try { orders = JSON.parse(localStorage.getItem("bf_orders")) || []; } catch(e) {}

    var order = urlRef
      ? orders.find(function (o) { return o.ref === urlRef; })
      : orders[0];

    // Set ref
    var refEl = document.getElementById("oc-ref");
    if (refEl) refEl.textContent = (order && order.ref) ? order.ref : (urlRef || "BF-?????");

    if (!order) return;

    // Items
    var itemsEl = document.getElementById("oc-items");
    if (itemsEl && order.items && order.items.length) {
      itemsEl.innerHTML = order.items.map(function (item) {
        return '<div class="oc-item">' +
          (item.image_url ? '<img src="' + esc(item.image_url) + '" alt="">' : '<div class="oc-item__placeholder"></div>') +
          '<div><div class="oc-item__name">' + esc(item.title) + '</div>' +
          '<div class="oc-item__qty">Qty: ' + item.qty + '</div></div>' +
          '<div class="oc-item__price">' + fmt(item.price * item.qty) + '</div>' +
        '</div>';
      }).join("");
    }

    // Address
    var addrCard = document.getElementById("oc-addr-card");
    var addrEl = document.getElementById("oc-addr");
    if (addrCard && addrEl && order.addr1) {
      addrEl.textContent = [order.addr1, order.addr2, order.city, order.state + " - " + order.pin].filter(Boolean).join(", ");
      addrCard.style.display = "";
    }

    // Price
    var priceEl = document.getElementById("oc-price");
    if (priceEl) {
      var delivery = order.delivery || 0;
      priceEl.innerHTML =
        '<div class="oc-price-row"><span>Subtotal</span><span>' + fmt(order.subtotal) + '</span></div>' +
        '<div class="oc-price-row"><span>Delivery</span><span>' + (delivery === 0 ? 'FREE' : fmt(delivery)) + '</span></div>' +
        '<div class="oc-price-row total"><span>Total</span><span>' + fmt(order.total) + '</span></div>';
    }

    // WhatsApp link
    var waBtn = document.getElementById("oc-wa-btn");
    if (waBtn) {
      var waMsg = "Hi! I'd like to track my order " + order.ref + " placed by " + order.name + " (" + order.phone + ")";
      waBtn.href = "https://wa.me/919967600799?text=" + encodeURIComponent(waMsg);
    }
  });
})();
