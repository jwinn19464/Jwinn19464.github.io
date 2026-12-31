# Homebase: how to install it, change it, and learn it

## Put it on your phones

1. Put this whole `homebase` folder in your `jwinn19464.github.io` repo, next to `dealdish`.
2. **Samsung:** open `jwinn19464.github.io/homebase/` in Chrome, then menu > Add to Home screen > Install.
3. **iPhone:** open the same link in Safari, then Share > Add to Home Screen.

Each phone keeps its own data. To move data between them, use Settings > Save a backup, then Restore on the other one.

On the iPhone, the installed app and Safari also keep separate data, so DealDish opened in Safari will not see prices saved in the installed app.

## The whole app in four words

**T**ap, **C**hange, **S**ave, **D**raw. ("**T**his **C**ode **S**ucks **D**ick.")

You tap a button. A function changes the data. The data gets saved. The screen gets redrawn from the data. Every feature is that loop.

| File | What it is | Safe to mess with? |
|---|---|---|
| `settings.js` | Lists and words | Yes, start here |
| `recipes.js` | The cookbook | Yes |
| `style.css` | Colors and sizes | Yes |
| `app.js` | The brain | Yes, once you have done challenge 4 |
| `scanner.js` | Camera and barcode lookup | Later |
| `screenshots.js` | Reads prices from store screenshots | Later. If a store redesigns its app, fix `findPrices` |
| `lock.js` | The passphrase lock for locations | Read it, but leave it alone |
| `pics.js` | Photos of your things | Later |
| `sw.js`, `lib/` | Offline helper, scanner library | Leave alone |

## Challenges

Do one, then stop if you want. Each is one small edit with a result you can see. On GitHub, open the file, press the pencil, edit, and commit. Wait a minute or two, then reopen the app.

1. **Rename a spending category.** In `settings.js`, change `'Fun'` to something of yours. *Win: the new name shows up in Money.*
   Everything on GitHub is public, so never type where things are in your house into these files. Use **+ New place** inside the app, which stays on your phone.
2. **Repaint it.** In `style.css`, change the `--butter` color. *Win: the Scan button changes.*
3. **Add your own recipe.** In `recipes.js`, copy one `{ ... }` block, paste it below, and change the words. Give it a new `id`. *Win: it shows up in Cook.*
4. **Teach it a food.** Add `avocado: { words: ['avocado'] },` to `INGREDIENTS`, then use it in a recipe's `nice` list. *Win: a scanned avocado gets matched.*
5. **Change a rule.** In `app.js`, find `rankRecipes`. Change `3 * rescues.length` to `30 * rescues.length`. Before you run it, guess what will move. *Win: your guess was right, or you know why it was not.*
6. **Boss level: add a button.** On an item's edit panel, add a button that moves it to the Freezer. You need one `<button data-do="freeze" ...>` in `itemForm`, and one `freeze(b) { ... }` in `ACTIONS`. Copy how `removeItem` does it.

Broke it? GitHub keeps every old version: open the file, press History, and copy the last good one back.

## Mnemonics for the functions in app.js

| Function | What it does | Remember it as |
|---|---|---|
| `.find()` | Gives you the first match, or `undefined` | **F**inds the **F**irst **F**ucker, then **F**ucks off |
| `.filter()` | A new list with only the ones that pass | The bouncer. No pass, get the fuck out |
| `.map()` | A new list, same length, each thing changed | Every bitch gets a makeover, nobody gets dumped |
| `.some()` | True if at least one passes | Any ass will do |
| `.every()` | True only if all pass | All asses in seats |
| `.reduce()` | Boils a list down to one value | All that shit, one pile |
| `.push()` | Adds to the end of a list | Shoves its shit on the end |
| `JSON.stringify` / `JSON.parse` | Data to text / text to data | **S**tringify to **S**tash your shit, **P**arse to **P**ull it out |

## When you want a "real" iPhone app

Work through the challenges first, because the ideas carry over. Then learn Swift and SwiftUI. SwiftUI uses the same idea as this app: change the data and the screen redraws itself. Building an iPhone app normally needs Xcode, which only runs on a Mac.
