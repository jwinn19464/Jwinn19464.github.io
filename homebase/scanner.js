/* ============================================================
   scanner.js  —  CAMERA IN, PRODUCT NAME OUT
   ------------------------------------------------------------
   Two jobs:
     1. startCamera()  watches the camera until it sees a barcode.
     2. lookUp(code)   asks free online databases what that barcode is.
   ============================================================ */

let camera = null;      // the live camera stream, or null when it is off
let detector = null;    // the thing that finds barcodes in a picture

/* Android's Chrome can read barcodes by itself. iPhones cannot, so there we load
   a helper library from the lib/ folder that does the same job. */
async function getDetector() {
  if (detector) return detector;
  const formats = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
  if ('BarcodeDetector' in window) {
    try {
      const can = await BarcodeDetector.getSupportedFormats();
      if (formats.every(f => can.includes(f))) return detector = new BarcodeDetector({ formats });
    } catch (e) { /* fall through to the library */ }
  }
  if (!window.BarcodeDetectionAPI) {
    await new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = 'lib/barcode-detector.js'; s.onload = ok; s.onerror = no;
      document.head.append(s);
    });
  }
  const wasm = new URL('lib/zxing_reader.wasm', location.href).href;
  BarcodeDetectionAPI.prepareZXingModule({ overrides: { locateFile: (p, pre) => p.endsWith('.wasm') ? wasm : pre + p } });
  return detector = new BarcodeDetectionAPI.BarcodeDetector({ formats });
}

/* Turns the camera on and calls onFound('0123...') once, after reading the SAME
   number twice in a row. (One reading alone is sometimes wrong.) */
let cameraTurn = 0;     // goes up every time the camera starts or stops
async function startCamera(video, onFound) {
  stopCamera();
  const turn = cameraTurn;
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false, video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } });
  if (turn !== cameraTurn) { stream.getTracks().forEach(t => t.stop()); return; }  // she closed it while it was starting
  camera = stream;
  video.srcObject = stream;
  await video.play();
  const eye = await getDetector();
  let last = '';
  const look = async () => {
    if (turn !== cameraTurn) return;
    try {
      const found = (await eye.detect(video))[0];
      if (turn !== cameraTurn) return;
      if (found) {
        const code = tidyCode(found.rawValue, found.format);
        if (code === last) { stopCamera(); navigator.vibrate?.(60); onFound(code); return; }
        last = code;
      }
    } catch (e) { /* a blurry frame is fine, just look again */ }
    setTimeout(look, 120);
  };
  look();
}

function stopCamera() {
  cameraTurn++;
  camera?.getTracks().forEach(t => t.stop());
  camera = null;
}

/* The flashlight, on phones that allow it. Returns true if it worked. */
async function setTorch(on) {
  const track = camera?.getVideoTracks()[0];
  if (!track?.getCapabilities?.().torch) return false;
  await track.applyConstraints({ advanced: [{ torch: on }] });
  return true;
}

/* The same product can show up as 12 or 13 digits. Make them always match. */
function tidyCode(raw, format) {
  let c = String(raw).replace(/\D/g, '');
  if (format === 'upc_e' && c.length === 8) {           // small cans use a squashed code; unsquash it
    const d = c.slice(1, 7), x = d[5];
    const mid = x <= '2' ? d.slice(0, 2) + x + '0000' + d.slice(2, 5)
              : x === '3' ? d.slice(0, 3) + '00000' + d.slice(3, 5)
              : x === '4' ? d.slice(0, 4) + '00000' + d[4]
              : d.slice(0, 5) + '0000' + x;
    c = c[0] + mid + c[7];
  }
  return c.length === 13 && c[0] === '0' ? c.slice(1) : c;
}

async function getJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(9000) });
  if (!res.ok && res.status !== 404) throw new Error('HTTP ' + res.status);
  return res.json();
}

/* Returns { name, brand, size, kind, hint, pic } or null if nobody knows this barcode.
   Throws an error only if nothing could be reached at all, so the app can say so. */
async function lookUp(code) {
  if (/^97[89]\d{10}$/.test(code)) {                    // 978 or 979 at the start means it is a book
    const book = (await getJson(`https://openlibrary.org/search.json?isbn=${code}&fields=title,author_name`)).docs?.[0];
    return book ? { name: book.title, brand: book.author_name?.[0] || '', size: '', kind: 'house' } : null;
  }
  let answered = false;                                 // try each place in turn until one knows it
  for (const ask of [askOpenFacts, askFda, askBarcodeReport, askProductGuru]) {
    try { const p = await ask(code); answered = true; if (p) return p; } catch (e) { /* that one is down or busy, try the next */ }
  }
  if (!answered) throw new Error('offline');
  return null;
}
const https = url => /^https:\/\//.test(url || '') ? url : '';

