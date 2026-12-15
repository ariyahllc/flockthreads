// SEO fixes from the Dec 15 2026 audit (Muse). Dry run by default; --apply writes.
// Backs up every value it changes to data/seo-backup-<date>.json first.
//   1. Unpublish collections whose products are all archived (show "0 items").
//   2. Add active men's / women's tees to the manual Men / Women collections.
//   3. Strip "concept art" from product image alt text.
//   4. Link the "His shirt / Her shirt" partner line to the partner product.
//   5. SEO title + meta description on products and collections.
import fs from "node:fs";
import { gql } from "./lib/shopify.js";

const APPLY = process.argv.includes("--apply");
const backup = { products: {}, collections: {}, media: {} };
const log = (...a) => console.log(APPLY ? "" : "[dry]", ...a);
const strip = (h) => h.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const err = (r, k) => { const e = r[k]?.userErrors; if (e?.length) throw new Error(`${k}: ${JSON.stringify(e)}`); };

// Partner of each couples / his-hers tee.
const PAIRS = [
  ["blessed-mens-thanksgiving-tee", "grateful-womens-thanksgiving-tee"],
  ["i-am-my-beloveds-mens-couples-tee", "and-my-beloved-is-mine-womens-couples-tee"],
  ["he-who-finds-a-wife-finds-a-good-thing-mens-tee", "his-good-thing-womens-couples-tee"],
  ["two-are-better-mens-couples-tee", "than-one-womens-couples-tee"],
  ["love-is-patient-mens-couples-tee", "love-is-kind-womens-couples-tee"],
  ["as-for-me-my-house-mens-couples-tee", "we-will-serve-the-lord-womens-couples-tee"],
  ["equally-yoked-mens-tee", "equally-yoked-womens-tee"],
  ["love-your-wife-mens-tee", "respect-your-husband-womens-tee"],
  ["new-mercies-mens-tee", "new-mercies-womens-tee"],
  ["it-is-well-mens-faith-tee", "it-is-well-womens-faith-tee"],
];
const partner = Object.fromEntries(PAIRS.flatMap(([a, b]) => [[a, b], [b, a]]));

// Hand-written collection SEO (title <= 60, description <= 155).
const COLLECTION_SEO = {
  men: ["Men's Christian T-Shirts | Scripture Tees", "Men's Christian t-shirts with scripture and hymn designs. Soft Bella+Canvas cotton, matching his-and-hers pairs, misprints reprinted free."],
  women: ["Women's Christian T-Shirts | Scripture Tees", "Women's Christian t-shirts with scripture and hymn designs. Soft Bella+Canvas cotton, matching his-and-hers pairs, misprints reprinted free."],
  faith: ["Christian T-Shirts & Faith Apparel", "Every FlockThreads faith tee: scripture, hymns and Bible verse shirts for men, women and kids. Soft cotton, printed to order, misprints reprinted free."],
  "better-together": ["Matching Christian Couples Shirts | His and Hers", "Matching Christian couples shirts: his-and-hers scripture tees like Love Is Patient / Love Is Kind. Great wedding, anniversary and Valentine's gifts."],
  holiday: ["Christian Christmas Shirts & Family Holiday Tees", "Christian Christmas and holiday shirts for the whole family: Jesus Is the Reason, matching family sets and plaid PJs. Order early for Christmas."],
  "gifts-for-dad": ["Christian Gifts for Dad | Faith T-Shirts", "Christian gifts for dad: scripture tees like Arrows (Psalm 127:4). Soft cotton, printed to order, misprints reprinted free."],
};

const SEO_TITLE = { "arrows-psalm-127-tee": "Arrows Psalm 127:4 Christian T-Shirt | Gift for Dad" };

function productSeo(p) {
  const t = p.tags;
  const [name] = p.title.split(" — ");
  const who = /women/i.test(p.title) ? "Women's" : /men's/i.test(p.title) ? "Men's" : /youth/i.test(p.title) ? "Youth" : "";
  const kind = t.includes("christmas") ? "Christian Christmas Shirt"
    : t.includes("thanksgiving") ? "Christian Thanksgiving Shirt"
    : t.includes("couples") ? "Christian Couples Shirt"
    : "Christian T-Shirt";
  const title = [name, who, kind].filter(Boolean).join(" ");
  // Keyword lead + the product's own first lines, cut at a word boundary.
  const lead = `${who ? who + " " : ""}${kind.replace(/^Christian/, who ? "Christian" : "Christian")}`.replace(/T-Shirt|Shirt/, (m) => m.toLowerCase()).replace("Couples", "couples");
  let desc = `${lead}. ${strip(p.descriptionHtml)}`;
  if (desc.length > 155) desc = desc.slice(0, 155).replace(/\s+\S*$/, "") + "…";
  return { title: SEO_TITLE[p.handle] || title, description: desc };
}

