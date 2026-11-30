/* BONFREE — Website content (admin/content.html)
   Text blocks (site_content), drops & collections (catalog_items), media upload. */
(function (BF) {
  "use strict";
  var A = BF.admin, esc = BF.esc, table;
  var BLOCKS = [
    { key: "home", title: "Home page hero", fields: [
      { name: "kicker", label: "Small label above the headline", maxlength: 60 },
      { name: "subtitle", label: "Intro text", type: "textarea", maxlength: 300 },
      { name: "card_cta", label: "Stamp card button text", maxlength: 40 }] },
    { key: "about", title: "About BONFREE", fields: [
      { name: "title", label: "Headline", maxlength: 90 },
      { name: "body", label: "Main paragraph", type: "textarea", maxlength: 600 },
      { name: "body2", label: "Second paragraph", type: "textarea", maxlength: 600 }] },
    { key: "announcement", title: "Announcement bar (home)", fields: [
      { name: "text", label: "Text", maxlength: 140 },
      { name: "active", label: "Show the bar", type: "checkbox" }] }
  ];
  var content = {};

  function blockCard(b) {
    var v = content[b.key] || {};
    var preview = b.fields.filter(function (f) { return f.type !== "checkbox"; }).map(function (f) {
      return "<dt>" + esc(f.label) + "</dt><dd>" + (v[f.name] ? esc(v[f.name]) : '<span class="muted">Default text</span>') + "</dd>";
    }).join("");
    return '<section class="a-card"><div class="a-card__head"><h2 class="a-card__title">' + esc(b.title) + '</h2><button class="btn btn-outline btn-sm" type="button" data-edit-block="' + b.key + '">Edit</button></div><dl class="kv">' + preview + "</dl></section>";
  }
  function drawBlocks() { document.getElementById("blocks").innerHTML = BLOCKS.map(blockCard).join(""); }
  async function loadBlocks() {
    var rows = (await A.query(BF.sb.from("site_content").select("key, value, updated_at"))).data || [];
    content = {};
    rows.forEach(function (r) { content[r.key] = r.value || {}; });
    drawBlocks();
  }
  function editBlock(key) {
    var b = BLOCKS.filter(function (x) { return x.key === key; })[0], v = content[key] || {};
    A.openForm({
      title: b.title, size: "lg",
      fields: b.fields.map(function (f) { return Object.assign({}, f, { value: f.type === "checkbox" ? v[f.name] !== false : v[f.name], full: true }); }),
      onSubmit: async function (vals) {
        var out = {};
        b.fields.forEach(function (f) { out[f.name] = f.type === "checkbox" ? Boolean(vals[f.name]) : (vals[f.name] || ""); });
        await A.query(BF.sb.from("site_content").upsert({ key: key, value: out }, { onConflict: "key" }));
        BF.toast("Saved — live on the website now.", "success");
        loadBlocks();
      }
    });
  }

  function editItem(it) {
    it = it || {};
    var isNew = !it.id;
    A.openForm({
      title: isNew ? "New drop / collection" : "Edit " + it.title, size: "lg",
      fields: [
        { name: "kind", label: "Type", type: "select", value: it.kind || "drop", options: [{ value: "drop", label: "Drop (Latest drops)" }, { value: "collection", label: "Collection (category tile)" }] },
        { name: "title", label: "Title", required: true, value: it.title, maxlength: 80 },
        { name: "subtitle", label: "Short line", value: it.subtitle, maxlength: 120, placeholder: "e.g. Heavyweight cotton · boxy fit" },
        { name: "category", label: "Category", value: it.category, maxlength: 40, placeholder: "T-Shirts, Hoodies, Cargos…", hint: "Collections link to drops with the same category." },
        { name: "image_url", label: "Image URL", value: it.image_url, maxlength: 500, placeholder: "https://… or assets/images/…", full: true, hint: "Upload a photo in “Media upload” below and paste the link here." },
        { name: "badge", label: "Badge", value: it.badge, maxlength: 24, placeholder: "New drop, Limited, Restocked" },
        { name: "price_label", label: "Price label (optional)", value: it.price_label, maxlength: 40, placeholder: "e.g. ₹1,499 in store" },
        { name: "release_at", label: "Release date (optional — shows “Coming soon”)", type: "datetime-local", value: it.release_at ? A.toLocalInput(it.release_at) : "" },
        { name: "sort_order", label: "Order (lower shows first)", type: "number", min: -999, max: 999, step: 1, integer: true, value: it.sort_order == null ? 0 : it.sort_order },
        { name: "description", label: "Description (optional)", type: "textarea", value: it.description, maxlength: 600 },
        { name: "is_published", label: "Published on the website", type: "checkbox", value: isNew ? true : it.is_published }
      ],
      validate: function (v) { return { image_url: v.image_url && !/^(https:\/\/|assets\/)[^\s<>"']+$/.test(v.image_url) ? "Use an https:// link or an assets/… path." : "" }; },
      onSubmit: async function (v) {
        var row = { kind: v.kind, title: v.title, subtitle: v.subtitle || null, category: v.category || null, image_url: v.image_url || null, badge: v.badge || null,
          price_label: v.price_label || null, release_at: v.release_at ? A.fromLocalInput(v.release_at) : null, sort_order: Number(v.sort_order) || 0,
          description: v.description || null, is_published: v.is_published };
        if (isNew) await A.query(BF.sb.from("catalog_items").insert(row));
        else await A.query(BF.sb.from("catalog_items").update(row).eq("id", it.id));
        BF.toast("Saved.", "success");
        table.load();
      }
    });
  }

  async function upload() {
    var input = document.getElementById("media-file"), out = document.getElementById("media-out");
    var file = input.files && input.files[0];
    if (!file) return BF.toast("Choose a photo first.", "warning");
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return BF.toast("Use a JPG, PNG or WebP image.", "warning");
    if (file.size > 3 * 1024 * 1024) return BF.toast("Image must be 3 MB or smaller.", "warning");
    var btn = document.getElementById("media-upload");
    BF.form.setLoading(btn, true, "Uploading");
    try {
      var path = "uploads/" + new Date().toISOString().slice(0, 10) + "-" + Math.random().toString(36).slice(2, 8) + "." + file.type.split("/")[1].replace("jpeg", "jpg");
      var res = await BF.sb.storage.from("media").upload(path, file, { cacheControl: "31536000", upsert: false, contentType: file.type });
      if (res.error) throw res.error;
      var url = BF.sb.storage.from("media").getPublicUrl(path).data.publicUrl;
      out.innerHTML = '<div class="notice notice--success"><img class="thumb" src="' + esc(url) + '" alt="" style="float:left;margin-right:12px"><strong>Uploaded.</strong> Copy this link:<br><code style="word-break:break-all">' + esc(url) + "</code></div>";
      input.value = "";
    } catch (err) {
      out.innerHTML = '<div class="notice notice--error">' + esc(BF.friendlyError(err)) + " — make sure the “media” storage bucket exists (see SETUP.md).</div>";
    } finally { BF.form.setLoading(btn, false); }
  }

  document.addEventListener("DOMContentLoaded", async function () {
    var access = await A.init({ page: "content", title: "Website Content", permission: "manage_content" });
    if (!access) return;
    try { await loadBlocks(); } catch (e) { document.getElementById("blocks").innerHTML = '<div class="notice notice--error">' + esc(e.message) + "</div>"; }
    document.getElementById("blocks").addEventListener("click", function (e) { var b = e.target.closest("[data-edit-block]"); if (b) editBlock(b.dataset.editBlock); });
    document.getElementById("new-item").addEventListener("click", function () { editItem(); });
    document.getElementById("media-upload").addEventListener("click", upload);
    table = new A.DataTable({
      el: document.getElementById("catalog-table"),
      searchPlaceholder: "Search titles",
      filters: [{ key: "kind", label: "Type", options: [{ value: "", label: "Drops & collections" }, { value: "drop", label: "Drops" }, { value: "collection", label: "Collections" }] }],
      defaultSort: { key: "sort_order", asc: true },
      columns: [
        { key: "image_url", label: "", render: function (r) { return r.image_url ? '<img class="thumb" src="' + esc(r.image_url.indexOf("assets/") === 0 ? "../" + r.image_url : r.image_url) + '" alt="">' : '<span class="thumb" style="display:inline-block"></span>'; } },
        { key: "title", label: "Title", sortable: true, render: function (r) { return '<span class="cell-main">' + esc(r.title) + '</span><span class="cell-sub">' + esc(r.subtitle || "") + "</span>"; } },
        { key: "kind", label: "Type", sortable: true, render: function (r) { return A.badge(r.kind); } },
        { key: "category", label: "Category", sortable: true },
        { key: "badge", label: "Badge" },
        { key: "sort_order", label: "Order", sortable: true, className: "num" },
        { key: "is_published", label: "Status", render: function (r) { return A.badge(r.is_published ? "published" : "hidden"); } },
        { key: "_actions", label: "", render: function () {
          return '<span class="actions" style="display:block"><button class="btn btn-outline btn-sm" type="button" data-act="edit">Edit</button><button class="btn btn-outline btn-sm" type="button" data-act="toggle">Show/hide</button><button class="btn btn-outline btn-sm" type="button" data-act="delete">Delete</button></span>';
        } }
      ],
      fetch: async function (p) {
        var q = BF.sb.from("catalog_items").select("*", { count: "exact" });
        if (p.search) q = q.ilike("title", "%" + p.search + "%");
        if (p.filters.kind) q = q.eq("kind", p.filters.kind);
        var res = await A.query(A.applyPaging(q, p, { key: "sort_order", asc: true }));
        return { rows: res.data, count: res.count };
      }
    });
    document.getElementById("catalog-table").addEventListener("click", async function (e) {
      var b = e.target.closest("[data-act]");
      if (!b) return;
      var row = table.rows[Number(b.closest("tr").dataset.i)];
      if (b.dataset.act === "edit") return editItem(row);
      try {
        if (b.dataset.act === "toggle") await A.query(BF.sb.from("catalog_items").update({ is_published: !row.is_published }).eq("id", row.id));
        else {
          if (!(await A.confirm({ title: "Delete item", message: "Delete “" + row.title + "” from the website?", danger: true, confirmLabel: "Delete" }))) return;
          await A.query(BF.sb.from("catalog_items").delete().eq("id", row.id));
        }
        BF.toast("Updated.", "success"); table.load();
      } catch (err) { BF.toast(err.message, "error"); }
    });
  });
})(window.BF);
