/* ============================================================
   screenshots.js  —  STORE SCREENSHOT IN, PRICES OUT
   ------------------------------------------------------------
   Everything here happens on the phone. No picture is sent anywhere.
     1. cleanImage()   makes the picture plain black text on white
     2. readImage()    OCR: turns the picture into lines of text,
                       each with a position (y = how far down, 0 to 1)
     3. findPrices()   the detective: which number is THE price?
   If a store redesigns its app, step 3 is the part to fix.
   ============================================================ */

/* Kroger puts black text on yellow tags on a black page, which confuses OCR.
   So: flip dark pages to light, but leave the yellow tags unflipped. */
function cleanImage(bitmap) {
  const w = bitmap.width, h = bitmap.height;
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0);
  const img = ctx.getImageData(0, 0, w, h), px = img.data;
  const isYellow = i => px[i] > 195 && px[i + 1] > 180 && px[i + 2] < 165 && px[i] - px[i + 2] > 60;

  let sum = 0, n = 0;                                   // is this a dark page? average the brightness
  for (let i = 0; i < px.length; i += 4 * 97) { sum += px[i] + px[i + 1] + px[i + 2]; n += 3; }
  const dark = sum / n < 110;

  /* Find the yellow tags: groups of touching yellow squares on a coarse grid. */
  const S = 6, gw = Math.floor(w / S), gh = Math.floor(h / S), seen = new Uint8Array(gw * gh), tags = [];
  const yellowAt = (x, y) => isYellow((y * S * w + x * S) * 4);
  if (dark) for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    if (seen[y * gw + x] || !yellowAt(x, y)) continue;
    const box = [x, y, x, y], todo = [[x, y]]; let count = 0; seen[y * gw + x] = 1;
    while (todo.length) {
      const [cx, cy] = todo.pop(); count++;
      box[0] = Math.min(box[0], cx); box[1] = Math.min(box[1], cy); box[2] = Math.max(box[2], cx); box[3] = Math.max(box[3], cy);
      for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]])
        if (nx >= 0 && ny >= 0 && nx < gw && ny < gh && !seen[ny * gw + nx] && yellowAt(nx, ny)) { seen[ny * gw + nx] = 1; todo.push([nx, ny]); }
    }
    const bw = (box[2] - box[0] + 1), bh = (box[3] - box[1] + 1);
    if (bw * S > w * .08 && bw * S < w * .4 && bh * S > h * .015 && bh * S < h * .07 && count > bw * bh * .4) tags.push(box.map(v => v * S));
  }

  for (let y = 0, i = 0; y < h; y++) {
    const rowTags = tags.filter(t => y >= t[1] && y <= t[3] + S);
    for (let x = 0; x < w; x++, i += 4) {
      const inTag = rowTags.some(t => x >= t[0] && x <= t[2] + S);
      let v = .3 * px[i] + .59 * px[i + 1] + .11 * px[i + 2];
      const isOrange = px[i] > 140 && px[i + 1] > 55 && px[i + 1] < 120 && px[i + 2] < 60;    // Kroger's coupon bar
      if (inTag || !dark) { if (isYellow(i)) v = 255; } else v = isOrange ? 255 : 255 - v;
      px[i] = px[i + 1] = px[i + 2] = v;
    }
  }
  ctx.putImageData(img, 0, 0);
  return { canvas, tags, S };
}

