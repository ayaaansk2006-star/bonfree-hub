/* ==========================================================================
   BONFREE — Admin overview (admin/dashboard.html). All numbers are live.
   ========================================================================== */
(function (BF) {
  "use strict";
  var A = BF.admin, esc = BF.esc;

  function quickActions() {
    var items = [
      { perm: ["award_stamps", "process_redemptions"], href: "../staff/", title: "Staff desk", sub: "Scan cards, award stamps, redeem" },
      { perm: "view_customers", href: "customers.html", title: "Find a customer", sub: "Search by mobile number" },
      { perm: "manage_campaigns", href: "campaigns.html", title: "Offers", sub: "Create an offer or double-stamp day" },
      { perm: null, href: "qr-codes.html", title: "Store QR codes", sub: "Download & print counter QRs" }
    ].filter(function (i) { return A.can(i.perm); });
    if (!items.length) return "";
    return '<div class="stat-grid">' + items.map(function (i, n) {
      return '<a class="stat-card' + (n === 0 ? " stat-card--sun" : "") + '" href="' + i.href + '" style="display:block"><div class="stat-card__label">Quick action</div>' +
        '<div style="font-family:var(--font-display);font-size:1.6rem;margin-top:6px;text-transform:uppercase">' + esc(i.title) + ' →</div><div class="stat-card__sub">' + esc(i.sub) + "</div></a>";
    }).join("") + "</div>";
  }

  function stat(label, value, sub, cls, fmt) {
    return '<div class="stat-card' + (cls ? " stat-card--" + cls : "") + '"><div class="stat-card__label">' + esc(label) + "</div>" +
      (fmt ? '<div class="stat-card__value">' + esc(fmt) + "</div>" : '<div class="stat-card__value" data-count="' + (Number(value) || 0) + '">0</div>') +
      '<div class="stat-card__sub">' + esc(sub || "") + "</div></div>";
  }

  document.addEventListener("DOMContentLoaded", async function () {
    var access = await A.init({ page: "dashboard", title: "Overview" });
    if (!access) return;
    var root = document.getElementById("overview");
    var first = (access.full_name || "").split(" ")[0];
    var head = '<div class="page-actions"><p class="muted">Welcome back' + (first ? ", " + esc(first) : "") + ". " +
      new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }) + "</p>" +
      (A.can("view_reports") ? '<a class="btn btn-outline btn-sm" href="reports.html">Download reports</a>' : "") + "</div>";

    if (!A.can("view_reports")) { root.innerHTML = head + quickActions(); return; }

    root.innerHTML = head + '<div class="a-card"><p class="muted">Loading overview…</p></div>';
    try {
      var d = await A.rpc("admin_overview");
      var repeatPct = d.active_customers ? Math.round(100 * d.repeat_customers / Math.max(1, d.total_customers)) : 0;
      root.innerHTML = head +
        '<div class="stat-grid">' +
          stat("Loyalty customers", d.total_customers, "+" + A.num(d.new_customers_30d) + " in the last 30 days", "dark") +
          stat("Stamps issued", d.stamps_issued, A.num(d.stamps_today) + " today") +
          stat("Completed cards", d.completed_cards, A.num(d.total_cards) + " cards in total") +
          stat("Rewards issued", d.rewards_unlocked, A.num(d.rewards_open) + " ready to use") +
          stat("Rewards redeemed", d.rewards_redeemed, d.rewards_unlocked ? Math.round(100 * d.rewards_redeemed / d.rewards_unlocked) + "% redemption rate" : "—") +
          stat("Repeat customers", d.repeat_customers, repeatPct + "% of members visited 2+ times", "orange") +
          stat("Store QR scans", d.qr_scans_30d, A.num(d.qr_scans_today) + " today · " + A.num(d.qr_scans_total) + " all-time") +
          stat("Feedback", d.feedback_count, d.feedback_new + " unread", "sun", d.feedback_avg ? Number(d.feedback_avg).toFixed(1) + " ★" : "—") +
        "</div>" +
        quickActions() +
        (d.pending_devices ? '<div class="notice-dev"><strong>' + d.pending_devices + " customer phone(s)</strong> waiting for in-store confirmation. Open the <a class=\"link-underline\" href=\"../staff/\">Staff desk</a> and search their number.</div>" : "") +
        '<div class="two-col">' +
          '<section class="a-card"><div class="a-card__head"><div><h2 class="a-card__title">Engagement — last 30 days</h2><p class="a-card__sub">Stamps awarded per day</p></div></div><div id="stamps-chart"></div></section>' +
          '<section class="a-card"><div class="a-card__head"><div><h2 class="a-card__title">QR scans by location</h2><p class="a-card__sub">Last 30 days</p></div><a class="link-underline" href="qr-codes.html" style="font-size:.85rem">QR codes</a></div>' +
            (d.scan_sources.length ? d.scan_sources.map(function (s) {
              var max = d.scan_sources[0].scans || 1;
              return '<div class="hbar"><span>' + esc(s.source) + '</span><div class="hbar__track"><div class="hbar__fill" style="width:' + Math.round(100 * s.scans / max) + '%"></div></div><span class="hbar__val">' + A.num(s.scans) + "</span></div>";
            }).join("") : '<div class="dt-empty">No store QR scans yet. Print your QR codes from “Store QR Codes”.</div>') + "</section>" +
        "</div>" +
        '<div class="two-col--even two-col">' +
          '<section class="a-card"><div class="a-card__head"><div><h2 class="a-card__title">New cards</h2><p class="a-card__sub">Per day, last 30 days</p></div></div><div id="growth-chart"></div></section>' +
          '<section class="a-card"><div class="a-card__head"><div><h2 class="a-card__title">Store QR scans</h2><p class="a-card__sub">Per day, last 30 days</p></div></div><div id="scan-chart"></div></section>' +
        "</div>" +
        '<div class="two-col">' +
        '<section class="a-card"><div class="a-card__head"><h2 class="a-card__title">Recent transactions</h2><a class="link-underline" href="stamps.html" style="font-size:.85rem">View all</a></div>' +
          '<div class="dt-wrap"><table class="dt"><thead><tr><th>Date</th><th>Customer</th><th>Receipt</th><th class="num" style="text-align:right">Amount</th><th class="num" style="text-align:right">Stamps</th><th>Staff</th></tr></thead><tbody>' +
          (d.recent_transactions.length ? d.recent_transactions.map(function (t) {
            return '<tr><td class="nowrap">' + A.date(t.created_at, true) + '</td><td><span class="cell-main">' + esc(t.customer_name || t.masked_phone || "—") + '</span><span class="cell-sub">' + esc(t.membership_id) + "</span></td><td>" +
              esc(t.purchase_reference) + '</td><td class="num">' + A.money(t.purchase_amount) + '</td><td class="num">' + (t.status === "reversed" ? A.badge("reversed") : "+" + esc(t.stamps_awarded)) + "</td><td>" + esc(t.staff_name || "—") + "</td></tr>";
          }).join("") : '<tr><td colspan="6"><div class="dt-empty">No stamps awarded yet. Use the Staff desk to award the first stamp.</div></td></tr>') +
          "</tbody></table></div></section>" +
        '<section class="a-card"><div class="a-card__head"><h2 class="a-card__title">Newest cards</h2><a class="link-underline" href="customers.html" style="font-size:.85rem">All customers</a></div>' +
          '<div class="dt-wrap"><table class="dt"><tbody>' +
          (d.recent_customers.length ? d.recent_customers.map(function (c) {
            return '<tr><td><a class="cell-main link-underline" href="customers.html?id=' + esc(c.id) + '">' + esc(c.full_name || c.masked_phone || c.membership_id) + '</a><span class="cell-sub">' + esc(c.membership_id) + " · " + esc(c.signup_source) + '</span></td><td class="num muted">' + A.date(c.created_at) + "</td></tr>";
          }).join("") : '<tr><td><div class="dt-empty">No customers yet.</div></td></tr>') +
          "</tbody></table></div></section>" +
        "</div>" +
        '<section class="a-card"><div class="a-card__head"><h2 class="a-card__title">Reward redemptions</h2><a class="link-underline" href="redemptions.html" style="font-size:.85rem">Redemptions</a></div>' +
          '<div class="dt-wrap"><table class="dt"><thead><tr><th>Customer</th><th>Reward</th><th>Voucher</th><th>Status</th><th>When</th><th>Staff</th></tr></thead><tbody>' +
          (d.recent_redemptions.length ? d.recent_redemptions.map(function (r) {
            return "<tr><td>" + esc(r.customer_name || r.masked_phone || r.membership_id) + "</td><td>" + esc(r.reward_title) + '</td><td><span class="voucher-code">' + esc(r.voucher_code) + "</span></td><td>" + A.badge(r.status) +
              '</td><td class="nowrap">' + A.date(r.redeemed_at || r.requested_at, true) + "</td><td>" + esc(r.redeemed_by_name || "—") + "</td></tr>";
          }).join("") : '<tr><td colspan="6"><div class="dt-empty">No redemptions yet.</div></td></tr>') +
          "</tbody></table></div></section>";

      var mk = function (key, label) {
        return d.growth.map(function (g) { return { label: BF.charts.shortDate(g.day), title: A.date(g.day), value: Number(g[key]) }; });
      };
      BF.charts.bars(document.getElementById("stamps-chart"), mk("stamps"), { title: "Stamps per day", valueLabel: "Stamps" });
      BF.charts.bars(document.getElementById("growth-chart"), mk("registrations"), { title: "New cards per day", valueLabel: "New cards" });
      BF.charts.bars(document.getElementById("scan-chart"), mk("scans"), { title: "QR scans per day", valueLabel: "Scans" });
      BF.observeReveal(root);
    } catch (err) {
      root.innerHTML = head + '<div class="notice notice--error"><div>' + esc(err.message) + "</div></div>";
    }
  });
})(window.BF);
