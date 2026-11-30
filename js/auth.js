/* ==========================================================================
   BONFREE-HUB — Customer authentication
   --------------------------------------------------------------------------
   Handles these forms (whichever exists on the current page):
     #register-form   → register.html
     #login-form      → login.html
     #forgot-form     → forgot-password.html
     #reset-form      → reset-password.html

   All forms are validated in the browser first (for a fast, friendly UX).
   The SAME rules are enforced again in the database (Phase 3), because
   browser validation can always be bypassed.

   In DEMO MODE (Supabase not configured) forms still validate, but on submit
   they show a clear "not connected" notice — nothing is pretended to succeed.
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
    "Accounts will work once Supabase is configured in <code>js/config.js</code> (Phase 3).</div>";

  /** Only allow redirecting to simple local pages (prevents open-redirect attacks). */
  function safeNext(fallback) {
    var next = new URLSearchParams(location.search).get("next");
    return next && /^[a-z0-9-]+\.html$/i.test(next) ? next : fallback;
  }

  /* ------------------------------------------------------------------
     REGISTER
     ------------------------------------------------------------------ */
  function initRegister() {
    var form = document.getElementById("register-form");
    if (!form) return;
    var f = form.elements;
    var rules = {
      full_name: function () { return V.fullName(f.full_name.value); },
      phone: function () { return V.phone(f.phone.value); },
      email: function () { return V.email(f.email.value); },
      password: function () { return V.password(f.password.value); },
      confirm_password: function () { return V.confirm(f.confirm_password.value, f.password.value); },
      terms: function () { return f.terms.checked ? "" : "Please accept the Terms and Privacy Policy."; }
    };
    liveValidate(form, rules);

    // Password strength meter
    var meter = form.querySelector(".strength");
    f.password.addEventListener("input", function () {
      if (meter) meter.dataset.score = f.password.value ? V.strength(f.password.value) : 0;
    });
    f.terms.addEventListener("change", function () { setFieldError(form, "terms", rules.terms()); });

    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      clearStatus(form);
      if (!validateForm(form, rules)) return;

      if (!BF.sb) { showStatus(form, "warning", DEMO_MSG); return; }

      var btn = form.querySelector('[type="submit"]');
      setLoading(btn, true, "Creating membership");

      var email = f.email.value.trim().toLowerCase();
      var phone = V.normalizePhone(f.phone.value);
      var fullName = f.full_name.value.trim().replace(/\s+/g, " ");

      try {
        // 1. Duplicate mobile number check (database function created in Phase 3).
        //    The database ALSO has a UNIQUE constraint, so this is just for a nicer message.
        var check = await BF.sb.rpc("is_phone_available", { p_phone: phone });
        if (!check.error && check.data === false) {
          setFieldError(form, "phone", "This mobile number is already linked to a membership.");
          f.phone.focus();
          return;
        }

        // 2. Create the auth account. A database trigger (Phase 3) automatically
        //    creates the customer profile + unique membership ID from this metadata.
        var res = await BF.sb.auth.signUp({
          email: email,
          password: f.password.value,
          options: {
            data: { full_name: fullName, phone: phone },
            emailRedirectTo: new URL("login.html?confirmed=1", location.href).href
          }
        });
        if (res.error) throw res.error;

        // Supabase returns a user with no identities when the email is already registered
        // (it does this instead of an error to avoid revealing which emails exist).
        if (res.data.user && Array.isArray(res.data.user.identities) && res.data.user.identities.length === 0) {
          showStatus(form, "error", '<div>An account with this email already exists. <a href="login.html"><strong>Sign in</strong></a> or <a href="forgot-password.html">reset your password</a>.</div>');
          return;
        }

        if (res.data.session) {
          // Email confirmation is disabled in Supabase → user is signed in immediately.
          location.href = "customer-dashboard.html?welcome=1";
        } else {
          form.reset();
          if (meter) meter.dataset.score = 0;
          showStatus(form, "success",
            "<div><strong>Almost there!</strong> We've sent a confirmation link to <strong>" + BF.esc(email) +
            "</strong>. Open it to activate your membership, then sign in.</div>");
        }
      } catch (err) {
        console.error(err);
        showStatus(form, "error", "<div>" + BF.esc(BF.friendlyError(err)) + "</div>");
      } finally {
        setLoading(btn, false);
      }
    });
  }

  /* ------------------------------------------------------------------
     LOGIN
     ------------------------------------------------------------------ */
  function initLogin() {
    var form = document.getElementById("login-form");
    if (!form) return;
    var f = form.elements;
    var rules = {
      email: function () { return V.email(f.email.value); },
      password: function () { return f.password.value ? "" : "Please enter your password."; }
    };
    liveValidate(form, rules);

    var params = new URLSearchParams(location.search);
    if (params.get("confirmed")) showStatus(form, "success", "<div>Email confirmed. Please sign in to view your loyalty card.</div>");
    if (params.get("reset")) showStatus(form, "success", "<div>Your password has been updated. Please sign in with your new password.</div>");

    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      clearStatus(form);
      if (!validateForm(form, rules)) return;
      if (!BF.sb) { showStatus(form, "warning", DEMO_MSG); return; }

      var btn = form.querySelector('[type="submit"]');
      setLoading(btn, true, "Signing in");
      try {
        var res = await BF.sb.auth.signInWithPassword({
          email: f.email.value.trim().toLowerCase(),
          password: f.password.value
        });
        if (res.error) throw res.error;
        // Staff and admins go to the admin panel; customers to their card.
        var access = await BF.sb.rpc("my_access");
        var role = access.data && access.data.role;
        if (role === "staff" || role === "admin") location.href = "admin/dashboard.html";
        else location.href = safeNext("customer-dashboard.html");
      } catch (err) {
        showStatus(form, "error", "<div>" + BF.esc(BF.friendlyError(err)) + "</div>");
        f.password.value = "";
        f.password.focus();
      } finally {
        setLoading(btn, false);
      }
    });
  }

  /* ------------------------------------------------------------------
     FORGOT PASSWORD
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

  /* Already signed in? Skip the login/register page. */
  async function redirectIfSignedIn() {
    var guestOnly = document.getElementById("login-form") || document.getElementById("register-form");
    if (!guestOnly || !BF.sb) return;
    var session = await BF.getSession();
    if (session) location.replace(safeNext("customer-dashboard.html"));
  }

  // Expose helpers so other pages (profile form) can reuse them
  BF.form = { setFieldError: setFieldError, validateForm: validateForm, liveValidate: liveValidate, setLoading: setLoading, showStatus: showStatus, clearStatus: clearStatus };

  document.addEventListener("DOMContentLoaded", function () {
    redirectIfSignedIn();
    initRegister();
    initLogin();
    initForgot();
    initReset();
  });
})(window.BF);
