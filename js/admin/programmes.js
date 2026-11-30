/* ==========================================================================
   BONFREE-HUB — Loyalty programmes (admin/loyalty.html)
   Only ONE programme can be active at a time (enforced by a unique index).
   Cards store their own stamps_required, so editing a programme never breaks
   cards customers are already collecting on.
   ========================================================================== */
(function (BF) {
  "use strict";
  var A = BF.admin, esc = BF.esc;
  var table;

  function ruleText(p) {
    var r = p.amount_per_stamp ? "1 stamp per " + A.money(p.amount_per_stamp) : p.stamps_per_purchase + " stamp" + (p.stamps_per_purchase > 1 ? "s" : "") + " per purchase";
    return r + '<span class="cell-sub">Min. ' + A.money(p.min_purchase_amount) + " · max " + p.max_stamps_per_transaction + "/transaction</span>";
  }

  function openProgramme(p) {
    p = p || {};
    var isNew = !p.id;
    A.openForm({
      title: isNew ? "New loyalty programme" : "Edit programme", size: "lg",
      fields: [
        { name: "name", label: "Programme name", required: true, value: p.name, maxlength: 80, placeholder: "e.g. Signature Club" },
        { name: "stamps_required", label: "Stamps to complete a card", type: "number", required: true, min: 2, max: 30, step: 1, integer: true, value: p.stamps_required || 10, hint: isNew ? "" : "Changes apply to NEW cards; existing cards keep their size." },
        { name: "description", label: "Description (shown to customers)", type: "textarea", value: p.description, maxlength: 500 },
        { name: "reward_description", label: "Card-complete reward (short text)", value: p.reward_description, maxlength: 200, full: true, placeholder: "e.g. 15% off your next full-price purchase" },
        { name: "min_purchase_amount", label: "Minimum qualifying purchase", type: "number", required: true, min: 0, max: 1000000, step: 0.01, value: p.min_purchase_amount != null ? p.min_purchase_amount : 0 },
        { name: "rule", label: "Stamp rule", type: "select", value: p.amount_per_stamp ? "amount" : "purchase", options: [
            { value: "purchase", label: "Fixed stamps per qualifying purchase" }, { value: "amount", label: "1 stamp per amount spent" }] },
        { name: "stamps_per_purchase", label: "Stamps per purchase", type: "number", min: 1, max: 10, step: 1, integer: true, value: p.stamps_per_purchase || 1 },
        { name: "amount_per_stamp", label: "Amount per stamp", type: "number", min: 0.01, max: 1000000, step: 0.01, value: p.amount_per_stamp || "", hint: "Used with “1 stamp per amount spent”." },
        { name: "max_stamps_per_transaction", label: "Max stamps per transaction", type: "number", required: true, min: 1, max: 30, step: 1, integer: true, value: p.max_stamps_per_transaction || 3 },
        { name: "cooldown_minutes", label: "Cooldown between awards (minutes)", type: "number", required: true, min: 0, max: 10080, step: 1, integer: true, value: p.cooldown_minutes != null ? p.cooldown_minutes : 30, hint: "Blocks repeated scans for the same customer. 0 = no cooldown." },
        { name: "min_membership_days", label: "Eligible after (days of membership)", type: "number", required: true, min: 0, max: 3650, step: 1, integer: true, value: p.min_membership_days || 0, hint: "0 = eligible immediately." },
        { name: "valid_from", label: "Valid from (optional)", type: "datetime-local", value: A.toLocalInput(p.valid_from) },
        { name: "valid_until", label: "Valid until (optional)", type: "datetime-local", value: A.toLocalInput(p.valid_until) },
        isNew ? { name: "activate", label: "Make this the active programme now (deactivates any other)", type: "checkbox", value: false } : { name: "_", type: "html", html: "" }
      ],
      validate: function (v) {
        var e = {};
        if (v.name.length < 2) e.name = "Name is too short.";
        if (v.rule === "amount" && !(Number(v.amount_per_stamp) > 0)) e.amount_per_stamp = "Enter the amount that earns one stamp.";
        if (v.valid_from && v.valid_until && new Date(v.valid_until) <= new Date(v.valid_from)) e.valid_until = "Must be after the start date.";
        return e;
      },
      onSubmit: async function (v) {
        var row = {
          name: v.name, description: v.description || null, reward_description: v.reward_description || null,
          stamps_required: Number(v.stamps_required), min_purchase_amount: Number(v.min_purchase_amount),
          stamps_per_purchase: Number(v.stamps_per_purchase) || 1,
          amount_per_stamp: v.rule === "amount" ? Number(v.amount_per_stamp) : null,
          max_stamps_per_transaction: Number(v.max_stamps_per_transaction), cooldown_minutes: Number(v.cooldown_minutes),
          min_membership_days: Number(v.min_membership_days),
          valid_from: A.fromLocalInput(v.valid_from), valid_until: A.fromLocalInput(v.valid_until)
        };
        if (isNew) {
          var res = await A.query(BF.sb.from("loyalty_programmes").insert(row).select("id").single());
          if (v.activate) await A.rpc("set_programme_active", { p_programme_id: res.data.id, p_active: true });
        } else {
          await A.query(BF.sb.from("loyalty_programmes").update(row).eq("id", p.id));
        }
        BF.toast("Programme saved.", "success");
        table.load();
      }
    });
  }

  async function onAction(e) {
    var b = e.target.closest("[data-act]");
    if (!b) return;
    var row = table.rows[Number(b.closest("tr").dataset.i)];
    if (b.dataset.act === "edit") return openProgramme(row);
    if (b.dataset.act === "toggle") {
      var activating = !row.is_active;
      var ok = await A.confirm({
        title: activating ? "Activate programme" : "Deactivate programme",
        message: activating
          ? "Make “" + row.name + "” the active programme? Any other active programme will be deactivated. Customers' existing cards on other programmes are kept but stop collecting stamps."
          : "Deactivate “" + row.name + "”? Staff will not be able to award stamps until a programme is active.",
        confirmLabel: activating ? "Activate" : "Deactivate", danger: !activating
      });
      if (!ok) return;
      try {
        await A.rpc("set_programme_active", { p_programme_id: row.id, p_active: activating });
        BF.toast("Programme " + (activating ? "activated" : "deactivated") + ".", "success");
        table.load();
      } catch (err) { BF.toast(err.message, "error"); }
    }
    if (b.dataset.act === "delete") {
      var ok2 = await A.confirm({ title: "Delete programme", message: "Delete “" + row.name + "”? Programmes that already have customer cards cannot be deleted — deactivate them instead.", danger: true, confirmLabel: "Delete" });
      if (!ok2) return;
      try {
        await A.query(BF.sb.from("loyalty_programmes").delete().eq("id", row.id));
        BF.toast("Programme deleted.", "success");
        table.load();
      } catch (err) {
        BF.toast(/foreign key|violates/i.test(err.message) ? "This programme has customer cards, so it can't be deleted. Deactivate it instead." : err.message, "error", 6000);
      }
    }
  }

  document.addEventListener("DOMContentLoaded", async function () {
    var access = await A.init({ page: "loyalty", title: "Loyalty Programmes", permission: "manage_programmes" });
    if (!access) return;
    document.getElementById("new-programme").addEventListener("click", function () { openProgramme(); });

    table = new A.DataTable({
      el: document.getElementById("programmes-table"),
      searchPlaceholder: "Search programmes",
      filters: [{ key: "status", label: "Status", options: [{ value: "", label: "All" }, { value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] }],
      columns: [
        { key: "name", label: "Programme", sortable: true, render: function (r) { return '<span class="cell-main">' + esc(r.name) + '</span><span class="cell-sub">' + esc(r.reward_description || "") + "</span>"; } },
        { key: "stamps_required", label: "Card size", sortable: true, className: "num" },
        { key: "rule", label: "Stamp rule", render: ruleText },
        { key: "cooldown_minutes", label: "Cooldown", sortable: true, render: function (r) { return r.cooldown_minutes ? r.cooldown_minutes + " min" : "None"; } },
        { key: "valid_until", label: "Validity", render: function (r) { return (r.valid_from ? A.date(r.valid_from) : "Any time") + " → " + (r.valid_until ? A.date(r.valid_until) : "no end"); } },
        { key: "is_active", label: "Status", render: function (r) { return A.badge(A.windowStatus(r.is_active, r.valid_from, r.valid_until)); } },
        { key: "_actions", label: "", render: function (r) {
          return '<span class="actions" style="display:block"><button class="btn btn-outline btn-sm" type="button" data-act="edit">Edit</button>' +
            '<button class="btn btn-outline btn-sm" type="button" data-act="toggle">' + (r.is_active ? "Deactivate" : "Activate") + "</button>" +
            (r.is_active ? "" : '<button class="btn btn-outline btn-sm" type="button" data-act="delete">Delete</button>') + "</span>";
        } }
      ],
      fetch: async function (p) {
        var q = BF.sb.from("loyalty_programmes").select("*", { count: "exact" });
        if (p.search) q = q.ilike("name", "%" + p.search + "%");
        if (p.filters.status) q = q.eq("is_active", p.filters.status === "active");
        var res = await A.query(A.applyPaging(q, p, { key: "created_at", asc: false }));
        return { rows: res.data, count: res.count };
      }
    });
    document.getElementById("programmes-table").addEventListener("click", onAction);
  });
})(window.BF);
