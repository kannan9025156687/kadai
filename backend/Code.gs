/**
 * KADAI - Apps Script web app
 *
 * Public
 *   GET  ?tab=shops|products                      catalogue (secret columns removed)
 *   GET  ?action=orders&t=TOKEN                   one shop's orders
 *   POST {action:'order', order:{...}}            save a draft order
 *   POST {action:'lead', lead:{...}}              shopkeeper lead from the marketing page
 *   POST {action:'status', t, order_id, status}   draft -> arrived -> done
 *
 * Owner (every call carries the admin key "k")
 *   GET  ?action=adminShops&k=KEY                 shops with tokens + products
 *   POST {action:'saveShop', k, shop:{...}}       create or update a shop
 *   POST {action:'deleteShop', k, slug}           remove a shop and its products
 *   POST {action:'saveProduct', k, product:{...}} create or update an item
 *   POST {action:'deleteProduct', k, shop, id}    remove an item
 *   POST {action:'upload', k, slug, kind, data}   save a banner/logo image to Drive
 *
 * Deploy: Deploy > New deployment > Web app
 *         Execute as: Me   -   Who has access: Anyone
 */

var SHEET_ID = '1dhmJwVJYrHqBWl8Dtw5d41bkUX2ShaciVKRwLhc0B0w';
var TABS = ['shops', 'products'];
var ORDERS = 'orders';
var SETTINGS = 'settings';
var LEADS = 'leads';
var SITE = 'https://kannan9025156687.github.io/kadai/';
var SECRET_COLS = ['token', 'orders_link', 'password_hash'];

function doGet(e) {
  var p = (e && e.parameter) || {};
  var out;
  try {
    if (p.action === 'orders') {
      out = listOrders_(String(p.t || ''), String(p.p || ''));
    } else if (p.action === 'adminShops') {
      out = isAdmin_(p.k) ? adminShops_() : { ok: false, error: 'bad key' };
    } else {
      var tab = p.tab ? String(p.tab).toLowerCase() : '';
      if (TABS.indexOf(tab) < 0) throw new Error('unknown tab');
      out = { ok: true, tab: tab, rows: readTab_(tab) };
      if (tab === 'shops') out.rows = strip_(out.rows);
    }
  } catch (err) {
    out = { ok: false, error: String(err && err.message ? err.message : err) };
  }
  return reply_(out, p.callback);
}

function doPost(e) {
  var out;
  try {
    var b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (b.action === 'order') {
      out = saveOrder_(b.order || {});
    } else if (b.action === 'lead') {
      out = saveLead_(b.lead || {});
    } else if (b.action === 'status') {
      out = setStatus_(String(b.t || ''), String(b.p || ''), String(b.order_id || ''), String(b.status || ''));
    } else if (!isAdmin_(b.k)) {
      out = { ok: false, error: 'bad key' };
    } else if (b.action === 'saveShop') {
      out = saveShop_(b.shop || {});
    } else if (b.action === 'deleteShop') {
      out = deleteShop_(String(b.slug || ''));
    } else if (b.action === 'saveProduct') {
      out = saveProduct_(b.product || {});
    } else if (b.action === 'deleteProduct') {
      out = deleteProduct_(String(b.product_shop || b.shop || ''), String(b.id || ''));
    } else if (b.action === 'upload') {
      out = { ok: true, url: saveImage_(String(b.data || ''), String(b.slug || 'shop'), String(b.kind || 'banner')) };
    } else {
      out = { ok: false, error: 'unknown action' };
    }
  } catch (err) {
    out = { ok: false, error: String(err && err.message ? err.message : err) };
  }
  return reply_(out, '');
}

function reply_(obj, cb) {
  var json = JSON.stringify(obj);
  cb = cb ? String(cb).replace(/[^\w.$]/g, '') : '';
  if (cb) {
    return ContentService.createTextOutput(cb + '(' + json + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json)
    .setMimeType(ContentService.MimeType.JSON);
}

/* ---------- public reads ---------- */

function readTab_(name) {
  var sh = sheet_(name);
  var values = sh.getDataRange().getValues();
  if (!values.length) return [];
  var head = header_(values);
  if (name === 'shops') ensureTokens_(sh, head, values);
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    var r = values[i], o = {}, has = false;
    for (var j = 0; j < head.length; j++) {
      if (!head[j]) continue;
      var v = r[j];
      if (v instanceof Date) v = Utilities.formatDate(v, 'Asia/Kolkata', 'yyyy-MM-dd HH:mm');
      o[head[j]] = v;
      if (String(v).trim() !== '') has = true;
    }
    if (has) rows.push(o);
  }
  return rows;
}

