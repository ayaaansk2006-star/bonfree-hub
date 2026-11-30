/* ==========================================================================
   BONFREE-HUB — Customer dashboard (customer-dashboard.html)
   --------------------------------------------------------------------------
   LIVE MODE (Supabase configured):
     - Requires a signed-in user, otherwise redirects to login.html
     - Reads ONLY the customer's own rows (enforced by RLS in the database).
     - Customers can edit only name, mobile, birthday (once) and marketing
       preference. They can NEVER change stamps, cards or rewards.
     - Redemption is only *requested* (RPC request_redemption); staff complete
       it in store (RPC complete_redemption).

   DEMO MODE (Supabase not configured):
     - Shows clearly-labelled SAMPLE data. Nothing is saved.
   ========================================================================== */

window.BF = window.BF || {};

(function (BF) {
  "use strict";

  var esc = BF.esc;
  var state = { user: null, data: null, demo: false, surveyAnswers: {} };

  /* ------------------------------------------------------------------
     DEMO DATA — only used when Supabase is NOT configured.
     ------------------------------------------------------------------ */
  function demoData() {
    var now = Date.now(), day = 86400000;
    var iso = function (offsetDays) { return new Date(now + offsetDays * day).toISOString(); };
    return {
      profile: { full_name: "Sample Member", phone: "+919800000000", email: "sample@example.com", membership_id: "BFH-DEMO01", role: "customer", created_at: iso(-120), date_of_birth: null, marketing_opt_in: true },
      programme: { id: "p1", name: "Signature Club", stamps_required: 10, min_purchase_amount: 20, reward_description: "15% off your next full-price purchase" },
      card: { stamps_collected: 7, stamps_required: 10, status: "active" },
      completedCards: 2,
      lifetimeStamps: 27,
      rewards: [
        { id: "r1", title: "10% Member Voucher", description: "10% off any single purchase.", required_stamps: 5 },
        { id: "r2", title: "15% Off Full-Price", description: "15% off your next full-price purchase.", required_stamps: 10 }
      ],
      customerRewards: [
        { id: "cr1", status: "unlocked", voucher_code: "DEMO-10OFF", unlocked_at: iso(-6), expires_at: iso(54), reward: { title: "10% Member Voucher", description: "10% off any single purchase." } },
        { id: "cr2", status: "redeemed", voucher_code: "DEMO-15FP", unlocked_at: iso(-70), redeemed_at: iso(-60), reward: { title: "15% Off Full-Price", description: "15% off your next full-price purchase." } }
      ],
      transactions: [
        { created_at: iso(-2), purchase_reference: "DEMO-INV-1042", purchase_amount: 86, stamps_awarded: 1, status: "completed" },
        { created_at: iso(-9), purchase_reference: "DEMO-INV-1017", purchase_amount: 142.5, stamps_awarded: 2, status: "completed" },
        { created_at: iso(-21), purchase_reference: "DEMO-INV-0988", purchase_amount: 54, stamps_awarded: 1, status: "completed" }
      ],
      purchases: [
        { created_at: iso(-2), purchase_reference: "DEMO-INV-1042", amount: 86, qualified: true },
        { created_at: iso(-9), purchase_reference: "DEMO-INV-1017", amount: 142.5, qualified: true },
        { created_at: iso(-15), purchase_reference: "DEMO-INV-1001", amount: 18, qualified: false }
      ],
      campaigns: [
        { id: "c1", title: "Double Stamp Weekend", description: "Earn twice the stamps on every qualifying purchase this weekend.", campaign_type: "loyalty_offer", stamp_multiplier: 2, bonus_stamps: 0, ends_at: iso(3) }
      ],
      surveys: [
        { id: "s1", title: "How was your last visit?", description: "Two quick questions — thank you!", questions: [
          { id: "q1", question_text: "How would you rate your in-store experience?", question_type: "rating", options: [], is_required: true },
          { id: "q2", question_text: "What did you shop for?", question_type: "multiple_choice", options: ["Womenswear", "Menswear", "Accessories"], is_required: true }
        ] }
      ]
    };
  }

  /* ------------------------------------------------------------------
     LIVE DATA
     ------------------------------------------------------------------ */
  async function loadLiveData(user) {
    var sb = BF.sb, uid = user.id;

    var res = await Promise.all([
      sb.from("profiles").select("id, full_name, phone, email, membership_id, role, date_of_birth, marketing_opt_in, created_at").eq("id", uid).single(),
      sb.from("loyalty_programmes").select("id, name, stamps_required, min_purchase_amount, reward_description").eq("is_active", true).maybeSingle(),
      sb.from("loyalty_cards").select("id, programme_id, stamps_collected, stamps_required, status, completed_at, created_at").eq("customer_id", uid).order("created_at", { ascending: false }),
      sb.from("stamp_transactions").select("id, purchase_reference, purchase_amount, stamps_awarded, status, created_at").eq("customer_id", uid).order("created_at", { ascending: false }).limit(100),
      sb.from("purchases").select("id, purchase_reference, amount, qualified, created_at").eq("customer_id", uid).order("created_at", { ascending: false }).limit(100),
      sb.from("customer_rewards").select("id, status, voucher_code, unlocked_at, requested_at, redeemed_at, expires_at, reward:rewards(title, description, required_stamps)").eq("customer_id", uid).order("unlocked_at", { ascending: false }),
      sb.from("campaigns").select("id, title, description, campaign_type, stamp_multiplier, bonus_stamps, starts_at, ends_at").order("ends_at", { ascending: true }),
      sb.from("surveys").select("id, title, description, questions:survey_questions(id, question_text, question_type, options, is_required, position)"),
      sb.from("survey_responses").select("survey_id").eq("customer_id", uid)
    ]);
    var err = res.map(function (r) { return r.error; }).filter(Boolean)[0];
    if (err) throw err;

    var profile = res[0].data;
    var programme = res[1].data;
    var cards = res[2].data || [];
    var txns = res[3].data || [];
    var card = programme ? cards.filter(function (c) { return c.programme_id === programme.id && c.status === "active"; })[0] : null;
    // No card yet → show an empty card for the active programme (created on first stamp).
    if (!card && programme) card = { stamps_collected: 0, stamps_required: programme.stamps_required, status: "active", virtual: true };

    var rewards = [];
    if (programme) {
      var rw = await sb.from("rewards").select("id, title, description, required_stamps, valid_until")
        .eq("programme_id", programme.id).eq("is_active", true).order("required_stamps", { ascending: true });
      if (rw.error) throw rw.error;
      rewards = rw.data || [];
    }

    var answered = (res[8].data || []).map(function (r) { return r.survey_id; });
    var surveys = (res[7].data || []).filter(function (s) { return answered.indexOf(s.id) === -1; });
    surveys.forEach(function (s) { (s.questions || []).sort(function (a, b) { return a.position - b.position; }); });

    return {
      profile: profile,
      programme: programme,
      card: card,
      completedCards: cards.filter(function (c) { return c.status === "completed"; }).length,
      lifetimeStamps: txns.filter(function (t) { return t.status === "completed"; })
        .reduce(function (sum, t) { return sum + (Number(t.stamps_awarded) || 0); }, 0),
      transactions: txns,
      purchases: res[4].data || [],
      customerRewards: res[5].data || [],
      rewards: rewards,
      campaigns: res[6].data || [],
      surveys: surveys
    };
  }

  /* ------------------------------------------------------------------
     RENDERING
     ------------------------------------------------------------------ */
  function isExpired(r) {
    return (r.status === "unlocked" || r.status === "redemption_requested") && r.expires_at && new Date(r.expires_at) <= new Date();
  }

  function statusBadge(status) {
    var map = {
      completed: ["success", "Completed"], unlocked: ["dark", "Ready to use"],
      redemption_requested: ["warning", "Awaiting staff"], redeemed: ["", "Redeemed"],
      expired: ["danger", "Expired"], cancelled: ["danger", "Cancelled"],
      reversed: ["danger", "Reversed"]
    };
    var m = map[status] || ["", status || "—"];
    return '<span class="badge' + (m[0] ? " badge--" + m[0] : "") + '">' + esc(m[1]) + "</span>";
  }

  function emptyRow(cols, text) {
    return '<tr><td colspan="' + cols + '"><div class="empty">' + BF.icons.inbox + "<p>" + esc(text) + "</p></div></td></tr>";
  }

  function render(d) {
    var p = d.profile || {};
    var firstName = (p.full_name || "Member").split(" ")[0];

    // Staff/admin accounts don't collect stamps — point them to the admin panel.
    var staffNote = document.getElementById("staff-note");
    if (staffNote) staffNote.hidden = !(p.role === "staff" || p.role === "admin");

    setText("dash-greeting", greeting() + ", " + firstName);
    setText("dash-name", p.full_name || "—");
    setText("dash-member-since", "Member since " + BF.formatDate(p.created_at));
    document.querySelectorAll("[data-membership-id]").forEach(function (el) { el.textContent = p.membership_id || "—"; });

    var cardWrap = document.getElementById("loyalty-card");
    var required = 10, collected = 0;
    if (d.card) {
      required = Number(d.card.stamps_required) || 10;
      collected = Number(d.card.stamps_collected) || 0;
      BF.renderLoyaltyCard(cardWrap, {
        collected: collected, required: required, memberName: p.full_name, memberId: p.membership_id,
        programme: d.programme && d.programme.name, tier: "Member"
      });
    } else {
      cardWrap.innerHTML = '<div class="panel empty">' + BF.icons.qr +
        "<p><strong>The loyalty programme isn't running right now.</strong><br>Your membership is active — your card will appear here as soon as a programme starts.</p></div>";
    }
    var remaining = Math.max(0, required - collected);
    var pct = Math.round((collected / required) * 100);

    BF.renderQR(document.getElementById("qr-code"), p.membership_id, 256);

    tile("tile-total", d.lifetimeStamps);
    tile("tile-current", collected);
    tile("tile-remaining", remaining);
    tile("tile-completed", d.completedCards);
    setText("tile-current-sub", "of " + required + " on this card");

    var bar = document.getElementById("card-progress");
    if (bar) { bar.removeAttribute("data-progressed"); bar.setAttribute("data-progress", pct); }
    setText("card-progress-left", collected + " stamp" + (collected === 1 ? "" : "s") + " collected");
    setText("card-progress-right", pct + "%");
    setText("programme-rule", d.programme && Number(d.programme.min_purchase_amount) > 0
      ? "Spend " + BF.formatMoney(d.programme.min_purchase_amount) + " or more in one purchase to earn stamps."
      : "Every purchase earns stamps.");

    // Next reward = lowest tier above the current count
    var next = (d.rewards || []).filter(function (r) { return Number(r.required_stamps) > collected; })[0];
    var ring = document.getElementById("next-ring");
    var nextNeed = next ? Number(next.required_stamps) - collected : remaining;
    var ringPct = next ? collected / Number(next.required_stamps) : collected / required;
    setText("next-reward-title", next ? next.title : (d.programme && d.programme.reward_description) || "Keep collecting");
    setText("next-reward-desc", next ? (next.description || "") : "");
    setText("next-reward-need", nextNeed > 0 ? nextNeed + " more stamp" + (nextNeed === 1 ? "" : "s") + " to unlock" : "Unlocked — check your rewards");
    if (ring) {
      setText("next-ring-num", String(Math.max(0, nextNeed)));
      var c = 2 * Math.PI * 44;
      ring.style.strokeDasharray = c.toFixed(1);
      ring.style.strokeDashoffset = c.toFixed(1);
      requestAnimationFrame(function () { ring.style.strokeDashoffset = (c * (1 - Math.min(1, ringPct))).toFixed(1); });
    }

    renderOffers(d.campaigns || []);
    renderRewards(d, collected);
    renderTables(d);
    renderSurveys(d.surveys || []);
    fillProfileForm(p);
    BF.observeReveal(document.querySelector(".dash"));
  }

  function renderOffers(list) {
    var wrap = document.getElementById("offers");
    var section = document.getElementById("offers-section");
    if (!wrap) return;
    section.hidden = list.length === 0;
    wrap.innerHTML = list.map(function (c) {
      var perk = c.campaign_type === "loyalty_offer"
        ? (Number(c.stamp_multiplier) > 1 ? "×" + Number(c.stamp_multiplier) + " stamps" : "") +
          (Number(c.bonus_stamps) > 0 ? (Number(c.stamp_multiplier) > 1 ? " + " : "+") + c.bonus_stamps + " bonus" : "")
        : "";
      return '<article class="reward">' +
        '<div class="panel__head" style="margin:0"><span class="badge badge--dark">' + esc(perk || "Member offer") + '</span>' +
        '<span class="muted" style="font-size:.8rem">Ends ' + BF.formatDate(c.ends_at) + "</span></div>" +
        "<h4>" + esc(c.title) + "</h4><p>" + esc(c.description || "") + "</p></article>";
    }).join("");
  }

  function renderRewards(d, collected) {
    var mine = (d.customerRewards || []).map(function (r) {
      return isExpired(r) ? Object.assign({}, r, { status: "expired" }) : r;
    });
    var available = mine.filter(function (r) { return r.status === "unlocked" || r.status === "redemption_requested"; });
    var used = mine.filter(function (r) { return r.status !== "unlocked" && r.status !== "redemption_requested"; });

    setText("rewards-count", available.length ? String(available.length) : "");

    var el = document.getElementById("my-rewards");
    el.innerHTML = available.length ? available.map(function (r) {
      var rw = r.reward || {};
      var action = r.status === "unlocked"
        ? '<button class="btn btn-primary btn-sm" type="button" data-redeem="' + esc(r.id) + '">Redeem in store</button>'
        : '<button class="btn btn-outline btn-sm" type="button" data-cancel-request="' + esc(r.id) + '">Cancel request</button>';
      return '<article class="reward">' +
        '<div class="panel__head" style="margin:0">' + statusBadge(r.status) +
        '<span class="muted" style="font-size:.8rem">' + (r.expires_at ? "Expires " + BF.formatDate(r.expires_at) : "No expiry") + "</span></div>" +
        "<h4>" + esc(rw.title) + "</h4><p>" + esc(rw.description || "") + "</p>" +
        (r.status === "redemption_requested" ? '<p class="muted" style="font-size:.85rem">Show this voucher code to a member of staff to complete your redemption.</p>' : "") +
        '<div class="reward__foot"><span class="voucher-code">' + esc(r.voucher_code || "—") + "</span>" + action + "</div>" +
        "</article>";
    }).join("") : '<div class="empty" style="grid-column:1/-1">' + BF.icons.gift + "<p>No rewards ready yet — keep collecting stamps.</p></div>";

    var tiers = document.getElementById("reward-tiers");
    tiers.innerHTML = (d.rewards || []).length ? d.rewards.map(function (r) {
      var need = Number(r.required_stamps);
      var reached = collected >= need;
      return '<article class="reward' + (reached ? "" : " is-locked") + '">' +
        '<span class="badge">' + need + " stamps</span>" +
        "<h4>" + esc(r.title) + "</h4><p>" + esc(r.description || "") + "</p>" +
        '<div class="reward__foot"><span class="muted" style="font-size:.85rem">' +
          (reached ? "Reached on this card" : (need - collected) + " to go") + "</span>" +
          (r.valid_until ? '<span class="muted" style="font-size:.8rem">Until ' + BF.formatDate(r.valid_until) + "</span>" : "") +
        "</div></article>";
    }).join("") : '<div class="empty" style="grid-column:1/-1">' + BF.icons.gift + "<p>Reward tiers will appear here once they are published.</p></div>";

    document.getElementById("reward-history").innerHTML = used.length ? used.map(function (r) {
      return "<tr><td>" + esc((r.reward || {}).title) + '</td><td><span class="voucher-code">' + esc(r.voucher_code || "—") + "</span></td><td>" +
        BF.formatDate(r.unlocked_at) + "</td><td>" + BF.formatDate(r.redeemed_at) + "</td><td>" + statusBadge(r.status) + "</td></tr>";
    }).join("") : emptyRow(5, "No used or expired rewards yet.");
  }

  function renderTables(d) {
    document.getElementById("stamp-history").innerHTML = (d.transactions || []).length ? d.transactions.map(function (t) {
      return "<tr><td>" + BF.formatDate(t.created_at, true) + "</td><td>" + esc(t.purchase_reference || "—") +
        '</td><td class="num">' + BF.formatMoney(t.purchase_amount) + '</td><td class="num">+' + esc(t.stamps_awarded) +
        "</td><td>" + statusBadge(t.status) + "</td></tr>";
    }).join("") : emptyRow(5, "No stamps yet. Show your QR code at the till to start collecting.");

    document.getElementById("purchase-history").innerHTML = (d.purchases || []).length ? d.purchases.map(function (pu) {
      return "<tr><td>" + BF.formatDate(pu.created_at, true) + "</td><td>" + esc(pu.purchase_reference || "—") +
        '</td><td class="num">' + BF.formatMoney(pu.amount) + "</td><td>" +
        (pu.qualified ? '<span class="badge badge--success">Qualifying</span>' : '<span class="badge">Not qualifying</span>') + "</td></tr>";
    }).join("") : emptyRow(4, "No purchases recorded yet.");
  }

  /* ---------- Surveys ---------- */
  function renderSurveys(list) {
    var wrap = document.getElementById("survey-list");
    setText("surveys-count", list.length ? String(list.length) : "");
    if (!wrap) return;
    if (!list.length) {
      wrap.innerHTML = '<div class="empty">' + BF.icons.inbox + "<p>No surveys right now. Thank you for your feedback!</p></div>";
      return;
    }
    wrap.innerHTML = list.map(function (s) {
      var qs = (s.questions || []).map(function (q, i) {
        var name = "q_" + q.id;
        var input;
        if (q.question_type === "rating") {
          input = '<div class="rating" role="radiogroup" aria-label="Rating 1 to 5">' + [1, 2, 3, 4, 5].map(function (n) {
            return '<label><input type="radio" name="' + esc(name) + '" value="' + n + '"><span>' + n + "</span></label>";
          }).join("") + "</div>";
        } else if (q.question_type === "multiple_choice") {
          input = '<div class="choices">' + (q.options || []).map(function (o) {
            return '<label class="check"><input type="radio" name="' + esc(name) + '" value="' + esc(o) + '"><span>' + esc(o) + "</span></label>";
          }).join("") + "</div>";
        } else {
          input = '<textarea name="' + esc(name) + '" maxlength="1000" rows="3"></textarea>';
        }
        return '<div class="field" data-qid="' + esc(q.id) + '" data-qtype="' + esc(q.question_type) + '" data-required="' + (q.is_required ? "1" : "") + '">' +
          "<label>" + (i + 1) + ". " + esc(q.question_text) + (q.is_required ? '<span class="req">*</span>' : "") + "</label>" +
          input + '<p class="field__error"></p></div>';
      }).join("");
      return '<form class="panel form survey-form" data-survey="' + esc(s.id) + '" novalidate style="margin-bottom:var(--space-5)">' +
        '<div class="form-status" hidden></div>' +
        '<div><h3 style="margin-bottom:4px">' + esc(s.title) + "</h3>" + (s.description ? '<p class="muted">' + esc(s.description) + "</p>" : "") + "</div>" +
        qs + '<button type="submit" class="btn btn-primary">Submit Feedback</button></form>';
    }).join("");
  }

  function initSurveySubmit() {
    document.addEventListener("submit", async function (e) {
      var form = e.target.closest(".survey-form");
      if (!form) return;
      e.preventDefault();
      BF.form.clearStatus(form);
      var answers = {}, firstBad = null;
      form.querySelectorAll("[data-qid]").forEach(function (f) {
        var id = f.dataset.qid, type = f.dataset.qtype, val = null;
        if (type === "text") {
          val = f.querySelector("textarea").value.trim() || null;
        } else {
          var checked = f.querySelector("input:checked");
          if (checked) val = type === "rating" ? Number(checked.value) : checked.value;
        }
        var err = f.dataset.required && (val === null || val === "") ? "Please answer this question." : "";
        f.classList.toggle("has-error", !!err);
        f.querySelector(".field__error").textContent = err;
        if (err && !firstBad) firstBad = f;
        if (val !== null) answers[id] = val;
      });
      if (firstBad) { firstBad.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
      if (state.demo) { BF.form.showStatus(form, "warning", "<div><strong>Demo mode:</strong> survey answers are not saved.</div>"); return; }

      var btn = form.querySelector('[type="submit"]');
      BF.form.setLoading(btn, true, "Sending");
      try {
        var res = await BF.sb.rpc("submit_survey_response", { p_survey_id: form.dataset.survey, p_answers: answers });
        if (res.error) throw res.error;
        form.innerHTML = '<div class="notice notice--success"><div><strong>Thank you!</strong> Your feedback has been received.</div></div>';
      } catch (err) {
        BF.form.showStatus(form, "error", "<div>" + esc(BF.friendlyError(err)) + "</div>");
        BF.form.setLoading(btn, false);
      }
    });
  }

  function fillProfileForm(p) {
    var form = document.getElementById("profile-form");
    if (!form) return;
    form.elements.full_name.value = p.full_name || "";
    form.elements.phone.value = p.phone || "";
    form.elements.email.value = p.email || "";
    form.elements.date_of_birth.value = p.date_of_birth || "";
    form.elements.date_of_birth.readOnly = Boolean(p.date_of_birth) && !state.demo;
    var dobHint = document.getElementById("dob-hint");
    if (dobHint) dobHint.textContent = p.date_of_birth
      ? "Your birthday is set. Contact the store if it needs correcting."
      : "Optional — add it once to receive a birthday reward. It can't be changed later.";
    form.elements.marketing_opt_in.checked = Boolean(p.marketing_opt_in);
    var idInput = form.querySelector("[data-membership-id-input]");
    if (idInput) idInput.value = p.membership_id || "";
  }

  /* ------------------------------------------------------------------
     ACTIONS
     ------------------------------------------------------------------ */
  function initRewardButtons() {
    document.addEventListener("click", async function (e) {
      var redeem = e.target.closest("[data-redeem]");
      var cancel = e.target.closest("[data-cancel-request]");
      if (!redeem && !cancel) return;
      if (state.demo) { BF.toast("Demo mode: redemption requests are not saved.", "warning"); return; }
      var btn = redeem || cancel;

      if (redeem && !confirm("Redeem this reward now?\n\nOnly do this at the till — a member of staff will check your voucher code and complete the redemption.")) return;

      BF.form.setLoading(btn, true, redeem ? "Sending" : "Cancelling");
      try {
        var res = redeem
          ? await BF.sb.rpc("request_redemption", { p_customer_reward_id: btn.dataset.redeem })
          : await BF.sb.rpc("cancel_redemption_request", { p_customer_reward_id: btn.dataset.cancelRequest });
        if (res.error) throw res.error;
        BF.toast(redeem ? "Request sent. Show your voucher code to staff." : "Request cancelled.", "success");
        await refresh();
      } catch (err) {
        BF.toast(BF.friendlyError(err), "error", 6000);
        BF.form.setLoading(btn, false);
      }
    });
  }

  function initProfileForm() {
    var form = document.getElementById("profile-form");
    if (!form) return;
    var f = form.elements;
    var rules = {
      full_name: function () { return BF.validate.fullName(f.full_name.value); },
      phone: function () { return BF.validate.phone(f.phone.value); },
      date_of_birth: function () {
        if (!f.date_of_birth.value) return "";
        var d = new Date(f.date_of_birth.value);
        if (isNaN(d) || d > new Date() || d < new Date("1900-01-02")) return "Enter a valid date of birth.";
        return "";
      }
    };
    BF.form.liveValidate(form, rules);

    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      BF.form.clearStatus(form);
      if (!BF.form.validateForm(form, rules)) return;
      if (state.demo) { BF.form.showStatus(form, "warning", "<div><strong>Demo mode:</strong> profile changes are not saved until Supabase is connected.</div>"); return; }

      var btn = form.querySelector('[type="submit"]');
      BF.form.setLoading(btn, true, "Saving");
      try {
        var update = {
          full_name: f.full_name.value.trim().replace(/\s+/g, " "),
          phone: BF.validate.normalizePhone(f.phone.value),
          marketing_opt_in: f.marketing_opt_in.checked
        };
        var p = state.data.profile || {};
        if (!p.date_of_birth && f.date_of_birth.value) update.date_of_birth = f.date_of_birth.value;
        // RLS + column grants only allow these columns to be changed by the customer.
        var res = await BF.sb.from("profiles").update(update).eq("id", state.user.id);
        if (res.error) throw res.error;
        BF.form.showStatus(form, "success", "<div>Your details have been updated.</div>");
        await refresh();
      } catch (err) {
        BF.form.showStatus(form, "error", "<div>" + esc(BF.friendlyError(err)) + "</div>");
      } finally {
        BF.form.setLoading(btn, false);
      }
    });
  }

  function initPasswordForm() {
    var form = document.getElementById("password-form");
    if (!form) return;
    var f = form.elements;
    var rules = {
      password: function () { return BF.validate.password(f.password.value); },
      confirm_password: function () { return BF.validate.confirm(f.confirm_password.value, f.password.value); }
    };
    BF.form.liveValidate(form, rules);

    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      BF.form.clearStatus(form);
      if (!BF.form.validateForm(form, rules)) return;
      if (state.demo) { BF.form.showStatus(form, "warning", "<div><strong>Demo mode:</strong> passwords can be changed once Supabase is connected.</div>"); return; }

      var btn = form.querySelector('[type="submit"]');
      BF.form.setLoading(btn, true, "Updating");
      try {
        var res = await BF.sb.auth.updateUser({ password: f.password.value });
        if (res.error) throw res.error;
        form.reset();
        BF.form.showStatus(form, "success", "<div>Password updated.</div>");
      } catch (err) {
        BF.form.showStatus(form, "error", "<div>" + esc(BF.friendlyError(err)) + "</div>");
      } finally {
        BF.form.setLoading(btn, false);
      }
    });
  }

  function initTabs() {
    var tabs = document.querySelectorAll(".dash-tab");
    function activate(name, focus) {
      tabs.forEach(function (t) {
        var on = t.dataset.tab === name;
        t.setAttribute("aria-selected", String(on));
        t.tabIndex = on ? 0 : -1;
        if (on && focus) t.focus();
      });
      document.querySelectorAll(".dash-panel").forEach(function (p) { p.hidden = p.id !== "panel-" + name; });
      if (history.replaceState) history.replaceState(null, "", location.pathname + location.search.replace(/[?&]welcome=1/, "") + "#" + name);
      BF.observeReveal(document.getElementById("panel-" + name));
    }
    tabs.forEach(function (t, i) {
      t.addEventListener("click", function () { activate(t.dataset.tab); });
      t.addEventListener("keydown", function (e) {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        var n = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
        activate(n.dataset.tab, true);
      });
    });
    document.querySelectorAll("[data-goto-tab]").forEach(function (a) {
      a.addEventListener("click", function (e) { e.preventDefault(); activate(a.dataset.gotoTab); window.scrollTo({ top: 0, behavior: "smooth" }); });
    });
    var initial = location.hash.replace("#", "");
    activate(document.getElementById("panel-" + initial) ? initial : "overview");
  }

  function initQrModal() {
    var modal = document.getElementById("qr-modal");
    var openBtn = document.getElementById("qr-open");
    if (!modal || !openBtn) return;
    function close() { modal.hidden = true; openBtn.focus(); }
    openBtn.addEventListener("click", function () {
      modal.hidden = false;
      BF.renderQR(document.getElementById("qr-code-lg"), state.data && state.data.profile && state.data.profile.membership_id, 320);
      modal.querySelector(".modal__close").focus();
    });
    modal.querySelector(".modal__close").addEventListener("click", close);
    modal.addEventListener("click", function (e) { if (e.target === modal) close(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !modal.hidden) close(); });
  }

  /* ------------------------------------------------------------------
     BOOT
     ------------------------------------------------------------------ */
  async function refresh() {
    var errBox = document.getElementById("dash-error");
    try {
      state.data = state.demo ? demoData() : await loadLiveData(state.user);
      errBox.hidden = true;
      render(state.data);
    } catch (err) {
      console.error(err);
      errBox.hidden = false;
      errBox.innerHTML = "<div><strong>We couldn't load your loyalty data.</strong> " + esc(BF.friendlyError(err)) +
        ' <button class="btn btn-outline btn-sm" type="button" id="dash-retry" style="margin-left:8px">Try again</button></div>';
      document.getElementById("dash-retry").addEventListener("click", refresh);
    }
  }

  function setText(id, value) { var el = document.getElementById(id); if (el) el.textContent = value; }
  function tile(id, value) {
    var el = document.getElementById(id);
    if (!el) return;
    el.removeAttribute("data-counted");
    el.setAttribute("data-count", Number(value) || 0);
  }
  function greeting() {
    var h = new Date().getHours();
    return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  }

  document.addEventListener("DOMContentLoaded", async function () {
    if (!document.getElementById("dashboard")) return;

    initTabs();
    initQrModal();
    initRewardButtons();
    initSurveySubmit();
    initProfileForm();
    initPasswordForm();

    if (!BF.isConfigured) {
      state.demo = true;
      document.getElementById("demo-banner").hidden = false;
    } else {
      state.user = await BF.requireAuth("login.html");
      if (!state.user) return;
    }

    await refresh();
    if (new URLSearchParams(location.search).get("welcome")) {
      BF.toast("Welcome to the BONFREE-HUB Loyalty Club!", "success");
    }

    document.getElementById("dash-refresh").addEventListener("click", async function () {
      await refresh();
      BF.toast("Dashboard updated.", "");
    });

    // Live updates: refresh when staff add stamps while the customer is at the till.
    if (BF.sb && state.user) {
      BF.sb.channel("my-card-" + state.user.id)
        .on("postgres_changes", { event: "*", schema: "public", table: "loyalty_cards", filter: "customer_id=eq." + state.user.id }, function () { refresh(); })
        .subscribe();
      // Also refresh when the customer returns to the tab.
      document.addEventListener("visibilitychange", function () { if (!document.hidden) refresh(); });
    }
  });
})(window.BF);
