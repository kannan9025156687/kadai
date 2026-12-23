/* KADAI — one shop's page: menu, cart, WhatsApp order */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var slug = new URLSearchParams(location.search).get("shop") || "";

  var state = { shop: null, groups: [], cart: {}, orderId: "", sent: false };
  var CART_KEY = "kadai:cart:" + slug;
  var WHO_KEY = "kadai:who";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ---------- cart persistence ---------- */
  function loadCart() {
    try {
      var raw = JSON.parse(localStorage.getItem(CART_KEY) || "{}");
      Object.keys(raw).forEach(function (k) {
        var n = parseInt(raw[k], 10);
        if (n > 0) state.cart[k] = n;
      });
    } catch (e) {}
  }
  function saveCart() {
    try { localStorage.setItem(CART_KEY, JSON.stringify(state.cart)); } catch (e) {}
  }
  function loadWho() {
    try { return JSON.parse(localStorage.getItem(WHO_KEY) || "{}"); } catch (e) { return {}; }
  }
  function saveWho(w) {
    try { localStorage.setItem(WHO_KEY, JSON.stringify(w)); } catch (e) {}
  }

  /* ---------- helpers ---------- */
  function item(id) {
    for (var i = 0; i < state.groups.length; i++) {
      for (var j = 0; j < state.groups[i].items.length; j++) {
        if (state.groups[i].items[j].id === id) return state.groups[i].items[j];
      }
    }
    return null;
  }
  function cartLines() {
    return Object.keys(state.cart).map(function (id) {
      var it = item(id);
      return it ? { it: it, qty: state.cart[id] } : null;
    }).filter(Boolean);
  }
  function totals() {
    var lines = cartLines(), count = 0, sum = 0;
    lines.forEach(function (l) { count += l.qty; sum += l.qty * l.it.price; });
    return { count: count, sum: sum, lines: lines };
  }
  function orderPrefix() {
    var p = slug.split(/[^a-zA-Z0-9]+/).filter(Boolean).map(function (w) { return w.charAt(0); }).join("");
    return (p || "KD").toUpperCase().slice(0, 3);
  }
  function newOrderId() {
    var d = new Date(), p = function (n) { return String(n).padStart(2, "0"); };
    var stamp = String(d.getFullYear()).slice(2) + p(d.getMonth() + 1) + p(d.getDate());
    var abc = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", tail = "";
    for (var i = 0; i < 4; i++) tail += abc.charAt(Math.floor(Math.random() * abc.length));
    return orderPrefix() + "-" + stamp + "-" + tail;
  }
  function toast(msg) {
    var t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._t);
    t._t = setTimeout(function () { t.classList.remove("show"); }, 1900);
  }

  /* ---------- hero ---------- */
  function renderHero(shop) {
    document.title = shop.name + " · " + (shop.town || "ஆர்டர்");
    var facts = [];
    if (shop.delivery) facts.push("🛵 " + esc(shop.delivery));
    if (shop.hours) facts.push("🕒 " + esc(shop.hours));
    if (shop.area) facts.push("📍 " + esc(shop.area));
    if (shop.whatsapp) {
      facts.push('<a href="https://wa.me/' + Kadai.waNumber(shop.whatsapp) + '" target="_blank" rel="noopener">💬 ' +
        esc(Kadai.prettyPhone(shop.whatsapp)) + "</a>");
    }

    var hero = $("hero");
    hero.className = "hero" + (shop.cover ? " has-cover" : "");
    hero.innerHTML =
      (shop.cover
        ? '<div class="hero-bg" style="background-image:url(&quot;' + esc(shop.cover) + '&quot;)"></div>' +
          '<div class="hero-veil"></div>'
        : "") +
      '<div class="hero-in">' +
        '<div class="hero-top">' +
          '<a class="back" href="index.html">← கடைகள்</a>' +
          (shop.open
            ? '<span class="chip ok"><span class="live"></span>இப்போது திறந்துள்ளது</span>'
            : '<span class="chip stop">இப்போது மூடப்பட்டுள்ளது</span>') +
        "</div>" +
        '<div class="hero-body">' +
          (shop.logo
            ? '<img class="mono-img" src="' + esc(shop.logo) + '" alt="">'
            : '<div class="mono">' + esc(shop.name.charAt(0)) + "</div>") +
          "<h1>" + esc(shop.name) + "</h1>" +
          (shop.nameEn ? '<div class="hero-en">' + esc(shop.nameEn) + "</div>" : "") +
          (shop.tagline ? '<p class="tag">' + esc(shop.tagline) + "</p>" : "") +
          '<div class="rule"></div>' +
          '<div class="facts">' + facts.map(function (f) { return '<span class="fact">' + f + "</span>"; }).join("") + "</div>" +
        "</div>" +
      "</div>";

    if (!shop.open) {
      $("notice").innerHTML = '<div class="notice"><div class="notice-in"><span>⏳</span><span>' +
        "இப்போது ஆர்டர் எடுக்கவில்லை. " + (shop.hours ? esc(shop.hours) + " நேரத்தில் மீண்டும் முயற்சிக்கவும்." : "பின்னர் மீண்டும் முயற்சிக்கவும்.") +
        "</span></div></div>";
    }
  }

  /* ---------- menu ---------- */
  function controls(it) {
    var qty = state.cart[it.id] || 0;
    if (!it.available) return '<span class="mi-off">இல்லை</span>';
    if (!qty) return '<button class="add" data-add="' + esc(it.id) + '">Add</button>';
    return '<div class="step" data-step="' + esc(it.id) + '">' +
      '<button data-dec="' + esc(it.id) + '" aria-label="குறை">−</button>' +
      "<span>" + qty + "</span>" +
      '<button data-inc="' + esc(it.id) + '" aria-label="கூட்டு">+</button></div>';
  }

  function row(it) {
    var art = it.image
      ? '<div class="mi-art"><img src="' + esc(it.image) + '" alt="" loading="lazy"></div>'
      : '<div class="mi-art">' + esc(it.emoji || "🍽") + "</div>";
    return '<article class="mi" data-row="' + esc(it.id) + '">' +
      art +
      '<div class="mi-main">' +
        '<h3 class="mi-name">' + esc(it.name) + "</h3>" +
        (it.nameEn ? '<div class="mi-en">' + esc(it.nameEn) + "</div>" : "") +
        (it.desc ? '<p class="mi-desc">' + esc(it.desc) + "</p>" : "") +
        '<div class="mi-foot"><span class="mi-price">' + Kadai.money(it.price) + "</span>" +
          (it.unit ? '<span class="mi-unit">' + esc(it.unit) + "</span>" : "") + "</div>" +
      "</div>" +
      '<div class="mi-cta">' + controls(it) + "</div>" +
      "</article>";
  }

  function renderMenu() {
    var rail = state.groups.map(function (g, i) {
      return '<button class="cat" data-cat="' + i + '" aria-selected="' + (i === 0) + '">' + esc(g.name) + "</button>";
    }).join("");
    $("cats").innerHTML = '<div class="cats-in">' + rail + "</div>";

    $("menu").innerHTML = state.groups.map(function (g, i) {
      return '<section class="group" id="g' + i + '">' +
        '<h2 class="group-h">' + esc(g.name) + "</h2>" +
        g.items.map(row).join("") +
        "</section>";
    }).join("");
  }

  function refreshRow(id) {
    var el = document.querySelector('[data-row="' + id + '"] .mi-cta');
    var it = item(id);
    if (el && it) el.innerHTML = controls(it);
  }

  /* ---------- cart bar ---------- */
  function renderBar() {
    var t = totals();
    var bar = $("cartbar");
    if (!t.count) { bar.classList.remove("show"); return; }
    bar.classList.add("show");
    $("barN").textContent = t.count;
    $("barTotal").textContent = Kadai.money(t.sum);
    $("barSub").textContent = t.count === 1 ? "1 பொருள் · ஆர்டர் பார்க்க" : t.count + " பொருட்கள் · ஆர்டர் பார்க்க";
  }

  /* ---------- cart sheet ---------- */
  function renderSheet() {
    var t = totals();
    var body = $("sheetBody");
    if (!t.count) {
      body.innerHTML = '<p class="cart-empty">ஆர்டர் காலியாக உள்ளது.<br>மெனுவில் இருந்து பொருட்களைச் சேர்க்கவும்.</p>';
      return;
    }
    var who = loadWho();
    var lines = t.lines.map(function (l) {
      return '<div class="cline">' +
        "<div><div class=\"cline-name\">" + esc(l.it.name) + "</div>" +
        '<div class="cline-sub">' + esc(l.it.unit || "") + " · " + Kadai.money(l.it.price) + "</div></div>" +
        '<div class="cline-right">' +
          '<div class="step sm"><button data-dec="' + esc(l.it.id) + '" aria-label="குறை">−</button>' +
          "<span>" + l.qty + "</span>" +
          '<button data-inc="' + esc(l.it.id) + '" aria-label="கூட்டு">+</button></div>' +
          '<div class="cline-price">' + Kadai.money(l.it.price * l.qty) + "</div>" +
        "</div></div>";
    }).join("");

    body.innerHTML =
      lines +
      '<form class="form" id="form" autocomplete="on" novalidate>' +
        '<div class="field"><label for="f-name">உங்கள் பெயர்</label>' +
          '<input id="f-name" name="name" type="text" placeholder="பெயர்" value="' + esc(who.name || "") + '" autocomplete="name"></div>' +
        '<div class="field"><label for="f-phone">மொபைல் எண்</label>' +
          '<input id="f-phone" name="phone" type="tel" inputmode="numeric" placeholder="10 இலக்க எண்" value="' + esc(who.phone || "") + '" autocomplete="tel"></div>' +
        '<div class="field"><label for="f-addr">டெலிவரி முகவரி</label>' +
          '<textarea id="f-addr" name="addr" placeholder="வீட்டு எண், தெரு, ஊர்">' + esc(who.addr || "") + "</textarea>" +
          '<div class="loc-row"><button type="button" class="loc-btn" id="locBtn">📍 என் இருப்பிடம்</button>' +
          '<span class="hint" id="locHint">GPS இருப்பிடத்தைச் சேர்க்கலாம்</span></div></div>' +
        '<div class="field"><label for="f-note">குறிப்பு (விருப்பம்)</label>' +
          '<input id="f-note" name="note" type="text" placeholder="உ.ம். காரம் குறைவாக"></div>' +
      "</form>" +
      '<div class="total-row"><span class="t-lab">மொத்தம் · ' + t.count + " பொருட்கள்</span>" +
        '<span class="t-val">' + Kadai.money(t.sum) + "</span></div>" +
      '<p class="err" id="err"></p>' +
      '<button class="order-btn" id="orderBtn"' + (state.shop.open ? "" : " disabled") + ">" +
        "<span>Order Now</span><span class=\"ob-r\">" + Kadai.money(t.sum) + "</span></button>" +
      '<p class="fine">' + (state.shop.note ? esc(state.shop.note) + " · " : "") +
        "ஆர்டர் WhatsApp-ல் திறக்கும், நீங்கள் Send அழுத்தவும். இணையத்தில் பணம் எதுவும் செலுத்தப்படாது.</p>" +
      '<div class="wa-fallback" id="waFallback"><a id="waLink" href="#">WhatsApp திறக்கவில்லையா? இங்கே தட்டுங்கள்</a></div>';

    $("orderBtn").addEventListener("click", orderNow);
    $("locBtn").addEventListener("click", useLocation);
    ["f-name", "f-phone", "f-addr", "f-note"].forEach(function (id) {
      $(id).addEventListener("input", rememberWho);
    });
  }

  function rememberWho() {
    saveWho({
      name: $("f-name") ? $("f-name").value.trim() : "",
      phone: $("f-phone") ? $("f-phone").value.trim() : "",
      addr: $("f-addr") ? $("f-addr").value.trim() : ""
    });
  }

  function useLocation() {
    var hint = $("locHint"), btn = $("locBtn"), addr = $("f-addr");
    if (!navigator.geolocation) { hint.textContent = "இந்த ஃபோனில் GPS இல்லை"; return; }
    btn.disabled = true; hint.textContent = "இருப்பிடம் தேடுகிறது…";
    navigator.geolocation.getCurrentPosition(function (pos) {
      var lat = pos.coords.latitude.toFixed(6), lon = pos.coords.longitude.toFixed(6);
      var link = "https://maps.google.com/?q=" + lat + "," + lon;
      if (addr.value.indexOf(link) < 0) addr.value = (addr.value.trim() ? addr.value.trim() + "\n" : "") + link;
      btn.disabled = false; hint.textContent = "இருப்பிடம் சேர்க்கப்பட்டது ✓";
      rememberWho();
    }, function () {
      btn.disabled = false; hint.textContent = "இருப்பிடம் கிடைக்கவில்லை, முகவரியை டைப் செய்யவும்";
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
  }

  /* ---------- order ---------- */
  function buildMessage(t) {
    var shop = state.shop;
    var name = $("f-name").value.trim(), phone = $("f-phone").value.trim();
    var addr = $("f-addr").value.trim(), note = $("f-note").value.trim();
    var out = [];
    out.push("🛒 புதிய ஆர்டர் — " + shop.name);
    out.push("ஆர்டர் எண்: " + state.orderId);
    out.push("");
    t.lines.forEach(function (l, i) {
      out.push((i + 1) + ". " + l.it.name + (l.it.unit ? " (" + l.it.unit + ")" : "") +
        " × " + l.qty + " = " + Kadai.money(l.it.price * l.qty));
    });
    out.push("");
    out.push("மொத்தம்: " + Kadai.money(t.sum));
    out.push("");
    out.push("பெயர்: " + name);
    out.push("மொபைல்: " + phone);
    out.push("முகவரி: " + addr.replace(/\n/g, " "));
    if (note) out.push("குறிப்பு: " + note);
    return out.join("\n");
  }

  // The order is saved to the shop's Sheet, but the customer must never be
  // held up or blocked by that: the WhatsApp hand-off always happens.
  function saveOrder(t) {
    var body = JSON.stringify({
      action: "order",
      order: {
        order_id: state.orderId,
        shop: state.shop.slug,
        name: $("f-name").value.trim(),
        phone: $("f-phone").value.trim(),
        address: $("f-addr").value.trim(),
        note: $("f-note").value.trim(),
        total: t.sum,
        items: t.lines.map(function (l) {
          return { name: l.it.name, unit: l.it.unit, qty: l.qty, price: l.it.price };
        })
      }
    });
    try {
      if (navigator.sendBeacon) {
        var ok = navigator.sendBeacon(Kadai.apiUrl, new Blob([body], { type: "text/plain;charset=UTF-8" }));
        if (ok) return;
      }
    } catch (e) {}
    try {
      fetch(Kadai.apiUrl, {
        method: "POST",
        mode: "no-cors",
        keepalive: true,
        headers: { "Content-Type": "text/plain;charset=UTF-8" },
        body: body
      });
    } catch (e) {}
  }

  function orderNow() {
    var t = totals();
    if (!t.count) return;
    var name = $("f-name").value.trim(), phone = $("f-phone").value.replace(/\D/g, "");
    var addr = $("f-addr").value.trim(), err = $("err");

    if (name.length < 2) return fail("பெயரை எழுதுங்கள்.");
    if (phone.length < 10) return fail("10 இலக்க மொபைல் எண்ணை எழுதுங்கள்.");
    if (addr.length < 4) return fail("டெலிவரி முகவரியை எழுதுங்கள், அல்லது 📍 என் இருப்பிடம் தட்டுங்கள்.");
    err.classList.remove("show");

    if (!state.orderId) state.orderId = newOrderId();
    rememberWho();

    saveOrder(t);

    var text = buildMessage(t);
    var href = "https://wa.me/" + Kadai.waNumber(state.shop.whatsapp) + "?text=" + encodeURIComponent(text);
    $("waLink").href = href;
    window.location.href = href;
    setTimeout(function () { $("waFallback").classList.add("show"); }, 1800);
    toast("WhatsApp-ல் Send அழுத்தவும்");

    function fail(msg) {
      err.textContent = msg;
      err.classList.add("show");
      err.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }

  /* ---------- sheet open/close ---------- */
  function openSheet() {
    renderSheet();
    var w = $("sheetWrap");
    w.classList.add("open");
    document.body.style.overflow = "hidden";
    var panel = w.querySelector(".sheet");
    if (panel) panel.scrollTop = 0;
    requestAnimationFrame(function () { w.classList.add("in"); });
  }
  function closeSheet() {
    var w = $("sheetWrap");
    w.classList.remove("in");
    document.body.style.overflow = "";
    setTimeout(function () { w.classList.remove("open"); }, 280);
  }

  /* ---------- events ---------- */
  document.addEventListener("click", function (e) {
    var el = e.target.closest("[data-add],[data-inc],[data-dec],[data-cat],#openCart,#closeCart,#sheetBack");
    if (!el) return;
    var id;
    if ((id = el.getAttribute("data-add"))) { state.cart[id] = 1; changed(id); toast("ஆர்டரில் சேர்க்கப்பட்டது"); }
    else if ((id = el.getAttribute("data-inc"))) { state.cart[id] = (state.cart[id] || 0) + 1; changed(id); }
    else if ((id = el.getAttribute("data-dec"))) {
      var q = (state.cart[id] || 0) - 1;
      if (q > 0) state.cart[id] = q; else delete state.cart[id];
      changed(id);
    }
    else if (el.getAttribute("data-cat") !== null && el.hasAttribute("data-cat")) {
      var i = parseInt(el.getAttribute("data-cat"), 10);
      var target = document.getElementById("g" + i);
      if (target) {
        var y = target.getBoundingClientRect().top + window.pageYOffset - 62;
        window.scrollTo({ top: y, behavior: "smooth" });
      }
    }
    else if (el.id === "openCart") openSheet();
    else if (el.id === "closeCart" || el.id === "sheetBack") closeSheet();
  });

  function changed(id) {
    saveCart();
    refreshRow(id);
    renderBar();
    if ($("sheetWrap").classList.contains("open")) {
      var wasOpen = true;
      renderSheet();
      if (!totals().count) { closeSheet(); return; }
      if (wasOpen) $("sheetWrap").classList.add("in");
    }
    if (!totals().count) state.orderId = "";
  }

  // category rail follows the scroll
  var ticking = false;
  window.addEventListener("scroll", function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      var best = 0;
      state.groups.forEach(function (g, i) {
        var el = document.getElementById("g" + i);
        if (el && el.getBoundingClientRect().top <= 90) best = i;
      });
      document.querySelectorAll(".cat").forEach(function (c, i) {
        c.setAttribute("aria-selected", i === best ? "true" : "false");
      });
    });
  }, { passive: true });

  /* ---------- boot ---------- */
  function skeleton() {
    $("menu").innerHTML = [1, 2, 3, 4].map(function () {
      return '<div class="sk-row"><div class="sk sk-a"></div><div><div class="sk sk-b"></div><div class="sk sk-c"></div></div></div>';
    }).join("");
  }

  if (!slug) { location.replace("index.html"); return; }
  skeleton();

  Kadai.getShop(slug).then(function (data) {
    state.shop = data.shop;
    state.groups = data.groups.filter(function (g) { return g.items.length; });
    document.body.setAttribute("data-theme", state.shop.theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", getComputedStyle(document.body).getPropertyValue("--hero1").trim() || "#231409");
    renderHero(state.shop);
    renderMenu();
    loadCart();
    Object.keys(state.cart).forEach(refreshRow);
    renderBar();
    if (Object.keys(state.cart).length && !state.orderId) state.orderId = newOrderId();
    $("sheetWrap").innerHTML =
      '<div class="sheet-back" id="sheetBack"></div>' +
      '<div class="sheet" role="dialog" aria-modal="true" aria-label="உங்கள் ஆர்டர்">' +
        '<div class="sheet-grip"><i></i></div>' +
        '<div class="sheet-h"><h2>உங்கள் ஆர்டர்</h2>' +
        '<button class="sheet-x" id="closeCart" aria-label="மூடு">✕</button></div>' +
        '<div class="sheet-body" id="sheetBody"></div>' +
      "</div>";
  }).catch(function (err) {
    $("menu").innerHTML = '<p class="cart-empty">' + (err && err.message === "notfound"
      ? "இந்தக் கடை இல்லை. <a href=\"index.html\" style=\"text-decoration:underline\">எல்லா கடைகளும்</a>"
      : "மெனு ஏற்ற முடியவில்லை. சிறிது நேரம் கழித்து மீண்டும் முயற்சிக்கவும்.") + "</p>";
    $("hero").innerHTML = '<div class="hero-in"><div class="hero-top"><a class="back" href="index.html">← கடைகள்</a></div>' +
      '<div class="hero-body"><h1>கடை</h1></div></div>';
  });
})();
