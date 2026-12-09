/* ==========================================================================
   BONFREE — Cart state manager
   ========================================================================== */
window.BF = window.BF || {};

(function (BF) {
  "use strict";

  var STORAGE_KEY = "bf_cart";

  function load() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
    catch (e) { return []; }
  }

  function save(items) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    document.dispatchEvent(new CustomEvent("bf:cart", { detail: { items: items } }));
  }

  function parsePrice(label) {
    if (!label) return 0;
    var n = Number(String(label).replace(/[₹,\s]/g, ""));
    return isNaN(n) ? 0 : n;
  }

  BF.cart = {
    getItems: function () { return load(); },
    getCount: function () { return load().reduce(function (s, i) { return s + i.qty; }, 0); },
    getTotal: function () { return load().reduce(function (s, i) { return s + i.price * i.qty; }, 0); },

    add: function (product) {
      var items = load();
      var existing = items.find(function (i) { return i.id === product.id; });
      if (existing) {
        existing.qty += 1;
      } else {
        items.push({
          id: product.id,
          title: product.title,
          price: parsePrice(product.price_label),
          image_url: product.image_url || "",
          qty: 1
        });
      }
      save(items);
    },

    remove: function (id) {
      save(load().filter(function (i) { return i.id !== id; }));
    },

    update: function (id, qty) {
      var items = load();
      var item = items.find(function (i) { return i.id === id; });
      if (!item) return;
      if (qty < 1) { save(items.filter(function (i) { return i.id !== id; })); return; }
      item.qty = qty;
      save(items);
    },

    clear: function () { save([]); }
  };

  /* Size picker modal */
  function showSizePicker(btn) {
    var existing = document.getElementById("bf-size-modal");
    if (existing) existing.remove();

    var SIZES = ["XS", "S", "M", "L", "XL", "XXL"];
    var modal = document.createElement("div");
    modal.id = "bf-size-modal";
    modal.style.cssText = "position:fixed;inset:0;z-index:2000;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.5)";
    modal.innerHTML =
      '<div style="background:#FBF7F0;border:2.5px solid #111;border-radius:16px 16px 0 0;box-shadow:0 -4px 0 #111;padding:24px 20px 36px;width:100%;max-width:480px">' +
        '<p style="font-weight:800;font-size:1.05rem;margin:0 0 16px">Select Size — <span style="color:#B12E2A">' + (BF.esc ? BF.esc(btn.dataset.title) : btn.dataset.title) + '</span></p>' +
        '<div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:20px">' +
          SIZES.map(function(s) {
            return '<button class="bf-size-btn" data-size="' + s + '" style="border:2.5px solid #111;border-radius:10px;padding:10px 18px;font-weight:800;font-size:.95rem;background:#fff;cursor:pointer;box-shadow:3px 3px 0 #111;font-family:inherit">' + s + '</button>';
          }).join("") +
        '</div>' +
        '<button id="bf-size-cancel" style="background:none;border:none;cursor:pointer;font-size:.85rem;color:#888;text-decoration:underline;font-family:inherit">Cancel</button>' +
      '</div>';

    document.body.appendChild(modal);

    modal.addEventListener("click", function(e) {
      var sizeBtn = e.target.closest(".bf-size-btn");
      if (sizeBtn) {
        var size = sizeBtn.dataset.size;
        var id = btn.dataset.id + "-" + size;
        BF.cart.add({ id: id, title: btn.dataset.title + " (" + size + ")", price_label: btn.dataset.price, image_url: btn.dataset.image });
        modal.remove();
        var orig = btn.textContent;
        btn.textContent = "Added (" + size + ")!";
        btn.disabled = true;
        setTimeout(function() { btn.textContent = orig; btn.disabled = false; }, 1500);
      }
      if (e.target.id === "bf-size-cancel" || e.target === modal) modal.remove();
    });
  }

  /* Event delegation — "Add to Cart" buttons on product cards */
  document.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-action='pick-size']");
    if (btn) { showSizePicker(btn); return; }
  });

  /* Cart drawer */
  document.addEventListener("DOMContentLoaded", function () {
    injectCartDrawerStyles();
    injectCartDrawer();
    bindCartDrawer();
    renderCartDrawer();
    document.addEventListener("bf:cart", renderCartDrawer);
  });

  function injectCartDrawerStyles() {
    var s = document.createElement("style");
    s.textContent = [
      ".cart-fab{position:relative;background:none;border:2.5px solid #111;border-radius:10px;padding:7px 10px;cursor:pointer;display:flex;align-items:center;gap:6px;font-family:var(--font-body);font-size:.85rem;font-weight:700;box-shadow:4px 4px 0 #111;background:#FBF7F0;transition:transform .1s}",
      ".cart-fab:hover{transform:translate(-2px,-2px);box-shadow:6px 6px 0 #111}",
      ".cart-fab svg{width:20px;height:20px}",
      ".cart-badge{background:#B12E2A;color:#fff;border-radius:50%;width:18px;height:18px;font-size:.65rem;display:flex;align-items:center;justify-content:center;position:absolute;top:-7px;right:-7px;font-weight:900;line-height:1}",
      ".cart-badge[hidden]{display:none}",
      ".cart-overlay{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:1100;opacity:0;pointer-events:none;transition:opacity .25s}",
      ".cart-overlay.open{opacity:1;pointer-events:auto}",
      ".cart-drawer{position:fixed;top:0;right:0;height:100%;width:min(380px,100vw);background:#FBF7F0;border-left:2.5px solid #111;box-shadow:-4px 0 0 #111;z-index:1101;display:flex;flex-direction:column;transform:translateX(100%);transition:transform .3s cubic-bezier(.4,0,.2,1)}",
      ".cart-drawer.open{transform:none}",
      ".cart-drawer__head{display:flex;align-items:center;justify-content:space-between;padding:16px 20px;border-bottom:2.5px solid #111;font-weight:800;font-size:1.1rem}",
      ".cart-drawer__close{background:none;border:2.5px solid #111;border-radius:8px;width:34px;height:34px;cursor:pointer;font-size:1.1rem;display:flex;align-items:center;justify-content:center;box-shadow:3px 3px 0 #111}",
      ".cart-drawer__body{flex:1;overflow-y:auto;padding:16px 20px;display:flex;flex-direction:column;gap:14px}",
      ".cart-drawer__empty{text-align:center;padding:40px 0;color:var(--stone)}",
      ".cart-item{display:grid;grid-template-columns:60px 1fr auto;gap:12px;align-items:center;padding:10px;border:2.5px solid #111;border-radius:12px;background:#fff;box-shadow:3px 3px 0 #111}",
      ".cart-item img{width:60px;height:60px;object-fit:cover;border-radius:8px;border:1.5px solid #111}",
      ".cart-item__name{font-weight:700;font-size:.88rem;line-height:1.3;margin-bottom:4px}",
      ".cart-item__price{font-size:.85rem;color:#B12E2A;font-weight:700}",
      ".cart-item__qty{display:flex;align-items:center;gap:6px;margin-top:6px}",
      ".cart-item__qty button{width:26px;height:26px;border:2px solid #111;border-radius:6px;background:#FBF7F0;cursor:pointer;font-weight:900;font-size:.9rem;display:flex;align-items:center;justify-content:center}",
      ".cart-item__qty span{font-weight:700;min-width:18px;text-align:center}",
      ".cart-item__remove{background:none;border:none;cursor:pointer;color:var(--stone);font-size:1rem;padding:4px}",
      ".cart-item__remove:hover{color:#B12E2A}",
      ".cart-drawer__foot{padding:16px 20px;border-top:2.5px solid #111;display:flex;flex-direction:column;gap:10px}",
      ".cart-subtotal{display:flex;justify-content:space-between;font-weight:800;font-size:1rem}",
      ".btn-checkout{display:block;width:100%;padding:13px;background:#B12E2A;color:#fff;border:2.5px solid #111;border-radius:12px;font-weight:900;font-size:1rem;text-align:center;text-decoration:none;box-shadow:4px 4px 0 #111;cursor:pointer}",
      ".btn-checkout:hover{background:#7E1D1B}",
      ".btn-continue{background:none;border:none;cursor:pointer;font-size:.85rem;text-decoration:underline;color:var(--stone);font-family:var(--font-body)}"
    ].join("\n");
    document.head.appendChild(s);
  }

  function injectCartDrawer() {
    var overlay = document.createElement("div");
    overlay.className = "cart-overlay";
    overlay.id = "cart-overlay";
    document.body.appendChild(overlay);

    var drawer = document.createElement("div");
    drawer.className = "cart-drawer";
    drawer.id = "cart-drawer";
    drawer.innerHTML =
      '<div class="cart-drawer__head"><span>Your Cart</span><button class="cart-drawer__close" id="cart-close" aria-label="Close cart">✕</button></div>' +
      '<div class="cart-drawer__body" id="cart-items"></div>' +
      '<div class="cart-drawer__foot" id="cart-foot" hidden>' +
        '<div class="cart-subtotal"><span>Subtotal</span><span id="cart-total"></span></div>' +
        '<a class="btn-checkout" href="cart.html">Checkout →</a>' +
        '<button class="btn-continue" id="cart-continue">Continue shopping</button>' +
      '</div>';
    document.body.appendChild(drawer);
  }

  function bindCartDrawer() {
    function open() {
      document.getElementById("cart-overlay").classList.add("open");
      document.getElementById("cart-drawer").classList.add("open");
    }
    function close() {
      document.getElementById("cart-overlay").classList.remove("open");
      document.getElementById("cart-drawer").classList.remove("open");
    }
    document.addEventListener("click", function (e) {
      if (e.target.closest("#cart-open-btn")) {
        if (window.innerWidth < 768) { window.location.href = "cart.html"; return; }
        open();
      }
      if (e.target.closest("#cart-close") || e.target.closest("#cart-continue")) close();
      if (e.target.id === "cart-overlay") close();
      var minus = e.target.closest(".qty-minus");
      if (minus) BF.cart.update(minus.dataset.id, Number(minus.dataset.qty) - 1);
      var plus = e.target.closest(".qty-plus");
      if (plus) BF.cart.update(plus.dataset.id, Number(plus.dataset.qty) + 1);
      var rm = e.target.closest(".cart-item__remove");
      if (rm) BF.cart.remove(rm.dataset.id);
    });
  }

  function renderCartDrawer() {
    var items = BF.cart.getItems();
    var badge = document.getElementById("cart-count-badge");
    var count = BF.cart.getCount();
    if (badge) { badge.textContent = count; badge.hidden = count === 0; }

    var body = document.getElementById("cart-items");
    var foot = document.getElementById("cart-foot");
    var total = document.getElementById("cart-total");
    if (!body) return;

    if (items.length === 0) {
      body.innerHTML = '<p class="cart-drawer__empty">Your cart is empty.</p>';
      if (foot) foot.hidden = true;
      return;
    }
    var esc = BF.esc || function (s) { return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); };
    body.innerHTML = items.map(function (item) {
      return '<div class="cart-item">' +
        (item.image_url ? '<img src="' + esc(item.image_url) + '" alt="' + esc(item.title) + '">' : '<div style="width:60px;height:60px;background:var(--cream);border-radius:8px;border:1.5px solid #111"></div>') +
        '<div><div class="cart-item__name">' + esc(item.title) + '</div>' +
        '<div class="cart-item__price">₹' + (item.price * item.qty).toLocaleString("en-IN") + '</div>' +
        '<div class="cart-item__qty">' +
          '<button class="qty-minus" data-id="' + esc(item.id) + '" data-qty="' + item.qty + '">−</button>' +
          '<span>' + item.qty + '</span>' +
          '<button class="qty-plus" data-id="' + esc(item.id) + '" data-qty="' + item.qty + '">+</button>' +
        '</div></div>' +
        '<button class="cart-item__remove" data-id="' + esc(item.id) + '" aria-label="Remove">✕</button>' +
      '</div>';
    }).join("");
    if (total) total.textContent = "₹" + BF.cart.getTotal().toLocaleString("en-IN");
    if (foot) foot.hidden = false;
  }

  /* Inject cart icon into header after it renders */
  document.addEventListener("DOMContentLoaded", function () {
    var actions = document.querySelector(".site-header__actions");
    if (!actions) return;
    var btn = document.createElement("button");
    btn.id = "cart-open-btn";
    btn.className = "cart-fab";
    btn.setAttribute("aria-label", "Open cart");
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M5 8h14l-1 13H6L5 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>' +
      '<span class="cart-badge" id="cart-count-badge" hidden>0</span>';
    actions.insertBefore(btn, actions.firstChild);
    renderCartDrawer();
  });

})(window.BF);