let ocr = null;
async function getOcr() {
  if (ocr) return ocr;
  if (!window.Tesseract) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'lib/ocr/tesseract.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
  const here = new URL('lib/ocr', location.href).href;
  const w = await Tesseract.createWorker('eng', 1, { workerPath: here + '/worker.min.js', corePath: here, langPath: here, workerBlobURL: false, cacheMethod: 'none' });
  await w.setParameters({ tessedit_pageseg_mode: '11' });     // 11 = "text is scattered around", like an app screen
  return ocr = w;
}
async function readImage(file) {
  const bmp = await createImageBitmap(file), { canvas, tags, S } = cleanImage(bmp), w = canvas.width, h = canvas.height, eye = await getOcr();
  const { data } = await eye.recognize(canvas);
  const lines = data.lines.filter(l => l.confidence > 20).map(l => ({ text: l.text.trim(), x: l.bbox.x0 / w, y: l.bbox.y0 / h, y1: l.bbox.y1 / h }));
  /* Look again at each yellow tag, bigger and alone. The cents are tiny and raised, so they get missed the first time. */
  if (tags.length) {
    await eye.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: '$0123456789.' });
    const zoom = async (x, y, cw, ch) => {
      const big = Object.assign(document.createElement('canvas'), { width: cw * 2 + 80, height: ch * 2 + 80 }), c = big.getContext('2d');
      c.fillStyle = '#fff'; c.fillRect(0, 0, big.width, big.height); c.drawImage(canvas, x, y, cw, ch, 40, 40, cw * 2, ch * 2);
      return (await eye.recognize(big)).data.text.trim();
    };
    for (const [x0, y0, x1, y1] of tags) {
      const cut = S * 2, price = toPrice(await zoom(x0 + cut, y0 + cut, x1 - x0 - cut * 2 + S, y1 - y0 - cut * 2 + S));
      if (!price) continue;
      const was = toPrice(await zoom(x1 + S + 4, y0, Math.round(w * .1), Math.round((y1 - y0) * .75)));
      for (let i = lines.length - 1; i >= 0; i--) if (lines[i].y * h > y0 - 20 && lines[i].y1 * h < y1 + 20 && lines[i].x * w < x1 && lines[i].x * w > x0 - 20) lines.splice(i, 1);
      lines.push({ text: '$' + price.toFixed(2), x: x0 / w, y: y0 / h, y1: y1 / h, was });
    }
    await eye.setParameters({ tessedit_pageseg_mode: '11', tessedit_char_whitelist: '' });
  }
  return lines.sort((a, b) => a.y - b.y);
}

/* "$4.99" -> 4.99.  "$499" -> 4.99 too, because raised cents lose their dot. */
function toPrice(text) {
  const m = String(text || '').match(/\$?\s?(\d{1,4})(?:[.,](\d{2}))?(?!\d)/);
  if (!m) return 0;
  return m[2] ? +(m[1] + '.' + m[2]) : m[1].length >= 3 ? +m[1] / 100 : 0;
}

