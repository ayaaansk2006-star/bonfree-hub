/* BONFREE — Store QR codes (admin/qr-codes.html)
   Generates printable QR codes that open /scan.html?src=<location>.
   They only open the website — they can never award stamps. */
(function (BF) {
  "use strict";
  var A = BF.admin, esc = BF.esc;
  var SOURCES = [
    { key: "counter", title: "Billing counter", tip: "Next to the till — the main one." },
    { key: "entrance", title: "Store entrance", tip: "Door or window sticker." },
    { key: "fitting-room", title: "Fitting rooms", tip: "Mirror sticker." },
    { key: "bag", title: "Shopping bags", tip: "Print on bag stickers." },
    { key: "receipt", title: "Receipts", tip: "Add to the receipt footer." },
    { key: "store", title: "General", tip: "Posters, flyers, anywhere else." }
  ];
  function base() { return (document.getElementById("qr-base").value || location.origin).replace(/\/+$/, ""); }
  function urlFor(src) { return base() + "/scan.html?src=" + encodeURIComponent(src); }

  function draw() {
    var custom = (document.getElementById("qr-custom").value || "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 30);
    var list = SOURCES.concat(custom ? [{ key: custom, title: "Custom: " + custom, tip: "Your own location label." }] : []);
    var wrap = document.getElementById("qr-tiles");
    wrap.innerHTML = list.map(function (s) {
      return '<div class="qr-tile"><h3>' + esc(s.title) + '</h3><p class="small muted" style="margin:0">' + esc(s.tip) + '</p><div class="qr-tile__code" data-qr="' + esc(s.key) + '"></div>' +
        '<span class="url">' + esc(urlFor(s.key)) + '</span><div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center">' +
        '<button class="btn btn-primary btn-sm" type="button" data-png="' + esc(s.key) + '">Download PNG</button><button class="btn btn-outline btn-sm" type="button" data-poster="' + esc(s.key) + '" data-title="' + esc(s.title) + '">Print poster</button></div></div>';
    }).join("");
    wrap.querySelectorAll("[data-qr]").forEach(function (el) { BF.renderQRText(el, urlFor(el.dataset.qr), 1024); });
  }

  function dataUrl(src) {
    var el = document.querySelector('[data-qr="' + src + '"]');
    var c = el && el.querySelector("canvas");
    if (!c) return null;
    // Add a white quiet zone so phones scan reliably when printed.
    var pad = 64, out = document.createElement("canvas");
    out.width = c.width + pad * 2; out.height = c.height + pad * 2;
    var ctx = out.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(c, pad, pad);
    return out.toDataURL("image/png");
  }

  function poster(src, title) {
    var img = dataUrl(src);
    if (!img) return BF.toast("QR not ready yet.", "warning");
    var w = window.open("", "_blank", "width=820,height=1100");
    if (!w) return BF.toast("Allow pop-ups to print the poster.", "warning");
    var logo = new URL("../assets/brand/logo.png", location.href).href;
    w.document.write('<!DOCTYPE html><html><head><title>BONFREE QR — ' + esc(title) + '</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anton&family=Space+Grotesk:wght@500;700&display=swap"><style>' +
      "@page{size:A4;margin:0}body{margin:0;font-family:'Space Grotesk',sans-serif;background:#FBF7F0;color:#1B1414;-webkit-print-color-adjust:exact;print-color-adjust:exact}" +
      ".p{width:210mm;height:297mm;box-sizing:border-box;padding:16mm;display:flex;flex-direction:column;align-items:center;text-align:center;border:0;position:relative;overflow:hidden}" +
      ".p:before{content:'';position:absolute;inset:0;background-image:radial-gradient(circle,rgba(27,20,20,.12) 1.2px,transparent 1.6px);background-size:9px 9px}" +
      "img.logo{height:42mm;position:relative}h1{font-family:Anton,sans-serif;text-transform:uppercase;font-size:24mm;line-height:.9;margin:6mm 0 3mm;position:relative}h1 span{color:#B12E2A}" +
      ".q{position:relative;background:#fff;border:1.2mm solid #1B1414;border-radius:6mm;box-shadow:3mm 3mm 0 #1B1414;padding:5mm;margin:4mm 0}.q img{width:95mm;height:95mm;display:block}" +
      "ol{position:relative;display:flex;gap:6mm;list-style:none;padding:0;margin:6mm 0 0;font-weight:700;font-size:5mm}ol li b{display:inline-grid;place-items:center;width:9mm;height:9mm;border-radius:50%;background:#B12E2A;color:#fff;margin-right:2mm}" +
      ".band{position:absolute;left:0;right:0;bottom:0;background:#B12E2A;color:#fff;font-family:Anton,sans-serif;font-size:8mm;text-transform:uppercase;padding:4mm;border-top:1mm solid #1B1414}" +
      "</style></head><body><div class=\"p\"><img class=\"logo\" src=\"" + logo + "\" alt=\"BONFREE\"><h1>Scan for your<br><span>stamp card</span></h1>" +
      "<p style=\"position:relative;font-size:6mm;margin:0\">Collect stamps every visit · unlock rewards</p><div class=\"q\"><img src=\"" + img + "\" alt=\"QR code\"></div>" +
      "<ol><li><b>1</b>Scan</li><li><b>2</b>Enter your number</li><li><b>3</b>Show QR at the counter</li></ol>" +
      "<div class=\"band\">No app ✶ No signup ✶ No password</div></div></body></html>");
    w.document.close();
    setTimeout(function () { w.focus(); w.print(); }, 900);
  }

  document.addEventListener("DOMContentLoaded", async function () {
    var access = await A.init({ page: "qr", title: "Store QR Codes" });
    if (!access) return;
    var baseInput = document.getElementById("qr-base");
    baseInput.value = /localhost|127\.0\.0\.1/.test(location.hostname) ? "https://bonfree-hub.vercel.app" : location.origin;
    var t;
    document.getElementById("qr-base-form").addEventListener("input", function () { clearTimeout(t); t = setTimeout(draw, 400); });
    document.getElementById("qr-base-form").addEventListener("submit", function (e) { e.preventDefault(); draw(); });
    draw();
    document.getElementById("qr-tiles").addEventListener("click", function (e) {
      var p = e.target.closest("[data-png]"), q = e.target.closest("[data-poster]");
      if (p) {
        var url = dataUrl(p.dataset.png);
        if (!url) return;
        var a = document.createElement("a"); a.href = url; a.download = "bonfree-qr-" + p.dataset.png + ".png"; document.body.appendChild(a); a.click(); a.remove();
      }
      if (q) poster(q.dataset.poster, q.dataset.title);
    });
    var stats = document.getElementById("qr-stats");
    if (!A.can("view_reports")) { document.getElementById("qr-stats-card").hidden = true; return; }
    try {
      var rows = await A.rpc("report2", { p_report: "qr_sources", p_from: null, p_to: null });
      var max = rows.length ? rows[0].scans : 1;
      stats.innerHTML = rows.length ? rows.map(function (r) {
        return '<div class="hbar"><span>' + esc(r.source) + '</span><div class="hbar__track"><div class="hbar__fill" style="width:' + Math.round(100 * r.scans / max) + '%"></div></div><span class="hbar__val">' + A.num(r.scans) + "</span></div>";
      }).join("") : '<div class="dt-empty">No scans yet.</div>';
    } catch (err) { stats.innerHTML = '<div class="notice notice--error">' + esc(err.message) + "</div>"; }
  });
})(window.BF);
