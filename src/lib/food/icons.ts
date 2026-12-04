// Food icons: which picture a food gets, from rules (no AI, no network).
//
// How it decides, in order:
//   1. A quick add is always "quick" (the rocket).
//   2. The food's NAME against RULES, top to bottom; the first rule with a
//      matching word wins. So put dishes and specific phrases ("chicken noodle
//      soup", "peanut butter", "goldfish crackers") ABOVE the plain words they
//      contain ("chicken", "butter", "fish").
//   3. The source's CATEGORY (USDA food category, Open Food Facts category
//      tags), most specific tag first, against the same RULES plus each rule's
//      `cat` words (words that only make sense as a category, like "Poultry
//      Products").
//   4. Otherwise "generic" (fork and knife).
// Meat that's raw (raw / uncooked / cru) becomes "raw-meat", so a raw chicken
// breast and a grilled one look different, and neither looks like fish.
//
// To add a rule: add the word to the right `words` list (singular is enough:
// "s" and "es" plurals match on their own), or add a new rule above the more
// general one it should beat. Text is lowercased and accent-free before
// matching ("pâtes" matches "pates", "œufs" matches "oeuf"), and words only
// match whole ("egg" doesn't match "eggplant"). Then add the food to the
// samples in __tests__/icons.test.ts.

export type IconKind =
  | "quick"
  | "chicken"
  | "raw-meat"
  | "beef"
  | "pork"
  | "bacon"
  | "fish"
  | "seafood"
  | "eggs"
  | "dairy"
  | "cheese"
  | "rice"
  | "pasta"
  | "bread"
  | "sandwich"
  | "cereal"
  | "fruit"
  | "banana"
  | "berries"
  | "grapes"
  | "citrus"
  | "avocado"
  | "vegetables"
  | "greens"
  | "salad"
  | "potato"
  | "beans"
  | "nuts"
  | "oil"
  | "sweets"
  | "chocolate"
  | "cookie"
  | "dessert"
  | "donut"
  | "ice-cream"
  | "snacks"
  | "soft-drink"
  | "water"
  | "coffee"
  | "wine"
  | "beer"
  | "spirits"
  | "shake"
  | "supplement"
  | "fast-food"
  | "pizza"
  | "soup"
  | "generic";

export interface Rule {
  kind: IconKind;
  /** Words or phrases in the name (or a category tag). */
  words: string[];
  /** Words that only count in the source category ("poultry products"). */
  cat?: string[];
}

