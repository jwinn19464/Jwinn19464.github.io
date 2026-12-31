/* ============================================================
   recipes.js  —  THE COOKBOOK
   ------------------------------------------------------------
   Two lists live here:
     1. INGREDIENTS = how the app recognises food from its label.
     2. RECIPES     = the starter recipes, which work with no internet.
   To add your own recipe, copy one whole { ... } block, paste it
   under another one, and change the words.
   ============================================================ */

/* words: if the label contains one of these, it counts as this ingredient.
   not:   ...unless it also contains one of these (peanut butter is not butter).
   has:   allergens or foods hiding inside, so your "never suggest" list can catch them. */
const INGREDIENTS = {
  egg:        { words: ['egg'], not: ['noodle', 'roll', 'chocolate', 'nog', 'plant'] },
  butter:     { words: ['butter'], not: ['peanut', 'almond', 'cashew', 'cookie', 'body', 'nut', 'bean'], has: ['milk', 'dairy', 'lactose'] },
  milk:       { words: ['milk'], not: ['chocolate', 'coconut', 'condensed', 'bath'], has: ['dairy', 'lactose'] },
  cheese:     { words: ['cheese', 'cheddar', 'mozzarella', 'parmesan', 'monterey jack', 'queso'], not: ['cream', 'macaroni', 'cracker', 'cake', 'cottage'], has: ['milk', 'dairy', 'lactose'] },
  yogurt:     { words: ['yogurt', 'yoghurt'], has: ['milk', 'dairy', 'lactose'] },
  bread:      { words: ['bread', 'toast', 'bagel', 'sourdough', 'bun'], not: ['crumb', 'banana', 'ginger'], has: ['wheat', 'gluten'] },
  tortilla:   { words: ['tortilla', 'wrap'], not: ['chip', 'plastic', 'gift'], has: ['wheat', 'gluten'] },
  pasta:      { words: ['pasta', 'spaghetti', 'penne', 'rotini', 'linguine', 'fettuccine', 'macaroni', 'fusilli'], not: ['sauce', 'cheese'], has: ['wheat', 'gluten'] },
  rice:       { words: ['rice'], not: ['cake', 'vinegar', 'krispies', 'cooker', 'noodle', 'milk'] },
  oats:       { words: ['oat', 'oatmeal'], not: ['milk', 'bar', 'cookie'], has: ['gluten'] },
  beans:      { words: ['bean', 'black beans', 'pinto', 'chickpea', 'garbanzo'], not: ['green', 'jelly', 'coffee', 'vanilla'] },
  tuna:       { words: ['tuna'], has: ['fish'] },
  chicken:    { words: ['chicken'], not: ['broth', 'stock', 'soup', 'noodle', 'bouillon', 'nugget'], has: ['poultry', 'meat'] },
  'ground beef': { words: ['ground beef', 'ground chuck', 'ground turkey', 'minced beef'], has: ['beef', 'meat', 'red meat'] },
  tofu:       { words: ['tofu'], has: ['soy'] },
  potato:     { words: ['potato'], not: ['chip', 'crisp', 'salad'] },
  onion:      { words: ['onion'], not: ['ring', 'powder', 'soup'] },
  garlic:     { words: ['garlic'], not: ['bread', 'salt', 'powder'] },
  spinach:    { words: ['spinach'], not: ['dip'] },
  'frozen vegetables': { words: ['vegetable', 'veggie', 'broccoli', 'pea', 'carrot', 'stir fry mix'], not: ['oil', 'broth', 'soup', 'burger'] },
  'canned tomatoes':   { words: ['diced tomato', 'crushed tomato', 'tomato sauce', 'marinara', 'pasta sauce'] },
  'fresh tomato':      { words: ['tomato'], not: ['diced', 'crushed', 'sauce', 'paste', 'soup', 'ketchup', 'canned'] },
  banana:     { words: ['banana'], not: ['bread', 'chip'] },
  'peanut butter': { words: ['peanut butter'], not: ['cup', 'cookie', 'cracker'], has: ['peanut', 'nut'] },
  mayo:       { words: ['mayo', 'mayonnaise'], has: ['egg'] },
  salsa:      { words: ['salsa', 'pico de gallo'], has: ['tomato'] },
  'soy sauce': { words: ['soy sauce', 'tamari'], has: ['soy', 'wheat', 'gluten'] },
  honey:      { words: ['honey', 'maple syrup'], not: ['mustard', 'nut', 'cereal'] },
  cinnamon:   { words: ['cinnamon'], not: ['roll', 'cereal', 'toast'] },
};

