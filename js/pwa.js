/* ==========================================================================
   BONFREE — Progressive Web App helpers
   • Registers the service worker (offline shell + cached card page).
   • BF.pwa.prompt()  — "Add to home screen" (Android/desktop native prompt,
                         step-by-step instructions on iPhone).
   • BF.pwa.suggest() — gentle install bar (shown at most once a week).
   ========================================================================== */
(function (BF) {
  "use strict";
  var deferred = null;
  var isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  function isStandalone() {
    return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  }

  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); deferred = e; });
  window.addEventListener("appinstalled", function () { deferred = null; var b = document.querySelector(".install-bar"); if (b) b.remove(); BF.toast && BF.toast("BONFREE added to your home screen.", "success"); });

  function iosHelp() {
    BF.modal('<h2 style="font-size:2rem">Add to home screen</h2><ol class="verify__steps" style="margin:16px 0">' +
      "<li><b>1</b><span>Tap the <strong>Share</strong> button in Safari (square with an arrow).</span></li>" +
      "<li><b>2</b><span>Scroll and tap <strong>Add to Home Screen</strong>.</span></li>" +
      "<li><b>3</b><span>Tap <strong>Add</strong>. Your card is now one tap away.</span></li></ol>" +
      '<button class="btn btn-primary btn-block" type="button" data-close data-autofocus>Got it</button>');
  }

  async function prompt() {
    if (isStandalone()) { BF.toast("You're already using the BONFREE app.", "success"); return; }
    if (deferred) {
      deferred.prompt();
      try { await deferred.userChoice; } catch (e) { /* ignore */ }
      deferred = null;
      return;
    }
    if (isIOS) return iosHelp();
    BF.modal('<h2 style="font-size:2rem">Add to home screen</h2><p>Open your browser menu (⋮) and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.</p>' +
      '<button class="btn btn-primary btn-block" type="button" data-close data-autofocus>OK</button>');
  }

  function suggest() {
    if (isStandalone() || document.querySelector(".install-bar") || !(deferred || isIOS)) return;
    try {
      var last = Number(localStorage.getItem("bf.installAsked") || 0);
      if (Date.now() - last < 7 * 86400000) return;
      localStorage.setItem("bf.installAsked", String(Date.now()));
    } catch (e) { /* ignore */ }
    var bar = document.createElement("div");
    bar.className = "install-bar";
    bar.setAttribute("role", "dialog");
    bar.setAttribute("aria-label", "Install BONFREE");
    bar.innerHTML = '<img src="assets/icons/icon-192.png" alt="" width="46" height="46"><p><strong>Keep your card one tap away</strong>Add BONFREE to your home screen.</p>' +
      '<button class="btn btn-primary btn-sm" type="button">Add</button><button class="install-bar__close" type="button" aria-label="Dismiss">&times;</button>';
    bar.querySelector(".btn").addEventListener("click", function () { bar.remove(); prompt(); });
    bar.querySelector(".install-bar__close").addEventListener("click", function () { bar.remove(); });
    document.body.appendChild(bar);
  }

  BF.pwa = { prompt: prompt, suggest: suggest, isStandalone: isStandalone };

  var secure = location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1";
  if ("serviceWorker" in navigator && secure) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(function () { /* offline features unavailable */ });
    });
  }
})(window.BF);