function strip_(rows) {
  return rows.map(function (r) {
    var o = {};
    for (var k in r) if (SECRET_COLS.indexOf(k) < 0) o[k] = r[k];
    return o;
  });
}

function listOrders_(t, p) {
  var shop = auth_(t, p);
  if (!shop) return { ok: false, error: 'bad token' };
  var slug = String(shop.slug || '');
  var list = readTab_(ORDERS).filter(function (r) {
    return String(r.shop || '') === slug;
  }).map(function (r) {
    return {
      id: String(r.order_id || ''),
      name: String(r.name || ''),
      phone: String(r.phone || ''),
      address: String(r.address || ''),
      note: String(r.note || ''),
      items: String(r.items || ''),
      total: Number(r.total || 0),
      at: String(r.created_at || ''),
      status: String(r.status || 'draft'),
      arrived_at: String(r.arrived_at || ''),
      done_at: String(r.done_at || '')
    };
  }).sort(function (a, b) { return a.at < b.at ? 1 : a.at > b.at ? -1 : 0; });
  return {
    ok: true,
    shop: { slug: slug, name: String(shop.name || ''), town: String(shop.town || '') },
    orders: list
  };
}

/* ---------- owner reads ---------- */

function adminShops_() {
  var shops = readTab_('shops');
  var products = readTab_('products');
  shops.forEach(function (s) {
    s.products = products.filter(function (p) { return String(p.shop || '') === String(s.slug || ''); });
    s.customer_link = SITE + 'shop.html?shop=' + encodeURIComponent(String(s.slug || ''));
  });
  return { ok: true, shops: shops };
}

/* ---------- order writes ---------- */

function saveOrder_(o) {
  var id = String(o.order_id || '').trim();
  if (!id) return { ok: false, error: 'no order id' };
  var sh = sheet_(ORDERS);
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var values = sh.getDataRange().getValues();
    var head = header_(values);
    var iId = head.indexOf('order_id');
    for (var i = 1; i < values.length; i++) {
      if (iId >= 0 && String(values[i][iId]) === id) return { ok: true, duplicate: true };
    }
    var items = (o.items || []).map(function (it) {
      var unit = it.unit ? ' (' + it.unit + ')' : '';
      return it.qty + ' x ' + it.name + unit + ' = Rs ' + (Number(it.price || 0) * Number(it.qty || 0));
    }).join(' | ');
    sh.appendRow([
      id, String(o.shop || ''), String(o.name || ''), String(o.phone || ''),
      String(o.address || ''), String(o.note || ''), items, Number(o.total || 0),
      now_(), 'draft', '', ''
    ]);
    return { ok: true, order_id: id };
  } finally {
    lock.releaseLock();
  }
}

function setStatus_(t, p, id, target) {
  var shop = auth_(t, p);
  if (!shop) return { ok: false, error: 'bad token' };
  if (!id) return { ok: false, error: 'no order' };
  if (target !== 'arrived' && target !== 'done') return { ok: false, error: 'bad status' };
  var sh = sheet_(ORDERS);
  var values = sh.getDataRange().getValues();
  var head = header_(values);
  var iId = head.indexOf('order_id');
  var iShop = head.indexOf('shop');
  var iStatus = head.indexOf('status');
  var iArrived = head.indexOf('arrived_at');
  var iDone = head.indexOf('done_at');
  if (iId < 0 || iShop < 0 || iStatus < 0) return { ok: false, error: 'orders tab layout' };
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    for (var i = 1; i < values.length; i++) {
      if (String(values[i][iId]) === id && String(values[i][iShop]) === String(shop.slug || '')) {
        sh.getRange(i + 1, iStatus + 1).setValue(target);
        if (target === 'arrived' && iArrived >= 0) sh.getRange(i + 1, iArrived + 1).setValue(now_());
        if (target === 'done' && iDone >= 0) sh.getRange(i + 1, iDone + 1).setValue(now_());
        return { ok: true, status: target };
      }
    }
    return { ok: false, error: 'not found' };
  } finally {
    lock.releaseLock();
  }
}

/* ---------- leads (public: the marketing page form) ---------- */