// ---------- load ----------
const pubs = await gql(`{ publications(first:10){ nodes{ id name } } }`);
const online = pubs.publications.nodes.find((p) => /online store/i.test(p.name)).id;
const cols = (await gql(`{collections(first:50){nodes{id handle seo{title description}
  products(first:100){nodes{id status tags}}}}}`)).collections.nodes;
const prods = (await gql(`{products(first:100,query:"status:active"){nodes{id handle title tags descriptionHtml
  seo{title description} media(first:20){nodes{id alt}}}}}`)).products.nodes;
const byHandle = Object.fromEntries(prods.map((p) => [p.handle, p]));

// 1. empty collections
for (const c of cols) {
  if (c.handle === "frontpage" || !c.products.nodes.length) continue;
  if (c.products.nodes.every((p) => p.status !== "ACTIVE")) {
    log("unpublish collection", c.handle);
    backup.collections[c.handle] = { ...(backup.collections[c.handle] || {}), unpublished: true };
    if (APPLY) err(await gql(`mutation($id:ID!,$p:ID!){publishableUnpublish(id:$id,input:{publicationId:$p}){userErrors{message}}}`, { id: c.id, p: online }), "publishableUnpublish");
  }
}

// 2. men / women membership
for (const [h, tag] of [["men", "mens"], ["women", "womens"]]) {
  const c = cols.find((x) => x.handle === h);
  const have = new Set(c.products.nodes.map((p) => p.id));
  const add = prods.filter((p) => p.tags.includes(tag) && !have.has(p.id));
  log(`add to ${h}:`, add.map((p) => p.handle).join(", ") || "none");
  backup.collections[h] = { ...(backup.collections[h] || {}), added: add.map((p) => p.id) };
  if (APPLY && add.length) err(await gql(`mutation($id:ID!,$p:[ID!]!){collectionAddProducts(id:$id,productIds:$p){userErrors{message}}}`, { id: c.id, p: add.map((p) => p.id) }), "collectionAddProducts");
}

// 3. alt text
for (const p of prods) for (const m of p.media.nodes) {
  if (!/concept art/i.test(m.alt || "")) continue;
  const alt = m.alt.replace(/\s*concept art/i, "").trim();
  backup.media[m.id] = m.alt;
  log("alt", JSON.stringify(m.alt), "->", JSON.stringify(alt));
  if (APPLY) err(await gql(`mutation($f:[FileUpdateInput!]!){fileUpdate(files:$f){userErrors{message}}}`, { f: [{ id: m.id, alt }] }), "fileUpdate");
}

// 4 + 5. products
for (const p of prods) {
  if (["custom-church-tee", "design-your-own-tee"].includes(p.handle)) continue;
  const input = { id: p.id, seo: productSeo(p) };
  const pr = partner[p.handle] && byHandle[partner[p.handle]];
  if (pr && !p.descriptionHtml.includes(`/products/${pr.handle}`)) {
    const html = p.descriptionHtml.replace(/<p>(His|Her) (shirt|version): ([^<.(]+)/, (m, who, k, name) =>
      `<p>${who} ${k}: <a href="/products/${pr.handle}">${name.trim()}</a>`);
    if (html !== p.descriptionHtml) input.descriptionHtml = html.replace("see the Better Together couples' collection", `see the <a href="/collections/better-together">Better Together couples' collection</a>`);
  }
  backup.products[p.handle] = { seo: p.seo, ...(input.descriptionHtml && { descriptionHtml: p.descriptionHtml }) };
  log(p.handle, "|", input.seo.title, "|", input.seo.description, input.descriptionHtml ? "| +partner link" : "");
  if (APPLY) err(await gql(`mutation($p:ProductUpdateInput!){productUpdate(product:$p){userErrors{message}}}`, { p: input }), "productUpdate");
}

for (const [h, [title, description]] of Object.entries(COLLECTION_SEO)) {
  const c = cols.find((x) => x.handle === h);
  backup.collections[h] = { ...(backup.collections[h] || {}), seo: c.seo };
  log("collection seo", h, "|", title, "|", description.length);
  if (APPLY) err(await gql(`mutation($c:CollectionInput!){collectionUpdate(input:$c){userErrors{message}}}`, { c: { id: c.id, seo: { title, description } } }), "collectionUpdate");
}

// Dry run writes the backup too, so run it before --apply.
const f = `data/seo-backup-${new Date().toISOString().slice(0, 10)}.json`;
if (!APPLY || !fs.existsSync(f)) fs.writeFileSync(f, JSON.stringify(backup, null, 2));
console.log("backup:", f);
