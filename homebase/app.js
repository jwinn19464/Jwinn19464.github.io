/* ============================================================
   app.js  —  THE BRAIN
   ------------------------------------------------------------
   The whole app is this one loop:

       you tap something
         -> a function in ACTIONS changes the data (called S)
         -> save() writes S to the phone
         -> draw() repaints the screen from S

   So if the screen looks wrong, the data is wrong or the drawing is wrong.
   There is no third place to look.

   WHERE THINGS ARE
     1. Data         what gets remembered, and saving it
     2. Helpers      dates, money, searching
     3. DealDish     sharing prices with your other app
     4. Recipes      deciding what you can cook
     5. Screens      Today, Stuff, Cook, Money
     6. Sheets       the pop-up panels
     7. Actions      what every button does
     8. Start        the lines that switch it all on
   ============================================================ */

/* ---------- 1. DATA ---------- */
const KEY = 'homebase-v1';           // the name of our box in the phone's storage
const DEAL_KEY = 'dealdish-v1';      // DealDish's box (same website, so we can share it)

const EMPTY = () => ({
  items: [],       // everything you own: { id, code, name, brand, size, kind, place, qty, useBy, note }
  known: {},       // barcodes the app has learned: { '0123...': { name, brand, size, kind, place } }
  keep: {},        // the least you want of each kind: { 'Shampoo': 2 }
  shop: [],        // shopping list: { id, name, done }, plus itemId, type, brand, size, pic when it is one exact product
  spend: [],       // money spent: { id, date, amount, cat, note }
  set: { budget: 0, period: 'week', never: '', theme: '', text: '', timerSound: true, energy: 1, lastBackup: '', brKey: '' },
  places: { food: [], house: [] },   // your own place names, added in the app
  vault: null,     // the scrambled locations, when the lock is on (see lock.js)
  sample: false,   // true while you are looking at pretend data
});

let S = load();
function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && Array.isArray(saved.items)) { const e = EMPTY(); return { ...e, ...saved, places: saved.places || e.places, set: { ...e.set, ...saved.set } }; }
  } catch (e) { /* nothing saved yet, or storage is blocked */ }
  return EMPTY();
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(forStorage())); if (lockKey) seal(); return true; }
  catch (e) { toast('This phone would not let me save. Storage may be full.'); return false; }
}

/* Every change goes through here, which is why every change can be undone.
   It takes a photo of the data BEFORE, runs your change, then offers Undo. */
let before = null;
function change(message, doIt) {
  before = { mine: JSON.stringify(S), deals: readRaw(DEAL_KEY) };
  doIt();
  const ok = save(); draw();
  if (ok) toast(message, true);
}
function readRaw(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }

/* ---------- 2. HELPERS ---------- */
const $ = id => document.getElementById(id);
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const low = s => String(s ?? '').trim().toLowerCase();
/* esc() makes text safe to put on the page. Product names come from strangers on the internet. */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => (n < 0 ? '−$' : '$') + Math.abs(n).toFixed(2);
const toNumber = v => { const n = parseFloat(String(v ?? '').replace(/[$,\s]/g, '')); return n > 0 ? n : 0; };

