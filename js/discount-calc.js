(function () {
  var STORAGE_KEY = "bf_discount_rules";
  var DEFAULT_RULES = { enabled: true, currency: "₹", tiers: [{ min: 500, discount: 10 }, { min: 1000, discount: 20 }] };
  var rules = DEFAULT_RULES;

  function getDiscount(tiers, amount) {
    var sorted = tiers.slice().sort(function (a, b) { return b.min - a.min; });
    for (var i = 0; i < sorted.length; i++) {
      if (amount >= sorted[i].min) return sorted[i].discount;
    }
    return 0;
  }

  function esc(s) { return String(s).replace(/[&<>"']/g, function(c){return({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c];}); }

  function applyRules(r) {
    rules = r;
    var el = document.getElementById("currency-prefix");
    if (el) el.textContent = rules.currency || "₹";
  }

  function run() {
    // 1. Try localStorage first
    try {
      var ls = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (ls && ls.tiers && ls.tiers.length) applyRules(ls);
    } catch(e) {}

    // 2. Fetch deployed JSON (all devices)
    fetch("/discount-rules.json?v=" + Date.now())
      .then(function(r){ return r.json(); })
      .then(function(r){ if (r && r.tiers && r.tiers.length) applyRules(r); })
      .catch(function(){});

    document.getElementById("calc-btn").addEventListener("click", function () {
      var raw = parseFloat(document.getElementById("amount-input").value);
      if (!raw || raw <= 0) { document.getElementById("amount-input").focus(); return; }

      var curr = (rules && rules.currency) || "₹";
      var tiers = (rules && rules.tiers) || [];
      var disc = tiers.length ? getDiscount(tiers, raw) : 0;
      var saving = parseFloat((raw * disc / 100).toFixed(2));
      var finalAmt = parseFloat((raw - saving).toFixed(2));
      var ts = Date.now();
      var ref = "BF-" + ts.toString(36).toUpperCase().slice(-6);

      var bd = document.getElementById("breakdown");
      if (disc > 0) {
        bd.innerHTML =
          '<div class="breakdown-row"><span>Original price</span><span>' + curr + raw.toLocaleString() + '</span></div>' +
          '<div class="breakdown-row"><span>Discount <span class="tag">' + disc + '% off</span></span><span style="color:#2a7a2a">− ' + curr + saving.toLocaleString() + '</span></div>' +
          '<div class="breakdown-row total"><span>You pay</span><span class="val">' + curr + finalAmt.toLocaleString() + '</span></div>';
      } else {
        var minTier = tiers.slice().sort(function(a,b){return a.min-b.min;})[0];
        var hint = minTier ? "Discounts start from " + curr + minTier.min.toLocaleString() : "No discount tiers configured.";
        bd.innerHTML = '<div class="no-disc"><p>No discount for ' + curr + raw.toLocaleString() + '</p><small>' + esc(hint) + '</small></div>';
      }

      var payload = JSON.stringify({ ref: ref, amount: raw, disc: disc, saving: saving, final: finalAmt, curr: curr, ts: ts });

      document.getElementById("calc-card").style.display = "none";
      document.getElementById("result-card").style.display = "block";
      window.scrollTo({ top: 0, behavior: "smooth" });

      if (disc > 0) {
        document.getElementById("qr-wrap").style.display = "flex";
        try {
          var qr = qrcode(0, "M");
          qr.addData(payload);
          qr.make();
          var qrBox = document.getElementById("qr-box");
          qrBox.innerHTML = qr.createSvgTag(4, 4);
          var svg = qrBox.querySelector("svg");
          if (svg) svg.style.cssText = "width:200px;height:200px;border-radius:6px;display:block";
        } catch (e) {
          document.getElementById("qr-box").innerHTML = '<p style="color:#999;font-size:0.8rem;padding:8px">QR unavailable</p>';
        }
      } else {
        document.getElementById("qr-wrap").style.display = "none";
      }
    });

    document.getElementById("reset-link").addEventListener("click", function () {
      document.getElementById("amount-input").value = "";
      document.getElementById("result-card").style.display = "none";
      document.getElementById("calc-card").style.display = "block";
      document.getElementById("amount-input").focus();
    });

    document.getElementById("amount-input").addEventListener("keydown", function (e) {
      if (e.key === "Enter") document.getElementById("calc-btn").click();
    });

    // Auto-fill from hash (e.g. #1000 from chatbot)
    var hash = parseFloat(window.location.hash.replace("#", ""));
    if (hash > 0) {
      document.getElementById("amount-input").value = hash;
      document.getElementById("calc-btn").click();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", run);
  } else {
    run();
  }
}());
