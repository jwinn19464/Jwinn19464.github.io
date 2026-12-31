/* ============================================================
   settings.js  —  THE SAFE FILE TO MESS WITH
   ------------------------------------------------------------
   Nothing in here is "logic". It is just lists and words the app
   reads when it starts. Change a word, save, reload, see it change.
   Rules: keep the quotes, keep the commas between things.
   ============================================================ */

const CONFIG = {
  appName: 'Homebase',

  // The places you can tap when you save something. Rename them to match your real home.
  places: {
    food:  ['Fridge', 'Freezer', 'Pantry', 'Counter'],
    house: ['Kitchen', 'Bathroom', 'Bedroom', 'Desk', 'Closet', 'Laundry'],
  },

  // Barcodes the free database does not know, added by hand. Copy a line to add your own.
  products: {
    '381371178537': { name: 'Aveeno Skin Relief Body Wash Fragrance-Free', brand: 'Aveeno', size: '33 fl oz', kind: 'house' },
  },

  // Web address of a small lookup helper, if you ever set one up. Empty means it is not used.
  // (UPCitemdb knows far more US products, but it refuses requests that come straight from a web page.)
  lookupHelper: '',

  // KINDS of things, so the app can say "Conditioner: 5, Shampoo: 1".
  // words: if the name contains one of these, it is that kind. The first match from the top wins.
  // You can also type any kind you like on an item. This list only saves you the typing.
  kinds: [
    { name: 'Shampoo',           words: ['shampoo', 'shampooing'], not: ['carpet', 'dog', 'cat', 'pet'] },
    { name: 'Conditioner',       words: ['conditioner'], not: ['air', 'fabric'] },
    { name: 'Body wash',         words: ['body wash', 'bodywash', 'shower gel'] },
    { name: 'Dish soap',         words: ['dish soap', 'dishwashing liquid', 'dish liquid'] },
    { name: 'Dishwasher pods',   words: ['dishwasher'] },
    { name: 'Hand soap',         words: ['hand soap', 'hand wash'] },
    { name: 'Bar soap',          words: ['bar soap', 'soap bar', 'beauty bar'] },
    { name: 'Face wash',         words: ['face wash', 'facial cleanser', 'face cleanser'] },
    { name: 'Lotion',            words: ['lotion', 'moisturizer', 'body cream'] },
    { name: 'Sunscreen',         words: ['sunscreen'] },
    { name: 'Deodorant',         words: ['deodorant', 'antiperspirant'] },
    { name: 'Toothpaste',        words: ['toothpaste'] },
    { name: 'Toothbrushes',      words: ['toothbrush'] },
    { name: 'Floss',             words: ['floss'] },
    { name: 'Mouthwash',         words: ['mouthwash'] },
    { name: 'Razors',            words: ['razor'] },
    { name: 'Pads and tampons',  words: ['tampon', 'maxi pad', 'panty liner'] },
    { name: 'Toilet paper',      words: ['toilet paper', 'bath tissue'] },
    { name: 'Paper towels',      words: ['paper towel'] },
    { name: 'Tissues',           words: ['tissue', 'kleenex'] },
    { name: 'Laundry detergent', words: ['detergent'] },
    { name: 'Trash bags',        words: ['trash bag', 'garbage bag'] },
    { name: 'Sponges',           words: ['sponge'] },
    { name: 'Cleaner',           words: ['cleaner', 'disinfecting'] },
    { name: 'Batteries',         words: ['battery', 'batteries'] },
    { name: 'Light bulbs',       words: ['light bulb'] },
    { name: 'Bandages',          words: ['bandage', 'band-aid'] },
  ],
  keepAtLeast: 2,   // house things: fewer than this is "running low". You can change it per kind in the app.
  plentyAt: 4,      // this many or more is "plenty, skip buying"

  // The "use by" shortcut buttons. days: null means "no date".
  useBy: [
    { label: '3 days',   days: 3 },
    { label: '1 week',   days: 7 },
    { label: '2 weeks',  days: 14 },
    { label: '1 month',  days: 30 },
    { label: '6 months', days: 182 },
    { label: 'No date',  days: null },
  ],

  // Food with this many days left (or fewer) shows up under "Eat first".
  eatFirstDays: 5,

  // Categories in the Money tab.
  spendCategories: ['Groceries', 'Eating out', 'Home', 'Fun', 'Health', 'Getting around', 'Other'],

  // The energy levels in Cook. 1 = barely any effort, 3 = a real cooking session.
  energy: { 1: 'Barely any', 2: 'Some', 3: 'Plenty' },

  // Things every kitchen is assumed to have, so recipes never complain about them.
  staples: ['salt', 'pepper', 'oil', 'water'],

  // DealDish treats store brands as the same thing at every store.
  // A brand on this list is saved to DealDish as "store brand".
  storeBrands: ['kroger', 'simple truth', 'publix', 'greenwise', 'great value', 'good & gather',
                'market pantry', 'kirkland signature', 'private selection', 'marketside', 'onn', 'equate', 'mainstays'],
};