/* Dates are kept as plain text like 2027-01-05, always in your own time zone. */
const asText = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => asText(new Date());
const inDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return asText(d); };
const daysLeft = date => date ? Math.round((new Date(date + 'T12:00') - new Date(today() + 'T12:00')) / 864e5) : null;
const nice = date => new Date(date + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
function leftText(date) {
  const n = daysLeft(date);
  return n === null ? '' : n < 0 ? 'date passed' : n === 0 ? 'today' : n === 1 ? 'tomorrow' : n <= 21 ? `${n} days` : `by ${nice(date)}`;
}
const isSoon = it => it.useBy && daysLeft(it.useBy) <= CONFIG.eatFirstDays;
const isPast = it => it.useBy && daysLeft(it.useBy) < 0;
const byDate = (a, b) => (a.useBy || '9999') < (b.useBy || '9999') ? -1 : 1;

/* Does this text contain this word? Also accepts simple plurals (egg -> eggs, potato -> potatoes). */
const hasWord = (text, word) => new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(s|es)?\\b`, 'i').test(text);

/* "Closet, top shelf". When the lock is closed, say so instead. */
const locText = it => locked() ? 'Location hidden' : [it.place, it.spot].filter(Boolean).join(', ');

/* Pictures: an item's pic is either a photo you took (an id) or a web address from a product database. */
const picSrc = pic => !pic ? '' : /^https:/.test(pic) ? pic : PICS.get(pic) || '';
const picTag = (it, cls = 'thumb') => picSrc(it?.pic) ? `<img class="${cls}" src="${esc(picSrc(it.pic))}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '';

/* ---------- KINDS: counting what you have ----------
   Every item belongs to a kind, like "Conditioner". The kind you typed wins.
   Otherwise the app guesses from the name, using the lists in settings.js and recipes.js. */
const fits = (name, k) => k.words.some(w => hasWord(name, w)) && !(k.not || []).some(w => hasWord(name, w));
function guessKind(name, what) {
  const house = CONFIG.kinds.find(k => fits(name, k)); if (house) return house.name;
  if (what === 'house') return '';
  const early = CONFIG.foodKinds.find(k => !k.last && fits(name, k)); if (early) return early.name;
  const ing = Object.keys(INGREDIENTS).find(n => isIngredient({ name }, n));
  if (ing) return ing === 'frozen vegetables' ? (hasWord(name, 'frozen') ? 'Frozen vegetables' : 'Vegetables') : ing[0].toUpperCase() + ing.slice(1);
  return CONFIG.foodKinds.find(k => k.last && fits(name, k))?.name || '';
}
/* When the name does not say, look at the database's categories, most exact one first.
   Broad ones like "plant based foods" or "fruits and vegetables based foods" say nothing, so skip them. */
function guessHint(hint, what) {
  for (const h of (hint || '').split('|').reverse()) { if (/\bbased\b|\band their products\b/i.test(h)) continue; const k = guessKind(h, what); if (k) return k; }
  return '';
}
const kindOf = it => it.type || guessKind(it.name, it.kind);
const ofKind = k => S.items.filter(i => low(kindOf(i)) === low(k));
const countOf = k => ofKind(k).reduce((sum, i) => sum + i.qty, 0);
const isFoodKind = k => { const mine = ofKind(k); return mine.length ? mine.every(i => i.kind === 'food') : !!INGREDIENTS[low(k)] || k === 'Vegetables' || CONFIG.foodKinds.some(f => f.name === k); };
/* House things: keep 2. Food: 0, meaning never nag, unless you set a number yourself. */
const keepOf = k => S.keep[k] ?? (isFoodKind(k) ? 0 : CONFIG.keepAtLeast);
function stock() {          // every kind, with its count and whether that is low, fine or plenty
  const names = new Map();
  [...S.items.map(kindOf), ...Object.keys(S.keep)].filter(Boolean).forEach(k => { if (!names.has(low(k))) names.set(low(k), k); });
  return [...names.values()].map(name => {
    const n = countOf(name), keep = keepOf(name);
    return { name, n, keep, level: n < keep ? 'low' : n >= Math.max(CONFIG.plentyAt, keep + 2) ? 'plenty' : 'fine' };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

/* ---------- 3. DEALDISH ----------
   DealDish keeps a list of "price observations". We read that list to answer
   "what is the cheapest I have seen?" and add to it when you type a price here. */
const UNITS = { 'fl oz': ['v', 1], oz: ['w', 1], lb: ['w', 16], kg: ['w', 35.274], g: ['w', .035274], ml: ['v', .033814],
  l: ['v', 33.814], gal: ['v', 128], qt: ['v', 32], pt: ['v', 16], ct: ['c', 1], dozen: ['c', 12] };
function deals() {
  try { const d = JSON.parse(readRaw(DEAL_KEY)); if (d && Array.isArray(d.obs)) return d; } catch (e) {}
  return { obs: [], basket: [], settings: {}, bulk: null };
}
/* "16oz" -> { size: 16, unit: 'oz' }.  Returns null if it cannot tell. */
function readSize(text) {
  const m = low(text).replace(/fluid ounces?|fl\.? ?oz\.?/g, 'fl oz').replace(/ounces?/g, 'oz').replace(/pounds?|lbs/g, 'lb')
    .replace(/grams?/g, 'g').replace(/count|pack|pieces?/g, 'ct').replace(/gallons?/g, 'gal').replace(/lit(er|re)s?/g, 'l')
    .match(/(\d+(?:\.\d+)?)\s*(fl oz|oz|lb|kg|g|ml|l|gal|qt|pt|ct|dozen)\b/);
  return m && +m[1] > 0 ? { size: +m[1], unit: m[2] } : null;
}
/* Adds one price to DealDish's list. Everything that saves a price ends up here. */
function addDeal(o) {
  const d = deals();
  d.obs.push({ id: newId(), brand: '', deal: '', cond: '', date: today(), note: 'from Homebase', ...o });
  try { localStorage.setItem(DEAL_KEY, JSON.stringify(d)); return true; } catch (e) { return false; }
}
function savePrice(it, price, store) {
  const s = readSize(it.size);
  if (!price || !store || !s) return false;
  return addDeal({ item: it.name, brand: CONFIG.storeBrands.includes(low(it.brand)) ? '' : it.brand, size: s.size, unit: s.unit, store, price });
}
/* The cheapest price per ounce (or per count) you have logged for something. */
function bestPrice(name) {
  const words = low(name).split(/[^a-z0-9]+/).filter(w => w.length > 2);
  if (!words.length) return '';
  const seen = deals().obs.filter(o => UNITS[o.unit] && o.price > 0 && o.size > 0 && words.every(w => hasWord(`${o.brand} ${o.item}`, w.replace(/s$/, ''))));
  if (!seen.length) return '';
  const kind = UNITS[seen.at(-1).unit][0];             // only compare weight with weight, count with count
  const each = o => o.price / (o.size * UNITS[o.unit][1]);
  const best = seen.filter(o => UNITS[o.unit][0] === kind).reduce((a, b) => each(b) < each(a) ? b : a);
  return `Lowest logged: ${money(best.price)} for ${best.size} ${best.unit} at ${best.store}, ${nice(best.date)}`;
}
/* "$20 is about 1 h 10 min of work", if you told DealDish your hourly pay. */
function workTime(amount) {
  const wage = deals().settings?.wage;
  if (!(wage > 0)) return '';
  const min = Math.round(amount / wage * 60);
  return min < 60 ? `${min} min of work` : `${Math.floor(min / 60)} h ${min % 60} min of work`;
}

/* ---------- 4. RECIPES ---------- */
/* Is this item that ingredient? Uses the word lists in recipes.js. */
function isIngredient(item, ing) {
  const rule = INGREDIENTS[ing] || { words: [ing] };
  return rule.words.some(w => hasWord(item.name, w)) && !(rule.not || []).some(w => hasWord(item.name, w));
}
const goodFood = () => S.items.filter(i => i.kind === 'food' && i.qty > 0 && !isPast(i));
const findFor = ing => goodFood().filter(i => isIngredient(i, ing)).sort(byDate)[0];
const neverWords = () => S.set.never.split(',').map(low).filter(Boolean);
/* Catches the ingredient itself and what hides inside it (mayo has egg). Plurals on either side are fine. */
const isNever = ing => neverWords().some(w => [ing, ...(INGREDIENTS[ing]?.has || [])].some(x => hasWord(x, w) || hasWord(w, x)));

/* Scores every recipe: having all the ingredients matters most, then using up old food. */
function rankRecipes(energy) {
  return RECIPES
    .filter(r => r.effort <= energy && !r.need.some(isNever))
    .map(r => {
      const nice = r.nice.filter(n => !isNever(n));
      const missing = r.need.filter(n => !CONFIG.staples.includes(n) && !findFor(n));
      const have = [...r.need, ...nice].map(findFor).filter(Boolean);
      const rescues = have.filter(isSoon);
      return { ...r, nice, missing, have, rescues, score: -10 * missing.length + 3 * rescues.length + have.length + (r.effort === energy ? 1 : 0) };
    })
    .sort((a, b) => b.score - a.score);
}

/* ---------- 5. SCREENS ----------
   Each function returns HTML text. data-do="something" on a button means
   "when tapped, run ACTIONS.something". */
let tab = 'today', filter = 'count', query = '', online = null;

const chips = (name, options, chosen) => `<div class="chips" data-group="${name}">` +
  options.map(([v, l]) => `<button type="button" data-do="pick" data-value="${esc(v)}" aria-pressed="${String(v) === String(chosen)}">${esc(l)}</button>`).join('') + '</div>';
const energyChips = () => chips('energy', Object.entries(CONFIG.energy), S.set.energy);

const itemRow = it => `<li class="row">
  <button class="plain grow withpic" data-do="editItem" data-id="${it.id}">${picTag(it)}<span><b>${esc(it.name)}</b>${it.qty > 1 ? ` ×${it.qty}` : ''}<br>
    <span class="soft small">${esc([locText(it), it.brand].filter(Boolean).join(' · ') || 'No place set')}</span>
    ${it.useBy ? `<span class="tag ${isSoon(it) ? 'soon' : ''}">${leftText(it.useBy)}</span>` : ''}</span></button>
  <button data-do="useOne" data-id="${it.id}" aria-label="Used one ${esc(it.name)}">Used</button></li>`;

const recipeRow = r => `<li><button class="plain" data-do="openRecipe" data-id="${r.id}"><b>${esc(r.name)}</b> <span class="soft small">${r.time} min</span><br>
  <span class="small ${r.missing.length ? 'soft' : ''}">${r.missing.length ? 'Need: ' + r.missing.join(', ') : 'You have everything'}</span>
  ${r.rescues.length ? `<span class="tag soon">uses ${esc(r.rescues[0].name)}</span>` : ''}</button></li>`;

function periodInfo() {
  const now = new Date(); let start, end;
  if (S.set.period === 'month') { start = new Date(now.getFullYear(), now.getMonth(), 1); end = new Date(now.getFullYear(), now.getMonth() + 1, 0); }
  else { start = new Date(now); start.setDate(now.getDate() - now.getDay()); end = new Date(start); end.setDate(start.getDate() + 6); }
  const mine = S.spend.filter(x => x.date >= asText(start) && x.date <= asText(end));
  const spent = mine.reduce((sum, x) => sum + x.amount, 0);
  return { mine, spent, left: S.set.budget - spent, days: daysLeft(asText(end)) + 1, word: S.set.period === 'month' ? 'this month' : 'this week' };
}

/* The short "running low" card on Today. Things already on the shopping list are left out. */
function runningLow() {
  const lows = stock().filter(k => k.level === 'low' && !onList(k.name));
  return lows.length ? `<div class="card"><h2>Running low</h2><ul class="list">${lows.slice(0, 4).map(k => `<li class="row"><button class="plain grow" data-do="openKind" data-value="${esc(k.name)}"><b>${esc(k.name)}</b> <span class="soft small">${k.n || 'none'} left</span></button><button data-do="listKind" data-value="${esc(k.name)}">Add to list</button></li>`).join('')}</ul></div>` : '';
}
const onList = name => S.shop.some(x => !x.done && (low(x.name) === low(name) || low(shopKind(x)) === low(name)));
/* Which category a shopping list line belongs to, and whether one exact product is already on the list */
const shopKind = x => x.type || stock().find(k => low(k.name) === low(x.name))?.name || guessKind(x.name);
const lineFor = it => S.shop.find(x => !x.done && (x.itemId === it.id || low(x.name) === low(it.name)));

const SCREENS = {
  today() {
    if (!S.items.length && !S.spend.length && !S.shop.length) return `
      <div class="card"><h2>Start with five things in your fridge</h2>
        <p>Not the whole house. Tap Scan, point at a barcode, save. Five is enough for Cook to start working.</p>
        <button class="main" data-do="openScan">Scan the first one</button>
        <button data-do="loadSample">Look around with pretend data first</button></div>`;
    const soon = S.items.filter(i => i.kind === 'food' && isSoon(i)).sort(byDate).slice(0, 3);
    const r = rankRecipes(+S.set.energy)[0], p = periodInfo(), toBuy = S.shop.filter(x => !x.done).length;
    return `
      ${S.sample ? `<div class="card"><p>This is pretend data, so you can poke at everything.</p><button data-do="clearSample">Clear it and start mine</button></div>` : ''}
      <div class="card"><h2>Eat first</h2>
        ${soon.length ? `<ul class="list">${soon.map(itemRow).join('')}</ul>` : '<p class="soft">Nothing is close to its date.</p>'}</div>
      <div class="card"><h2>Cook this</h2><p class="soft small">How much energy do you have?</p>${energyChips()}
        ${r ? `<ul class="list">${recipeRow(r)}</ul>` : '<p class="soft">Everything here is on your never list.</p>'}</div>
      <div class="card">
        ${S.set.budget ? `<div class="row"><h2>Left to spend ${p.word}</h2></div><p class="huge">${money(p.left)}</p>${moneyBar(p)}`
          : `<h2>Money</h2><button data-do="openSettings">Set a spending limit</button>`}
        <button data-do="addSpend">I spent something</button></div>
      ${runningLow()}
      <div class="card"><div class="row"><h2>Shopping list</h2><span class="tag">${toBuy} to buy</span></div>
        <button data-do="goList">Open the list</button></div>`;
  },

  stuff() {
    return `<div class="card">
      <div class="chips four" data-group="filter">${[['count', 'Counts'], ['food', 'Food'], ['house', 'House'], ['shop', 'To buy']].map(([v, l]) =>
        `<button data-do="setFilter" data-value="${v}" aria-pressed="${filter === v}">${l}</button>`).join('')}</div>
      ${filter === 'shop' ? `<form data-submit="addShop" class="row"><input id="shopName" aria-label="Add to list" placeholder="Add something" autocomplete="off" required><button>Add</button></form>`
        : filter === 'count' ? `<form data-submit="addKind" class="row"><input id="kindName" list="kindList" aria-label="Kind of thing" placeholder="Count shampoo, soap…" autocomplete="off" required><button>Add</button></form>${kindList()}`
        : `<input id="search" type="search" placeholder="Where is my…" aria-label="Search your stuff" value="${esc(query)}">`}
      </div><div id="results" class="card">${stuffResults()}</div>`;
  },

  cook() {
    const list = rankRecipes(+S.set.energy), ready = list.filter(r => !r.missing.length), almost = list.filter(r => r.missing.length).slice(0, 5);
    const have = Object.keys(INGREDIENTS).filter(n => findFor(n)).slice(0, 12);
    return `
      <div class="card"><p class="label">How much energy do you have?</p>${energyChips()}</div>
      <div class="card"><h2>You can make this now</h2>${ready.length ? `<ul class="list">${ready.map(recipeRow).join('')}</ul>` : '<p class="soft">Nothing complete yet. Scan a few more foods, or look at the almost list.</p>'}</div>
      ${almost.length ? `<div class="card"><h2>Almost</h2><ul class="list">${almost.map(recipeRow).join('')}</ul></div>` : ''}
      <div class="card"><h2>Find more online</h2><p class="soft small">Pick one thing to use up.</p>
        ${have.length ? `<div class="chips">${have.map(n => `<button data-do="searchOnline" data-value="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : ''}
        <form data-submit="searchTyped" class="row"><input id="onlineName" aria-label="Ingredient" placeholder="or type one" autocomplete="off" required><button>Find</button></form>
        <div id="online">${onlineResults()}</div></div>`;
  },

  money() {
    const p = periodInfo(), cats = CONFIG.spendCategories.map(c => [c, p.mine.filter(x => x.cat === c).reduce((s, x) => s + x.amount, 0)]).filter(c => c[1]).sort((a, b) => b[1] - a[1]);
    return `
      <div class="card">${S.set.budget ? `<p>Left to spend ${p.word}</p><p class="huge">${money(p.left)}</p>${moneyBar(p)}
          <p class="soft">${p.left > 0 ? `About ${money(p.left / p.days)} a day for ${p.days} more ${p.days === 1 ? 'day' : 'days'}, counting today.` : 'The limit is used up. It resets by itself.'}</p>`
        : `<p>Spent ${p.word}</p><p class="huge">${money(p.spent)}</p><button data-do="openSettings">Set a spending limit</button>`}
        <button class="main" data-do="addSpend">I spent something</button></div>
      ${cats.length ? `<div class="card"><h2>Where it went</h2>${cats.map(([c, n]) => `<div><div class="row"><span>${esc(c)}</span><b>${money(n)}</b></div><div class="bar"><i style="width:${n / cats[0][1] * 100}%"></i></div></div>`).join('')}</div>` : ''}
      <div class="card"><h2>Recent</h2>${S.spend.length ? `<ul class="list">${[...S.spend].sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 30).map(x => `<li><button class="plain row" data-do="addSpend" data-id="${x.id}">
          <span class="grow">${esc(x.note || x.cat)}<br><span class="soft small">${nice(x.date)} · ${esc(x.cat)}${workTime(x.amount) ? ' · ' + workTime(x.amount) : ''}</span></span><b>${money(x.amount)}</b></button></li>`).join('')}</ul>` : '<p class="soft">Nothing logged yet. One total per receipt is plenty.</p>'}</div>
      <div class="card"><h2>Is it a good deal?</h2><p>Prices you log here go to DealDish, which compares stores and bulk sizes.</p><button data-do="pickShots">Read store screenshots</button><a href="../dealdish/">Open DealDish</a></div>`;
  },
};
const moneyBar = p => `<div class="bar" role="img" aria-label="${money(p.spent)} spent of ${money(S.set.budget)}"><i style="width:${Math.min(100, p.spent / S.set.budget * 100)}%"></i></div><p class="soft small">${money(p.spent)} of ${money(S.set.budget)} spent</p>`;

const kindList = () => `<datalist id="kindList">${[...new Set([...stock().map(k => k.name), ...CONFIG.kinds.map(k => k.name), ...CONFIG.foodKinds.map(k => k.name)])].map(k => `<option value="${esc(k)}">`).join('')}</datalist>`;
/* One exact product, with everything known about it and its own − and + */
const exactRow = it => `<li class="row"><button class="plain grow withpic" data-do="editItem" data-id="${it.id}">${picTag(it)}<span><b>${esc(it.plain ? 'No brand noted' : it.name)}</b><br>
  <span class="soft small">${esc([it.brand, it.size, locText(it), it.note].filter(Boolean).join(' · ') || 'Tap to add details')}</span>${it.useBy ? ` <span class="tag ${isSoon(it) ? 'soon' : ''}">${leftText(it.useBy)}</span>` : ''}</span></button>
  <span class="stepper"><button data-do="itemLess" data-id="${it.id}" aria-label="One less ${esc(it.name)}">−</button><b>${it.qty}</b><button data-do="itemMore" data-id="${it.id}" aria-label="One more ${esc(it.name)}">+</button></span></li>
  <li class="buyline"><label class="check"><input type="checkbox" data-do="buySoon" data-id="${it.id}" ${lineFor(it) ? 'checked' : ''}><span>Buy soon</span></label></li>`;
/* "41 fl oz" altogether, but only when every product has a size in the same unit */
function totalSize(list) {
  const sizes = list.map(i => ({ ...readSize(i.size), qty: i.qty }));
  if (!sizes.length || sizes.some(s => !s.size || s.unit !== sizes[0].unit)) return '';
  return `${+sizes.reduce((sum, s) => sum + s.size * s.qty, 0).toFixed(1)} ${sizes[0].unit}`;
}
const howMany = (id, value, label) => `<div class="row"><label for="${id}">${label}</label><span class="stepper"><button type="button" data-do="numLess" data-value="${id}" aria-label="One less">−</button><input id="${id}" inputmode="numeric" value="${value}"><button type="button" data-do="numMore" data-value="${id}" aria-label="One more">+</button></span></div>`;

/* The Counts list: running low first, because that is the part you act on. */
function countResults() {
  const all = stock(), loose = S.items.filter(i => !kindOf(i)).length;
  if (!all.length && !loose) return '<p class="soft">Nothing counted yet. You do not have to scan: type a kind above, then tap + for each one on the shelf.</p>';
  const row = k => `<li class="row"><button class="plain grow withpic" data-do="openKind" data-value="${esc(k.name)}">${picTag(ofKind(k.name).find(i => picSrc(i.pic)))}<span><b>${esc(k.name)}</b>${onList(k.name) ? '<br><span class="soft small">on your list</span>' : ''}</span></button>
    <span class="stepper"><button data-do="kindLess" data-value="${esc(k.name)}" aria-label="One less ${esc(k.name)}" ${k.n ? '' : 'disabled'}>−</button><b>${k.n}</b><button data-do="kindMore" data-value="${esc(k.name)}" aria-label="One more ${esc(k.name)}">+</button></span></li>`;
  return [['low', 'Running low'], ['plenty', 'Plenty, skip buying'], ['fine', 'Enough']].map(([level, title]) => { const some = all.filter(k => k.level === level); return some.length ? `<h3>${title}</h3><ul class="list">${some.map(row).join('')}</ul>` : ''; }).join('')
    + (loose ? `<p class="soft small">${loose} ${loose === 1 ? 'item has' : 'items have'} no kind yet. Open ${loose === 1 ? 'it' : 'them'} in Food or House to set one.</p>` : '');
}

function stuffResults() {
  if (filter === 'count') return countResults();
  if (filter === 'shop') {
    if (!S.shop.length) return '<button data-do="pickShots">Read store screenshots</button>' + '<p class="soft">The list is empty. When you use up the last of something, you can send it here.</p>';
    const line = x => `<li><label class="check ${x.done ? 'done' : ''}"><input type="checkbox" data-do="tick" data-id="${x.id}" ${x.done ? 'checked' : ''}>${picTag(x)}<span>${esc(x.name)}${x.brand || x.size ? `<br><span class="soft small">${esc([x.brand, x.size].filter(Boolean).join(' · '))}</span>` : ''}</span></label>
      ${x.done ? '' : haveNote(x)}
      ${!x.done && bestPrice(x.name) ? `<p class="soft small">${esc(bestPrice(x.name))}</p>` : ''}</li>`;
    const groups = [...new Set(S.shop.map(shopKind))].sort((a, b) => !a - !b || a.localeCompare(b));       // things with no category go last
    return `${groups.map(g => `${groups.length > 1 ? `<h3>${esc(g || 'Other')}</h3>` : ''}<ul class="list">${S.shop.filter(x => shopKind(x) === g).map(line).join('')}</ul>`).join('')}
      ${S.shop.some(x => x.done) ? '<button data-do="clearDone">Clear the ticked ones</button>' : ''}<button data-do="pickShots">Read store screenshots</button>`;
  }
  /* While searching, look through food AND house, because lost things are in the wrong place. */
  const q = low(query), found = S.items.filter(i => q ? low([i.name, i.brand, i.place, i.spot, i.note].join(' ')).includes(q) : i.kind === filter).sort(byDate);
  if (!found.length) return `<p class="soft">${q ? 'No match. It may not be scanned yet.' : 'Nothing here yet. Tap Scan to add the first one.'}</p>`;
  if (locked()) return `<button data-do="askPass">Show locations</button><ul class="list">${found.map(itemRow).join('')}</ul>`;
  const places = [...new Set(found.map(i => i.place || 'No place set'))];
  return places.map(p => `<h3>${esc(p)}</h3><ul class="list">${found.filter(i => (i.place || 'No place set') === p).map(itemRow).join('')}</ul>`).join('');
}
/* "You already have 5" on the shopping list, so you do not buy a sixth. */
function haveNote(x) {
  const name = x.name, exact = x.itemId && S.items.find(i => i.id === x.itemId);
  if (x.itemId) { const all = countOf(shopKind(x)); return `<p class="small"><span class="tag">This one: ${exact ? exact.qty : 'none'} left</span>${shopKind(x) && all > (exact?.qty || 0) ? ` <span class="tag">${esc(shopKind(x))} in all: ${all}</span>` : ''}</p>`; }
  const k = stock().find(k => low(k.name) === low(name))?.name || guessKind(name), n = k ? countOf(k) : 0;
  return n ? `<p class="small"><span class="tag ${n >= CONFIG.plentyAt ? 'soon' : ''}">${esc(k)} at home: ${n}</span></p>` : '';
}
function onlineResults() {
  if (!online) return '';
  if (online.msg) return `<p class="soft">${esc(online.msg)}</p>`;
  return `<ul class="list">${online.meals.map(m => `<li><button class="plain" data-do="openOnline" data-id="${esc(m.idMeal)}"><b>${esc(m.strMeal)}</b>${m.strCountry ? `<br><span class="soft small">${esc(m.strCountry)}</span>` : ''}</button></li>`).join('')}</ul>
    <p class="soft small">Recipes from TheMealDB. Your never list is checked when you open one.</p>`;
}

function draw() {
  document.documentElement.dataset.theme = S.set.theme;
  document.documentElement.dataset.text = S.set.text;
  $('title').textContent = { today: 'Today', stuff: 'Stuff', cook: 'Cook', money: 'Money' }[tab];
  $('screen').innerHTML = SCREENS[tab]();
  document.querySelectorAll('nav [data-tab]').forEach(b => b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
}

/* ---------- 6. SHEETS (pop-up panels) ---------- */
function openSheet(html) { $('sheetBody').innerHTML = html; if (!$('sheet').open) $('sheet').showModal(); $('sheet').scrollTop = 0; }
function closeSheet() { $('sheet').close(); }
const sheetTop = title => `<div class="row"><h2>${title}</h2><button type="button" data-do="closeSheet">Close</button></div>`;

/* The add/edit form. Only the name is required. Everything else can wait. */
let form = null;       // the item being edited right now
function itemForm(it) {
  form = { qty: 1, kind: S.set.lastKind || 'food', type: '', pic: '', name: '', brand: '', size: '', place: '', useBy: '', spot: '', note: '', code: '', ...it };
  const f = form, best = f.name ? bestPrice(f.name) : '';
  openSheet(`<form data-submit="saveItem">${sheetTop(f.id ? 'Edit' : 'Add')}
    <p id="lookMsg" class="soft" role="status" hidden></p>
    <label>Name<input id="fName" value="${esc(f.name)}" autocomplete="off" required></label>
    <div id="picBox">${picBox()}</div>
    <p id="kindMsg" class="small" role="status" hidden></p>
    ${chips('kind', [['food', 'Food'], ['house', 'House thing']], f.kind)}
    <label>What kind of thing is it?<input id="fType" list="kindList" value="${esc(f.type || (f.id ? kindOf(f) : ''))}" placeholder="${esc(guessKind(f.name, f.kind) || 'conditioner, nuts…')}" autocomplete="off"></label>${kindList()}
    ${howMany('fQty', f.qty, 'How many of this exact one?')}
    ${locked() ? '<div class="label">Where does it live?<button type="button" data-do="askPass">Locations are hidden. Unlock them</button></div>' : `<div class="label">Where does it live?<div id="places">${placeChips()}</div></div>
    <label>Exact spot<input id="fSpot" value="${esc(f.spot)}" placeholder="top shelf, blue bin" autocomplete="off"></label>
    <p class="soft small">Locations stay on this phone. They are never on GitHub.</p>`}
    <div class="label" id="useByBox" ${f.kind === 'food' ? '' : 'hidden'}>Use by${chips('useByDays', CONFIG.useBy.map(u => [u.days ?? '', u.label]), f.id || f.useBy ? 'x' : '')}
      <input id="fUseBy" type="date" aria-label="Exact use by date" value="${esc(f.useBy)}"></div>
    <details ${f.id && (f.note || f.plain) ? 'open' : ''}><summary>More (all optional)</summary><div>
      <label>Size<input id="fSize" value="${esc(f.size)}" placeholder="16 oz"></label>
      <label>Brand<input id="fBrand" value="${esc(f.brand)}"></label>
      <div class="two"><label>Price<input id="fPrice" inputmode="decimal" placeholder="3.29"></label><label>Store<input id="fStore" list="stores" placeholder="Kroger"></label></div>
      <p class="soft small">With a size, price and store, this goes into DealDish's price history. It does not count as spending. Log the receipt total in Money.</p>
      ${best ? `<p class="small">${esc(best)}</p>` : ''}
      ${locked() ? '' : `<label>Note<input id="fNote" value="${esc(f.note)}" placeholder="anything else"></label>`}</div></details>
    <datalist id="stores">${[...new Set([...(deals().settings?.stores || ['Kroger', 'Walmart', 'Publix']), ...deals().obs.map(o => o.store)])].map(s => `<option value="${esc(s)}">`).join('')}</datalist>
    ${f.id ? `<button class="main">Save</button><div class="two"><button type="button" data-do="usedUp" data-id="${f.id}">Used it all up</button><button type="button" data-do="removeItem" data-id="${f.id}">Remove it</button></div>`
      : `<button class="main" value="next">Save and scan next</button><button value="done">Save and stop</button>`}</form>`);
  showKind();
}
/* The picture part of the form */
const picBox = () => `<div class="row">${picTag(form, 'bigpic')}<div class="grow" style="display:grid;gap:8px"><button type="button" data-do="takePic">${picSrc(form.pic) ? 'Change picture' : 'Add a picture'}</button>
  ${picSrc(form.pic) ? '<button type="button" data-do="dropPic">Remove picture</button>' : '<p class="soft small">It also reads the name off the front.</p>'}</div></div>`;
async function gotPhoto(file) {
  const me = form, oldPic = form.pic, here = () => form === me && $('picBox');
  try { me.pic = await savePic(await shrink(file, 640)); } catch (e) { return toast('That picture did not save. Try again.'); }
  if (!here()) return;
  $('picBox').innerHTML = picBox();
  if ($('fName').value.trim()) return;                    // already named, so no need to read the label
  const box = document.createElement('div'); box.innerHTML = '<p class="soft small" role="status">Reading the label. The first time takes a little longer.</p>'; $('picBox').append(box);
  let words = [], name = '', size = '', page = false, code = '';
  try { ({ words, name, size, page, code } = await readLabel(file)); } catch (e) { /* fine, she can type it */ }
  if (!here() || !box.isConnected) return;
  if (page) {                                             // a screenshot of a web page is not a picture of the thing, so do not keep it
    me.pic = oldPic; $('picBox').innerHTML = picBox();
    if (code && me.code && code !== me.code) return toast('That screenshot is for a different barcode.');
    if (!$('fName').value.trim()) $('fName').value = name;
    if (!$('fSize').value) $('fSize').value = size;
    showKind(); return toast('Got the name from the screenshot.');
  }
  if (!$('fName').value.trim()) { $('fName').value = name; if (!$('fSize').value) $('fSize').value = size; showKind(); } else name = '';
  box.innerHTML = words.length ? `<div class="row"><p class="small grow">${name ? 'I filled in the name. Not right? Clear it, then tap the correct words:' : 'Tap the words that make up the name:'}</p>${name ? '<button type="button" data-do="clearName">Clear</button>' : ''}</div><div class="chips">${words.map(w => `<button type="button" data-do="labelWord" data-value="${esc(w)}">${esc(w)}</button>`).join('')}</div>` : '<p class="soft small">I could not read this label. Type the name instead.</p>';
}

/* While you name a new thing, say how many of that kind you already own. */
function showKind() {
  if (!form || !$('kindMsg')) return;
  const k = $('fType').value.trim() || guessKind($('fName').value, form.kind) || guessHint(form.hint, form.kind), n = k ? countOf(k) : 0;
  /* It is clearly shampoo or batteries, so switch from Food to House for her. */
  if (k && form.kind === 'food' && !form.id && !form.touched && !form.place && CONFIG.kinds.some(x => x.name === k)) return setKind('house');
  $('fType').placeholder = k || 'conditioner, nuts…';
  $('kindMsg').hidden = !k || !!form.id;
  $('kindMsg').innerHTML = `<span class="tag ${n >= CONFIG.plentyAt ? 'soon' : ''}">${esc(k)} at home: ${n || 'none yet'}</span>`;
}
const placeChips = () => chips('place', [...new Set([...CONFIG.places[form.kind], ...S.places[form.kind], ...(form.place ? [form.place] : [])])].map(p => [p, p]), form.place)
  .replace(/<\/div>$/, '<button type="button" data-do="newPlace">+ New place</button></div>');

/* Typing "conditioner" should join the existing "Conditioner", not start a second pile. */
const matchKind = t => t && ([...stock().map(k => k.name), ...CONFIG.kinds.map(k => k.name), ...CONFIG.foodKinds.map(k => k.name)].find(k => low(k) === low(t) || low(k) === low(t) + 's' || low(k) + 's' === low(t)) || t[0].toUpperCase() + t.slice(1));

function readForm() {       // copy what is typed on screen into `form`
  Object.assign(form, { type: matchKind($('fType').value.trim()) || (guessKind($('fName').value, form.kind) ? '' : guessHint(form.hint, form.kind)), name: $('fName').value.trim(), qty: Math.max(1, Math.round(toNumber($('fQty').value)) || 1), size: $('fSize').value.trim(),
    brand: $('fBrand').value.trim(), ...(locked() || !$('fSpot') ? {} : { spot: $('fSpot').value.trim(), note: $('fNote').value.trim() }), useBy: form.kind === 'food' ? $('fUseBy').value : '' });
}

/* What happens after a barcode is read. */
async function gotCode(code) {
  $('cam').close();
  const mine = S.items.find(i => i.code === code);
  if (mine) {                                             // you already own this
    openSheet(`${sheetTop('You already have this')}${picTag(mine, 'bigpic')}<p><b>${esc(mine.name)}</b><br>${mine.qty} at home${locText(mine) ? ` (${esc(locText(mine))})` : ''}${mine.useBy ? `, use by ${nice(mine.useBy)}` : ''}</p>
      ${howMany('moreN', 1, 'How many more did you get?')}
      <button class="main" data-do="addOne" data-id="${mine.id}">Add to what I have</button>
      <button data-do="newBatch" data-id="${mine.id}">Add with a different date</button>
      <button data-do="useOne" data-id="${mine.id}">I used one</button><button data-do="editItem" data-id="${mine.id}">Edit it</button>`);
    return;
  }
  const taught = S.known[code] || CONFIG.products[code];
  if (taught) { itemForm({ code, ...taught }); return; }   // you taught the app this one before
  itemForm({ code });
  const me = form, msg = $('lookMsg');
  msg.hidden = false; msg.textContent = 'Looking it up. You can start typing if you want.';
  let text;
  try {
    const p = await lookUp(code);
    if (form !== me || !$('sheet').open) return;          // she moved on while we were looking
    if (p) {
      if (!$('fName').value) $('fName').value = p.name;   // never overwrite what was already typed
      if (!$('fBrand').value) $('fBrand').value = p.brand;
      if (!$('fSize').value) $('fSize').value = p.size;
      form.hint = p.hint;
      if (p.pic && !form.pic) { form.pic = p.pic; $('picBox').innerHTML = picBox(); }
      if (p.kind !== form.kind && !form.touched) setKind(p.kind);
      showKind();
      text = 'Found it. Fix the name if it looks odd.';
    } else { text = `None of the free databases have a name for ${code}. Take a picture of the front and the app will read the name. You only do this once.`; msg.dataset.code = code; }
  } catch (e) { text = 'Could not reach the internet. Type a name and it will still save.'; }
  if (form !== me || !msg.isConnected) return;
  msg.textContent = text;
  if (msg.dataset.code) msg.insertAdjacentHTML('beforeend', ` Or <a href="https://www.upcitemdb.com/upc/${code}" target="_blank" rel="noopener">look it up on UPCitemdb</a>, screenshot the page, and add that as the picture.${S.set.brKey ? '' : ' To find more automatically, add a free Barcode Report key in Settings.'}`);
}
function setKind(kind) {
  form.kind = kind; form.place = '';
  document.querySelectorAll('[data-group=kind] button').forEach(b => b.setAttribute('aria-pressed', b.dataset.value === kind));
  if ($('places')) $('places').innerHTML = placeChips();
  $('useByBox').hidden = kind !== 'food'; showKind();
}

function takeOne(it) {
  const k = kindOf(it); if (k && it.kind === 'house') S.keep[k] ??= CONFIG.keepAtLeast;     // remember the kind, so it can say "none left"
  if (it.qty > 1) it.qty--; else S.items = S.items.filter(i => i !== it);
}
function toShop(name, it) {     // give it an item too when she wants that exact product
  if (S.shop.some(x => !x.done && low(x.name) === low(name))) return;
  S.shop.push({ id: newId(), name, done: false, ...(it ? { itemId: it.id, type: kindOf(it), brand: it.brand, size: it.size, pic: it.pic || '' } : {}) });
}
/* Used the last one? Then ask about the shopping list. */
function afterLast(name, kind) {
  if (kind && countOf(kind)) return;                      // other brands of the same thing are still here
  openSheet(`${sheetTop('That was the last one')}<p>Put <b>${esc(name)}</b> on the shopping list?</p><button class="main" data-do="shopYes" data-value="${esc(name)}">Yes, buy it again</button><button data-do="closeSheet">No</button>`);
}

/* Store screenshots: read them all, then show one list to check before anything is saved. */
let shots = [], shotTurn = 0;
async function readShots(files) {
  const turn = ++shotTurn, all = []; let blank = 0, failed = 0;
  for (const [i, file] of files.entries()) {
    openSheet(`${sheetTop('Reading screenshots')}<p role="status">${i + 1} of ${files.length}. ${i ? '' : 'The first one is the slowest.'}</p><div class="bar"><i style="width:${i / files.length * 100}%"></i></div><p class="soft small">This happens on your phone. The pictures are not sent anywhere.</p>`);
    try { const r = findPrices(await readImage(file)); all.push(...r.found); blank += r.noPrice; if (!r.found.length && !r.noPrice) failed++; } catch (e) { failed++; }
    if (turn !== shotTurn) return;                        // she closed the panel, so stop
  }
  shots = [];
  for (const f of all) {                                  // the same product in two screenshots counts once
    const twin = shots.find(x => x.store === f.store && low(x.name) === low(f.name) && x.price === f.price);
    if (twin) { twin.coupon ||= f.coupon; twin.sure ||= f.sure; } else shots.push(f);
  }
  const notes = [blank && `${blank} ${blank === 1 ? 'product' : 'products'} had no price showing.`, failed && `${failed} ${failed === 1 ? 'screenshot' : 'screenshots'} had nothing I could read.`].filter(Boolean).join(' ');
  if (!shots.length) return openSheet(`${sheetTop('No prices found')}<p>${notes}</p><p class="soft">This knows the Kroger, Walmart and Publix apps. Try one where the price and name both show.</p>`);
  openSheet(`<form data-submit="saveShots">${sheetTop(`Found ${shots.length} ${shots.length === 1 ? 'price' : 'prices'}`)}${notes ? `<p class="soft small">${notes}</p>` : ''}
    <ul class="list">${shots.map((f, n) => `<li><label class="check"><input type="checkbox" id="on${n}" ${f.wrong ? '' : 'checked'}><span><b>${esc(f.name)}</b><br>${money(f.price)}${f.size && !(f.size === 1 && f.unit === 'ct') ? ` for ${f.size} ${f.unit}` : ''}${f.store ? ` at ${f.store}` : ''}</span></label>
      ${f.was ? `<span class="tag">was ${money(f.was)}</span> ` : ''}${f.cond ? `<span class="tag">${esc(f.cond)}</span> ` : ''}${f.wrong ? '<span class="tag soon">numbers do not add up, check it</span>' : !f.sure ? `<span class="tag soon">${f.deal === 'BOGO' ? 'half of the "save up to" price' : 'check this one'}</span>` : ''}
      ${f.coupon ? `<label class="check"><input type="checkbox" id="cp${n}"><span>I clipped the coupon: ${money(f.coupon)}</span></label>` : ''}
      <details><summary>Fix it</summary><div><label>Name<input id="nm${n}" value="${esc(f.name)}"></label><div class="two"><label>Price<input id="pr${n}" inputmode="decimal" value="${f.price.toFixed(2)}"></label><label>Size<input id="sz${n}" value="${f.size ? `${f.size} ${f.unit}` : ''}" placeholder="16 oz"></label></div>
        <label>Store<input id="st${n}" value="${esc(f.store)}" placeholder="Kroger"></label></div></details></li>`).join('')}</ul>
    <button class="main">Save the ticked ones</button></form>`);
}

/* Cook mode: one step on the screen at a time. */
let cooking = null, clock = null, wake = null;
function drawStep() {
  const { r, i } = cooking, s = r.steps[i], last = i === r.steps.length - 1;
  openSheet(`<div class="row"><p class="soft">Step ${i + 1} of ${r.steps.length}</p><button data-do="closeSheet">Stop</button></div>
    <p class="step">${esc(s.text)}</p>
    <div id="timerBox">${cooking.end ? '' : s.minutes ? `<button data-do="startTimer" data-value="${s.minutes}" style="width:100%">Start ${s.minutes} min timer</button>` : ''}</div>
    <div class="two"><button data-do="stepBack" ${i ? '' : 'disabled'}>Back</button><button class="main" data-do="${last ? 'cooked' : 'stepNext'}">${last ? 'I made it' : 'Next'}</button></div>`);
  tickTimer();
}
function tickTimer() {
  if (!cooking?.end || !$('timerBox')) return;
  const left = Math.ceil((cooking.end - Date.now()) / 1000);
  if (left > 0) { $('timerBox').innerHTML = `<p class="timer">${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</p>`; return; }
  cooking.end = 0; clearInterval(clock); navigator.vibrate?.([300, 150, 300]); if (S.set.timerSound) chime();
  $('timerBox').innerHTML = '<p class="timer">Time is up</p>';
}
let audio = null;
function chime() {          // three soft notes
  if (!audio) return;
  [0, .5, 1].forEach((t, n) => { const o = audio.createOscillator(), g = audio.createGain(), at = audio.currentTime + t;
    o.frequency.value = [523, 659, 784][n]; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(.25, at + .05); g.gain.exponentialRampToValueAtTime(.001, at + .9);
    o.connect(g).connect(audio.destination); o.start(at); o.stop(at + 1); });
}
async function stayAwake() { try { wake = await navigator.wakeLock?.request('screen'); } catch (e) {} }

let toastTimer;
function toast(text, canUndo) {
  const t = $('toast');
  (document.querySelector('dialog[open]') || document.body).append(t);    // so it is never hidden behind a panel
  $('toastText').textContent = text; $('undoBtn').hidden = !canUndo; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, 8000);
}

/* ---------- 7. ACTIONS ----------
   One entry per button. `b` is the button that was tapped. */
const item = b => S.items.find(i => i.id === b.dataset.id);
const ACTIONS = {
  go(b) { tab = b.dataset.tab; query = ''; draw(); scrollTo(0, 0); },
  goList() { tab = 'stuff'; filter = 'shop'; draw(); scrollTo(0, 0); },
  setFilter(b) { filter = b.dataset.value; query = ''; draw(); },
  closeSheet,
  undo() {
    if (!before) return;
    try { S = JSON.parse(before.mine); save(); before.deals === null ? localStorage.removeItem(DEAL_KEY) : localStorage.setItem(DEAL_KEY, before.deals); } catch (e) {}
    before = null; if ($('sheet').open) closeSheet(); draw(); toast('Put back.');
  },

  /* chip buttons: work out which group was tapped */
  pick(b) {
    const g = b.parentElement, name = g.dataset.group, v = b.dataset.value;
    const off = name === 'place' && b.getAttribute('aria-pressed') === 'true';       // tapping a place again clears it
    g.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b && !off));
    if (name === 'energy') { S.set.energy = +v; save(); draw(); }
    else if (name === 'kind') { form.touched = true; setKind(v); }
    else if (name === 'place') form.place = off ? '' : v;
    else if (name === 'useByDays') $('fUseBy').value = v === '' ? '' : inDays(+v);
    else if (name === 'cat') form.cat = v;
  },

  /* scanning */
  async openScan() {
    if ($('sheet').open) closeSheet();
    $('camMsg').textContent = 'Starting the camera';
    if (!$('cam').open) $('cam').showModal();
    try { await startCamera($('video'), gotCode); if ($('cam').open) $('camMsg').textContent = 'Hold the barcode inside the box'; }
    catch (e) { stopCamera(); $('camMsg').textContent = e.name === 'NotAllowedError' ? 'The camera is blocked. Allow it in your browser settings, or type the number.' : 'The camera did not start. You can still type the number.'; }
  },
  closeScan() { $('cam').close(); },
  async torch() { this.torchOn = !this.torchOn; if (!await setTorch(this.torchOn).catch(() => false)) $('camMsg').textContent = 'This phone does not let apps use the light.'; },
  typeCode() { $('cam').close(); openSheet(`<form data-submit="typedCode">${sheetTop('Type the number')}<label>The digits under the bars<input id="codeText" inputmode="numeric" autocomplete="off" required></label><button class="main">Look it up</button></form>`); },
  noCode() { $('cam').close(); itemForm({}); },
  typedCode() { const c = tidyCode($('codeText').value); if (c.length < 8) return toast('That looks too short. Barcodes have 8 to 13 digits.'); gotCode(c); },

  /* places and the lock */
  newPlace(b) { b.outerHTML = '<span class="row" style="flex:1 1 100%"><input id="newPlace" class="grow" aria-label="New place" placeholder="Hall closet" autocomplete="off"><button type="button" data-do="addPlace">Add</button></span>'; $('newPlace').focus(); },
  addPlace() {
    const p = $('newPlace').value.trim(); if (!p) return;
    const list = S.places[form.kind], same = [...CONFIG.places[form.kind], ...list].find(x => low(x) === low(p));
    if (!same) { list.push(p); save(); }
    form.place = same || p; $('places').innerHTML = placeChips();
  },
  dropPlace(b) { const [kind, p] = [b.dataset.kind, b.dataset.value]; closeSheet(); change(`Removed ${p} from your places`, () => S.places[kind] = S.places[kind].filter(x => x !== p)); },
  askPass() {
    openSheet(`<form data-submit="tryPass">${sheetTop('Show locations')}<label>Passphrase<input id="pass" type="password" autocomplete="current-password" required></label>
      <label class="check"><input type="checkbox" id="keepKey" checked><span>Remember on this device</span></label><p id="passMsg" role="status"></p><button class="main">Show them</button></form>
      <details><summary>I forgot it</summary><div><p>Nobody can recover it, including Claude. You can erase the hidden locations and start over. Your items, counts and pictures stay.</p><button data-do="eraseLoc">Erase hidden locations</button></div></details>`);
    $('pass').focus();
  },
  async tryPass(f, button) {
    button.disabled = true; $('passMsg').textContent = 'Opening…';
    try { await openWithPass($('pass').value, $('keepKey').checked); closeSheet(); draw(); toast('Locations are showing.'); }
    catch (e) { if ($('passMsg')) { $('passMsg').textContent = 'That is not it.'; button.disabled = false; } }
  },
  eraseLoc(b) { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to erase for good'; return; } S.vault = null; before = null; remember(false); save(); closeSheet(); draw(); toast('Hidden locations erased.'); },
  setLock() {
    openSheet(`<form data-submit="saveLock">${sheetTop(S.vault ? 'Change passphrase' : 'Lock my locations')}<p>Scrambles places, spots and notes, the same way as the personal posts on your blog. Someone who picks up your phone or finds a backup file cannot read them.</p>
      <label>Passphrase (8 or more characters)<input id="pass" type="password" autocomplete="new-password" minlength="8" required></label><label>Type it again<input id="pass2" type="password" autocomplete="new-password" required></label>
      <label class="check"><input type="checkbox" id="keepKey" checked><span>Remember on this device, so I do not have to type it</span></label>
      <p class="soft small">Save it in your password manager. If you forget it, nobody can get the locations back.</p><p id="passMsg" role="status"></p><button class="main">Lock</button></form>`);
  },
  async saveLock(f, button) {
    if ($('pass').value !== $('pass2').value) return $('passMsg').textContent = 'Those two do not match.';
    button.disabled = true; $('passMsg').textContent = 'Locking…';
    try { await setPassphrase($('pass').value, $('keepKey').checked); closeSheet(); draw(); toast('Locations are locked with your passphrase.'); }
    catch (e) { button.disabled = false; if ($('passMsg')) $('passMsg').textContent = 'That did not work. Nothing was changed.'; }
  },
  async hideLoc() { closeSheet(); await hideNow(); draw(); toast('Locations are hidden.'); },
  dropLock() { S.vault = null; lockKey = null; before = null; remember(false); save(); closeSheet(); draw(); toast('The lock is off. Locations are still only on this phone.'); },

  /* pictures */
  takePic() { $('photoFile').click(); },
  dropPic() { form.pic = ''; $('picBox').innerHTML = picBox(); },
  clearName() { $('fName').value = ''; showKind(); },
  labelWord(b) { const n = $('fName'); n.value = (n.value + ' ' + b.dataset.value).trim(); b.disabled = true; showKind(); },

  /* items */
  editItem(b) { itemForm({ ...item(b) }); },
  saveItem(f, button) {
    readForm();
    if (!form.name) return;
    const price = toNumber($('fPrice').value), store = $('fStore').value.trim(), next = button?.value === 'next';
    const { touched, hint, ...it } = form;
    if (!it.id) S.set.lastKind = it.kind;                 // the next unknown thing is probably the same sort
    if (it.plain && (it.name !== it.type || it.brand || it.size)) delete it.plain;      // it has details now, so it is a real product
    let priced = false;
    closeSheet();
    const k = kindOf(it), total = k && !it.id ? countOf(k) + it.qty : 0;
    change(total > 1 ? `Saved. ${k} at home: ${total}` : `Saved ${it.name}`, () => {
      if (it.id) S.items = S.items.map(i => i.id === it.id ? it : i); else S.items.push({ ...it, id: newId(), added: today() });
      if (it.code) S.known[it.code] = { name: it.name, brand: it.brand, size: it.size, kind: it.kind, type: it.type, place: it.place, spot: it.spot, pic: it.pic };
      if (!it.id) S.shop.forEach(x => { if (low(x.name).split(/\s+/).every(w => hasWord(it.name, w.replace(/s$/, '')))) x.done = true; });   // tick it off the list
      priced = savePrice(it, price, store);
    });
    if (price && !priced) toast('Saved, but the price needs a size and a store too.', true);
    if (next) ACTIONS.openScan();
  },
  addOne(b) { const it = item(b), n = Math.max(1, Math.round(toNumber($('moreN').value))); closeSheet(); change(`${it.name}: now ${it.qty + n}`, () => { it.qty += n; const line = lineFor(it); if (line) line.done = true; }); ACTIONS.openScan(); },
  newBatch(b) { const { id, qty, useBy, ...rest } = item(b); itemForm(rest); },
  useOne(b) { const it = item(b), last = it.qty <= 1, k = kindOf(it); if ($('sheet').open) closeSheet(); change(last ? `Used the last ${it.name}` : `${it.name}: ${it.qty - 1} left`, () => takeOne(it)); if (last) { afterLast(it.name, k); toast(`Used the last ${it.name}${k && countOf(k) ? `. ${k} left: ${countOf(k)}` : ''}`, true); } },
  usedUp(b) { const it = item(b); closeSheet(); change(`Used up ${it.name}`, () => { it.qty = 1; takeOne(it); }); afterLast(it.name, kindOf(it)); toast(`Used up ${it.name}`, true); },
  removeItem(b) { const it = item(b); closeSheet(); change(`Removed ${it.name}`, () => S.items = S.items.filter(i => i !== it)); },

  /* counts */
  addKind() { const k = matchKind($('kindName').value.trim()); if (k) ACTIONS.kindMore({ dataset: { value: k } }); },
  /* + adds to a plain pile with no brand, so you can count a shelf without scanning anything */
  kindMore(b) {
    const k = b.dataset.value;
    change(`${k}: ${countOf(k) + 1}`, () => {
      const pile = ofKind(k).find(i => i.plain); if (pile) { pile.qty++; return; }
      const food = isFoodKind(k);
      S.items.push({ id: newId(), plain: true, type: k, name: k, kind: food ? 'food' : 'house', place: '', qty: 1, brand: '', size: '', useBy: '', note: '', code: '', added: today() });
    });
  },
  /* − takes from the plain pile first, then from whatever expires soonest */
  kindLess(b) { const k = b.dataset.value, it = ofKind(k).find(i => i.plain) || ofKind(k).sort(byDate)[0]; if (it) change(`${k}: ${countOf(k) - 1}`, () => { takeOne(it); S.keep[k] ??= keepOf(k); }); },
  openKind(b) {
    const k = b.dataset.value, mine = ofKind(k).sort(byDate), total = totalSize(mine);
    openSheet(`${sheetTop(esc(k))}<p class="huge">${countOf(k)}</p>
      ${total ? `<p class="soft">${total} altogether</p>` : ''}
      ${mine.length ? '<p class="soft small">Something in the wrong group? Tap it and change its kind.</p>' : ''}
      ${mine.length ? `<ul class="list">${mine.map(exactRow).join('')}</ul>` : '<p class="soft">None at home.</p>'}
      <button data-do="addToKind" data-value="${esc(k)}">Add a different one</button>
      <form data-submit="saveKeep"><label>Tell me it is low when I have fewer than<input id="keepN" inputmode="numeric" value="${keepOf(k)}"></label><p class="soft small">0 means never tell me.</p><input type="hidden" id="keepK" value="${esc(k)}"><button class="main">Save</button></form>
      <div style="display:grid;gap:10px"><button data-do="listKind" data-value="${esc(k)}">Add any ${esc(low(k))} to the list</button>${mine.length ? '' : `<button data-do="dropKind" data-value="${esc(k)}">Stop counting it</button>`}</div>`);
  },
  /* the "Buy soon" box: tick puts this exact product on the list, untick takes it off */
  buySoon(b) {
    const it = item(b), line = lineFor(it), k = kindOf(it);
    change(line ? `Took ${it.name} off the list` : `Added ${it.name} to the list`, () => { if (line) S.shop = S.shop.filter(x => x !== line); else it.plain ? toShop(it.name) : toShop(it.name, it); });
    ACTIONS.reopenKind(k);
  },

  /* + and − on one exact product. The panel stays open, so you can fix several in a row. */
  itemMore(b) { const it = item(b), k = kindOf(it); change(`${it.name}: ${it.qty + 1}`, () => it.qty++); ACTIONS.reopenKind(k); },
  itemLess(b) { const it = item(b), k = kindOf(it); change(it.qty > 1 ? `${it.name}: ${it.qty - 1}` : `Used the last ${it.name}`, () => { takeOne(it); S.keep[k] ??= keepOf(k); }); ACTIONS.reopenKind(k); },
  reopenKind(k) { const at = $('sheet').scrollTop; ACTIONS.openKind({ dataset: { value: k } }); $('sheet').scrollTop = at; },
  addToKind(b) { const k = b.dataset.value; itemForm({ type: k, kind: isFoodKind(k) ? 'food' : 'house' }); },
  /* the − and + around a "how many" box */
  numMore(b) { const box = $(b.dataset.value); box.value = Math.round(toNumber(box.value)) + 1; },
  numLess(b) { const box = $(b.dataset.value); box.value = Math.max(1, Math.round(toNumber(box.value)) - 1); },
  saveKeep() { const k = $('keepK').value, n = Math.round(toNumber($('keepN').value)); closeSheet(); change(n ? `${k}: low when under ${n}` : `${k}: no low warnings`, () => S.keep[k] = n); },
  dropKind(b) { closeSheet(); change(`Stopped counting ${b.dataset.value}`, () => delete S.keep[b.dataset.value]); },
  listKind(b) { if ($('sheet').open) closeSheet(); change(`Added ${b.dataset.value} to the list`, () => toShop(b.dataset.value)); },

  /* shopping list */
  addShop() { const name = $('shopName').value.trim(); if (name) { change(`Added ${name}`, () => toShop(name)); $('shopName').focus(); } },
  shopYes(b) { closeSheet(); change('Added to the shopping list', () => toShop(b.dataset.value)); },
  tick(b) { const x = S.shop.find(i => i.id === b.dataset.id); x.done = b.checked; save(); $('results').innerHTML = stuffResults(); },
  clearDone() { change('Cleared the ticked ones', () => S.shop = S.shop.filter(x => !x.done)); },

  /* cooking */
  openRecipe(b) {
    const r = rankRecipes(3).find(x => x.id === b.dataset.id);
    openSheet(`${sheetTop(esc(r.name))}<p>${r.time} min. <span class="soft">You will learn: ${esc(r.learn)}.</span></p>
      <ul class="list">${[...r.need, ...r.nice].map(n => { const it = findFor(n); return `<li><b>${esc(n)}</b> <span class="soft small">${it ? 'have it' + (it.place ? ', ' + esc(low(it.place)) : '') : r.need.includes(n) ? 'need it' : 'optional'}</span></li>`; }).join('')}</ul>
      <p class="soft small">${neverWords().length ? `Leaves out: ${esc(neverWords().join(', '))}. ` : ''}Still read the label on anything you are allergic to.</p>
      <button class="main" data-do="startCook" data-id="${r.id}">Start cooking</button>
      ${r.missing.length ? `<button data-do="shopMissing" data-id="${r.id}">Put what is missing on the list</button>` : ''}`);
  },
  shopMissing(b) { const r = rankRecipes(3).find(x => x.id === b.dataset.id); closeSheet(); change('Added to the shopping list', () => r.missing.forEach(toShop)); },
  startCook(b) { audio ||= window.AudioContext ? new AudioContext() : null; cooking = { r: rankRecipes(3).find(x => x.id === b.dataset.id), i: 0, end: 0 }; stayAwake(); drawStep(); },
  stepNext() { cooking.i++; drawStep(); },
  stepBack() { cooking.i--; drawStep(); },
  startTimer(b) { audio?.resume(); cooking.end = Date.now() + b.dataset.value * 60000; clearInterval(clock); clock = setInterval(tickTimer, 500); tickTimer(); },
  cooked() {
    const used = [...new Set(cooking.r.have)];
    if (!used.length) { closeSheet(); return toast('You cooked.'); }
    openSheet(`<form data-submit="cookedSave">${sheetTop('You cooked')}<p>Tick anything you <b>finished</b>. Leave the rest alone.</p>
      <div>${used.map(i => `<label class="check"><input type="checkbox" name="gone" value="${i.id}"><span>${esc(i.name)}</span></label>`).join('')}</div>
      <label class="check"><input type="checkbox" id="rebuy" checked><span>Put those on the shopping list</span></label><button class="main">Done</button></form>`);
  },
  cookedSave(f) {
    const ids = [...f.querySelectorAll('[name=gone]:checked')].map(x => x.value), rebuy = $('rebuy').checked;
    closeSheet(); if (!ids.length) return;
    change('Kitchen updated', () => ids.forEach(id => { const it = S.items.find(i => i.id === id); if (it.qty <= 1 && rebuy) toShop(it.name); takeOne(it); }));
  },

  /* store screenshots */
  pickShots() { $('shotFiles').click(); },
  saveShots() {
    const rows = shots.map((f, n) => {
      if (!$('on' + n).checked) return null;
      const name = $('nm' + n).value.trim(), clipped = f.coupon && $('cp' + n).checked, typed = toNumber($('pr' + n).value), s = readSize($('sz' + n).value) || { size: 1, unit: 'ct' };
      const { brand, item } = name === f.name ? f : splitBrand(name);
      const reg = f.was || (clipped ? typed : 0);
      return { item, brand, ...s, store: $('st' + n).value.trim(), price: clipped ? f.coupon : typed, ...(reg ? { reg } : {}), deal: clipped ? 'Digital coupon (clip)' : f.deal, cond: clipped ? 'clip the coupon first' : f.cond, note: 'from a screenshot' };
    }).filter(Boolean);
    if (rows.some(o => !o.item || !o.store || !o.price)) return toast('One of the ticked ones is missing a name, price or store. Tap Fix it.');
    if (!rows.length) return toast('Nothing is ticked.');
    closeSheet(); change(`Saved ${rows.length} ${rows.length === 1 ? 'price' : 'prices'}`, () => rows.forEach(addDeal));
  },

  /* online recipes */
  searchTyped() { ACTIONS.searchOnline({ dataset: { value: $('onlineName').value.trim() } }); },
  async searchOnline(b) {
    const base = 'https://www.themealdb.com/api/json/v1/1/', w = b.dataset.value.replace(/^(fresh|canned|frozen) /, ''), show = o => { online = o; if ($('online')) $('online').innerHTML = onlineResults(); };
    show({ msg: 'Looking…' });
    try {                                                  // their database is picky about plurals, so try a few spellings
      for (const url of [`filter.php?i=${encodeURIComponent(w)}`, `filter.php?i=${encodeURIComponent(w + 's')}`, `filter.php?i=${encodeURIComponent(w + 'es')}`, `search.php?s=${encodeURIComponent(w)}`]) {
        const meals = (await getJson(base + url)).meals;
        if (Array.isArray(meals) && meals.length) return show({ meals: meals.slice(0, 20) });
      }
      show({ msg: `Nothing found for ${w}.` });
    } catch (e) { show({ msg: 'Could not reach the recipe site. The recipes above work without internet.' }); }
  },
  async openOnline(b) {
    openSheet(`${sheetTop('Recipe')}<p class="soft">Loading…</p>`);
    try {
      const m = (await getJson(`https://www.themealdb.com/api/json/v1/1/lookup.php?i=${encodeURIComponent(b.dataset.id)}`)).meals[0];
      const ings = Array.from({ length: 20 }, (_, i) => [m['strIngredient' + (i + 1)], m['strMeasure' + (i + 1)]]).filter(x => x[0]?.trim());
      const haveIt = n => goodFood().some(i => hasWord(i.name, low(n).replace(/s$/, '')) || Object.keys(INGREDIENTS).some(k => isIngredient(i, k) && isIngredient({ name: n }, k)));
      const bad = ings.map(x => x[0]).filter(n => neverWords().some(w => hasWord(n, w) || hasWord(w, n)) || Object.keys(INGREDIENTS).some(k => isIngredient({ name: n }, k) && isNever(k)));
      const link = /^https?:\/\//.test(m.strSource || '') ? m.strSource : '';
      if (!$('sheet').open) return;
      openSheet(`${sheetTop(esc(m.strMeal))}${bad.length ? `<p class="tag soon">On your never list: ${esc(bad.join(', '))}</p>` : ''}
        <ul class="list">${ings.map(([n, q]) => `<li class="row"><span><b>${esc(n)}</b> ${haveIt(n) ? '<span class="tag">have it</span>' : ''}</span><span class="soft small">${esc(q)}</span></li>`).join('')}</ul>
        ${m.strInstructions.split(/\r?\n/).map(s => s.trim()).filter(s => s && !/^step \d+$/i.test(s)).map(s => `<p>${esc(s)}</p>`).join('')}
        <p class="soft small">From TheMealDB. Check labels for anything you are allergic to.</p>${link ? `<a href="${esc(link)}" target="_blank" rel="noopener">Original recipe</a>` : ''}`);
    } catch (e) { openSheet(`${sheetTop('Recipe')}<p>Could not load it. Check your internet and try again.</p>`); }
  },

  /* money */
  addSpend(b) {
    const x = S.spend.find(i => i.id === b.dataset.id); form = { cat: x?.cat || CONFIG.spendCategories[0], id: x?.id };
    openSheet(`<form data-submit="saveSpend">${sheetTop(x ? 'Edit spending' : 'I spent something')}<label>How much<input id="sAmount" inputmode="decimal" autocomplete="off" placeholder="0.00" value="${x ? x.amount.toFixed(2) : ''}" required></label>
      ${chips('cat', CONFIG.spendCategories.map(c => [c, c]), form.cat)}
      <div class="two"><label>Where or what<input id="sNote" value="${esc(x?.note)}" placeholder="optional"></label><label>Day<input id="sDate" type="date" value="${x?.date || today()}" required></label></div>
      <button class="main">Save</button>${x ? `<button type="button" data-do="removeSpend" data-id="${x.id}">Remove it</button>` : ''}</form>`);
    if (!x) $('sAmount').focus();
  },
  saveSpend() {
    const amount = toNumber($('sAmount').value); if (!amount) return toast('Type an amount like 12.50.');
    const x = { id: form.id || newId(), amount, cat: form.cat, note: $('sNote').value.trim(), date: $('sDate').value || today() }, w = workTime(amount);
    closeSheet(); change(`Logged ${money(amount)}${w ? `, about ${w}` : ''}`, () => { S.spend = S.spend.filter(i => i.id !== x.id); S.spend.push(x); });
  },
  removeSpend(b) { closeSheet(); change('Removed', () => S.spend = S.spend.filter(i => i.id !== b.dataset.id)); },

  /* settings and backup */
  openSettings() {
    const s = S.set, opt = (v, l, cur) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${l}</option>`;
    openSheet(`<form data-submit="saveSettings">${sheetTop('Settings')}
      <div class="two"><label>Spending limit<input id="oBudget" inputmode="decimal" value="${s.budget || ''}" placeholder="100"></label><label>Resets every<select id="oPeriod">${opt('week', 'Week (Sunday)', s.period)}${opt('month', 'Month', s.period)}</select></label></div>
      <label>Never suggest these foods<input id="oNever" value="${esc(s.never)}" placeholder="shellfish, mushrooms"></label>
      <p class="soft small">Allergies, textures, anything. Separate with commas. This filters recipes but cannot read labels for you.</p>
      <div class="two"><label>Colors<select id="oTheme">${opt('', 'Same as phone', s.theme)}${opt('light', 'Light', s.theme)}${opt('dark', 'Dark', s.theme)}</select></label><label>Text<select id="oText">${opt('', 'Regular', s.text)}${opt('big', 'Bigger', s.text)}</select></label></div>
      <label>Barcode Report key (optional)<input id="oKey" value="${esc(s.brKey)}" placeholder="Paste your free key" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
      <p class="soft small">Lets the scanner recognize many more bath and house things. <a href="https://barcodereport.com/register" target="_blank" rel="noopener">Get a free key</a>. It stays on this phone and is left out of backups.</p>
      <label class="check"><input type="checkbox" id="oSound" ${s.timerSound ? 'checked' : ''}><span>Soft chime when a cooking timer ends</span></label>
      <button class="main">Save settings</button></form>
      <div class="card" style="padding:0"><h3>Locations</h3><p class="soft small">Where things are is only on this phone, never on GitHub. Other people who open the app see it empty.</p>
      ${locked() ? '<button data-do="askPass">Show locations</button>' : S.vault ? '<button data-do="hideLoc">Hide locations now</button><div class="two"><button data-do="setLock">Change passphrase</button><button data-do="dropLock">Turn the lock off</button></div>' : '<button data-do="setLock">Lock them with a passphrase</button>'}
      ${locked() ? '' : ['food', 'house'].flatMap(k => S.places[k].map(p => `<div class="row"><span>${esc(p)}</span><button data-do="dropPlace" data-kind="${k}" data-value="${esc(p)}">Remove</button></div>`)).join('')}</div>
      <div class="card" style="padding:0"><h3>Backup</h3><p class="soft small">Everything lives only on this phone. ${s.lastBackup ? `Last backup: ${nice(s.lastBackup)}.` : 'No backup yet.'} A backup file also moves your data to another phone, DealDish prices included. ${S.vault ? 'Locations inside it stay scrambled.' : 'It includes your locations in plain text, so keep it private or turn the lock on first.'}</p>
      <div class="two"><button data-do="backup">Save a backup</button><button data-do="restore">Restore one</button></div></div>
      <p class="soft small">Product names: Open Food Facts contributors (ODbL), <a href="https://myproduct.guru" target="_blank" rel="noopener">Data: ProductGuru</a>, openFDA, Open Library, Barcode Report. Recipes: TheMealDB.</p>`);
  },
  saveSettings() {
    const next = { budget: toNumber($('oBudget').value), period: $('oPeriod').value, never: $('oNever').value.trim(), theme: $('oTheme').value, text: $('oText').value, timerSound: $('oSound').checked, brKey: $('oKey').value.trim() };
    closeSheet(); change('Settings saved', () => Object.assign(S.set, next));
  },
  async backup() {
    await sealing;
    const pics = {};
    for (const id of usedPics()) if (PICS.has(id)) pics[id] = await toText(await (await fetch(PICS.get(id))).blob());
    const file = new File([JSON.stringify({ app: 'homebase', homebase: { ...forStorage(), set: { ...S.set, brKey: '' } }, dealdish: deals(), pics }, null, 1)], `homebase-backup-${today()}.json`, { type: 'application/json' });
    try {
      if (/iPhone|iPad/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
      S.set.lastBackup = today(); save(); toast('Backup file made. Keep it somewhere safe.');
    } catch (e) { if (e.name !== 'AbortError') toast('The backup did not save. Try again.'); }
  },
  restore() { $('importFile').click(); },

  /* pretend data */
  loadSample() {
    const add = (name, place, days, kind = 'food', extra = {}) => S.items.push({ id: newId(), name, place, kind, qty: 1, brand: '', size: '', note: '', code: '', sample: true, useBy: days === null ? '' : inDays(days), ...extra });
    S = { ...EMPTY(), vault: S.vault, places: S.places }; S.sample = true; S.set.budget = 120;
    add('Baby Spinach', 'Fridge', 2); add('Large Eggs', 'Fridge', 9, 'food', { size: '12 ct' }); add('Sharp Cheddar Cheese', 'Fridge', 4); add('Flour Tortillas', 'Counter', 6);
    add('Black Beans', 'Pantry', 400, 'food', { qty: 2 }); add('Spaghetti', 'Pantry', 300); add('Marinara Sauce', 'Pantry', 200); add('Creamy Peanut Butter', 'Pantry', 120);
    add('AA batteries', 'Desk', null, 'house', { note: 'top drawer' }); add('Coconut Shampoo', 'Bathroom', null, 'house'); add('Repair Conditioner', 'Bathroom', null, 'house', { qty: 3 }); add('Curl Conditioner', 'Bathroom', null, 'house', { qty: 2 }); add('Lavender Body Wash', 'Bathroom', null, 'house', { qty: 4 }); add('Laundry detergent', 'Laundry', null, 'house');
    ['Bananas', 'Garlic'].forEach(toShop); S.shop.forEach(x => x.sample = true);
    S.spend.push({ id: newId(), date: today(), amount: 38.42, cat: 'Groceries', note: 'Kroger', sample: true }, { id: newId(), date: today(), amount: 11.75, cat: 'Eating out', note: 'Lunch', sample: true });
    save(); draw(); scrollTo(0, 0);
  },
  /* only the pretend things go. Anything you added yourself stays. */
  clearSample() {
    change('Pretend data cleared', () => { for (const k of ['items', 'shop', 'spend']) S[k] = S[k].filter(x => !x.sample); if (S.set.budget === 120) S.set.budget = 0; S.sample = false;
      for (const k in S.keep) if (!countOf(k)) delete S.keep[k]; });
  },
};

/* One-time repair. An early version sorted some food by a stray word in its database category
   (trail mix became frozen vegetables). Clear those guesses so the better rules can sort them again. */
if (!S.set.kindsFixed) {
  const isIng = t => Object.keys(INGREDIENTS).some(n => low(n) === low(t));
  for (const x of [...S.items, ...Object.values(S.known)]) {
    if (!x.type || x.plain || !isIng(x.type)) continue;
    const better = guessKind(x.name, x.kind);
    if (low(better) !== low(x.type) && (better || x.type === 'Frozen vegetables')) x.type = '';
  }
  S.set.kindsFixed = true; save();
}

/* ---------- 8. START ----------
   One listener for the whole page. It finds the data-do name and runs it. */
document.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b) ACTIONS[b.dataset.do](b); });
document.addEventListener('submit', e => { const f = e.target; if (!f.dataset.submit) return; e.preventDefault(); ACTIONS[f.dataset.submit](f, e.submitter); });
document.addEventListener('input', e => {
  if (e.target.id === 'fName' || e.target.id === 'fType') showKind();
  if (e.target.id === 'search') { query = e.target.value; $('results').innerHTML = stuffResults(); } });
$('cam').addEventListener('close', stopCamera);            // the camera is only ever on while you can see it
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if ($('cam').open) $('cam').close(); }
  else if (cooking) stayAwake(); else if (!$('sheet').open) draw();   // a new day may have started
});
const homeToast = () => (document.querySelector('dialog[open]') || document.body).append($('toast'));
$('sheet').addEventListener('close', () => { if (!$('sheet').open) shotTurn++; homeToast(); cooking = null; clearInterval(clock); wake?.release?.(); wake = null; });
$('cam').addEventListener('close', homeToast);
$('photoFile').addEventListener('change', e => { const file = e.target.files[0]; e.target.value = ''; if (file) gotPhoto(file); });
document.addEventListener('error', e => { if (e.target.matches?.('img.thumb, img.bigpic')) e.target.remove(); }, true);   // a web picture that is gone just disappears
$('shotFiles').addEventListener('change', e => { const files = [...e.target.files]; e.target.value = ''; if (files.length) readShots(files); });
$('importFile').addEventListener('change', async e => {
  const file = e.target.files[0]; e.target.value = ''; if (!file) return;
  try {
    const d = JSON.parse(await file.text());
    if (d.app !== 'homebase' || !Array.isArray(d.homebase?.items)) throw 0;
    for (const [id, data] of Object.entries(d.pics || {})) if (/^data:image\//.test(data)) await savePic(await (await fetch(data)).blob(), id);
    if ($('sheet').open) closeSheet();
    const hadLock = !!S.vault;
    change('Backup restored', () => {
      const base = EMPTY(), key = S.set.brKey; S = { ...base, ...d.homebase, places: d.homebase.places || base.places, set: { ...base.set, ...d.homebase.set, brKey: key } };
      lockKey = null; remember(false);
      if (d.dealdish?.obs?.length) localStorage.setItem(DEAL_KEY, JSON.stringify(d.dealdish));
    });
    if (hadLock && !S.vault) toast('Restored. This backup had no lock, so turn it back on in Settings.', true);
  } catch (err) { toast('That file is not a Homebase backup. Nothing was changed.'); }
});
navigator.storage?.persist?.();                            // ask the phone not to throw our data away
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
draw();
/* Photos load a moment later, then the screen repaints with them. */
function usedPics() { return new Set([...S.items, ...S.shop, ...Object.values(S.known)].map(x => x.pic).filter(p => p && !/^https:/.test(p))); }
loadPics(S.items.length ? usedPics() : null).then(() => { if (PICS.size && !$('sheet').open) draw(); }).catch(() => {});
/* If this phone remembers the key, open the locations without asking. */
openRemembered().then(() => { if (S.vault && !$('sheet').open) draw(); });
