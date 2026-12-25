import pg from "pg";
import { readFileSync } from "node:fs";

const { Client } = pg;

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is missing");
  process.exit(1);
}

const db = new Client({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 15000,
  statement_timeout: 60000,
});

async function insertBatch(table, columns, rows) {
  const batchSize = 100;

  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize);
    const values = batch.flat();

    const placeholders = batch.map((row, index) => {
      return "(" + row.map((_, j) =>
        `$${index * columns.length + j + 1}`
      ).join(",") + ")";
    }).join(",");

    await db.query(
      `INSERT INTO ${table} (${columns.join(",")})
       VALUES ${placeholders}
       ON CONFLICT (id) DO NOTHING`,
      values
    );

    console.log(
      `${table}: ${Math.min(i + batchSize, rows.length)}/${rows.length}`
    );
  }
}

try {
  await db.connect();
  console.log("Hosted PostgreSQL connected");

  const schema = readFileSync(
    "src/lib/db/schema.sql", "utf8"
  );

  const catalogue = JSON.parse(
    readFileSync("src/app/catalogue.json", "utf8")
  );

  await db.query("BEGIN");
  await db.query(schema);

  console.log("Database schema applied");

  await insertBatch(
    "restaurants",
    [
      "id", "name", "city", "cuisine", "rating",
      "is_open", "latitude", "longitude"
    ],
    catalogue.restaurants.map(r => [
      r.id, r.name, r.city, r.cuisine,
      r.rating, r.is_open,
      r.latitude ?? r.lat ?? null,
      r.longitude ?? r.lng ?? r.lon ?? null
    ])
  );

  await insertBatch(
    "dishes",
    [
      "id", "restaurant_id", "name", "veg_type",
      "price", "prep_minutes", "spice_level",
      "allergens", "jain_friendly", "rating"
    ],
    catalogue.dishes.map(d => [
      d.id, d.restaurant_id, d.name,
      d.veg_type, d.price, d.prep_minutes,
      d.spice_level, d.allergens ?? [],
      d.jain_friendly, d.rating
    ])
  );

  await db.query("COMMIT");

  const restaurants = await db.query(
    "SELECT COUNT(*) AS total FROM restaurants"
  );

  const dishes = await db.query(
    "SELECT COUNT(*) AS total FROM dishes"
  );

  console.log("Hosted database initialized successfully");
  console.log("Restaurants:", restaurants.rows[0].total);
  console.log("Dishes:", dishes.rows[0].total);

} catch (error) {
  await db.query("ROLLBACK").catch(() => {});

  console.error(
    "Initialization failed:",
    error.code ?? error.name
  );

  process.exitCode = 1;

} finally {
  await db.end();
}