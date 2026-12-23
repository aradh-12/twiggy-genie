import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const db = new PGlite("./.twiggy-db");

try {
  const schema = readFileSync(
    "src/lib/db/schema.sql", "utf8"
  );

  await db.exec(schema);

  const catalogue = JSON.parse(
    readFileSync("src/app/catalogue.json", "utf8")
  );

  await db.transaction(async (tx) => {
    for (const r of catalogue.restaurants) {
      await tx.query(
        `INSERT INTO restaurants
        (id, name, city, cuisine, rating, is_open,
         latitude, longitude)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
        ON CONFLICT (id) DO NOTHING`,
        [
          r.id, r.name, r.city, r.cuisine,
          r.rating, r.is_open,
          r.latitude ?? r.lat ?? null,
          r.longitude ?? r.lng ?? r.lon ?? null
        ]
      );
    }

    for (const d of catalogue.dishes) {
      await tx.query(
        `INSERT INTO dishes
        (id, restaurant_id, name, veg_type, price,
         prep_minutes, spice_level, allergens,
         jain_friendly, rating)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        ON CONFLICT (id) DO NOTHING`,
        [
          d.id, d.restaurant_id, d.name,
          d.veg_type, d.price, d.prep_minutes,
          d.spice_level, d.allergens ?? [],
          d.jain_friendly, d.rating
        ]
      );
    }
  });

  const restaurants = await db.query(
    "SELECT COUNT(*) AS total FROM restaurants"
  );

  const dishes = await db.query(
    "SELECT COUNT(*) AS total FROM dishes"
  );

  console.log("Database initialized successfully");
  console.log("Restaurants:", restaurants.rows[0].total);
  console.log("Dishes:", dishes.rows[0].total);

} finally {
  await db.close();
}