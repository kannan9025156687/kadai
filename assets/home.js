/* KADAI — home: the list of shops */
(function () {
  var list = document.getElementById("shops");
  var q = document.getElementById("q");
  var all = [];

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function initial(s) {
    var t = String(s || "").trim();
    return t ? t.charAt(0) : "க";
  }

  function card(s) {
    var bits = [];
    if (s.town) bits.push(esc(s.town));
    if (s.count) bits.push(s.count + " பொருட்கள்");
    return '<a class="scard" href="shop.html?shop=' + encodeURIComponent(s.slug) + '" data-theme="' + esc(s.theme) + '">' +
      '<div class="scard-band' + (s.cover ? ' has-cover" style="--cover-img:url(&quot;' + esc(s.cover) + '&quot;)' : '') + '"></div>' +
      '<div class="scard-mono">' +
        (s.logo ? '<img src="' + esc(s.logo) + '" alt="" style="width:100%;height:100%;object-fit:cover">' : esc(initial(s.name))) +
      "</div>" +
      '<div class="scard-body">' +
        '<h2 class="scard-name">' + esc(s.name) + "</h2>" +
        (s.tagline ? '<p class="scard-tag">' + esc(s.tagline) + "</p>" : "") +
        '<div class="scard-meta">' +
          (s.open
            ? '<span class="chip ok" style="padding:3px 9px;font-size:11px"><span class="live"></span>திறந்துள்ளது</span>'
            : '<span class="chip stop" style="padding:3px 9px;font-size:11px">மூடப்பட்டுள்ளது</span>') +
          (bits.length ? '<span class="dot"></span><span>' + bits.join('</span><span class="dot"></span><span>') + "</span>" : "") +
        "</div>" +
      "</div></a>";
  }

  function render() {
    var term = (q.value || "").trim().toLowerCase();
    var rows = all.filter(function (s) {
      if (!term) return true;
      return (s.name + " " + s.nameEn + " " + s.town + " " + s.slug).toLowerCase().indexOf(term) >= 0;
    });
    if (!rows.length) {
      list.innerHTML = '<p class="cart-empty">' + (all.length ? "இந்தப் பெயரில் கடை இல்லை." : "இன்னும் கடை சேர்க்கப்படவில்லை.") + "</p>";
      return;
    }
    list.innerHTML = rows.map(card).join("");
  }

  function skeletons() {
    var one = '<div class="scard"><div class="scard-band sk" style="border-radius:0"></div>' +
      '<div class="scard-body"><div class="sk sk-b" style="width:55%"></div><div class="sk sk-c"></div></div></div>';
    list.innerHTML = one + one;
  }

  skeletons();
  Kadai.getShops().then(function (shops) {
    all = shops;
    render();
  }).catch(function () {
    list.innerHTML = '<p class="cart-empty">கடை விவரங்கள் ஏற்ற முடியவில்லை. சிறிது நேரம் கழித்து மீண்டும் முயற்சிக்கவும்.</p>';
  });

  q.addEventListener("input", render);
})();
