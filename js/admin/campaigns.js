/* ==========================================================================
   BONFREE — Offers & campaigns (admin/campaigns.html)
   • Promotion / announcement: shown to members on their dashboard.
   • Loyalty offer: also changes stamp awarding while it runs
     (multiplier and/or bonus stamps, applied by award_stamps on the server).
   ========================================================================== */
(function (BF) {
  "use strict";
  var A = BF.admin, esc = BF.esc;
  var table;
  var TYPES = [
    { value: "promotion", label: "Offer / promotion (in store)" },
    { value: "loyalty_offer", label: "Bonus stamps (double-stamp day etc.)" },
    { value: "announcement", label: "Announcement / drop news" }
  ];
  var AUDIENCE = [
    { value: "public", label: "Everyone — website Offers page + member cards" },
    { value: "members", label: "Members only — shown only on stamp cards" }
  ];

  function openCampaign(c) {
    c = c || {};
    var isNew = !c.id;
    var start = c.starts_at || new Date().toISOString();
    var end = c.ends_at || new Date(Date.now() + 7 * 86400000).toISOString();
    A.openForm({
      title: isNew ? "New campaign" : "Edit campaign", size: "lg",
      fields: [
        { name: "title", label: "Title", required: true, value: c.title, maxlength: 100 },
        { name: "campaign_type", label: "Type", type: "select", value: c.campaign_type || "promotion", options: TYPES },
        { name: "audience", label: "Who sees it", type: "select", value: c.audience || "public", options: AUDIENCE },
        { name: "badge", label: "Badge (optional)", value: c.badge, maxlength: 24, placeholder: "e.g. 20% OFF, Limited" },
        { name: "description", label: "Description", type: "textarea", value: c.description, maxlength: 1000 },
        { name: "terms", label: "Terms (optional)", type: "textarea", value: c.terms, maxlength: 500, placeholder: "e.g. Valid on full-price items. Not combinable with other offers." },
        { name: "image_url", label: "Image URL (optional)", value: c.image_url, maxlength: 500, placeholder: "https://… or assets/images/…", hint: "Upload images in Website Content → Media, then paste the link." },
        { name: "stamp_multiplier", label: "Stamp multiplier (loyalty offers)", type: "number", min: 1, max: 5, step: 0.5, value: c.stamp_multiplier || 1, hint: "2 = double stamps." },
        { name: "bonus_stamps", label: "Bonus stamps per purchase (loyalty offers)", type: "number", min: 0, max: 10, step: 1, integer: true, value: c.bonus_stamps || 0 },
        { name: "starts_at", label: "Starts", type: "datetime-local", required: true, value: A.toLocalInput(start) },
        { name: "ends_at", label: "Ends", type: "datetime-local", required: true, value: A.toLocalInput(end) },
        { name: "is_active", label: "Active", type: "checkbox", value: isNew ? true : c.is_active }
      ],
      validate: function (v) {
        var e = {};
        if (v.starts_at && v.ends_at && new Date(v.ends_at) <= new Date(v.starts_at)) e.ends_at = "End must be after start.";
        if (v.campaign_type === "loyalty_offer" && Number(v.stamp_multiplier) <= 1 && Number(v.bonus_stamps) === 0) e.stamp_multiplier = "Set a multiplier above 1 or some bonus stamps.";
        if (v.image_url && !/^(https:\/\/|assets\/)[^\s<>"']+$/.test(v.image_url)) e.image_url = "Use an https:// link or an assets/… path.";
        return e;
      },
      onSubmit: async function (v) {
        var loyalty = v.campaign_type === "loyalty_offer";
        var row = {
          title: v.title, campaign_type: v.campaign_type, description: v.description || null,
          audience: v.audience, badge: v.badge || null, terms: v.terms || null, image_url: v.image_url || null,
          stamp_multiplier: loyalty ? Number(v.stamp_multiplier) : 1, bonus_stamps: loyalty ? Number(v.bonus_stamps) : 0,
          starts_at: A.fromLocalInput(v.starts_at), ends_at: A.fromLocalInput(v.ends_at), is_active: v.is_active
        };
        if (isNew) await A.query(BF.sb.from("campaigns").insert(row));
        else await A.query(BF.sb.from("campaigns").update(row).eq("id", c.id));
        BF.toast("Campaign saved.", "success");
        table.load();
      }
    });
  }

  document.addEventListener("DOMContentLoaded", async function () {
    var access = await A.init({ page: "campaigns", title: "Offers & Campaigns", permission: "manage_campaigns" });
    if (!access) return;
    document.getElementById("new-campaign").addEventListener("click", function () { openCampaign(); });

    table = new A.DataTable({
      el: document.getElementById("campaigns-table"),
      searchPlaceholder: "Search campaigns",
      filters: [
        { key: "type", label: "Type", options: [{ value: "", label: "All types" }].concat(TYPES) },
        { key: "when", label: "When", options: [{ value: "", label: "Any time" }, { value: "live", label: "Running now" }, { value: "upcoming", label: "Upcoming" }, { value: "past", label: "Ended" }] }
      ],
      columns: [
        { key: "title", label: "Campaign", sortable: true, render: function (r) { return '<span class="cell-main">' + esc(r.title) + '</span><span class="cell-sub">' + esc((r.description || "").slice(0, 90)) + "</span>"; } },
        { key: "campaign_type", label: "Type", sortable: true, render: function (r) {
          var t = TYPES.filter(function (x) { return x.value === r.campaign_type; })[0];
          var perk = r.campaign_type === "loyalty_offer" ? (Number(r.stamp_multiplier) > 1 ? "×" + Number(r.stamp_multiplier) : "") + (r.bonus_stamps ? " +" + r.bonus_stamps + " bonus" : "") : "";
          return esc(t ? t.label.split(" (")[0] : r.campaign_type) + (perk ? '<span class="cell-sub">' + esc(perk) + "</span>" : "");
        } },
        { key: "audience", label: "Audience", sortable: true, render: function (r) { return A.badge(r.audience === "members" ? "members only" : "public"); } },
        { key: "starts_at", label: "Starts", sortable: true, render: function (r) { return A.date(r.starts_at, true); } },
        { key: "ends_at", label: "Ends", sortable: true, render: function (r) { return A.date(r.ends_at, true); } },
        { key: "is_active", label: "Status", render: function (r) { return A.badge(A.windowStatus(r.is_active, r.starts_at, r.ends_at)); } },
        { key: "_actions", label: "", render: function (r) {
          return '<span class="actions" style="display:block"><button class="btn btn-outline btn-sm" type="button" data-act="edit">Edit</button>' +
            '<button class="btn btn-outline btn-sm" type="button" data-act="toggle">' + (r.is_active ? "Deactivate" : "Activate") + "</button>" +
            '<button class="btn btn-outline btn-sm" type="button" data-act="delete">Delete</button></span>';
        } }
      ],
      fetch: async function (p) {
        var now = new Date().toISOString();
        var q = BF.sb.from("campaigns").select("*", { count: "exact" });
        if (p.search) q = q.ilike("title", "%" + p.search + "%");
        if (p.filters.type) q = q.eq("campaign_type", p.filters.type);
        if (p.filters.when === "live") q = q.lte("starts_at", now).gt("ends_at", now);
        if (p.filters.when === "upcoming") q = q.gt("starts_at", now);
        if (p.filters.when === "past") q = q.lte("ends_at", now);
        var res = await A.query(A.applyPaging(q, p, { key: "starts_at", asc: false }));
        return { rows: res.data, count: res.count };
      }
    });

    document.getElementById("campaigns-table").addEventListener("click", async function (e) {
      var b = e.target.closest("[data-act]");
      if (!b) return;
      var row = table.rows[Number(b.closest("tr").dataset.i)];
      if (b.dataset.act === "edit") return openCampaign(row);
      try {
        if (b.dataset.act === "toggle") {
          await A.query(BF.sb.from("campaigns").update({ is_active: !row.is_active }).eq("id", row.id));
          BF.toast("Campaign " + (row.is_active ? "deactivated" : "activated") + ".", "success");
        } else {
          if (!(await A.confirm({ title: "Delete campaign", message: "Delete “" + row.title + "”? Past stamp transactions keep their record but lose the campaign link.", danger: true, confirmLabel: "Delete" }))) return;
          await A.query(BF.sb.from("campaigns").delete().eq("id", row.id));
          BF.toast("Campaign deleted.", "success");
        }
        table.load();
      } catch (err) { BF.toast(err.message, "error"); }
    });
  });
})(window.BF);
