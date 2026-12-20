// CI guard: our migrations must never create, alter or drop anything in the neon_auth schema (Neon Auth owns it).
// The only allowed mention is a foreign key that REFERENCES "neon_auth"."user" from one of our own tables.
// Run: node scripts/check-migrations.mjs  (exits 1 and lists offending lines)
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const dir = "drizzle";
const allowed = /REFERENCES\s+"neon_auth"\."user"\s*\("id"\)/i;
const problems = [];

for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql"))) {
  readFileSync(join(dir, file), "utf8")
    .split(/\r?\n/)
    .forEach((line, i) => {
      const code = line.replace(/--.*$/, ""); // comments may talk about neon_auth
      if (!/neon_auth/i.test(code)) return;
      const rest = code.replace(allowed, "");
      if (/neon_auth/i.test(rest)) problems.push(`${file}:${i + 1}: ${line.trim()}`);
    });
}

if (problems.length) {
  console.error("Migrations must not touch the neon_auth schema:\n" + problems.join("\n"));
  process.exit(1);
}
console.log("ok: no neon_auth DDL in migrations");
