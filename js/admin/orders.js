/* ==========================================================================
   BONFREE — Admin Orders (admin/orders.html)
   ========================================================================== */
(function (BF) {
  "use strict";
  var A = BF.admin;
  var esc = BF.esc;

  var allOrders = [];

  function statusBadge(s) {
    if (s === "paid") return '<span class="order-status-paid">Paid</span>';
    if (s === "pending_cod") return '<span class="order-status-cod">Pending COD</span>';
    if (s === "fulfilled") return '<span class="order-status-fulfilled">Fulfilled</span>';
    return '<span class="order-status-cancelled">' + esc(s || "—") + '</span>';
  }

  function parseItems(raw) {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    try { return JSON.parse(raw); } catch (e) { return []; }
  }

  function formatDate(iso) {
    if (!iso) return "—";
    return new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  function renderTable(orders) {
    var wrap = document.getElementById("orders-table-wrap");
    if (!orders.length) {
      wrap.innerHTML = '<p class="muted">No orders yet.</p>';
      return;
    }
    allOrders = orders;
    var rows = orders.map(function (o, idx) {
      var items = parseItems(o.items);
      return '<tr class="is-clickable" data-idx="' + idx + '">' +
        '<td><strong>' + esc(o.ref || "—") + '</strong></td>' +
        '<td>' + esc(o.customer_name || "—") + '</td>' +
        '<td>' + esc(o.customer_phone || "—") + '</td>' +
        '<td style="text-align:center">' + items.length + '</td>' +
        '<td>₹' + Number(o.subtotal || 0).toLocaleString("en-IN") + '</td>' +
        '<td>' + esc(o.payment_method || "—") + '</td>' +
        '<td>' + statusBadge(o.payment_status) + '</td>' +
        '<td style="font-size:.82rem">' + formatDate(o.created_at) + '</td>' +
        '<td><button type="button" class="btn btn-outline btn-sm" data-fulfill="' + idx + '">Mark Fulfilled</button></td>' +
        '</tr>' +
        '<tr class="order-expand-row" id="expand-' + idx + '" style="display:none">' +
        '<td class="order-detail-cell" colspan="9">' +
          (items.length ? items.map(function (i) {
            return '• ' + esc(i.title || i.name || "Item") + ' × ' + (i.qty || 1) + ' — ₹' + Number((i.price || 0) * (i.qty || 1)).toLocaleString("en-IN");
          }).join('<br>') : 'No item details.') +
          (o.customer_email ? '<br><em>Email: ' + esc(o.customer_email) + '</em>' : '') +
        '</td></tr>';
    }).join("");

    wrap.innerHTML = '<div class="dt-wrap"><table class="dt"><thead><tr>' +
      '<th>Ref</th><th>Name</th><th>Phone</th><th>Items</th><th>Total</th>' +
      '<th>Method</th><th>Status</th><th>Date</th><th>Action</th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table></div>';

    wrap.querySelectorAll("tr.is-clickable").forEach(function (tr) {
      tr.addEventListener("click", function (e) {
        if (e.target.closest("button")) return;
        var idx = tr.dataset.idx;
        var exp = document.getElementById("expand-" + idx);
        if (exp) exp.style.display = exp.style.display === "none" ? "" : "none";
      });
    });

    wrap.querySelectorAll("[data-fulfill]").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        markFulfilled(Number(btn.dataset.fulfill));
      });
    });
  }

  async function markFulfilled(idx) {
    var order = allOrders[idx];
    if (!order) return;
    var res = await BF.sb.from("orders").update({ payment_status: "fulfilled" }).eq("id", order.id);
    if (res.error) { BF.toast("Error: " + res.error.message, "error"); return; }
    BF.toast("Marked as fulfilled.", "success");
    loadOrders();
  }

  function loadLocalOrders() {
    try { return JSON.parse(localStorage.getItem("bf_orders") || "[]"); } catch (e) { return []; }
  }

  async function loadOrders() {
    var wrap = document.getElementById("orders-table-wrap");
    wrap.innerHTML = '<p class="muted">Loading…</p>';
    var res = await BF.sb.from("orders").select("*").order("created_at", { ascending: false });
    if (res.error) {
      // Fall back to localStorage orders saved on this device
      var local = loadLocalOrders();
      if (local.length) { renderTable(local); return; }
      wrap.innerHTML = '<p class="muted">No orders yet.</p>';
      return;
    }
    var sbOrders = res.data || [];
    // Merge with any local orders not yet in Supabase
    var sbRefs = new Set(sbOrders.map(function (o) { return o.ref; }));
    var extra = loadLocalOrders().filter(function (o) { return !sbRefs.has(o.ref); });
    renderTable(extra.concat(sbOrders));
  }

  document.addEventListener("DOMContentLoaded", async function () {
    if (!await A.init({ page: "orders", title: "Orders", permission: "manage_content" })) return;
    loadOrders();
    var btn = document.getElementById("btn-refresh-orders");
    if (btn) btn.addEventListener("click", loadOrders);
  });
})(window.BF);