/* ---------- THE DETECTIVE ---------- */
const JUNK = /^(add to (list|cart)|save to list|buy (again|now)|sponsored|snap |low stock|in stock|shipping|save with|save up to|save \$|options from|of equal|valid |pickup|delivery|aisle|buy \d|\W*(produce|aisle \d+.*)$|everyday low|weekly digital|now \$|best seller|rollback|clearance)/i;
const isPriceLine = t => /^(now\s*)?\$\s?\d+([.,]\d{2})?\s*$/i.test(t);
const fixSize = t => t.replace(/\b0[zZ]\b/g, 'oz').replace(/\[|\|/g, '/').replace(/\boz\.? ?(bot|btl)\b/gi, 'fl oz');   // a bottle's ounces are fluid ounces
/* All the sizes in a piece of text, e.g. "4 ct / 13 oz" -> both */
const allSizes = t => fixSize(t || '').split(/[\/(),]/).map(p => readSize(p.replace(/(\d)-(?=[a-z])/gi, '$1 '))).filter(Boolean);

function whichStore(lines) {
  const all = lines.map(l => l.text).join('\n'), score = {
    Kroger: (all.match(/SNAP E|Save to List|Kroger Delivery|Weekly Digital Deal|Item Availability/g) || []).length,
    Walmart: (all.match(/Search Walmart|Sparky|Save with W|My Items|at Walmart|Price when purchased/g) || []).length,
    Publix: (all.match(/Weekly ad|Shop Online|Publix|equal or lesser|Instacart/g) || []).length };
  const best = Object.keys(score).sort((a, b) => score[b] - score[a])[0];
  return score[best] ? best : '';
}
/* A long shop title -> something short enough to read */
function tidyName(parts) {
  let n = parts.join(' ').replace(/[®™©]/g, '').replace(/\s+/g, ' ').trim();
  n = n.split(/,\s|\s[–—-]\s/)[0];
  if (/(\.\.\.|…)$/.test(n)) n = n.replace(/\s*\S*(\.\.\.|…)$/, '');     // drop the word that got cut off
  return n.replace(/[\s–—,-]+$/, '').trim();
}
function splitBrand(name, brand) {
  const known = [...CONFIG.storeBrands].sort((a, b) => b.length - a.length).find(b => low(name).startsWith(b + ' '));
  if (known) return { brand: '', item: name.slice(known.length).trim() };       // blank = "store brand" in DealDish
  if (brand) return CONFIG.storeBrands.includes(low(brand)) ? { brand: '', item: name } : { brand, item: low(name).startsWith(low(brand) + ' ') ? name.slice(brand.length).trim() : name };
  const [first, ...rest] = name.split(' ');
  return rest.length ? { brand: first, item: rest.join(' ') } : { brand: '', item: name };
}

/* Lines -> [{ name, price, was, size, unit, deal, cond, coupon, sure }] plus how many products showed no price */
function findPrices(allLines) {
  const store = whichStore(allLines);
  /* The top is the clock, your cart total and your address. The bottom is menu buttons. Ignore both. */
  const L = allLines.filter(l => l.y > (store === 'Walmart' ? .17 : .125) && l.y < (store === 'Publix' ? .945 : .925) && /[a-z0-9]{2}/i.test(l.text));
  const found = []; let noPrice = 0;
  const near = (a, b) => Math.abs(a.x - b.x) < .03;
  const add = (o, parts, sizeText, unitLine, brand) => {
    const name = tidyName(parts); if (!name || !(o.price > 0)) return;
    const u = unitLine && fixSize(unitLine.text).match(/\$?(\d*\.\d+)\s?\/\s?([a-z ]+)/i), sizes = allSizes(sizeText || '');
    let size = sizes[0];
    if (u) size = sizes.find(s => s.unit === low(u[2])) || sizes[0];
    const checks = u && size && size.unit === low(u[2]) ? Math.abs(o.price / size.size - +u[1]) < .012 : null;   // does price ÷ size match the store's own math?
    found.push({ store, deal: '', cond: '', was: 0, ...splitBrand(name, brand), name, size: size?.size || 0, unit: size?.unit || '', sure: checks === true, wrong: checks === false, ...o });
  };

  if (store === 'Publix') {
    const detail = L.find(l => /^\d+ for \$/i.test(l.text) && l.x > .32);
    L.forEach((l, i) => {
      const multi = l.text.match(/(\d+) for \$\s?(\d+(?:\.\d{2})?)/i), bogo = /buy 1 get 1/i.test(l.text), plain = isPriceLine(l.text);
      if (l.text.match(/add to list/i) && !detail) {                      // count products with no price at all
        const above = L.slice(0, i).filter(k => k.x > .2), from = above.map(k => /add to list/i.test(k.text)).lastIndexOf(true);
        if (!above.slice(from + 1).some(k => /for \$|buy 1 get 1/i.test(k.text) || isPriceLine(k.text)) && above.slice(from + 1).some(k => near(k, { x: .28 }))) noPrice++;
      }
      if (!multi && !bogo && !plain) return;
      let words = [], sizeText = '', upTo = null;
      if (detail) {
        const below = L.slice(i + 1).filter(k => !JUNK.test(k.text) && k.x < .6 && k.x > .1);
        words = [below[0]?.text || '']; sizeText = below[1]?.text || '';
      } else for (let k = i - 1; k >= 0 && l.y - L[k].y < .15; k--) {     // walk up from the deal to the name
        const t = L[k].text; if (L[k].x < .25 || L[k].x > .33) continue;
        if (/save up to/i.test(t)) { upTo = t; continue; }
        if (/^\W*\w?\W*(produce|aisle|deli|bakery|meat|dairy|frozen|seafood)\b/i.test(t) || /add to list|results|^valid|equal or/i.test(t)) break;
        if (/^save/i.test(t)) continue;
        if (!words.length && !sizeText && allSizes(t).length && /^\d/.test(t)) sizeText = t; else words.unshift(t);
      }
      const valid = L.slice(i, i + 5).find(k => /valid/i.test(k.text))?.text.replace(/- (\d)(\d)$/, '- $1/$2').match(/(\d+\/\d+)\s*-\s*(\d+\/\d+)?/), until = valid?.[2] ? `ends ${valid[2]}` : '';
      if (multi) add({ price: +(multi[2] / multi[1]).toFixed(2), deal: `Multi-buy (e.g. 2 for $5)`, cond: [`${multi[1]} for $${(+multi[2]).toFixed(2)}`, until].filter(Boolean).join(', '), sure: true }, words, sizeText);
      else if (bogo && upTo) { const reg = toPrice(upTo); add({ price: +(reg / 2).toFixed(2), was: reg, deal: 'BOGO', cond: ['each when you buy 2', until].filter(Boolean).join(', ') }, words, /\bLB\b/.test(upTo) ? '1 lb' : ''); }
      else if (plain) add({ price: toPrice(l.text) }, words, sizeText);
    });
    return { store, found, noPrice };
  }

  const oneProduct = L.some(l => /^(now \$|visit the .+ store|pack size:|count per pack:|actual color:|size:)/i.test(l.text));
  if (store === 'Walmart' && (oneProduct || !L.some(l => l.x > .4 && l.x < .6 && isPriceLine(l.text)))) {      // one product filling the screen
    const now = L.find(l => /^now\s*\$/i.test(l.text)), prices = L.filter(l => isPriceLine(l.text));
    const p = now || prices.filter(l => l.y > .75).at(-1) || prices.sort((a, b) => (b.y1 - b.y) - (a.y1 - a.y))[0];
    let block = [], best = [];                                            // the title is the longest run of close-together lines on the left
    for (const l of L.filter(l => l.x < .06 && !isPriceLine(l.text) && !now?.text.includes(l.text))) {
      if (/:/.test(l.text) || /^visit the/i.test(l.text)) { block = []; continue; }
      const last = block.at(-1);
      block = last && l.y - last.y < .024 ? [...block, l] : [l];
      if (block.map(b => b.text).join().length > best.map(b => b.text).join().length) best = block;
    }
    const title = best.filter(l => l.text.length > 6).map(l => l.text), all = L.map(l => l.text).join('\n'), count = all.match(/count per pack:\s*(\d+)/i);
    const save = all.match(/you\s?save\s*\$\s?(\d+(?:\.\d{2})?)/i), brand = all.match(/visit the (.+?) store/i)?.[1], price = p ? toPrice(p.text) : 0;
    add({ price, was: save ? +(price + +save[1]).toFixed(2) : 0, deal: /clearance/i.test(all) ? 'Clearance' : save ? 'Sale' : '', sure: !!price },
      title, count ? count[1] + ' ct' : title.join(' ').match(/[\d.]+ ?(count|fl oz|oz|lb|ct|gal)\b/i)?.[0] || '1 ct', null, brand);
    return { store, found, noPrice };
  }

  /* Kroger, and Walmart search results: price first, then the name under it */
  L.forEach((l, i) => {
    if (!isPriceLine(l.text)) return;
    const words = []; let sizeText = '', unitLine = null, coupon = 0;
    for (const k of L.slice(i + 1)) {
      if (isPriceLine(k.text) && k.x < l.x + .05 && k.y - l.y1 > .02) break;
      if (k.y - l.y > .32) break;
      const c = k.text.match(/coupon:?\s*\$\s?(\d+[.,]\d{2})/i); if (c) { coupon = toPrice(c[1]); continue; }
      if (!near(k, l) || (sizeText && store !== 'Walmart')) continue;
      if (/^\$?\d*\.\d+\s?\/\s?\w/.test(k.text)) { unitLine = k; continue; }
      if (JUNK.test(k.text) || k.y1 - k.y < .008) { if (words.length) sizeText ||= ' '; continue; }
      if (sizeText) continue;
      if (/^\d+(\.\d+)?\s*(ct|oz|0z|lb|slices|fl|gal)\b/i.test(k.text)) sizeText = k.text;
      else if (!words.length || k.y - L.find(m => m.text === words.at(-1)).y < .045) words.push(k.text);
      else sizeText = ' ';
    }
    const full = words.join(' ');
    if (!sizeText.trim()) sizeText = [full.split(/\s[–—-]\s/)[1]].find(t => allSizes(t).length) || full.match(/[\d.]+ ?(count|fl oz|oz|lb|ct|gal)\b/i)?.[0] || (store === 'Walmart' ? '1 ct' : '');
    add({ price: toPrice(l.text), was: l.was > toPrice(l.text) ? l.was : 0, deal: l.was || l.tag ? 'Sale' : '', coupon, ...(store === 'Walmart' ? { sure: /\.\d{2}/.test(l.text) || L.some(k => k.text.includes(`from $${toPrice(l.text).toFixed(2)}`)) } : {}) }, words, sizeText, unitLine);
  });
  return { store, found, noPrice };
}
