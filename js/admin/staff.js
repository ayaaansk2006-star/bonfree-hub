/* ==========================================================================
   BONFREE-HUB — Staff management (admin/staff.html) — admins only
   Staff accounts are normal Supabase Auth accounts promoted by an admin.
   No passwords are created or stored by this page.
   ========================================================================== */
(function (BF) {
  "use strict";
  var A = BF.admin, esc = BF.esc;
  var table, logTable, me;

  function permsSummary(r) {
    if (r.role === "admin") return '<span class="muted">All permissions</span>';
    var p = r.permissions || [];
    if (!p.length) return '<span class="muted">None</span>';
    return esc(p.map(function (k) { var f = A.PERMISSIONS.filter(function (x) { return x.key === k; })[0]; return f ? f.label : k; }).join(", "));
  }

  function staffForm(r) {
    var isNew = !r;
    r = r || { role: "staff", permissions: ["award_stamps", "process_redemptions", "view_customers"] };
    A.openForm({
      title: isNew ? "Add staff member" : "Edit " + r.full_name, size: "lg",
      fields: [
        isNew
          ? { name: "email", label: "Account email", type: "email", required: true, maxlength: 254, hint: "The person must already have an account (registered on the website, or added in Supabase → Authentication → Users → Add user)." }
          : { name: "_who", type: "html", html: "<p style='margin:0'><strong>" + esc(r.full_name) + "</strong> · " + esc(r.email) + "</p>" },
        { name: "job_title", label: "Job title", value: r.job_title, maxlength: 60, placeholder: "e.g. Store Associate" },
        { name: "role", label: "Role", type: "select", value: r.role, options: [{ value: "staff", label: "Staff (chosen permissions)" }, { value: "admin", label: "Admin (full access)" }] },
        isNew ? { name: "_", type: "html", html: "" } : { name: "is_active", label: "Staff access active", type: "checkbox", value: r.staff_active },
        { name: "permissions", label: "Permissions (staff role)", type: "checkboxes", value: r.permissions, options: A.PERMISSIONS.map(function (p) { return { value: p.key, label: p.label }; }) }
      ],
      validate: function (v) {
        var e = {};
        if (isNew) e.email = BF.validate.email(v.email);
        if (v.role === "staff" && !v.permissions.length) e.permissions = "Choose at least one permission.";
        return e;
      },
      submitLabel: isNew ? "Grant access" : "Save",
      onSubmit: async function (v) {
        var perms = v.role === "admin" ? [] : v.permissions;
        if (isNew) await A.rpc("admin_set_staff", { p_email: v.email.toLowerCase(), p_role: v.role, p_permissions: perms, p_job_title: v.job_title || null });
        else await A.rpc("admin_update_staff", { p_profile_id: r.id, p_role: v.role, p_permissions: perms, p_job_title: v.job_title || null, p_is_active: v.is_active });
        BF.toast(isNew ? "Staff access granted." : "Staff member updated.", "success");
        table.load(); logTable.load();
      }
    });
  }

  document.addEventListener("DOMContentLoaded", async function () {
    var access = await A.init({ page: "staff", title: "Staff Management", permission: "manage_staff" });
    if (!access) return;
    me = access.id;
    document.getElementById("add-staff").addEventListener("click", function () { staffForm(null); });

    table = new A.DataTable({
      el: document.getElementById("staff-table"),
      searchPlaceholder: "Search name or email",
      filters: [{ key: "role", label: "Role", options: [{ value: "", label: "All roles" }, { value: "admin", label: "Admins" }, { value: "staff", label: "Staff" }] }],
      columns: [
        { key: "full_name", label: "Staff member", sortable: true, render: function (r) { return '<span class="cell-main">' + esc(r.full_name) + (r.id === me ? " (you)" : "") + '</span><span class="cell-sub">' + esc(r.email) + "</span>"; } },
        { key: "role", label: "Role", sortable: true, render: function (r) { return A.badge(r.role) + (r.job_title ? '<span class="cell-sub">' + esc(r.job_title) + "</span>" : ""); } },
        { key: "permissions", label: "Permissions", render: permsSummary, csv: function (r) { return (r.permissions || []).join(" "); } },
        { key: "stamps_awarded", label: "Stamps awarded", sortable: true, className: "num" },
        { key: "redemptions_count", label: "Redemptions", sortable: true, className: "num" },
        { key: "last_activity_at", label: "Last activity", sortable: true, render: function (r) { return r.last_activity_at ? A.date(r.last_activity_at, true) : '<span class="muted">—</span>'; } },
        { key: "staff_active", label: "Status", render: function (r) { return A.badge(r.staff_active && r.account_active ? "active" : "inactive"); } },
        { key: "_actions", label: "", render: function (r) {
          if (r.id === me) return "";
          return '<span class="actions" style="display:block"><button class="btn btn-outline btn-sm" type="button" data-act="edit">Edit</button>' +
            '<button class="btn btn-outline btn-sm" type="button" data-act="activity">Activity</button>' +
            '<button class="btn btn-outline btn-sm" type="button" data-act="remove">Remove</button></span>';
        } }
      ],
      exportName: "bonfree-staff",
      fetch: async function (p) {
        var q = BF.sb.from("admin_staff").select("*", { count: "exact" });
        if (p.search) q = q.or("full_name.ilike.%" + p.search + "%,email.ilike.%" + p.search + "%");
        if (p.filters.role) q = q.eq("role", p.filters.role);
        var res = await A.query(A.applyPaging(q, p, { key: "full_name", asc: true }));
        return { rows: res.data, count: res.count };
      }
    });

    document.getElementById("staff-table").addEventListener("click", async function (e) {
      var b = e.target.closest("[data-act]");
      if (!b) return;
      var row = table.rows[Number(b.closest("tr").dataset.i)];
      if (b.dataset.act === "edit") return staffForm(row);
      if (b.dataset.act === "activity") {
        logTable.actor = row.id;
        document.getElementById("log-filter-label").textContent = "Showing activity for " + row.full_name;
        document.getElementById("log-clear").hidden = false;
        logTable.page = 0; logTable.load();
        document.getElementById("activity-log").scrollIntoView({ behavior: "smooth" });
        return;
      }
      if (!(await A.confirm({ title: "Remove staff access", message: "Remove staff access for " + row.full_name + "? Their account becomes a normal customer account. Their past activity stays in the audit log.", danger: true, confirmLabel: "Remove access" }))) return;
      try { await A.rpc("admin_remove_staff", { p_profile_id: row.id }); BF.toast("Staff access removed.", "success"); table.load(); logTable.load(); }
      catch (err) { BF.toast(err.message, "error"); }
    });

    logTable = new A.DataTable({
      el: document.getElementById("log-table"),
      searchPlaceholder: "Search action (e.g. stamps, redemption)",
      columns: [
        { key: "created_at", label: "When", sortable: true, render: function (r) { return '<span class="nowrap">' + A.date(r.created_at, true) + "</span>"; } },
        { key: "actor", label: "Who", render: function (r) { return esc(r.actor ? r.actor.full_name : "System"); }, csv: function (r) { return r.actor ? r.actor.full_name : "System"; } },
        { key: "action", label: "Action", sortable: true, render: function (r) { return '<code style="font-size:.8rem">' + esc(r.action) + "</code>"; } },
        { key: "entity", label: "Record", render: function (r) { return esc(r.entity || "") + '<span class="cell-sub">' + esc((r.entity_id || "").slice(0, 13)) + "</span>"; } },
        { key: "details", label: "Details", render: function (r) {
          var d = r.details || {};
          var keys = Object.keys(d).filter(function (k) { return k !== "new" && k !== "old"; });
          var txt = keys.map(function (k) { return k + ": " + (typeof d[k] === "object" ? JSON.stringify(d[k]) : d[k]); }).join(" · ");
          if (!txt && (d.new || d.old)) txt = ((d.new || d.old).title || (d.new || d.old).name || "") + "";
          return '<span style="font-size:.8rem;color:var(--graphite)">' + esc(txt.slice(0, 160)) + "</span>";
        } }
      ],
      exportName: "bonfree-audit-log",
      fetch: async function (p) {
        var q = BF.sb.from("audit_logs").select("*, actor:profiles(full_name)", { count: "exact" });
        if (p.search) q = q.ilike("action", "%" + p.search.replace(/\s/g, "%") + "%");
        if (logTable && logTable.actor) q = q.eq("actor_id", logTable.actor);
        var res = await A.query(A.applyPaging(q, p, { key: "created_at", asc: false }));
        return { rows: res.data, count: res.count };
      }
    });
    document.getElementById("log-clear").addEventListener("click", function () {
      logTable.actor = null;
      document.getElementById("log-filter-label").textContent = "All activity";
      this.hidden = true;
      logTable.page = 0; logTable.load();
    });
  });
})(window.BF);
