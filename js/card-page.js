/* ==========================================================================
   BONFREE — Digital stamp card page (card.html)
   States: loading → entry (mobile number) → verify (new device) → card
   ========================================================================== */
(function (BF) {
  "use strict";
  var esc = BF.esc;
  var root, pollTimer, verifyTimer, countdownTimer, programme = null, lastCard = null;
  var params = new URLSearchParams(location.search);
  var source = params.get("src") === "qr" ? "qr" : "web";

  function setTitle(t) { document.title = t + " — BONFREE"; }

  function fmtDate(iso, time) { return BF.formatDate(iso, time); }
  function daysLeft(iso) { return iso ? Math.ceil((new Date(iso) - new Date()) / 86400000) : null; }

  /* ---------------- ENTRY ---------------- */
  async function loadProgramme() {
    if (programme !== null || !BF.sb) return programme;
    try {
      var res = await BF.sb.rpc("public_programme");
      programme = res.error ? false : res.data;
    } catch (e) { programme = false; }
    return programme;
  }

  function perksHtml(p) {
    var perks = [];
    if (p) {
      var earn = p.amount_per_stamp ? "1 stamp for every " + BF.formatMoney(p.amount_per_stamp).replace(/\.00$/, "") + " you spend"
        : (p.stamps_per_purchase > 1 ? p.stamps_per_purchase + " stamps" : "1 stamp") + " per purchase" +
          (Number(p.min_purchase_amount) > 0 ? " over " + BF.formatMoney(p.min_purchase_amount).replace(/\.00$/, "") : "");
      perks.push(earn);
      (p.milestones || []).forEach(function (m) { perks.push(m.required_stamps + " stamps → " + m.title); });
    } else {
      perks.push("Collect a stamp every time you shop in store");
      perks.push("Unlock rewards as your card fills up");
    }
    perks.push("No app, no password — your number is your card");
    return perks.map(function (t) { return "<li>" + BF.icons.check + "<span>" + esc(t) + "</span></li>"; }).join("");
  }

  async function showEntry(message, prefill) {
    stopPolling();
    setTitle("My Stamp Card");
    var p = await loadProgramme();
    var need = (p && p.stamps_required) || 10;
    root.innerHTML =
      '<div class="entry">' +
        "<div>" +
          '<span class="eyebrow">Digital stamp card</span>' +
          '<h1>Your card.<br><span class="red">Your number.</span></h1>' +
          '<p class="lead">No app. No signup. No password. Enter your mobile number to open your stamp card — first time here? We create one instantly.</p>' +
          '<form class="quick-card" id="phone-form" novalidate>' +
            (message ? '<div class="notice notice--warning" style="margin-bottom:12px">' + esc(message) + "</div>" : "") +
            '<label class="quick-card__label" for="phone-input"><span>Mobile number</span><span>India (+91)</span></label>' +
            '<div class="phone-field"><span class="phone-field__cc" aria-hidden="true">+91</span>' +
              '<input id="phone-input" name="phone" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="98765 43210" maxlength="16" required aria-describedby="phone-error phone-fine">' +
              '<button class="btn btn-primary" type="submit">Open card</button></div>' +
            '<p class="field__error" id="phone-error" role="alert"></p>' +
            '<p class="quick-card__fine" id="phone-fine">We only use your number as your loyalty ID — no messages, no spam. It is shown masked on screen. <a class="link-underline" href="privacy.html">Privacy</a></p>' +
          "</form>" +
          '<ul class="entry__perks">' + perksHtml(p) + "</ul>" +
        "</div>" +
        '<div class="entry__art" aria-hidden="true">' +
          '<span class="sticker">' + need + " stamps<small>= rewards</small></span>" +
          BF.stampCard({ collected: 3, required: need, milestones: (p && p.milestones) || [], phone: "+91 ••••• •3210", membership: "BFH-SAMPLE", sample: true, programme: p && p.name, animateFrom: 1 }) +
        "</div>" +
      "</div>";
    BF.observeReveal(root);
    var form = root.querySelector("#phone-form");
    var input = form.querySelector("input");
    var err = form.querySelector("#phone-error");
    if (prefill) input.value = prefill;
    input.addEventListener("input", function () {
      if (!/[+]/.test(input.value)) {
        var pos = input.value.length;
        input.value = BF.phone.format(input.value);
        if (pos === input.value.length) input.setSelectionRange(pos, pos);
      }
      if (err.textContent) err.textContent = "";
    });
    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      var v = input.value;
      var problem = BF.phone.validate(v);
      if (problem) { err.textContent = problem; input.focus(); return; }
      var btn = form.querySelector("button[type=submit]");
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner" aria-hidden="true"></span> Opening';
      try {
        var r = await BF.card.open(v, source);
        if (r.status === "verify_required") return showVerify();
        BF.card.markSeen(null);
        showCard(r.card, { welcome: r.status === "created" });
      } catch (ex) {
        err.textContent = ex.message;
        btn.disabled = false;
        btn.textContent = "Open card";
      }
    });
    if (!("ontouchstart" in window)) input.focus();
  }

  /* ---------------- VERIFY (known number, new device) ---------------- */
  function showVerify() {
    stopPolling();
    var p = BF.card.pending();
    if (!p) return showEntry("That request expired. Enter your number again.");
    setTitle("Confirm this phone");
    var digits = String(p.code).split("").map(function (d, i) { return '<span style="--i:' + i + '">' + esc(d) + "</span>"; }).join("");
    root.innerHTML =
      '<div class="verify">' +
        '<span class="eyebrow eyebrow--plain">Welcome back · ' + esc(p.masked_phone || "") + "</span>" +
        "<h1>Show this code<br>at the counter</h1>" +
        '<p class="lead mx-auto">This number already has a BONFREE card. To keep your stamps safe, a team member confirms new phones in store — it takes 10 seconds.</p>' +
        '<div class="code-digits" aria-label="Your code is ' + esc(String(p.code).split("").join(" ")) + '">' + digits + "</div>" +
        '<p class="verify__timer" aria-live="polite"><span id="vt"></span></p>' +
        '<ol class="verify__steps">' +
          "<li><b>1</b><span>Tell staff your mobile number.</span></li>" +
          "<li><b>2</b><span>Read out or show the code above.</span></li>" +
          "<li><b>3</b><span>Your card opens here automatically — keep this page open.</span></li>" +
        "</ol>" +
        '<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:16px">' +
          '<button type="button" class="btn btn-outline" id="v-other">Use a different number</button>' +
          '<a href="/discount-calc.html" class="btn btn-primary" style="text-decoration:none">💸 Check My Discount</a>' +
        '</div>' +
      "</div>";
    root.querySelector("#v-other").addEventListener("click", async function () {
      await BF.card.forget();
      showEntry();
    });
    var vt = root.querySelector("#vt");
    function tick() {
      var s = Math.max(0, Math.round((new Date(p.expires_at) - new Date()) / 1000));
      vt.textContent = s > 0 ? "Code valid for " + Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0") : "Code expired";
      if (s <= 0) { stopPolling(); showEntry("Your code expired. Enter your number to get a new one."); }
    }
    tick();
    countdownTimer = setInterval(tick, 1000);
    async function check() {
      try {
        var r = await BF.card.linkStatus();
        if (r.status === "ok") { BF.toast("Phone confirmed — welcome back!", "success"); BF.card.markSeen(null); return showCard(r.card, { verified: true }); }
        if (r.status === "expired") return showEntry("Your code expired. Enter your number to get a new one.");
        if (r.status === "invalid" || r.status === "revoked" || r.status === "inactive") return showEntry("Please enter your number again.");
      } catch (e) { /* network hiccup: keep polling */ }
    }
    verifyTimer = setInterval(check, 4000);
  }

  /* ---------------- CARD ---------------- */
  function ticketHtml(r, isNew) {
    var v = BF.rewardValue(r);
    var dl = daysLeft(r.expires_at);
    return '<article class="ticket' + (dl !== null && dl <= 7 ? " ticket--soon" : "") + (isNew ? " is-new" : "") + '">' +
      '<div class="ticket__main"><span class="ticket__type">' + (r.status === "redemption_requested" ? "Redemption requested" : "Ready to redeem") + "</span>" +
        "<h3>" + esc(r.title) + "</h3>" + (r.description ? "<p>" + esc(r.description) + "</p>" : "") +
        (r.terms ? '<p class="small" style="margin-top:6px;opacity:.8">' + esc(r.terms) + "</p>" : "") +
        '<div class="ticket__code"><span class="voucher-code">' + esc(r.voucher_code) + "</span></div></div>" +
      '<div class="ticket__side"><div><div class="ticket__value">' + esc(v.big) + "<small>" + esc(v.small) + "</small></div>" +
        '<div class="ticket__exp">' + (r.expires_at ? (dl <= 0 ? "Expires today" : "Expires in " + dl + " day" + (dl === 1 ? "" : "s")) : "No expiry") + "</div></div></div>" +
    "</article>";
  }

  function trackHtml(card) {
    var have = card.card.stamps_collected, ms = card.milestones || [];
    if (!ms.length) return '<p class="muted">Rewards for this card will appear here.</p>';
    var firstNext = true;
    return '<div class="track">' + ms.map(function (m) {
      var done = have >= m.required_stamps;
      var cls = done ? " is-done" : (firstNext ? " is-next" : "");
      if (!done) firstNext = false;
      return '<div class="track__item' + cls + '"><span class="track__node">' + (done ? BF.icons.check.replace('viewBox', 'width="22" height="22" viewBox') : m.required_stamps) + "</span>" +
        "<div><h4>" + esc(m.title) + "</h4>" + (m.description ? "<p>" + esc(m.description) + "</p>" : "") + "</div>" +
        '<span class="left">' + (done ? "Unlocked" : (m.required_stamps - have) + " to go") + "</span></div>";
    }).join("") + "</div>";
  }

  function historyHtml(card, which) {
    if (which === "rewards") {
      var rh = card.reward_history || [];
      if (!rh.length) return '<div class="empty"><p>No redeemed or expired rewards yet.</p></div>';
      return '<ul class="history">' + rh.map(function (r) {
        var map = { redeemed: ["Redeemed", "var(--leaf)", BF.icons.check], expired: ["Expired", "var(--cream)", BF.icons.clock], cancelled: ["Cancelled", "var(--cream)", BF.icons.clock] };
        var s = map[r.status] || [r.status, "var(--cream)", BF.icons.gift];
        return '<li><span class="ic" style="--c:' + s[1] + '">' + s[2] + "</span><div><strong>" + esc(r.title) + "</strong><small>" + esc(s[0]) + " · " + fmtDate(r.redeemed_at || r.at) + "</small></div>" +
          '<span class="small muted">' + esc(r.voucher_code) + "</span></li>";
      }).join("") + "</ul>";
    }
    var sh = card.stamp_history || [];
    if (!sh.length) return '<div class="empty">' + BF.icons.bag + "<h3>No stamps yet</h3><p>Shop in store and show your QR at the counter to collect your first stamp.</p></div>";
    return '<ul class="history">' + sh.map(function (t, i) {
      var rev = t.status === "reversed";
      return '<li><span class="ic" style="--c:' + (rev ? "var(--cream)" : ["#FFD7BF", "#CFEAF0", "#F9E0EC", "#DDEFD3"][i % 4]) + '">+' + Number(t.stamps_awarded) + "</span>" +
        "<div><strong>" + (rev ? "Stamp reversed" : "In-store purchase") + (t.campaign ? " · " + esc(t.campaign) : "") + "</strong>" +
        "<small>" + fmtDate(t.created_at, true) + " · Receipt " + esc(t.purchase_reference) + "</small></div>" +
        '<span class="amt' + (rev ? " minus" : "") + '">+' + Number(t.stamps_awarded) + "</span></li>";
    }).join("") + "</ul>";
  }

  function offersHtml(card) {
    var o = card.offers || [];
    if (!o.length) return "";
    return '<section class="panel panel--ink"><div class="panel__head"><h2 class="panel__title">Member offers</h2><span class="badge badge--orange">Live</span></div>' +
      '<div class="tickets">' + o.slice(0, 4).map(function (x) {
        var perk = x.campaign_type === "loyalty_offer" ? (Number(x.stamp_multiplier) > 1 ? "×" + Number(x.stamp_multiplier) + " stamps" : "") + (x.bonus_stamps ? " +" + x.bonus_stamps + " bonus" : "") : "";
        return '<div style="border-bottom:2px dashed #4a3c3c;padding-bottom:12px"><span class="badge ' + (x.audience === "members" ? "badge--orange" : "") + '">' + (x.audience === "members" ? "Members only" : "In store") + "</span>" +
          '<h3 style="font-size:1.5rem;margin:8px 0 4px">' + esc(x.title) + "</h3>" + (x.description ? '<p class="small" style="margin:0;color:#E9DCCB">' + esc(x.description) + "</p>" : "") +
          (perk ? '<p style="margin:6px 0 0;color:var(--sun);font-weight:700">' + esc(perk) + "</p>" : "") +
          '<p class="small" style="margin:6px 0 0;color:#C9BBA8">Ends ' + fmtDate(x.ends_at) + "</p></div>";
      }).join("") + '</div><a class="btn btn-orange btn-sm" style="margin-top:14px" href="offers.html">All offers</a></section>';
  }

  function render(card, opts) {
    opts = opts || {};
    lastCard = card;
    var seen = BF.card.seen();
    var c = card.card;
    var animateFrom = -1, newStamps = 0, newRewards = [], completedNow = false;
    if (seen) {
      newStamps = Math.max(0, Number(card.total_stamps) - seen.total);
      completedNow = Number(card.completed_cards) > seen.completed;
      if (newStamps > 0) animateFrom = Math.max(1, c.stamps_collected - newStamps + 1);
      newRewards = (card.rewards || []).filter(function (r) { return seen.rewards.indexOf(r.id) === -1; });
    } else if (opts.firstRender && c.stamps_collected > 0) {
      animateFrom = 1;
    }
    var progName = card.programme ? card.programme.name : "";
    setTitle("My Stamp Card");

    root.innerHTML =
      '<div class="card-toolbar" style="margin-bottom:16px"><span class="live-dot" id="live">Live card</span>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn btn-outline btn-sm" href="rewards.html">' + BF.icons.gift + "My rewards</a>" +
        '<button class="btn btn-ghost btn-sm" type="button" id="not-me">Not you?</button></div></div>' +
      '<div class="card-app__grid">' +
        '<div class="card-col">' +
          '<div id="sc">' + BF.stampCard({ collected: c.stamps_collected, required: c.stamps_required, milestones: card.milestones, phone: card.masked_phone, membership: card.membership_id, programme: progName, animateFrom: animateFrom }) + "</div>" +
          '<button class="btn btn-dark btn-lg btn-block show-qr-mobile" type="button" data-qr>' + BF.icons.qr + "Show my QR at the counter</button>" +
          '<div class="card-stats"><div class="card-stat"><b>' + Number(card.total_stamps) + "</b><span>Stamps</span></div>" +
            '<div class="card-stat"><b>' + Number(card.visits) + "</b><span>Visits</span></div>" +
            '<div class="card-stat"><b>' + Number(card.completed_cards) + "</b><span>Cards done</span></div></div>" +
          '<section class="panel"><div class="panel__head"><h2 class="panel__title">Your rewards</h2>' + ((card.rewards || []).length ? '<span class="badge badge--success">' + card.rewards.length + " ready</span>" : "") + "</div>" +
            ((card.rewards || []).length
              ? '<div class="tickets">' + card.rewards.map(function (r) { return ticketHtml(r, newRewards.indexOf(r) > -1); }).join("") + '</div><p class="small muted" style="margin:12px 0 0">To redeem, show your QR to staff at the counter. Each reward can be used once.</p>'
              : '<div class="empty" style="padding:12px">' + BF.icons.gift + "<p>No rewards ready yet. " + (card.milestones && card.milestones.length ? "Keep collecting — your next reward is on the way." : "") + "</p></div>") +
          "</section>" +
          '<section class="panel"><div class="panel__head"><h2 class="panel__title">Upcoming rewards</h2></div>' + trackHtml(card) + "</section>" +
        "</div>" +
        '<div class="card-col">' +
          '<section class="panel qr-panel"><div class="qr-box" id="qr" data-qr role="button" tabindex="0" aria-label="Show QR code full screen"></div>' +
            '<div><h3>Membership QR</h3><p>Staff scan this after you pay to add your stamps or redeem a reward. Scanning it can never add stamps by itself.</p>' +
            '<p class="small" style="font-weight:700;letter-spacing:.08em;color:var(--ink)">' + esc(card.membership_id) + "</p>" +
            '<div class="actions"><button class="btn btn-primary btn-sm" type="button" data-qr>' + BF.icons.scan + 'Full screen</button><button class="btn btn-outline btn-sm" type="button" id="new-qr">' + BF.icons.refresh + "New QR</button></div></div></section>" +
          '<section class="panel"><div class="tabs" role="tablist"><button role="tab" aria-selected="true" data-tab="stamps">Stamp history</button><button role="tab" aria-selected="false" data-tab="rewards">Reward history</button></div>' +
            '<div id="hist" role="tabpanel">' + historyHtml(card, "stamps") + "</div></section>" +
          offersHtml(card) +
          '<section class="panel panel--cream"><h2 class="panel__title" style="margin-bottom:10px">Keep it handy</h2>' +
            '<p class="small">Add BONFREE to your home screen to open your card in one tap at the counter.</p>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-dark btn-sm" type="button" id="install">' + BF.icons.download + "Add to home screen</button>" +
            '<a class="btn btn-outline btn-sm" href="review.html">' + BF.icons.starO + "Review the store</a></div>" +
            '<p class="small muted" style="margin:12px 0 0">Member since ' + fmtDate(card.member_since) + (card.verified ? " · Verified in store" : "") + "</p></section>" +
        "</div>" +
      "</div>";

    // QR
    BF.renderQRText(root.querySelector("#qr"), card.qr_payload, 300);
    root.querySelectorAll("[data-qr]").forEach(function (b) {
      b.addEventListener("click", function () { BF.showQRFullscreen(lastCard.qr_payload, lastCard.masked_phone + " · " + lastCard.membership_id); });
      b.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); b.click(); } });
    });
    root.querySelector("#new-qr").addEventListener("click", async function (e) {
      var btn = e.currentTarget;
      var m = BF.modal('<h2 style="font-size:2rem">New QR code?</h2><p>Your old QR (and any screenshot of it) will stop working. Your stamps and rewards stay exactly the same.</p>' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn btn-primary" type="button" id="do-rotate" data-autofocus>Make new QR</button><button class="btn btn-outline" type="button" data-close>Cancel</button></div>');
      m.el.querySelector("#do-rotate").addEventListener("click", async function () {
        m.close();
        btn.disabled = true;
        try {
          var payload = await BF.card.rotateQR();
          lastCard.qr_payload = payload;
          BF.renderQRText(root.querySelector("#qr"), payload, 300);
          BF.toast("New QR ready. Old screenshots no longer work.", "success");
        } catch (err) { BF.toast(err.message, "error"); }
        btn.disabled = false;
      });
    });
    root.querySelector("#not-me").addEventListener("click", function () {
      var m = BF.modal('<h2 style="font-size:2rem">Use another number?</h2><p>This removes the card from <strong>this phone only</strong>. Your stamps and rewards stay safe on your number.</p>' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn btn-primary" type="button" id="do-forget" data-autofocus>Remove from this phone</button><button class="btn btn-outline" type="button" data-close>Keep</button></div>');
      m.el.querySelector("#do-forget").addEventListener("click", async function () {
        m.close();
        await BF.card.forget();
        showEntry();
      });
    });
    root.querySelectorAll("[data-tab]").forEach(function (t) {
      t.addEventListener("click", function () {
        root.querySelectorAll("[data-tab]").forEach(function (x) { x.setAttribute("aria-selected", String(x === t)); });
        root.querySelector("#hist").innerHTML = historyHtml(lastCard, t.dataset.tab);
      });
    });
    var inst = root.querySelector("#install");
    inst.addEventListener("click", function () { if (BF.pwa) BF.pwa.prompt(); });
    if (BF.pwa && BF.pwa.isStandalone()) inst.closest(".panel").querySelector("p").textContent = "You're using the BONFREE app. Your card is one tap away.";
    BF.observeReveal(root);
    requestAnimationFrame(function () {
      var bar = root.querySelector(".progress__bar");
      if (bar) bar.style.width = bar.dataset.progress + "%";
    });

    // Celebrations
    if (opts.welcome) {
      BF.confetti();
      BF.modal('<div class="celebrate"><div class="celebrate__badge">' + BF.stampSVG(0) + '</div><h2>You\'re in!</h2>' +
        "<p>Your BONFREE stamp card is saved on this phone. After each purchase, show your QR at the counter to collect stamps.</p>" +
        '<button class="btn btn-primary btn-block" type="button" data-close data-autofocus>Show me my card</button></div>');
      if (BF.pwa) setTimeout(function () { BF.pwa.suggest(); }, 2500);
    } else if (newRewards.length || completedNow) {
      BF.confetti(3200);
      var r = newRewards[0];
      BF.modal('<div class="celebrate"><div class="celebrate__badge">' + BF.icons.gift + "</div><h2>" + (completedNow ? "Card complete!" : "Reward unlocked!") + "</h2>" +
        (r ? "<p><strong>" + esc(r.title) + "</strong> is ready. Show your QR at the counter to use it.</p><p><span class=\"voucher-code\">" + esc(r.voucher_code) + "</span></p>" : "<p>Your new card has started — keep collecting!</p>") +
        '<button class="btn btn-primary btn-block" type="button" data-close data-autofocus>Let\'s go</button></div>');
    } else if (newStamps > 0) {
      BF.toast("+" + newStamps + " stamp" + (newStamps > 1 ? "s" : "") + " added. Nice one!", "success");
    }
    BF.card.markSeen(card);
  }

  function showCard(card, opts) {
    stopPolling();
    render(card, Object.assign({ firstRender: true }, opts || {}));
    startPolling();
  }

  /* Live refresh: every 15 s while the page is visible (and when it becomes visible). */
  function startPolling() {
    stopPolling();
    pollTimer = setInterval(refresh, 15000);
  }
  function stopPolling() {
    clearInterval(pollTimer); clearInterval(verifyTimer); clearInterval(countdownTimer);
    pollTimer = verifyTimer = countdownTimer = null;
  }
  async function refresh() {
    if (document.hidden || !lastCard) return;
    var live = document.getElementById("live");
    try {
      var card = await BF.card.get();
      if (live) live.classList.remove("is-off");
      if (JSON.stringify(card) !== JSON.stringify(lastCard)) {
        var y = window.scrollY;
        var full = document.querySelector(".qr-full");
        if (full) {
          // Staff just scanned and added stamps: close the full-screen QR to show the result.
          if (Number(card.total_stamps) !== Number(lastCard.total_stamps) || (card.rewards || []).length !== (lastCard.rewards || []).length) full.remove();
          else return;
        }
        render(card);
        window.scrollTo(0, y);
      }
    } catch (err) {
      if (err.code === "DEVICE_NOT_TRUSTED" || err.code === "CARD_INACTIVE") return showEntry(err.message);
      if (live) live.classList.add("is-off");
    }
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden && pollTimer) refresh(); });

  // Shared with rewards.html
  BF.cardUI = { ticketHtml: ticketHtml, trackHtml: trackHtml, historyHtml: historyHtml };

  /* ---------------- Boot ---------------- */
  document.addEventListener("DOMContentLoaded", async function () {
    root = document.getElementById("card-root");
    if (!root) return;
    if (!BF.sb) {
      root.innerHTML = '<div class="gate"><h1>Card service offline</h1><p class="lead mx-auto">The loyalty service is not connected. Please ask a member of staff.</p></div>';
      return;
    }
    if (BF.card.pending() && !BF.card.token()) return showVerify();
    if (BF.card.token()) {
      var cached = BF.card.cached();
      if (cached) render(cached, { firstRender: true });
      else root.innerHTML = '<div class="card-skeleton" aria-busy="true" aria-label="Loading your card"><div class="skeleton"></div><div class="skeleton"></div></div>';
      try {
        var card = await BF.card.get();
        if (!cached || JSON.stringify(card) !== JSON.stringify(cached)) render(card, { firstRender: !cached });
        startPolling();
      } catch (err) {
        if (err.code === "DEVICE_NOT_TRUSTED" || err.code === "CARD_INACTIVE") return showEntry(err.code === "CARD_INACTIVE" ? err.message : "Please enter your number to open your card again.");
        if (cached) { BF.toast("You're offline — showing your last saved card.", "warning"); var l = document.getElementById("live"); if (l) l.classList.add("is-off"); startPolling(); }
        else showEntry(err.message);
      }
      return;
    }
    showEntry();
  });
})(window.BF);