function saveLead_(l) {
  var shop = cut_(l.shop, 80);
  var owner = cut_(l.owner, 60);
  var town = cut_(l.town, 60);
  var phone = String(l.phone || '').replace(/[^0-9]/g, '');
  if (shop.length < 2) return { ok: false, error: 'no shop name' };
  if (owner.length < 2) return { ok: false, error: 'no owner name' };
  if (town.length < 2) return { ok: false, error: 'no town' };
  if (phone.length === 12 && phone.indexOf('91') === 0) phone = phone.slice(2);
  if (phone.length !== 10) return { ok: false, error: 'bad phone' };

  var sh = leadsSheet_();
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var values = sh.getDataRange().getValues();
    var head = header_(values);
    var iPad = head.indexOf('phone');
    var iAt = head.indexOf('created_at');
    var nowWall = wallNow_();
    for (var i = values.length - 1; i >= 1; i--) {
      if (iPad >= 0 && String(values[i][iPad]).replace(/[^0-9]/g, '').slice(-10) === phone) {
        var when = ts_(values[i][iAt]);
        if (when && (nowWall - when) < 10 * 60 * 1000) return { ok: true, duplicate: true };
      }
    }
    var row = {
      created_at: now_(),
      shop_name: shop,
      owner_name: owner,
      phone: phone,
      town: town,
      source: 'website',
      status: 'new'
    };
    sh.appendRow(row_(head, row));
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function leadsSheet_() {
  var ss = SpreadsheetApp.openById(SHEET_ID);
  var sh = ss.getSheetByName(LEADS);
  if (sh) return sh;
  sh = ss.insertSheet(LEADS);
  sh.appendRow(['created_at', 'shop_name', 'owner_name', 'phone', 'town', 'source', 'status']);
  return sh;
}

// "2026-12-23 14:11 IST" (and older Date cells) as IST wall-clock milliseconds.
function ts_(v) {
  if (v instanceof Date) return v.getTime() + 19800000;
  var m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (!m) return 0;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
}

function wallNow_() {
  return Date.now() + 19800000;
}

function cut_(s, n) {
  return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);
}

/* ---------- shop + product writes ---------- */

function saveShop_(s) {
  var sh = sheet_('shops');
  var values = sh.getDataRange().getValues();
  var head = header_(values);
  var iSlug = head.indexOf('slug');
  var clean = plain_(s);
  var slug = slugify_(clean.slug || clean.name_en || clean.name);
  if (!slug) slug = 'shop-' + newToken_().slice(0, 6);

  var rowIdx = -1;
  for (var i = 1; i < values.length; i++) {
    if (iSlug >= 0 && String(values[i][iSlug]) === slug) { rowIdx = i; break; }
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var token, link;
    if (rowIdx > 0) {
      var cur = {};
      for (var j = 0; j < head.length; j++) cur[head[j]] = values[rowIdx][j];
      token = String(cur.token || '').trim() || newToken_();
      link = String(cur.orders_link || '').trim() || (SITE + 'orders.html?t=' + token);
      var merged = {};
      for (var k in cur) merged[k] = cur[k];
      for (var k2 in clean) merged[k2] = clean[k2];
      merged.slug = slug; merged.token = token; merged.orders_link = link;
      sh.getRange(rowIdx + 1, 1, 1, head.length).setValues([row_(head, merged)]);
    } else {
      token = newToken_();
      link = SITE + 'orders.html?t=' + token;
      var o = plain_(s);
      o.slug = slug; o.token = token; o.orders_link = link;
      if (!String(o.open || '').trim()) o.open = 'YES';
      sh.appendRow(row_(head, o));
    }
    return {
      ok: true,
      shop: {
        slug: slug,
        name: String(s.name || ''),
        token: token,
        orders_link: link,
        customer_link: SITE + 'shop.html?shop=' + encodeURIComponent(slug)
      }
    };
  } finally {
    lock.releaseLock();
  }
}

function deleteShop_(slug) {
  if (!slug) return { ok: false, error: 'no slug' };
  var shops = sheet_('shops');
  var sv = shops.getDataRange().getValues();
  var shHead = header_(sv);
  var iSlug = shHead.indexOf('slug');
  var removed = 0;
  for (var i = sv.length - 1; i >= 1; i--) {
    if (String(sv[i][iSlug]) === slug) { shops.deleteRow(i + 1); removed++; }
  }
  var prods = sheet_('products');
  var pv = prods.getDataRange().getValues();
  var pHead = header_(pv);
  var iShop = pHead.indexOf('shop');
  for (var j = pv.length - 1; j >= 1; j--) {
    if (String(pv[j][iShop]) === slug) prods.deleteRow(j + 1);
  }
  return removed ? { ok: true } : { ok: false, error: 'not found' };
}

