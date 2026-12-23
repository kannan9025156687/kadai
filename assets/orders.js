/* KADAI - one shop's order list (secret link)
 *
 * Three states, and the page never claims the shop has an order it has not
 * confirmed itself:
 *   draft   - the customer opened WhatsApp; the message may never have been sent
 *   arrived - the shopkeeper saw the real message in WhatsApp and tapped so
 *   done    - the order was handed over
 */
(function () {
  var params = new URLSearchParams(location.search);
  var token = params.get("t") || "";
  var pass = params.get("p") || "";      // unused today; the seam for a per-shop password
  var app = document.getElementById("app");
  var state = { shop: null, orders: [], busy: false };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function shortTime(s) {
    var m = String(s || "").match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
    if (!m) return esc(s);
    var months = ["ஜன", "பிப்", "மார்", "ஏப்", "மே", "ஜூன்", "ஜூலை", "ஆக", "செப்", "அக்", "நவ", "டிச"];
    var day = parseInt(m[3], 10), mon = months[parseInt(m[2], 10) - 1] || m[2];
    return day + " " + mon + " · " + m[4] + ":" + m[5];
  }
  function mapLink(address) {
    var m = String(address || "").match(/https?:\/\/\S+/);
    return m ? m[0] : "";
  }
  function itemsHtml(text) {
    if (!text) return "";
    return '<ul class="ord-items">' + String(text).split("|").map(function (line) {
      return "<li>" + esc(line.trim()) + "</li>";
    }).join("") + "</ul>";
  }
  function status(o) {
    var s = String(o.status || "draft");
    return s === "arrived" || s === "done" ? s : "draft";
  }

  function card(o) {
    var st = status(o);
    var map = mapLink(o.address);
    var addrText = map ? o.address.replace(map, "").trim() : o.address;
    var flag = st === "draft" ? "சரிபார்க்கவும்" : st === "arrived" ? "வந்தது" : "முடிந்தது";
    var action = st === "draft"
      ? '<button class="ord-act arrive" data-set="arrived" data-id="' + esc(o.id) + '">WhatsApp-ல் வந்தது ✓</button>'
      : st === "arrived"
        ? '<button class="ord-act done" data-set="done" data-id="' + esc(o.id) + '">முடிந்தது ✓</button>'
        : "";
    return '<article class="ord-card' + (st === "draft" ? " is-draft" : "") + '" data-id="' + esc(o.id) + '">' +
      '<div class="ord-card-h"><span class="ord-id">' + esc(o.id) + "</span>" +
        '<span class="ord-flag ' + st + '">' + flag + "</span></div>" +
      (st === "draft"
        ? '<p class="ord-warn"><b>இது இணையதளத்திலிருந்து வந்தது.</b> ' +
          "வாடிக்கையாளர் WhatsApp-ல் Send அழுத்தியிருந்தால் மட்டுமே கடைக்கு ஆர்டர் வந்திருக்கும். " +
          "WhatsApp-ல் உண்மையான ஆர்டரைப் பார்த்த பிறகே சமைக்கத் தொடங்குங்கள்.</p>"
        : "") +
      '<div class="ord-who"><span class="ord-name">' + esc(o.name) + "</span>" +
        (o.phone ? '<a class="ord-phone" href="tel:' + esc(o.phone) + '">📞 ' + esc(o.phone) + "</a>" : "") + "</div>" +
      (addrText ? '<p class="ord-addr">' + esc(addrText) + "</p>" : "") +
      (map ? '<a class="ord-map" href="' + esc(map) + '" target="_blank" rel="noopener">📍 வரைபடத்தில் பார்</a>' : "") +
      (o.note ? '<p class="ord-note">குறிப்பு: ' + esc(o.note) + "</p>" : "") +
      itemsHtml(o.items) +
      '<div class="ord-card-f"><div class="ord-f-l"><span class="ord-total">' + Kadai.money(o.total) + "</span>" +
        '<span class="ord-time">' + shortTime(st === "done" ? (o.done_at || o.at) : o.at) + "</span></div>" +
        action + "</div>" +
      "</article>";
  }

  function render() {
    if (!state.shop) return;
    var drafts = state.orders.filter(function (o) { return status(o) === "draft"; });
    var arrived = state.orders.filter(function (o) { return status(o) === "arrived"; });
    var done = state.orders.filter(function (o) { return status(o) === "done"; });

    var html = '<div class="ord-sum">' +
      "<div><b>" + drafts.length + "</b> சரிபார்க்க வேண்டியவை</div>" +
      (arrived.length ? '<div class="ord-sum-t">' + arrived.length + " வந்தது</div>" : "") +
      "</div>";

    html += drafts.length
      ? drafts.map(card).join("")
      : '<p class="ord-empty">சரிபார்க்க வேண்டியது எதுவும் இல்லை.<br>வாடிக்கையாளர் ஆர்டர் செய்ததும் இங்கே தோன்றும்.</p>';

    if (arrived.length) {
      html += '<h2 class="ord-sub">வந்தது · சமைக்கலாம் (' + arrived.length + ")</h2>" + arrived.map(card).join("");
    }
    if (done.length) {
      html += '<h2 class="ord-sub">முடிந்தவை (' + done.length + ")</h2>" +
        done.map(function (o) {
          return '<div class="ord-row"><span>' + esc(o.id) + "</span><span>" + esc(o.name) + "</span>" +
            "<span>" + Kadai.money(o.total) + "</span><span>" + shortTime(o.done_at || o.at) + "</span></div>";
        }).join("");
    }
    app.innerHTML = html;
  }

  function load() {
    app.innerHTML = '<div class="ord-loading">ஏற்றுகிறது…</div>';
    Kadai.api({ action: "orders", t: token, p: pass }).then(function (res) {
      if (!res || !res.ok) throw new Error((res && res.error) || "bad");
      state.shop = res.shop;
      state.orders = res.orders || [];
      document.title = res.shop.name + " · ஆர்டர் பட்டியல்";
      document.getElementById("shopName").textContent = res.shop.name;
      render();
    }).catch(function () {
      app.innerHTML = '<div class="ord-bad"><b>இந்த லிங்க் வேலை செய்யவில்லை.</b><br>' +
        "சரியான லிங்க் கிடைத்தால் மீண்டும் திறக்கவும்.</div>";
    });
  }

  function setStatus(id, target, btn) {
    if (state.busy) return;
    state.busy = true;
    btn.disabled = true;
    btn.textContent = "…";
    Kadai.post({ action: "status", t: token, p: pass, order_id: id, status: target }).then(function (res) {
      state.busy = false;
      if (res && res.ok) load();          // re-read so the time shown is the Sheet's own
      else { btn.disabled = false; btn.textContent = "மீண்டும் முயற்சி"; }
    }).catch(function () {
      state.busy = false;
      btn.disabled = false;
      btn.textContent = "மீண்டும் முயற்சி";
    });
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-set]");
    if (b) { setStatus(b.getAttribute("data-id"), b.getAttribute("data-set"), b); return; }
    if (e.target.closest("#refresh")) load();
  });

  if (!token) {
    app.innerHTML = '<div class="ord-bad"><b>இந்த லிங்க் வேலை செய்யவில்லை.</b><br>லிங்க் முழுமையாக இருக்கிறதா என்று பார்க்கவும்.</div>';
  } else {
    load();
  }
})();
