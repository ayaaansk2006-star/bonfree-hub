/* ==========================================================================
   BONFREE — Multi-step Checkout
   ========================================================================== */
(function () {
  "use strict";

  var step = 1;
  var formData = {};

  function esc(s) {
    return (window.BF && BF.esc) ? BF.esc(s)
      : String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  }

  function fmt(n) { return "₹" + Number(n).toLocaleString("en-IN"); }

  function goTo(n) {
    step = n;
    [1,2,3].forEach(function (i) {
      var panel = document.getElementById("co-panel-" + i);
      var stepEl = document.getElementById("co-step-" + i);
      if (panel) panel.classList.toggle("active", i === n);
      if (stepEl) stepEl.classList.toggle("active", i === n);
    });
    window.scrollTo(0, 0);
  }

  function showErr(id, show) {
    var el = document.getElementById(id);
    if (el) el.classList.toggle("show", show);
  }

  function validateStep1() {
    var name = document.getElementById("co-name").value.trim();
    var phone = document.getElementById("co-phone").value.trim();
    var ok = true;
    if (!name) { showErr("err-name", true); ok = false; } else { showErr("err-name", false); }
    if (!/^\d{10}$/.test(phone)) { showErr("err-phone", true); ok = false; } else { showErr("err-phone", false); }
    if (ok) {
      formData.name = name;
      formData.phone = phone;
      formData.email = document.getElementById("co-email").value.trim();
    }
    return ok;
  }

  function validateStep2() {
    var addr1 = document.getElementById("co-addr1").value.trim();
    var city = document.getElementById("co-city").value.trim();
    var state = document.getElementById("co-state").value;
    var pin = document.getElementById("co-pin").value.trim();
    var ok = true;
    if (!addr1) { showErr("err-addr1", true); ok = false; } else { showErr("err-addr1", false); }
    if (!city) { showErr("err-city", true); ok = false; } else { showErr("err-city", false); }
    if (!state) { showErr("err-state", true); ok = false; } else { showErr("err-state", false); }
    if (!/^\d{6}$/.test(pin)) { showErr("err-pin", true); ok = false; } else { showErr("err-pin", false); }
    if (ok) {
      formData.addr1 = addr1;
      formData.addr2 = document.getElementById("co-addr2").value.trim();
      formData.city = city;
      formData.state = state;
      formData.pin = pin;
    }
    return ok;
  }

  function renderReview() {
    var items = BF.cart.getItems();
    var subtotal = BF.cart.getTotal();
    var delivery = subtotal >= 999 ? 0 : 49;
    var total = subtotal + delivery;

    var itemsEl = document.getElementById("co-review-items");
    if (itemsEl) {
      itemsEl.innerHTML = items.map(function (item) {
        return '<div class="co-review-item">' +
          (item.image_url ? '<img src="' + esc(item.image_url) + '" alt="">' : '<div class="co-review-item__placeholder"></div>') +
          '<div><div class="co-review-item__name">' + esc(item.title) + '</div>' +
          '<div class="co-review-item__meta">Qty: ' + item.qty + '</div></div>' +
          '<div class="co-review-item__price">' + fmt(item.price * item.qty) + '</div>' +
        '</div>';
      }).join("");
    }

    var priceEl = document.getElementById("co-review-price");
    if (priceEl) {
      priceEl.innerHTML =
        '<div class="co-price-row"><span>Subtotal</span><span>' + fmt(subtotal) + '</span></div>' +
        '<div class="co-price-row' + (delivery === 0 ? ' free' : '') + '"><span>Delivery</span><span>' + (delivery === 0 ? 'FREE' : fmt(delivery)) + '</span></div>' +
        '<div class="co-price-row total"><span>Total</span><span>' + fmt(total) + '</span></div>';
    }

    var addrEl = document.getElementById("co-review-addr");
    if (addrEl) {
      addrEl.textContent = [formData.addr1, formData.addr2, formData.city, formData.state + " - " + formData.pin].filter(Boolean).join(", ");
    }

    var contactEl = document.getElementById("co-review-contact");
    if (contactEl) {
      contactEl.innerHTML = esc(formData.name) + "<br>" + esc(formData.phone) + (formData.email ? "<br>" + esc(formData.email) : "");
    }
  }

  function genRef() {
    return "BF-" + Math.random().toString(36).substr(2,5).toUpperCase();
  }

  function placeOrder() {
    var items = BF.cart.getItems();
    if (items.length === 0) { alert("Your cart is empty!"); return; }

    var subtotal = BF.cart.getTotal();
    var delivery = subtotal >= 999 ? 0 : 49;
    var total = subtotal + delivery;
    var ref = genRef();

    var order = {
      ref: ref,
      date: new Date().toISOString(),
      name: formData.name,
      phone: formData.phone,
      email: formData.email,
      addr1: formData.addr1,
      addr2: formData.addr2,
      city: formData.city,
      state: formData.state,
      pin: formData.pin,
      items: items,
      subtotal: subtotal,
      delivery: delivery,
      total: total,
      status: "Pending"
    };

    var orders = [];
    try { orders = JSON.parse(localStorage.getItem("bf_orders")) || []; } catch(e) {}
    orders.unshift(order);
    localStorage.setItem("bf_orders", JSON.stringify(orders));

    // Try Supabase (silent fail)
    if (window.BF && BF.sb) {
      try {
        BF.sb.from("orders").insert([{
          ref: ref, customer_name: formData.name, phone: formData.phone,
          email: formData.email, address: [formData.addr1, formData.addr2, formData.city, formData.state, formData.pin].filter(Boolean).join(", "),
          items: JSON.stringify(items), total: total, status: "Pending"
        }]);
      } catch(e) {}
    }

    var itemLines = items.map(function (i) {
      return "• " + i.title + " × " + i.qty + " = ₹" + (i.price * i.qty).toLocaleString("en-IN");
    }).join("\n");

    var addrLine = [formData.addr1, formData.addr2 || null, formData.city, formData.state + " - " + formData.pin].filter(Boolean).join("\n");

    var msg = [
      "🛍️ *New BONFREE Order*",
      "━━━━━━━━━━━━━━",
      "Ref: *" + ref + "*",
      "Name: " + formData.name,
      "Phone: " + formData.phone,
      "━━━━━━━━━━━━━━",
      "📦 Items:",
      itemLines,
      "━━━━━━━━━━━━━━",
      "📍 Deliver to:",
      addrLine,
      "━━━━━━━━━━━━━━",
      "Subtotal: ₹" + subtotal.toLocaleString("en-IN"),
      "Delivery: " + (delivery === 0 ? "FREE" : "₹" + delivery),
      "*Total: ₹" + total.toLocaleString("en-IN") + "*",
      "Payment: Pay on Delivery 🚪"
    ].join("\n");

    var waUrl = "https://wa.me/919967600799?text=" + encodeURIComponent(msg);
    window.open(waUrl, "_blank");

    BF.cart.clear();
    window.location.href = "order-confirm.html?ref=" + encodeURIComponent(ref);
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (document.body.dataset.page !== "checkout") return;

    document.addEventListener("click", function (e) {
      if (e.target.id === "co-next-1") {
        if (validateStep1()) goTo(2);
      }
      if (e.target.id === "co-back-2") goTo(1);
      if (e.target.id === "co-next-2") {
        if (validateStep2()) { renderReview(); goTo(3); }
      }
      if (e.target.id === "co-back-3") goTo(2);
      if (e.target.id === "co-place-order") placeOrder();
    });
  });
})();
