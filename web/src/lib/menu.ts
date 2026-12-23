import { query } from "./db";

type Restaurant = {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  rating: number;
  is_open: boolean;
};

type Dish = {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: string;
  price: number;
  prep_minutes: number;
  spice_level: number;
  allergens: string[];
  jain_friendly: boolean;
  rating: number;
};

export async function menuResponse(request: Request) {
  const p = new URL(request.url).searchParams;

  const city = (p.get("city") ?? "Bengaluru").trim();
  const id = p.get("restaurant");
  const search = (p.get("q") ?? "").trim().toLowerCase();
  const veg = p.get("veg") ?? "false";

  if (
    !["true", "false"].includes(veg) ||
    search.length > 100 ||
    !city ||
    city.length > 60
  ) {
    return Response.json(
      { error: "Invalid filters" },
      { status: 400 }
    );
  }

  try {
    const restaurants = await query<Restaurant>(
      `SELECT id, name, city, cuisine, rating, is_open
       FROM restaurants
       ORDER BY id`
    );

    const cities = [
      ...new Set(restaurants.map(r => r.city))
    ];

    const options = restaurants.filter(
      r => r.city.toLowerCase() === city.toLowerCase()
    );

    const selected = id === null
      ? options[0]
      : options.find(r => r.id === id);

    if (!selected) {
      return Response.json(
        { error: "No such restaurant in this city" },
        { status: 404 }
      );
    }

    const items = await query<Dish>(
      `SELECT id, restaurant_id, name, veg_type,
              price, prep_minutes, spice_level,
              allergens, jain_friendly, rating
       FROM dishes
       WHERE restaurant_id = $1
       ORDER BY id`,
      [selected.id]
    );

    const dishes = items.filter(
      d =>
        (veg !== "true" || d.veg_type === "veg") &&
        d.name.toLowerCase().includes(search)
    );

    return Response.json({
      cities,
      restaurantCount: restaurants.length,
      restaurants: options,
      restaurant: selected,
      menuSize: items.length,
      dishes
    });

  } catch (error) {
    console.error("Menu database error:", error);

    return Response.json(
      { error: "Failed to retrieve menu" },
      { status: 500 }
    );
  }
}