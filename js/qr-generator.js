/* ==========================================================================
   BONFREE-HUB — Customer QR code generator
   --------------------------------------------------------------------------
   Uses the "qrcodejs" library (loaded from cdnjs on the dashboard page):
     https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js

   The QR code contains ONLY the membership ID with a fixed prefix, e.g.
       BONFREEHUB:MEMBER:BFH-7K2M9Q
   It contains no stamp count, no email and no personal data. Scanning it
   simply tells the staff scanner which customer to look up — the stamp
   balance is always read from and written to the database on the server.
   ========================================================================== */

window.BF = window.BF || {};

(function (BF) {
  "use strict";

  BF.qrPayload = function (membershipId) {
    var prefix = (window.BF_CONFIG && window.BF_CONFIG.QR_PREFIX) || "BONFREEHUB:MEMBER:";
    return prefix + String(membershipId || "").trim().toUpperCase();
  };

  /**
   * Draw a QR code into `el`.
   * Returns true on success, false if the library is missing.
   */
  BF.renderQR = function (el, membershipId, size) {
    if (!el) return false;
    el.innerHTML = "";
    if (typeof window.QRCode !== "function") {
      el.innerHTML = '<p class="muted" style="font-size:.8rem">QR library could not load. Check your connection and refresh.</p>';
      return false;
    }
    if (!membershipId) {
      el.innerHTML = '<p class="muted" style="font-size:.8rem">Membership ID not available yet.</p>';
      return false;
    }
    /* global QRCode */
    new QRCode(el, {
      text: BF.qrPayload(membershipId),
      width: size || 256,
      height: size || 256,
      colorDark: "#0a0a0a",
      colorLight: "#ffffff",
      correctLevel: QRCode.CorrectLevel.H // high error correction = scans well on cracked/dim phone screens
    });
    el.setAttribute("title", "");          // qrcodejs adds the raw text as a tooltip; remove it
    return true;
  };
})(window.BF);
