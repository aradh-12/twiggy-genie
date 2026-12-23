import test from "node:test";
import assert from "node:assert/strict";
import { checkFoodSafety } from "../src/lib/foodSafety.ts";

const veg = {
  veg_type: "veg",
  jain_friendly: true,
  allergens: []
};

const chicken = {
  ...veg,
  veg_type: "nonveg",
  jain_friendly: false
};

const egg = {
  ...veg,
  veg_type: "egg",
  jain_friendly: false
};

test("Vegetarian dish accepted", () => {
  assert.equal(checkFoodSafety(veg, "veg", []), null);
});

test("Chicken rejected for vegetarian user", () => {
  assert.ok(checkFoodSafety(chicken, "veg", []));
});

test("Egg rejected for vegetarian user", () => {
  assert.ok(checkFoodSafety(egg, "veg", []));
});

test("Egg accepted for eggetarian user", () => {
  assert.equal(
    checkFoodSafety(egg, "eggetarian", []), null
  );
});

test("Chicken rejected for eggetarian user", () => {
  assert.ok(
    checkFoodSafety(chicken, "eggetarian", [])
  );
});

test("Jain-friendly dish accepted", () => {
  assert.equal(checkFoodSafety(veg, "jain", []), null);
});

test("Non-Jain dish rejected", () => {
  assert.ok(checkFoodSafety(
    { ...veg, jain_friendly: false }, "jain", []
  ));
});

test("Peanut allergy protection", () => {
  assert.ok(checkFoodSafety(
    { ...veg, allergens: ["peanut"] },
    "veg", ["peanuts"]
  ));
});

test("Milk and dairy allergy protection", () => {
  assert.ok(checkFoodSafety(
    { ...veg, allergens: ["dairy"] },
    "veg", ["milk"]
  ));
});

test("Multiple allergens checked", () => {
  assert.ok(checkFoodSafety(
    { ...veg, allergens: ["soy", "tree_nut"] },
    "veg", ["gluten", "tree nuts"]
  ));
});

test("Unverified vegan dish rejected", () => {
  assert.ok(checkFoodSafety(veg, "vegan", []));
});

test("Non-conflicting allergen accepted", () => {
  assert.equal(checkFoodSafety(
    { ...veg, allergens: ["soy"] },
    "veg", ["peanut"]
  ), null);
});