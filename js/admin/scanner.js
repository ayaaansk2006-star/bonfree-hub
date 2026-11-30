/* ==========================================================================
   BONFREE-HUB — QR scanner & stamp awarding (admin/scanner.html)
   --------------------------------------------------------------------------
   Flow: scan QR (or manual lookup) → customer panel → enter receipt number +
   amount → confirm → server function award_stamps() decides how many stamps,
   enforces duplicate-receipt and cooldown rules, unlocks rewards, and logs
   everything. This page never sends a stamp count.

   Camera access requires HTTPS (or localhost).
   Library: html5-qrcode (https://github.com/mebjas/html5-qrcode)
   ========================================================================== */
(function (BF) {
  "use strict";
  var A = BF.admin, esc = BF.esc;
  var PREFIX = (window.BF_CONFIG && window.BF_CONFIG.QR_PREFIX) || "BONFREEHUB:MEMBER:";

  var scanner = null, scanning = false, busy = false, lastText = "", lastAt = 0;
  var current = null; // selected customer

  /* ---------------- Camera ---------------- */
  async function startCamera() {
    var box = document.getElementById("scan-box");
    var status = document.getElementById("scan-status");
    if (!window.isSecureContext) {
      status.innerHTML = notice("warning", "The camera only works on a secure (https://) connection. Use manual lookup, or open the admin panel over HTTPS.");
      return;
    }
    if (typeof window.Html5Qrcode !== "function") {
      status.innerHTML = notice("error", "Scanner library failed to load. Check your connection and refresh, or use manual lookup.");
      return;
    }
    box.innerHTML = '<div id="qr-reader"></div>';
    scanner = new window.Html5Qrcode("qr-reader", { verbose: false });
    try {
      await scanner.start({ facingMode: "environment" }, { fps: 10, qrbox: function (w, h) { var s = Math.floor(Math.min(w, h) * 0.7); return { width: s, height: s }; } },
        onScan, function () { /* per-frame "no code found" — ignore */ });
      scanning = true;
      status.innerHTML = "";
      toggleButtons();
    } catch (err) {
      scanning = false;
      resetBox();
      var msg = String(err && (err.name || err.message || err));
      status.innerHTML = notice("error", /NotAllowed|Permission/i.test(msg)
        ? "Camera permission was denied. Allow camera access in your browser settings, or use manual lookup."
        : /NotFound|no camera|Requested device not found/i.test(msg)
          ? "No camera was found on this device. Use manual lookup instead."
          : "Could not start the camera (" + esc(msg) + "). Use manual lookup instead.");
      toggleButtons();
    }
  }

  async function stopCamera() {
    if (scanner && scanning) {
      try { await scanner.stop(); } catch (e) { /* already stopped */ }
      try { scanner.clear(); } catch (e) { /* ignore */ }
    }
    scanning = false;
    resetBox();
    toggleButtons();
  }

  function resetBox() {
    document.getElementById("scan-box").innerHTML =
      '<div class="scan-box__idle">' + A.ICON.scanner + "<p>Camera is off.<br>Press <strong>Start camera</strong> and point it at the customer's QR code.</p></div>";
  }

  function toggleButtons() {
    document.getElementById("cam-start").hidden = scanning;
    document.getElementById("cam-stop").hidden = !scanning;
  }

  // Called for every successful decode. Debounced so one code = one lookup.
  function onScan(text) {
    var now = Date.now();
    if (busy || (text === lastText && now - lastAt < 4000)) return;
    lastText = text; lastAt = now;
    if (text.toUpperCase().indexOf(PREFIX) !== 0) {
      document.getElementById("scan-status").innerHTML = notice("warning", "That QR code is not a BONFREE-HUB membership code.");
      return;
    }
    if (navigator.vibrate) navigator.vibrate(60);
    stopCamera();
    lookup(text.slice(PREFIX.length));
  }

  /* ---------------- Lookup ---------------- */
  async function lookup(query) {
    var panel = document.getElementById("customer-panel");
    busy = true;
    panel.innerHTML = '<div class="a-card"><p class="muted">Looking up member…</p></div>';
    try {
      var list = await A.rpc("lookup_customer", { p_query: query });
      if (!list || !list.length) {
        panel.innerHTML = '<div class="a-card">' + notice("warning", "No customer found for “" + esc(query) + "”. Check the membership ID, phone or email.") + "</div>";
      } else if (list.length === 1) {
        showCustomer(list[0]);
      } else {
        panel.innerHTML = '<div class="a-card"><div class="a-card__head"><h2 class="a-card__title">Select customer</h2><span class="muted">' + list.length + ' matches</span></div>' +
          '<div class="dt-wrap"><table class="dt"><tbody>' + list.map(function (c, i) {
            return '<tr><td><span class="cell-main">' + esc(c.full_name) + '</span><span class="cell-sub">' + esc(c.membership_id) + " · " + esc(c.phone || c.email) +
              '</span></td><td class="actions"><button class="btn btn-outline btn-sm" type="button" data-pick="' + i + '">Select</button></td></tr>';
          }).join("") + "</tbody></table></div></div>";
        panel.querySelectorAll("[data-pick]").forEach(function (b) {
          b.addEventListener("click", function () { showCustomer(list[Number(b.dataset.pick)]); });
        });
      }
    } catch (err) {
      panel.innerHTML = '<div class="a-card">' + notice("error", err.message) + "</div>";
    } finally {
      busy = false;
    }
  }

  function showCustomer(c) {
    current = c;
    var panel = document.getElementById("customer-panel");
    var card = c.card || { stamps_collected: 0, stamps_required: c.programme ? c.programme.stamps_required : 10 };
    var stampsHtml = "";
    for (var i = 1; i <= card.stamps_required; i++) stampsHtml += '<span class="' + (i <= card.stamps_collected ? "on" : "") + '"></span>';
    var cooldown = c.cooldown_until && new Date(c.cooldown_until) > new Date() ? new Date(c.cooldown_until) : null;
    var initials = (c.full_name || "?").split(" ").map(function (w) { return w.charAt(0); }).join("").slice(0, 2).toUpperCase();

    var warnings = "";
    if (!c.is_active) warnings += notice("error", "This membership is <strong>deactivated</strong>. Stamps cannot be awarded.");
    if (!c.programme) warnings += notice("warning", "There is no active loyalty programme. Activate one in Loyalty Programmes.");
    if (cooldown) warnings += notice("warning", "Cooldown: stamps were awarded recently. Next award allowed after <strong>" + cooldown.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) + "</strong>.");

    var rewardsHtml = (c.open_rewards || []).length ? c.open_rewards.map(function (r) {
      return '<tr><td><span class="cell-main">' + esc(r.title) + '</span><span class="cell-sub">Expires ' + A.date(r.expires_at) + '</span></td><td><span class="voucher-code">' + esc(r.voucher_code) +
        "</span></td><td>" + A.badge(r.status) + '</td><td class="actions">' +
        (A.can("process_redemptions") ? '<button class="btn btn-primary btn-sm" type="button" data-redeem="' + esc(r.id) + '" data-code="' + esc(r.voucher_code) + '">Redeem</button>' : "") + "</td></tr>";
    }).join("") : '<tr><td><div class="dt-empty" style="padding:var(--space-4)">No unused rewards.</div></td></tr>';

    var canAward = A.can("award_stamps") && c.is_active && c.programme;
    panel.innerHTML =
      '<div class="a-card">' +
        '<div class="customer-hero"><div class="customer-hero__avatar">' + esc(initials) + '</div><div><h3>' + esc(c.full_name) + '</h3><div class="muted">' +
          esc(c.membership_id) + " · " + esc(c.phone || "no phone") + " · " + esc(c.email) + "</div></div></div>" +
        '<div style="display:grid;gap:var(--space-3);margin-top:var(--space-4)">' + warnings + "</div>" +
        '<dl class="kv" style="margin-top:var(--space-4)">' +
          "<dt>Programme</dt><dd>" + esc(c.programme ? c.programme.name : "—") + "</dd>" +
          "<dt>Current card</dt><dd><strong>" + card.stamps_collected + " / " + card.stamps_required + '</strong> stamps<div class="stamp-row">' + stampsHtml + "</div></dd>" +
          "<dt>Total stamps</dt><dd>" + A.num(c.total_stamps) + "</dd>" +
          "<dt>Last stamp</dt><dd>" + (c.last_stamp_at ? A.date(c.last_stamp_at, true) : "Never") + "</dd>" +
          "<dt>Member since</dt><dd>" + A.date(c.created_at) + "</dd>" +
        "</dl>" +
      "</div>" +
      (A.can("award_stamps") ?
      '<div class="a-card"><div class="a-card__head"><div><h2 class="a-card__title">Verify purchase &amp; award stamps</h2><p class="a-card__sub">' +
        (c.programme ? "Minimum qualifying purchase: <strong>" + A.money(c.programme.min_purchase_amount) + "</strong>. The system calculates the stamps." : "") + "</p></div></div>" +
        '<form id="award-form" class="form" novalidate><div class="form-status" hidden></div><div class="form-grid">' +
          '<div class="field"><label for="aw-ref">Receipt / invoice number<span class="req">*</span></label><input id="aw-ref" name="reference" maxlength="64" autocomplete="off" autocapitalize="characters" required placeholder="e.g. INV-10234"><p class="field__hint">Each receipt can earn stamps once only.</p><p class="field__error"></p></div>' +
          '<div class="field"><label for="aw-amount">Purchase amount<span class="req">*</span></label><input id="aw-amount" name="amount" type="number" inputmode="decimal" min="0.01" max="1000000" step="0.01" required><p class="field__error"></p></div>' +
          '<div class="field field--full"><label for="aw-note">Note (optional)</label><input id="aw-note" name="note" maxlength="300"></div>' +
        "</div>" +
        '<button type="submit" class="btn btn-primary btn-block" style="margin-top:var(--space-2)"' + (canAward ? "" : " disabled") + ">Award Stamps</button></form></div>" : "") +
      '<div class="a-card"><div class="a-card__head"><h2 class="a-card__title">Unused rewards</h2></div><div class="dt-wrap"><table class="dt"><tbody>' + rewardsHtml + "</tbody></table></div></div>" +
      '<div style="display:flex;gap:var(--space-3);flex-wrap:wrap"><button type="button" class="btn btn-outline btn-sm" id="next-customer">Next customer</button>' +
        (A.can("view_customers") ? '<a class="btn btn-outline btn-sm" href="customers.html?id=' + esc(c.id) + '">Full customer record</a>' : "") + "</div>";

    var form = document.getElementById("award-form");
    if (form) {
      form.addEventListener("submit", onAward);
      if (canAward) form.elements.reference.focus();
    }
    panel.querySelectorAll("[data-redeem]").forEach(function (b) {
      b.addEventListener("click", function () { redeem(b.dataset.redeem, b.dataset.code); });
    });
    document.getElementById("next-customer").addEventListener("click", reset);
  }

  /* ---------------- Award ---------------- */
  async function onAward(e) {
    e.preventDefault();
    var form = e.target, f = form.elements;
    BF.form.clearStatus(form);
    var ref = f.reference.value.trim().toUpperCase();
    var amount = Number(f.amount.value);
    var rules = {
      reference: function () { return /^[A-Z0-9][A-Z0-9/_.-]{0,63}$/.test(ref) ? "" : "Use letters, numbers and - / _ . only (max 64)."; },
      amount: function () { return f.amount.value && isFinite(amount) && amount > 0 && amount <= 1000000 ? "" : "Enter the purchase amount."; }
    };
    if (!BF.form.validateForm(form, rules)) return;

    var ok = await A.confirm({
      title: "Confirm stamp award",
      message: "Award stamps to " + current.full_name + " (" + current.membership_id + ") for receipt " + ref + " of " + A.money(amount) + "?",
      confirmLabel: "Yes, award stamps"
    });
    if (!ok) return;

    var btn = form.querySelector('[type="submit"]');
    BF.form.setLoading(btn, true, "Awarding");
    busy = true;
    try {
      var r = await A.rpc("award_stamps", { p_customer_id: current.id, p_purchase_reference: ref, p_amount: amount, p_note: f.note.value.trim() || null });
      showResult(r, ref, amount);
    } catch (err) {
      BF.form.showStatus(form, "error", "<div>" + esc(err.message) + "</div>");
      BF.form.setLoading(btn, false);
    } finally {
      busy = false;
    }
  }

  function showResult(r, ref, amount) {
    var panel = document.getElementById("customer-panel");
    var html;
    if (r.status === "not_qualified") {
      html = '<div class="a-card result-box result-box--warn"><div class="result-box__icon">!</div><h3>Purchase recorded — no stamps</h3>' +
        "<p>" + esc(ref) + " (" + A.money(amount) + ") is below the minimum qualifying amount of <strong>" + A.money(r.min_purchase_amount) + "</strong>.</p>";
    } else {
      var unlocked = (r.rewards_unlocked || []).map(function (u) {
        return '<li style="margin:6px 0"><strong>' + esc(u.title) + '</strong> — <span class="voucher-code">' + esc(u.voucher_code) + "</span></li>";
      }).join("");
      html = '<div class="a-card result-box"><div class="result-box__icon">' + BF.icons.check + "</div>" +
        "<h3>+" + esc(r.stamps_awarded) + " stamp" + (r.stamps_awarded === 1 ? "" : "s") + " awarded</h3>" +
        "<p>" + esc(current.full_name) + " now has <strong>" + esc(r.card.stamps_collected) + " / " + esc(r.card.stamps_required) + "</strong> on their " + (r.card.status === "completed" ? "completed" : "current") + " card." +
        (r.campaign ? "<br>Campaign applied: <strong>" + esc(r.campaign) + "</strong>." : "") +
        (r.cards_completed ? "<br><strong>" + r.cards_completed + " card" + (r.cards_completed > 1 ? "s" : "") + " completed!</strong>" : "") + "</p>" +
        (unlocked ? '<div class="notice notice--success" style="text-align:left;margin-top:var(--space-4)"><div><strong>Reward unlocked</strong><ul style="list-style:none;padding:0;margin:6px 0 0">' + unlocked + "</ul></div></div>" : "");
    }
    html += '<div style="display:flex;gap:var(--space-3);justify-content:center;margin-top:var(--space-5);flex-wrap:wrap">' +
      '<button type="button" class="btn btn-primary" id="scan-next">Scan next customer</button>' +
      '<button type="button" class="btn btn-outline" id="same-customer">Back to this customer</button></div>' +
      '<p class="muted" style="font-size:.8rem;margin-top:var(--space-4)">Transaction ID: ' + esc(r.transaction_id || r.purchase_id) + "</p></div>";
    panel.innerHTML = html;
    document.getElementById("scan-next").addEventListener("click", function () { reset(); startCamera(); });
    document.getElementById("same-customer").addEventListener("click", function () { lookup(current.membership_id); });
    BF.toast(r.status === "not_qualified" ? "Purchase recorded (not qualifying)." : "Stamps awarded.", r.status === "not_qualified" ? "warning" : "success");
  }

  /* ---------------- Redeem from scanner ---------------- */
  async function redeem(id, code) {
    var res = await A.confirm({
      title: "Complete redemption",
      message: "Mark voucher " + code + " as redeemed for " + current.full_name + "? This cannot be undone.",
      confirmLabel: "Redeem voucher",
      input: { label: "Receipt number or note (optional)", required: false }
    });
    if (!res) return;
    try {
      var note = res.value || "";
      var isRef = /^[A-Za-z0-9][A-Za-z0-9/_.-]{0,63}$/.test(note);
      await A.rpc("complete_redemption", { p_customer_reward_id: id, p_purchase_reference: isRef ? note : null, p_note: isRef ? null : (note || null) });
      BF.toast("Voucher " + code + " redeemed.", "success");
      A.refreshPendingBadge();
      lookup(current.membership_id);
    } catch (err) {
      BF.toast(err.message, "error", 6000);
    }
  }

  function reset() {
    current = null;
    document.getElementById("customer-panel").innerHTML =
      '<div class="a-card"><div class="empty" style="padding:var(--space-7) var(--space-4)">' + A.ICON.customers + "<p>Scan a membership QR code or search for a customer to begin.</p></div></div>";
    document.getElementById("scan-status").innerHTML = "";
    var q = document.getElementById("manual-query");
    if (q) q.value = "";
  }

  function notice(type, html) {
    return '<div class="notice notice--' + type + '"><div>' + html + "</div></div>";
  }

  document.addEventListener("DOMContentLoaded", async function () {
    var access = await A.init({ page: "scanner", title: "QR Scanner", permission: ["award_stamps", "process_redemptions"] });
    if (!access) return;

    resetBox();
    reset();
    toggleButtons();
    document.getElementById("cam-start").addEventListener("click", startCamera);
    document.getElementById("cam-stop").addEventListener("click", stopCamera);

    var form = document.getElementById("manual-form");
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var q = form.elements.query.value.trim();
      if (q.length < 2) { BF.form.setFieldError(form, "query", "Enter at least 2 characters."); return; }
      BF.form.setFieldError(form, "query", "");
      stopCamera();
      lookup(q);
    });

    var preset = new URLSearchParams(location.search).get("member");
    if (preset) lookup(preset);

    window.addEventListener("pagehide", stopCamera);
  });
})(window.BF);
