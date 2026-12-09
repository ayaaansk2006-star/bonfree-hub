/* ==========================================================================
   BONFREE — Admin Products (admin/products.html)
   ========================================================================== */
(function (BF) {
  "use strict";
  var A = BF.admin;
  var esc = BF.esc;

  var currentEditId = null;

  async function loadProducts() {
    if (!await A.init({ page: "products", title: "Products", permission: "manage_content" })) return;
    renderTable([]);
    bindImageUpload();
    var res = await BF.sb.from("catalog_items").select("*").order("sort_order", { ascending: true });
    if (res.error) {
      document.getElementById("products-table-wrap").innerHTML =
        '<p style="color:var(--danger)">Could not load products: ' + esc(res.error.message) + '</p>';
      return;
    }
    renderTable(res.data || []);
    document.getElementById("btn-add-product").addEventListener("click", function () { openForm(null); });
    document.getElementById("btn-save-product").addEventListener("click", saveProduct);
    document.getElementById("btn-cancel-product").addEventListener("click", closeForm);
  }

  function renderTable(items) {
    var wrap = document.getElementById("products-table-wrap");
    if (!items.length) {
      wrap.innerHTML = '<p class="muted">No products yet. Click "+ Add Product" to create one.</p>';
      return;
    }
    var rows = items.map(function (item) {
      var thumb = item.image_url
        ? '<img class="prod-thumb" src="' + esc(item.image_url) + '" alt="">'
        : '<span class="prod-thumb-ph"></span>';
      var badge = item.is_published
        ? '<span class="badge-pub">Published</span>'
        : '<span class="badge-draft">Draft</span>';
      return '<tr>' +
        '<td>' + thumb + '</td>' +
        '<td><strong>' + esc(item.title || "—") + '</strong></td>' +
        '<td>' + esc(item.category || "—") + '</td>' +
        '<td>' + esc(item.price_label || "—") + '</td>' +
        '<td>' + badge + '</td>' +
        '<td style="white-space:nowrap">' +
          '<button type="button" class="btn btn-outline btn-sm" data-edit="' + esc(item.id) + '">Edit</button> ' +
          '<button type="button" class="btn btn-sm" style="background:var(--danger,#c0392b);color:#fff;border-color:var(--danger,#c0392b)" data-del="' + esc(item.id) + '">Delete</button>' +
        '</td>' +
        '</tr>';
    }).join("");
    wrap.innerHTML = '<div class="dt-wrap"><table class="dt"><thead><tr>' +
      '<th>Image</th><th>Title</th><th>Category</th><th>Price</th><th>Status</th><th>Actions</th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table></div>';

    wrap.querySelectorAll("[data-edit]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.dataset.edit;
        var item = items.find(function (i) { return String(i.id) === String(id); });
        if (item) openForm(item);
      });
    });
    wrap.querySelectorAll("[data-del]").forEach(function (btn) {
      btn.addEventListener("click", function () { deleteProduct(btn.dataset.del); });
    });
  }

  function setImagePreview(url, fileName) {
    var preview = document.getElementById("pf-image-preview");
    var nameEl = document.getElementById("pf-image-filename");
    if (url) {
      preview.src = url;
      preview.style.display = "block";
      if (nameEl) nameEl.textContent = fileName || url.split("/").pop() || url;
    } else {
      preview.src = "";
      preview.style.display = "none";
      if (nameEl) nameEl.textContent = "No file chosen";
    }
  }

  async function uploadImage(file) {
    var status = document.getElementById("pf-image-upload-status");
    status.textContent = "Uploading…";
    var ext = file.name.split(".").pop().toLowerCase() || "jpg";
    var fileName = "product-" + Date.now() + "." + ext;
    var res = await BF.sb.storage.from("bornfreee").upload(fileName, file, { upsert: true, contentType: file.type });
    if (res.error) {
      status.textContent = "Upload failed: " + res.error.message;
      status.style.color = "var(--danger,#c0392b)";
      return null;
    }
    var pub = BF.sb.storage.from("bornfreee").getPublicUrl(fileName);
    var url = pub.data && pub.data.publicUrl;
    status.textContent = "✓ Uploaded";
    status.style.color = "green";
    return url;
  }

  function bindImageUpload() {
    var area = document.getElementById("pf-image-upload-area");
    var fileInput = document.getElementById("pf-image-file");
    var urlInput = document.getElementById("pf-image");

    async function handleFile(file) {
      if (!file || !file.type.startsWith("image/")) return;
      if (file.size > 5 * 1024 * 1024) { BF.toast("Image must be under 5 MB.", "error"); return; }
      setImagePreview(URL.createObjectURL(file), file.name);
      var uploadedUrl = await uploadImage(file);
      if (uploadedUrl) { urlInput.value = uploadedUrl; setImagePreview(uploadedUrl, file.name); }
    }

    fileInput.addEventListener("change", function () { handleFile(fileInput.files[0]); });

    area.addEventListener("dragover", function (e) { e.preventDefault(); area.style.borderColor = "var(--red,#B12E2A)"; });
    area.addEventListener("dragleave", function () { area.style.borderColor = "var(--line)"; });
    area.addEventListener("drop", function (e) {
      e.preventDefault(); area.style.borderColor = "var(--line)";
      handleFile(e.dataTransfer.files[0]);
    });

    urlInput.addEventListener("input", function () { setImagePreview(urlInput.value.trim()); });
  }

  function openForm(item) {
    var panel = document.getElementById("prod-form-panel");
    document.getElementById("prod-form-title").textContent = item ? "Edit Product" : "Add Product";
    document.getElementById("pf-id").value = item ? item.id : "";
    document.getElementById("pf-title").value = item ? (item.title || "") : "";
    document.getElementById("pf-subtitle").value = item ? (item.subtitle || "") : "";
    document.getElementById("pf-category").value = item ? (item.category || "") : "";
    document.getElementById("pf-kind").value = item ? (item.kind || "drop") : "drop";
    document.getElementById("pf-price").value = item ? (item.price_label || "") : "";
    document.getElementById("pf-badge").value = item ? (item.badge || "") : "";
    document.getElementById("pf-image").value = item ? (item.image_url || "") : "";
    document.getElementById("pf-published").checked = item ? !!item.is_published : false;
    document.getElementById("pf-image-upload-status").textContent = "";
    document.getElementById("pf-image-file").value = "";
    setImagePreview(item ? (item.image_url || "") : "", "");
    currentEditId = item ? item.id : null;
    panel.style.display = "block";
    panel.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function closeForm() {
    document.getElementById("prod-form-panel").style.display = "none";
    currentEditId = null;
  }

  async function saveProduct() {
    var title = document.getElementById("pf-title").value.trim();
    if (!title) { BF.toast("Title is required.", "error"); return; }
    var payload = {
      kind: document.getElementById("pf-kind").value,
      title: title,
      subtitle: document.getElementById("pf-subtitle").value.trim() || null,
      category: document.getElementById("pf-category").value.trim() || null,
      price_label: document.getElementById("pf-price").value.trim() || null,
      badge: document.getElementById("pf-badge").value.trim() || null,
      image_url: document.getElementById("pf-image").value.trim() || null,
      is_published: document.getElementById("pf-published").checked,
      sort_order: 0
    };
    var res;
    if (currentEditId) {
      res = await BF.sb.from("catalog_items").update(payload).eq("id", currentEditId);
    } else {
      res = await BF.sb.from("catalog_items").insert([payload]);
    }
    if (res.error) { BF.toast("Error: " + res.error.message, "error"); return; }
    BF.toast("Saved!", "success");
    closeForm();
    var all = await BF.sb.from("catalog_items").select("*").order("sort_order", { ascending: true });
    renderTable(all.data || []);
  }

  async function deleteProduct(id) {
    if (!confirm("Delete this product? This cannot be undone.")) return;
    var res = await BF.sb.from("catalog_items").delete().eq("id", id);
    if (res.error) { BF.toast("Error: " + res.error.message, "error"); return; }
    BF.toast("Deleted.", "success");
    var all = await BF.sb.from("catalog_items").select("*").order("sort_order", { ascending: true });
    renderTable(all.data || []);
  }

  document.addEventListener("DOMContentLoaded", loadProducts);
})(window.BF);
