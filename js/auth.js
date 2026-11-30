/* ==========================================================================
   BONFREE — Form helpers + staff password reset
   --------------------------------------------------------------------------
   BF.validate  shared validation rules
   BF.form      setFieldError / validateForm / liveValidate / setLoading /
                showStatus / clearStatus
   Staff-only pages: #forgot-form (admin/forgot-password.html) and
   #reset-form (admin/reset-password.html).
   Customers have NO accounts or passwords — their mobile number opens the card.
   ========================================================================== */

window.BF = window.BF || {};

(function (BF) {
  "use strict";

  /* ------------------------------------------------------------------
     Validation rules (shared with the profile form in customer.js)
     Each returns an error message string, or "" when valid.
     ------------------------------------------------------------------ */
  var V = BF.validate = {
    fullName: function (v) {
      v = (v || "").trim();
      if (!v) return "Please enter your full name.";
      if (v.length < 2) return "Name is too short.";
      if (v.length > 80) return "Name must be 80 characters or fewer.";
      if (!/^[\p{L}][\p{L}\p{M}' .-]*$/u.test(v)) return "Name can only contain letters, spaces, apostrophes, dots and hyphens.";
      return "";
    },
    phone: function (v) {
      var n = V.normalizePhone(v);
      if (!n) return "Please enter your mobile number.";
      if (!/^\+?[0-9]{7,15}$/.test(n)) return "Enter a valid mobile number (7–15 digits, optional + country code).";
      return "";
    },
    email: function (v) {
      v = (v || "").trim();
      if (!v) return "Please enter your email address.";
      if (v.length > 254) return "Email address is too long.";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return "Enter a valid email address.";
      return "";
    },
    password: function (v) {
      v = v || "";
      if (!v) return "Please enter a password.";
      if (v.length < 8) return "Password must be at least 8 characters.";
      if (v.length > 72) return "Password must be 72 characters or fewer.";
      if (!/[A-Za-z]/.test(v) || !/[0-9]/.test(v)) return "Password must include at least one letter and one number.";
      return "";
    },
    confirm: function (v, original) {
      if (!v) return "Please confirm your password.";
      if (v !== original) return "Passwords do not match.";
      return "";
    },
    required: function (v, label) {
      return (v || "").trim() ? "" : (label || "This field") + " is required.";
    },
    // Removes spaces, dashes, brackets and dots. Keeps a leading "+".
    normalizePhone: function (v) {
      v = (v || "").trim();
      var plus = v.charAt(0) === "+";
      var digits = v.replace(/[^0-9]/g, "");
      return digits ? (plus ? "+" : "") + digits : "";
    },
    // Password strength score 0–4 for the meter
    strength: function (v) {
      var s = 0;
      if (!v) return 0;
      if (v.length >= 8) s++;
      if (v.length >= 12) s++;
      if (/[A-Z]/.test(v) && /[a-z]/.test(v)) s++;
      if (/[0-9]/.test(v) && /[^A-Za-z0-9]/.test(v)) s++;
      return Math.max(1, s);
    }
  };

  /* ------------------------------------------------------------------
     Small form helpers
     ------------------------------------------------------------------ */
  function setFieldError(form, name, message) {
    var input = form.elements[name];
    if (!input) return;
    var field = input.closest(".field");
    var errEl = field && field.querySelector(".field__error");
    if (field) {
      field.classList.toggle("has-error", Boolean(message));
      field.classList.toggle("is-valid", !message && input.value !== "");
    }
    if (errEl) errEl.textContent = message || "";
    input.setAttribute("aria-invalid", message ? "true" : "false");
  }

  /** Runs every rule; shows errors; focuses the first invalid field. */
  function validateForm(form, rules) {
    var firstInvalid = null;
    Object.keys(rules).forEach(function (name) {
      var msg = rules[name]();
      setFieldError(form, name, msg);
      if (msg && !firstInvalid) firstInvalid = form.elements[name];
    });
    if (firstInvalid) firstInvalid.focus();
    return !firstInvalid;
  }

  /** Re-validate a field when the user leaves it (and live once it has errored). */
  function liveValidate(form, rules) {
    Object.keys(rules).forEach(function (name) {
      var input = form.elements[name];
      if (!input || !input.addEventListener) return;
      input.addEventListener("blur", function () { if (input.value) setFieldError(form, name, rules[name]()); });
      input.addEventListener("input", function () {
        if (input.closest(".field").classList.contains("has-error")) setFieldError(form, name, rules[name]());
      });
    });
  }

  function setLoading(button, loading, label) {
    if (!button) return;
    if (loading) {
      button.dataset.label = button.innerHTML;
      button.disabled = true;
      button.innerHTML = '<span class="spinner" aria-hidden="true"></span> ' + (label || "Please wait");
    } else {
      button.disabled = false;
      if (button.dataset.label) button.innerHTML = button.dataset.label;
    }
  }

  /** Shows a message box at the top of a form. type: error | success | warning */
  function showStatus(form, type, html) {
    var box = form.querySelector(".form-status");
    if (!box) return;
    box.className = "form-status notice notice--" + type;
    box.innerHTML = html;
    box.hidden = false;
    box.setAttribute("role", type === "error" ? "alert" : "status");
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  function clearStatus(form) {
    var box = form.querySelector(".form-status");
    if (box) { box.hidden = true; box.innerHTML = ""; }
  }

  var DEMO_MSG =
    "<div><strong>Backend not connected yet.</strong> Your details are valid, but nothing was saved. " +
    "Configure Supabase in <code>js/config.js</code> first.</div>";

  /** Only allow redirecting to simple local pages (prevents open-redirect attacks). */
  function safeNext(fallback) {
    var next = new URLSearchParams(location.search).get("next");
    return next && /^[a-z0-9-]+\.html$/i.test(next) ? next : fallback;
  }

  /* ------------------------------------------------------------------
     STAFF PASSWORD RESET (admin/forgot-password.html, admin/reset-password.html)
     Customers never have passwords — they use their mobile number.
     ------------------------------------------------------------------ */
  function initForgot() {
    var form = document.getElementById("forgot-form");
    if (!form) return;
    var f = form.elements;
    var rules = { email: function () { return V.email(f.email.value); } };
    liveValidate(form, rules);

    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      clearStatus(form);
      if (!validateForm(form, rules)) return;
      if (!BF.sb) { showStatus(form, "warning", DEMO_MSG); return; }

      var btn = form.querySelector('[type="submit"]');
      setLoading(btn, true, "Sending link");
      try {
        var res = await BF.sb.auth.resetPasswordForEmail(f.email.value.trim().toLowerCase(), {
          redirectTo: new URL("reset-password.html", location.href).href
        });
        if (res.error) throw res.error;
        // Same message whether or not the email exists — doesn't reveal who is a member.
        showStatus(form, "success", "<div>If an account exists for that email, a password reset link is on its way. The link expires after a short time.</div>");
        form.reset();
      } catch (err) {
        showStatus(form, "error", "<div>" + BF.esc(BF.friendlyError(err)) + "</div>");
      } finally {
        setLoading(btn, false);
      }
    });
  }

  /* ------------------------------------------------------------------
     RESET PASSWORD (user arrives here from the email link)
     ------------------------------------------------------------------ */
  function initReset() {
    var form = document.getElementById("reset-form");
    if (!form) return;
    var f = form.elements;
    var rules = {
      password: function () { return V.password(f.password.value); },
      confirm_password: function () { return V.confirm(f.confirm_password.value, f.password.value); }
    };
    liveValidate(form, rules);
    var meter = form.querySelector(".strength");
    f.password.addEventListener("input", function () {
      if (meter) meter.dataset.score = f.password.value ? V.strength(f.password.value) : 0;
    });

    // Supabase reads the recovery token from the URL and creates a temporary session.
    var hasRecoverySession = false;
    if (BF.sb) {
      BF.sb.auth.onAuthStateChange(function (event, session) {
        if (event === "PASSWORD_RECOVERY" || (session && event === "SIGNED_IN")) hasRecoverySession = true;
      });
      BF.getSession().then(function (s) {
        if (s) hasRecoverySession = true;
        else if (!/access_token|code=|type=recovery/.test(location.href)) {
          showStatus(form, "warning", '<div>This page must be opened from the reset link in your email. <a href="forgot-password.html"><strong>Request a new link</strong></a>.</div>');
        }
      });
    }

    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      clearStatus(form);
      if (!validateForm(form, rules)) return;
      if (!BF.sb) { showStatus(form, "warning", DEMO_MSG); return; }

      if (!hasRecoverySession && !(await BF.getSession())) {
        showStatus(form, "error", '<div>Your reset link is invalid or has expired. <a href="forgot-password.html"><strong>Request a new link</strong></a>.</div>');
        return;
      }

      var btn = form.querySelector('[type="submit"]');
      setLoading(btn, true, "Updating");
      try {
        var res = await BF.sb.auth.updateUser({ password: f.password.value });
        if (res.error) throw res.error;
        await BF.sb.auth.signOut();
        location.href = "login.html?reset=1";
      } catch (err) {
        showStatus(form, "error", "<div>" + BF.esc(BF.friendlyError(err)) + "</div>");
      } finally {
        setLoading(btn, false);
      }
    });
  }

  // Expose helpers so other pages (profile form) can reuse them
  BF.form = { setFieldError: setFieldError, validateForm: validateForm, liveValidate: liveValidate, setLoading: setLoading, showStatus: showStatus, clearStatus: clearStatus };

  document.addEventListener("DOMContentLoaded", function () {
    initForgot();
    initReset();
  });
})(window.BF);