function saveProduct_(p) {
  var sh = sheet_('products');
  var values = sh.getDataRange().getValues();
  var head = header_(values);
  var iShop = head.indexOf('shop');
  var iId = head.indexOf('id');
  var clean = plain_(p);
  var shop = String(clean.shop || '').trim();
  if (!shop) return { ok: false, error: 'no shop' };
  var id = String(clean.id || '').trim() || slugify_(clean.name_en || clean.name);
  if (!id) id = 'p' + newToken_().slice(0, 6);

  var rowIdx = -1;
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][iShop]) === shop && String(values[i][iId]) === id) { rowIdx = i; break; }
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (rowIdx > 0) {
      var cur = {};
      for (var j = 0; j < head.length; j++) cur[head[j]] = values[rowIdx][j];
      for (var k in clean) cur[k] = clean[k];
      cur.shop = shop; cur.id = id;
      sh.getRange(rowIdx + 1, 1, 1, head.length).setValues([row_(head, cur)]);
    } else {
      var o = plain_(p);
      o.shop = shop; o.id = id;
      if (!String(o.available || '').trim()) o.available = 'YES';
      sh.appendRow(row_(head, o));
    }
    return { ok: true, id: id };
  } finally {
    lock.releaseLock();
  }
}

function deleteProduct_(shop, id) {
  if (!shop || !id) return { ok: false, error: 'no product' };
  var sh = sheet_('products');
  var values = sh.getDataRange().getValues();
  var head = header_(values);
  var iShop = head.indexOf('shop');
  var iId = head.indexOf('id');
  for (var i = values.length - 1; i >= 1; i--) {
    if (String(values[i][iShop]) === shop && String(values[i][iId]) === id) {
      sh.deleteRow(i + 1);
      return { ok: true };
    }
  }
  return { ok: false, error: 'not found' };
}

/* ---------- images ---------- */

function saveImage_(dataUrl, slug, kind) {
  var m = String(dataUrl || '').match(/^data:(image\/[a-z0-9+.-]+);base64,(.+)$/i);
  if (!m) throw new Error('bad image');
  var bytes = Utilities.base64Decode(m[2]);
  var name = slug + '-' + kind + '-' + Date.now() + '.jpg';
  var blob = Utilities.newBlob(bytes, m[1], name);
  var file = folder_().createFile(blob);
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) {}
  return 'https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w1600';
}

function folder_() {
  var it = DriveApp.getFoldersByName('KADAI images');
  return it.hasNext() ? it.next() : DriveApp.createFolder('KADAI images');
}

/* ---------- auth ---------- */

function isAdmin_(k) {
  var want = String(settings_().admin_key || '').trim();
  return !!want && String(k || '').trim() === want;
}

function settings_() {
  var out = {};
  try {
    var sh = sheet_(SETTINGS);
    var v = sh.getDataRange().getValues();
    for (var i = 0; i < v.length; i++) {
      var key = String(v[i][0] || '').trim();
      if (key) out[key] = v[i][1];
    }
  } catch (e) {}
  return out;
}

// Every orders call comes through here. Today the token alone identifies the
// shop; a per-shop password later means reading shops.password_hash and
// comparing it here, with the page sending the same "p" it already sends.
function auth_(t, p) {
  var shop = shopByToken_(t);
  if (!shop) return null;
  var hash = String(shop.password_hash || '').trim();
  if (hash && String(p || '') !== hash) return null;
  return shop;
}

function shopByToken_(t) {
  t = String(t || '').trim();
  if (t.length < 24) return null;
  var rows = readTab_('shops');
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].token || '').trim() === t) return rows[i];
  }
  return null;
}

/* ---------- helpers ---------- */

function plain_(obj) {
  var o = {};
  for (var k in obj) {
    if (SECRET_COLS.indexOf(k) >= 0) continue;
    o[k] = obj[k] === null || obj[k] === undefined ? '' : obj[k];
  }
  return o;
}

function row_(head, obj) {
  return head.map(function (h) {
    var v = obj[h];
    return v === null || v === undefined ? '' : v;
  });
}

function slugify_(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

function ensureTokens_(sh, head, values) {
  var ti = head.indexOf('token');
  var li = head.indexOf('orders_link');
  if (ti < 0) return;
  var writes = [];
  for (var i = 1; i < values.length; i++) {
    if (!String(values[i][0] || '').trim()) continue;
    if (String(values[i][ti] || '').trim()) continue;
    var t = newToken_();
    writes.push([i + 1, ti + 1, t]);
    if (li >= 0 && !String(values[i][li] || '').trim()) {
      writes.push([i + 1, li + 1, SITE + 'orders.html?t=' + t]);
    }
  }
  for (var w = 0; w < writes.length; w++) {
    sh.getRange(writes[w][0], writes[w][1]).setValue(writes[w][2]);
  }
}

function newToken_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}

function header_(values) {
  return values[0].map(function (h) {
    return String(h).trim().toLowerCase().replace(/\s+/g, '_');
  });
}

function sheet_(name) {
  var ss = SpreadsheetApp.openById(SHEET_ID);
  var sh = ss.getSheetByName(name);
  if (!sh) throw new Error('no tab named ' + name);
  return sh;
}

function now_() {
  return Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd HH:mm') + ' IST';
}
