/* ==========================================================================
   BONFREE — Staff management (admin/staff.html) — admins only
   • "Create new login": the Edge Function "staff-admin" creates the Supabase
     Auth account (email + password) and grants staff access in one step.
   • "Existing account": promote an account that already exists.
   • "Password": an admin sets a new password for a staff member.
   Passwords are sent once over HTTPS to the function and never stored here.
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

  function genPassword() {
    var chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    var a = new Uint32Array(12); crypto.getRandomValues(a);
    var p = Array.prototype.map.call(a, function (n) { return chars[n % chars.length]; }).join("");
    return p.slice(0, 4) + "-" + p.slice(4, 8) + "-" + p.slice(8) + (/[0-9]/.test(p) ? "" : "7");
  }
  function pwProblem(v) {
    if (!v || v.length < 8) return "At least 8 characters.";
    if (v.length > 72) return "72 characters or fewer.";
    if (!/[A-Za-z]/.test(v) || !/[0-9]/.test(v)) return "Use letters and numbers.";
    return "";
  }
  async function callFn(body) {
    var res = await BF.sb.functions.invoke("staff-admin", { body: body });
    if (res.error) {
      var msg = res.error.message;
      try { var j = await res.error.context.json(); if (j && j.error) msg = j.error; } catch (e) { /* keep default */ }
      if (/Failed to send|fetch/i.test(msg)) msg = "The staff login service isn't reachable. Make sure the “staff-admin” function is deployed (SETUP.md).";
      throw new Error(msg);
    }
    if (res.data && res.data.error) throw new Error(res.data.error);
    return res.data;
  }
  function showCredentials(email, password, name) {
    var login = new URL("login.html", location.href).href;
    var text = "BONFREE staff login\n" + login + "\nEmail: " + email + "\nPassword: " + password;
    var m = A.modal({
      title: "Login created", size: "sm",
      body: "<p><strong>" + esc(name || email) + "</strong> can sign in now. Share these details privately (they can change the password in Settings → My account):</p>" +
        '<dl class="kv"><dt>Login page</dt><dd>' + esc(login) + "</dd><dt>Email</dt><dd>" + esc(email) + '</dd><dt>Password</dt><dd><span class="voucher-code">' + esc(password) + "</span></dd></dl>" +
        '<p class="small muted" style="margin-top:12px">This password is shown only once.</p>',
      footer: '<button type="button" class="btn btn-outline btn-sm" data-copy>Copy details</button><button type="button" class="btn btn-primary btn-sm" data-done>Done</button>'
    });
    m.el.querySelector("[data-copy]").addEventListener("click", function () {
      (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { BF.toast("Copied.", "success"); }, function () { BF.toast("Copy not available — select the text instead.", "warning"); });
    });
    m.el.querySelector("[data-done]").addEventListener("click", function () { m.close(); });
  }

  function staffForm(r) {
    var isNew = !r;
    r = r || { role: "staff", permissions: ["award_stamps", "process_redemptions", "view_customers"] };
    var fields = [];
    if (isNew) {
      fields.push(
        { name: "mode", label: "How", type: "select", value: "create", full: true, options: [{ value: "create", label: "Create a new login (email + password)" }, { value: "existing", label: "Give access to an existing account" }] },
        { name: "full_name", label: "Full name", maxlength: 80, placeholder: "e.g. Riya Sharma" },
        { name: "email", label: "Email (their username)", type: "email", required: true, maxlength: 254 },
        { name: "password", label: "Password", maxlength: 72, value: genPassword(), hint: "8+ characters with letters and numbers. You'll see it once to share." },
        { name: "_gen", type: "html", html: '<button type="button" class="btn btn-outline btn-sm" data-gen style="margin-top:22px">Generate new password</button>' }
      );
    } else {
      fields.push({ name: "_who", type: "html", html: "<p style='margin:0'><strong>" + esc(r.full_name) + "</strong> · " + esc(r.email) + "</p>" });
    }
    fields.push(
      { name: "job_title", label: "Job title", value: r.job_title, maxlength: 60, placeholder: "e.g. Store Associate" },
      { name: "role", label: "Role", type: "select", value: r.role, options: [{ value: "staff", label: "Staff (chosen permissions)" }, { value: "admin", label: "Admin (full access)" }] },
      isNew ? { name: "_", type: "html", html: "" } : { name: "is_active", label: "Staff access active", type: "checkbox", value: r.staff_active },
      { name: "permissions", label: "Permissions (staff role)", type: "checkboxes", value: r.permissions, options: A.PERMISSIONS.map(function (p) { return { value: p.key, label: p.label }; }) }
    );
    A.openForm({
      title: isNew ? "Add staff member" : "Edit " + r.full_name, size: "lg",
      fields: fields,
      onRender: function (form) {
        if (!isNew) return;
        var sync = function () {
          var create = form.elements.mode.value === "create";
          ["full_name", "password"].forEach(function (n) { form.elements[n].closest(".field").hidden = !create; });
          form.querySelector("[data-gen]").closest(".field").hidden = !create;
          var hint = form.elements.email.closest(".field").querySelector(".field__hint");
          if (!hint) { hint = document.createElement("p"); hint.className = "field__hint"; form.elements.email.closest(".field").appendChild(hint); }
          hint.textContent = create ? "They sign in with this email." : "The account must already exist (e.g. added in Supabase → Authentication).";
        };
        form.elements.mode.addEventListener("change", sync);
        form.querySelector("[data-gen]").addEventListener("click", function () { form.elements.password.value = genPassword(); });
        sync();
      },
      validate: function (v) {
        var e = {};
        if (isNew) {
          e.email = BF.validate.email(v.email);
          if (v.mode === "create") {
            e.full_name = v.full_name && v.full_name.length >= 2 ? "" : "Enter their name.";
            e.password = pwProblem(v.password);
          }
        }
        if (v.role === "staff" && !v.permissions.length) e.permissions = "Choose at least one permission.";
        return e;
      },
      submitLabel: isNew ? "Add staff member" : "Save",
      onSubmit: async function (v) {
        var perms = v.role === "admin" ? [] : v.permissions;
        if (isNew && v.mode === "create") {
          await callFn({ action: "create", email: v.email.toLowerCase(), password: v.password, full_name: v.full_name, role: v.role, permissions: perms, job_title: v.job_title || null });
          table.load(); logTable.load();
          setTimeout(function () { showCredentials(v.email.toLowerCase(), v.password, v.full_name); }, 50);
          return;
        }
        if (isNew) await A.rpc("admin_set_staff", { p_email: v.email.toLowerCase(), p_role: v.role, p_permissions: perms, p_job_title: v.job_title || null });
        else await A.rpc("admin_update_staff", { p_profile_id: r.id, p_role: v.role, p_permissions: perms, p_job_title: v.job_title || null, p_is_active: v.is_active });
        BF.toast(isNew ? "Staff access granted." : "Staff member updated.", "success");
        table.load(); logTable.load();
      }
    });
  }

  function passwordForm(r) {
    A.openForm({
      title: "Set password for " + r.full_name, size: "sm",
      fields: [
        { name: "password", label: "New password", maxlength: 72, value: genPassword(), full: true, hint: "8+ characters with letters and numbers." },
        { name: "_gen", type: "html", html: '<button type="button" class="btn btn-outline btn-sm" data-gen>Generate another</button>' }
      ],
      onRender: function (form) { form.querySelector("[data-gen]").addEventListener("click", function () { form.elements.password.value = genPassword(); }); },
      validate: function (v) { return { password: pwProblem(v.password) }; },
      submitLabel: "Set password",
      onSubmit: async function (v) {
        await callFn({ action: "set_password", profile_id: r.id, password: v.password });
        logTable.load();
        setTimeout(function () { showCredentials(r.email, v.password, r.full_name); }, 50);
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
            '<button class="btn btn-outline btn-sm" type="button" data-act="password">Password</button>' +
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
      if (b.dataset.act === "password") return passwordForm(row);
      if (b.dataset.act === "activity") {
        logTable.actor = row.id;
        document.getElementById("log-filter-label").textContent = "Showing activity for " + row.full_name;
        document.getElementById("log-clear").hidden = false;
        logTable.page = 0; logTable.load();
        document.getElementById("activity-log").scrollIntoView({ behavior: "smooth" });
        return;
      }
      if (!(await A.confirm({ title: "Remove staff access", message: "Remove staff access for " + row.full_name + "? They can no longer sign in to the staff area. Their past activity stays in the audit log.", danger: true, confirmLabel: "Remove access" }))) return;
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
