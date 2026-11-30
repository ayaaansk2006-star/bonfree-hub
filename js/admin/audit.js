/* BONFREE — Audit log (admin/audit.html). Admins only (RLS + permission). */
(function (BF) {
  "use strict";
  var A = BF.admin, esc = BF.esc;
  var LABELS = {
    "stamps.awarded": "Stamps awarded", "stamps.reversed": "Stamps reversed", "redemption.completed": "Reward redeemed",
    "card.created": "Card created (customer)", "card.created_by_staff": "Card created (staff)", "card.qr_rotated": "Customer renewed QR",
    "device.approved": "Phone approved", "device.revoked": "Phone signed out", "customer.updated": "Customer edited",
    "staff.set": "Staff added", "staff.updated": "Staff changed", "staff.removed": "Staff removed", "reward.granted": "Reward issued manually",
    "reward.cancelled": "Voucher cancelled", "purchase.not_qualified": "Purchase below minimum"
  };
  function summary(d) {
    if (!d) return "";
    var keys = ["reference", "amount", "stamps", "voucher", "reason", "role", "email", "membership_id", "source", "revoked_other_devices"];
    var parts = keys.filter(function (k) { return d[k] != null && d[k] !== ""; }).map(function (k) { return k.replace(/_/g, " ") + ": " + (typeof d[k] === "object" ? JSON.stringify(d[k]) : d[k]); });
    return parts.join(" · ");
  }
  document.addEventListener("DOMContentLoaded", async function () {
    var access = await A.init({ page: "audit", title: "Audit Log", permission: "manage_staff" });
    if (!access) return;
    new A.DataTable({
      el: document.getElementById("audit-table"),
      searchPlaceholder: "Search action or record ID",
      pageSize: 25,
      filters: [{ key: "area", label: "Area", options: [{ value: "", label: "Everything" }, { value: "stamps.", label: "Stamps" }, { value: "redemption.", label: "Redemptions" }, { value: "card.", label: "Cards" }, { value: "device.", label: "Phones" }, { value: "staff.", label: "Staff" }, { value: "customer.", label: "Customers" }, { value: "reward", label: "Rewards" }, { value: "app_settings", label: "Settings" }, { value: "campaigns", label: "Offers" }, { value: "catalog_items", label: "Website content" }] }],
      defaultSort: { key: "created_at", asc: false },
      columns: [
        { key: "created_at", label: "When", sortable: true, render: function (r) { return A.date(r.created_at, true); } },
        { key: "actor", label: "Who", render: function (r) { return r.actor ? esc(r.actor.full_name || r.actor.email) : '<span class="muted">Customer / system</span>'; }, csv: function (r) { return r.actor ? (r.actor.full_name || r.actor.email) : "Customer / system"; } },
        { key: "action", label: "Action", sortable: true, render: function (r) { return '<span class="cell-main">' + esc(LABELS[r.action] || r.action) + '</span><span class="cell-sub">' + esc(r.action) + "</span>"; } },
        { key: "details", label: "Details", className: "feedback-text", render: function (r) { return '<span class="small">' + esc(summary(r.details)) + "</span>"; }, csv: function (r) { return JSON.stringify(r.details); } },
        { key: "entity_id", label: "Record", render: function (r) { return '<span class="cell-sub">' + esc(r.entity || "") + " " + esc((r.entity_id || "").slice(0, 8)) + "</span>"; } }
      ],
      exportName: "bonfree-audit-log",
      fetch: async function (p) {
        var q = BF.sb.from("audit_logs").select("id, created_at, action, entity, entity_id, details, actor:profiles(full_name, email)", { count: "exact" });
        if (p.search) q = q.or("action.ilike.%" + p.search + "%,entity_id.ilike.%" + p.search + "%");
        if (p.filters.area) q = q.ilike("action", p.filters.area + "%");
        var res = await A.query(A.applyPaging(q, p, { key: "created_at", asc: false }));
        return { rows: res.data, count: res.count };
      }
    });
  });
})(window.BF);
