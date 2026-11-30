/* ==========================================================================
   BONFREE-HUB — Surveys (admin/surveys.html)
   Build feedback forms (multiple choice, 1–5 rating, text), publish them to
   members' dashboards, and view aggregated results / export responses.
   Questions are locked once responses exist (so results stay consistent).
   ========================================================================== */
(function (BF) {
  "use strict";
  var A = BF.admin, esc = BF.esc;
  var table;
  var QTYPES = [{ value: "rating", label: "Rating (1–5)" }, { value: "multiple_choice", label: "Multiple choice" }, { value: "text", label: "Text answer" }];

  function questionHtml(q, i, locked) {
    return '<div class="q-item" data-q="' + i + '">' +
      '<div class="q-item__head"><strong>Question ' + (i + 1) + "</strong>" +
        (locked ? "" : '<button type="button" class="btn btn-outline btn-sm" data-remove-q>Remove</button>') + "</div>" +
      '<div class="form-grid">' +
        '<div class="field field--full"><label>Question</label><input data-k="question_text" maxlength="300" value="' + esc(q.question_text || "") + '"' + (locked ? " readonly" : "") + '><p class="field__error"></p></div>' +
        '<div class="field"><label>Type</label><select data-k="question_type"' + (locked ? " disabled" : "") + ">" +
          QTYPES.map(function (t) { return '<option value="' + t.value + '"' + (q.question_type === t.value ? " selected" : "") + ">" + t.label + "</option>"; }).join("") + "</select></div>" +
        '<div class="field"><label class="check" style="margin-top:28px"><input type="checkbox" data-k="is_required"' + (q.is_required !== false ? " checked" : "") + (locked ? " disabled" : "") + "><span>Required</span></label></div>" +
        '<div class="field field--full" data-options' + (q.question_type === "multiple_choice" ? "" : " hidden") + '><label>Options (one per line, 2–10)</label><textarea data-k="options" rows="3"' + (locked ? " readonly" : "") + ">" +
          esc((q.options || []).join("\n")) + '</textarea><p class="field__error"></p></div>' +
      "</div></div>";
  }

  async function openSurvey(s) {
    s = s || {};
    var isNew = !s.id;
    var questions = [], locked = false;
    if (!isNew) {
      try {
        questions = (await A.query(BF.sb.from("survey_questions").select("*").eq("survey_id", s.id).order("position"))).data;
        locked = (s.responses && s.responses[0] && s.responses[0].count) > 0;
      } catch (err) { BF.toast(err.message, "error"); return; }
    }
    if (!questions.length) questions = [{ question_type: "rating", question_text: "", is_required: true }];

    A.openForm({
      title: isNew ? "New survey" : "Edit survey", size: "lg",
      fields: [
        { name: "title", label: "Survey title", required: true, value: s.title, maxlength: 120 },
        { name: "is_active", label: "Published (visible to members)", type: "checkbox", value: !!s.is_active },
        { name: "description", label: "Intro text", type: "textarea", value: s.description, maxlength: 1000 },
        { name: "starts_at", label: "Opens (optional)", type: "datetime-local", value: A.toLocalInput(s.starts_at) },
        { name: "ends_at", label: "Closes (optional)", type: "datetime-local", value: A.toLocalInput(s.ends_at) },
        { name: "_q", type: "html", html: '<label>Questions</label>' +
            (locked ? '<div class="notice notice--warning" style="margin:6px 0"><div>This survey already has responses, so its questions are locked. You can still change the title, dates and publishing.</div></div>' : "") +
            '<div class="q-builder" id="q-builder"></div>' +
            (locked ? "" : '<button type="button" class="btn btn-outline btn-sm" id="add-q" style="margin-top:var(--space-3)">+ Add question</button>') }
      ],
      onRender: function (form) {
        var qb = form.querySelector("#q-builder");
        var draw = function () { qb.innerHTML = questions.map(function (q, i) { return questionHtml(q, i, locked); }).join(""); };
        var collect = function () {
          questions = Array.prototype.map.call(qb.querySelectorAll(".q-item"), function (el, i) {
            return {
              id: questions[i] && questions[i].id,
              question_text: el.querySelector('[data-k="question_text"]').value.trim(),
              question_type: el.querySelector('[data-k="question_type"]').value,
              is_required: el.querySelector('[data-k="is_required"]').checked,
              options: el.querySelector('[data-k="options"]').value.split("\n").map(function (o) { return o.trim(); }).filter(Boolean)
            };
          });
        };
        draw();
        form._collect = function () { collect(); return questions; };
        qb.addEventListener("change", function (e) {
          if (e.target.matches('[data-k="question_type"]')) e.target.closest(".q-item").querySelector("[data-options]").hidden = e.target.value !== "multiple_choice";
        });
        qb.addEventListener("click", function (e) {
          if (!e.target.closest("[data-remove-q]")) return;
          collect();
          if (questions.length === 1) { BF.toast("A survey needs at least one question.", "warning"); return; }
          questions.splice(Number(e.target.closest(".q-item").dataset.q), 1);
          draw();
        });
        var add = form.querySelector("#add-q");
        if (add) add.addEventListener("click", function () {
          collect();
          if (questions.length >= 20) { BF.toast("Maximum 20 questions.", "warning"); return; }
          questions.push({ question_type: "rating", question_text: "", is_required: true });
          draw();
        });
        openSurvey._form = form;
      },
      validate: function (v) {
        var e = {};
        if (v.starts_at && v.ends_at && new Date(v.ends_at) <= new Date(v.starts_at)) e.ends_at = "Must be after the opening date.";
        if (locked) return e;
        var form = openSurvey._form, qs = form._collect(), bad = false;
        form.querySelectorAll(".q-item").forEach(function (el, i) {
          var q = qs[i], msg = "", omsg = "";
          if (q.question_text.length < 2) msg = "Enter the question.";
          if (q.question_type === "multiple_choice" && (q.options.length < 2 || q.options.length > 10)) omsg = "Add 2 to 10 options.";
          if (q.options.some(function (o) { return o.length > 100; })) omsg = "Options must be 100 characters or fewer.";
          var errs = el.querySelectorAll(".field__error");
          errs[0].textContent = msg; errs[0].closest(".field").classList.toggle("has-error", !!msg);
          errs[1].textContent = omsg; errs[1].closest(".field").classList.toggle("has-error", !!omsg);
          if (msg || omsg) bad = true;
        });
        if (bad) e._q = "Fix the highlighted questions.";
        return e;
      },
      onSubmit: async function (v) {
        var row = { title: v.title, description: v.description || null, is_active: v.is_active, starts_at: A.fromLocalInput(v.starts_at), ends_at: A.fromLocalInput(v.ends_at) };
        var id = s.id;
        if (isNew) id = (await A.query(BF.sb.from("surveys").insert(row).select("id").single())).data.id;
        else await A.query(BF.sb.from("surveys").update(row).eq("id", id));

        if (!locked) {
          var qs = openSurvey._form._collect();
          var keep = qs.filter(function (q) { return q.id; }).map(function (q) { return q.id; });
          // Remove deleted questions, then upsert the rest in order.
          var del = BF.sb.from("survey_questions").delete().eq("survey_id", id);
          if (keep.length) del = del.not("id", "in", "(" + keep.join(",") + ")");
          await A.query(del);
          for (var i = 0; i < qs.length; i++) {
            var q = qs[i];
            var data = { survey_id: id, position: i, question_text: q.question_text, question_type: q.question_type, is_required: q.is_required,
                         options: q.question_type === "multiple_choice" ? q.options : [] };
            if (q.id) await A.query(BF.sb.from("survey_questions").update(data).eq("id", q.id));
            else await A.query(BF.sb.from("survey_questions").insert(data));
          }
        }
        BF.toast("Survey saved.", "success");
        table.load();
      }
    });
  }

  async function openResults(s) {
    var m = A.modal({ title: "Results — " + s.title, size: "lg", body: '<p class="muted">Loading…</p>',
      footer: '<button type="button" class="btn btn-outline btn-sm" data-export>Export responses (CSV)</button>' });
    try {
      var r = await A.rpc("survey_results", { p_survey_id: s.id });
      m.body.innerHTML = '<p><strong>' + A.num(r.responses) + "</strong> response" + (r.responses === 1 ? "" : "s") + "</p>" +
        r.questions.map(function (q, i) {
          var head = '<h3 style="font-size:1.25rem;margin-bottom:4px">' + (i + 1) + ". " + esc(q.question_text) + '</h3><p class="muted" style="font-size:.85rem">' + A.num(q.answered) + " answered" +
            (q.question_type === "rating" && q.average != null ? " · average <strong>" + Number(q.average).toFixed(2) + " / 5</strong>" : "") + "</p>";
          return '<div class="a-card" style="margin-bottom:var(--space-4)">' + head + '<div data-q-chart="' + i + '"></div></div>';
        }).join("");
      r.questions.forEach(function (q, i) {
        var el = m.body.querySelector('[data-q-chart="' + i + '"]');
        var counts = q.counts || {};
        if (q.question_type === "rating") {
          BF.charts.hbars(el, [5, 4, 3, 2, 1].map(function (n) { return { label: n + " star" + (n > 1 ? "s" : ""), value: Number(counts[n] || 0) }; }));
        } else if (q.question_type === "multiple_choice") {
          BF.charts.hbars(el, (q.options || []).map(function (o) { return { label: o, value: Number(counts[o] || 0) }; }));
        } else {
          el.innerHTML = '<p class="muted" style="font-size:.85rem">Text answers are included in the CSV export.</p>';
        }
      });
      m.el.querySelector("[data-export]").addEventListener("click", async function () {
        try {
          var resp = (await A.query(BF.sb.from("survey_responses").select("created_at, answers, customer:profiles(full_name, membership_id)").eq("survey_id", s.id).order("created_at").limit(5000))).data;
          var cols = [{ key: "created_at", label: "Submitted" }, { key: "member", label: "Membership ID" }, { key: "name", label: "Name" }]
            .concat(r.questions.map(function (q) { return { key: q.id, label: q.question_text }; }));
          var rows = resp.map(function (x) {
            var o = { created_at: x.created_at, member: x.customer && x.customer.membership_id, name: x.customer && x.customer.full_name };
            r.questions.forEach(function (q) { o[q.id] = x.answers[q.id]; });
            return o;
          });
          A.downloadCSV("survey-" + s.title, rows, cols);
        } catch (err) { BF.toast(err.message, "error"); }
      });
    } catch (err) {
      m.body.innerHTML = '<div class="notice notice--error"><div>' + esc(err.message) + "</div></div>";
    }
  }

  document.addEventListener("DOMContentLoaded", async function () {
    var access = await A.init({ page: "surveys", title: "Surveys", permission: "manage_surveys" });
    if (!access) return;
    document.getElementById("new-survey").addEventListener("click", function () { openSurvey(); });

    table = new A.DataTable({
      el: document.getElementById("surveys-table"),
      searchPlaceholder: "Search surveys",
      columns: [
        { key: "title", label: "Survey", sortable: true, render: function (r) { return '<span class="cell-main">' + esc(r.title) + '</span><span class="cell-sub">' + esc((r.description || "").slice(0, 90)) + "</span>"; } },
        { key: "questions", label: "Questions", className: "num", render: function (r) { return A.num(r.questions && r.questions[0] ? r.questions[0].count : 0); } },
        { key: "responses", label: "Responses", className: "num", render: function (r) { return A.num(r.responses && r.responses[0] ? r.responses[0].count : 0); } },
        { key: "starts_at", label: "Window", render: function (r) { return (r.starts_at ? A.date(r.starts_at) : "Now") + " → " + (r.ends_at ? A.date(r.ends_at) : "open"); } },
        { key: "is_active", label: "Status", render: function (r) { return A.badge(A.windowStatus(r.is_active, r.starts_at, r.ends_at)); } },
        { key: "_actions", label: "", render: function () {
          return '<span class="actions" style="display:block"><button class="btn btn-primary btn-sm" type="button" data-act="results">Results</button>' +
            '<button class="btn btn-outline btn-sm" type="button" data-act="edit">Edit</button>' +
            '<button class="btn btn-outline btn-sm" type="button" data-act="delete">Delete</button></span>';
        } }
      ],
      fetch: async function (p) {
        var q = BF.sb.from("surveys").select("*, questions:survey_questions(count), responses:survey_responses(count)", { count: "exact" });
        if (p.search) q = q.ilike("title", "%" + p.search + "%");
        var res = await A.query(A.applyPaging(q, p, { key: "created_at", asc: false }));
        return { rows: res.data, count: res.count };
      }
    });

    document.getElementById("surveys-table").addEventListener("click", async function (e) {
      var b = e.target.closest("[data-act]");
      if (!b) return;
      var row = table.rows[Number(b.closest("tr").dataset.i)];
      if (b.dataset.act === "results") return openResults(row);
      if (b.dataset.act === "edit") return openSurvey(row);
      if (!(await A.confirm({ title: "Delete survey", message: "Delete “" + row.title + "” and ALL its responses? This cannot be undone.", danger: true, confirmLabel: "Delete" }))) return;
      try { await A.query(BF.sb.from("surveys").delete().eq("id", row.id)); BF.toast("Survey deleted.", "success"); table.load(); }
      catch (err) { BF.toast(err.message, "error"); }
    });
  });
})(window.BF);
