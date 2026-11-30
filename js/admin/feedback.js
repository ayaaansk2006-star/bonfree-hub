/* BONFREE — Customer feedback (admin/feedback.html) */
(function (BF) {
  "use strict";
  var A = BF.admin, esc = BF.esc, table;
  var stars = function (n) { return '<span class="stars-cell" aria-label="' + n + ' of 5">' + "★★★★★".slice(0, n) + '<span style="color:var(--line)">' + "★★★★★".slice(n) + "</span></span>"; };

  async function stats() {
    var el = document.getElementById("fb-stats");
    try {
      var rows = (await A.query(BF.sb.from("feedback").select("rating, status").limit(10000))).data;
      var n = rows.length, sum = 0, dist = [0, 0, 0, 0, 0, 0], unread = 0;
      rows.forEach(function (r) { sum += r.rating; dist[r.rating]++; if (r.status === "new") unread++; });
      el.innerHTML =
        '<div class="stat-card stat-card--sun"><div class="stat-card__label">Average rating</div><div class="stat-card__value">' + (n ? (sum / n).toFixed(1) + " ★" : "—") + '</div><div class="stat-card__sub">' + A.num(n) + " responses</div></div>" +
        '<div class="stat-card"><div class="stat-card__label">Unread</div><div class="stat-card__value">' + A.num(unread) + '</div><div class="stat-card__sub">Status “new”</div></div>' +
        '<div class="stat-card" style="grid-column:span 2"><div class="stat-card__label">Distribution</div>' + [5, 4, 3, 2, 1].map(function (s) {
          return '<div class="hbar" style="margin-top:6px"><span>' + s + ' ★</span><div class="hbar__track"><div class="hbar__fill" style="width:' + (n ? Math.round(100 * dist[s] / n) : 0) + '%"></div></div><span class="hbar__val">' + dist[s] + "</span></div>";
        }).join("") + "</div>";
    } catch (e) { el.innerHTML = '<div class="notice notice--error">' + esc(e.message) + "</div>"; }
  }

  document.addEventListener("DOMContentLoaded", async function () {
    var access = await A.init({ page: "feedback", title: "Customer Feedback", permission: "view_feedback" });
    if (!access) return;
    stats();
    table = new A.DataTable({
      el: document.getElementById("feedback-table"),
      searchPlaceholder: "Search comments",
      filters: [
        { key: "status", label: "Status", options: [{ value: "", label: "All statuses" }, { value: "new", label: "New" }, { value: "reviewed", label: "Reviewed" }, { value: "archived", label: "Archived" }] },
        { key: "rating", label: "Rating", options: [{ value: "", label: "Any rating" }, { value: "5", label: "5 ★" }, { value: "4", label: "4 ★" }, { value: "3", label: "3 ★" }, { value: "2", label: "2 ★" }, { value: "1", label: "1 ★" }] }
      ],
      defaultSort: { key: "created_at", asc: false },
      columns: [
        { key: "created_at", label: "Received", sortable: true, render: function (r) { return A.date(r.created_at, true); } },
        { key: "rating", label: "Rating", sortable: true, render: function (r) { return stars(r.rating); } },
        { key: "comment", label: "Feedback", className: "feedback-text", render: function (r) { return r.comment ? esc(r.comment) : '<span class="muted">No comment</span>'; } },
        { key: "source", label: "From", render: function (r) { return esc({ qr: "Store QR", web: "Website", card: "Card" }[r.source] || r.source); } },
        { key: "status", label: "Status", sortable: true, render: function (r) { return A.badge(r.status) + (r.admin_note ? '<span class="cell-sub">' + esc(r.admin_note) + "</span>" : ""); } },
        { key: "_actions", label: "", render: function (r) {
          return '<span class="actions" style="display:block">' + (r.status !== "reviewed" ? '<button class="btn btn-outline btn-sm" type="button" data-act="reviewed">Mark reviewed</button>' : "") +
            '<button class="btn btn-outline btn-sm" type="button" data-act="note">Note</button>' + (r.status !== "archived" ? '<button class="btn btn-outline btn-sm" type="button" data-act="archived">Archive</button>' : "") + "</span>";
        } }
      ],
      exportName: "bonfree-feedback",
      fetch: async function (p) {
        var q = BF.sb.from("feedback").select("id, created_at, rating, comment, source, status, admin_note", { count: "exact" });
        if (p.search) q = q.ilike("comment", "%" + p.search + "%");
        if (p.filters.status) q = q.eq("status", p.filters.status);
        if (p.filters.rating) q = q.eq("rating", Number(p.filters.rating));
        var res = await A.query(A.applyPaging(q, p, { key: "created_at", asc: false }));
        return { rows: res.data, count: res.count };
      }
    });
    document.getElementById("feedback-table").addEventListener("click", async function (e) {
      var b = e.target.closest("[data-act]");
      if (!b) return;
      var row = table.rows[Number(b.closest("tr").dataset.i)];
      try {
        if (b.dataset.act === "note") {
          var r = await A.confirm({ title: "Internal note", message: "Visible to staff only.", confirmLabel: "Save note", input: { label: "Note", required: false, placeholder: "e.g. Spoke to the team about fitting-room queues" } });
          if (!r) return;
          await A.query(BF.sb.from("feedback").update({ admin_note: r.value || null }).eq("id", row.id));
        } else {
          await A.query(BF.sb.from("feedback").update({ status: b.dataset.act }).eq("id", row.id));
        }
        BF.toast("Feedback updated.", "success");
        table.load(); stats();
      } catch (err) { BF.toast(err.message, "error"); }
    });
  });
})(window.BF);
