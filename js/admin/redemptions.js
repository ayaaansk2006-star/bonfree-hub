/* ==========================================================================
   BONFREE-HUB — Redemptions (admin/redemptions.html)
   Staff verify a voucher in store and complete it. complete_redemption()
   locks the voucher row so it can never be redeemed twice.
   ========================================================================== */
(function (BF) {
  "use strict";
  var A = BF.admin, esc = BF.esc;
  var pendingTable, historyTable;

  async function complete(id, code, name) {
    var res = await A.confirm({
      title: "Complete redemption",
      message: "Redeem voucher " + code + " for " + name + "? Check the customer's identity before confirming. This cannot be undone.",
      confirmLabel: "Redeem voucher",
      input: { label: "Receipt number or note (optional)", required: false }
    });
    if (!res) return false;
    var note = res.value || "";
    var isRef = /^[A-Za-z0-9][A-Za-z0-9/_.-]{0,63}$/.test(note);
    try {
      await A.rpc("complete_redemption", { p_customer_reward_id: id, p_purchase_reference: isRef ? note : null, p_note: isRef ? null : (note || null) });
      BF.toast("Voucher " + code + " redeemed.", "success");
      reloadAll();
      return true;
    } catch (err) { BF.toast(err.message, "error", 7000); return false; }
  }

  function reloadAll() { pendingTable.load(); historyTable.load(); A.refreshPendingBadge(); }

  function renderVoucher(v) {
    var box = document.getElementById("voucher-result");
    if (!v) { box.innerHTML = '<div class="notice notice--warning"><div>No voucher found with that code.</div></div>'; return; }
    var usable = v.effective_status === "unlocked" || v.effective_status === "redemption_requested";
    box.innerHTML =
      '<div class="a-card" style="margin-top:var(--space-4)"><div class="a-card__head"><div><h3 style="margin:0">' + esc(v.reward_title) + '</h3><p class="a-card__sub"><span class="voucher-code">' + esc(v.voucher_code) + "</span></p></div>" + A.badge(v.effective_status) + "</div>" +
      '<dl class="kv"><dt>Customer</dt><dd>' + esc(v.customer_name) + " · " + esc(v.membership_id) + (v.customer_phone ? " · " + esc(v.customer_phone) : "") + "</dd>" +
      "<dt>Issued</dt><dd>" + A.date(v.unlocked_at, true) + "</dd><dt>Expires</dt><dd>" + A.date(v.expires_at, true) + "</dd>" +
      (v.redeemed_at ? "<dt>Redeemed</dt><dd>" + A.date(v.redeemed_at, true) + " by " + esc(v.redeemed_by_name || "—") + "</dd>" : "") + "</dl>" +
      (usable ? '<button type="button" class="btn btn-primary" style="margin-top:var(--space-4)" id="voucher-redeem">Complete redemption</button>' : "") + "</div>";
    var b = document.getElementById("voucher-redeem");
    if (b) b.addEventListener("click", async function () {
      if (await complete(v.id, v.voucher_code, v.customer_name)) box.innerHTML = "";
    });
  }

  document.addEventListener("DOMContentLoaded", async function () {
    var access = await A.init({ page: "redemptions", title: "Redemptions", permission: "process_redemptions" });
    if (!access) return;

    var form = document.getElementById("voucher-form");
    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      var code = form.elements.code.value.trim().toUpperCase();
      if (!/^[A-Z0-9-]{4,20}$/.test(code)) { BF.form.setFieldError(form, "code", "Enter a voucher code like BFH-ABCD-1234."); return; }
      BF.form.setFieldError(form, "code", "");
      var btn = form.querySelector("[type=submit]");
      BF.form.setLoading(btn, true, "Checking");
      try { renderVoucher(await A.rpc("lookup_voucher", { p_code: code })); }
      catch (err) { document.getElementById("voucher-result").innerHTML = '<div class="notice notice--error"><div>' + esc(err.message) + "</div></div>"; }
      finally { BF.form.setLoading(btn, false); }
    });

    pendingTable = new A.DataTable({
      el: document.getElementById("pending-table"),
      noSearch: true, pageSize: 10,
      emptyText: "No pending requests. Customers' redemption requests appear here.",
      columns: [
        { key: "requested_at", label: "Requested", sortable: true, render: function (r) { return '<span class="nowrap">' + A.date(r.requested_at, true) + "</span>"; } },
        { key: "customer_name", label: "Customer", render: function (r) { return '<span class="cell-main">' + esc(r.customer_name) + '</span><span class="cell-sub">' + esc(r.membership_id) + "</span>"; } },
        { key: "reward_title", label: "Reward" },
        { key: "voucher_code", label: "Voucher", render: function (r) { return '<span class="voucher-code">' + esc(r.voucher_code) + "</span>"; } },
        { key: "expires_at", label: "Expires", render: function (r) { return A.date(r.expires_at); } },
        { key: "_actions", label: "", render: function (r) {
          return '<span class="actions" style="display:block"><button class="btn btn-primary btn-sm" type="button" data-complete="' + esc(r.id) + '">Complete</button>' +
            '<button class="btn btn-outline btn-sm" type="button" data-reject="' + esc(r.id) + '">Decline</button></span>';
        } }
      ],
      fetch: async function (p) {
        var q = BF.sb.from("admin_customer_rewards").select("*", { count: "exact" }).eq("effective_status", "redemption_requested");
        var res = await A.query(A.applyPaging(q, p, { key: "requested_at", asc: true }));
        return { rows: res.data, count: res.count };
      }
    });

    document.getElementById("pending-table").addEventListener("click", async function (e) {
      var c = e.target.closest("[data-complete]"), r = e.target.closest("[data-reject]");
      if (!c && !r) return;
      var row = pendingTable.rows[Number(e.target.closest("tr").dataset.i)];
      if (c) return complete(row.id, row.voucher_code, row.customer_name);
      var res = await A.confirm({ title: "Decline request", message: "The voucher goes back to “unlocked” so the customer can use it later.", confirmLabel: "Decline", input: { label: "Reason (optional)", required: false } });
      if (!res) return;
      try { await A.rpc("reject_redemption_request", { p_customer_reward_id: row.id, p_reason: res.value || null }); BF.toast("Request declined.", "success"); reloadAll(); }
      catch (err) { BF.toast(err.message, "error"); }
    });

    historyTable = new A.DataTable({
      el: document.getElementById("history-table"),
      searchPlaceholder: "Search voucher, customer or reward",
      columns: [
        { key: "redeemed_at", label: "Redeemed", sortable: true, render: function (r) { return '<span class="nowrap">' + A.date(r.redeemed_at, true) + "</span>"; } },
        { key: "customer_name", label: "Customer", sortable: true, render: function (r) { return '<span class="cell-main">' + esc(r.customer_name) + '</span><span class="cell-sub">' + esc(r.membership_id) + "</span>"; } },
        { key: "reward_title", label: "Reward", sortable: true },
        { key: "voucher_code", label: "Voucher", render: function (r) { return '<span class="voucher-code">' + esc(r.voucher_code) + "</span>"; } },
        { key: "redeemed_by_name", label: "Staff", sortable: true, render: function (r) { return esc(r.redeemed_by_name || "—"); } }
      ],
      exportName: "bonfree-redemptions",
      exportColumns: [
        { key: "redeemed_at", label: "Redeemed at" }, { key: "customer_name", label: "Customer" }, { key: "membership_id", label: "Membership ID" },
        { key: "reward_title", label: "Reward" }, { key: "voucher_code", label: "Voucher" }, { key: "redeemed_by_name", label: "Staff" }
      ],
      fetch: async function (p) {
        var q = BF.sb.from("admin_customer_rewards").select("*", { count: "exact" }).eq("status", "redeemed");
        if (p.search) q = q.or("voucher_code.ilike.%" + p.search + "%,customer_name.ilike.%" + p.search + "%,reward_title.ilike.%" + p.search + "%");
        var res = await A.query(A.applyPaging(q, p, { key: "redeemed_at", asc: false }));
        return { rows: res.data, count: res.count };
      }
    });
  });
})(window.BF);
