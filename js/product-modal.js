/* ==========================================================================
   BONFREE — Product Detail Modal (bottom sheet)
   ========================================================================== */
(function () {
  "use strict";

  var SIZES = ["XS", "S", "M", "L", "XL", "XXL"];
  var currentSize = null;
  var currentQty = 1;
  var currentProduct = null;

  function injectStyles() {
    if (document.getElementById("bf-pdm-styles")) return;
    var s = document.createElement("style");
    s.id = "bf-pdm-styles";
    s.textContent = [
      ".pdm-overlay{position:fixed;inset:0;background:rgba(0,0,0,0.5);z-index:1500;opacity:0;pointer-events:none;transition:opacity .25s}",
      ".pdm-overlay.open{opacity:1;pointer-events:auto}",
      ".pdm-sheet{position:fixed;bottom:0;left:0;right:0;max-height:90vh;overflow-y:auto;background:#FBF7F0;border-radius:20px 20px 0 0;border-top:2.5px solid #111;z-index:1501;transform:translateY(100%);transition:transform .3s cubic-bezier(.4,0,.2,1)}",
      ".pdm-sheet.open{transform:translateY(0)}",
      ".pdm-close{position:absolute;top:14px;right:14px;background:#fff;border:2.5px solid #111;border-radius:8px;width:34px;height:34px;cursor:pointer;font-size:1.1rem;display:flex;align-items:center;justify-content:center;box-shadow:3px 3px 0 #111;z-index:2}",
      ".pdm-img{width:100%;height:280px;object-fit:cover;border-radius:20px 20px 0 0;display:block}",
      ".pdm-img-placeholder{width:100%;height:280px;background:#e8e0d4;border-radius:20px 20px 0 0}",
      ".pdm-body{padding:20px 20px 40px}",
      ".pdm-badge{display:inline-block;background:#B12E2A;color:#fff;border-radius:20px;padding:3px 12px;font-size:.75rem;font-weight:800;margin-bottom:8px}",
      ".pdm-cat{font-size:.78rem;font-weight:800;color:#B12E2A;text-transform:uppercase;letter-spacing:.06em;margin-bottom:6px}",
      ".pdm-title{font-family:'Anton',sans-serif;font-size:1.8rem;line-height:1.1;margin-bottom:6px;color:#111}",
      ".pdm-sub{font-size:.9rem;color:#766A62;margin-bottom:12px}",
      ".pdm-price{font-size:1.6rem;font-weight:900;color:#B12E2A;margin-bottom:14px}",
      ".pdm-divider{border:none;border-top:2px solid #e0d9cf;margin:14px 0}",
      ".pdm-label{font-size:.8rem;font-weight:800;text-transform:uppercase;letter-spacing:.06em;margin-bottom:10px;color:#111}",
      ".pdm-sizes{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:18px}",
      ".pdm-size-btn{border:2.5px solid #111;border-radius:10px;padding:9px 16px;font-weight:800;font-size:.9rem;background:#fff;cursor:pointer;font-family:inherit;transition:all .15s}",
      ".pdm-size-btn.active{background:#111;color:#fff}",
      ".pdm-qty-row{display:flex;align-items:center;gap:14px;margin-bottom:20px}",
      ".pdm-qty-btn{width:36px;height:36px;border:2.5px solid #111;border-radius:8px;background:#fff;cursor:pointer;font-size:1.2rem;font-weight:900;display:flex;align-items:center;justify-content:center;box-shadow:3px 3px 0 #111;font-family:inherit}",
      ".pdm-qty-num{font-weight:800;font-size:1.1rem;min-width:24px;text-align:center}",
      ".pdm-btn-cart{display:block;width:100%;padding:14px;background:#B12E2A;color:#fff;border:2.5px solid #111;border-radius:12px;font-weight:900;font-size:1.05rem;text-align:center;cursor:pointer;box-shadow:4px 4px 0 #111;font-family:inherit;margin-bottom:12px;transition:background .15s}",
      ".pdm-btn-cart:hover{background:#7E1D1B}",
      ".pdm-btn-wa{display:block;width:100%;padding:14px;background:#25D366;color:#fff;border:2.5px solid #111;border-radius:12px;font-weight:900;font-size:1.05rem;text-align:center;cursor:pointer;box-shadow:4px 4px 0 #111;font-family:inherit;text-decoration:none;margin-bottom:12px}",
      ".pdm-info-row{display:flex;gap:8px;align-items:center;font-size:.85rem;color:#766A62;margin-bottom:8px}",
      ".pdm-sizes.shake{animation:pdm-shake .4s}",
      "@keyframes pdm-shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-8px)}40%{transform:translateX(8px)}60%{transform:translateX(-6px)}80%{transform:translateX(6px)}}"
    ].join("\n");
    document.head.appendChild(s);
  }

  function openModal(product) {
    currentProduct = product;
    currentSize = null;
    currentQty = 1;

    var esc = (window.BF && BF.esc) ? BF.esc : function (s) {
      return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    };

    var overlay = document.getElementById("pdm-overlay");
    var sheet = document.getElementById("pdm-sheet");
    if (!overlay) return;

    var imgHtml = product.image
      ? '<img class="pdm-img" src="' + esc(product.image) + '" alt="' + esc(product.title) + '">'
      : '<div class="pdm-img-placeholder"></div>';

    var badgeHtml = product.badge ? '<div class="pdm-badge">' + esc(product.badge) + '</div>' : "";
    var catHtml = product.category ? '<div class="pdm-cat">' + esc(product.category) + '</div>' : "";
    var subHtml = product.subtitle ? '<div class="pdm-sub">' + esc(product.subtitle) + '</div>' : "";
    var priceHtml = product.price ? '<div class="pdm-price">₹' + esc(product.price) + '</div>' : "";

    var actionHtml = product.price
      ? '<button class="pdm-btn-cart" id="pdm-add-cart">ADD TO CART</button>'
      : '<a class="pdm-btn-wa" href="https://wa.me/919967600799?text=' + encodeURIComponent("Hi! I'm interested in: " + product.title) + '" target="_blank" rel="noopener">💬 ASK ON WHATSAPP</a>';

    sheet.innerHTML =
      '<button class="pdm-close" id="pdm-close" aria-label="Close">✕</button>' +
      imgHtml +
      '<div class="pdm-body">' +
        badgeHtml + catHtml +
        '<h2 class="pdm-title">' + esc(product.title) + '</h2>' +
        subHtml + priceHtml +
        '<hr class="pdm-divider">' +
        '<div class="pdm-label">SELECT SIZE</div>' +
        '<div class="pdm-sizes" id="pdm-sizes">' +
          SIZES.map(function (s) {
            return '<button class="pdm-size-btn" data-size="' + s + '">' + s + '</button>';
          }).join("") +
        '</div>' +
        '<div class="pdm-label">QUANTITY</div>' +
        '<div class="pdm-qty-row">' +
          '<button class="pdm-qty-btn" id="pdm-qty-minus">−</button>' +
          '<span class="pdm-qty-num" id="pdm-qty-num">1</span>' +
          '<button class="pdm-qty-btn" id="pdm-qty-plus">+</button>' +
        '</div>' +
        actionHtml +
        '<hr class="pdm-divider">' +
        '<div class="pdm-info-row">🚚 Free delivery on orders above ₹999</div>' +
        '<div class="pdm-info-row">🔄 Easy 7-day returns</div>' +
      '</div>';

    overlay.classList.add("open");
    sheet.classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function closeModal() {
    var overlay = document.getElementById("pdm-overlay");
    var sheet = document.getElementById("pdm-sheet");
    if (overlay) overlay.classList.remove("open");
    if (sheet) sheet.classList.remove("open");
    document.body.style.overflow = "";
  }

  function injectDOM() {
    if (document.getElementById("pdm-overlay")) return;
    var overlay = document.createElement("div");
    overlay.className = "pdm-overlay";
    overlay.id = "pdm-overlay";
    document.body.appendChild(overlay);

    var sheet = document.createElement("div");
    sheet.className = "pdm-sheet";
    sheet.id = "pdm-sheet";
    document.body.appendChild(sheet);
  }

  document.addEventListener("DOMContentLoaded", function () {
    injectStyles();
    injectDOM();

    document.addEventListener("click", function (e) {
      // Drop card click -> open modal
      var card = e.target.closest(".drop-card");
      if (card) {
        if (e.target.closest(".btn-add-cart") || e.target.closest(".btn-add-cart--wa")) return;
        var titleEl = card.querySelector("h3");
        var subEl = card.querySelector("p");
        var priceBtn = card.querySelector(".btn-add-cart");
        var waBtn = card.querySelector(".btn-add-cart--wa");
        var imgEl = card.querySelector("img");
        var priceRaw = priceBtn ? priceBtn.dataset.price : null;
        var price = priceRaw ? String(priceRaw).replace(/[₹,\s]/g, "") : null;
        openModal({
          title: titleEl ? titleEl.textContent.trim() : "",
          subtitle: subEl ? subEl.textContent.trim() : "",
          price: price || null,
          image: imgEl ? imgEl.src : "",
          id: (priceBtn && priceBtn.dataset.id) ? priceBtn.dataset.id : (waBtn ? waBtn.href : ""),
          badge: (card.querySelector(".drop-card__badge") || {}).textContent || null,
          category: (card.querySelector(".drop-card__cat") || {}).textContent || null
        });
        return;
      }

      // Close overlay
      if (e.target.id === "pdm-overlay" || e.target.id === "pdm-close") { closeModal(); return; }

      // Size selection
      var sizeBtn = e.target.closest(".pdm-size-btn");
      if (sizeBtn) {
        currentSize = sizeBtn.dataset.size;
        document.querySelectorAll(".pdm-size-btn").forEach(function (b) { b.classList.remove("active"); });
        sizeBtn.classList.add("active");
        return;
      }

      // Qty
      if (e.target.id === "pdm-qty-minus") {
        if (currentQty > 1) { currentQty--; document.getElementById("pdm-qty-num").textContent = currentQty; }
        return;
      }
      if (e.target.id === "pdm-qty-plus") {
        currentQty++;
        document.getElementById("pdm-qty-num").textContent = currentQty;
        return;
      }

      // Add to cart
      if (e.target.id === "pdm-add-cart") {
        if (!currentSize) {
          var sizesEl = document.getElementById("pdm-sizes");
          if (sizesEl) {
            sizesEl.classList.remove("shake");
            void sizesEl.offsetWidth;
            sizesEl.classList.add("shake");
          }
          return;
        }
        var p = currentProduct;
        var btn = document.getElementById("pdm-add-cart");
        for (var q = 0; q < currentQty; q++) {
          BF.cart.add({ id: p.id + "-" + currentSize, title: p.title + " (" + currentSize + ")", price_label: p.price, image_url: p.image });
        }
        btn.textContent = "✓ Added to Cart";
        btn.disabled = true;
        setTimeout(function () { closeModal(); }, 1500);
        return;
      }
    });
  });
})();