/** First match wins: specific phrases and dishes first, plain words after. */
export const RULES: Rule[] = [
  // ── Phrases that would otherwise be caught by a word further down ───────
  { kind: "supplement", words: ["fish oil", "cod liver oil", "omega 3", "vitamin gummy", "vitamin gummies", "multivitamin", "multi vitamin", "vitamin", "creatine", "supplement", "electrolyte tablet", "magnesium", "zinc", "probiotic", "collagen", "melatonin", "capsule", "tablet", "softgel"], cat: ["dietary supplements", "vitamins", "vitamins minerals", "supplements"] },
  { kind: "soft-drink", words: ["vitamin water", "vitaminwater"] },
  { kind: "shake", words: ["protein shake", "protein powder", "whey", "casein", "mass gainer", "isolate", "smoothie", "shake", "premier protein", "muscle milk", "core power"], cat: ["protein powders", "energy protein muscle recovery drinks", "protein muscle recovery drinks", "sports nutrition"] },
  { kind: "cereal", words: ["honey nut cheerios", "cheerios", "shreddies", "corn flakes", "frosted flakes", "rice krispies", "raisin bran", "all bran", "special k", "mini wheats", "life cereal", "froot loops", "harvest crunch", "muslix", "cream of wheat"] },
  { kind: "snacks", words: ["rice cake", "rice cracker", "goldfish cracker"] },
  { kind: "bread", words: ["english muffin", "pancake", "waffle", "crepe"] },
  { kind: "coffee", words: ["double double", "iced capp", "latte", "cappuccino", "americano", "macchiato", "espresso", "london fog", "chai"] },
  { kind: "dairy", words: ["chocolate milk", "lait au chocolat", "rice milk", "coffee cream", "creme a cafe", "half and half", "coffee creamer", "creamer", "oat milk", "almond milk", "soy milk", "cashew milk", "boisson d avoine", "boisson d amande"] },
  { kind: "nuts", words: ["peanut butter", "beurre d arachide", "almond butter", "cashew butter", "nut butter", "tahini", "pumpkin seed", "pepita"] },
  { kind: "chicken", words: ["butter chicken", "honey garlic chicken"] },
  { kind: "vegetables", words: ["green bean", "haricot vert", "cherry tomato", "grape tomato", "snap pea", "snow pea"] },

  // ── Sweet things ─────────────────────────────────────────────────────────
  { kind: "cookie", words: ["chocolate chip cookie", "cookie", "biscuit", "oreo", "biscotti", "fudgee o", "girl guide cookie", "dad s"], cat: ["cookies biscuits", "biscuits", "biscuits and cakes"] },
  { kind: "donut", words: ["timbit", "doughnut", "donut", "beignet", "cruller", "fritter"] },
  { kind: "ice-cream", words: ["ice cream", "creme glacee", "gelato", "frozen yogurt", "frozen yoghurt", "sorbet", "popsicle", "drumstick cone", "blizzard", "sundae", "milkshake"], cat: ["ice cream frozen yogurt", "ice creams", "frozen desserts"] },
  { kind: "dessert", words: ["butter tart", "nanaimo bar", "beavertail", "cheesecake", "brownie", "cake", "gateau", "cupcake", "muffin", "pie", "tarte", "tart", "pastry", "patisserie", "danish", "cinnamon bun", "cinnamon roll", "pudding", "pouding", "custard", "jello", "jell o", "mousse", "tiramisu", "dessert", "date square", "banana bread"], cat: ["cakes cupcakes snack cakes", "desserts", "pastries", "pies", "sweet bakery products"] },
  { kind: "chocolate", words: ["coffee crisp", "kit kat", "kitkat", "caramilk", "aero", "smarties", "snickers", "mars bar", "twix", "oh henry", "mr big", "crunchie", "reese", "m m", "nutella", "milk chocolate", "dark chocolate", "chocolate bar", "chocolate", "chocolat"], cat: ["chocolates", "chocolate candies"] },
  { kind: "sweets", words: ["swedish fish", "sour patch", "jelly bean", "gummy bear", "gummies", "gummy", "candy", "candies", "bonbon", "jujube", "licorice", "marshmallow", "skittles", "lollipop", "maple taffy", "tire d erable", "toffee", "caramel"], cat: ["candy", "confectioneries"] },

  // ── Dishes (before the ingredients they're made of) ──────────────────────
  { kind: "pizza", words: ["pizza", "calzone", "pizza pocket"], cat: ["pizzas", "pizza"] },
  { kind: "fast-food", words: ["big mac", "mcchicken", "quarter pounder", "whopper", "teen burger", "mama burger", "chicken burger", "veggie burger", "cheeseburger", "hamburger", "burger", "hot dog", "corn dog", "chicken nugget", "nugget", "chicken finger", "chicken tender", "poutine", "taco", "burrito", "quesadilla", "nacho", "shawarma", "gyro", "donair", "fried chicken", "popcorn chicken", "kfc", "mcdonald", "a w", "harvey s", "wendy s", "taco bell", "fish and chips", "fish chips", "onion ring", "mcmuffin", "breakfast sandwich"], cat: ["fast foods", "restaurant foods", "frozen patties and burgers", "burgers"] },
  { kind: "snacks", words: ["potato chip", "kettle chip", "tortilla chip", "pita chip", "veggie chip", "chip", "croustille", "popcorn", "pretzel", "cracker", "triscuit", "wheat thin", "ritz", "doritos", "cheetos", "cheezies", "ruffles", "lays", "pringles", "miss vickie", "trail mix", "granola bar", "protein bar", "cereal bar", "nature valley", "clif bar", "quest bar", "barre", "jerky", "pepperette"], cat: ["chips pretzels snacks", "pretzels snacks", "salty snacks", "snacks", "appetizers", "crackers"] },
  { kind: "soup", words: ["chicken noodle soup", "soup", "soupe", "stew", "ragout", "chili", "chilli", "chowder", "broth", "bouillon", "bisque", "pho", "minestrone", "gazpacho", "consomme"], cat: ["soups", "soups ready to eat", "canned soup"] },
  { kind: "salad", words: ["caesar salad", "salad", "salade", "coleslaw", "slaw", "tabbouleh"], cat: ["salads", "prepared salads"] },
  { kind: "sandwich", words: ["club sandwich", "sandwich", "sub", "panini", "wrap", "blt", "grilled cheese"], cat: ["sandwiches"] },
  { kind: "pasta", words: ["kraft dinner", "kd", "mac and cheese", "mac n cheese", "macaroni and cheese", "macaroni", "pasta", "pates", "pate alimentaire", "spaghetti", "penne", "fusilli", "rigatoni", "linguine", "fettuccine", "lasagna", "lasagne", "ravioli", "tortellini", "gnocchi", "orzo", "egg noodle", "noodle", "nouille", "ramen", "udon", "soba", "lo mein", "pad thai", "vermicelli"], cat: ["pasta by shape type", "pastas", "noodles", "pasta dishes"] },
  { kind: "rice", words: ["fried rice", "rice", "riz", "risotto", "sushi", "biryani", "paella", "quinoa", "couscous", "bulgur", "barley", "orge", "poke", "congee"], cat: ["rices", "rice", "grain bowls"] },

  // ── Drinks ───────────────────────────────────────────────────────────────
  { kind: "spirits", words: ["caesar", "vodka", "rum", "rhum", "gin", "whisky", "whiskey", "crown royal", "tequila", "bourbon", "scotch", "liqueur", "baileys", "margarita", "martini", "mojito", "spirits"], cat: ["spirits", "liquors", "distilled spirits", "alcoholic beverages"] },
  { kind: "water", words: ["sparkling water", "mineral water", "spring water", "coconut water", "water", "eau de source", "eau minerale", "eau petillante", "perrier", "san pellegrino", "bubly", "la croix", "eska"], cat: ["waters", "bottled water", "water"] },
  { kind: "soft-drink", words: ["iced tea", "the glace", "lemonade", "limonade", "orange juice", "apple juice", "jus d orange", "jus de pomme", "juice", "jus", "coke", "coca cola", "cola", "pepsi", "sprite", "7up", "ginger ale", "canada dry", "root beer", "cream soda", "soda", "pop", "gatorade", "powerade", "sports drink", "energy drink", "red bull", "monster energy", "kombucha", "nestea", "brisk", "fruit punch", "tang"], cat: ["beverages", "soda", "sodas", "carbonated drinks", "soft drinks", "fruit juices", "juices", "juice", "sport drinks", "energy drinks", "drinks", "plant based beverages"] },
  { kind: "coffee", words: ["double double", "iced capp", "coffee", "cafe", "espresso", "latte", "cappuccino", "americano", "macchiato", "mocha", "cold brew", "hot chocolate", "chocolat chaud", "tea", "the vert", "chai", "matcha", "london fog", "tisane"], cat: ["coffees", "coffee", "teas", "tea bags", "hot beverages", "coffee drinks"] },
  { kind: "beer", words: ["beer", "biere", "lager", "ale", "ipa", "stout", "pilsner", "molson", "labatt", "coors", "budweiser", "corona", "cider", "cidre", "hard seltzer", "white claw"], cat: ["beers", "ciders"] },
  { kind: "wine", words: ["wine", "vin", "vin rouge", "vin blanc", "champagne", "prosecco", "cava", "sangria", "merlot", "cabernet", "chardonnay", "pinot", "sauvignon", "riesling", "icewine"], cat: ["wines"] },

  // ── Dairy and eggs ───────────────────────────────────────────────────────
  { kind: "cheese", words: ["cottage cheese", "cream cheese", "fromage a la creme", "cheese", "fromage", "cheddar", "mozzarella", "parmesan", "parmigiano", "feta", "brie", "camembert", "gouda", "havarti", "provolone", "ricotta", "halloumi", "paneer", "babybel", "cheese string", "ficello", "cheese curd", "boursin"], cat: ["cheeses", "cheese"] },
  { kind: "dairy", words: ["greek yogurt", "yogurt", "yoghurt", "yogourt", "skyr", "kefir", "milk", "lait", "cream", "creme", "sour cream", "creme sure", "buttermilk", "babeurre", "fairlife", "lactantia", "natrel", "neilson", "beatrice", "oikos", "activia", "iogo", "liberte"], cat: ["dairy and egg products", "dairies", "milks", "yogurts", "milk", "yogurt", "dairy", "creams"] },
  { kind: "eggs", words: ["egg white", "egg", "oeuf", "omelette", "omelet", "frittata", "quiche", "eggs benedict"], cat: ["eggs", "egg"] },

  // ── Meat and fish ────────────────────────────────────────────────────────
  { kind: "bacon", words: ["peameal bacon", "back bacon", "bacon", "lardon", "pancetta"], cat: ["bacon"] },
  { kind: "chicken", words: ["rotisserie chicken", "chicken", "poulet", "turkey", "dinde", "poultry", "volaille", "cornish hen", "duck", "canard", "wing", "drumstick"], cat: ["poultry products", "poultries", "poultry"] },
  { kind: "pork", words: ["pork", "porc", "ham", "jambon", "sausage", "saucisse", "chorizo", "prosciutto", "salami", "pepperoni", "ribs", "cote levee", "deli meat", "bologna", "baloney", "kielbasa", "bratwurst", "tourtiere", "cretons"], cat: ["pork products", "sausages and luncheon meats", "sausages", "hams", "cold cuts", "deli meats", "prepared meats"] },
  { kind: "beef", words: ["ground beef", "boeuf hache", "beef", "boeuf", "steak", "sirloin", "ribeye", "striploin", "tenderloin", "brisket", "smoked meat", "pastrami", "veal", "veau", "lamb", "agneau", "bison", "venison", "elk", "moose", "meatball", "boulette", "meatloaf"], cat: ["beef products", "lamb veal and game products", "veal", "lamb", "meats", "meat"] },
  { kind: "seafood", words: ["shrimp", "crevette", "prawn", "crab", "crabe", "lobster", "homard", "scallop", "petoncle", "mussel", "moule", "clam", "palourde", "oyster", "huitre", "squid", "calamari", "octopus", "seafood", "fruits de mer"], cat: ["shellfish", "seafood", "crustaceans", "mollusks"] },
  { kind: "fish", words: ["fish", "poisson", "salmon", "saumon", "tuna", "thon", "cod", "morue", "tilapia", "halibut", "fletan", "trout", "truite", "sardine", "mackerel", "maquereau", "haddock", "aiglefin", "pollock", "goberge", "sole", "anchovy", "anchovies", "anchois", "arctic char", "omble", "pickerel", "walleye", "perch", "basa", "swordfish", "lox"], cat: ["finfish and shellfish products", "fishes", "fish", "fishes and their products"] },

  // ── Fats (after meat and fish: "tuna in oil", "butter chicken") ──────────
  { kind: "oil", words: ["olive oil", "huile d olive", "canola oil", "vegetable oil", "coconut oil", "avocado oil", "sesame oil", "oil", "huile", "butter", "beurre", "margarine", "ghee", "lard", "shortening", "mayonnaise", "mayo", "cooking spray"], cat: ["fats and oils", "fats", "vegetable oils", "oils", "butters"] },

  // ── Grains and bread ─────────────────────────────────────────────────────
  { kind: "cereal", words: ["vector", "cereal", "cereale", "oatmeal", "oat", "avoine", "gruau", "porridge", "granola", "muesli", "bran", "overnight oats", "quaker"], cat: ["breakfast cereals", "cereals", "breakfast cereal", "cereal", "cereal grains and pasta", "cereals and their products", "grains"] },
  { kind: "bread", words: ["bread", "pain", "toast", "roti", "bagel", "bun", "roll", "baguette", "croissant", "tortilla", "pita", "naan", "chapati", "flatbread", "sourdough", "brioche", "ciabatta", "focaccia", "pancake", "crepe", "waffle", "gaufre", "french toast", "pain dore", "scone", "dempster", "villaggio", "wonder", "stonemill"], cat: ["baked products", "breads", "bread buns", "bread", "breads and buns", "bakery"] },

  // ── Fruit and veg ────────────────────────────────────────────────────────
  { kind: "avocado", words: ["avocado", "avocat", "guacamole"] },
  { kind: "banana", words: ["banana", "banane", "plantain"] },
  { kind: "citrus", words: ["orange", "clementine", "mandarin", "mandarine", "tangerine", "lemon", "citron", "lime", "grapefruit", "pamplemousse", "citrus", "agrume"] },
  { kind: "grapes", words: ["grape", "raisin", "sultana"] },
  { kind: "berries", words: ["strawberry", "strawberries", "fraise", "blueberry", "blueberries", "bleuet", "myrtille", "raspberry", "raspberries", "framboise", "blackberry", "blackberries", "mure", "cranberry", "cranberries", "canneberge", "cherry", "cherries", "cerise", "berry", "berries", "petits fruits", "saskatoon"] },
  { kind: "greens", words: ["spinach", "epinard", "kale", "chou frise", "lettuce", "laitue", "romaine", "arugula", "roquette", "chard", "bette", "bok choy", "collard", "mixed greens", "spring mix", "mesclun", "watercress", "basil", "cilantro", "parsley"], cat: ["leafy vegetables", "spices and herbs"] },
  { kind: "potato", words: ["sweet potato", "patate douce", "potato", "potatoes", "patate", "pomme de terre", "pommes de terre", "hash brown", "fries", "french fries", "frites", "tater tot", "yam"], cat: ["potatoes", "potato products", "frozen potatoes", "fries"] },
  { kind: "beans", words: ["black bean", "kidney bean", "baked bean", "pinto bean", "navy bean", "bean", "haricot", "feve", "lentil", "lentille", "chickpea", "pois chiche", "hummus", "houmous", "split pea", "tofu", "tempeh", "soybean", "soya", "dal", "dhal", "falafel", "edamame"], cat: ["legumes and legume products", "legumes", "pulses", "legumes and their products", "beans"] },
  { kind: "nuts", words: ["almond", "amande", "walnut", "noix", "cashew", "cajou", "pecan", "peanut", "arachide", "pistachio", "pistache", "hazelnut", "noisette", "macadamia", "brazil nut", "pine nut", "nut", "chia", "flax", "hemp heart", "chanvre", "sunflower seed", "tournesol", "sesame", "seed", "graine"], cat: ["nut and seed products", "nuts", "seeds", "nuts and their products", "nuts and seeds"] },
  { kind: "vegetables", words: ["vegetable", "legume", "veggie", "carrot", "carotte", "broccoli", "brocoli", "cauliflower", "chou fleur", "bell pepper", "pepper", "poivron", "tomato", "tomatoes", "tomate", "cucumber", "concombre", "onion", "oignon", "garlic", "ail", "zucchini", "courgette", "squash", "courge", "pumpkin", "citrouille", "corn", "mais", "pea", "pois", "mushroom", "champignon", "celery", "celeri", "asparagus", "asperge", "cabbage", "chou", "beet", "betterave", "eggplant", "aubergine", "brussels sprout", "choux de bruxelles", "radish", "radis", "turnip", "navet", "parsnip", "panais", "leek", "poireau", "artichoke", "okra", "salsa", "ketchup", "tomato sauce", "marinara", "pickle", "cornichon", "sauerkraut", "kimchi", "olive"], cat: ["vegetables and vegetable products", "vegetables", "vegetables based foods", "fresh vegetables", "frozen vegetables", "canned vegetables"] },
  { kind: "fruit", words: ["apple", "pomme", "applesauce", "compote", "pear", "poire", "peach", "peche", "nectarine", "plum", "prune", "apricot", "abricot", "mango", "mangue", "pineapple", "ananas", "melon", "cantaloupe", "honeydew", "watermelon", "pasteque", "kiwi", "papaya", "pomegranate", "grenade", "fig", "figue", "date", "datte", "dried fruit", "fruit cup", "fruit"], cat: ["fruits and fruit juices", "fruits", "fruits based foods", "fresh fruits", "dried fruits"] },

  // ── Sweeteners last ("honey garlic", "maple glazed" are flavours) ────────
  { kind: "sweets", words: ["maple syrup", "sirop d erable", "syrup", "sirop", "honey", "miel", "sugar", "sucre", "jam", "confiture", "jelly", "marmalade"], cat: ["sweets", "sweeteners", "syrups", "honeys", "jams", "sugars"] },
];

