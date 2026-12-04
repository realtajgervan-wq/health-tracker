import { describe, expect, it } from "vitest";
import { iconKindFor, normalize, RULES, type IconKind } from "../icons";

// Real-world names as they arrive from USDA, Open Food Facts (Canadian
// grocery shelves, English and French) and typed custom foods. Add a line
// here whenever a rule is added or a food gets the wrong picture.
const NAMES: Array<[name: string, kind: IconKind]> = [
  // Chicken, raw meat, fish: the three that must never be confused
  ["Chicken breast, grilled", "chicken"],
  ["Chicken, broilers or fryers, breast, meat only, cooked, roasted", "chicken"],
  ["Chicken, broilers or fryers, breast, meat only, raw", "raw-meat"],
  ["Rotisserie chicken thigh", "chicken"],
  ["Maple Leaf Prime chicken breast, cooked", "chicken"],
  ["Poitrines de poulet crues", "raw-meat"],
  ["Ground turkey, 93% lean, raw", "raw-meat"],
  ["Turkey breast, sliced deli", "chicken"],
  ["Butter chicken", "chicken"],
  ["Honey garlic chicken wings", "chicken"],
  ["Beef, ground, 85% lean meat / 15% fat, raw", "raw-meat"],
  ["Lean ground beef, pan-browned", "beef"],
  ["Striploin steak, grilled", "beef"],
  ["Boeuf haché maigre cru", "raw-meat"],
  ["Pork chop, bone-in, uncooked", "raw-meat"],
  ["Pork tenderloin, roasted", "pork"],
  ["Beef tenderloin, broiled", "beef"],
  ["Montreal smoked meat", "beef"],
  ["Lamb chops", "beef"],
  ["Black Forest ham", "pork"],
  ["Schneiders pepperettes", "snacks"],
  ["Italian sausage", "pork"],
  ["Peameal bacon", "bacon"],
  ["Bacon, cooked crisp", "bacon"],
  ["Atlantic salmon, baked", "fish"],
  ["Smoked salmon (lox)", "fish"],
  ["Thon pâle en morceaux dans l'eau", "fish"],
  ["Clover Leaf flaked light tuna", "fish"],
  ["Tuna, canned in oil, drained", "fish"],
  ["Cod fillet, breaded", "fish"],
  ["High Liner fish sticks", "fish"],
  ["Arctic char", "fish"],
  ["Shrimp, cooked", "seafood"],
  ["Snow crab legs", "seafood"],
  ["PEI mussels", "seafood"],
  ["Lobster roll", "seafood"],

  // Eggs and dairy
  ["Egg, whole, hard-boiled", "eggs"],
  ["Large eggs", "eggs"],
  ["Gros œufs", "eggs"],
  ["Liquid egg whites", "eggs"],
  ["Eggplant, roasted", "vegetables"],
  ["Greek yogurt, plain nonfat", "dairy"],
  ["Oikos Pro yogourt grec vanille", "dairy"],
  ["Natrel 2% milk", "dairy"],
  ["Lait 1 % M.G.", "dairy"],
  ["Chocolate milk", "dairy"],
  ["Unsweetened almond milk", "dairy"],
  ["Oat milk barista", "dairy"],
  ["Coffee cream 10%", "dairy"],
  ["Sour cream", "dairy"],
  ["Cheddar cheese, old", "cheese"],
  ["Cottage cheese 2%", "cheese"],
  ["Cheese curds", "cheese"],
  ["Philadelphia cream cheese", "cheese"],
  ["Fromage mozzarella râpé", "cheese"],
  ["Babybel", "cheese"],

  // Grains
  ["White rice, cooked", "rice"],
  ["Uncle Ben's basmati rice", "rice"],
  ["Quinoa, cooked", "rice"],
  ["Spaghetti, cooked", "pasta"],
  ["Kraft Dinner Original", "pasta"],
  ["KD mac and cheese", "pasta"],
  ["Egg noodles, enriched", "pasta"],
  ["Instant ramen", "pasta"],
  ["Pâtes penne rigate", "pasta"],
  ["Dempster's 100% whole wheat bread", "bread"],
  ["Plain bagel", "bread"],
  ["English muffin, whole wheat", "bread"],
  ["Flour tortilla", "bread"],
  ["Buttermilk pancakes", "bread"],
  ["Oats, rolled", "cereal"],
  ["Quaker large flake oats", "cereal"],
  ["Honey Nut Cheerios", "cereal"],
  ["Shreddies", "cereal"],
  ["Cream of Wheat", "cereal"],
  ["Granola, maple almond", "cereal"],

  // Fruit and veg
  ["Banana", "banana"],
  ["Apples, raw, with skin", "fruit"],
  ["Honeycrisp apple", "fruit"],
  ["Navel orange", "citrus"],
  ["Clementines", "citrus"],
  ["Blueberries, wild, frozen", "berries"],
  ["Fraises", "berries"],
  ["Red seedless grapes", "grapes"],
  ["Mango chunks", "fruit"],
  ["Avocado", "avocado"],
  ["Spinach, raw", "greens"],
  ["Romaine hearts", "greens"],
  ["Broccoli florets, steamed", "vegetables"],
  ["Baby carrots", "vegetables"],
  ["Green beans, frozen", "vegetables"],
  ["Cherry tomatoes", "vegetables"],
  ["Sweet corn on the cob", "vegetables"],
  ["Garden salad", "salad"],
  ["Chicken caesar salad", "salad"],
  ["Russet potato, baked", "potato"],
  ["Sweet potato fries", "potato"],
  ["McCain Superfries straight cut fries", "potato"],
  ["Pommes de terre grelots", "potato"],

  // Beans, nuts, fats
  ["Black beans, canned", "beans"],
  ["Lentils, red, cooked", "beans"],
  ["Chickpeas", "beans"],
  ["Sabra classic hummus", "beans"],
  ["Firm tofu", "beans"],
  ["Peanut butter", "nuts"],
  ["Kraft smooth peanut butter", "nuts"],
  ["Almonds, dry roasted", "nuts"],
  ["Chia seeds", "nuts"],
  ["Pumpkin seeds", "nuts"],
  ["Olive oil", "oil"],
  ["Huile de canola", "oil"],
  ["Butter, salted", "oil"],
  ["Hellmann's real mayonnaise", "oil"],

  // Sweets and snacks
  ["Coffee Crisp", "chocolate"],
  ["Caramilk bar", "chocolate"],
  ["Smarties", "chocolate"],
  ["Dark chocolate 70%", "chocolate"],
  ["Chocolate chip cookies", "cookie"],
  ["Oreo", "cookie"],
  ["Timbits, chocolate glazed", "donut"],
  ["Boston cream donut", "donut"],
  ["Butter tarts", "dessert"],
  ["Nanaimo bar", "dessert"],
  ["Blueberry muffin", "dessert"],
  ["Chocolate cake", "dessert"],
  ["Vanilla ice cream", "ice-cream"],
  ["Chapman's frozen yogurt", "ice-cream"],
  ["Maple syrup", "sweets"],
  ["Liquid honey", "sweets"],
  ["Swedish Fish", "sweets"],
  ["Gummy bears", "sweets"],
  ["Ketchup chips", "snacks"],
  ["Miss Vickie's sea salt kettle chips", "snacks"],
  ["Croustilles nature", "snacks"],
  ["Popcorn, air-popped", "snacks"],
  ["Goldfish crackers", "snacks"],
  ["Rice cakes, lightly salted", "snacks"],
  ["Nature Valley granola bar", "snacks"],
  ["Quest protein bar", "snacks"],

  // Drinks
  ["Tim Hortons double double", "coffee"],
  ["Iced Capp", "coffee"],
  ["Coffee, brewed", "coffee"],
  ["Latte, oat milk", "coffee"],
  ["Green tea", "coffee"],
  ["Iced tea", "soft-drink"],
  ["Coca-Cola", "soft-drink"],
  ["Canada Dry ginger ale", "soft-drink"],
  ["Root beer", "soft-drink"],
  ["Orange juice, not from concentrate", "soft-drink"],
  ["Gatorade", "soft-drink"],
  ["Water", "water"],
  ["Sparkling water, lime", "water"],
  ["Molson Canadian", "beer"],
  ["IPA", "beer"],
  ["Red wine", "wine"],
  ["Caesar", "spirits"],
  ["Vodka soda", "spirits"],
  ["Whey protein isolate", "shake"],
  ["Protein shake, chocolate", "shake"],
  ["Berry smoothie", "shake"],

  // Supplements
  ["Vitamin D3 1000 IU", "supplement"],
  ["Fish oil softgels", "supplement"],
  ["Creatine monohydrate", "supplement"],
  ["Multivitamin", "supplement"],

  // Dishes
  ["Big Mac", "fast-food"],
  ["Teen Burger", "fast-food"],
  ["Cheeseburger", "fast-food"],
  ["Poutine", "fast-food"],
  ["Chicken nuggets", "fast-food"],
  ["Fish and chips", "fast-food"],
  ["Pepperoni pizza", "pizza"],
  ["Pizza Pockets", "pizza"],
  ["Chicken noodle soup", "soup"],
  ["Split pea soup", "soup"],
  ["Beef stew", "soup"],
  ["Turkey club sandwich", "sandwich"],
  ["Chicken caesar wrap", "sandwich"],
  ["Grilled cheese", "sandwich"],
  ["Sushi, salmon roll", "rice"],

  // Nothing to go on
  ["Grandma's special", "generic"],
  ["Mystery leftovers", "generic"],
];

