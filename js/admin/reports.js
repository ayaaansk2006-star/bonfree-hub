/* ==========================================================================
   BONFREE-HUB — Reports (admin/reports.html)
   Pick a report + date range → table → CSV export.
   ========================================================================== */
(function (BF) {
  "use strict";
  var A = BF.admin, esc = BF.esc;
  var last = null;

  var REPORTS = {
    daily_registrations: { label: "Daily customer registrations", cols: [{ key: "date", label: "Date" }, { key: "registrations", label: "New customers", num: 1 }] },
    monthly_growth: { label: "Monthly customer growth", cols: [{ key: "month", label: "Month" }, { key: "new_customers", label: "New customers", num: 1 }, { key: "total_customers", label: "Total customers", num: 1 }] },
    stamps_awarded: { label: "Stamps awarded (daily)", cols: [{ key: "date", label: "Date" }, { key: "transactions", label: "Transactions", num: 1 }, { key: "stamps", label: "Stamps", num: 1 }] },
    rewards_redeemed: { label: "Rewards unlocked & redeemed (daily)", cols: [{ key: "date", label: "Date" }, { key: "unlocked", label: "Unlocked", num: 1 }, { key: "redeemed", label: "Redeemed", num: 1 }] },
    top_customers: { label: "Most active customers", cols: [{ key: "membership_id", label: "Membership ID" }, { key: "full_name", label: "Name" }, { key: "email", label: "Email" }, { key: "visits", label: "Visits", num: 1 }, { key: "stamps", label: "Stamps", num: 1 }, { key: "spend", label: "Spend", num: 1, money: 1 }] },
    purchase_frequency: { label: "Customer purchase frequency", cols: [{ key: "bucket", label: "Purchases in period" }, { key: "customers", label: "Customers", num: 1 }] },
    programme_performance: { label: "Loyalty programme performance", cols: [{ key: "name", label: "Programme" }, { key: "is_active", label: "Active" }, { key: "stamps_required", label: "Card size", num: 1 }, { key: "cards", label: "Cards", num: 1 }, { key: "completed_cards", label: "Completed", num: 1 }, { key: "stamps", label: "Stamps", num: 1 }, { key: "rewards_unlocked", label: "Rewards unlocked", num: 1 }, { key: "rewards_redeemed", label: "Rewards redeemed", num: 1 }, { key: "qualifying_purchases", label: "Qualifying purchases", num: 1 }] },
    staff_activity: { label: "Staff activity", cols: [{ key: "full_name", label: "Staff" }, { key: "email", label: "Email" }, { key: "role", label: "Role" }, { key: "stamp_transactions", label: "Stamp transactions", num: 1 }, { key: "stamps_awarded", label: "Stamps awarded", num: 1 }, { key: "redemptions", label: "Redemptions", num: 1 }] }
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
      var rows = await A.rpc("report", { p_report: f.report.value, p_from: f.from.value || null, p_to: f.to.value || null });
      last = { name: f.report.value, rows: rows, def: def, from: f.from.value, to: f.to.value };
      var out = document.getElementById("report-output");
      document.getElementById("report-title").textContent = def.label + " · " + A.date(f.from.value) + " – " + A.date(f.to.value);
      out.innerHTML = '<div class="dt-wrap"><table class="dt"><thead><tr>' + def.cols.map(function (c) {
        return "<th" + (c.num ? ' style="text-align:right"' : "") + ">" + esc(c.label) + "</th>";
      }).join("") + "</tr></thead><tbody>" + (rows.length ? rows.map(function (r) {
        return "<tr>" + def.cols.map(function (c) {
          var v = r[c.key];
          var shown = c.money ? A.money(v) : c.num ? A.num(v) : (c.key === "date" ? A.date(v) : (typeof v === "boolean" ? (v ? "Yes" : "No") : esc(v == null ? "—" : v)));
          return "<td" + (c.num ? ' class="num"' : "") + ">" + shown + "</td>";
        }).join("") + "</tr>";
      }).join("") : '<tr><td colspan="' + def.cols.length + '"><div class="dt-empty">No data for this period.</div></td></tr>') + "</tbody></table></div>";
      document.getElementById("report-export").disabled = !rows.length;
    } catch (err) {
      BF.form.showStatus(form, "error", "<div>" + esc(err.message) + "</div>");
    } finally { BF.form.setLoading(btn, false); }
  }

  document.addEventListener("DOMContentLoaded", async function () {
    var access = await A.init({ page: "reports", title: "Reports", permission: "view_reports" });
    if (!access) return;
    var form = document.getElementById("report-form");
    form.elements.report.innerHTML = Object.keys(REPORTS).map(function (k) { return '<option value="' + k + '">' + esc(REPORTS[k].label) + "</option>"; }).join("");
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