const RAW_RE = /\b(raw|uncooked|cru|crue|crus|crues|unprepared)\b/;
const MEAT: ReadonlySet<IconKind> = new Set(["chicken", "beef", "pork"]);

/** Lowercase, accents off, œ → oe, punctuation to spaces. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function escape(word: string): string {
  return word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Whole words, optional s/es plural; longest phrases first. */
function compile(words: string[]): RegExp | null {
  const list = [...new Set(words.map(normalize).filter(Boolean))].sort((a, b) => b.length - a.length);
  if (!list.length) return null;
  return new RegExp(`(?:^| )(?:${list.map(escape).join("|")})(?:e?s)?(?= |$)`);
}

const COMPILED = RULES.map((r) => ({
  kind: r.kind,
  name: compile(r.words),
  catExact: new Set((r.cat ?? []).map(normalize)),
  cat: compile([...r.words, ...(r.cat ?? [])]),
}));

function byName(name: string): IconKind | null {
  for (const r of COMPILED) if (r.name?.test(name)) return r.kind;
  return null;
}

function byCategory(category: string): IconKind | null {
  // Most specific first: OFF tags run general → specific, and a USDA
  // category is one tag.
  const tags = category.split(/[,>]/).map(normalize).filter(Boolean).reverse();
  for (const tag of tags) {
    // A whole-tag match ("Fruits and Fruit Juices") beats a word inside one
    // ("juices"), then words in the tag as in a name.
    for (const r of COMPILED) if (r.catExact.has(tag)) return r.kind;
    for (const r of COMPILED) if (r.cat?.test(tag)) return r.kind;
  }
  return null;
}

export interface IconInput {
  name: string;
  source?: string | null;
  category?: string | null;
}

/** The icon for a food. Pure and cheap: safe to call per row on render. */
export function iconKindFor(food: IconInput): IconKind {
  if (food.source === "quick") return "quick";
  const name = normalize(food.name);
  const kind = byName(name) ?? (food.category ? byCategory(food.category) : null) ?? "generic";
  return MEAT.has(kind) && RAW_RE.test(name) ? "raw-meat" : kind;
}