/* Open Food Facts and its sister sites. Best for groceries. */
async function askOpenFacts(code) {
  const p = (await getJson(`https://world.openfoodfacts.org/api/v2/product/${code}?product_type=all&fields=product_name,brands,quantity,product_type,categories_tags,image_front_small_url`)).product;
  if (!p?.product_name) return null;
  return { name: p.product_name.trim(), brand: (p.brands || '').split(',')[0].trim(), size: (p.quantity || '').trim(), pic: https(p.image_front_small_url),
           hint: (p.categories_tags || []).filter(c => c.startsWith('en:')).map(c => c.slice(3).replace(/-/g, ' ')).join('|'),     // helps guess the kind when the name does not say
           kind: !p.product_type || p.product_type === 'food' ? 'food' : 'house' };
}
const thirteen = code => code.padStart(13, '0');        // some places want every barcode written with 13 digits
/* Store titles are long. "Aveeno Body Wash with Oat, Gentle, 33 Fl Oz" -> name "Aveeno Body Wash with Oat", size "33 Fl Oz" */
function tidyTitle(title) {
  const size = title.match(/(\d+(?:\.\d+)?)[ -]?(fl\.? ?oz|fluid ounces?|ounces?|oz|lbs?|ct|count|ml|g)\b\.?/i);
  let name = title.replace(/[®™©]/g, '').replace(/\s+/g, ' ').trim();
  if (name.length > 45) name = name.split(/,\s/)[0];
  if (size) name = name.replace(size[0], '');
  return { name: name.replace(/[\s,–(-]+$/, '').trim(), size: size ? size[0] : '' };
}

/* The US Food and Drug Administration. Lotions, sunscreen, deodorant, toothpaste, dandruff shampoo, medicine-cabinet things. */
async function askFda(code) {
  const p = (await getJson(`https://api.fda.gov/drug/label.json?search=openfda.upc:%22${thirteen(code)}%22&limit=1`)).results?.[0], name = p?.openfda?.brand_name?.[0];
  if (!name) return null;
  const label = (p.package_label_principal_display_panel || []).join(' ');
  const nice = name.toLowerCase().replace(/(^|[\s-])\p{L}/gu, c => c.toUpperCase());
  return { name: nice, brand: nice.split(' ')[0], size: tidyTitle(label).size, kind: 'house', hint: name + ' ' + label.slice(0, 400) };
}

/* Barcode Report. The best one for shampoo, soap and house things, but it needs a free key, which you paste in Settings. */
async function askBarcodeReport(code) {
  const key = S.set.brKey; if (!key) return null;
  const res = await fetch(`https://barcodereport.com/api/v2/products/${code}`, { headers: { 'X-API-Key': key }, signal: AbortSignal.timeout(9000) });
  if (res.status === 404) return null;
  if (res.status === 401) toast('Barcode Report did not accept your key. Check it in Settings.');
  if (res.status === 402) toast('Your free Barcode Report lookups are used up for this month.');
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const p = (await res.json()).product;
  if (!p?.title) return null;
  const t = tidyTitle(p.title), brand = p.brand && low(p.title).includes(low(p.brand)) ? p.brand : t.name.split(' ')[0];
  const food = /food|grocer|beverage|drink|snack|dairy|cheese|meat|produce|frozen|candy|bakery|pantry|cereal/i.test(p.category || '');
  return { ...t, brand, pic: https(p.image_url), hint: p.category || '', kind: food && !/pet|personal|household/i.test(p.category) ? 'food' : 'house' };
}

/* ProductGuru. No key needed. Knows a lot, but the names can be vague. */
async function askProductGuru(code) {
  const p = await getJson(`https://myproduct.guru/lookup/${code}.json`);
  if (!p.found || !p.name) return null;
  const t = tidyTitle(p.name), brand = p.brand || '', hint = /^[\x20-\x7e]*$/.test(p.category_name || '') ? p.category_name || '' : '';
  if (brand && !low(t.name).includes(low(brand))) t.name = brand + ' ' + t.name;
  return { ...t, brand, hint, kind: guessKind(t.name + ' ' + hint, 'house') || !guessKind(t.name, 'food') ? 'house' : 'food' };
}
