/* ==========================================================================
   BONFREE — Discount AI admin (admin/discount-ai.html)
   Saves rules to localStorage key "bf_discount_rules".
   ========================================================================== */
(function (BF) {
  "use strict";
  var A = BF.admin;
  var STORAGE_KEY = "bf_discount_rules";

  function loadRules() {
    try {
      var r = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return (r && r.tiers) ? r : defaultRules();
    } catch (e) { return defaultRules(); }
  }

  function defaultRules() {
    return {
      enabled: false,
      greeting: "Hi! Enter your purchase amount and I'll check if you get a discount 🎉",
      currency: "₹",
      tiers: [
        { min: 500,  discount: 10 },
        { min: 1000, discount: 20 }
      ]
    };
  }

  function saveRules(rules) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rules));
  }

  function getDiscount(tiers, amount) {
    var sorted = tiers.slice().sort(function (a, b) { return b.min - a.min; });
    for (var i = 0; i < sorted.length; i++) {
      if (amount >= sorted[i].min) return sorted[i].discount;
    }
    return 0;
  }

  /* ---- Tier list rendering ---- */
  var tiersList = document.getElementById("tiers-list");

  function renderTiers(tiers) {
    tiersList.innerHTML = "";
    tiers.forEach(function (t, idx) {
      var row = document.createElement("div");
      row.className = "tier-row";
      row.innerHTML =
        '<div class="field"><label>Min amount (' + (document.getElementById("chatbot-currency").value || "₹") + ')</label>' +
        '<input type="number" min="0" class="tier-min" value="' + t.min + '"></div>' +
        '<div class="field"><label>Discount (%)</label>' +
        '<input type="number" min="1" max="100" class="tier-disc" value="' + t.discount + '"></div>' +
        '<button type="button" class="tier-remove" data-idx="' + idx + '">Remove</button>';
      tiersList.appendChild(row);
    });
    tiersList.querySelectorAll(".tier-remove").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var rules = collectForm();
        rules.tiers.splice(parseInt(btn.dataset.idx, 10), 1);
        renderTiers(rules.tiers);
        updatePreview();
      });
    });
    tiersList.querySelectorAll("input").forEach(function (inp) {
      inp.addEventListener("input", updatePreview);
    });
  }

  function collectTiers() {
    var rows = tiersList.querySelectorAll(".tier-row");
    var tiers = [];
    rows.forEach(function (row) {
      var min = parseFloat(row.querySelector(".tier-min").value) || 0;
      var disc = parseFloat(row.querySelector(".tier-disc").value) || 0;
      if (disc > 0) tiers.push({ min: min, discount: disc });
    });
    return tiers;
  }

  function collectForm() {
    return {
      enabled: document.getElementById("chatbot-enabled").checked,
      greeting: document.getElementById("chatbot-greeting").value.trim() ||
        "Hi! Enter your purchase amount and I'll check if you get a discount 🎉",
      currency: document.getElementById("chatbot-currency").value.trim() || "₹",
      tiers: collectTiers()
    };
  }

  function updatePreview() {
    var amount = parseFloat(document.getElementById("preview-amount").value);
    var tiers = collectTiers();
    var out = document.getElementById("preview-result");
    var curr = document.getElementById("chatbot-currency").value.trim() || "₹";
    if (isNaN(amount) || amount <= 0) { out.textContent = "—"; return; }
    var disc = getDiscount(tiers, amount);
    if (disc > 0) {
      var saving = (amount * disc / 100).toFixed(2);
      out.textContent = disc + "% off — save " + curr + saving;
      out.style.color = "var(--red)";
    } else {
      out.textContent = "No discount for " + curr + amount;
      out.style.color = "var(--stone)";
    }
  }

  /* ---- Chatbot toggle label ---- */
  function updateToggleLabel() {
    document.getElementById("chatbot-label").textContent =
      document.getElementById("chatbot-enabled").checked ? "Enabled" : "Disabled";
  }

  document.addEventListener("DOMContentLoaded", async function () {
    var access = await A.init({ page: "discount-ai", title: "Discount AI" });
    if (!access) return;

    var rules = loadRules();

    document.getElementById("chatbot-enabled").checked = rules.enabled;
    document.getElementById("chatbot-greeting").value = rules.greeting;
    document.getElementById("chatbot-currency").value = rules.currency;
    updateToggleLabel();
    renderTiers(rules.tiers);

    document.getElementById("chatbot-enabled").addEventListener("change", updateToggleLabel);
    document.getElementById("preview-amount").addEventListener("input", updatePreview);
    document.getElementById("chatbot-currency").addEventListener("input", function () { renderTiers(collectTiers()); });

    document.getElementById("add-tier").addEventListener("click", function () {
      var tiers = collectTiers();
      tiers.push({ min: 0, discount: 10 });
      renderTiers(tiers);
    });

    document.getElementById("save-btn").addEventListener("click", function () {
      var rules = collectForm();
      saveRules(rules);
      var status = document.getElementById("save-status");
      status.textContent = "Saved ✓";
      status.style.color = "var(--green, #2a7a2a)";
      setTimeout(function () { status.textContent = ""; }, 2500);
    });
  });

}(window.BF));
