/* ==========================================================================
   BONFREE — Rewards (admin/rewards.html)
   Reward definitions + every voucher issued to customers.
   Stamp rewards unlock automatically (inside award_stamps). Birthday and
   manual rewards are issued with server functions.
   ========================================================================== */
(function (BF) {
  "use strict";
  var A = BF.admin, esc = BF.esc;
  var rewardsTable, vouchersTable, programmes = [];

  var TYPES = [
    { value: "percentage_discount", label: "Percentage discount" },
    { value: "fixed_discount", label: "Fixed amount discount" },
    { value: "free_product", label: "Free product" },
    { value: "special_offer", label: "Special member offer" },
    { value: "birthday", label: "Birthday reward" }
  ];
  function typeLabel(t) { var f = TYPES.filter(function (x) { return x.value === t; })[0]; return f ? f.label : t; }
  function valueText(r) {
    if (r.reward_type === "percentage_discount") return Number(r.value) + "% off";
    if (r.reward_type === "fixed_discount") return A.money(r.value) + " off";
    if (r.reward_type === "birthday" && r.value) return Number(r.value) + "% off";
    return r.value ? A.money(r.value) + " value" : "";
  }

  function openReward(r) {
    r = r || {};
    var isNew = !r.id;
    A.openForm({
      title: isNew ? "New reward" : "Edit reward", size: "lg",
      fields: [
        { name: "title", label: "Reward title", required: true, value: r.title, maxlength: 80 },
        { name: "reward_type", label: "Type", type: "select", required: true, value: r.reward_type || "percentage_discount", options: TYPES },
        { name: "description", label: "Description (shown to customers)", type: "textarea", value: r.description, maxlength: 500 },
        { name: "value", label: "Value (% for percentage/birthday, amount for fixed)", type: "number", min: 0, max: 1000000, step: 0.01, value: r.value != null ? r.value : "" },
        { name: "trigger", label: "How is it earned?", type: "select", value: r.programme_id ? "stamps" : "manual", options: [
            { value: "stamps", label: "Automatically at a stamp count" }, { value: "manual", label: "Issued manually / birthday" }] },
        { name: "programme_id", label: "Loyalty programme", type: "select", value: r.programme_id || (programmes.filter(function (p) { return p.is_active; })[0] || {}).id || "",
          options: [{ value: "", label: "— none —" }].concat(programmes.map(function (p) { return { value: p.id, label: p.name + " (" + p.stamps_required + " stamps)" + (p.is_active ? " · active" : "") }; })) },
        { name: "required_stamps", label: "Stamps required to unlock", type: "number", min: 1, max: 30, step: 1, integer: true, value: r.required_stamps || "" },
        { name: "terms", label: "Conditions shown to the customer (optional)", type: "textarea", value: r.terms, maxlength: 300, placeholder: "e.g. Full-price items only. One per visit." },
        { name: "validity_days", label: "Voucher valid for (days after unlock)", type: "number", required: true, min: 1, max: 3650, step: 1, integer: true, value: r.validity_days || 60 },
        { name: "redemption_limit", label: "Total redemption limit (optional)", type: "number", min: 1, max: 1000000, step: 1, integer: true, value: r.redemption_limit || "", hint: "Maximum vouchers issued in total. Empty = unlimited. Each customer gets a reward at most once per card / birthday / grant." },
        { name: "valid_from", label: "Available from (optional)", type: "datetime-local", value: A.toLocalInput(r.valid_from) },
        { name: "valid_until", label: "Available until (optional)", type: "datetime-local", value: A.toLocalInput(r.valid_until) },
        { name: "is_active", label: "Active", type: "checkbox", value: isNew ? true : r.is_active }
      ],
      validate: function (v) {
        var e = {};
        if (v.reward_type === "percentage_discount" && !(Number(v.value) > 0 && Number(v.value) <= 100)) e.value = "Enter a percentage between 1 and 100.";
        if (v.reward_type === "fixed_discount" && !(Number(v.value) > 0)) e.value = "Enter the discount amount.";
        if (v.trigger === "stamps") {
          if (v.reward_type === "birthday") e.trigger = "Birthday rewards are issued by date — choose “Issued manually / birthday”.";
          if (!v.programme_id) e.programme_id = "Choose the programme.";
          var prog = programmes.filter(function (p) { return p.id === v.programme_id; })[0];
          if (!v.required_stamps) e.required_stamps = "Enter the stamp count.";
          else if (prog && Number(v.required_stamps) > prog.stamps_required) e.required_stamps = "Can't exceed the card size (" + prog.stamps_required + ").";
        }
        if (v.valid_from && v.valid_until && new Date(v.valid_until) <= new Date(v.valid_from)) e.valid_until = "Must be after the start date.";
        return e;
      },
      onSubmit: async function (v) {
        var stamps = v.trigger === "stamps";
        var row = {
          title: v.title, reward_type: v.reward_type, description: v.description || null, terms: v.terms || null,
          value: v.value === "" ? null : Number(v.value),
          programme_id: stamps ? v.programme_id : null,
          required_stamps: stamps ? Number(v.required_stamps) : null,
          validity_days: Number(v.validity_days),
          redemption_limit: v.redemption_limit === "" ? null : Number(v.redemption_limit),
          valid_from: A.fromLocalInput(v.valid_from), valid_until: A.fromLocalInput(v.valid_until),
          is_active: v.is_active
        };
        if (isNew) await A.query(BF.sb.from("rewards").insert(row));
        else await A.query(BF.sb.from("rewards").update(row).eq("id", r.id));
        BF.toast("Reward saved.", "success");
        rewardsTable.load();
      }
    });
  }

  async function issueBirthday() {
    var list = (await A.query(BF.sb.from("rewards").select("id, title").eq("reward_type", "birthday").eq("is_active", true))).data;
    if (!list.length) { BF.toast("Create an active Birthday reward first.", "warning"); return; }
    A.openForm({
      title: "Issue birthday rewards", size: "sm",
      fields: [
        { name: "_", type: "html", html: '<p class="muted" style="margin:0">Issues the reward to every active member whose birthday is in <strong>' +
            new Date().toLocaleDateString(undefined, { month: "long" }) + "</strong>. Safe to run more than once — each member receives it at most once per year.</p>" },
        { name: "reward_id", label: "Birthday reward", type: "select", required: true, options: list.map(function (r) { return { value: r.id, label: r.title }; }) }
      ],
      submitLabel: "Issue now",
      onSubmit: async function (v) {
        var res = await A.rpc("issue_birthday_rewards", { p_reward_id: v.reward_id });
        BF.toast(res.issued + " birthday voucher" + (res.issued === 1 ? "" : "s") + " issued.", "success");
        vouchersTable.load();
      }
    });
  }

  document.addEventListener("DOMContentLoaded", async function () {
    var access = await A.init({ page: "rewards", title: "Rewards", permission: "manage_rewards" });
    if (!access) return;
    try { programmes = (await A.query(BF.sb.from("loyalty_programmes").select("id, name, stamps_required, is_active").order("created_at", { ascending: false }))).data; }
    catch (err) { BF.toast(err.message, "error"); }

    document.getElementById("new-reward").addEventListener("click", function () { openReward(); });
    document.getElementById("issue-birthday").addEventListener("click", issueBirthday);

    rewardsTable = new A.DataTable({
      el: document.getElementById("rewards-table"),
      searchPlaceholder: "Search rewards",
      filters: [
        { key: "status", label: "Status", options: [{ value: "", label: "All" }, { value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] },
        { key: "type", label: "Type", options: [{ value: "", label: "All types" }].concat(TYPES) }
      ],
      columns: [
        { key: "title", label: "Reward", sortable: true, render: function (r) { return '<span class="cell-main">' + esc(r.title) + '</span><span class="cell-sub">' + esc(r.description || "") + "</span>"; } },
        { key: "reward_type", label: "Type", sortable: true, render: function (r) { return esc(typeLabel(r.reward_type)) + '<span class="cell-sub">' + esc(valueText(r)) + "</span>"; } },
        { key: "required_stamps", label: "Earned by", sortable: true, render: function (r) {
          return r.programme_id ? esc(r.required_stamps) + " stamps<span class='cell-sub'>" + esc(r.programme ? r.programme.name : "") + "</span>" : (r.reward_type === "birthday" ? "Birthday month" : "Manual issue");
        } },
        { key: "validity_days", label: "Voucher validity", sortable: true, render: function (r) { return r.validity_days + " days"; } },
        { key: "redemption_limit", label: "Issued / limit", className: "num", render: function (r) {
          var issued = r.issued && r.issued[0] ? r.issued[0].count : 0;
          return A.num(issued) + " / " + (r.redemption_limit ? A.num(r.redemption_limit) : "∞");
        } },
        { key: "is_active", label: "Status", render: function (r) { return A.badge(A.windowStatus(r.is_active, r.valid_from, r.valid_until)); } },
        { key: "_actions", label: "", render: function (r) {
          return '<span class="actions" style="display:block"><button class="btn btn-outline btn-sm" type="button" data-act="edit">Edit</button>' +
            '<button class="btn btn-outline btn-sm" type="button" data-act="toggle">' + (r.is_active ? "Deactivate" : "Activate") + "</button></span>";
        } }
      ],
      fetch: async function (p) {
        var q = BF.sb.from("rewards").select("*, programme:loyalty_programmes(name), issued:customer_rewards(count)", { count: "exact" });
        if (p.search) q = q.ilike("title", "%" + p.search + "%");
        if (p.filters.status) q = q.eq("is_active", p.filters.status === "active");
        if (p.filters.type) q = q.eq("reward_type", p.filters.type);
        var res = await A.query(A.applyPaging(q, p, { key: "created_at", asc: false }));
        return { rows: res.data, count: res.count };
      }
    });

    document.getElementById("rewards-table").addEventListener("click", async function (e) {
      var b = e.target.closest("[data-act]");
      if (!b) return;
      var row = rewardsTable.rows[Number(b.closest("tr").dataset.i)];
      if (b.dataset.act === "edit") return openReward(row);
      try {
        await A.query(BF.sb.from("rewards").update({ is_active: !row.is_active }).eq("id", row.id));
        BF.toast("Reward " + (row.is_active ? "deactivated" : "activated") + ".", "success");
        rewardsTable.load();
      } catch (err) { BF.toast(err.message, "error"); }
    });

    vouchersTable = new A.DataTable({
      el: document.getElementById("vouchers-table"),
      searchPlaceholder: "Search voucher code, customer or reward",
      filters: [{ key: "status", label: "Status", options: [
        { value: "", label: "All statuses" }, { value: "unlocked", label: "Unlocked" }, { value: "redemption_requested", label: "Requested" },
        { value: "redeemed", label: "Redeemed" }, { value: "expired", label: "Expired" }, { value: "cancelled", label: "Cancelled" }] }],
      columns: [
        { key: "voucher_code", label: "Voucher", sortable: true, render: function (r) { return '<span class="voucher-code">' + esc(r.voucher_code) + "</span>"; } },
        { key: "reward_title", label: "Reward", sortable: true },
        { key: "customer_name", label: "Customer", sortable: true, render: function (r) { return '<span class="cell-main">' + esc(A.who(r)) + '</span><span class="cell-sub">' + esc(r.membership_id) + "</span>"; } },
        { key: "unlocked_at", label: "Issued", sortable: true, render: function (r) { return A.date(r.unlocked_at); } },
        { key: "expires_at", label: "Expires", sortable: true, render: function (r) { return A.date(r.expires_at); } },
        { key: "effective_status", label: "Status", render: function (r) { return A.badge(r.effective_status); } },
        { key: "_actions", label: "", render: function (r) {
          return ["unlocked", "redemption_requested", "expired"].indexOf(r.status) > -1
            ? '<span class="actions" style="display:block"><button class="btn btn-outline btn-sm" type="button" data-cancel="' + esc(r.id) + '">Cancel</button></span>' : "";
        } }
      ],
      exportName: "bonfree-vouchers",
      exportColumns: [
        { key: "voucher_code", label: "Voucher" }, { key: "reward_title", label: "Reward" }, { key: "customer_name", label: "Customer" },
        { key: "membership_id", label: "Membership ID" }, { key: "unlocked_at", label: "Issued" }, { key: "expires_at", label: "Expires" },
        { key: "effective_status", label: "Status" }, { key: "redeemed_at", label: "Redeemed at" }, { key: "redeemed_by_name", label: "Redeemed by" }, { key: "note", label: "Note" }
      ],
      fetch: async function (p) {
        var q = BF.sb.from("admin_customer_rewards").select("*", { count: "exact" });
        if (p.search) q = q.or("voucher_code.ilike.%" + p.search + "%,customer_name.ilike.%" + p.search + "%,reward_title.ilike.%" + p.search + "%,membership_id.ilike.%" + p.search + "%");
        if (p.filters.status) q = q.eq("effective_status", p.filters.status);
        var res = await A.query(A.applyPaging(q, p, { key: "unlocked_at", asc: false }));
        return { rows: res.data, count: res.count };
      }
    });

    document.getElementById("vouchers-table").addEventListener("click", async function (e) {
      var b = e.target.closest("[data-cancel]");
      if (!b) return;
      var r = await A.confirm({ title: "Cancel voucher", message: "The customer will no longer be able to use this voucher.", danger: true, confirmLabel: "Cancel voucher", input: { label: "Reason", required: true } });
      if (!r) return;
      try {
        await A.rpc("cancel_customer_reward", { p_customer_reward_id: b.dataset.cancel, p_reason: r.value });
        BF.toast("Voucher cancelled.", "success");
        vouchersTable.load();
      } catch (err) { BF.toast(err.message, "error"); }
    });
  });
})(window.BF);
