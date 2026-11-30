/* BONFREE — Store QR landing (scan.html?src=counter). Counts the scan for
   statistics only — scanning NEVER awards stamps. */
(function (BF) {
  "use strict";
  var esc = BF.esc;
  function visitor() {
    try {
      var id = localStorage.getItem("bf.client");
      if (!id) { var a = new Uint8Array(12); crypto.getRandomValues(a); id = Array.prototype.map.call(a, function (b) { return ("0" + b.toString(16)).slice(-2); }).join(""); localStorage.setItem("bf.client", id); }
      return id;
    } catch (e) { return null; }
  }
  document.addEventListener("DOMContentLoaded", async function () {
    var src = (new URLSearchParams(location.search).get("src") || "store").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 30) || "store";
    if (BF.sb) BF.sb.rpc("log_qr_scan", { p_source: src, p_visitor: visitor() }).then(function () {}, function () {});
    var wb = document.getElementById("welcome");
    if (BF.card.token()) {
      var draw = function (c) {
        if (!c) return;
        var have = c.card.stamps_collected, need = c.card.stamps_required;
        wb.innerHTML = '<a class="welcome-back" href="card.html?src=qr"><span class="welcome-back__ring" style="--p:' + Math.round(have / need * 100) + '"><span>' + have + "/" + need + "</span></span>" +
          "<span><small>Welcome back · " + esc(c.masked_phone) + "</small><strong>" + ((c.rewards || []).length ? c.rewards.length + " reward" + (c.rewards.length > 1 ? "s" : "") + " ready!" : "Show my QR →") + "</strong></span></a>";
        wb.hidden = false;
      };
      draw(BF.card.cached());
      BF.card.get().then(draw, function () { /* keep cached */ });
    }
  });
})(window.BF);
