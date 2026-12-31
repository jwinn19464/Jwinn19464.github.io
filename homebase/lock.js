/* ============================================================
   lock.js  —  HIDING WHERE THINGS ARE
   ------------------------------------------------------------
   The same idea as the personal posts on your blog (blog.js):
     - A random key scrambles (encrypts) the locations, with AES-GCM.
     - Your passphrase, stretched with PBKDF2 (310,000 rounds), locks that key.
     - "Remember on this device" keeps the key here, so you do not have to type it.
   What gets scrambled: the place, the exact spot, notes, and your own place names.

   Even with no lock, none of this is on GitHub. It only lives on this phone.
   The lock is for someone who picks up your phone, or finds a backup file.
   ============================================================ */
const HIDDEN = ['place', 'spot', 'note'];
const KEY_STORE = 'homebase-lock-key';
const ROUNDS = 310000;
let lockKey = null;                                     // the opened key, only in memory
const locked = () => !!S.vault && !lockKey;

const toB64 = buf => { let s = ''; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b); return btoa(s); };
const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const random = n => crypto.getRandomValues(new Uint8Array(n));

async function passKey(pass, salt, rounds) {            // passphrase -> a key (slow on purpose, so guessing is slow too)
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: rounds, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const useRaw = raw => crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']);
async function scramble(key, bytes) { const iv = random(12); return { iv: toB64(iv), ct: toB64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes)) }; }
async function unscramble(key, box) { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(box.iv) }, key, fromB64(box.ct))); }

/* Pull just the hidden parts out of everything, and put them back again */
const pickHidden = o => Object.fromEntries(HIDDEN.filter(k => o[k]).map(k => [k, o[k]]));
const dropHidden = o => { const c = { ...o }; HIDDEN.forEach(k => delete c[k]); return c; };
const mapValues = (o, f) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v)]));
const gather = () => ({ items: Object.fromEntries(S.items.map(i => [i.id, pickHidden(i)])), known: mapValues(S.known, pickHidden), places: S.places });
function putBack(d) {
  S.items.forEach(i => { if (d.items[i.id]) Object.assign(i, { place: '', spot: '', note: '' }, d.items[i.id]); });
  Object.entries(d.known).forEach(([code, h]) => { if (S.known[code]) Object.assign(S.known[code], h); });
  S.places = d.places || S.places;
}
/* What gets written to storage. With a lock on, the readable copy has no locations in it. */
const forStorage = () => !S.vault ? S : { ...S, items: S.items.map(dropHidden), known: mapValues(S.known, dropHidden), places: undefined };

/* Scrambling takes a moment, so it runs right after each save, one at a time. */
let sealing = Promise.resolve();
function seal() {
  return sealing = sealing.then(async () => {
    if (!S.vault || !lockKey) return;
    const vault = S.vault, box = await scramble(lockKey, new TextEncoder().encode(JSON.stringify(gather())));
    if (S.vault !== vault || !lockKey) return;
    S.vault = { ...vault, data: box };
    try { localStorage.setItem(KEY, JSON.stringify(forStorage())); } catch (e) {}
  }).catch(() => toast('The locations did not save. Try that again.'));
}

const remember = async on => { try { on ? localStorage.setItem(KEY_STORE, toB64(await crypto.subtle.exportKey('raw', lockKey))) : localStorage.removeItem(KEY_STORE); } catch (e) {} };
const remembered = () => readRaw(KEY_STORE);
/* Turn the lock on, or change the passphrase. Both make a brand new key, so an old one stops working. */
async function setPassphrase(pass, keepHere) {
  const raw = random(32), salt = random(16), key = await useRaw(raw);
  const vault = { v: 1, kdf: { salt: toB64(salt), rounds: ROUNDS }, wrapped: await scramble(await passKey(pass, salt, ROUNDS), raw) };
  vault.data = await scramble(key, new TextEncoder().encode(JSON.stringify(gather())));
  lockKey = key; S.vault = vault; before = null; await remember(keepHere); save();
}
async function openWith(key) { const d = JSON.parse(new TextDecoder().decode(await unscramble(key, S.vault.data))); lockKey = key; putBack(d); before = null; save(); }
async function openWithPass(pass, keepHere) {
  const v = S.vault, raw = await unscramble(await passKey(pass, fromB64(v.kdf.salt), v.kdf.rounds), v.wrapped);   // fails if it is wrong
  await openWith(await useRaw(raw)); await remember(keepHere);
}
async function openRemembered() { const k = remembered(); if (locked() && k) try { await openWith(await useRaw(fromB64(k))); } catch (e) { remember(false); } }
async function hideNow() {
  await seal(); lockKey = null; before = null; await remember(false);
  S.items = S.items.map(dropHidden); S.known = mapValues(S.known, dropHidden); S.places = { food: [], house: [] };
}
