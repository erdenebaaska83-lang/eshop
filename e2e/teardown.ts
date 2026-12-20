import { existsSync } from "node:fs";
import { neon } from "@neondatabase/serverless";

// Removes every e2e shopper (e2e-…@example.com) and what they created, and gives the stock their orders took back.
// Runs after every Playwright run, so a failed run doesn't leave fixtures behind.
export default async function teardown() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const url = process.env.DATABASE_URL_TEST ?? process.env.DATABASE_URL;
  if (!url) return;
  const sql = neon(url);
  const users = await sql`select id from neon_auth."user" where email like 'e2e-%@example.com'`;
  if (!users.length) return;
  const ids = `{${users.map((u) => u.id).join(",")}}`;
  // Cancelled orders already returned their stock; the rest still hold it (minus anything restocked by a refund).
  await sql`update product_variants v set stock = v.stock + x.qty
    from (select oi.variant_id, sum(oi.qty - oi.restocked_qty)::int qty from order_items oi join orders o on o.id = oi.order_id
          where o.user_id = any(${ids}::uuid[]) and o.status <> 'cancelled' and oi.variant_id is not null group by oi.variant_id) x
    where v.id = x.variant_id`;
  for (const t of ["payment_events", "ebarimt_receipts", "refunds", "payments"]) await sql.query(`delete from ${t} where order_id in (select id from orders where user_id = any($1::uuid[]))`, [ids]);
  await sql`delete from orders where user_id = any(${ids}::uuid[])`;
  await sql`delete from neon_auth."user" where id = any(${ids}::uuid[])`;
  console.log(`[e2e teardown] removed ${users.length} test shopper(s)`);
}
