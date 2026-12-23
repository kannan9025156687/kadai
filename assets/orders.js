/* KADAI - one shop's order list (secret link) */
(function () {
  var token = new URLSearchParams(location.search).get("t") || "";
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

  function card(o) {
    var map = mapLink(o.address);
    var addrText = map ? o.address.replace(map, "").trim() : o.address;
    return '<article class="ord-card" data-id="' + esc(o.id) + '">' +
      '<div class="ord-card-h"><span class="ord-id">' + esc(o.id) + "</span>" +
        '<span class="ord-time">' + shortTime(o.at) + "</span></div>" +
      '<div class="ord-who"><span class="ord-name">' + esc(o.name) + "</span>" +
        (o.phone ? '<a class="ord-phone" href="tel:' + esc(o.phone) + '">📞 ' + esc(o.phone) + "</a>" : "") + "</div>" +
      (addrText ? '<p class="ord-addr">' + esc(addrText) + "</p>" : "") +
      (map ? '<a class="ord-map" href="' + esc(map) + '" target="_blank" rel="noopener">📍 வரைபடத்தில் பார்</a>' : "") +
      (o.note ? '<p class="ord-note">குறிப்பு: ' + esc(o.note) + "</p>" : "") +
      itemsHtml(o.items) +
      '<div class="ord-card-f"><span class="ord-total">' + Kadai.money(o.total) + "</span>" +
        '<button class="ord-done" data-done="' + esc(o.id) + '">முடிந்தது ✓</button></div>' +
      "</article>";
  }

  function render() {
    if (!state.shop) return;
    var open = state.orders.filter(function (o) { return o.status !== "done"; });
    var done = state.orders.filter(function (o) { return o.status === "done"; });
    var sum = open.reduce(function (a, o) { return a + (Number(o.total) || 0); }, 0);

    var html = '<div class="ord-sum"><div><b>' + open.length + "</b> புதிய ஆர்டர்</div>" +
      (open.length ? "<div class=\"ord-sum-t\">" + Kadai.money(sum) + "</div>" : "") + "</div>";

    html += open.length
      ? open.map(card).join("")
      : '<p class="ord-empty">புதிய ஆர்டர் எதுவும் இல்லை.<br>வாடிக்கையாளர் ஆர்டர் செய்ததும் இங்கே தோன்றும்.</p>';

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
    Kadai.api({ action: "orders", t: token }).then(function (res) {
      if (!res || !res.ok) throw new Error((res && res.error) || "bad");
      state.shop = res.shop;
      state.orders = res.orders || [];
      document.title = res.shop.name + " · ஆர்டர் பட்டியல்";
      document.getElementById("shopName").textContent = res.shop.name;
      document.body.setAttribute("data-theme", "saffron");
      render();
    }).catch(function () {
      app.innerHTML = '<div class="ord-bad"><b>இந்த லிங்க் வேலை செய்யவில்லை.</b><br>' +
        "சரியான லிங்க் கிடைத்தால் மீண்டும் திறக்கவும்.</div>";
    });
  }

  function markDone(id, btn) {
    if (state.busy) return;
    state.busy = true;
    btn.disabled = true;
    btn.textContent = "…";
    Kadai.post({ action: "done", t: token, order_id: id }).then(function (res) {
      state.busy = false;
      if (res && res.ok) {
        state.orders = state.orders.map(function (o) {
          if (o.id === id) o.status = "done", o.done_at = new Date().toISOString();
          return o;
        });
        render();
      } else {
        btn.disabled = false;
        btn.textContent = "மீண்டும் முயற்சி";
      }
    }).catch(function () {
      state.busy = false;
      btn.disabled = false;
      btn.textContent = "மீண்டும் முயற்சி";
    });
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-done]");
    if (b) { markDone(b.getAttribute("data-done"), b); return; }
    if (e.target.closest("#refresh")) load();
  });

  if (!token) {
    app.innerHTML = '<div class="ord-bad"><b>இந்த லிங்க் வேலை செய்யவில்லை.</b><br>லிங்க் முழுமையாக இருக்கிறதா என்று பார்க்கவும்.</div>';
  } else {
    load();
  }
})();