describe("iconKindFor: names", () => {
  it("has at least 100 samples", () => {
    expect(NAMES.length).toBeGreaterThanOrEqual(100);
  });

  it.each(NAMES)("%s → %s", (name, kind) => {
    expect(iconKindFor({ name })).toBe(kind);
  });
});

describe("iconKindFor: categories", () => {
  // When the name alone says nothing, the source's category decides.
  const CATS: Array<[name: string, category: string, kind: IconKind]> = [
    ["Gala", "Fruits and Fruit Juices", "fruit"],
    ["Breast, roasted", "Poultry Products", "chicken"],
    ["Breast, raw", "Poultry Products", "raw-meat"], // meat from the category, raw from the name
    ["Sirloin tips", "Beef Products", "beef"],
    ["Bologna", "Sausages and Luncheon Meats", "pork"],
    ["Pollock, Alaska", "Finfish and Shellfish Products", "fish"],
    ["Hummus-style dip", "Legumes and Legume Products", "beans"],
    ["Chobani Flip", "Yogurt", "dairy"],
    ["Ruffles All Dressed", "Chips, Pretzels & Snacks", "snacks"],
    ["Vachon Jos Louis", "Cakes, Cupcakes, Snack Cakes", "dessert"],
    ["Bubly", "Soda", "water"],
    ["Mott's Clamato", "Beverages", "soft-drink"],
    ["Fudge", "Sweets", "sweets"],
    ["Minestrone-style", "Soups, Sauces, and Gravies", "soup"],
    ["Ancient grains loaf", "Baked Products", "bread"],
    ["Le Choix du Président original", "plant based foods and beverages, plant based foods, cereals and potatoes, cereals and their products, breakfast cereals", "cereal"],
    ["Black Diamond Original", "dairies, fermented foods, fermented milk products, cheeses, cheddar cheese", "cheese"],
    ["PC Blue Menu", "plant based foods and beverages, beverages, plant based beverages, fruit based beverages, juices and nectars, fruit juices, orange juices", "soft-drink"],
    ["Compliments Balance", "meats, poultries, chickens, chicken breasts", "chicken"],
    ["Selection", "seafood, fishes, fatty fishes, salmons", "fish"],
    ["Ziggy's", "meats, prepared meats, hams, cooked hams", "pork"],
    ["Lindt Excellence", "snacks, sweet snacks, cocoa and its products, chocolates, dark chocolates", "chocolate"],
    ["No Name", "plant based foods and beverages, plant based foods, legumes and their products, legumes, pulses, beans, kidney beans", "beans"],
    ["Pure", "breakfasts, spreads, sweet spreads, honeys", "sweets"],
  ];

  it.each(CATS)("%s (%s) → %s", (name, category, kind) => {
    expect(iconKindFor({ name, category })).toBe(kind);
  });

  it("the name beats the category", () => {
    expect(iconKindFor({ name: "Banana chips", category: "Fruits and Fruit Juices" })).toBe("snacks");
  });

  it("unknown names with unknown categories fall back to the fork and knife", () => {
    expect(iconKindFor({ name: "Plat du jour", category: "Meals, Entrees, and Side Dishes" })).toBe("generic");
  });
});

describe("iconKindFor: sources", () => {
  it("a quick add is always the rocket, whatever its name", () => {
    expect(iconKindFor({ name: "Quick add", source: "quick" })).toBe("quick");
    expect(iconKindFor({ name: "Chicken burrito bowl", source: "quick" })).toBe("quick");
  });
  it("custom foods use the same rules", () => {
    expect(iconKindFor({ name: "Mom's lasagna", source: "custom" })).toBe("pasta");
  });
});

describe("normalize", () => {
  it("lowercases, strips accents and joins ligatures", () => {
    expect(normalize("Œufs Brouillés, Crème Fraîche!")).toBe("oeufs brouilles creme fraiche");
  });
});

describe("RULES", () => {
  it("every rule has at least one word", () => {
    for (const r of RULES) expect(r.words.length).toBeGreaterThan(0);
  });
});
