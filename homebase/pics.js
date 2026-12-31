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

/* Reads the words off a label. The biggest letters come first, because that is usually the name. */
async function readLabel(file) {
  const { data } = await (await getOcr()).recognize(await shrink(file, 1600));
  const seen = new Set();
  return data.lines.filter(l => l.confidence > 55)
    .map(l => ({ size: l.bbox.y1 - l.bbox.y0, text: l.text.replace(/[^\p{L}\p{N}&%'., -]/gu, '').replace(/\s+/g, ' ').trim() }))
    .filter(l => /\p{L}{3}/u.test(l.text) && !seen.has(l.text.toLowerCase()) && seen.add(l.text.toLowerCase()))
    .sort((a, b) => b.size - a.size).slice(0, 10).map(l => l.text);
}
