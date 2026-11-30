/* ==========================================================================
   BONFREE-HUB — Supabase client wrapper
   --------------------------------------------------------------------------
   Requires (loaded before this file):
     1. https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2  → window.supabase
     2. js/config.js                                          → window.BF_CONFIG

   Exposes on the global BF namespace:
     BF.isConfigured   true when real Supabase credentials are present
     BF.sb             the Supabase client (null in demo mode)
     BF.getSession()   current session or null
     BF.getUser()      current user or null
     BF.requireAuth()  redirect to login if not signed in
     BF.signOut()      sign out and go to homepage
     BF.friendlyError(err)  turn Supabase errors into readable messages
   ========================================================================== */

window.BF = window.BF || {};

(function (BF) {
  "use strict";

  var cfg = window.BF_CONFIG || {};

  // Credentials still contain placeholder text → demo mode.
  BF.isConfigured = Boolean(
    cfg.SUPABASE_URL &&
    cfg.SUPABASE_ANON_KEY &&
    cfg.SUPABASE_URL.indexOf("YOUR_") === -1 &&
    cfg.SUPABASE_ANON_KEY.indexOf("YOUR_") === -1
  );

  BF.sb = null;

  if (BF.isConfigured) {
    if (!window.supabase || typeof window.supabase.createClient !== "function") {
      console.error("[BONFREE-HUB] Supabase library failed to load. Check your internet connection / CDN script tag.");
    } else {
      BF.sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
        auth: {
          persistSession: true,      // keeps the user signed in (Supabase manages its own token storage)
          autoRefreshToken: true,
          detectSessionInUrl: true   // needed for email confirmation & password reset links
        }
      });
    }
  } else {
    console.info("[BONFREE-HUB] Running in DEMO MODE — add Supabase credentials in js/config.js to enable real accounts.");
  }

  /** Returns the current session, or null. Never throws. */
  BF.getSession = async function () {
    if (!BF.sb) return null;
    try {
      var res = await BF.sb.auth.getSession();
      return (res.data && res.data.session) || null;
    } catch (e) {
      console.error(e);
      return null;
    }
  };

  /** Returns the verified current user (validated with the server), or null. */
  BF.getUser = async function () {
    if (!BF.sb) return null;
    try {
      var res = await BF.sb.auth.getUser();
      return (res.data && res.data.user) || null;
    } catch (e) {
      return null;
    }
  };

  /**
   * Protects a page: if nobody is signed in, send them to the login page.
   * Returns the user when signed in.
   */
  BF.requireAuth = async function (loginUrl) {
    var user = await BF.getUser();
    if (!user) {
      var next = encodeURIComponent(location.pathname.split("/").pop() || "index.html");
      location.replace((loginUrl || "login.html") + "?next=" + next);
      return null;
    }
    return user;
  };

  BF.signOut = async function (redirectTo) {
    if (BF.sb) {
      try { await BF.sb.auth.signOut(); } catch (e) { console.error(e); }
    }
    location.href = redirectTo || "index.html";
  };

  /** Converts Supabase / network errors into messages a customer understands. */
  BF.friendlyError = function (err) {
    if (!err) return "Something went wrong. Please try again.";
    var msg = (err.message || String(err)).toLowerCase();

    if (msg.indexOf("invalid login credentials") > -1) return "Incorrect email or password.";
    if (msg.indexOf("email not confirmed") > -1) return "Please confirm your email address first. Check your inbox for the confirmation link.";
    if (msg.indexOf("user already registered") > -1 || msg.indexOf("already been registered") > -1) return "An account with this email already exists. Please sign in instead.";
    if (msg.indexOf("duplicate") > -1 && msg.indexOf("phone") > -1) return "This mobile number is already linked to a membership.";
    if (msg.indexOf("database error saving new user") > -1) return "We couldn't create your membership. This mobile number or email may already be registered.";
    if (msg.indexOf("password should be") > -1 || msg.indexOf("weak password") > -1) return "Please choose a stronger password (at least 8 characters with letters and numbers).";
    if (msg.indexOf("rate limit") > -1 || msg.indexOf("too many") > -1) return "Too many attempts. Please wait a few minutes and try again.";
    if (msg.indexOf("failed to fetch") > -1 || msg.indexOf("network") > -1) return "Network error. Please check your connection and try again.";
    if (msg.indexOf("jwt") > -1 || msg.indexOf("session") > -1) return "Your session has expired. Please sign in again.";
    if (msg.indexOf("relation") > -1 && msg.indexOf("does not exist") > -1) return "The database tables have not been created yet (Phase 3).";
    if (msg.indexOf("function") > -1 && msg.indexOf("not found") > -1) return "This service has not been deployed yet.";

    return err.message || "Something went wrong. Please try again.";
  };
})(window.BF);
