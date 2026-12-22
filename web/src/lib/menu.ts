import { readFileSync } from "node:fs";
import { join } from "node:path";

type Restaurant = { id: string; name: string; city: string; cuisine: string; rating: number; is_open: boolean };
type Dish = { id: string; restaurant_id: string; name: string; veg_type: string; price: number; prep_minutes: number; spice_level: number; allergens: string[]; jain_friendly: boolean; rating: number };
type Catalogue = { restaurants: Restaurant[]; dishes: Dish[] };

// Load once per server process. Only expose the fields the menu needs.
const data: Catalogue = JSON.parse(readFileSync(join(process.cwd(),"src/app/catalogue.json"),"utf8"));
const restaurants = data.restaurants.map(({id,name,city,cuisine,rating,is_open}) =>
  ({id,name,city,cuisine,rating,is_open}));
const cities = [...new Set(restaurants.map(r => r.city))];
const menus = new Map<string,Dish[]>();
for (const r of restaurants) menus.set(r.id, []);
for (const {id,restaurant_id,name,veg_type,price,prep_minutes,spice_level,allergens,jain_friendly,rating} of data.dishes) {
  const list = menus.get(restaurant_id);
  if (!list) throw new Error("Unknown restaurant for " + id);
  list.push({id,restaurant_id,name,veg_type,price,prep_minutes,spice_level,allergens,jain_friendly,rating});
}

export function menuResponse(request: Request) {
  const p = new URL(request.url).searchParams;
  const city = (p.get("city") ?? "Bengaluru").trim();
  const id = p.get("restaurant");
  const query = (p.get("q") ?? "").trim().toLowerCase();
  const veg = p.get("veg") ?? "false";
  if (!["true","false"].includes(veg) || query.length > 100 || !city || city.length > 60) {
    return Response.json({error:"Invalid filters"},{status:400});
  }
  const options = restaurants.filter(r => r.city.toLowerCase() === city.toLowerCase());
  const selected = id === null ? options[0] : options.find(r => r.id === id);
  if (!selected) return Response.json({error:"No such restaurant in this city"},{status:404});
  const items = menus.get(selected.id) ?? [];
  const dishes = items.filter(d => (veg !== "true" || d.veg_type === "veg") &&
    d.name.toLowerCase().includes(query));
  return Response.json({cities,restaurantCount:restaurants.length,restaurants:options,
    restaurant:selected,menuSize:items.length,dishes});
}
