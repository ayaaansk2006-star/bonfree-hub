/* ==========================================================================
   BONFREE — Settings (admin/settings.html)
   Store settings (admins) + my account (everyone) + system info.
   ========================================================================== */
(function (BF) {
  "use strict";
  var A = BF.admin, esc = BF.esc;

  function isValidTimeZone(tz) {
    try { new Intl.DateTimeFormat(undefined, { timeZone: tz }); return true; } catch (e) { return false; }
  }

  document.addEventListener("DOMContentLoaded", async function () {
    var access = await A.init({ page: "settings", title: "Settings" });
    if (!access) return;
    var isAdmin = access.role === "admin";

    // ---- Store settings
    var store = document.getElementById("store-settings");
    if (!isAdmin) {
      store.innerHTML = '<p class="muted">Only administrators can change store settings.</p>';
    } else {
      var form = document.getElementById("settings-form");
      try {
        var s = (await A.query(BF.sb.from("app_settings").select("*").eq("id", 1).single())).data;
        var f = form.elements;
        f.store_name.value = s.store_name || ""; f.currency.value = s.currency || "INR"; f.timezone.value = s.timezone || "UTC";
        f.contact_email.value = s.contact_email || ""; f.contact_phone.value = s.contact_phone || "";
        f.address.value = s.address || ""; f.opening_hours.value = s.opening_hours || "";
        ["tagline", "google_review_url", "maps_url", "instagram_url", "whatsapp_number", "phone_country_code"].forEach(function (k) { f[k].value = s[k] || ""; });
        f.latitude.value = s.latitude == null ? "" : s.latitude; f.longitude.value = s.longitude == null ? "" : s.longitude;
        if (!f.timezone.value) f.timezone.value = Intl.DateTimeFormat().resolvedOptions().timeZone;
      } catch (err) { BF.form.showStatus(form, "error", "<div>" + esc(err.message) + "</div>"); }

      var rules = {
        store_name: function () { var v = form.elements.store_name.value.trim(); return v.length >= 2 && v.length <= 60 ? "" : "2–60 characters."; },
        currency: function () { return /^[A-Z]{3}$/.test(form.elements.currency.value.trim().toUpperCase()) ? "" : "Use a 3-letter ISO code, e.g. INR, USD, EUR, GBP."; },
        timezone: function () { return isValidTimeZone(form.elements.timezone.value.trim()) ? "" : "Use an IANA time zone, e.g. Asia/Kolkata."; },
        contact_email: function () { var v = form.elements.contact_email.value.trim(); return !v ? "" : BF.validate.email(v); },
        google_review_url: function () { var v = form.elements.google_review_url.value.trim(); return !v || /^https:\/\/\S+$/.test(v) ? "" : "Must start with https://"; },
        maps_url: function () { var v = form.elements.maps_url.value.trim(); return !v || /^https:\/\/\S+$/.test(v) ? "" : "Must start with https://"; },
        instagram_url: function () { var v = form.elements.instagram_url.value.trim(); return !v || /^https:\/\/(www\.)?instagram\.com\/\S+$/.test(v) ? "" : "Use your full profile link, e.g. https://www.instagram.com/bonfree"; },
        whatsapp_number: function () { var v = form.elements.whatsapp_number.value.trim(); return !v || /^\+?[0-9]{7,15}$/.test(v.replace(/[\s-]/g, "")) ? "" : "Digits with country code, e.g. +919876543210"; },
        latitude: function () { var v = form.elements.latitude.value.trim(); return !v || (isFinite(v) && Math.abs(v) <= 90) ? "" : "Between -90 and 90."; },
        longitude: function () { var v = form.elements.longitude.value.trim(); return !v || (isFinite(v) && Math.abs(v) <= 180) ? "" : "Between -180 and 180."; },
        phone_country_code: function () { return /^[1-9][0-9]{0,3}$/.test(form.elements.phone_country_code.value.trim() || "91") ? "" : "Digits only, e.g. 91"; }
      };
      BF.form.liveValidate(form, rules);
      form.addEventListener("submit", async function (e) {
        e.preventDefault();
        BF.form.clearStatus(form);
        if (!BF.form.validateForm(form, rules)) return;
        var f = form.elements, btn = form.querySelector("[type=submit]");
        BF.form.setLoading(btn, true, "Saving");
        try {
          await A.query(BF.sb.from("app_settings").update({
            store_name: f.store_name.value.trim(), currency: f.currency.value.trim().toUpperCase(), timezone: f.timezone.value.trim(),
            contact_email: f.contact_email.value.trim() || null, contact_phone: f.contact_phone.value.trim() || null,
            address: f.address.value.trim() || null, opening_hours: f.opening_hours.value.trim() || null,
            tagline: f.tagline.value.trim() || null, google_review_url: f.google_review_url.value.trim() || null,
            maps_url: f.maps_url.value.trim() || null, instagram_url: f.instagram_url.value.trim() || null,
            whatsapp_number: f.whatsapp_number.value.replace(/[\s-]/g, "") || null,
            latitude: f.latitude.value.trim() ? Number(f.latitude.value) : null, longitude: f.longitude.value.trim() ? Number(f.longitude.value) : null,
            phone_country_code: f.phone_country_code.value.trim() || "91"
          }).eq("id", 1));
          BF.CURRENCY = f.currency.value.trim().toUpperCase();
          BF.form.showStatus(form, "success", "<div>Settings saved. The website footer, contact page and currency now use these values.</div>");
        } catch (err) { BF.form.showStatus(form, "error", "<div>" + esc(err.message) + "</div>"); }
        finally { BF.form.setLoading(btn, false); }
      });
    }

    // ---- My account
    var pw = document.getElementById("password-form");
    var prules = {
      password: function () { return BF.validate.password(pw.elements.password.value); },
      confirm_password: function () { return BF.validate.confirm(pw.elements.confirm_password.value, pw.elements.password.value); }
    };
    BF.form.liveValidate(pw, prules);
    pw.addEventListener("submit", async function (e) {
      e.preventDefault();
      BF.form.clearStatus(pw);
      if (!BF.form.validateForm(pw, prules)) return;
      var btn = pw.querySelector("[type=submit]");
      BF.form.setLoading(btn, true, "Updating");
      try {
        var res = await BF.sb.auth.updateUser({ password: pw.elements.password.value });
        if (res.error) throw res.error;
        pw.reset();
        BF.form.showStatus(pw, "success", "<div>Password updated.</div>");
      } catch (err) { BF.form.showStatus(pw, "error", "<div>" + esc(BF.friendlyError(err)) + "</div>"); }
      finally { BF.form.setLoading(btn, false); }
    });

    // ---- System info
    var perms = (access.permissions || []).join(", ") || "—";
    document.getElementById("system-info").innerHTML =
      "<dt>Signed in as</dt><dd>" + esc(access.full_name) + " · " + esc(access.email) + "</dd>" +
      "<dt>Role</dt><dd>" + A.badge(access.role) + "</dd>" +
      "<dt>Permissions</dt><dd style='font-size:.85rem'>" + esc(perms) + "</dd>" +
      "<dt>Supabase project</dt><dd><code style='font-size:.8rem'>" + esc(window.BF_CONFIG.SUPABASE_URL) + "</code></dd>" +
      "<dt>Secure connection</dt><dd>" + (window.isSecureContext ? "Yes (camera scanning available)" : "No — the QR camera needs HTTPS") + "</dd>";
  });
})(window.BF);
