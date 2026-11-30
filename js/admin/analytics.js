/* ==========================================================================
   BONFREE-HUB — Analytics (admin/analytics.html)
   All numbers come from the server function report(); one chart per measure
   (no dual axes), each with a "View as table" toggle.
   ========================================================================== */
(function (BF) {
  "use strict";
  var A = BF.admin, esc = BF.esc;

  function iso(d) { return d.toISOString().slice(0, 10); }
  function sum(rows, k) { return rows.reduce(function (s, r) { return s + (Number(r[k]) || 0); }, 0); }

  async function load(days) {
    var to = new Date(), from = new Date(Date.now() - (days - 1) * 86400000);
    var args = { p_from: iso(from), p_to: iso(to) };
    var root = document.getElementById("analytics");
    root.querySelectorAll("[data-chart]").forEach(function (el) { el.innerHTML = '<p class="muted">Loading…</p>'; });

    try {
      var res = await Promise.all([
        A.rpc("report2", Object.assign({ p_report: "daily_registrations" }, args)),
        A.rpc("report2", Object.assign({ p_report: "stamps_awarded" }, args)),
        A.rpc("report2", Object.assign({ p_report: "rewards_redeemed" }, args)),
        A.rpc("report2", Object.assign({ p_report: "purchase_frequency" }, args)),
        A.rpc("report2", Object.assign({ p_report: "top_customers" }, args)),
        A.rpc("report2", Object.assign({ p_report: "programme_performance" }, args)),
        A.rpc("report2", { p_report: "monthly_growth", p_from: iso(new Date(Date.now() - 365 * 86400000)), p_to: iso(to) })
      ]);
      var reg = res[0], stamps = res[1], red = res[2], freq = res[3], top = res[4], prog = res[5], growth = res[6];

      document.getElementById("kpis").innerHTML =
        kpi("New customers", sum(reg, "registrations"), true) +
        kpi("Stamps awarded", sum(stamps, "stamps")) +
        kpi("Rewards unlocked", sum(red, "unlocked")) +
        kpi("Rewards redeemed", sum(red, "redeemed"));
      BF.observeReveal(document.getElementById("kpis"));

      var compact = days > 60; // weekly-ish labels for long ranges
      var daily = function (rows, key) {
        return rows.map(function (r) { return { label: BF.charts.shortDate(r.date), title: A.date(r.date), value: Number(r[key]) || 0 }; });
      };
      BF.charts.bars(chart("registrations"), daily(reg, "registrations"), { title: "New registrations per day", valueLabel: "Registrations" });
      BF.charts[compact ? "line" : "bars"](chart("stamps"), daily(stamps, "stamps"), { title: "Stamps awarded per day", valueLabel: "Stamps" });
      BF.charts[compact ? "line" : "bars"](chart("redeemed"), daily(red, "redeemed"), { title: "Rewards redeemed per day", valueLabel: "Redemptions" });
      BF.charts.line(chart("growth"), growth.map(function (g) {
        var d = new Date(g.month + "-01T00:00:00");
        return { label: d.toLocaleDateString(undefined, { month: "short" }), title: d.toLocaleDateString(undefined, { month: "long", year: "numeric" }), value: Number(g.total_customers) };
      }), { title: "Total customers by month", valueLabel: "Customers", labelHeader: "Month" });
      BF.charts.hbars(chart("frequency"), freq.map(function (f) { return { label: f.bucket, value: Number(f.customers) }; }));

      document.getElementById("top-customers").innerHTML = top.length ? top.map(function (t, i) {
        return "<tr><td>" + (i + 1) + '</td><td><span class="cell-main">' + esc(t.full_name || t.phone || t.membership_id) + '</span><span class="cell-sub">' + esc(t.membership_id) +
          '</span></td><td class="num">' + A.num(t.visits) + '</td><td class="num">' + A.num(t.stamps) + '</td><td class="num">' + A.money(t.spend) + "</td></tr>";
      }).join("") : '<tr><td colspan="5"><div class="dt-empty">No stamp activity in this period.</div></td></tr>';

      document.getElementById("programme-perf").innerHTML = prog.length ? prog.map(function (p) {
        var rate = p.cards ? Math.round((p.completed_cards / p.cards) * 100) + "%" : "—";
        return '<tr><td><span class="cell-main">' + esc(p.name) + "</span></td><td>" + A.badge(p.is_active ? "active" : "inactive") + '</td><td class="num">' + A.num(p.cards) +
          '</td><td class="num">' + A.num(p.completed_cards) + ' <span class="cell-sub">' + rate + ' completion</span></td><td class="num">' + A.num(p.stamps) +
          '</td><td class="num">' + A.num(p.rewards_unlocked) + '</td><td class="num">' + A.num(p.rewards_redeemed) + '</td><td class="num">' + A.num(p.qualifying_purchases) + "</td></tr>";
      }).join("") : '<tr><td colspan="8"><div class="dt-empty">No programmes yet.</div></td></tr>';
    } catch (err) {
      BF.toast(err.message, "error", 7000);
      root.querySelectorAll("[data-chart]").forEach(function (el) { el.innerHTML = '<p style="color:var(--danger)">' + esc(err.message) + "</p>"; });
    }
  }

  function chart(name) { return document.querySelector('[data-chart="' + name + '"]'); }
  function kpi(label, v, dark) {
    return '<div class="stat-card' + (dark ? " stat-card--dark" : "") + '"><div class="stat-card__label">' + esc(label) + '</div><div class="stat-card__value" data-count="' + v + '">0</div><div class="stat-card__sub">Selected period</div></div>';
  }

  document.addEventListener("DOMContentLoaded", async function () {
    var access = await A.init({ page: "analytics", title: "Analytics", permission: "view_reports" });
    if (!access) return;
    var sel = document.getElementById("range");
    sel.addEventListener("change", function () { load(Number(sel.value)); });
    load(Number(sel.value));
    var t;
    window.addEventListener("resize", function () { clearTimeout(t); t = setTimeout(function () { load(Number(sel.value)); }, 400); });
  });
})(window.BF);
