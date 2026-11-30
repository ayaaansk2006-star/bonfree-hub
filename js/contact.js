/* ==========================================================================
   BONFREE-HUB — Contact form (contact.html)
   --------------------------------------------------------------------------
   Phase 1 behaviour (honest, no fake "sent!" message):
     The form is validated, then opens the visitor's own email app with the
     message pre-filled and addressed to the store email in js/config.js.
   A later phase can store messages in a Supabase "contact_messages" table
   instead — swap the body of sendMessage() when that is built.
   ========================================================================== */

(function (BF) {
  "use strict";

  document.addEventListener("DOMContentLoaded", function () {
    // Fill the store details list from js/config.js so they are edited in one place.
    var info = document.getElementById("contact-info");
    function fillInfo() {
      var b = (window.BF_CONFIG && window.BF_CONFIG.business) || {};
      if (!info) return;
      info.innerHTML =
        "<li><span>Address</span><p>" + BF.esc(b.address) + "</p></li>" +
        "<li><span>Opening hours</span><p>" + BF.esc(b.hours) + "</p></li>" +
        '<li><span>Email</span><a href="mailto:' + BF.esc(b.email) + '">' + BF.esc(b.email) + "</a></li>" +
        '<li><span>Phone</span><a href="tel:' + BF.esc(String(b.phone || "").replace(/\s/g, "")) + '">' + BF.esc(b.phone) + "</a></li>";
    }
    fillInfo();
    document.addEventListener("bf:settings", fillInfo);

    var form = document.getElementById("contact-form");
    if (!form) return;
    var f = form.elements;

    var rules = {
      name: function () { return BF.validate.fullName(f.name.value); },
      email: function () { return BF.validate.email(f.email.value); },
      subject: function () { return BF.validate.required(f.subject.value, "Subject"); },
      message: function () {
        var v = f.message.value.trim();
        if (!v) return "Please write a message.";
        if (v.length < 10) return "Message is too short.";
        if (v.length > 2000) return "Message must be 2000 characters or fewer.";
        return "";
      }
    };
    BF.form.liveValidate(form, rules);

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      BF.form.clearStatus(form);
      if (!BF.form.validateForm(form, rules)) return;

      var to = (window.BF_CONFIG.business && window.BF_CONFIG.business.email) || "";
      var body =
        f.message.value.trim() + "\n\n—\n" +
        "Name: " + f.name.value.trim() + "\n" +
        "Email: " + f.email.value.trim() + "\n" +
        (f.membership.value.trim() ? "Membership ID: " + f.membership.value.trim() + "\n" : "");

      var href = "mailto:" + encodeURIComponent(to) +
        "?subject=" + encodeURIComponent("[BONFREE-HUB] " + f.subject.value) +
        "&body=" + encodeURIComponent(body);

      window.location.href = href;
      BF.form.showStatus(form, "success",
        "<div>Your email app should now open with your message ready to send. " +
        "If nothing happened, email us directly at <a href=\"mailto:" + BF.esc(to) + "\"><strong>" + BF.esc(to) + "</strong></a>.</div>");
    });
  });
})(window.BF);
