/**
 * KADAI — Apps Script web app
 * Reads the "shops" and "products" tabs of one Google Sheet and returns
 * them as JSON (or JSONP when ?callback= is given) so the static site can
 * show every shop without being redeployed.
 *
 * Deploy: Deploy → New deployment → Web app
 *         Execute as: Me   ·   Who has access: Anyone
 * Then paste the /exec URL into config.js as API_URL.
 */

var SHEET_ID = '1dhmJwVJYrHqBWl8Dtw5d41bkUX2ShaciVKRwLhc0B0w';
var TABS = ['shops', 'products'];

function doGet(e) {
  var p = (e && e.parameter) || {};
  var out;
  try {
    var tab = p.tab ? String(p.tab).toLowerCase() : '';
    if (TABS.indexOf(tab) < 0) throw new Error('unknown tab');
    out = { ok: true, tab: tab, rows: readTab_(tab) };
  } catch (err) {
    out = { ok: false, error: String(err && err.message ? err.message : err) };
  }
  var json = JSON.stringify(out);
  var cb = p.callback ? String(p.callback).replace(/[^\w.$]/g, '') : '';
  if (cb) {
    return ContentService.createTextOutput(cb + '(' + json + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json)
    .setMimeType(ContentService.MimeType.JSON);
}

function readTab_(name) {
  var ss = SpreadsheetApp.openById(SHEET_ID);
  var sh = ss.getSheetByName(name);
  if (!sh) throw new Error('no tab named ' + name);
  var values = sh.getDataRange().getValues();
  if (!values.length) return [];

  var head = values[0].map(function (h) {
    return String(h).trim().toLowerCase().replace(/\s+/g, '_');
  });

  var rows = [];
  for (var i = 1; i < values.length; i++) {
    var r = values[i], o = {}, has = false;
    for (var j = 0; j < head.length; j++) {
      if (!head[j]) continue;
      var v = r[j];
      if (v instanceof Date) v = Utilities.formatDate(v, 'Asia/Kolkata', 'yyyy-MM-dd');
      o[head[j]] = v;
      if (String(v).trim() !== '') has = true;
    }
    if (has) rows.push(o);
  }
  return rows;
}
