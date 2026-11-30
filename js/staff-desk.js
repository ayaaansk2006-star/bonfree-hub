/* ==========================================================================
   BONFREE — Staff desk (staff/index.html)
   Scan card QR / search by mobile → verify purchase → award stamps with the
   receipt number → redeem rewards → approve a customer's new phone.
   Every action is validated again by the database (permissions, duplicate
   receipts, cooldown, single-use vouchers) and written to the audit log.
   ========================================================================== */
(function (BF) {
  "use strict";
  var esc = BF.esc;
  var access = null, current = null, scanner = null, scanning = false, lastText = "", lastAt = 0;
  var $ = function (s) { return document.querySelector(s); };
  var can = function (p) { return access && (access.permissions || []).indexOf(p) > -1; };

  async function rpc(name, args) {
    var res = await BF.sb.rpc(name, args || {});
    if (res.error) { var e = new Error(BF.friendlyError(res.error)); e.code = res.error.hint || res.error.code; throw e; }
    return res.data;
  }
  function money(n) { return BF.formatMoney(n).replace(/\.00$/, ""); }
  function ago(iso) {
    var s = (Date.now() - new Date(iso)) / 1000;
    if (s < 60) return "just now"; if (s < 3600) return Math.round(s / 60) + " min ago"; if (s < 86400) return Math.round(s / 3600) + " h ago";
    return BF.formatDate(iso, true);
  }

  /* ---------------- Search & scan ---------------- */
  async function lookup(query, fromScan) {
    var out = $("#results");
    out.innerHTML = '<p class="muted small">Searching…</p>';
    try {
      var list = await rpc("lookup_customer", { p_query: query });
      if (!list.length) {
        var looksPhone = !BF.phone.validate(query);
        out.innerHTML = '<div class="notice notice--warning"><strong>No card found.</strong> ' +
          (looksPhone && can("award_stamps") ? 'Create a new card for this number?<div style="margin-top:10px"><button class="btn btn-primary btn-sm" type="button" id="create-card">Create card for ' + esc(query) + "</button></div>" : "Check the number and try again.") + "</div>";
        var cb = $("#create-card");
        if (cb) cb.addEventListener("click", async function () {
          cb.disabled = true;
          try {
            var r = await rpc("staff_create_customer", { p_phone: query });
            BF.toast(r.status === "created" ? "Card created." : "This number already has a card.", "success");
            out.innerHTML = "";
            select(r.customers[0]);
          } catch (e) { BF.toast(e.message, "error"); cb.disabled = false; }
        });
        return;
      }
      if (list.length === 1) { out.innerHTML = ""; return select(list[0]); }
      out.innerHTML = '<p class="sd-section-title">' + list.length + " cards match — pick one</p>" + list.map(function (c, i) {
        return '<button class="sd-result" type="button" data-i="' + i + '"><span><strong>' + esc(c.masked_phone || c.full_name || c.membership_id) + "</strong><br><small class=\"muted\">" + esc(c.membership_id) + (c.full_name ? " · " + esc(c.full_name) : "") + "</small></span><span class=\"badge\">" +
          (c.card ? c.card.stamps_collected + "/" + c.card.stamps_required : "0") + "</span></button>";
      }).join("");
      out.querySelectorAll("[data-i]").forEach(function (b) { b.addEventListener("click", function () { out.innerHTML = ""; select(list[Number(b.dataset.i)]); }); });
    } catch (e) {
      out.innerHTML = '<div class="notice notice--error">' + esc(e.message) + "</div>";
      if (fromScan) BF.toast(e.message, "error");
    }
  }

  async function startCamera() {
    var box = $("#scan-box");
    if (!window.isSecureContext) return BF.toast("Camera needs https://. Use search instead.", "warning");
    if (typeof window.Html5Qrcode !== "function") return BF.toast("Scanner failed to load. Use search instead.", "error");
    box.innerHTML = '<div id="qr-reader"></div>';
    scanner = new window.Html5Qrcode("qr-reader", { verbose: false });
    try {
      await scanner.start({ facingMode: "environment" }, { fps: 10, qrbox: function (w, h) { var s = Math.floor(Math.min(w, h) * 0.72); return { width: s, height: s }; } }, onScan, function () {});
      scanning = true;
    } catch (err) {
      scanning = false; idleBox();
      var m = String(err && (err.name || err.message || err));
      BF.toast(/NotAllowed|Permission/i.test(m) ? "Camera permission denied — allow it in browser settings." : "Camera could not start. Use search instead.", "error");
    }
    toggleCam();
  }
  async function stopCamera() {
    if (scanner && scanning) { try { await scanner.stop(); } catch (e) {} try { scanner.clear(); } catch (e) {} }
    scanning = false; idleBox(); toggleCam();
  }
  function idleBox() { $("#scan-box").innerHTML = "<div>" + BF.icons.scan + "<p>Camera off<br><small>Tap “Scan QR” and point at the customer's card</small></p></div>"; }
  function toggleCam() { $("#cam-start").hidden = scanning; $("#cam-stop").hidden = !scanning; }
  function onScan(text) {
    var now = Date.now();
    if (text === lastText && now - lastAt < 4000) return;
    lastText = text; lastAt = now;
    if (!/^BONFREEHUB:(CARD|MEMBER):/i.test(text)) {
      if (/\/scan\.html/.test(text)) return BF.toast("That's the store QR. Scan the customer's card QR on their phone.", "warning");
      return BF.toast("Not a BONFREE card QR.", "warning");
    }
    if (navigator.vibrate) navigator.vibrate(60);
    stopCamera();
    lookup(text, true);
  }

  /* ---------------- Customer panel ---------------- */
  function select(c) {
    current = c;
    var need = c.card ? c.card.stamps_required : (c.programme ? c.programme.stamps_required : 10);
    var have = c.card ? c.card.stamps_collected : 0;
    var dots = "";
    for (var i = 1; i <= need; i++) dots += "<i class=\"" + (i <= have ? "on" : "") + "\"></i>";
    var cool = c.cooldown_until && new Date(c.cooldown_until) > new Date();
    var showFull = can("view_customers");
    var pending = c.pending_devices || [];
    var p = $("#customer");
    p.hidden = false;
    $("#placeholder").hidden = true;
    p.innerHTML =
      '<div class="sd-card"><div class="sd-cust-head"><span class="sd-avatar">' + esc((c.phone || "").slice(-2) || "BF") + "</span>" +
        '<div style="flex:1;min-width:0"><h2 id="cust-phone">' + esc(c.masked_phone || "No number") + "</h2>" +
          '<div class="meta">' + esc(c.membership_id) + (c.full_name ? " · " + esc(c.full_name) : "") + " · since " + BF.formatDate(c.created_at) + "</div>" +
          '<div class="sd-badges">' + (c.is_active ? '<span class="badge badge--success">Active</span>' : '<span class="badge badge--danger">Deactivated</span>') +
            (c.verified_at ? '<span class="badge badge--dark">Verified in store</span>' : '<span class="badge badge--warning">Not yet verified</span>') +
            '<span class="badge">' + Number(c.active_devices || 0) + " phone(s)</span>" + (Number(c.completed_cards) ? '<span class="badge">' + c.completed_cards + " cards done</span>" : "") + "</div></div>" +
        (showFull && c.phone ? '<button class="btn btn-outline btn-sm" type="button" id="reveal">Show number</button>' : "") +
        '<button class="btn btn-ghost btn-sm" type="button" id="close-cust">Close</button></div>' +
        '<div class="sd-stamps" aria-label="' + have + " of " + need + ' stamps">' + dots + "</div>" +
        '<p class="small" style="margin:0"><strong>' + have + "/" + need + "</strong> on current card · " + Number(c.total_stamps) + " stamps all-time" +
          (c.programme ? " · " + esc(c.programme.name) + (Number(c.programme.min_purchase_amount) > 0 ? " · min spend " + money(c.programme.min_purchase_amount) : "") : "") + "</p>" +
        (cool ? '<p class="notice notice--warning small" style="margin-top:10px">Stamps were awarded ' + ago(c.last_stamp_at) + ". Next award allowed after " + BF.formatDate(c.cooldown_until, true) + ".</p>" : "") +
      "</div>" +
      (pending.length ? '<div class="sd-card"><h2>New phone waiting</h2>' + pending.map(function (d) {
        return '<form class="sd-pending" data-approve="' + esc(d.id) + '"><p class="small" style="margin:0 0 8px"><strong>' + esc(d.device_label || "Unknown device") + "</strong> · requested " + ago(d.created_at) + "</p>" +
          '<p class="small" style="margin:0 0 8px">Confirm the customer owns this number (e.g. they show it in their phone settings), then enter the 6-digit code from <em>their</em> screen.</p>' +
          '<div class="field"><input class="code-input" name="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="000000" aria-label="6-digit code"></div>' +
          '<label class="check" style="margin:8px 0"><input type="checkbox" name="revoke"><span>Sign out the customer\'s other phones (lost / old phone)</span></label>' +
          '<button class="btn btn-dark btn-block" type="submit">Approve this phone</button><p class="field__error"></p></form>';
      }).join("") + "</div>" : "") +
      '<div class="sd-grid">' +
        (can("award_stamps") ? '<div class="sd-card"><h2>Award stamps</h2>' +
          '<form id="award-form" class="form" novalidate>' +
            '<div class="field"><label for="ref">Invoice / receipt number</label><input id="ref" name="ref" autocomplete="off" autocapitalize="characters" maxlength="64" required placeholder="e.g. INV-20451"><p class="field__error"></p></div>' +
            '<div class="field"><label for="amt">Purchase amount (' + esc(BF.CURRENCY) + ')</label><input id="amt" name="amt" inputmode="decimal" required placeholder="1499"><p class="field__error"></p></div>' +
            '<div class="field"><label for="note">Note (optional)</label><input id="note" name="note" maxlength="300"></div>' +
            '<button class="btn btn-primary btn-lg btn-block" type="submit">' + BF.icons.check + "Verify &amp; award</button>" +
            '<p class="small muted" style="margin:0">The system works out the stamps from the amount. Each receipt can be used once.</p>' +
          '</form><div id="award-result"></div></div>' : "") +
        (can("process_redemptions") ? '<div class="sd-card"><h2>Rewards</h2><div id="rewards">' + rewardsHtml(c) + "</div></div>" : "") +
      "</div>" +
      ((c.recent || []).length ? '<div class="sd-card"><p class="sd-section-title">Recent visits</p><ul class="sd-list">' + c.recent.map(function (t) {
        return "<li><span><strong>" + esc(t.purchase_reference) + "</strong> · " + money(t.purchase_amount) + "<br><small>" + BF.formatDate(t.created_at, true) + "</small></span><span>" + (t.status === "reversed" ? '<span class="badge badge--danger">Reversed</span>' : "+" + t.stamps_awarded) + "</span></li>";
      }).join("") + "</ul></div>" : "");

    $("#close-cust").addEventListener("click", clearCustomer);
    var rv = $("#reveal");
    if (rv) rv.addEventListener("click", function () { var h = $("#cust-phone"); var full = h.textContent === c.phone; h.textContent = full ? c.masked_phone : c.phone; rv.textContent = full ? "Show number" : "Hide number"; });
    p.querySelectorAll("[data-approve]").forEach(function (f) {
      f.addEventListener("submit", async function (e) {
        e.preventDefault();
        var err = f.querySelector(".field__error"); err.textContent = "";
        var code = f.elements.code.value.replace(/\D/g, "");
        if (code.length !== 6) { err.textContent = "Enter the 6-digit code."; return; }
        var b = f.querySelector("button"); BF.form.setLoading(b, true, "Checking");
        try {
          var r = await rpc("staff_approve_device", { p_customer_id: c.id, p_code: code, p_revoke_others: f.elements.revoke.checked });
          if (r.status !== "approved") { err.textContent = r.message; BF.form.setLoading(b, false); return; }
          BF.toast("Phone approved — the card opens on their screen now.", "success");
          refresh();
        } catch (ex) { err.textContent = ex.message; BF.form.setLoading(b, false); }
      });
    });
    var af = $("#award-form");
    if (af) {
      af.elements.ref.addEventListener("input", function () { var s = af.elements.ref.selectionStart; af.elements.ref.value = af.elements.ref.value.toUpperCase(); af.elements.ref.setSelectionRange(s, s); });
      af.addEventListener("submit", award);
      if (!("ontouchstart" in window)) af.elements.ref.focus();
    }
    bindRedeem();
    p.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function rewardsHtml(c) {
    var r = c.open_rewards || [];
    if (!r.length) return '<p class="muted">No rewards ready on this card.</p>';
    return r.map(function (x) {
      return '<div class="sd-reward"><span><strong>' + esc(x.title) + "</strong><small>" + esc(x.voucher_code) + (x.expires_at ? " · expires " + BF.formatDate(x.expires_at) : "") + "</small>" +
        (x.terms ? '<small style="display:block">' + esc(x.terms) + "</small>" : "") + "</span>" +
        '<button class="btn btn-dark btn-sm" type="button" data-redeem="' + esc(x.id) + '" data-title="' + esc(x.title) + '">Redeem</button></div>';
    }).join("");
  }
  function bindRedeem() {
    document.querySelectorAll("[data-redeem]").forEach(function (b) {
      b.addEventListener("click", function () {
        var m = BF.modal('<h2 style="font-size:2rem">Redeem reward?</h2><p><strong>' + esc(b.dataset.title) + "</strong> will be marked as used. This can't be undone.</p>" +
          '<div class="field"><label for="rd-ref">Receipt number (optional)</label><input id="rd-ref" maxlength="64" autocapitalize="characters"></div>' +
          '<p class="field__error" id="rd-err"></p><div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px"><button class="btn btn-primary" type="button" id="rd-go" data-autofocus>Redeem now</button><button class="btn btn-outline" type="button" data-close>Cancel</button></div>');
        m.el.querySelector("#rd-go").addEventListener("click", async function () {
          var go = m.el.querySelector("#rd-go"); BF.form.setLoading(go, true, "Redeeming");
          try {
            var ref = m.el.querySelector("#rd-ref").value.trim().toUpperCase() || null;
            await rpc("complete_redemption", { p_customer_reward_id: b.dataset.redeem, p_purchase_reference: ref, p_note: null });
            m.close();
            BF.toast("Reward redeemed.", "success");
            refresh(); loadRecent();
          } catch (e) { m.el.querySelector("#rd-err").textContent = e.message; BF.form.setLoading(go, false); }
        });
      });
    });
  }

  async function award(e) {
    e.preventDefault();
    var f = e.target, out = $("#award-result");
    var ref = f.elements.ref.value.trim().toUpperCase(), amt = Number(String(f.elements.amt.value).replace(/[, ]/g, ""));
    BF.form.setFieldError(f, "ref", /^[A-Z0-9][A-Z0-9/_.-]{0,63}$/.test(ref) ? "" : "Letters, numbers and - / _ . only.");
    BF.form.setFieldError(f, "amt", isFinite(amt) && amt > 0 ? "" : "Enter the amount paid.");
    if (f.querySelector(".has-error")) return;
    var btn = f.querySelector("[type=submit]"); BF.form.setLoading(btn, true, "Awarding");
    try {
      var r = await rpc("award_stamps", { p_customer_id: current.id, p_purchase_reference: ref, p_amount: amt, p_note: f.elements.note.value.trim() || null });
      if (r.status === "not_qualified") {
        out.innerHTML = '<div class="sd-result-box sd-result-box--warn"><div class="big">0</div><p><strong>Purchase recorded, no stamp.</strong><br>Minimum spend is ' + money(r.min_purchase_amount) + ".</p></div>";
      } else {
        var unlocked = r.rewards_unlocked || [];
        out.innerHTML = '<div class="sd-result-box sd-result-box--ok"><div class="big">+' + r.stamps_awarded + '</div><p><strong>Stamp' + (r.stamps_awarded > 1 ? "s" : "") + " added</strong>" +
          (r.campaign ? " · " + esc(r.campaign) : "") + "<br>Card now " + r.card.stamps_collected + "/" + r.card.stamps_required + (r.cards_completed ? " · card completed!" : "") + "</p>" +
          (unlocked.length ? '<p style="margin:0"><strong>Unlocked:</strong> ' + unlocked.map(function (u) { return esc(u.title) + " (" + esc(u.voucher_code) + ")"; }).join(", ") + "</p>" : "") + "</div>";
        if (navigator.vibrate) navigator.vibrate([40, 40, 80]);
      }
      f.reset();
      BF.form.setLoading(btn, false);
      var keep = out.innerHTML;
      await refresh();
      $("#award-result").innerHTML = keep;
      loadRecent();
    } catch (ex) {
      out.innerHTML = '<div class="sd-result-box sd-result-box--err"><p style="margin:0"><strong>Not awarded.</strong><br>' + esc(ex.message) + "</p></div>";
      BF.form.setLoading(btn, false);
    }
  }

  async function refresh() {
    if (!current) return;
    try {
      var list = await rpc("lookup_customer", { p_query: current.membership_id });
      var c = list.filter(function (x) { return x.id === current.id; })[0];
      if (c) select(c);
    } catch (e) { BF.toast(e.message, "error"); }
  }
  function clearCustomer() {
    current = null;
    $("#customer").hidden = true; $("#customer").innerHTML = "";
    $("#placeholder").hidden = false;
  }

  async function loadRecent() {
    var box = $("#recent");
    var res = await BF.sb.from("admin_stamp_transactions").select("created_at, membership_id, customer_phone, purchase_reference, purchase_amount, stamps_awarded, status, staff_name")
      .order("created_at", { ascending: false }).limit(12);
    if (res.error) { box.innerHTML = '<p class="muted small">' + esc(BF.friendlyError(res.error)) + "</p>"; return; }
    var rows = res.data || [];
    box.innerHTML = rows.length ? '<ul class="sd-list">' + rows.map(function (t) {
      var ph = t.customer_phone ? t.customer_phone.slice(0, -10) + " ••••• •" + t.customer_phone.slice(-4) : t.membership_id;
      return "<li><span><strong>" + esc(ph) + "</strong> · " + esc(t.purchase_reference) + "<br><small>" + ago(t.created_at) + " · " + money(t.purchase_amount) + (t.staff_name ? " · " + esc(t.staff_name) : "") + "</small></span>" +
        "<span>" + (t.status === "reversed" ? '<span class="badge badge--danger">Reversed</span>' : '<strong>+' + t.stamps_awarded + "</strong>") + "</span></li>";
    }).join("") + "</ul>" : '<p class="muted small">No transactions yet today.</p>';
  }

  /* ---------------- Boot ---------------- */
  document.addEventListener("DOMContentLoaded", async function () {
    if (!BF.sb) { document.body.innerHTML = '<p class="notice notice--error" style="margin:20px">Backend not connected.</p>'; return; }
    var user = await BF.getUser();
    if (!user) { location.replace("../admin/login.html?next=staff"); return; }
    var res = await BF.sb.rpc("my_access");
    access = res.data || {};
    if (res.error || !(access.role === "admin" || access.role === "staff") || !access.is_active || !access.staff_active) {
      await BF.sb.auth.signOut(); location.replace("../admin/login.html?denied=1"); return;
    }
    BF.loadSettings();
    $("#who").innerHTML = "<strong>" + esc(access.full_name || access.email || "") + "</strong>" + esc(access.role === "admin" ? "Administrator" : (access.job_title || "Staff"));
    $("#to-admin").hidden = !(access.role === "admin" || (access.permissions || []).some(function (p) { return ["view_reports", "view_customers", "manage_rewards", "manage_content", "view_feedback"].indexOf(p) > -1; }));
    $("#logout").addEventListener("click", function () { BF.signOut("../admin/login.html"); });
    if (!(can("award_stamps") || can("process_redemptions") || can("view_customers"))) {
      $("#desk").innerHTML = '<div class="sd-card"><h2>No till access</h2><p>Ask an administrator to give you “Scan QR &amp; award stamps” or “Process redemptions”.</p></div>';
      return;
    }
    idleBox(); toggleCam();
    $("#cam-start").addEventListener("click", startCamera);
    $("#cam-stop").addEventListener("click", stopCamera);
    $("#search-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var q = $("#q").value.trim();
      if (q.length < 2) return BF.toast("Enter a mobile number, last 4 digits or membership ID.", "warning");
      lookup(q, false);
    });
    $("#refresh-recent").addEventListener("click", loadRecent);
    loadRecent();
  });
})(window.BF);
