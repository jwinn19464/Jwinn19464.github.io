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
