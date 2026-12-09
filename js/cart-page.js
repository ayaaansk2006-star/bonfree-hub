/* ==========================================================================
   BONFREE — Cart Page (cart.html)
   ========================================================================== */
(function () {
  "use strict";

  function esc(s) {
    return (window.BF && BF.esc) ? BF.esc(s)
      : String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  }

  function fmt(n) { return "₹" + Number(n).toLocaleString("en-IN"); }

  function render() {
    var items = BF.cart.getItems();
    var headingEl = document.getElementById("cp-heading");
    var itemsEl = document.getElementById("cp-items");
    var summaryEl = document.getElementById("cp-summary");
    var wrap = document.getElementById("cp-wrap");
    if (!itemsEl || !summaryEl) return;

    if (items.length === 0) {
      if (headingEl) headingEl.style.display = "none";
      document.getElementById("cp-right").style.display = "none";
      itemsEl.innerHTML =
        '<div class="cp-empty">' +
        '<svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#111" stroke-width="1.5"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>' +
        '<h2>Your cart is empty</h2>' +
        '<a href="drops.html">Start shopping →</a>' +
        '</div>';
      return;
    }

    if (headingEl) {
      var total = items.reduce(function (s, i) { return s + i.qty; }, 0);
      headingEl.textContent = "YOUR CART (" + total + " item" + (total !== 1 ? "s" : "") + ")";
      headingEl.style.display = "";
    }
    document.getElementById("cp-right").style.display = "";

    itemsEl.innerHTML = '<div class="cp-card">' + items.map(function (item) {
      return '<div class="cp-item">' +
        (item.image_url
          ? '<img src="' + esc(item.image_url) + '" alt="' + esc(item.title) + '">'
          : '<div class="cp-item__placeholder"></div>') +
        '<div>' +
          '<div class="cp-item__name">' + esc(item.title) + '</div>' +
          '<div class="cp-item__price">' + fmt(item.price) + ' each</div>' +
          '<div class="cp-item__qty">' +
            '<button data-action="cp-minus" data-id="' + esc(item.id) + '" data-qty="' + item.qty + '">−</button>' +
            '<span>' + item.qty + '</span>' +
            '<button data-action="cp-plus" data-id="' + esc(item.id) + '" data-qty="' + item.qty + '">+</button>' +
          '</div>' +
          '<button class="cp-item__remove" data-action="cp-remove" data-id="' + esc(item.id) + '">Remove</button>' +
        '</div>' +
        '<div class="cp-item__sub">' + fmt(item.price * item.qty) + '</div>' +
      '</div>';
    }).join("") + '</div>';

    var subtotal = BF.cart.getTotal();
    var delivery = subtotal >= 999 ? 0 : 49;
    var totalAmt = subtotal + delivery;

    summaryEl.innerHTML =
      '<h2>ORDER SUMMARY</h2>' +
      '<div class="cp-row"><span>Subtotal</span><span>' + fmt(subtotal) + '</span></div>' +
      '<div class="cp-row' + (delivery === 0 ? ' free' : '') + '"><span>Delivery</span><span>' + (delivery === 0 ? 'FREE' : fmt(delivery)) + '</span></div>' +
      '<div class="cp-row total"><span>Total</span><span>' + fmt(totalAmt) + '</span></div>' +
      '<a class="btn-checkout-main" href="checkout.html">PROCEED TO CHECKOUT →</a>' +
      '<div class="cp-secure">🔒 Secure checkout</div>' +
      '<a class="cp-continue" href="drops.html">← Continue Shopping</a>';
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (document.body.dataset.page !== "cart") return;
    render();
    document.addEventListener("bf:cart", render);

    document.addEventListener("click", function (e) {
      var action = e.target.dataset.action;
      if (!action) return;
      var id = e.target.dataset.id;
      if (action === "cp-minus") BF.cart.update(id, Number(e.target.dataset.qty) - 1);
      if (action === "cp-plus") BF.cart.update(id, Number(e.target.dataset.qty) + 1);
      if (action === "cp-remove") BF.cart.remove(id);
    });
  });
})();
