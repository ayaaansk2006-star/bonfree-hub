/* BONFREE — Review our store (review.html)
   Voluntary and anonymous. Not linked to stamps or rewards. The Google review
   link is offered to EVERYONE, whatever their rating (no review gating). */
(function (BF) {
  "use strict";
  var WORDS = ["", "Not great", "Could be better", "Good", "Really good", "Loved it!"];

  function clientId() {
    try {
      var id = localStorage.getItem("bf.client");
      if (!id) {
        var a = new Uint8Array(12); crypto.getRandomValues(a);
        id = Array.prototype.map.call(a, function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
        localStorage.setItem("bf.client", id);
      }
      return id;
    } catch (e) { return null; }
  }
  BF.clientId = clientId;

  document.addEventListener("DOMContentLoaded", function () {
    var form = document.getElementById("review-form");
    if (!form) return;
    var stars = form.querySelector(".stars-input");
    var word = form.querySelector(".rating-word");
    var labels = stars.querySelectorAll("label");
    labels.forEach(function (l) { l.innerHTML = BF.icons.star + '<span class="visually-hidden">' + l.dataset.n + " star" + (l.dataset.n > 1 ? "s" : "") + "</span>"; });
    function paint(n) { labels.forEach(function (l) { l.classList.toggle("is-on", Number(l.dataset.n) <= n); }); }
    var current = 0;
    stars.addEventListener("change", function (e) {
      current = Number(e.target.value);
      paint(current); word.textContent = WORDS[current];
      var l = stars.querySelector('label[data-n="' + current + '"]'); l.classList.remove("pop"); void l.offsetWidth; l.classList.add("pop");
      form.querySelector(".field__error").textContent = "";
    });
    labels.forEach(function (l) {
      l.addEventListener("mouseenter", function () { paint(Number(l.dataset.n)); });
      l.addEventListener("mouseleave", function () { paint(current); });
    });
    var ta = form.querySelector("textarea"), count = form.querySelector("[data-count-left]");
    ta.addEventListener("input", function () { count.textContent = (1000 - ta.value.length) + " characters left"; });

    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      var err = form.querySelector(".field__error");
      if (!current) { err.textContent = "Tap a star to rate your visit."; stars.querySelector("input").focus(); return; }
      if (!BF.sb) { err.textContent = "Feedback service is not connected."; return; }
      var btn = form.querySelector("[type=submit]");
      btn.disabled = true; btn.innerHTML = '<span class="spinner" aria-hidden="true"></span> Sending';
      try {
        var src = new URLSearchParams(location.search).get("src") === "qr" ? "qr" : "web";
        var res = await BF.sb.rpc("submit_feedback", { p_rating: current, p_comment: ta.value.trim() || null, p_source: src, p_client: clientId() });
        if (res.error) throw res.error;
        var g = res.data && res.data.google_review_url;
        var box = document.getElementById("review-box");
        box.innerHTML = '<div class="thanks"><div class="thanks__icon">' + BF.icons.check + "</div><h2>Thank you!</h2>" +
          "<p class=\"lead mx-auto\">Your feedback went straight to the BONFREE team. We read every message.</p>" +
          (g ? '<p>Got a minute more? A public review on Google helps other people find the store.</p><a class="btn google-btn btn-lg" href="' + BF.esc(g) + '" target="_blank" rel="noopener">' + BF.icons.google + "Review us on Google</a>" : "") +
          '<p class="small muted" style="margin-top:18px">Reviews are always optional and never affect your stamps or rewards.</p>' +
          '<a class="btn btn-outline" href="index.html" style="margin-top:8px">Back to home</a></div>';
        box.scrollIntoView({ behavior: "smooth", block: "center" });
      } catch (ex) {
        err.textContent = BF.friendlyError(ex);
        btn.disabled = false; btn.textContent = "Send feedback";
      }
    });
  });
})(window.BF);
