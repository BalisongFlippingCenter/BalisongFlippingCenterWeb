import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const API_URL = process.env.CATALOG_API_URL ?? "https://www.balisongflippingcenter.com/api";
const OUT_DIR = process.argv[2] ?? "public/catalog-snapshot";
const CONCURRENCY = 8;

const fetchJson = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`GET ${url} returned ${res.status}`);
  return res.json();
};

const write = async (file, data) => {
  const target = path.join(OUT_DIR, file);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, JSON.stringify(data));
};

const snapshotDetails = async (kind, slugs) => {
  const queue = [...slugs];
  const worker = async () => {
    for (let slug = queue.shift(); slug; slug = queue.shift()) {
      await write(`${kind}/${slug}.json`, await fetchJson(`${API_URL}/catalog/any/${kind}/${encodeURIComponent(slug)}`));
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
};

const [knives, makers] = await Promise.all([
  fetchJson(`${API_URL}/catalog/any/knives`),
  fetchJson(`${API_URL}/catalog/any/makers`),
]);

await rm(OUT_DIR, { recursive: true, force: true });
await write("knives.json", knives);
await write("makers.json", makers);
await snapshotDetails("knives", knives.map((k) => k.slug));
await snapshotDetails("makers", makers.map((m) => m.slug));

console.log(`Catalog snapshot: ${knives.length} knives, ${makers.length} makers → ${OUT_DIR}`);
