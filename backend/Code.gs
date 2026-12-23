/**
 * KADAI - Apps Script web app
 *
 * GET  ?tab=shops|products          public catalogue (secret columns removed)
 * GET  ?action=orders&t=TOKEN       one shop's orders (token identifies the shop)
 * POST {action:'order', order:{...}}         save a new order
 * POST {action:'done', t:TOKEN, order_id:ID} mark one order done
 *
 * Deploy: Deploy > New deployment > Web app
 *         Execute as: Me   -   Who has access: Anyone
 */

var SHEET_ID = '1dhmJwVJYrHqBWl8Dtw5d41bkUX2ShaciVKRwLhc0B0w';
var TABS = ['shops', 'products'];
var ORDERS = 'orders';
var SITE = 'https://kannan9025156687.github.io/kadai/';
var SECRET_COLS = ['token', 'orders_link'];

function doGet(e) {
  var p = (e && e.parameter) || {};
  var out;
  try {
    if (p.action === 'orders') {
      out = listOrders_(String(p.t || ''));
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
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (body.action === 'order') out = saveOrder_(body.order || {});
    else if (body.action === 'done') out = markDone_(String(body.t || ''), String(body.order_id || ''));
    else out = { ok: false, error: 'unknown action' };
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

/* ---------- reads ---------- */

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

function listOrders_(t) {
  var shop = shopByToken_(t);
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
      status: String(r.status || 'new'),
      done_at: String(r.done_at || '')
    };
  }).sort(function (a, b) { return a.at < b.at ? 1 : a.at > b.at ? -1 : 0; });
  return {
    ok: true,
    shop: { slug: slug, name: String(shop.name || ''), town: String(shop.town || '') },
    orders: list
  };
}

/* ---------- writes ---------- */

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
      id,
      String(o.shop || ''),
      String(o.name || ''),
      String(o.phone || ''),
      String(o.address || ''),
      String(o.note || ''),
      items,
      Number(o.total || 0),
      now_(),
      'new',
      ''
    ]);
    return { ok: true, order_id: id };
  } finally {
    lock.releaseLock();
  }
}

function markDone_(t, id) {
  var shop = shopByToken_(t);
  if (!shop) return { ok: false, error: 'bad token' };
  if (!id) return { ok: false, error: 'no order' };
  var sh = sheet_(ORDERS);
  var values = sh.getDataRange().getValues();
  var head = header_(values);
  var iId = head.indexOf('order_id');
  var iShop = head.indexOf('shop');
  var iStatus = head.indexOf('status');
  var iDone = head.indexOf('done_at');
  if (iId < 0 || iShop < 0 || iStatus < 0) return { ok: false, error: 'orders tab layout' };
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    for (var i = 1; i < values.length; i++) {
      if (String(values[i][iId]) === id && String(values[i][iShop]) === String(shop.slug || '')) {
        sh.getRange(i + 1, iStatus + 1).setValue('done');
        if (iDone >= 0) sh.getRange(i + 1, iDone + 1).setValue(now_());
        return { ok: true };
      }
    }
    return { ok: false, error: 'not found' };
  } finally {
    lock.releaseLock();
  }
}

/* ---------- helpers ---------- */

function shopByToken_(t) {
  t = String(t || '').trim();
  if (t.length < 24) return null;
  var rows = readTab_('shops');
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].token || '').trim() === t) return rows[i];
  }
  return null;
}

// Every shop needs its own secret token. A row without one gets one the
// first time the site reads the shops tab, so adding a shop stays a
// single row in the Sheet.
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
