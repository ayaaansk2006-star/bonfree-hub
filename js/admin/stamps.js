/* ==========================================================================
   BONFREE-HUB — Stamp transactions (admin/stamps.html)
   Full audit trail of who awarded what, when, for which receipt.
   Admins can reverse a mistaken award (server checks it is safe to do so).
   ========================================================================== */
(function (BF) {
  "use strict";
  var A = BF.admin, esc = BF.esc;
  var table;

  function sinceDays(days) { return new Date(Date.now() - days * 86400000).toISOString(); }

  document.addEventListener("DOMContentLoaded", async function () {
    var access = await A.init({ page: "stamps", title: "Stamp Transactions", permission: ["award_stamps", "view_reports", "view_customers"] });
    if (!access) return;
    var isAdmin = access.role === "admin";

    table = new A.DataTable({
      el: document.getElementById("stamps-table"),
      searchPlaceholder: "Search receipt, customer, membership ID or staff",
      filters: [
        { key: "status", label: "Status", options: [{ value: "", label: "All statuses" }, { value: "completed", label: "Completed" }, { value: "reversed", label: "Reversed" }] },
        { key: "period", label: "Period", options: [{ value: "", label: "All time" }, { value: "1", label: "Today (24h)" }, { value: "7", label: "Last 7 days" }, { value: "30", label: "Last 30 days" }, { value: "90", label: "Last 90 days" }] }
      ],
      columns: [
        { key: "created_at", label: "Date", sortable: true, render: function (r) { return '<span class="nowrap">' + A.date(r.created_at, true) + "</span>"; } },
        { key: "customer_name", label: "Customer", sortable: true, render: function (r) { return '<span class="cell-main">' + esc(r.customer_name) + '</span><span class="cell-sub">' + esc(r.membership_id) + "</span>"; } },
        { key: "purchase_reference", label: "Receipt", sortable: true },
        { key: "purchase_amount", label: "Amount", sortable: true, className: "num", render: function (r) { return A.money(r.purchase_amount); } },
        { key: "stamps_awarded", label: "Stamps", sortable: true, className: "num", render: function (r) { return "+" + esc(r.stamps_awarded); } },
        { key: "staff_name", label: "Awarded by", sortable: true, render: function (r) { return esc(r.staff_name || "—") + (r.campaign_title ? '<span class="cell-sub">Campaign: ' + esc(r.campaign_title) + "</span>" : ""); } },
        { key: "status", label: "Status", render: function (r) {
          return A.badge(r.status) + (r.status === "reversed" ? '<span class="cell-sub">' + esc(r.reversal_reason || "") + "</span>" : "");
        } },
        { key: "_actions", label: "", render: function (r) {
          return isAdmin && r.status === "completed" ? '<span class="actions" style="display:block"><button class="btn btn-outline btn-sm" type="button" data-reverse="' + esc(r.id) + '">Reverse</button></span>' : "";
        } }
      ],
      exportName: "bonfree-stamp-transactions",
      exportColumns: [
        { key: "id", label: "Transaction ID" }, { key: "created_at", label: "Date" }, { key: "customer_name", label: "Customer" },
        { key: "membership_id", label: "Membership ID" }, { key: "purchase_reference", label: "Receipt" }, { key: "purchase_amount", label: "Amount" },
        { key: "stamps_awarded", label: "Stamps" }, { key: "staff_name", label: "Staff" }, { key: "staff_id", label: "Staff ID" },
        { key: "campaign_title", label: "Campaign" }, { key: "status", label: "Status" }, { key: "reversal_reason", label: "Reversal reason" }, { key: "note", label: "Note" }
      ],
      fetch: async function (p) {
        var q = BF.sb.from("admin_stamp_transactions").select("*", { count: "exact" });
        if (p.search) q = q.or("purchase_reference.ilike.%" + p.search + "%,customer_name.ilike.%" + p.search + "%,membership_id.ilike.%" + p.search + "%,staff_name.ilike.%" + p.search + "%");
        if (p.filters.status) q = q.eq("status", p.filters.status);
        if (p.filters.period) q = q.gte("created_at", sinceDays(Number(p.filters.period)));
        var res = await A.query(A.applyPaging(q, p, { key: "created_at", asc: false }));
        return { rows: res.data, count: res.count };
      }
    });

    document.getElementById("stamps-table").addEventListener("click", async function (e) {
      var b = e.target.closest("[data-reverse]");
      if (!b) return;
      var r = await A.confirm({
        title: "Reverse stamp transaction",
        message: "Remove these stamps from the customer's card? Any unused reward unlocked by them will be cancelled. This is recorded in the audit log.",
        danger: true, confirmLabel: "Reverse", input: { label: "Reason", required: true, placeholder: "e.g. Purchase refunded" }
      });
      if (!r) return;
      try {
        await A.rpc("reverse_stamp_transaction", { p_transaction_id: b.dataset.reverse, p_reason: r.value });
        BF.toast("Transaction reversed.", "success");
        table.load();
      } catch (err) { BF.toast(err.message, "error", 7000); }
    });
  });
})(window.BF);
