/* ==========================================================================
   BONFREE-HUB — Purchase records (admin/purchases.html)
   Every purchase recorded at the till (qualifying or not). Receipt numbers
   are unique, which is what prevents duplicate stamps.
   ========================================================================== */
(function (BF) {
  "use strict";
  var A = BF.admin, esc = BF.esc;

  document.addEventListener("DOMContentLoaded", async function () {
    var access = await A.init({ page: "purchases", title: "Purchase Records", permission: ["award_stamps", "view_reports", "view_customers"] });
    if (!access) return;

    var summary = document.getElementById("purchase-summary");

    var table = new A.DataTable({
      el: document.getElementById("purchases-table"),
      searchPlaceholder: "Search receipt, customer or membership ID",
      filters: [
        { key: "qualified", label: "Qualifying", options: [{ value: "", label: "All purchases" }, { value: "yes", label: "Qualifying" }, { value: "no", label: "Not qualifying" }] },
        { key: "period", label: "Period", options: [{ value: "", label: "All time" }, { value: "1", label: "Today (24h)" }, { value: "7", label: "Last 7 days" }, { value: "30", label: "Last 30 days" }, { value: "90", label: "Last 90 days" }] }
      ],
      columns: [
        { key: "created_at", label: "Date", sortable: true, render: function (r) { return '<span class="nowrap">' + A.date(r.created_at, true) + "</span>"; } },
        { key: "purchase_reference", label: "Receipt", sortable: true },
        { key: "customer_name", label: "Customer", sortable: true, render: function (r) { return '<span class="cell-main">' + esc(r.customer_name) + '</span><span class="cell-sub">' + esc(r.membership_id) + "</span>"; } },
        { key: "amount", label: "Amount", sortable: true, className: "num", render: function (r) { return A.money(r.amount); } },
        { key: "qualified", label: "Loyalty", render: function (r) { return A.badge(r.qualified ? "qualified" : "not_qualified"); } },
        { key: "stamps_awarded", label: "Stamps", className: "num", render: function (r) { return r.stamps_awarded ? "+" + esc(r.stamps_awarded) + (r.stamp_status === "reversed" ? ' <span class="cell-sub">reversed</span>' : "") : "—"; } },
        { key: "staff_name", label: "Recorded by", sortable: true, render: function (r) { return esc(r.staff_name || "—"); } }
      ],
      exportName: "bonfree-purchases",
      exportColumns: [
        { key: "created_at", label: "Date" }, { key: "purchase_reference", label: "Receipt" }, { key: "customer_name", label: "Customer" },
        { key: "membership_id", label: "Membership ID" }, { key: "amount", label: "Amount" }, { key: "qualified", label: "Qualifying" },
        { key: "stamps_awarded", label: "Stamps" }, { key: "stamp_status", label: "Stamp status" }, { key: "staff_name", label: "Recorded by" }
      ],
      fetch: async function (p) {
        var build = function (sel, opts) {
          var q = BF.sb.from("admin_purchases").select(sel, opts);
          if (p.search) q = q.or("purchase_reference.ilike.%" + p.search + "%,customer_name.ilike.%" + p.search + "%,membership_id.ilike.%" + p.search + "%");
          if (p.filters.qualified) q = q.eq("qualified", p.filters.qualified === "yes");
          if (p.filters.period) q = q.gte("created_at", new Date(Date.now() - Number(p.filters.period) * 86400000).toISOString());
          return q;
        };
        var res = await A.query(A.applyPaging(build("*", { count: "exact" }), p, { key: "created_at", asc: false }));
        // Summary for the current filter (up to 5,000 rows)
        build("amount, qualified").limit(5000).then(function (all) {
          if (all.error || !summary) return;
          var total = 0, q = 0;
          all.data.forEach(function (r) { total += Number(r.amount) || 0; if (r.qualified) q++; });
          summary.innerHTML =
            '<div class="stat-card stat-card--dark"><div class="stat-card__label">Purchases</div><div class="stat-card__value">' + A.num(res.count) + "</div></div>" +
            '<div class="stat-card"><div class="stat-card__label">Total value</div><div class="stat-card__value">' + A.money(total) + "</div></div>" +
            '<div class="stat-card"><div class="stat-card__label">Qualifying</div><div class="stat-card__value">' + A.num(q) + "</div></div>" +
            '<div class="stat-card"><div class="stat-card__label">Average purchase</div><div class="stat-card__value">' + A.money(all.data.length ? total / all.data.length : 0) + "</div></div>";
        });
        return { rows: res.data, count: res.count };
      }
    });
    void table;
  });
})(window.BF);
