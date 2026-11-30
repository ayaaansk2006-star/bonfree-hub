/* ==========================================================================
   BONFREE-HUB — Customers (admin/customers.html)
   ========================================================================== */
(function (BF) {
  "use strict";
  var A = BF.admin, esc = BF.esc;
  var table;

  async function fetchCustomers(p) {
    var q = BF.sb.from("admin_customers").select("*", { count: "exact" });
    if (p.search) q = q.or("full_name.ilike.%" + p.search + "%,email.ilike.%" + p.search + "%,phone.ilike.%" + p.search + "%,membership_id.ilike.%" + p.search + "%");
    if (p.filters.status === "active") q = q.eq("is_active", true);
    if (p.filters.status === "inactive") q = q.eq("is_active", false);
    if (p.filters.rewards === "open") q = q.gt("open_rewards", 0);
    var res = await A.query(A.applyPaging(q, p, { key: "created_at", asc: false }));
    return { rows: res.data, count: res.count };
  }

  /* ---------- Detail modal ---------- */
  async function openCustomer(row) {
    var m = A.modal({ title: row.full_name, size: "lg", body: '<p class="muted">Loading…</p>' });
    try {
      var res = await Promise.all([
        A.query(BF.sb.from("admin_customers").select("*").eq("id", row.id).single()),
        A.query(BF.sb.from("admin_stamp_transactions").select("*").eq("customer_id", row.id).order("created_at", { ascending: false }).limit(100)),
        A.query(BF.sb.from("purchases").select("*").eq("customer_id", row.id).order("created_at", { ascending: false }).limit(100)),
        A.query(BF.sb.from("admin_customer_rewards").select("*").eq("customer_id", row.id).order("unlocked_at", { ascending: false })),
        A.query(BF.sb.from("loyalty_cards").select("*, programme:loyalty_programmes(name)").eq("customer_id", row.id).order("created_at", { ascending: false }))
      ]);
      render(m, res[0].data, res[1].data, res[2].data, res[3].data, res[4].data);
    } catch (err) {
      m.body.innerHTML = '<div class="notice notice--error"><div>' + esc(err.message) + "</div></div>";
    }
  }

  function render(m, c, txns, purchases, rewards, cards) {
    m.el.querySelector(".a-modal__head h2").textContent = c.full_name;
    var actions = [];
    if (A.can("award_stamps") && c.is_active) actions.push('<a class="btn btn-primary btn-sm" href="scanner.html?member=' + esc(c.membership_id) + '">Award stamps</a>');
    if (A.can("manage_customers")) actions.push('<button class="btn btn-outline btn-sm" type="button" data-act="edit">Edit details</button>');
    if (A.can("manage_customers")) actions.push('<button class="btn btn-outline btn-sm" type="button" data-act="toggle">' + (c.is_active ? "Deactivate" : "Reactivate") + "</button>");
    if (A.can("manage_rewards") && c.is_active) actions.push('<button class="btn btn-outline btn-sm" type="button" data-act="grant">Issue reward</button>');

    var tab = function (rows, cols, empty) {
      return '<div class="dt-wrap"><table class="dt"><thead><tr>' + cols.map(function (c) { return "<th" + (c.num ? ' style="text-align:right"' : "") + ">" + esc(c.label) + "</th>"; }).join("") +
        "</tr></thead><tbody>" + (rows.length ? rows.map(function (r) {
          return "<tr>" + cols.map(function (c) { return "<td" + (c.num ? ' class="num"' : "") + ">" + c.render(r) + "</td>"; }).join("") + "</tr>";
        }).join("") : '<tr><td colspan="' + cols.length + '"><div class="dt-empty">' + esc(empty) + "</div></td></tr>") + "</tbody></table></div>";
    };

    var panels = {
      stamps: tab(txns, [
        { label: "Date", render: function (t) { return A.date(t.created_at, true); } },
        { label: "Receipt", render: function (t) { return esc(t.purchase_reference); } },
        { label: "Amount", num: 1, render: function (t) { return A.money(t.purchase_amount); } },
        { label: "Stamps", num: 1, render: function (t) { return "+" + esc(t.stamps_awarded); } },
        { label: "Staff", render: function (t) { return esc(t.staff_name || "—"); } },
        { label: "Status", render: function (t) { return A.badge(t.status); } }
      ], "No stamp transactions."),
      purchases: tab(purchases, [
        { label: "Date", render: function (p) { return A.date(p.created_at, true); } },
        { label: "Receipt", render: function (p) { return esc(p.purchase_reference); } },
        { label: "Amount", num: 1, render: function (p) { return A.money(p.amount); } },
        { label: "Loyalty", render: function (p) { return A.badge(p.qualified ? "qualified" : "not_qualified"); } }
      ], "No purchases."),
      rewards: tab(rewards, [
        { label: "Reward", render: function (r) { return esc(r.reward_title); } },
        { label: "Voucher", render: function (r) { return '<span class="voucher-code">' + esc(r.voucher_code) + "</span>"; } },
        { label: "Unlocked", render: function (r) { return A.date(r.unlocked_at); } },
        { label: "Expires", render: function (r) { return A.date(r.expires_at); } },
        { label: "Status", render: function (r) { return A.badge(r.effective_status); } },
        { label: "", render: function (r) {
          return A.can("manage_rewards") && ["unlocked", "redemption_requested", "expired"].indexOf(r.status) > -1
            ? '<button class="btn btn-outline btn-sm" type="button" data-cancel-reward="' + esc(r.id) + '">Cancel</button>' : "";
        } }
      ], "No rewards."),
      cards: tab(cards, [
        { label: "Programme", render: function (k) { return esc(k.programme ? k.programme.name : "—"); } },
        { label: "Stamps", render: function (k) { return A.miniProgress(k.stamps_collected, k.stamps_required); } },
        { label: "Status", render: function (k) { return A.badge(k.status === "active" ? "active" : k.status); } },
        { label: "Started", render: function (k) { return A.date(k.created_at); } },
        { label: "Completed", render: function (k) { return A.date(k.completed_at); } }
      ], "No loyalty cards yet.")
    };

    m.body.innerHTML =
      '<div class="page-actions" style="margin-bottom:var(--space-5)"><div>' + A.badge(c.is_active ? "active" : "inactive") + ' <span class="muted" style="margin-left:8px">' + esc(c.membership_id) + "</span></div>" +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' + actions.join("") + "</div></div>" +
      '<div class="stat-grid" style="margin-bottom:var(--space-5)">' +
        '<div class="stat-card stat-card--dark"><div class="stat-card__label">Current card</div><div class="stat-card__value">' + (c.stamps_required ? c.current_stamps + "/" + c.stamps_required : "—") + "</div></div>" +
        '<div class="stat-card"><div class="stat-card__label">Total stamps</div><div class="stat-card__value">' + A.num(c.total_stamps) + "</div></div>" +
        '<div class="stat-card"><div class="stat-card__label">Completed cards</div><div class="stat-card__value">' + A.num(c.completed_cards) + "</div></div>" +
        '<div class="stat-card"><div class="stat-card__label">Purchases</div><div class="stat-card__value">' + A.num(c.purchase_count) + "</div></div>" +
      "</div>" +
      '<dl class="kv">' +
        "<dt>Email</dt><dd>" + esc(c.email) + "</dd><dt>Mobile</dt><dd>" + esc(c.phone || "—") + "</dd>" +
        "<dt>Birthday</dt><dd>" + (c.date_of_birth ? A.date(c.date_of_birth) : "—") + "</dd>" +
        "<dt>Marketing</dt><dd>" + (c.marketing_opt_in ? "Opted in" : "Not opted in") + "</dd>" +
        "<dt>Joined</dt><dd>" + A.date(c.created_at, true) + "</dd><dt>Last stamp</dt><dd>" + (c.last_stamp_at ? A.date(c.last_stamp_at, true) : "Never") + "</dd>" +
      "</dl>" +
      '<div class="sub-tabs" role="tablist">' +
        '<button type="button" data-sub="stamps" aria-selected="true">Stamps</button><button type="button" data-sub="purchases" aria-selected="false">Purchases</button>' +
        '<button type="button" data-sub="rewards" aria-selected="false">Rewards</button><button type="button" data-sub="cards" aria-selected="false">Cards</button></div>' +
      '<div data-sub-panel></div>';

    var sp = m.body.querySelector("[data-sub-panel]");
    sp.innerHTML = panels.stamps;
    m.body.querySelectorAll("[data-sub]").forEach(function (b) {
      b.addEventListener("click", function () {
        m.body.querySelectorAll("[data-sub]").forEach(function (x) { x.setAttribute("aria-selected", String(x === b)); });
        sp.innerHTML = panels[b.dataset.sub];
      });
    });

    m.body.addEventListener("click", async function (e) {
      var act = e.target.closest("[data-act]");
      var cancelBtn = e.target.closest("[data-cancel-reward]");
      if (act && act.dataset.act === "edit") { m.close(); editCustomer(c); }
      if (act && act.dataset.act === "toggle") {
        var ok = await A.confirm({ title: c.is_active ? "Deactivate membership" : "Reactivate membership",
          message: c.is_active ? "Deactivated members cannot collect stamps or redeem rewards. Continue?" : "Reactivate this membership?",
          danger: c.is_active, confirmLabel: c.is_active ? "Deactivate" : "Reactivate" });
        if (!ok) return;
        try {
          await A.rpc("admin_update_customer", { p_customer_id: c.id, p_full_name: c.full_name, p_phone: c.phone, p_date_of_birth: c.date_of_birth, p_is_active: !c.is_active });
          BF.toast("Membership " + (c.is_active ? "deactivated" : "reactivated") + ".", "success");
          m.close(); table.load();
        } catch (err) { BF.toast(err.message, "error"); }
      }
      if (act && act.dataset.act === "grant") { m.close(); grantReward(c); }
      if (cancelBtn) {
        var r = await A.confirm({ title: "Cancel voucher", message: "The customer will no longer be able to use this voucher.", danger: true, confirmLabel: "Cancel voucher", input: { label: "Reason", required: true } });
        if (!r) return;
        try {
          await A.rpc("cancel_customer_reward", { p_customer_reward_id: cancelBtn.dataset.cancelReward, p_reason: r.value });
          BF.toast("Voucher cancelled.", "success");
          m.close(); openCustomer(c);
        } catch (err) { BF.toast(err.message, "error"); }
      }
    });
  }

  function editCustomer(c) {
    A.openForm({
      title: "Edit customer",
      fields: [
        { name: "full_name", label: "Full name", required: true, value: c.full_name, maxlength: 80 },
        { name: "phone", label: "Mobile number", type: "tel", value: c.phone, maxlength: 20 },
        { name: "date_of_birth", label: "Date of birth", type: "date", value: c.date_of_birth },
        { name: "email", label: "Email (managed in Supabase Auth)", value: c.email, readonly: true },
        { name: "is_active", label: "Membership active", type: "checkbox", value: c.is_active }
      ],
      validate: function (v) {
        return {
          full_name: BF.validate.fullName(v.full_name),
          phone: v.phone ? BF.validate.phone(v.phone) : ""
        };
      },
      onSubmit: async function (v) {
        await A.rpc("admin_update_customer", {
          p_customer_id: c.id, p_full_name: v.full_name.replace(/\s+/g, " "), p_phone: v.phone ? BF.validate.normalizePhone(v.phone) : null,
          p_date_of_birth: v.date_of_birth || null, p_is_active: v.is_active
        });
        BF.toast("Customer updated.", "success");
        table.load();
      }
    });
  }

  async function grantReward(c) {
    var rewards;
    try {
      rewards = (await A.query(BF.sb.from("rewards").select("id, title, reward_type").eq("is_active", true).order("title"))).data;
    } catch (err) { BF.toast(err.message, "error"); return; }
    if (!rewards.length) { BF.toast("Create an active reward first (Rewards page).", "warning"); return; }
    A.openForm({
      title: "Issue reward to " + c.full_name, size: "sm",
      fields: [
        { name: "reward_id", label: "Reward", type: "select", required: true, options: [{ value: "", label: "Choose a reward" }].concat(rewards.map(function (r) { return { value: r.id, label: r.title }; })) },
        { name: "note", label: "Reason / note", type: "textarea", maxlength: 300, placeholder: "e.g. Apology for delayed order" }
      ],
      submitLabel: "Issue voucher",
      onSubmit: async function (v) {
        var r = await A.rpc("grant_reward", { p_customer_id: c.id, p_reward_id: v.reward_id, p_note: v.note || null });
        BF.toast("Voucher " + r.voucher_code + " issued.", "success");
      }
    });
  }

  document.addEventListener("DOMContentLoaded", async function () {
    var access = await A.init({ page: "customers", title: "Customers", permission: "view_customers" });
    if (!access) return;

    table = new A.DataTable({
      el: document.getElementById("customers-table"),
      searchPlaceholder: "Search name, email, phone or membership ID",
      filters: [
        { key: "status", label: "Status", options: [{ value: "", label: "All statuses" }, { value: "active", label: "Active" }, { value: "inactive", label: "Deactivated" }] },
        { key: "rewards", label: "Rewards", options: [{ value: "", label: "Any rewards" }, { value: "open", label: "Has unused rewards" }] }
      ],
      defaultSort: { key: "created_at", asc: false },
      columns: [
        { key: "full_name", label: "Member", sortable: true, render: function (r) { return '<span class="cell-main">' + esc(r.full_name) + '</span><span class="cell-sub">' + esc(r.membership_id) + "</span>"; } },
        { key: "email", label: "Contact", render: function (r) { return esc(r.email) + '<span class="cell-sub">' + esc(r.phone || "—") + "</span>"; } },
        { key: "current_stamps", label: "Current card", sortable: true, render: function (r) { return A.miniProgress(r.current_stamps, r.stamps_required); } },
        { key: "total_stamps", label: "Total stamps", sortable: true, className: "num" },
        { key: "purchase_count", label: "Purchases", sortable: true, className: "num" },
        { key: "open_rewards", label: "Open rewards", sortable: true, className: "num" },
        { key: "last_stamp_at", label: "Last visit", sortable: true, render: function (r) { return r.last_stamp_at ? A.date(r.last_stamp_at) : '<span class="muted">Never</span>'; }, csv: function (r) { return r.last_stamp_at || ""; } },
        { key: "is_active", label: "Status", render: function (r) { return A.badge(r.is_active ? "active" : "inactive"); }, csv: function (r) { return r.is_active ? "active" : "inactive"; } },
        { key: "created_at", label: "Joined", sortable: true, render: function (r) { return A.date(r.created_at); } }
      ],
      exportName: "bonfree-customers",
      exportColumns: [
        { key: "membership_id", label: "Membership ID" }, { key: "full_name", label: "Name" }, { key: "email", label: "Email" },
        { key: "phone", label: "Phone" }, { key: "date_of_birth", label: "Date of birth" }, { key: "marketing_opt_in", label: "Marketing opt-in" },
        { key: "current_stamps", label: "Current stamps" }, { key: "total_stamps", label: "Total stamps" }, { key: "completed_cards", label: "Completed cards" },
        { key: "purchase_count", label: "Purchases" }, { key: "open_rewards", label: "Open rewards" }, { key: "last_stamp_at", label: "Last stamp" },
        { key: "is_active", label: "Active" }, { key: "created_at", label: "Joined" }
      ],
      fetch: fetchCustomers,
      onRowClick: openCustomer
    });

    var id = new URLSearchParams(location.search).get("id");
    if (id && /^[0-9a-f-]{36}$/i.test(id)) openCustomer({ id: id, full_name: "Customer" });
  });
})(window.BF);
