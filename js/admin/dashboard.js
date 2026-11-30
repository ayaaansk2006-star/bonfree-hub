/* ==========================================================================
   BONFREE-HUB — Admin overview (admin/dashboard.html)
   ========================================================================== */
(function (BF) {
  "use strict";
  var A = BF.admin, esc = BF.esc;

  function quickActions() {
    var items = [
      { perm: ["award_stamps", "process_redemptions"], href: "scanner.html", title: "Open QR scanner", sub: "Scan a member card and award stamps" },
      { perm: "process_redemptions", href: "redemptions.html", title: "Redemptions", sub: "Complete reward requests in store" },
      { perm: "view_customers", href: "customers.html", title: "Find a customer", sub: "Search members and history" },
      { perm: "manage_rewards", href: "rewards.html", title: "Rewards", sub: "Create and issue rewards" }
    ].filter(function (i) { return A.can(i.perm); });
    if (!items.length) return "";
    return '<div class="stat-grid">' + items.map(function (i) {
      return '<a class="stat-card" href="' + i.href + '" style="display:block"><div class="stat-card__label">Quick action</div>' +
        '<div style="font-family:var(--font-display);font-size:1.5rem;margin-top:6px">' + esc(i.title) + ' →</div><div class="stat-card__sub">' + esc(i.sub) + "</div></a>";
    }).join("") + "</div>";
  }

  function stat(label, value, sub, dark) {
    return '<div class="stat-card' + (dark ? " stat-card--dark" : "") + '"><div class="stat-card__label">' + esc(label) +
      '</div><div class="stat-card__value" data-count="' + (Number(value) || 0) + '">0</div><div class="stat-card__sub">' + esc(sub || "") + "</div></div>";
  }

  document.addEventListener("DOMContentLoaded", async function () {
    var access = await A.init({ page: "dashboard", title: "Overview" });
    if (!access) return;
    var root = document.getElementById("overview");
    var first = (access.full_name || "").split(" ")[0];
    var head = '<div class="page-actions"><p class="muted">Welcome back' + (first ? ", " + esc(first) : "") + ". " +
      new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }) + "</p></div>";

    if (!A.can("view_reports")) {
      root.innerHTML = head + quickActions();
      return;
    }

    root.innerHTML = head + '<div class="a-card"><p class="muted">Loading overview…</p></div>';
    try {
      var d = await A.rpc("admin_overview");
      root.innerHTML = head +
        '<div class="stat-grid">' +
          stat("Registered customers", d.total_customers, "All-time members", true) +
          stat("Active customers", d.active_customers, "Earned stamps in last 90 days") +
          stat("Loyalty cards", d.total_cards, A.num(d.completed_cards) + " completed") +
          stat("Stamps issued", d.stamps_issued, "All-time") +
          stat("Rewards unlocked", d.rewards_unlocked, "Vouchers issued") +
          stat("Rewards redeemed", d.rewards_redeemed, A.num(d.pending_redemptions) + " awaiting staff") +
          stat("Qualifying purchases", d.qualifying_purchases, A.money(d.purchase_value) + " total value") +
          stat("Pending redemptions", d.pending_redemptions, "Customer requests to complete") +
        "</div>" +
        quickActions() +
        '<div class="two-col">' +
          '<section class="a-card"><div class="a-card__head"><div><h2 class="a-card__title">Customer growth</h2><p class="a-card__sub">New registrations per day, last 30 days</p></div></div><div id="growth-chart"></div></section>' +
          '<section class="a-card"><div class="a-card__head"><h2 class="a-card__title">Recent registrations</h2><a class="link-underline" href="customers.html" style="font-size:.85rem">All customers</a></div>' +
            '<div class="dt-wrap"><table class="dt"><tbody>' +
            (d.recent_customers.length ? d.recent_customers.map(function (c) {
              return '<tr><td><a class="cell-main link-underline" href="customers.html?id=' + esc(c.id) + '">' + esc(c.full_name) + '</a><span class="cell-sub">' + esc(c.membership_id) + '</span></td><td class="num muted">' + A.date(c.created_at) + "</td></tr>";
            }).join("") : '<tr><td><div class="dt-empty">No customers yet.</div></td></tr>') +
            "</tbody></table></div></section>" +
        "</div>" +
        '<section class="a-card"><div class="a-card__head"><h2 class="a-card__title">Recent stamp transactions</h2><a class="link-underline" href="stamps.html" style="font-size:.85rem">View all</a></div>' +
          '<div class="dt-wrap"><table class="dt"><thead><tr><th>Date</th><th>Customer</th><th>Receipt</th><th class="num" style="text-align:right">Amount</th><th class="num" style="text-align:right">Stamps</th><th>Staff</th><th>Status</th></tr></thead><tbody>' +
          (d.recent_transactions.length ? d.recent_transactions.map(function (t) {
            return '<tr><td class="nowrap">' + A.date(t.created_at, true) + '</td><td><span class="cell-main">' + esc(t.customer_name) + '</span><span class="cell-sub">' + esc(t.membership_id) + "</span></td><td>" +
              esc(t.purchase_reference) + '</td><td class="num">' + A.money(t.purchase_amount) + '</td><td class="num">+' + esc(t.stamps_awarded) + "</td><td>" + esc(t.staff_name || "—") + "</td><td>" + A.badge(t.status) + "</td></tr>";
          }).join("") : '<tr><td colspan="7"><div class="dt-empty">No stamps awarded yet. Use the QR scanner to award the first stamp.</div></td></tr>') +
          "</tbody></table></div></section>" +
        '<section class="a-card"><div class="a-card__head"><h2 class="a-card__title">Reward redemption activity</h2><a class="link-underline" href="redemptions.html" style="font-size:.85rem">Redemptions</a></div>' +
          '<div class="dt-wrap"><table class="dt"><thead><tr><th>Customer</th><th>Reward</th><th>Voucher</th><th>Status</th><th>When</th><th>Staff</th></tr></thead><tbody>' +
          (d.recent_redemptions.length ? d.recent_redemptions.map(function (r) {
            return "<tr><td>" + esc(r.customer_name) + "</td><td>" + esc(r.reward_title) + '</td><td><span class="voucher-code">' + esc(r.voucher_code) + "</span></td><td>" + A.badge(r.status) +
              '</td><td class="nowrap">' + A.date(r.redeemed_at || r.requested_at, true) + "</td><td>" + esc(r.redeemed_by_name || "—") + "</td></tr>";
          }).join("") : '<tr><td colspan="6"><div class="dt-empty">No redemptions yet.</div></td></tr>') +
          "</tbody></table></div></section>";

      BF.charts.bars(document.getElementById("growth-chart"), d.growth.map(function (g) {
        return { label: BF.charts.shortDate(g.day), title: A.date(g.day), value: Number(g.registrations) };
      }), { title: "New registrations per day", valueLabel: "Registrations" });
      BF.observeReveal(root);
    } catch (err) {
      root.innerHTML = head + '<div class="notice notice--error"><div>' + esc(err.message) + "</div></div>";
    }
  });
})(window.BF);
