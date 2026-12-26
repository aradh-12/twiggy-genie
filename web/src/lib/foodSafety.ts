const allergenAliases: Record<string, string> = {
  peanuts: "peanut",
  peanut: "peanut",
  milk: "dairy",
  dairy: "dairy",
  eggs: "egg",
  egg: "egg",
  "tree nuts": "tree_nut",
  "tree nut": "tree_nut",
  tree_nuts: "tree_nut",
  tree_nut: "tree_nut",
  groundnut: "peanut",
  groundnuts: "peanut",
  moongfali: "peanut",
  shrimp: "shellfish",
  shrimps: "shellfish",
  prawn: "shellfish",
  prawns: "shellfish",
  crab: "shellfish",
  lobster: "shellfish",
  shellfish: "shellfish",
  soybean: "soy",
  soybeans: "soy",
  soya: "soy",
  "soya bean": "soy",
  soy: "soy",
};

export function normalizeAllergen(value: string) {
  const normalized = value.trim().toLowerCase();
  return allergenAliases[normalized] ?? normalized;
}

type Dish = {
  veg_type: string;
  jain_friendly: boolean;
  allergens: string[];
};

export function checkFoodSafety(
  dish: Dish,
  diet: string,
  userAllergens: string[]
): string | null {

  if (diet === "veg" && dish.veg_type !== "veg") {
    return "Dish is not vegetarian";
  }

  // New eggetarian diet check
  if (
    diet === "eggetarian" &&
    !["veg", "egg"].includes(dish.veg_type)
  ) {
    return "Dish is not suitable for eggetarian diet";
  }

  if (
    diet === "jain" &&
    (dish.veg_type !== "veg" || !dish.jain_friendly)
  ) {
    return "Dish is not Jain-friendly";
  }

  if (diet === "vegan") {
    return "Vegan suitability cannot be verified";
  }

  const dishAllergens = dish.allergens.map(
    normalizeAllergen
  );

  const conflicts = userAllergens
    .map(normalizeAllergen)
    .filter(allergen =>
      dishAllergens.includes(allergen)
    );

  if (conflicts.length > 0) {
    return `Allergen conflict: ${conflicts.join(", ")}`;
  }

  return null;
}