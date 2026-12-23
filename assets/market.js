/* KADAI — marketing page: the shopkeeper lead form.
 * One job: send four fields to the Sheet, then say thank you in Tamil.
 * No account, no password, nothing else stored on the device.
 */
(function () {
  var form = document.getElementById("mkForm");
  var err = document.getElementById("mkErr");
  var btn = document.getElementById("mkSubmit");
  var thanks = document.getElementById("mkThanks");
  var thanksH = document.getElementById("mkThanksH");
  var demos = document.getElementById("mkDemos");
  var busy = false;

  function val(name) {
    var el = form.querySelector('[name="' + name + '"]');
    return el ? el.value.trim() : "";
  }
  function fail(msg, focus) {
    err.textContent = msg;
    err.classList.add("show");
    if (focus) {
      var el = form.querySelector('[name="' + focus + '"]');
      if (el) el.focus();
    }
  }
  function clearErr() {
    err.textContent = "";
    err.classList.remove("show");
  }
  function digits(s) {
    return String(s || "").replace(/[^0-9]/g, "");
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (busy) return;
    clearErr();

    var lead = {
      shop: val("shop"),
      owner: val("owner"),
      phone: val("phone"),
      town: val("town")
    };
    if (lead.shop.length < 2) return fail("கடையின் பெயரை எழுதுங்கள்.", "shop");
    if (lead.owner.length < 2) return fail("உங்கள் பெயரை எழுதுங்கள்.", "owner");
    var d = digits(lead.phone);
    if (d.length === 12 && d.indexOf("91") === 0) d = d.slice(2);
    if (d.length !== 10) return fail("10 இலக்க ஃபோன் எண்ணை எழுதுங்கள்.", "phone");
    if (lead.town.length < 2) return fail("ஊர் அல்லது பகுதியை எழுதுங்கள்.", "town");

    lead.phone = d;
    busy = true;
    btn.disabled = true;
    btn.textContent = "அனுப்புகிறோம்…";

    fetch(Kadai.apiUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      body: JSON.stringify({ action: "lead", lead: lead })
    }).then(function (r) { return r.json(); }).then(function (res) {
      if (!res || !res.ok) throw new Error((res && res.error) || "fail");
      form.hidden = true;
      thanksH.textContent = "நன்றி, " + lead.owner + "!";
      thanks.hidden = false;
      thanks.scrollIntoView({ block: "center", behavior: "smooth" });
    }).catch(function () {
      busy = false;
      btn.disabled = false;
      btn.textContent = "அனுப்புங்கள்";
      fail("அனுப்ப முடியவில்லை. இணையத்தைப் பார்த்து மீண்டும் முயற்சிக்கவும்.");
    });
  });

  /* Show the live demo shops with their real names and photos. */
  if (demos && window.Kadai && Kadai.getShops) {
    Kadai.getShops().then(function (shops) {
      var pick = (shops || []).filter(function (s) {
        return s.slug === "arul-jothi" || s.slug === "karaikudi-suvai";
      });
      if (pick.length < 1) return;
      demos.innerHTML = pick.map(function (s) {
        var cover = s.cover
          ? '<span class="mk-demo-band" style="--cover-img:url(&quot;' + s.cover + '&quot;)"></span>'
          : "";
        var bits = [s.town, (s.products || []).length ? (s.products || []).length + " பொருட்கள்" : ""]
          .filter(Boolean).join(" · ");
        return '<a class="mk-demo' + (cover ? "" : " plain") + '" href="shop.html?shop=' + encodeURIComponent(s.slug) + '">' +
          cover +
          '<span class="mk-demo-body' + (cover ? "" : " only") + '">' +
            "<b>" + s.name + "</b>" +
            "<small>" + bits + "</small>" +
            '<span class="mk-demo-go">கடையைப் பாருங்கள் →</span>' +
          "</span></a>";
      }).join("");
    }).catch(function () { /* the hard-coded demos above stay */ });
  }
})();
