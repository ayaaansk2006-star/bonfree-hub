/* ==========================================================================
   BONFREE — Reports & exports (admin/reports.html)
   Pick a report + date range → table → CSV export.
   ========================================================================== */
(function (BF) {
  "use strict";
  var A = BF.admin, esc = BF.esc;
  var last = null;

  var REPORTS = {
    stamps_awarded: { group: "Loyalty", label: "Stamps awarded (daily)", cols: [{ key: "date", label: "Date" }, { key: "transactions", label: "Transactions", num: 1 }, { key: "stamps", label: "Stamps", num: 1 }] },
    rewards_redeemed: { group: "Loyalty", label: "Rewards issued & redeemed (daily)", cols: [{ key: "date", label: "Date" }, { key: "unlocked", label: "Issued", num: 1 }, { key: "redeemed", label: "Redeemed", num: 1 }] },
    engagement: { group: "Loyalty", label: "Customer engagement (daily visits, returning, cards opened)", cols: [{ key: "date", label: "Date" }, { key: "visits", label: "Stamped visits", num: 1 }, { key: "returning_visits", label: "Returning visits", num: 1 }, { key: "cards_opened", label: "Cards opened (last seen)", num: 1 }] },
    top_customers: { group: "Loyalty", label: "Most active customers", cols: [{ key: "membership_id", label: "Membership ID" }, { key: "phone", label: "Mobile (masked)" }, { key: "visits", label: "Visits", num: 1 }, { key: "stamps", label: "Stamps", num: 1 }, { key: "spend", label: "Spend", num: 1, money: 1 }] },
    purchase_frequency: { group: "Loyalty", label: "Customer purchase frequency", cols: [{ key: "bucket", label: "Purchases in period" }, { key: "customers", label: "Customers", num: 1 }] },
    programme_performance: { group: "Loyalty", label: "Stamp card performance", cols: [{ key: "name", label: "Programme" }, { key: "is_active", label: "Active" }, { key: "stamps_required", label: "Card size", num: 1 }, { key: "cards", label: "Cards", num: 1 }, { key: "completed_cards", label: "Completed", num: 1 }, { key: "stamps", label: "Stamps", num: 1 }, { key: "rewards_unlocked", label: "Rewards issued", num: 1 }, { key: "rewards_redeemed", label: "Rewards redeemed", num: 1 }, { key: "qualifying_purchases", label: "Qualifying purchases", num: 1 }] },
    daily_registrations: { group: "Customers", label: "New cards (daily)", cols: [{ key: "date", label: "Date" }, { key: "registrations", label: "New cards", num: 1 }] },
    monthly_growth: { group: "Customers", label: "Monthly customer growth", cols: [{ key: "month", label: "Month" }, { key: "new_customers", label: "New customers", num: 1 }, { key: "total_customers", label: "Total customers", num: 1 }] },
    qr_scans: { group: "QR & feedback", label: "Store QR scans & new cards (daily)", cols: [{ key: "date", label: "Date" }, { key: "scans", label: "QR scans", num: 1 }, { key: "new_cards", label: "New cards", num: 1 }] },
    qr_sources: { group: "QR & feedback", label: "QR scans by location", cols: [{ key: "source", label: "QR location" }, { key: "scans", label: "Scans", num: 1 }] },
    feedback_summary: { group: "QR & feedback", label: "Feedback ratings", cols: [{ key: "rating", label: "Stars", num: 1 }, { key: "count", label: "Responses", num: 1 }] },
    staff_activity: { group: "Team", label: "Staff activity", cols: [{ key: "full_name", label: "Staff" }, { key: "email", label: "Email" }, { key: "role", label: "Role" }, { key: "stamp_transactions", label: "Stamp transactions", num: 1 }, { key: "stamps_awarded", label: "Stamps awarded", num: 1 }, { key: "redemptions", label: "Redemptions", num: 1 }] },
    transactions_export: { group: "Exports", label: "Export: all stamp transactions", cols: [{ key: "created_at", label: "Date & time", dt: 1 }, { key: "membership_id", label: "Membership ID" }, { key: "customer_phone", label: "Mobile (masked)" }, { key: "purchase_reference", label: "Receipt" }, { key: "purchase_amount", label: "Amount", num: 1, money: 1 }, { key: "stamps_awarded", label: "Stamps", num: 1 }, { key: "status", label: "Status" }, { key: "staff_name", label: "Staff" }, { key: "campaign_title", label: "Offer" }, { key: "reversal_reason", label: "Reversal reason" }] },
    redemptions_export: { group: "Exports", label: "Export: rewards issued & redeemed", cols: [{ key: "unlocked_at", label: "Issued", dt: 1 }, { key: "membership_id", label: "Membership ID" }, { key: "customer_phone", label: "Mobile (masked)" }, { key: "reward_title", label: "Reward" }, { key: "voucher_code", label: "Code" }, { key: "status", label: "Status" }, { key: "expires_at", label: "Expires", dt: 1 }, { key: "redeemed_at", label: "Redeemed", dt: 1 }, { key: "redeemed_by_name", label: "Staff" }] },
    customers_export: { group: "Exports", label: "Export: customer list (needs View customers)", cols: [{ key: "membership_id", label: "Membership ID" }, { key: "phone", label: "Mobile" }, { key: "signup_source", label: "Created via" }, { key: "created_at", label: "Joined", dt: 1 }, { key: "verified_at", label: "Verified", dt: 1 }, { key: "current_stamps", label: "Current stamps", num: 1 }, { key: "total_stamps", label: "Total stamps", num: 1 }, { key: "completed_cards", label: "Cards done", num: 1 }, { key: "open_rewards", label: "Open rewards", num: 1 }, { key: "last_stamp_at", label: "Last visit", dt: 1 }, { key: "is_active", label: "Active" }] },
    feedback_export: { group: "Exports", label: "Export: customer feedback (needs Read feedback)", cols: [{ key: "created_at", label: "Date", dt: 1 }, { key: "rating", label: "Stars", num: 1 }, { key: "comment", label: "Comment" }, { key: "source", label: "Source" }, { key: "status", label: "Status" }, { key: "admin_note", label: "Note" }] },
    audit_export: { group: "Exports", label: "Export: audit log (admins)", cols: [{ key: "created_at", label: "Date & time", dt: 1 }, { key: "actor", label: "Who" }, { key: "action", label: "Action" }, { key: "entity", label: "Record" }, { key: "entity_id", label: "Record ID" }, { key: "details", label: "Details" }] }
  };

  function iso(d) { return d.toISOString().slice(0, 10); }

  async function run(e) {
    if (e) e.preventDefault();
    var form = document.getElementById("report-form"), f = form.elements;
    BF.form.clearStatus(form);
    if (f.from.value && f.to.value && f.from.value > f.to.value) { BF.form.setFieldError(form, "to", "End date must be after start date."); return; }
    BF.form.setFieldError(form, "to", "");
    var def = REPORTS[f.report.value];
    var btn = form.querySelector("[type=submit]");
    BF.form.setLoading(btn, true, "Running");
    try {
      var rows = await A.rpc("report2", { p_report: f.report.value, p_from: f.from.value || null, p_to: f.to.value || null });
      last = { name: f.report.value, rows: rows, def: def, from: f.from.value, to: f.to.value };
      var out = document.getElementById("report-output");
      document.getElementById("report-title").textContent = def.label + " · " + A.date(f.from.value) + " – " + A.date(f.to.value);
      out.innerHTML = '<div class="dt-wrap"><table class="dt"><thead><tr>' + def.cols.map(function (c) {
        return "<th" + (c.num ? ' style="text-align:right"' : "") + ">" + esc(c.label) + "</th>";
      }).join("") + "</tr></thead><tbody>" + (rows.length ? rows.map(function (r) {
        return "<tr>" + def.cols.map(function (c) {
          var v = r[c.key];
          var shown = c.money ? A.money(v) : c.num ? A.num(v) : c.dt ? (v ? A.date(v, true) : "—") : (c.key === "date" ? A.date(v) : (typeof v === "boolean" ? (v ? "Yes" : "No") : esc(v == null ? "—" : v)));
          return "<td" + (c.num ? ' class="num"' : "") + ">" + shown + "</td>";
        }).join("") + "</tr>";
      }).join("") : '<tr><td colspan="' + def.cols.length + '"><div class="dt-empty">No data for this period.</div></td></tr>') + "</tbody></table></div>";
      document.getElementById("report-export").disabled = !rows.length;
    } catch (err) {
      BF.form.showStatus(form, "error", "<div>" + esc(err.message) + "</div>");
    } finally { BF.form.setLoading(btn, false); }
  }

  document.addEventListener("DOMContentLoaded", async function () {
    var access = await A.init({ page: "reports", title: "Reports & Exports", permission: "view_reports" });
    if (!access) return;
    var form = document.getElementById("report-form");
    var groups = {};
    Object.keys(REPORTS).forEach(function (k) { (groups[REPORTS[k].group] = groups[REPORTS[k].group] || []).push(k); });
    form.elements.report.innerHTML = Object.keys(groups).map(function (g) {
      return '<optgroup label="' + esc(g) + '">' + groups[g].map(function (k) { return '<option value="' + k + '">' + esc(REPORTS[k].label) + "</option>"; }).join("") + "</optgroup>";
    }).join("");
    form.elements.to.value = iso(new Date());
    form.elements.from.value = iso(new Date(Date.now() - 29 * 86400000));
    var preset = new URLSearchParams(location.search).get("report");
    if (preset && REPORTS[preset]) form.elements.report.value = preset;
    form.addEventListener("submit", run);
    document.getElementById("report-export").addEventListener("click", function () {
      if (!last) return;
      A.downloadCSV("bonfree-" + last.name + "-" + last.from + "_to_" + last.to, last.rows, last.def.cols);
      BF.toast("CSV exported.", "success");
    });
    run();
  });
})(window.BF);
