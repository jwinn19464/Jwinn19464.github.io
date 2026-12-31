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
  for (const ask of [askOpenFacts, ...(CONFIG.lookupHelper ? [askUpcItemDb] : [])]) {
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
           hint: (p.categories_tags || []).filter(c => c.startsWith('en:')).join(' ').replace(/en:|-/g, ' '),     // helps guess the kind when the name does not say
           kind: !p.product_type || p.product_type === 'food' ? 'food' : 'house' };
}
/* UPCitemdb. Much better for US shampoo, soap and house things, but it needs the helper (see settings.js). */
async function askUpcItemDb(code) {
  const p = (await getJson(`${CONFIG.lookupHelper}?upc=${code}`)).items?.[0];
  if (!p?.title) return null;
  const size = p.title.match(/(\d+(?:\.\d+)?)[ -]?(fl\.? ?oz|fluid ounces?|ounces?|oz|lbs?|ct|count|ml|g)\b\.?/i);
  const name = (size ? p.title.replace(size[0], '') : p.title).replace(/[\s,–-]+$/, '').replace(/\s+/g, ' ').trim();
  return { name, brand: p.brand || '', size: size ? size[0] : '', pic: https((p.images || []).find(u => /^https:/.test(u))),
           hint: (p.category || '').split('>').pop().trim(), kind: /^food/i.test(p.category || '') ? 'food' : 'house' };
}
