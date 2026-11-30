/* ==========================================================================
   BONFREE-HUB — Staff / admin sign-in (admin/login.html)
   Only accounts with role staff/admin (and active) may enter. Everyone else
   is signed straight back out. The database enforces this again on every call.
   ========================================================================== */
(function (BF) {
  "use strict";

  // Only local admin pages or the staff desk (prevents open redirects).
  function safeNext(access) {
    var n = new URLSearchParams(location.search).get("next");
    if (n === "staff") return "../staff/";
    if (n && /^[a-z0-9-]+\.html$/i.test(n)) return n;
    var p = (access && access.permissions) || [];
    var tillOnly = access && access.role !== "admin" && p.indexOf("view_reports") === -1 &&
      (p.indexOf("award_stamps") > -1 || p.indexOf("process_redemptions") > -1);
    return tillOnly ? "../staff/" : "dashboard.html";
  }

  var lastAccess = null;
  async function hasStaffAccess() {
    var res = await BF.sb.rpc("my_access");
    var a = lastAccess = res.data || {};
    return !res.error && (a.role === "admin" || a.role === "staff") && a.is_active && a.staff_active;
  }

  document.addEventListener("DOMContentLoaded", async function () {
    var form = document.getElementById("admin-login-form");
    if (!form) return;
    var f = form.elements;

    if (new URLSearchParams(location.search).get("reset")) {
      BF.form.showStatus(form, "success", "<div>Password updated. Sign in with your new password.</div>");
    }
    if (new URLSearchParams(location.search).get("denied")) {
      BF.form.showStatus(form, "error", "<div>This account does not have staff access. Customers don't need to sign in — they <a href='../card.html'><strong>open their card with their mobile number</strong></a>.</div>");
    }
    if (!BF.sb) {
      BF.form.showStatus(form, "warning", "<div><strong>Backend not connected.</strong> Add your Supabase credentials to <code>js/config.js</code> — see SETUP.md.</div>");
    } else if (await BF.getSession() && await hasStaffAccess()) {
      location.replace(safeNext(lastAccess));
      return;
    }

    var rules = {
      email: function () { return BF.validate.email(f.email.value); },
      password: function () { return f.password.value ? "" : "Please enter your password."; }
    };
    BF.form.liveValidate(form, rules);

    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      BF.form.clearStatus(form);
      if (!BF.form.validateForm(form, rules)) return;
      if (!BF.sb) return;
      var btn = form.querySelector('[type="submit"]');
      BF.form.setLoading(btn, true, "Signing in");
      try {
        var res = await BF.sb.auth.signInWithPassword({ email: f.email.value.trim().toLowerCase(), password: f.password.value });
        if (res.error) throw res.error;
        if (!(await hasStaffAccess())) {
          await BF.sb.auth.signOut();
          throw new Error("This account does not have staff access.");
        }
        location.href = safeNext(lastAccess);
      } catch (err) {
        BF.form.showStatus(form, "error", "<div>" + BF.esc(BF.friendlyError(err)) + "</div>");
        f.password.value = "";
        BF.form.setLoading(btn, false);
      }
    });
  });
})(window.BF);
