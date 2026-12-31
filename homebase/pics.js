/* ============================================================
   pics.js  —  PICTURES OF YOUR THINGS
   ------------------------------------------------------------
   Photos are too big for the storage the rest of the app uses, so they
   live in a second one called IndexedDB, also only on this phone.
   An item only remembers the photo's id, like a coat check ticket.
   ============================================================ */
const PICS = new Map();       // id -> an address the <img> tag can show

const picDb = () => new Promise((ok, no) => {
  const r = indexedDB.open('homebase-pics', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('pics');
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function picStore(mode, doIt) {
  const db = await picDb();
  return new Promise((ok, no) => { const t = db.transaction('pics', mode), r = doIt(t.objectStore('pics')); t.oncomplete = () => { db.close(); ok(r.result); }; t.onerror = t.onabort = () => { db.close(); no(t.error); }; });
}
async function savePic(blob, id = 'p' + newId()) {
  const data = await blob.arrayBuffer();
  await picStore('readwrite', s => s.put(data, id));
  PICS.set(id, URL.createObjectURL(new Blob([data], { type: 'image/jpeg' })));
  return id;
}
/* At the start: load every photo, and throw out ones nothing uses any more. */
async function loadPics(used) {
  const ids = await picStore('readonly', s => s.getAllKeys());
  for (const id of ids) {
    if (used && !used.has(id)) { await picStore('readwrite', s => s.delete(id)); continue; }
    PICS.set(id, URL.createObjectURL(new Blob([await picStore('readonly', s => s.get(id))], { type: 'image/jpeg' })));
  }
}
/* Phone photos are huge. Shrink them so hundreds will fit. */
async function shrink(file, longest) {
  const bmp = await createImageBitmap(file), k = Math.min(1, longest / Math.max(bmp.width, bmp.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('no image')), 'image/jpeg', .82));
}
const toText = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });

/* Reads the words off a label. Returns { name, size, words }.
   The trick: on a package the brand and the product name are printed the biggest.
   So keep the lines at least a third as tall as the tallest one, and read them top to bottom. */
async function readLabel(file) {
  const { data } = await (await getOcr()).recognize(await shrink(file, 1600));
  /* Is this a screenshot of a UPCitemdb page? Then the exact name is printed under "Product Name Variations". */
  const listed = data.text.match(/name variations:?\s*\n+\s*1[.,]?\s*([^]+?)(?=\n\s*(?:2[.,]\s|\n|more info)|$)/i);
  if (listed) return { ...tidyTitle(listed[1].replace(/\s+/g, ' ')), words: [], page: true, code: tidyCode(data.text.match(/UPC\s+(\d{12,13})\s+has/i)?.[1] || '') };
  const seen = new Set();
  const lines = data.lines.map(l => ({ tall: l.bbox.y1 - l.bbox.y0, y: l.bbox.y0, sure: l.confidence, text: l.text.replace(/[^\p{L}\p{N}&%'., -]/gu, '').replace(/\s+/g, ' ').replace(/^[\s.,'-]+|[\s.,'-]+$/g, '') }))
    .filter(l => l.sure > 55 && /\p{L}{3}/u.test(l.text) && !seen.has(l.text.toLowerCase()) && seen.add(l.text.toLowerCase()));
  const clear = lines.filter(l => l.sure > 75 && !/^(new|value size|new look|bonus|free|\d+%.*)$/i.test(l.text)), tallest = Math.max(0, ...clear.map(l => l.tall));
  const name = clear.filter(l => l.tall >= tallest / 3).sort((a, b) => a.y - b.y).slice(0, 4).map(l => l.text).join(' ');
  const ml = data.text.match(/\((\d{2,4}) ?m[lL]\)/), oz = data.text.match(/net ?wt\.? ?(\d+(?:\.\d+)?) ?oz/i);
  return { name, size: ml ? ml[1] + ' ml' : oz ? oz[1] + ' oz' : '', words: lines.sort((a, b) => b.tall - a.tall).slice(0, 10).map(l => l.text) };
}
