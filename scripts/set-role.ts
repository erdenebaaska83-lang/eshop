// Grants or revokes the admin role for an existing Neon Auth user (plan A6). Updates the role value only;
// never alters the neon_auth schema. Usage:
//   npm run user:role -- someone@company.mn admin
//   npm run user:role -- someone@company.mn user
import { neon } from "@neondatabase/serverless";

const [email, role] = process.argv.slice(2);
if (!email || !["admin", "user"].includes(role ?? "")) {
  console.error("Usage: npm run user:role -- <email> <admin|user>");
  process.exit(1);
}
const sql = neon(process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL!);
const rows = await sql`update neon_auth."user" set role = ${role}, "updatedAt" = now() where lower(email) = lower(${email}) returning id`;
console.log(rows.length ? `Role set to '${role}'. Sign out and back in to refresh the session.` : "No user with that email. Sign up first.");
