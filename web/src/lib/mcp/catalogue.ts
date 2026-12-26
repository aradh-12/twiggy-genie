import { query } from "../db";
import { getUserId } from "../auth";
import { checkFoodSafety } from "../foodSafety";
import { calculateDistance, calculateETA } from "../eta";


type Preferences = {
  city: string;
  diet: string;
  allergens: string[];
  budget: number | null;
};

type Dish = {
  dish_id: string;
  restaurant_id: string;
  restaurant_name: string;
  city: string;
  cuisine: string;
  restaurant_rating: number;
  name: string;
  price: number;
  veg_type: string;
  jain_friendly: boolean;
  allergens: string[];
  prep_minutes: number;
  spice_level: number;
  rating: number;
  latitude: number | null;
  longitude: number | null;
};

type Filters = {
  city?: string;
  exclude_allergens?: string[];
  min_spice_level?: number;
  cuisine?: string;
  diet?: string;
  q?: string;
  max_price?: number;
  min_rating?: number;
  max_eta_minutes?: number;
  restaurant_id?: string;
};

export async function searchCatalogue(
  token: string,
  filters: Filters
) {
  const userId = await getUserId(
    new Request("http://localhost/mcp", {
      headers: {
        Authorization: `Bearer ${token}`
      }
    })
  );

  if (!userId) {
    throw new Error("Unauthorized");
  }

  const [user] = await query<Preferences>(
    `SELECT city, diet, allergens, budget
     FROM users WHERE id = $1`,
    [userId]
  );

  if (!user) {
    throw new Error("User not found");
  }

  const city = (filters.city?.trim() || user.city);
  const allergens = [...user.allergens, ...(filters.exclude_allergens ?? [])];

  let [address] = await query<{
    latitude: number;
    longitude: number;
  }>(
    `SELECT latitude, longitude
     FROM addresses
     WHERE user_id = $1
       AND LOWER(city) = LOWER($2)
     ORDER BY id LIMIT 1`,
    [userId, city]
  );
    const etaSource = address
    ? "saved_address"
    : "approximate_city_location";

  if (!address) {
    const [cityLocation] = await query<{
      latitude: number | null;
      longitude: number | null;
    }>(
      `SELECT AVG(latitude) AS latitude,
              AVG(longitude) AS longitude
       FROM restaurants
       WHERE LOWER(city) = LOWER($1)
         AND latitude IS NOT NULL
         AND longitude IS NOT NULL`,
      [city]
    );

    if (
      cityLocation &&
      cityLocation.latitude !== null &&
      cityLocation.longitude !== null
    ) {
      address = {
        latitude: cityLocation.latitude,
        longitude: cityLocation.longitude
      };
    }
  }

  const dishes = await query<Dish>(
    `SELECT
       d.id AS dish_id,
       d.restaurant_id,
       r.name AS restaurant_name,
       r.city,
       r.cuisine,
       r.rating AS restaurant_rating,
       d.name,
       d.price,
       d.veg_type,
       d.jain_friendly,
       d.allergens,
       d.prep_minutes,
       d.spice_level,
       d.rating,
       r.latitude,
       r.longitude
     FROM dishes d
     JOIN restaurants r
       ON r.id = d.restaurant_id
     WHERE LOWER(r.city) = LOWER($1)
       AND r.is_open = TRUE
     ORDER BY d.price, d.id`,
    [city]
  );

  const maxPrice = Math.min(
    filters.max_price ?? Infinity,
    user.budget ?? Infinity
  );


  const results = [];

  for (const dish of dishes) {
    if (
      filters.restaurant_id &&
      dish.restaurant_id !== filters.restaurant_id
    ) continue;

    if (
      filters.cuisine &&
      !dish.cuisine.toLowerCase().includes(
        filters.cuisine.toLowerCase()
      )
    ) continue;

    if (
      filters.q &&
      !dish.name.toLowerCase().includes(
        filters.q.toLowerCase()
      )
    ) continue;

    if (dish.price > maxPrice) continue;
    if (filters.min_spice_level !== undefined && dish.spice_level < filters.min_spice_level) continue;

    if (
      filters.min_rating !== undefined &&
      !(dish.restaurant_rating >= filters.min_rating)
    ) continue;

    if (
      checkFoodSafety(
        dish, user.diet, allergens
      )
    ) continue;

    if (
      filters.diet &&
      checkFoodSafety(
        dish, filters.diet, allergens
      )
    ) continue;

    let eta: number | null = null;

    if (
      address &&
      dish.latitude !== null &&
      dish.longitude !== null
    ) {
      const distance = calculateDistance(
        dish.latitude,
        dish.longitude,
        address.latitude,
        address.longitude
      );

      eta = calculateETA(
        distance,
        dish.prep_minutes
      ).estimated_delivery_minutes;
    }

    if (
      filters.max_eta_minutes !== undefined &&
      (eta === null || eta > filters.max_eta_minutes)
    ) continue;

    results.push({
      dish_id: dish.dish_id,
      restaurant_id: dish.restaurant_id,
      restaurant_name: dish.restaurant_name,
      city: dish.city,
      cuisine: dish.cuisine,
      restaurant_rating: dish.restaurant_rating,
      name: dish.name,
      price: dish.price,
      veg_type: dish.veg_type,
      jain_friendly: dish.jain_friendly,
      allergens: dish.allergens,
      spice_level: dish.spice_level,
      rating: dish.rating,
      prep_minutes: dish.prep_minutes,
     estimated_delivery_minutes: eta,
eta_source: eta === null ? "unavailable" : etaSource
    });
  }

  return results;
}
