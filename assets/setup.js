/* KADAI - owner setup page: create and edit shops without opening the Sheet.
 * Everything here needs the admin key; the page keeps it on the device only.
 */
(function () {
  var KKEY = "kadai:key";
  var qs = new URLSearchParams(location.search);
  var key = qs.get("k") || localStorage.getItem(KKEY) || "";
  if (qs.get("k")) localStorage.setItem(KKEY, qs.get("k"));

  var app = document.getElementById("app");
  var titleEl = document.getElementById("suTitle");
  var state = { shops: [], editing: null, busy: false };

  var THEMES = [
    ["saffron", "காவி / ஆரஞ்சு"],
    ["forest", "பச்சை"],
    ["indigo", "நீலம்"],
    ["maroon", "மெரூன்"]
  ];

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function post(body) {
    body.k = key;
    return fetch(Kadai.apiUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json(); });
  }
  function toast(msg) {
    var t = document.createElement("div");
    t.className = "toast show";
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2200);
  }
  function copy(text, btn) {
    var done = function () { if (btn) { var o = btn.textContent; btn.textContent = "✓ நகலெடுக்கப்பட்டது"; setTimeout(function () { btn.textContent = o; }, 1500); } };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { prompt("நகலெடுக்கவும்:", text); });
    } else { prompt("நகலெடுக்கவும்:", text); }
  }

  /* ---------- key screen ---------- */
  function keyScreen(msg) {
    titleEl.textContent = "கடை அமைப்பு";
    app.innerHTML =
      '<div class="su-card">' +
        '<h2>உரிமையாளர் கீ</h2>' +
        '<p class="su-note">கீ, Google Sheet-ன் <b>settings</b> தாவலில் <b>admin_key</b> என்ற வரிசையில் இருக்கிறது. ஒருமுறை மட்டும் எழுதினால் போதும், இந்த ஃபோனில் நினைவில் வைத்துக் கொள்ளும்.</p>' +
        (msg ? '<p class="err show">' + esc(msg) + "</p>" : "") +
        '<div class="field"><label for="k">கீ</label><input id="k" type="password" autocomplete="off" spellcheck="false"></div>' +
        '<button class="su-primary" id="goKey">திற</button>' +
      "</div>";
    document.getElementById("goKey").addEventListener("click", function () {
      var v = document.getElementById("k").value.trim();
      if (!v) return;
      key = v;
      localStorage.setItem(KKEY, key);
      loadShops();
    });
  }

  /* ---------- shop list ---------- */
  function loadShops() {
    app.innerHTML = '<div class="ord-loading">ஏற்றுகிறது…</div>';
    Kadai.api({ action: "adminShops", k: key }).then(function (res) {
      if (!res || !res.ok) throw new Error((res && res.error) || "bad");
      state.shops = res.shops || [];
      listScreen();
    }).catch(function (e) {
      localStorage.removeItem(KKEY);
      key = "";
      keyScreen("கீ சரியில்லை. மீண்டும் முயற்சிக்கவும்.");
    });
  }

  function listScreen() {
    titleEl.textContent = "கடைகள்";
    var rows = state.shops.map(function (s) {
      return '<button class="su-shop" data-edit="' + esc(s.slug) + '">' +
        '<span class="su-shop-mono">' + esc(String(s.name || "?").charAt(0)) + "</span>" +
        '<span class="su-shop-t"><b>' + esc(s.name) + "</b>" +
        "<small>" + esc(s.town || "") + " · " + (s.products || []).length + " பொருட்கள் · " +
        (String(s.open).toUpperCase() === "NO" ? "மூடப்பட்டுள்ளது" : "திறந்துள்ளது") + "</small></span>" +
        '<span class="su-chev">›</span></button>';
    }).join("");
    app.innerHTML =
      '<div class="su-list">' + rows + "</div>" +
      '<button class="su-primary su-new" id="newShop">+ புதிய கடை</button>' +
      '<p class="su-note">ஒரு கடையைத் தட்டினால் அதை மாற்றலாம்.</p>';
    document.querySelectorAll("[data-edit]").forEach(function (b) {
      b.addEventListener("click", function () {
        var slug = b.getAttribute("data-edit");
        var s = state.shops.filter(function (x) { return String(x.slug) === slug; })[0];
        if (s) editScreen(s); else toast("கடை கிடைக்கவில்லை");
      });
    });
    document.getElementById("newShop").addEventListener("click", function () { editScreen(null); });
  }

  /* ---------- shop editor ---------- */
  function editScreen(shop) {
    state.editing = shop;
    var s = shop || { theme: "saffron", open: "YES" };
    titleEl.textContent = shop ? "கடையை மாற்று" : "புதிய கடை";
    var isNew = !shop;

    var themeOpts = THEMES.map(function (t) {
      return '<option value="' + t[0] + '"' + (String(s.theme) === t[0] ? " selected" : "") + ">" + t[1] + "</option>";
    }).join("");

    app.innerHTML =
      '<form class="su-form" id="shopForm" novalidate>' +
        '<div class="su-sec"><h2>கடை விவரம்</h2>' +
          '<div class="field"><label>கடையின் பெயர் (தமிழ்) *</label><input name="name" value="' + esc(s.name) + '" required></div>' +
          '<div class="field"><label>English name</label><input name="name_en" value="' + esc(s.name_en) + '"></div>' +
          '<div class="field"><label>ஒரு வரி விளம்பரம்</label><input name="tagline" value="' + esc(s.tagline) + '"></div>' +
          '<div class="su-2">' +
            '<div class="field"><label>ஊர்</label><input name="town" value="' + esc(s.town) + '"></div>' +
            '<div class="field"><label>இடம் / தெரு</label><input name="area" value="' + esc(s.area) + '"></div>' +
          "</div>" +
          '<div class="su-2">' +
            '<div class="field"><label>WhatsApp எண் *</label><input name="whatsapp" inputmode="numeric" value="' + esc(s.whatsapp) + '" required></div>' +
            '<div class="field"><label>நிறம்</label><select name="theme">' + themeOpts + "</select></div>" +
          "</div>" +
          '<div class="field"><label>டெலிவரி வரி</label><input name="delivery" value="' + esc(s.delivery) + '" placeholder="20 நிமிடத்தில் · 3 கி.மீ வரை இலவசம்"></div>' +
          '<div class="field"><label>நேரம்</label><input name="hours" value="' + esc(s.hours) + '" placeholder="காலை 6:30 – 11:30 · மாலை 4:00 – 9:00"></div>' +
          '<div class="field"><label>சிறு குறிப்பு</label><input name="note" value="' + esc(s.note) + '" placeholder="பணம் டெலிவரியில் மட்டும்"></div>' +
          '<label class="su-sw"><input type="checkbox" name="open"' + (String(s.open).toUpperCase() === "NO" ? "" : " checked") + "><span>இப்போது ஆர்டர் எடுக்கிறோம்</span></label>" +
        "</div>" +

        '<div class="su-sec"><h2>பேனர் & லோகோ</h2>' +
          '<p class="su-note">கடையின் சொந்தப் படம். ஃபோனில் இருந்து தேர்ந்தெடுங்கள் — தானாக Drive-ல் சேமிக்கப்படும்.</p>' +
          '<div class="su-img">' +
            '<div class="su-img-prev" id="prev-cover">' + (s.cover ? '<img src="' + esc(s.cover) + '" alt="">' : "பேனர் இல்லை") + "</div>" +
            '<div><input type="file" accept="image/*" id="file-cover" hidden>' +
            '<button type="button" class="su-ghost" data-pick="cover">பேனர் படம் தேர்வு</button>' +
            '<div class="su-hint">கிடைமட்டப் படம் நல்லது</div></div>' +
          "</div>" +
          '<div class="su-img">' +
            '<div class="su-img-prev logo" id="prev-logo">' + (s.logo ? '<img src="' + esc(s.logo) + '" alt="">' : "லோகோ இல்லை") + "</div>" +
            '<div><input type="file" accept="image/*" id="file-logo" hidden>' +
            '<button type="button" class="su-ghost" data-pick="logo">லோகோ தேர்வு</button>' +
            '<div class="su-hint">சதுரப் படம் நல்லது</div></div>' +
          "</div>" +
          '<input type="hidden" name="cover" value="' + esc(s.cover) + '">' +
          '<input type="hidden" name="logo" value="' + esc(s.logo) + '">' +
        "</div>" +

        '<p class="err" id="shopErr"></p>' +
        '<button type="button" class="su-primary" id="saveShop">சேமி</button>' +
        (isNew ? "" : '<button type="button" class="su-danger" id="delShop">இந்தக் கடையை நீக்கு</button>') +
      "</form>" +
      (isNew ? "" :
        '<div class="su-sec" id="prodSec"><h2>பொருட்கள்</h2><div id="prodList"></div>' +
          '<button class="su-ghost" id="addProd">+ புதிய பொருள்</button>' +
          '<div id="prodForm"></div></div>');

    document.querySelectorAll("[data-pick]").forEach(function (b) {
      b.addEventListener("click", function () {
        document.getElementById("file-" + b.getAttribute("data-pick")).click();
      });
    });
    ["cover", "logo"].forEach(function (kind) {
      document.getElementById("file-" + kind).addEventListener("change", function (e) {
        var f = e.target.files && e.target.files[0];
        if (f) uploadImage(f, kind, s.slug || "new");
      });
    });

    document.getElementById("saveShop").addEventListener("click", saveShop);
    if (!isNew) {
      document.getElementById("delShop").addEventListener("click", delShop);
      document.getElementById("addProd").addEventListener("click", function () { productForm(null); });
      renderProducts(s.products || []);
    }
  }

  function uploadImage(file, kind, slug) {
    var prev = document.getElementById("prev-" + kind);
    prev.textContent = "பதிவேற்றுகிறது…";
    compress(file, kind === "cover" ? 1600 : 500, 0.82).then(function (dataUrl) {
      return post({ action: "upload", slug: slug, kind: kind, data: dataUrl });
    }).then(function (res) {
      if (!res || !res.ok) throw new Error((res && res.error) || "upload");
      var input = document.querySelector('[name="' + kind + '"]');
      input.value = res.url;
      prev.innerHTML = '<img src="' + esc(res.url) + '" alt="">';
      toast("படம் சேமிக்கப்பட்டது");
    }).catch(function () {
      prev.textContent = "பதிவேற்றம் தோல்வி";
      toast("படம் ஏறவில்லை. மீண்டும் முயற்சிக்கவும்.");
    });
  }

  function compress(file, maxW, q) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        var scale = Math.min(1, maxW / img.width);
        var c = document.createElement("canvas");
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        var ctx = c.getContext("2d");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/jpeg", q));
      };
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }

  function saveShop() {
    var f = document.getElementById("shopForm");
    var err = document.getElementById("shopErr");
    var g = function (n) { var el = f.querySelector('[name="' + n + '"]'); return el ? el.value.trim() : ""; };
    var name = g("name"), wa = g("whatsapp").replace(/\D/g, "");
    if (name.length < 2) return fail("கடையின் பெயரை எழுதுங்கள்.");
    if (wa.length < 10) return fail("WhatsApp எண்ணை சரியாக எழுதுங்கள்.");
    err.classList.remove("show");
    if (state.busy) return;
    state.busy = true;
    var shop = {
      slug: state.editing ? state.editing.slug : "",
      name: name,
      name_en: g("name_en"),
      tagline: g("tagline"),
      town: g("town"),
      area: g("area"),
      whatsapp: wa,
      theme: g("theme"),
      delivery: g("delivery"),
      hours: g("hours"),
      note: g("note"),
      open: f.querySelector('[name="open"]').checked ? "YES" : "NO",
      cover: g("cover"),
      logo: g("logo")
    };
    post({ action: "saveShop", shop: shop }).then(function (res) {
      state.busy = false;
      if (!res || !res.ok) return fail((res && res.error) || "சேமிக்க முடியவில்லை");
      doneScreen(res.shop, name);
    }).catch(function () {
      state.busy = false;
      fail("சேமிக்க முடியவில்லை. இணையத்தைப் பார்க்கவும்.");
    });

    function fail(m) { err.textContent = m; err.classList.add("show"); err.scrollIntoView({ block: "center", behavior: "smooth" }); }
  }

  function delShop() {
    if (!confirm("இந்தக் கடையையும் அதன் பொருட்களையும் நீக்கவா?")) return;
    post({ action: "deleteShop", slug: state.editing.slug }).then(function () {
      toast("நீக்கப்பட்டது");
      loadShops();
    });
  }

  /* ---------- products ---------- */
  function renderProducts(list) {
    var box = document.getElementById("prodList");
    if (!box) return;
    if (!list.length) { box.innerHTML = '<p class="su-note">இன்னும் பொருள் இல்லை.</p>'; return; }
    box.innerHTML = list.map(function (p) {
      var off = String(p.available).toUpperCase() === "NO";
      return '<div class="su-prod' + (off ? " off" : "") + '">' +
        '<div class="su-prod-t"><b>' + esc(p.name) + "</b>" +
        "<small>" + esc(p.category || "") + " · " + Kadai.money(Number(p.price) || 0) + (off ? " · இல்லை" : "") + "</small></div>" +
        '<button type="button" class="su-mini" data-pedit="' + esc(p.id) + '">மாற்று</button>' +
        '<button type="button" class="su-mini danger" data-pdel="' + esc(p.id) + '">நீக்கு</button>' +
        "</div>";
    }).join("");
    box.querySelectorAll("[data-pedit]").forEach(function (b) {
      b.addEventListener("click", function () {
        var id = b.getAttribute("data-pedit");
        var p = (state.editing.products || []).filter(function (x) { return x.id === id; })[0];
        productForm(p);
      });
    });
    box.querySelectorAll("[data-pdel]").forEach(function (b) {
      b.addEventListener("click", function () {
        if (!confirm("இந்தப் பொருளை நீக்கவா?")) return;
        post({ action: "deleteProduct", shop: state.editing.slug, id: b.getAttribute("data-pdel") }).then(refreshProducts);
      });
    });
  }

  function refreshProducts() {
    Kadai.api({ action: "adminShops", k: key }).then(function (res) {
      if (!res || !res.ok) return;
      state.shops = res.shops || [];
      state.editing = state.shops.filter(function (s) { return s.slug === state.editing.slug; })[0] || state.editing;
      renderProducts(state.editing.products || []);
      document.getElementById("prodForm").innerHTML = "";
    });
  }

  function productForm(p) {
    var box = document.getElementById("prodForm");
    var x = p || { available: "YES", category: "மெனு" };
    box.innerHTML =
      '<form class="su-form su-prod-form" id="pf">' +
        '<h3>' + (p ? "பொருளை மாற்று" : "புதிய பொருள்") + "</h3>" +
        '<div class="field"><label>பெயர் (தமிழ்) *</label><input name="name" value="' + esc(x.name) + '"></div>' +
        '<div class="su-2">' +
          '<div class="field"><label>English name</label><input name="name_en" value="' + esc(x.name_en) + '"></div>' +
          '<div class="field"><label>வகை</label><input name="category" value="' + esc(x.category) + '" placeholder="காலை உணவு"></div>' +
        "</div>" +
        '<div class="su-2">' +
          '<div class="field"><label>விலை ₹ *</label><input name="price" inputmode="decimal" value="' + esc(x.price) + '"></div>' +
          '<div class="field"><label>அளவு</label><input name="unit" value="' + esc(x.unit) + '" placeholder="4 எண்ணம்"></div>' +
        "</div>" +
        '<div class="field"><label>விளக்கம்</label><input name="desc" value="' + esc(x.desc) + '"></div>' +
        '<div class="su-2">' +
          '<div class="field"><label>சின்னம் (emoji)</label><input name="emoji" value="' + esc(x.emoji) + '" placeholder="🍚"></div>' +
          '<label class="su-sw"><input type="checkbox" name="available"' + (String(x.available).toUpperCase() === "NO" ? "" : " checked") + "><span>இப்போது கிடைக்கும்</span></label>" +
        "</div>" +
        '<div class="su-2"><button type="button" class="su-ghost" id="pCancel">ரத்து</button>' +
        '<button type="button" class="su-primary" id="pSave">சேமி</button></div>' +
      "</form>";
    box.scrollIntoView({ block: "center", behavior: "smooth" });
    document.getElementById("pCancel").addEventListener("click", function () { box.innerHTML = ""; });
    document.getElementById("pSave").addEventListener("click", function () {
      var f = document.getElementById("pf");
      var g = function (n) { var el = f.querySelector('[name="' + n + '"]'); return el ? el.value.trim() : ""; };
      if (g("name").length < 1) return toast("பொருளின் பெயரை எழுதுங்கள்");
      if (!(Number(g("price")) > 0)) return toast("விலையை எழுதுங்கள்");
      post({
        action: "saveProduct",
        product: {
          shop: state.editing.slug, id: x.id || "",
          name: g("name"), name_en: g("name_en"), category: g("category"),
          price: Number(g("price")), unit: g("unit"), desc: g("desc"), emoji: g("emoji"),
          image: x.image || "", available: f.querySelector('[name="available"]').checked ? "YES" : "NO"
        }
      }).then(function (res) {
        if (!res || !res.ok) return toast("சேமிக்க முடியவில்லை");
        toast("சேமிக்கப்பட்டது");
        refreshProducts();
      });
    });
  }

  /* ---------- outputs ---------- */
  function doneScreen(shop, name) {
    titleEl.textContent = "தயார்";
    app.innerHTML =
      '<div class="su-card">' +
        '<h2>' + esc(name) + " தயார் ✓</h2>" +
        '<p class="su-note">இந்த மூன்றை இந்தக் கடைக்கு அனுப்பலாம்.</p>' +
        '<div class="su-out"><label>வாடிக்கையாளர் லிங்க்</label><div class="su-out-v"><code>' + esc(shop.customer_link) + '</code></div>' +
          '<button class="su-mini" data-copy="' + esc(shop.customer_link) + '">நகல்</button></div>' +
        '<div class="su-out"><label>ஆர்டர் பட்டியல் லிங்க் (கடைக்காரருக்கு மட்டும்)</label><div class="su-out-v"><code>' + esc(shop.orders_link) + '</code></div>' +
          '<button class="su-mini" data-copy="' + esc(shop.orders_link) + '">நகல்</button></div>' +
        '<div class="su-qr"><canvas id="qrc" width="1000" height="1340"></canvas>' +
          '<div class="su-qr-btns"><button class="su-ghost" id="dlQr">QR படம் பதிவிறக்கம்</button>' +
          '<a class="su-ghost" href="' + esc(shop.customer_link) + '" target="_blank" rel="noopener">கடையைப் பார்</a></div></div>' +
        '<div class="su-2"><button class="su-ghost" id="backList">கடை பட்டியல்</button>' +
        '<button class="su-primary" id="editAgain">மேலும் மாற்று</button></div>' +
      "</div>";

    document.querySelectorAll("[data-copy]").forEach(function (b) {
      b.addEventListener("click", function () { copy(b.getAttribute("data-copy"), b); });
    });
    document.getElementById("backList").addEventListener("click", loadShops);
    document.getElementById("editAgain").addEventListener("click", function () {
      Kadai.api({ action: "adminShops", k: key }).then(function (res) {
        state.shops = res.shops || [];
        var s = state.shops.filter(function (x) { return x.slug === shop.slug; })[0];
        if (s) editScreen(s); else loadShops();
      });
    });
    drawCard(shop, name);
    document.getElementById("dlQr").addEventListener("click", function () {
      var c = document.getElementById("qrc");
      c.toBlob(function (blob) {
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = shop.slug + "-qr.png";
        a.click();
      }, "image/png");
    });
  }

  function drawCard(shop, name) {
    var c = document.getElementById("qrc");
    var ctx = c.getContext("2d");
    var W = c.width, H = c.height;
    var accent = "#C2410C";
    var ink = "#231409";

    function paint() {
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = accent; ctx.fillRect(0, 0, W, 10); ctx.fillRect(0, H - 10, W, 10);
      ctx.textAlign = "center";
      ctx.fillStyle = "#96897E";
      ctx.font = "600 26px Inter, sans-serif";
      ctx.fillText("K A D A I", W / 2, 96);
      ctx.fillStyle = ink;
      var nm = String(name || "");
      var nsz = 54;
      ctx.font = "700 " + nsz + "px 'Noto Serif Tamil', sans-serif";
      while (nsz > 30 && ctx.measureText(nm).width > W - 80) {
        nsz -= 4;
        ctx.font = "700 " + nsz + "px 'Noto Serif Tamil', sans-serif";
      }
      ctx.fillText(fit(ctx, nm, W - 80), W / 2, 168);
      ctx.fillStyle = "#7D6E62";
      ctx.font = "400 30px 'Noto Sans Tamil', sans-serif";
      if (shop.town) ctx.fillText(shop.town, W / 2, 214);

      var url = shop.customer_link;
      var qr = qrcode(0, "Q");
      qr.addData(url);
      qr.make();
      var n = qr.getModuleCount();
      var size = 720, pad = 34, x0 = (W - size) / 2, y0 = 268;
      ctx.fillStyle = "#fff";
      ctx.fillRect(x0 - pad, y0 - pad, size + pad * 2, size + pad * 2);
      ctx.strokeStyle = "#E8E2DA"; ctx.lineWidth = 3;
      ctx.strokeRect(x0 - pad, y0 - pad, size + pad * 2, size + pad * 2);
      var m = size / n;
      ctx.fillStyle = ink;
      for (var r = 0; r < n; r++) {
        for (var col = 0; col < n; col++) {
          if (qr.isDark(r, col)) ctx.fillRect(x0 + col * m, y0 + r * m, Math.ceil(m), Math.ceil(m));
        }
      }
      ctx.fillStyle = ink;
      ctx.font = "600 36px 'Noto Sans Tamil', sans-serif";
      ctx.fillText("ஸ்கேன் செய்து ஆர்டர் செய்யுங்கள்", W / 2, y0 + size + pad * 2 + 70);
      ctx.fillStyle = "#96897E";
      ctx.font = "400 22px Inter, sans-serif";
      ctx.fillText(url.replace("https://", ""), W / 2, H - 52);
    }
    function fit(ctx, text, max) {
      var t = String(text || "");
      while (ctx.measureText(t).width > max && t.length > 4) t = t.slice(0, -2);
      return t === text ? t : t + "…";
    }
    if (document.fonts && document.fonts.ready) { document.fonts.ready.then(paint); } else { paint(); }
  }

  /* ---------- boot ---------- */
  document.getElementById("lockBtn").addEventListener("click", function () {
    localStorage.removeItem(KKEY);
    key = "";
    keyScreen("");
  });

  if (key) loadShops(); else keyScreen("");
})();
