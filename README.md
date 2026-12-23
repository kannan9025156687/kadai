# KADAI — ஒரே இணையம், பல கடைகள்

One static site that serves **many shops**. Every shop gets its own link and its own QR
code, and all of a shop's content — name, tagline, town, WhatsApp number, delivery line,
hours and the whole menu — comes from rows in **one Google Sheet**. Adding a shop means
adding rows in the Sheet. The site is never redeployed.

Live: <https://kannan9025156687.github.io/kadai/>

## How a customer uses it

1. Opens the shop's link or scans its QR.
2. Adds items to the cart (quantity, running total).
3. Taps **Order Now** → WhatsApp opens with the order already written out, addressed to
   that shop's number. The customer presses Send.
4. No online payment anywhere. The customer pays the shop on delivery.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The shop directory (all shops from the Sheet) |
| `shop.html` | One shop: `shop.html?shop=<slug>` |
| `config.js` | The only file to edit: Sheet ID and Apps Script URL |
| `assets/` | CSS, data layer, page scripts |
| `backend/Code.gs` | The Apps Script web app that turns the Sheet into JSON |
| `qr/<slug>.png` | Printable QR card for that shop |
| `qr/<slug>-qr.png` | Just the QR image |

## The Google Sheet

Spreadsheet: **Kadai Shops**
<https://docs.google.com/spreadsheets/d/1dhmJwVJYrHqBWl8Dtw5d41bkUX2ShaciVKRwLhc0B0w/edit>

### Tab `shops` — one row per shop

| column | meaning |
| --- | --- |
| `slug` | short name used in the link, lowercase, hyphens only (e.g. `arul-jothi`) |
| `name` | shop name as it appears on the page |
| `name_en` | English name, shown small under the name |
| `tagline` | one line under the name |
| `tagline_en` | English tagline (not shown yet, kept for later) |
| `town` | town name |
| `whatsapp` | order number; 10 digits is fine, the page adds 91 |
| `theme` | `saffron`, `forest`, `indigo` or `maroon` — the shop's colours |
| `delivery` | delivery line (time, radius) |
| `hours` | opening hours |
| `open` | `YES` or `NO` — `NO` shows a closed notice and stops orders |
| `area` | landmark / area shown in the shop header |
| `note` | small line above the Order button (e.g. cash on delivery) |
| `logo` | optional logo image URL — shown as the shop's badge instead of its first letter |
| `cover` | optional **banner image URL** — becomes the shop's header photo (and the photo on its card) |

### Tab `products` — one row per item

| column | meaning |
| --- | --- |
| `shop` | the shop's `slug` — this is what links the item to the shop |
| `id` | short code, unique inside that shop (e.g. `idly`) |
| `category` | menu section heading |
| `name` | item name |
| `name_en` | English name, shown small |
| `desc` | one or two lines of description |
| `price` | number, no ₹ symbol |
| `unit` | portion, e.g. `4 எண்ணம்`, `1 தட்டு` |
| `emoji` | picture until a real photo exists |
| `image` | optional photo URL — when filled, it replaces the emoji |
| `available` | `YES` or `NO` |

## Banner and logo

Each shop carries its own look through three fields, set per shop and only for that shop:

- `cover` — the banner photo. A wide photo works best (1200×800 or bigger, landscape). It is
  the shop's own photo; the site does not design one for them. Put a public image URL here
  (GitHub, their website, Google Drive "anyone with link", any image host).
- `logo` — the shop's logo image URL. Without it the page shows the first letter of the name
  in the shop's colour.
- `theme` — `saffron`, `forest`, `indigo`, `maroon`. Drives the whole colour scheme.

With no banner the header falls back to the shop's own colour gradient, so a shop never
looks empty or broken while the shopkeeper is still sending their photo.

The sample banner on `arul-jothi` is one of Kannan's own food photos, used as a placeholder
until that shop supplies its real photo.

## Adding a third shop

Two steps, no code:

1. In the **shops** tab add one row, e.g.

   ```
   madurai-mess | மதுரை மெஸ் | Madurai Mess | சுடச்சுட வீட்டு உணவு | Home style meals | மதுரை | 919025156687 | indigo | 30 நிமிடத்தில் · 4 கி.மீ வரை | காலை 11:00 – இரவு 10:00 | YES | தல்லாக்குளம், மதுரை | பணம் டெலிவரியில் மட்டும் | |
   ```

2. In the **products** tab add that shop's items with `madurai-mess` in the `shop` column.

The shop appears on the home page immediately, at
`shop.html?shop=madurai-mess`. Make its QR at `qr.html` (or with the generator script).

## Backend

`backend/Code.gs` is deployed as an Apps Script web app (Execute as: me, Who has access:
Anyone). `config.js` holds its `/exec` URL. If `API_URL` is empty the site reads the Sheet
directly through Google's public JSON endpoint, which needs the Sheet to be shared as
"anyone with the link — viewer".

## Orders (phase 2)

Every order a customer places is written to the **orders** tab as well as opening
WhatsApp. If the write fails the customer still gets WhatsApp - the save never blocks
an order.

| column | meaning |
| --- | --- |
| `order_id` | the id the customer sees, e.g. `AJ-261223-K7M4` |
| `shop` | the shop's slug |
| `name`, `phone`, `address`, `note` | what the customer typed |
| `items` | `2 x Idly (4 nos) = Rs 60 | 1 x Dosai = Rs 50` |
| `total` | order total |
| `created_at` | `2026-12-23 10:28 IST` |
| `status` | `draft` -> `arrived` -> `done` |
| `arrived_at` | when the shop confirmed the WhatsApp message |
| `done_at` | when the shop tapped done |

**A saved row is not a delivered order.** The row is written the moment the customer
taps Order, but the order only reaches the shop if the customer then presses Send in
WhatsApp. So the row starts as `draft`, the shop's list says plainly in Tamil that it
came from the website and to check WhatsApp before cooking, and only the shopkeeper can
move it to `arrived` (real message seen) and then `done`.

### Each shop's private order list

Every shop has its own link, no password: `orders.html?t=<token>`. The token is a 40
character random string in the `token` column of the **shops** tab, and the ready-made
link sits next to it in `orders_link`. That link opens only that shop's orders, shows
customer names and numbers on the page (never in the URL), and is marked `noindex` plus
blocked in `robots.txt`.

- A token only ever resolves to one shop; there is no endpoint that returns every shop's
  orders, and the public `tab=shops` response has `token` and `orders_link` removed.
- Adding a shop needs no extra work: the first time the site reads the shops tab, an
  empty `token`/`orders_link` pair is filled in automatically.
- Treat the link like a key. Anyone who has it can see and close that shop's orders.
- A per-shop password can sit on top without a rebuild: every orders call already goes
  through one `auth_()` in the script and already sends an optional `p` from the page.
  Adding `password_hash` to the shops tab and comparing it in `auth_()` is the whole job.

Not built yet: logins, online payments, shop self-signup, editing the menu from the order
page, and printing.
