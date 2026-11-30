/* ==========================================================================
   BONFREE — My Rewards (rewards.html)
   Uses the trusted-device card (no login). Rewards are redeemed only by
   staff scanning the membership QR at the counter.
   ========================================================================== */
(function (BF) {
  "use strict";
  var esc = BF.esc;

  function gate(root, programme, pending) {
    var ms = (programme && programme.milestones) || [];
    root.innerHTML =
      '<div class="gate">' +
        "<h2>" + (pending ? "Confirm this phone first" : "Open your card to see rewards") + "</h2>" +
        '<p class="lead mx-auto">' + (pending ? "Show your 6-digit code at the counter — your rewards appear as soon as staff confirm it." : "Your rewards live on your stamp card. Enter your mobile number once and this phone remembers you.") + "</p>" +
        '<a class="btn btn-primary btn-lg" href="card.html">' + BF.icons.card + (pending ? "Show my code" : "Open my stamp card") + "</a>" +
      "</div>" +
      (ms.length ? '<section class="panel" style="max-width:640px;margin:0 auto"><div class="panel__head"><h2 class="panel__title">What you can unlock</h2></div>' +
        BF.cardUI.trackHtml({ card: { stamps_collected: 0 }, milestones: ms }) + "</section>" : "");
  }

  function render(root, card) {
    var have = card.card.stamps_collected;
    var next = (card.milestones || []).filter(function (m) { return m.required_stamps > have; })[0];
    var redeemed = (card.reward_history || []).filter(function (r) { return r.status === "redeemed"; }).length;
    root.innerHTML =
      '<div class="reward-summary" style="margin-bottom:20px">' +
        '<div class="card-stat"><b>' + (card.rewards || []).length + "</b><span>Ready to use</span></div>" +
        '<div class="card-stat"><b>' + redeemed + "</b><span>Redeemed</span></div>" +
        '<div class="card-stat"><b>' + have + "/" + card.card.stamps_required + "</b><span>Stamps</span></div>" +
        '<div class="card-stat"><b>' + (next ? next.required_stamps - have : "—") + "</b><span>" + (next ? "To next reward" : "All unlocked") + "</span></div>" +
      "</div>" +
      '<div class="card-app__grid">' +
        '<div class="card-col">' +
          '<section class="panel"><div class="panel__head"><h2 class="panel__title">Ready to redeem</h2></div>' +
            ((card.rewards || []).length
              ? '<div class="tickets">' + card.rewards.map(function (r) { return BF.cardUI.ticketHtml(r, false); }).join("") + "</div>"
              : '<div class="empty">' + BF.icons.gift + "<h3>Nothing to redeem yet</h3><p>" + (next ? "Collect " + (next.required_stamps - have) + " more stamp" + (next.required_stamps - have === 1 ? "" : "s") + " to unlock " + esc(next.title) + "." : "Keep shopping to unlock rewards.") + "</p></div>") +
          "</section>" +
          '<section class="panel"><div class="panel__head"><h2 class="panel__title">Reward milestones</h2></div>' + BF.cardUI.trackHtml(card) + "</section>" +
        "</div>" +
        '<div class="card-col">' +
          '<section class="panel qr-panel"><div class="qr-box" id="qr" role="button" tabindex="0" aria-label="Show QR full screen"></div><div><h3>How to redeem</h3>' +
            "<p>At the counter, show this QR (or your number). Staff pick the reward and mark it used — each reward works once.</p>" +
            '<div class="actions"><button class="btn btn-primary btn-sm" type="button" id="full">' + BF.icons.scan + 'Full screen</button><a class="btn btn-outline btn-sm" href="card.html">My card</a></div></div></section>' +
          '<section class="panel"><div class="panel__head"><h2 class="panel__title">Reward history</h2></div>' + BF.cardUI.historyHtml(card, "rewards") + "</section>" +
        "</div>" +
      "</div>";
    BF.renderQRText(root.querySelector("#qr"), card.qr_payload, 300);
    var open = function () { BF.showQRFullscreen(card.qr_payload, card.masked_phone + " · " + card.membership_id); };
    root.querySelector("#qr").addEventListener("click", open);
    root.querySelector("#qr").addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
    root.querySelector("#full").addEventListener("click", open);
  }

  document.addEventListener("DOMContentLoaded", async function () {
    var root = document.getElementById("rewards-root");
    if (!root) return;
    if (!BF.sb) { root.innerHTML = '<p class="notice notice--warning">The loyalty service is not connected.</p>'; return; }
    if (!BF.card.token()) {
      var p = null;
      try { var res = await BF.sb.rpc("public_programme"); p = res.data; } catch (e) { /* ignore */ }
      return gate(root, p, BF.card.pending());
    }
    var cached = BF.card.cached();
    if (cached) render(root, cached);
    try {
      var card = await BF.card.get();
      render(root, card);
      BF.card.markSeen(card);
    } catch (err) {
      if (err.code === "DEVICE_NOT_TRUSTED" || err.code === "CARD_INACTIVE") return gate(root, null, false);
      if (!cached) root.innerHTML = '<p class="notice notice--error">' + esc(err.message) + "</p>";
      else BF.toast("Offline — showing your last saved rewards.", "warning");
    }
  });
})(window.BF);
