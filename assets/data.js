/* ============================================================
   KADAI — data layer
   Reads the shop list and each shop's menu from the Google Sheet,
   either through the Apps Script web app (preferred) or straight
   from the Sheet (fallback). Both paths return rows keyed by the
   lowercase column names of the tab's header row, so everything
   below maps the same way.
   ============================================================ */
(function () {
  var CFG = window.APP_CONFIG || {};
  var cache = {};
  var seq = 0;

  function str(v) {
    if (v === null || v === undefined) return "";
    return String(v).trim();
  }
  function digits(v) { return str(v).replace(/[^\d]/g, ""); }
  function num(v) {
    var n = parseFloat(String(v === null || v === undefined ? "" : v).replace(/[^\d.\-]/g, ""));
    return isFinite(n) ? n : 0;
  }
  function isOff(v) { return /^(no|n|false|0|closed|off|மூடல்|இல்லை)$/i.test(str(v)); }

  /* ---------- transport ---------- */

  // JSONP keeps us free of CORS trouble on both backends.
  function jsonp(url, paramName) {
    return new Promise(function (resolve, reject) {
      var name = "__kadai" + (++seq);
      var el = document.createElement("script");
      var timer = setTimeout(function () { done(); reject(new Error("timeout")); }, 15000);
      function done() {
        clearTimeout(timer);
        try { delete window[name]; } catch (e) { window[name] = undefined; }
        if (el.parentNode) el.parentNode.removeChild(el);
      }
      window[name] = function (data) { done(); resolve(data); };
      el.onerror = function () { done(); reject(new Error("network")); };
      el.src = url + (url.indexOf("?") < 0 ? "?" : "&") + (paramName || "callback") + "=" + name;
      document.head.appendChild(el);
    });
  }

  function viaAppsScript(params) {
    var q = Object.keys(params).map(function (k) {
      return encodeURIComponent(k) + "=" + encodeURIComponent(params[k]);
    }).join("&");
    return jsonp(CFG.API_URL + "?" + q).then(function (res) {
      if (!res || res.ok === false) throw new Error((res && res.error) || "api");
      return res;
    });
  }

  // Google's gviz endpoint speaks JSONP too; it hands us the whole
  // table including the header row's labels.
  function viaSheet(tab) {
    var url = "https://docs.google.com/spreadsheets/d/" + CFG.SHEET_ID +
      "/gviz/tq?sheet=" + encodeURIComponent(tab) + "&tqx=out:json;responseHandler=__kadaigviz";
    window.__kadaigviz = null;
    return new Promise(function (resolve, reject) {
      var el = document.createElement("script");
      var timer = setTimeout(function () { done(); reject(new Error("timeout")); }, 15000);
      var settled = false;
      function done() { clearTimeout(timer); if (el.parentNode) el.parentNode.removeChild(el); }
      window.google = window.google || {};
      window.google.visualization = window.google.visualization || {};
      window.google.visualization.Query = window.google.visualization.Query || {};
      window.google.visualization.Query.setResponse = function (payload) { finish(payload); };
      window.__kadaigviz = function (payload) { finish(payload); };
      function finish(payload) {
        if (settled) return;
        settled = true; done();
        try { resolve(tableRows(payload.table)); } catch (e) { reject(e); }
      }
      el.onerror = function () { if (settled) return; settled = true; done(); reject(new Error("network")); };
      el.src = url;
      document.head.appendChild(el);
    });
  }

  function tableRows(table) {
    var labels = (table.cols || []).map(function (c) {
      return str(c.label || c.id || "").toLowerCase().replace(/\s+/g, "_");
    });
    return (table.rows || []).map(function (row) {
      var o = {};
      (row.c || []).forEach(function (cell, i) {
        if (!labels[i]) return;
        if (!cell) { o[labels[i]] = ""; return; }
        o[labels[i]] = cell.v !== null && cell.v !== undefined ? cell.v : (cell.f || "");
      });
      return o;
    });
  }

  function apiQuery(params) {
    return Object.keys(params).map(function (k) {
      return encodeURIComponent(k) + "=" + encodeURIComponent(params[k]);
    }).join("&");
  }

  // GET against the web app; falls back to JSONP if fetch is blocked.
  function api(params) {
    var url = CFG.API_URL + "?" + apiQuery(params);
    return fetch(url, { cache: "no-store" }).then(function (r) { return r.json(); })
      .catch(function () { return jsonp(url); });
  }

  // POST against the web app (text/plain keeps it a simple request, no preflight).
  function post(payload) {
    return fetch(CFG.API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      body: JSON.stringify(payload)
    }).then(function (r) { return r.json(); });
  }

  function readTab(tab) {
    return CFG.API_URL ? viaAppsScript({ tab: tab }).then(function (r) { return r.rows; })
                       : viaSheet(tab);
  }

  /* ---------- mapping ---------- */

  function toShop(r) {
    return {
      slug: str(r.slug),
      name: str(r.name) || str(r.name_en),
      nameEn: str(r.name_en),
      tagline: str(r.tagline),
      taglineEn: str(r.tagline_en),
      town: str(r.town),
      whatsapp: digits(r.whatsapp),
      theme: str(r.theme).toLowerCase() || "saffron",
      delivery: str(r.delivery),
      hours: str(r.hours),
      open: !isOff(r.open),
      area: str(r.area),
      note: str(r.note),
      logo: str(r.logo),
      cover: str(r.cover)
    };
  }

  function toProduct(r) {
    return {
      id: str(r.id),
      shop: str(r.shop),
      category: str(r.category) || "மெனு",
      name: str(r.name) || str(r.name_en),
      nameEn: str(r.name_en),
      desc: str(r.desc),
      price: num(r.price),
      unit: str(r.unit),
      emoji: str(r.emoji),
      image: str(r.image),
      available: !isOff(r.available)
    };
  }

  function nonEmpty(rows) {
    return rows.filter(function (r) { return str(r.slug) || str(r.id); });
  }

  /* ---------- public ---------- */

  function getShops() {
    if (cache.shops) return Promise.resolve(cache.shops);
    return readTab("shops").then(function (rows) {
      var shops = nonEmpty(rows).map(toShop).filter(function (s) { return s.slug; });
      return readTab("products").then(function (prows) {
        var counts = {};
        prows.map(toProduct).forEach(function (p) { counts[p.shop] = (counts[p.shop] || 0) + 1; });
        shops.forEach(function (s) { s.count = counts[s.slug] || 0; });
        cache.shops = shops;
        return shops;
      });
    });
  }

  function getShop(slug) {
    if (cache["shop:" + slug]) return Promise.resolve(cache["shop:" + slug]);
    return Promise.all([getShops(), readTab("products")]).then(function (out) {
      var shop = out[0].filter(function (s) { return s.slug === slug; })[0];
      if (!shop) throw new Error("notfound");
      var items = out[1].map(toProduct).filter(function (p) { return p.shop === slug; });
      var groups = [], index = {};
      items.forEach(function (p) {
        if (!index[p.category]) { index[p.category] = { name: p.category, items: [] }; groups.push(index[p.category]); }
        index[p.category].items.push(p);
      });
      var data = { shop: shop, products: items, groups: groups };
      cache["shop:" + slug] = data;
      return data;
    });
  }

  function money(n) {
    var v = Math.round(n * 100) / 100;
    return "₹" + v.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  }

  // +91 90251 56687 style, for display only
  function prettyPhone(d) {
    if (d.length === 12 && d.indexOf("91") === 0) {
      var r = d.slice(2);
      return "+91 " + r.slice(0, 5) + " " + r.slice(5);
    }
    return d;
  }

  // wa.me needs country code, no plus, no zeros.
  function waNumber(d) {
    var n = d.replace(/\D/g, "");
    if (n.length === 11 && n.charAt(0) === "0") n = n.slice(1);
    if (n.length === 10) n = "91" + n;
    return n;
  }

  window.Kadai = {
    getShops: getShops,
    getShop: getShop,
    money: money,
    prettyPhone: prettyPhone,
    waNumber: waNumber,
    api: api,
    post: post,
    apiUrl: CFG.API_URL
  };
})();