/* effort: 1, 2 or 3.   learn: the one cooking skill this teaches.
   need: must have.     nice: better with it, fine without it.
   steps: one action each. minutes adds a timer button to that step. */
const RECIPES = [
  { id: 'quesadilla', name: 'Bean and cheese quesadilla', effort: 1, time: 10, learn: 'Medium heat melts cheese before the outside burns',
    need: ['tortilla', 'cheese'], nice: ['beans', 'salsa'],
    steps: [
      { text: 'Put a dry pan on medium heat.' , minutes: 1 },
      { text: 'Lay a tortilla in the pan. Cover half of it with cheese. Add drained beans if you have them.' },
      { text: 'Fold it over. Cook until the bottom is golden.', minutes: 2 },
      { text: 'Flip it. Cook the other side until the cheese is melted.', minutes: 2 },
      { text: 'Turn the stove off. Cut it in wedges and eat.' } ] },
  { id: 'pb-banana-toast', name: 'Peanut butter banana toast', effort: 1, time: 5, learn: 'A no-cook meal still counts as a meal',
    need: ['bread', 'peanut butter'], nice: ['banana', 'honey', 'cinnamon'],
    steps: [
      { text: 'Toast the bread.' },
      { text: 'Spread peanut butter on it while it is still warm.' },
      { text: 'Slice a banana on top. Add honey or cinnamon if you like.' } ] },
  { id: 'oatmeal', name: 'Oatmeal with whatever is around', effort: 1, time: 5, learn: 'Twice as much liquid as oats, every time',
    need: ['oats'], nice: ['milk', 'banana', 'peanut butter', 'cinnamon', 'honey'],
    steps: [
      { text: 'Put half a cup of oats in a big bowl. Add 1 cup of milk or water and a pinch of salt. Use a bigger bowl than you think, because it bubbles up.' },
      { text: 'Microwave it, then let it sit for a minute.', minutes: 2 },
      { text: 'Stir. Too thick? Add a splash of milk or water. Put any toppings on.' } ] },
  { id: 'tuna-melt', name: 'Tuna melt', effort: 1, time: 10, learn: 'A lid traps heat and melts cheese fast',
    need: ['tuna', 'bread', 'cheese'], nice: ['mayo', 'onion'],
    steps: [
      { text: 'Drain the tuna. Mix it with a spoon of mayo if you have it, plus pepper.' },
      { text: 'Put a pan on medium-low heat with a little oil or butter.' },
      { text: 'Put the bread in the pan. Add tuna, then cheese on top. Cover with a lid or a plate that can take heat.', minutes: 4 },
      { text: 'When the cheese is melted, turn the stove off and eat.' } ] },
  { id: 'yogurt-bowl', name: 'Yogurt bowl', effort: 1, time: 3, learn: 'Something creamy, something sweet, something crunchy',
    need: ['yogurt'], nice: ['banana', 'oats', 'honey', 'peanut butter'],
    steps: [ { text: 'Put yogurt in a bowl.' }, { text: 'Add fruit, honey, or anything crunchy you have. Done.' } ] },
  { id: 'baked-potato', name: 'Microwave loaded potato', effort: 1, time: 12, learn: 'Poke holes so steam can get out',
    need: ['potato'], nice: ['cheese', 'butter', 'beans', 'salsa', 'yogurt'],
    steps: [
      { text: 'Wash the potato. Poke it about 8 times with a fork, so it does not burst.' },
      { text: 'Microwave it on a plate.', minutes: 5 },
      { text: 'Turn it over with a towel or oven mitt, because it is very hot. Microwave again until a fork slides in easily.', minutes: 3 },
      { text: 'Cut it open. Add salt and any toppings.' } ] },
  { id: 'scrambled-eggs', name: 'Soft scrambled eggs', effort: 2, time: 8, learn: 'Low heat makes eggs soft; high heat makes them rubbery',
    need: ['egg'], nice: ['butter', 'cheese', 'bread', 'spinach'],
    steps: [
      { text: 'Crack 2 or 3 eggs in a bowl. Add a pinch of salt. Beat with a fork until it is one color.' },
      { text: 'Put a pan on medium-low heat with a little butter or oil.', minutes: 1 },
      { text: 'Pour in the eggs. Wait until the edges look solid, then push them slowly toward the middle. Keep doing that.' },
      { text: 'Stop when there is no runny liquid egg left. Take the pan off the heat and serve right away.' } ] },
  { id: 'fried-rice', name: 'Egg fried rice', effort: 2, time: 15, learn: 'Cold rice fries; fresh rice turns to mush',
    need: ['rice', 'egg'], nice: ['frozen vegetables', 'soy sauce', 'garlic', 'onion'],
    steps: [
      { text: 'You need cooked rice. Cold leftover rice from the fridge works best, if it was refrigerated soon after cooking and is under 4 days old.' },
      { text: 'Heat a spoon of oil in a big pan on medium-high. Cook any onion, garlic or frozen vegetables until hot.', minutes: 4 },
      { text: 'Push everything to one side. Crack 2 eggs in the empty side and stir until they are fully set.' },
      { text: 'Add the rice. Break up the clumps. Leave it alone for a bit so it gets crispy and steaming hot.', minutes: 3 },
      { text: 'Add a spoon of soy sauce around the edge of the pan. Stir and taste.' } ] },
  { id: 'pasta-tomato', name: 'Pasta with tomato sauce', effort: 2, time: 20, learn: 'Pasta water makes sauce stick',
    need: ['pasta', 'canned tomatoes'], nice: ['garlic', 'onion', 'cheese', 'spinach', 'ground beef'],
    steps: [
      { text: 'Fill a big pot with water and put it on high heat with the lid on. Add a spoon of salt.' },
      { text: 'While it heats, warm a little oil in a pan on medium. Cook chopped onion or garlic until it smells good.', minutes: 3 },
      { text: 'Using ground meat? Add it now and cook until no pink is left (160°F for beef, 165°F for turkey). Skip this step if not.' },
      { text: 'Add the tomatoes and a pinch of salt. Let it bubble gently.', minutes: 10 },
      { text: 'When the water boils, add the pasta. Set the timer to the time on the box.', minutes: 9 },
      { text: 'Scoop out half a cup of the pasta water. Drain the pasta.' },
      { text: 'Mix the pasta into the sauce with a splash of that water. Add cheese if you have it.' } ] },
  { id: 'garlic-pasta', name: 'Garlic butter pasta', effort: 2, time: 15, learn: 'Garlic goes from golden to burnt in seconds',
    need: ['pasta', 'garlic', 'butter'], nice: ['cheese', 'spinach', 'chicken'],
    steps: [
      { text: 'Boil salted water. Cook the pasta for the time on the box.', minutes: 9 },
      { text: 'Slice 3 garlic cloves. Melt 2 spoons of butter in a pan on LOW heat.' },
      { text: 'Add the garlic. Stir until it is just pale gold, then take the pan off the heat right away.', minutes: 2 },
      { text: 'Save half a cup of pasta water, then drain the pasta.' },
      { text: 'Toss the pasta in the garlic butter with a splash of the water. Add spinach or cheese and let it wilt or melt.' } ] },
  { id: 'rice-beans', name: 'Rice and beans', effort: 2, time: 25, learn: 'Do not lift the lid while rice cooks',
    need: ['rice', 'beans'], nice: ['onion', 'garlic', 'salsa', 'cheese'],
    steps: [
      { text: 'Rinse 1 cup of white rice. Put it in a pot with 2 cups of water and a pinch of salt. Bring it to a boil.' },
      { text: 'Turn it to low and put the lid on. Do not peek.', minutes: 18 },
      { text: 'Meanwhile, cook chopped onion or garlic in a little oil on medium.', minutes: 5 },
      { text: 'Add a drained can of beans and a splash of water. Mash a few of them to make it creamy.', minutes: 5 },
      { text: 'Turn both off. Let the rice sit with the lid on, then fluff it with a fork.', minutes: 5 },
      { text: 'Put beans on rice. Add salsa or cheese.' } ] },
  { id: 'tofu-stir-fry', name: 'Crispy tofu and vegetables', effort: 2, time: 20, learn: 'Dry food browns; wet food steams',
    need: ['tofu', 'frozen vegetables'], nice: ['soy sauce', 'garlic', 'rice', 'honey'],
    steps: [
      { text: 'Pat the tofu very dry with a towel. Cut it into cubes.' },
      { text: 'Heat 2 spoons of oil on medium-high. Add the tofu in one layer and leave it alone.', minutes: 4 },
      { text: 'Turn the cubes over. Brown the other side, then put them on a plate.', minutes: 4 },
      { text: 'Cook the vegetables in the same pan until hot.', minutes: 5 },
      { text: 'Put the tofu back in. Add 2 spoons of soy sauce and a little honey. Stir and serve.' } ] },
  { id: 'spinach-omelette', name: 'Spinach and cheese omelette', effort: 2, time: 10, learn: 'Fold when the top is set but still shiny',
    need: ['egg', 'spinach', 'cheese'], nice: ['butter', 'onion', 'fresh tomato'],
    steps: [
      { text: 'Cook a handful of spinach in a little oil on medium until it shrinks. Move it to a plate.', minutes: 1 },
      { text: 'Beat 3 eggs with salt. Pour them into the same pan with a little more butter or oil.' },
      { text: 'Lift the edges so the runny egg slides underneath.', minutes: 2 },
      { text: 'When no liquid egg is left on top, put spinach and cheese on one half. Fold it over.' },
      { text: 'Give it one more minute, then slide it onto a plate.', minutes: 1 } ] },
  { id: 'sheet-pan-chicken', name: 'Sheet pan chicken and potatoes', effort: 3, time: 50, learn: 'A thermometer beats guessing',
    need: ['chicken', 'potato'], nice: ['onion', 'garlic', 'frozen vegetables'],
    steps: [
      { text: 'Heat the oven to 425°F. If the chicken is frozen, thaw it fully in the fridge first.' },
      { text: 'Cut the potatoes into 1-inch pieces. Toss them with oil, salt and pepper on a big pan.' },
      { text: 'Roast the potatoes first, because they are slower.', minutes: 15 },
      { text: 'Rub the chicken with oil, salt and pepper. Do not rinse it. Wash your hands, the knife and the board with soap after touching raw chicken.' },
      { text: 'Add the chicken to the pan. Roast again.', minutes: 22 },
      { text: 'Check the thickest part of the chicken: it must reach 165°F. If it has not, give it 5 more minutes and check again.', minutes: 5 },
      { text: 'Turn the oven off. Let the chicken rest before you cut it.', minutes: 5 } ] },
  { id: 'chili', name: 'One-pot chili', effort: 3, time: 45, learn: 'Browning the meat is where the flavor comes from',
    need: ['ground beef', 'beans', 'canned tomatoes'], nice: ['onion', 'garlic', 'cheese', 'rice'],
    steps: [
      { text: 'Heat a big pot on medium-high. Cook chopped onion in a little oil.', minutes: 4 },
      { text: 'Add the ground meat and break it up. Leave it alone long enough to brown.', minutes: 8 },
      { text: 'Check that no pink is left (160°F for beef, 165°F for turkey). Spoon off extra fat.' },
      { text: 'Add the tomatoes, drained beans, salt, and any chili powder or cumin you have. Add half a cup of water.' },
      { text: 'Turn it down so it bubbles gently. Stir now and then.', minutes: 25 },
      { text: 'Taste it and fix the salt. Leftovers keep 3 to 4 days in the fridge, or freeze them.' } ] },
  { id: 'chicken-rice', name: 'One-pan chicken and rice', effort: 3, time: 45, learn: 'Brown first, then simmer in the same pan',
    need: ['chicken', 'rice'], nice: ['onion', 'garlic', 'frozen vegetables', 'butter'],
    steps: [
      { text: 'Season the chicken with salt and pepper. Wash your hands and the board with soap afterward.' },
      { text: 'Heat oil in a deep pan on medium-high. Brown the first side of the chicken.', minutes: 5 },
      { text: 'Flip and brown the other side, then move it to a plate. It is not cooked through yet, so do not eat it.', minutes: 3 },
      { text: 'Cook onion or garlic in the same pan. Stir in 1 cup of white rice.', minutes: 2 },
      { text: 'Add 2 cups of water or broth and half a spoon of salt. Put the chicken back on top. Bring it to a boil.' },
      { text: 'Turn it to low, put the lid on, and do not peek.', minutes: 22 },
      { text: 'The thickest part of the chicken must reach 165°F. If not, put the lid back on for 5 more minutes.', minutes: 5 },
      { text: 'Turn it off. Let it sit with the lid on, then eat.', minutes: 5 } ] },
];
