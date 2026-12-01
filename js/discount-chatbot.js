/* ==========================================================================
   BONFREE — Discount AI chatbot widget
   Include on card.html (and any customer-facing page).
   Reads rules from localStorage key "bf_discount_rules".
   ========================================================================== */
(function () {
  "use strict";

  var STORAGE_KEY = "bf_discount_rules";

  function loadRules(cb) {
    var def = { enabled: true, currency: "₹", greeting: "Hi! Enter your purchase amount and I'll check if you get a discount 🎉", tiers: [{ min: 500, discount: 10 }, { min: 1000, discount: 20 }] };
    // Try localStorage first
    try {
      var ls = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (ls && ls.tiers && ls.tiers.length) def = ls;
    } catch(e) {}
    // Fetch deployed JSON (works for all customers on all devices)
    fetch("/discount-rules.json?v=" + Date.now())
      .then(function(r){ return r.json(); })
      .then(function(r){ cb(r && r.tiers && r.tiers.length ? r : def); })
      .catch(function(){ cb(def); });
  }

  function getDiscount(tiers, amount) {
    var sorted = tiers.slice().sort(function (a, b) { return b.min - a.min; });
    for (var i = 0; i < sorted.length; i++) {
      if (amount >= sorted[i].min) return sorted[i].discount;
    }
    return 0;
  }

  function init() {
    loadRules(function(rules) { startChat(rules); });
  }

  function startChat(rules) {
    if (!rules || !rules.enabled || !rules.tiers || rules.tiers.length === 0) return;

    var curr = rules.currency || "₹";
    var greeting = rules.greeting || "Hi! Enter your purchase amount and I'll check if you get a discount 🎉";

    /* ---- Inject styles ---- */
    var style = document.createElement("style");
    style.textContent = [
      "#bf-chat-btn{position:fixed;bottom:24px;right:24px;z-index:9999;width:56px;height:56px;border-radius:50%;background:#B12E2A;border:2.5px solid #111;box-shadow:3px 3px 0 #111;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:transform .15s;}",
      "#bf-chat-btn:hover{transform:scale(1.08);}",
      "#bf-chat-btn svg{width:26px;height:26px;fill:none;stroke:#fff;stroke-width:2;}",
      "#bf-chat-win{position:fixed;bottom:92px;right:24px;z-index:9999;width:320px;max-width:calc(100vw - 32px);background:#fff;border:2.5px solid #111;border-radius:12px;box-shadow:4px 4px 0 #111;display:none;flex-direction:column;overflow:hidden;font-family:'Space Grotesk',sans-serif;}",
      "#bf-chat-win.open{display:flex;}",
      "#bf-chat-head{background:#B12E2A;color:#fff;padding:12px 16px;font-weight:700;font-size:0.95rem;display:flex;align-items:center;justify-content:space-between;}",
      "#bf-chat-close{background:none;border:none;color:#fff;font-size:1.3rem;cursor:pointer;line-height:1;padding:0 2px;}",
      "#bf-chat-msgs{padding:14px 14px 8px;display:flex;flex-direction:column;gap:10px;min-height:120px;max-height:260px;overflow-y:auto;}",
      ".bf-msg{max-width:85%;padding:9px 13px;border-radius:10px;font-size:0.88rem;line-height:1.5;}",
      ".bf-msg.bot{background:#f3ead9;border:1.5px solid #ccc;align-self:flex-start;}",
      ".bf-msg.user{background:#B12E2A;color:#fff;border:1.5px solid #111;align-self:flex-end;}",
      "#bf-chat-form{display:flex;border-top:2px solid #111;padding:10px;}",
      "#bf-chat-input{flex:1;border:none;outline:none;font-size:0.9rem;font-family:inherit;padding:4px 8px;}",
      "#bf-chat-send{background:#B12E2A;color:#fff;border:none;border-left:2px solid #111;padding:0 14px;cursor:pointer;font-weight:700;font-size:0.85rem;}",
      "#bf-chat-send:hover{background:#8e1f1c;}",
      ".bf-scan-btn{display:inline-block;margin-top:8px;background:#111;color:#fff;padding:7px 14px;border-radius:6px;font-size:0.82rem;font-weight:700;text-decoration:none;cursor:pointer;border:none;}",
      ".bf-scan-btn:hover{background:#333;}"
    ].join("");
    document.head.appendChild(style);

    /* ---- HTML ---- */
    var btn = document.createElement("button");
    btn.id = "bf-chat-btn";
    btn.setAttribute("aria-label", "Discount chatbot");
    btn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';

    var win = document.createElement("div");
    win.id = "bf-chat-win";
    win.setAttribute("role", "dialog");
    win.setAttribute("aria-label", "Discount chatbot");
    win.innerHTML =
      '<div id="bf-chat-head">💸 Discount Check<button id="bf-chat-close" aria-label="Close">×</button></div>' +
      '<div id="bf-chat-msgs"></div>' +
      '<form id="bf-chat-form" autocomplete="off">' +
        '<input id="bf-chat-input" type="number" min="0" placeholder="Enter amount (' + curr + ')..." required>' +
        '<button type="submit" id="bf-chat-send">Send</button>' +
      '</form>';

    document.body.appendChild(btn);
    document.body.appendChild(win);

    var msgs = document.getElementById("bf-chat-msgs");
    var input = document.getElementById("bf-chat-input");

    function addMsg(text, side) {
      var el = document.createElement("div");
      el.className = "bf-msg " + side;
      el.innerHTML = text;
      msgs.appendChild(el);
      msgs.scrollTop = msgs.scrollHeight;
    }

    function openChat() {
      win.classList.add("open");
      if (msgs.children.length === 0) addMsg(greeting, "bot");
      input.focus();
    }

    btn.addEventListener("click", openChat);
    document.getElementById("bf-chat-close").addEventListener("click", function () {
      win.classList.remove("open");
    });

    document.getElementById("bf-chat-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var raw = parseFloat(input.value);
      if (isNaN(raw) || raw <= 0) return;
      addMsg(curr + raw.toLocaleString(), "user");
      input.value = "";

      var disc = getDiscount(rules.tiers, raw);
      var reply;
      if (disc > 0) {
        var saving = (raw * disc / 100).toFixed(2);
        reply = "🎉 You get a <strong>" + disc + "% discount</strong>!<br>" +
          "Save <strong>" + curr + saving + "</strong> → Pay <strong>" + curr + (raw - saving) + "</strong><br>" +
          '<button class="bf-scan-btn" id="bf-scan-trigger">🧾 Get Discount QR</button>';
      } else {
        var minTier = rules.tiers.slice().sort(function (a, b) { return a.min - b.min; })[0];
        reply = "No discount for " + curr + raw.toLocaleString() + " today.";
        if (minTier) reply += "<br><small>Discounts start from " + curr + minTier.min.toLocaleString() + ".</small>";
      }
      addMsg(reply, "bot");

      /* Wire QR button to open discount calculator with pre-filled amount */
      var scanBtn = document.getElementById("bf-scan-trigger");
      if (scanBtn) {
        scanBtn.addEventListener("click", function () {
          window.location.href = "/discount-calc.html#" + raw;
        });
      }
    });
  }  // end startChat

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
}());
