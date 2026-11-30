/* ==========================================================================
   BONFREE-HUB — Loyalty card renderer
   --------------------------------------------------------------------------
   BF.renderLoyaltyCard(container, options) draws the black stamp card.
   Used on the homepage (sample card) and the customer dashboard (real card).

   IMPORTANT: this file only DISPLAYS stamps. It never changes stamp balances.
   Stamps can only be awarded by authorised staff through a secure
   server-side function (Phase 6).

   options = {
     collected:   number of stamps the customer has on this card
     required:    stamps needed to complete the card
     memberName:  name printed on the card
     memberId:    membership ID printed on the card
     tier:        small label top-right (e.g. "Member")
     programme:   programme name (subtitle under the logo)
     sample:      true → shows "SAMPLE" instead of real data
   }
   ========================================================================== */

window.BF = window.BF || {};

(function (BF) {
  "use strict";

  BF.renderLoyaltyCard = function (container, options) {
    if (!container) return;
    var o = options || {};
    var esc = BF.esc;
    var required = Math.max(1, Math.min(30, parseInt(o.required, 10) || 10));
    var collected = Math.max(0, Math.min(required, parseInt(o.collected, 10) || 0));
    var pct = Math.round((collected / required) * 100);

    var stampsHtml = "";
    for (var i = 1; i <= required; i++) {
      var filled = i <= collected;
      var isReward = i === required; // last circle is the reward slot
      var cls = "stamp" + (filled ? " is-filled" : "") + (isReward ? " is-reward" : "");
      var inner = filled
        ? (isReward ? BF.icons.gift : BF.icons.check)
        : (isReward ? BF.icons.gift : String(i));
      // stagger the stamp-in animation
      var style = filled ? ' style="animation-delay:' + (i * 0.07).toFixed(2) + 's"' : "";
      stampsHtml += '<div class="' + cls + '"' + style + ' aria-hidden="true">' + inner + "</div>";
    }

    // 5 columns normally; 6 for 12, 4 for 8 etc. keeps rows tidy
    var cols = required <= 5 ? required : (required % 5 === 0 ? 5 : (required % 6 === 0 ? 6 : (required % 4 === 0 ? 4 : 5)));

    container.innerHTML =
      '<div class="l-card' + (o.tilt ? " l-card--tilt" : "") + '" role="img" aria-label="Loyalty card: ' +
        collected + " of " + required + ' stamps collected">' +
        '<div class="l-card__top">' +
          '<div class="l-card__brand">BONFREE-HUB<small>' + esc(o.programme || "LOYALTY CLUB") + "</small></div>" +
          '<span class="l-card__tier">' + esc(o.sample ? "Sample" : (o.tier || "Member")) + "</span>" +
        "</div>" +
        '<div class="stamps" style="grid-template-columns:repeat(' + cols + ',1fr)">' + stampsHtml + "</div>" +
        "<div>" +
          '<div class="progress" aria-hidden="true"><div class="progress__bar" data-progress="' + pct + '"></div></div>' +
          '<div class="l-card__bottom" style="margin-top:14px">' +
            '<div><span class="l-card__label">Member</span><span class="l-card__value">' + esc(o.memberName || "Your Name") + "</span></div>" +
            '<div style="text-align:right"><span class="l-card__label">' + (o.memberId ? "Membership ID" : "Stamps") + '</span><span class="l-card__value">' +
              (o.memberId ? esc(o.memberId) : collected + " / " + required) + "</span></div>" +
          "</div>" +
        "</div>" +
      "</div>";

    if (BF.observeReveal) BF.observeReveal(container);
  };
})(window.BF);
