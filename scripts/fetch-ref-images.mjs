// Downloads the reference repo's photos and hero video into public/ref-local/ for LOCAL development only.
// The reference repo has no LICENSE, so these files are gitignored and must never be committed or deployed.
// next.config.ts serves them in place of the /placeholder/*.svg files only when they exist on disk.
import { mkdir, writeFile, access } from "node:fs/promises";
import { dirname, join } from "node:path";
import ref from "./ref-images.json" with { type: "json" };

const OUT = join(import.meta.dirname, "..", "public", "ref-local");
const files = [...new Set([...Object.values(ref.placeholders), ref.heroVideo])];
const force = process.argv.includes("--force");

let fetched = 0;
for (const file of files) {
  const dest = join(OUT, file);
  if (!force && (await access(dest).then(() => true, () => false))) continue;
  const url = `https://raw.githubusercontent.com/${ref.repo}/${ref.commit}/public/${file}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  await mkdir(dirname(dest), { recursive: true });
  await writeFile(dest, Buffer.from(await res.arrayBuffer()));
  fetched++;
  console.log(`✓ ${file}`);
}
console.log(`${fetched} downloaded, ${files.length - fetched} already present → public/ref-local/ (gitignored, local only)`);
console.log("Restart `npm run dev` so next.config.ts picks them up.");
