/* ==========================================================================
   BONFREE-HUB — Admin core
   --------------------------------------------------------------------------
   Shared by every page in /admin. Provides:

     BF.admin.init({ page, title, permission })   → access object or null
         Renders the sidebar/topbar, checks the user is signed-in staff with
         the required permission, and loads store settings.
     BF.admin.can(permission)                     → boolean
     BF.admin.rpc(name, args)                     → data (throws friendly Error)
     BF.admin.query(promise)                      → data (throws friendly Error)
     BF.admin.DataTable(options)                  → server-side table with
                                                    search/filter/sort/paging/CSV
     BF.admin.openForm(options)                   → modal form builder
     BF.admin.confirm(options)                    → Promise<false | {value}>
     BF.admin.modal(options)                      → generic modal
     BF.admin.downloadCSV(name, rows, columns)    → CSV export
     BF.admin.badge(status) / .money() / .date()  → formatting helpers
     BF.charts.bars(el, data, opts) / .line(...)  → small SVG charts

   SECURITY NOTE: hiding a menu item is only for convenience. Every action is
   re-checked in the database (RLS + permission checks inside functions).
   ========================================================================== */

window.BF = window.BF || {};

(function (BF) {
  "use strict";

  var esc = BF.esc;
  var A = BF.admin = {};
  A.access = null;

  /* ---------------- Navigation (permission-aware) ---------------- */
  var ICON = {
    overview: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="7" height="9"/><rect x="14" y="3" width="7" height="5"/><rect x="14" y="12" width="7" height="9"/><rect x="3" y="16" width="7" height="5"/></svg>',
    customers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.5a3.5 3.5 0 0 1 0 7M18 14c2.2.6 3.5 2.8 3.5 6"/></svg>',
    loyalty: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2.5" y="5" width="19" height="14" rx="2"/><circle cx="7.5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="16.5" cy="12" r="1.6"/></svg>',
    scanner: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 8V4h4M17 4h4v4M21 16v4h-4M7 20H3v-4M7 12h10"/></svg>',
    stamps: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.5l2.5 2.5 5-5.5"/></svg>',
    rewards: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="8" width="18" height="13" rx="1"/><path d="M3 12h18M12 8v13M12 8S10.5 3 7.8 3.6C5.5 4.1 6.4 8 12 8zM12 8s1.5-5 4.2-4.4C18.5 4.1 17.6 8 12 8z"/></svg>',
    redemptions: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><path d="M8 9.5l2 2 4-4"/></svg>',
    purchases: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M6 2.5h12v19l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/></svg>',
    staff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>',
    campaigns: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 10v4h3l7 4V6L6 10zM16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
    surveys: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
    analytics: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 20h18M6 16v-4M10.5 16V8M15 16v-6M19.5 16V5"/></svg>',
    reports: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h6"/></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    content: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M8 13h8M8 16h5"/></svg>',
    qr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 17h4v4h-4"/></svg>',
    feedback: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M12 3l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.4l-5.2 2.8 1-5.9L3.5 9.2l5.9-.8z"/></svg>',
    audit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M9 4h6M9 4a2 2 0 0 0-2 2h10a2 2 0 0 0-2-2M7 6H5v15h14V6h-2M9 12l2 2 4-4M9 17h6"/></svg>',
    logout: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>',
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="4" y="10" width="16" height="11" rx="1.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>',
    plug: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0zM12 18v4"/></svg>',
    hanger: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M12 4a2 2 0 0 1 2 2c0 1.1-.9 2-2 2m0 0L3 14h18L12 8z"/><path d="M3 14h18v2H3z"/></svg>'
  };
  A.ICON = ICON;

  // perm: null = any staff; string or array (any of)
  var NAV = [
    { group: "Main" },
    { key: "dashboard",   label: "Overview",           href: "dashboard.html",   icon: "overview",    perm: null },
    { key: "desk",        label: "Staff Desk (till)",  href: "../staff/",        icon: "scanner",     perm: ["award_stamps", "process_redemptions"] },
    { key: "customers",   label: "Customers",          href: "customers.html",   icon: "customers",   perm: "view_customers" },
    { group: "Loyalty" },
    { key: "loyalty",     label: "Stamp Card Rules",   href: "loyalty.html",     icon: "loyalty",     perm: "manage_programmes" },
    { key: "rewards",     label: "Rewards",            href: "rewards.html",     icon: "rewards",     perm: "manage_rewards" },
    { key: "stamps",      label: "Transactions",       href: "stamps.html",      icon: "stamps",      perm: ["award_stamps", "view_reports", "view_customers"] },
    { key: "redemptions", label: "Redemptions",        href: "redemptions.html", icon: "redemptions", perm: "process_redemptions", badge: "pending" },
    { key: "purchases",   label: "Purchase Records",   href: "purchases.html",   icon: "purchases",   perm: ["award_stamps", "view_reports", "view_customers"] },
    { group: "Store" },
    { key: "products", label: "Products", href: "products.html", icon: "hanger",    perm: "manage_content" },
    { key: "orders",   label: "Orders",   href: "orders.html",   icon: "purchases", perm: "manage_content" },
    { group: "Marketing" },
    { key: "discount-ai", label: "Discount AI",          href: "discount-ai.html", icon: "plug",        perm: "manage_campaigns" },
    { key: "campaigns",   label: "Offers & Campaigns", href: "campaigns.html",   icon: "campaigns",   perm: "manage_campaigns" },
    { key: "content",     label: "Website Content",    href: "content.html",     icon: "content",     perm: "manage_content" },
    { key: "qr",          label: "Store QR Codes",     href: "qr-codes.html",    icon: "qr",          perm: null },
    { key: "feedback",    label: "Customer Feedback",  href: "feedback.html",    icon: "feedback",    perm: "view_feedback", badge: "feedback" },
    { key: "surveys",     label: "Surveys",            href: "surveys.html",     icon: "surveys",     perm: "manage_surveys" },
    { group: "Insights" },
    { key: "analytics",   label: "Analytics",          href: "analytics.html",   icon: "analytics",   perm: "view_reports" },
    { key: "reports",     label: "Reports & Exports",  href: "reports.html",     icon: "reports",     perm: "view_reports" },
    { group: "Administration" },
    { key: "staff",       label: "Staff Management",   href: "staff.html",       icon: "staff",       perm: "manage_staff" },
    { key: "audit",       label: "Audit Log",          href: "audit.html",       icon: "audit",       perm: "manage_staff" },
    { key: "settings",    label: "Settings",           href: "settings.html",    icon: "settings",    perm: null }
  ];

  A.PERMISSIONS = [
    { key: "award_stamps",        label: "Scan QR & award stamps" },
    { key: "process_redemptions", label: "Process reward redemptions" },
    { key: "view_customers",      label: "View customers" },
    { key: "manage_customers",    label: "Edit / deactivate customers & phones" },
    { key: "manage_programmes",   label: "Manage stamp card rules" },
    { key: "manage_rewards",      label: "Manage & issue rewards" },
    { key: "manage_campaigns",    label: "Manage offers & campaigns" },
    { key: "manage_surveys",      label: "Manage surveys & see responses" },
    { key: "manage_content",      label: "Edit website content & drops" },
    { key: "view_feedback",       label: "Read customer feedback" },
    { key: "view_reports",        label: "View analytics & reports" }
  ];

  A.can = function (perm) {
    if (!perm) return Boolean(A.access);
    var perms = (A.access && A.access.permissions) || [];
    if (Array.isArray(perm)) return perm.some(function (p) { return perms.indexOf(p) > -1; });
    return perms.indexOf(perm) > -1;
  };

  /* ---------------- Shell rendering ---------------- */
  function renderShell(page, title) {
    var root = document.getElementById("admin-app");
    var content = document.getElementById("admin-content");
    var html = "";
    NAV.forEach(function (n) {
      if (n.group) { html += '<div class="admin-nav__label">' + esc(n.group) + "</div>"; return; }
      if (A.access && !A.can(n.perm)) return;
      html += '<a href="' + n.href + '"' + (n.key === page ? ' aria-current="page"' : "") + ">" + ICON[n.icon] +
        "<span>" + esc(n.label) + "</span>" + (n.badge ? '<span class="nav-badge" data-nav-badge="' + n.badge + '" hidden></span>' : "") + "</a>";
    });
    // Remove empty group labels (all items hidden)
    var tmp = document.createElement("div");
    tmp.innerHTML = html;
    tmp.querySelectorAll(".admin-nav__label").forEach(function (l) {
      var next = l.nextElementSibling;
      if (!next || next.classList.contains("admin-nav__label")) l.remove();
    });

    var name = (A.access && A.access.full_name) || "";
    var initials = name.split(" ").map(function (w) { return w.charAt(0); }).join("").slice(0, 2).toUpperCase() || "BH";
    var roleLabel = A.access ? (A.access.role === "admin" ? "Administrator" : (A.access.job_title || "Staff")) : "";

    root.innerHTML =
      '<div class="admin-shell">' +
        '<aside class="admin-sidebar" id="admin-sidebar" aria-label="Admin navigation">' +
          '<a class="admin-brand" href="dashboard.html"><img src="../assets/brand/logo.png" alt="BONFREE" width="421" height="267"></a>' +
          '<div class="admin-sidebar__tag">Loyalty HQ</div>' +
          '<nav class="admin-nav">' + tmp.innerHTML + "</nav>" +
          '<div class="admin-sidebar__foot">' +
            (A.access ? '<a href="../index.html" target="_blank" rel="noopener">View website ↗</a><a href="#" data-admin-logout>' + ICON.logout + " Logout</a>" : '<a href="../index.html">← Back to website</a>') +
          "</div>" +
        "</aside>" +
        '<div class="admin-main">' +
          '<header class="admin-topbar">' +
            '<div class="admin-topbar__left">' +
              '<button class="admin-menu-btn" type="button" aria-label="Open menu" aria-controls="admin-sidebar" aria-expanded="false">' + ICON.menu + "</button>" +
              "<h1>" + esc(title) + "</h1>" +
            "</div>" +
            (A.access ? '<div class="admin-user"><div class="admin-user__meta"><strong>' + esc(name) + "</strong><span>" + esc(roleLabel) +
              '</span></div><div class="admin-user__avatar" aria-hidden="true">' + esc(initials) + "</div></div>" : "") +
          "</header>" +
          '<main class="admin-content" id="main"></main>' +
        "</div>" +
      "</div>";

    // Move the page's own content into the shell
    var main = root.querySelector("#main");
    if (content) { while (content.firstChild) main.appendChild(content.firstChild); content.remove(); }

    var btn = root.querySelector(".admin-menu-btn");
    btn.addEventListener("click", function () {
      var open = document.body.classList.toggle("admin-open");
      btn.setAttribute("aria-expanded", String(open));
      var bd = document.querySelector(".admin-backdrop");
      if (open && !bd) {
        bd = document.createElement("div");
        bd.className = "admin-backdrop";
        bd.addEventListener("click", function () { btn.click(); });
        document.body.appendChild(bd);
      } else if (!open && bd) bd.remove();
    });
    root.addEventListener("click", function (e) {
      if (e.target.closest("[data-admin-logout]")) { e.preventDefault(); BF.signOut("login.html"); }
    });
  }

  function statePage(icon, title, html) {
    var main = document.getElementById("main");
    main.innerHTML = '<div class="state-page">' + ICON[icon] + "<h2>" + esc(title) + "</h2>" + html + "</div>";
  }

  /**
   * Boot an admin page. Returns the access object, or null if the page
   * must not render (not configured / not signed in / not permitted).
   */
  A.init = async function (opts) {
    opts = opts || {};
    document.title = opts.title + " — BONFREE Admin";

    if (!BF.isConfigured || !BF.sb) {
      renderShell(opts.page, opts.title);
      statePage("plug", "Connect Supabase to use the admin panel",
        "<p class='muted'>The admin panel works with live data only. Add your Supabase URL and anon key to <code>js/config.js</code>, run <code>supabase/schema.sql</code> and <code>supabase/seed.sql</code>, then sign in.</p>" +
        "<p class='muted'>Full instructions are in <code>SETUP.md</code>.</p>");
      return null;
    }

    var user = await BF.getUser();
    if (!user) {
      location.replace("login.html?next=" + encodeURIComponent(location.pathname.split("/").pop()));
      return null;
    }

    var res = await BF.sb.rpc("my_access");
    if (res.error) {
      renderShell(opts.page, opts.title);
      statePage("plug", "Database not ready", "<p class='muted'>" + esc(BF.friendlyError(res.error)) + "</p><p class='muted'>Have you run <code>supabase/schema.sql</code>?</p>");
      return null;
    }
    var access = res.data || {};
    if (!(access.role === "admin" || access.role === "staff") || !access.is_active || !access.staff_active) {
      await BF.sb.auth.signOut();
      location.replace("login.html?denied=1");
      return null;
    }
    A.access = access;
    renderShell(opts.page, opts.title);
    BF.loadSettings();
    refreshPendingBadge();
    refreshFeedbackBadge();

    if (opts.permission && !A.can(opts.permission)) {
      statePage("lock", "You don't have access to this page",
        "<p class='muted'>Ask an administrator to grant the required permission in Staff Management.</p><a class='btn btn-outline' href='dashboard.html'>Back to overview</a>");
      return null;
    }
    return access;
  };

  async function refreshPendingBadge() {
    var el = document.querySelector('[data-nav-badge="pending"]');
    if (!el || !A.can("process_redemptions")) return;
    var res = await BF.sb.from("customer_rewards").select("id", { count: "exact", head: true }).eq("status", "redemption_requested");
    if (!res.error && res.count) { el.textContent = res.count; el.hidden = false; }
  }
  A.refreshPendingBadge = refreshPendingBadge;
  async function refreshFeedbackBadge() {
    var el = document.querySelector('[data-nav-badge="feedback"]');
    if (!el || !A.can("view_feedback")) return;
    var res = await BF.sb.from("feedback").select("id", { count: "exact", head: true }).eq("status", "new");
    if (!res.error && res.count) { el.textContent = res.count; el.hidden = false; }
  }

  /* ---------------- Data helpers ---------------- */
  function toError(err) {
    var e = new Error(BF.friendlyError(err));
    e.code = err && (err.hint || err.code);
    return e;
  }
  A.rpc = async function (name, args) {
    var res = await BF.sb.rpc(name, args || {});
    if (res.error) throw toError(res.error);
    return res.data;
  };
  A.query = async function (promise) {
    var res = await promise;
    if (res.error) throw toError(res.error);
    return res;
  };
  // Make free text safe for PostgREST "or=(…ilike…)" filters.
  A.cleanSearch = function (s) {
    return String(s || "").replace(/[,()*%\\"'.:]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  };

  /* ---------------- Formatting ---------------- */
  A.money = function (n) { return BF.formatMoney(n); };
  A.date = function (iso, time) { return BF.formatDate(iso, time); };
  A.mask = function (p) { p = String(p || ""); return p.length > 10 ? p.slice(0, p.length - 10) + " ••••• •" + p.slice(-4) : (p ? "••••" + p.slice(-4) : ""); };
  /** Best display label for a customer row (phone-only customers have no name). */
  A.who = function (r, full) {
    var phone = r.phone || r.customer_phone;
    return r.full_name || r.customer_name || (phone ? (full ? phone : A.mask(phone)) : "") || r.membership_id || "—";
  };
  A.num = function (n) { return (Number(n) || 0).toLocaleString(); };
  A.badge = function (status) {
    var map = {
      completed: ["success", "Completed"], reversed: ["danger", "Reversed"],
      unlocked: ["dark", "Unlocked"], redemption_requested: ["warning", "Requested"],
      redeemed: ["success", "Redeemed"], expired: ["", "Expired"], cancelled: ["danger", "Cancelled"],
      active: ["success", "Active"], inactive: ["", "Inactive"], scheduled: ["warning", "Scheduled"], ended: ["", "Ended"],
      admin: ["dark", "Admin"], staff: ["", "Staff"], qualified: ["success", "Qualifying"], not_qualified: ["", "Not qualifying"]
    };
    var m = map[status] || ["", status || "—"];
    return '<span class="badge' + (m[0] ? " badge--" + m[0] : "") + '">' + esc(m[1]) + "</span>";
  };
  A.windowStatus = function (isActive, start, end) {
    var now = Date.now();
    if (!isActive) return "inactive";
    if (start && new Date(start).getTime() > now) return "scheduled";
    if (end && new Date(end).getTime() <= now) return "ended";
    return "active";
  };
  A.miniProgress = function (have, need) {
    if (!need) return '<span class="muted">—</span>';
    var pct = Math.min(100, Math.round((have / need) * 100));
    return '<span class="mini-progress"><span class="mini-progress__bar"><span style="width:' + pct + '%"></span></span>' + have + "/" + need + "</span>";
  };
  // ISO → value for <input type="datetime-local"> in local time
  A.toLocalInput = function (iso) {
    if (!iso) return "";
    var d = new Date(iso);
    var pad = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
  };
  A.fromLocalInput = function (v) { return v ? new Date(v).toISOString() : null; };

  /* ---------------- CSV ---------------- */
  A.downloadCSV = function (filename, rows, columns) {
    var cols = columns || Object.keys(rows[0] || {}).map(function (k) { return { key: k, label: k }; });
    var cell = function (v) {
      if (v == null) v = "";
      if (typeof v === "object") v = JSON.stringify(v);
      v = String(v);
      // Neutralise spreadsheet formula injection (=, +, -, @ at the start)
      if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;
      return '"' + v.replace(/"/g, '""') + '"';
    };
    var lines = [cols.map(function (c) { return cell(c.label); }).join(",")];
    rows.forEach(function (r) {
      lines.push(cols.map(function (c) { return cell(c.csv ? c.csv(r) : r[c.key]); }).join(","));
    });
    var blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename.replace(/[^a-z0-9_.-]/gi, "_") + ".csv";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };

  /* ---------------- Modal ---------------- */
  A.modal = function (opts) {
    var wrap = document.createElement("div");
    wrap.className = "a-modal";
    wrap.setAttribute("role", "dialog");
    wrap.setAttribute("aria-modal", "true");
    wrap.innerHTML =
      '<div class="a-modal__box' + (opts.size ? " a-modal__box--" + opts.size : "") + '">' +
        '<div class="a-modal__head"><h2>' + esc(opts.title || "") + '</h2><button type="button" class="a-modal__close" aria-label="Close">&times;</button></div>' +
        '<div class="a-modal__body"></div>' +
        (opts.footer ? '<div class="a-modal__foot">' + opts.footer + "</div>" : "") +
      "</div>";
    var body = wrap.querySelector(".a-modal__body");
    if (typeof opts.body === "string") body.innerHTML = opts.body; else if (opts.body) body.appendChild(opts.body);
    var prevFocus = document.activeElement;
    function close() {
      wrap.remove();
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      if (prevFocus && prevFocus.focus) prevFocus.focus();
      if (opts.onClose) opts.onClose();
    }
    function onKey(e) { if (e.key === "Escape") close(); }
    wrap.querySelector(".a-modal__close").addEventListener("click", close);
    wrap.addEventListener("mousedown", function (e) { if (e.target === wrap) close(); });
    document.addEventListener("keydown", onKey);
    document.body.appendChild(wrap);
    document.body.style.overflow = "hidden";
    var first = wrap.querySelector("input:not([type=hidden]):not([readonly]), select, textarea, button:not(.a-modal__close)");
    if (first) first.focus();
    return { el: wrap, body: body, close: close };
  };

  /**
   * Confirmation dialog. With opts.input = { label, required, placeholder }
   * resolves to { value } — otherwise to true/false.
   */
  A.confirm = function (opts) {
    return new Promise(function (resolve) {
      var done = false;
      var input = opts.input
        ? '<div class="field" style="margin-top:var(--space-4)"><label for="confirm-input">' + esc(opts.input.label) + '</label>' +
          '<textarea id="confirm-input" rows="3" maxlength="300" placeholder="' + esc(opts.input.placeholder || "") + '"></textarea><p class="field__error"></p></div>'
        : "";
      var m = A.modal({
        title: opts.title || "Are you sure?", size: "sm",
        body: "<p>" + esc(opts.message || "") + "</p>" + input,
        footer: '<button type="button" class="btn btn-outline btn-sm" data-cancel>Cancel</button>' +
                '<button type="button" class="btn ' + (opts.danger ? "btn-danger" : "btn-primary") + ' btn-sm" data-ok>' + esc(opts.confirmLabel || "Confirm") + "</button>",
        onClose: function () { if (!done) resolve(false); }
      });
      m.el.querySelector("[data-cancel]").addEventListener("click", function () { m.close(); });
      m.el.querySelector("[data-ok]").addEventListener("click", function () {
        if (opts.input) {
          var v = m.el.querySelector("#confirm-input").value.trim();
          if (opts.input.required && v.length < 3) {
            m.el.querySelector(".field__error").textContent = "Please enter at least 3 characters.";
            m.el.querySelector(".field").classList.add("has-error");
            return;
          }
          done = true; m.close(); resolve({ value: v });
        } else { done = true; m.close(); resolve(true); }
      });
    });
  };

  /**
   * Modal form builder.
   * fields: [{ name, label, type, required, options:[{value,label}], value, min, max, step,
   *            maxlength, placeholder, hint, full, readonly }]
   * type: text | email | number | textarea | select | checkbox | checkboxes | date | datetime-local | html
   * validate(values) → { fieldName: "error" }
   * onSubmit(values) → Promise (throw to show error)
   */
  A.openForm = function (opts) {
    var form = document.createElement("form");
    form.className = "form";
    form.noValidate = true;
    var html = '<div class="form-status" hidden></div><div class="form-grid">';
    (opts.fields || []).forEach(function (f, i) {
      var id = "ff-" + f.name + "-" + i;
      var full = f.full || f.type === "textarea" || f.type === "checkboxes" || f.type === "html" ? " field--full" : "";
      if (f.type === "html") { html += '<div class="field' + full + '">' + f.html + "</div>"; return; }
      var val = f.value == null ? "" : f.value;
      var common = ' id="' + id + '" name="' + esc(f.name) + '"' + (f.required ? " required" : "") + (f.readonly ? " readonly" : "") +
        (f.maxlength ? ' maxlength="' + f.maxlength + '"' : "") + (f.placeholder ? ' placeholder="' + esc(f.placeholder) + '"' : "");
      var input;
      if (f.type === "textarea") {
        input = "<textarea" + common + ' rows="' + (f.rows || 3) + '">' + esc(val) + "</textarea>";
      } else if (f.type === "select") {
        input = "<select" + common + ">" + (f.options || []).map(function (o) {
          return '<option value="' + esc(o.value) + '"' + (String(o.value) === String(val) ? " selected" : "") + ">" + esc(o.label) + "</option>";
        }).join("") + "</select>";
      } else if (f.type === "checkbox") {
        html += '<div class="field' + full + '"><label class="check"><input type="checkbox"' + common + (val ? " checked" : "") + "><span>" + esc(f.label) + "</span></label>" +
          (f.hint ? '<p class="field__hint">' + esc(f.hint) + "</p>" : "") + '<p class="field__error"></p></div>';
        return;
      } else if (f.type === "checkboxes") {
        var selected = Array.isArray(val) ? val : [];
        input = '<div class="checkbox-grid">' + (f.options || []).map(function (o) {
          return '<label class="check"><input type="checkbox" name="' + esc(f.name) + '" value="' + esc(o.value) + '"' +
            (selected.indexOf(o.value) > -1 ? " checked" : "") + "><span>" + esc(o.label) + "</span></label>";
        }).join("") + "</div>";
      } else {
        input = '<input type="' + (f.type || "text") + '"' + common + ' value="' + esc(val) + '"' +
          (f.min != null ? ' min="' + f.min + '"' : "") + (f.max != null ? ' max="' + f.max + '"' : "") + (f.step != null ? ' step="' + f.step + '"' : "") +
          (f.type === "number" ? ' inputmode="decimal"' : "") + ">";
      }
      html += '<div class="field' + full + '"><label for="' + id + '">' + esc(f.label) + (f.required ? '<span class="req">*</span>' : "") + "</label>" +
        input + (f.hint ? '<p class="field__hint">' + esc(f.hint) + "</p>" : "") + '<p class="field__error"></p></div>';
    });
    html += "</div>";
    form.innerHTML = html;

    var m = A.modal({
      title: opts.title, size: opts.size, body: form,
      footer: '<button type="button" class="btn btn-outline btn-sm" data-cancel>Cancel</button>' +
              '<button type="button" class="btn btn-primary btn-sm" data-submit>' + esc(opts.submitLabel || "Save") + "</button>"
    });
    if (opts.onRender) opts.onRender(form, m);

    function values() {
      var out = {};
      (opts.fields || []).forEach(function (f) {
        if (f.type === "html") return;
        if (f.type === "checkboxes") {
          out[f.name] = Array.prototype.map.call(form.querySelectorAll('input[name="' + f.name + '"]:checked'), function (i) { return i.value; });
        } else if (f.type === "checkbox") {
          out[f.name] = form.elements[f.name].checked;
        } else {
          var v = form.elements[f.name].value;
          out[f.name] = typeof v === "string" ? v.trim() : v;
        }
      });
      return out;
    }

    function showErrors(errors) {
      form.querySelectorAll(".field").forEach(function (fd) { fd.classList.remove("has-error"); var e = fd.querySelector(".field__error"); if (e) e.textContent = ""; });
      var first = null, any = false;
      Object.keys(errors || {}).forEach(function (name) {
        if (!errors[name]) return;
        any = true;
        var input = form.querySelector('[name="' + name + '"]');
        if (!input) { BF.form.showStatus(form, "error", "<div>" + esc(errors[name]) + "</div>"); return; }
        var fd = input.closest(".field");
        fd.classList.add("has-error");
        fd.querySelector(".field__error").textContent = errors[name];
        if (!first) first = input;
      });
      if (first) first.focus();
      return !any;
    }

    async function submit() {
      BF.form.clearStatus(form);
      var v = values();
      // Built-in required checks, then custom validation
      var errors = {};
      (opts.fields || []).forEach(function (f) {
        if (f.required && f.type !== "checkbox" && f.type !== "checkboxes" && f.type !== "html" && (v[f.name] === "" || v[f.name] == null)) errors[f.name] = f.label + " is required.";
        if (f.type === "number" && v[f.name] !== "" && v[f.name] != null) {
          var n = Number(v[f.name]);
          if (!isFinite(n)) errors[f.name] = "Enter a number.";
          else if (f.min != null && n < f.min) errors[f.name] = "Must be at least " + f.min + ".";
          else if (f.max != null && n > f.max) errors[f.name] = "Must be " + f.max + " or less.";
          else if (f.integer && Math.floor(n) !== n) errors[f.name] = "Must be a whole number.";
        }
      });
      if (opts.validate) Object.assign(errors, opts.validate(v) || {});
      if (!showErrors(errors)) return;

      var btn = m.el.querySelector("[data-submit]");
      BF.form.setLoading(btn, true, "Saving");
      try {
        await opts.onSubmit(v);
        m.close();
      } catch (err) {
        BF.form.showStatus(form, "error", "<div>" + esc(err.message || BF.friendlyError(err)) + "</div>");
        BF.form.setLoading(btn, false);
      }
    }
    m.el.querySelector("[data-submit]").addEventListener("click", submit);
    m.el.querySelector("[data-cancel]").addEventListener("click", function () { m.close(); });
    form.addEventListener("submit", function (e) { e.preventDefault(); submit(); });
    form.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && e.target.tagName === "INPUT" && e.target.type !== "checkbox") { e.preventDefault(); submit(); }
    });
    return m;
  };

  /* ---------------- DataTable (server-side) ----------------
     new A.DataTable({
       el, columns: [{ key, label, sortable, render(row), className, csv(row) }],
       fetch: async ({ from, to, search, sort:{key,asc}, filters }) => ({ rows, count }),
       filters: [{ key, label, options:[{value,label}] }],
       searchPlaceholder, pageSize, defaultSort:{key,asc},
       onRowClick(row), exportName, exportFetch: async (params) => rows,
       toolbarExtra: html
     })
  ------------------------------------------------------------ */
  A.DataTable = function (o) {
    var self = this;
    this.o = o;
    this.page = 0;
    this.pageSize = o.pageSize || 15;
    this.search = "";
    this.sort = o.defaultSort || null;
    this.filters = {};
    (o.filters || []).forEach(function (f) { self.filters[f.key] = f.value || ""; });
    this.rows = [];
    this.requestId = 0;

    var filtersHtml = (o.filters || []).map(function (f) {
      return '<select class="dt-filter" data-filter="' + esc(f.key) + '" aria-label="' + esc(f.label) + '">' +
        f.options.map(function (op) { return '<option value="' + esc(op.value) + '"' + (String(op.value) === String(f.value || "") ? " selected" : "") + ">" + esc(op.label) + "</option>"; }).join("") +
        "</select>";
    }).join("");

    o.el.innerHTML =
      '<div class="dt-toolbar">' +
        (o.noSearch ? "" : '<label class="dt-search">' + ICON.search + '<span class="visually-hidden">Search</span><input type="search" placeholder="' + esc(o.searchPlaceholder || "Search…") + '" maxlength="60"></label>') +
        filtersHtml + '<span class="dt-spacer"></span>' + (o.toolbarExtra || "") +
        (o.exportName ? '<button type="button" class="btn btn-outline btn-sm" data-export>Export CSV</button>' : "") +
      "</div>" +
      '<div class="dt-wrap"><table class="dt"><thead><tr>' +
        o.columns.map(function (c) {
          return '<th scope="col"' + (c.sortable ? ' class="sortable" tabindex="0" data-sort="' + esc(c.key) + '" aria-sort="none"' : "") +
            (c.className ? ' style="text-align:' + (c.className.indexOf("num") > -1 ? "right" : "left") + '"' : "") + ">" +
            esc(c.label) + (c.sortable ? '<span class="sort-ind" aria-hidden="true">↕</span>' : "") + "</th>";
        }).join("") +
      "</tr></thead><tbody></tbody></table></div>" +
      '<div class="dt-pager"><span data-info></span><div class="dt-pager__btns">' +
        '<button type="button" data-prev aria-label="Previous page">‹</button><span data-page></span>' +
        '<button type="button" data-next aria-label="Next page">›</button></div></div>';

    this.tbody = o.el.querySelector("tbody");

    var searchInput = o.el.querySelector(".dt-search input");
    var t;
    if (searchInput) searchInput.addEventListener("input", function () {
      clearTimeout(t);
      t = setTimeout(function () { self.search = A.cleanSearch(searchInput.value); self.page = 0; self.load(); }, 300);
    });
    o.el.querySelectorAll("[data-filter]").forEach(function (sel) {
      sel.addEventListener("change", function () { self.filters[sel.dataset.filter] = sel.value; self.page = 0; self.load(); });
    });
    o.el.querySelectorAll("th.sortable").forEach(function (th) {
      var go = function () {
        var key = th.dataset.sort;
        self.sort = { key: key, asc: self.sort && self.sort.key === key ? !self.sort.asc : false };
        self.page = 0; self.load();
      };
      th.addEventListener("click", go);
      th.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    });
    o.el.querySelector("[data-prev]").addEventListener("click", function () { if (self.page > 0) { self.page--; self.load(); } });
    o.el.querySelector("[data-next]").addEventListener("click", function () { self.page++; self.load(); });
    var exp = o.el.querySelector("[data-export]");
    if (exp) exp.addEventListener("click", function () { self.exportCSV(exp); });
    this.tbody.addEventListener("click", function (e) {
      if (!o.onRowClick || e.target.closest("button, a, input, select")) return;
      var tr = e.target.closest("tr[data-i]");
      if (tr) o.onRowClick(self.rows[Number(tr.dataset.i)]);
    });
    this.tbody.addEventListener("keydown", function (e) {
      if (!o.onRowClick || e.key !== "Enter") return;
      var tr = e.target.closest("tr[data-i]");
      if (tr && e.target === tr) o.onRowClick(self.rows[Number(tr.dataset.i)]);
    });
    this.load();
  };

  A.DataTable.prototype.params = function () {
    return { from: this.page * this.pageSize, to: this.page * this.pageSize + this.pageSize - 1, search: this.search, sort: this.sort, filters: this.filters };
  };

  A.DataTable.prototype.load = async function () {
    var self = this, o = this.o, id = ++this.requestId;
    this.tbody.innerHTML = '<tr class="dt-loading"><td colspan="' + o.columns.length + '">Loading…</td></tr>';
    o.el.querySelectorAll("th.sortable").forEach(function (th) {
      th.setAttribute("aria-sort", self.sort && self.sort.key === th.dataset.sort ? (self.sort.asc ? "ascending" : "descending") : "none");
      th.querySelector(".sort-ind").textContent = self.sort && self.sort.key === th.dataset.sort ? (self.sort.asc ? "↑" : "↓") : "↕";
    });
    try {
      var res = await o.fetch(this.params());
      if (id !== this.requestId) return; // a newer request superseded this one
      this.rows = res.rows || [];
      this.count = res.count || 0;
      if (!this.rows.length && this.page > 0) { this.page = Math.max(0, Math.ceil(this.count / this.pageSize) - 1); return this.load(); }
      this.tbody.innerHTML = this.rows.length ? this.rows.map(function (r, i) {
        return '<tr data-i="' + i + '"' + (o.onRowClick ? ' class="is-clickable" tabindex="0"' : "") + ">" + o.columns.map(function (c) {
          var v = c.render ? c.render(r) : esc(r[c.key] == null ? "—" : r[c.key]);
          return "<td" + (c.className ? ' class="' + c.className + '"' : "") + ">" + v + "</td>";
        }).join("") + "</tr>";
      }).join("") : '<tr><td colspan="' + o.columns.length + '"><div class="dt-empty">' + esc(o.emptyText || "No records found.") + "</div></td></tr>";

      var pages = Math.max(1, Math.ceil(this.count / this.pageSize));
      var start = this.count ? this.page * this.pageSize + 1 : 0;
      var end = Math.min(this.count, (this.page + 1) * this.pageSize);
      o.el.querySelector("[data-info]").textContent = this.count ? "Showing " + start + "–" + end + " of " + this.count.toLocaleString() : "0 results";
      o.el.querySelector("[data-page]").textContent = (this.page + 1) + " / " + pages;
      o.el.querySelector("[data-prev]").disabled = this.page === 0;
      o.el.querySelector("[data-next]").disabled = this.page >= pages - 1;
    } catch (err) {
      if (id !== this.requestId) return;
      this.tbody.innerHTML = '<tr><td colspan="' + o.columns.length + '"><div class="dt-empty" style="color:var(--danger)">' + esc(err.message || BF.friendlyError(err)) + "</div></td></tr>";
    }
  };

  A.DataTable.prototype.exportCSV = async function (btn) {
    var o = this.o;
    BF.form.setLoading(btn, true, "Exporting");
    try {
      var p = this.params();
      p.from = 0; p.to = 4999; // export up to 5,000 rows matching the current search/filters
      var res = o.exportFetch ? { rows: await o.exportFetch(p) } : await o.fetch(p);
      var cols = (o.exportColumns || o.columns.filter(function (c) { return c.key && c.key !== "_actions"; }));
      A.downloadCSV(o.exportName + "-" + new Date().toISOString().slice(0, 10), res.rows || [], cols);
      BF.toast("CSV exported (" + (res.rows || []).length + " rows).", "success");
    } catch (err) {
      BF.toast(err.message || "Export failed.", "error");
    } finally {
      BF.form.setLoading(btn, false);
    }
  };

  /** Apply a standard sort/range to a supabase query. */
  A.applyPaging = function (q, p, fallbackSort) {
    var s = p.sort || fallbackSort;
    if (s) q = q.order(s.key, { ascending: !!s.asc, nullsFirst: false });
    return q.range(p.from, p.to);
  };

  /* ---------------- Charts (single-series, monochrome) ----------------
     Follows the chart rules: thin bars (≤24px) with 4px rounded tops,
     2px gaps, hairline recessive grid, clean ticks, hover tooltip,
     and a "View as table" toggle so data is never chart-only.
  ---------------------------------------------------------------------- */
  var C = BF.charts = {};

  function niceMax(v) {
    if (v <= 4) return 4;
    var p = Math.pow(10, Math.floor(Math.log10(v)));
    var steps = [1, 2, 2.5, 5, 10];
    for (var i = 0; i < steps.length; i++) { if (steps[i] * p * 4 >= v) return steps[i] * p * 4; }
    return Math.ceil(v / p) * p;
  }
  function tickLabel(v) { return v >= 10000 ? (v / 1000).toFixed(v % 1000 ? 1 : 0) + "K" : v.toLocaleString(); }

  /**
   * data: [{ label, value, title? }]
   * opts: { height, valueLabel, format(v), tableLabel }
   */
  C.bars = function (el, data, opts) {
    opts = opts || {};
    var W = Math.max(el.clientWidth || 600, 280), H = opts.height || 220;
    var pad = { l: 44, r: 8, t: 12, b: 28 };
    var iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
    var max = niceMax(Math.max.apply(null, data.map(function (d) { return d.value; }).concat([0])));
    var n = data.length || 1, band = iw / n;
    var bw = Math.max(2, Math.min(24, band - 2));
    var fmt = opts.format || function (v) { return Number(v).toLocaleString(); };
    var y = function (v) { return pad.t + ih - (v / max) * ih; };

    var grid = "";
    for (var g = 0; g <= 4; g++) {
      var gv = (max / 4) * g, gy = y(gv);
      grid += '<line x1="' + pad.l + '" x2="' + (W - pad.r) + '" y1="' + gy + '" y2="' + gy + '" stroke="#e6e4df" stroke-width="1"/>' +
        '<text x="' + (pad.l - 8) + '" y="' + (gy + 4) + '" text-anchor="end" font-size="11" fill="#766A62">' + tickLabel(gv) + "</text>";
    }
    var every = Math.ceil(n / Math.max(1, Math.floor(iw / 64)));
    var bars = "", labels = "", hits = "";
    data.forEach(function (d, i) {
      var cx = pad.l + band * i + band / 2;
      var h = Math.max(0, (d.value / max) * ih);
      var x = cx - bw / 2, top = pad.t + ih - h, r = Math.min(4, bw / 2, h);
      if (h > 0) {
        bars += '<path d="M' + x + "," + (pad.t + ih) + " V" + (top + r) + " Q" + x + "," + top + " " + (x + r) + "," + top +
          " H" + (x + bw - r) + " Q" + (x + bw) + "," + top + " " + (x + bw) + "," + (top + r) + " V" + (pad.t + ih) + ' Z" fill="#B12E2A"/>';
      }
      if (i % every === 0) labels += '<text x="' + cx + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11" fill="#766A62">' + esc(d.label) + "</text>";
      hits += '<rect x="' + (pad.l + band * i) + '" y="' + pad.t + '" width="' + band + '" height="' + ih + '" fill="transparent" data-i="' + i + '"/>';
    });
    var axis = '<line x1="' + pad.l + '" x2="' + (W - pad.r) + '" y1="' + (pad.t + ih) + '" y2="' + (pad.t + ih) + '" stroke="#cfcdc8" stroke-width="1"/>';
    mount(el, W, H, grid + bars + axis + labels + hits, data, opts, fmt, function (i) { return pad.l + band * i + band / 2; });
  };

  function mount(el, W, H, inner, data, opts, fmt, xAt) {
    var id = "chart-" + Math.random().toString(36).slice(2, 8);
    el.innerHTML =
      '<div class="chart" style="position:relative">' +
        '<svg viewBox="0 0 ' + W + " " + H + '" width="100%" height="' + H + '" role="img" aria-labelledby="' + id + '-t" preserveAspectRatio="none" style="display:block;overflow:visible">' +
          '<title id="' + id + '-t">' + esc(opts.title || "Chart") + "</title>" + inner + "</svg>" +
        '<div class="chart-tip" hidden style="position:absolute;pointer-events:none;background:#1B1414;color:#FBF7F0;font-size:12px;padding:6px 9px;border-radius:4px;white-space:nowrap;transform:translate(-50%,-110%)"></div>' +
      "</div>" +
      '<button type="button" class="link-underline" data-table-toggle style="background:none;border:0;padding:0;margin-top:8px;font-size:.8rem;color:var(--graphite)">View as table</button>' +
      '<div class="dt-wrap" data-table hidden style="margin-top:8px;max-height:260px;overflow:auto"><table class="dt"><thead><tr><th>' + esc(opts.labelHeader || "Date") +
        '</th><th class="num" style="text-align:right">' + esc(opts.valueLabel || "Value") + "</th></tr></thead><tbody>" +
        data.map(function (d) { return "<tr><td>" + esc(d.title || d.label) + '</td><td class="num">' + esc(fmt(d.value)) + "</td></tr>"; }).join("") +
      "</tbody></table></div>";

    var svg = el.querySelector("svg"), tip = el.querySelector(".chart-tip");
    svg.addEventListener("mousemove", function (e) {
      var t = e.target.closest("[data-i]");
      if (!t) { tip.hidden = true; return; }
      var d = data[Number(t.dataset.i)];
      var rect = svg.getBoundingClientRect(), scale = rect.width / W;
      tip.innerHTML = esc(d.title || d.label) + " · <strong>" + esc(fmt(d.value)) + "</strong>" + (opts.valueLabel ? " " + esc(opts.valueLabel.toLowerCase()) : "");
      tip.style.left = (xAt(Number(t.dataset.i)) * scale) + "px";
      tip.style.top = (e.clientY - rect.top) + "px";
      tip.hidden = false;
    });
    svg.addEventListener("mouseleave", function () { tip.hidden = true; });
    el.querySelector("[data-table-toggle]").addEventListener("click", function (e) {
      var tbl = el.querySelector("[data-table]");
      tbl.hidden = !tbl.hidden;
      e.target.textContent = tbl.hidden ? "View as table" : "Hide table";
    });
  }

  /** Line chart with a 10% area wash, end-dot and crosshair tooltip. */
  C.line = function (el, data, opts) {
    opts = opts || {};
    var W = Math.max(el.clientWidth || 600, 280), H = opts.height || 220;
    var pad = { l: 44, r: 14, t: 14, b: 28 };
    var iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
    var max = niceMax(Math.max.apply(null, data.map(function (d) { return d.value; }).concat([0])));
    var n = Math.max(1, data.length - 1);
    var fmt = opts.format || function (v) { return Number(v).toLocaleString(); };
    var x = function (i) { return pad.l + (iw * i) / n; };
    var y = function (v) { return pad.t + ih - (v / max) * ih; };
    var grid = "";
    for (var g = 0; g <= 4; g++) {
      var gv = (max / 4) * g, gy = y(gv);
      grid += '<line x1="' + pad.l + '" x2="' + (W - pad.r) + '" y1="' + gy + '" y2="' + gy + '" stroke="#e6e4df" stroke-width="1"/>' +
        '<text x="' + (pad.l - 8) + '" y="' + (gy + 4) + '" text-anchor="end" font-size="11" fill="#766A62">' + tickLabel(gv) + "</text>";
    }
    var pts = data.map(function (d, i) { return x(i) + "," + y(d.value); });
    var line = data.length ? '<polyline points="' + pts.join(" ") + '" fill="none" stroke="#B12E2A" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>' : "";
    var area = data.length ? '<polygon points="' + x(0) + "," + (pad.t + ih) + " " + pts.join(" ") + " " + x(data.length - 1) + "," + (pad.t + ih) + '" fill="#F08E30" fill-opacity="0.18"/>' : "";
    var last = data[data.length - 1];
    var dot = last ? '<circle cx="' + x(data.length - 1) + '" cy="' + y(last.value) + '" r="4.5" fill="#B12E2A" stroke="#fff" stroke-width="2"/>' +
      '<text x="' + (x(data.length - 1) - 8) + '" y="' + (y(last.value) - 10) + '" text-anchor="end" font-size="12" font-weight="600" fill="#141414">' + esc(fmt(last.value)) + "</text>" : "";
    var every = Math.ceil(data.length / Math.max(1, Math.floor(iw / 70)));
    var labels = "", hits = "";
    var bandW = iw / Math.max(1, data.length);
    data.forEach(function (d, i) {
      if (i % every === 0) labels += '<text x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11" fill="#766A62">' + esc(d.label) + "</text>";
      hits += '<rect x="' + (x(i) - bandW / 2) + '" y="' + pad.t + '" width="' + bandW + '" height="' + ih + '" fill="transparent" data-i="' + i + '"/>';
    });
    var axis = '<line x1="' + pad.l + '" x2="' + (W - pad.r) + '" y1="' + (pad.t + ih) + '" y2="' + (pad.t + ih) + '" stroke="#cfcdc8" stroke-width="1"/>';
    mount(el, W, H, grid + area + line + axis + labels + dot + hits, data, opts, fmt, x);
  };

  /** Horizontal bars for categories (e.g. survey answers, frequency buckets). */
  C.hbars = function (el, data, opts) {
    opts = opts || {};
    var max = Math.max.apply(null, data.map(function (d) { return d.value; }).concat([1]));
    el.innerHTML = data.length ? data.map(function (d) {
      return '<div class="hbar"><span>' + esc(d.label) + '</span><span class="hbar__track"><span class="hbar__fill" style="width:' +
        ((d.value / max) * 100).toFixed(1) + '%"></span></span><span class="hbar__val">' + esc((opts.format || A.num)(d.value)) + "</span></div>";
    }).join("") : '<p class="muted">No data yet.</p>';
  };

  C.shortDate = function (iso) {
    var d = new Date(iso + (String(iso).length === 10 ? "T00:00:00" : ""));
    return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
  };
})(window.BF);
