/* ==========================================================================
   BONFREE-HUB — Homepage & Loyalty page extras
   Draws the clearly-labelled SAMPLE loyalty card (no real data).
   ========================================================================== */
(function (BF) {
  "use strict";
  document.addEventListener("DOMContentLoaded", function () {
    var el = document.getElementById("sample-card");
    if (el && BF.renderLoyaltyCard) {
      BF.renderLoyaltyCard(el, { collected: 7, required: 10, memberName: "Your Name", sample: true, tilt: true });
    }
  });
})(window.BF);
