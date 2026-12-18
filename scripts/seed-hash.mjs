// Prints a sha256 of every seeded app table (ordered rows). Used to prove the seed is deterministic:
//   npm run db:seed -- --reset && node --env-file=.env.local scripts/seed-hash.mjs   (run twice, compare)
import { createHash } from "node:crypto";
import { neon } from "@neondatabase/serverless";

const sql = neon(process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL);
const tables = ["categories", "products", "product_variants", "product_media", "reviews", "orders", "order_items", "order_events", "payments", "refunds"];
const all = createHash("sha256");
for (const t of tables) {
  // Table names come from the fixed list above, never from input.
  const rows = await sql.query(`select * from ${t} order by 1, 2`);
  const h = createHash("sha256").update(JSON.stringify(rows)).digest("hex");
  all.update(h);
  console.log(`${t.padEnd(16)} ${String(rows.length).padStart(5)} rows  ${h.slice(0, 16)}`);
}
console.log(`ALL              ${all.digest("hex")}`);
