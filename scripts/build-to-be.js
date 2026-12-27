// "Dad to Be" / "Mom to Be" pregnancy announcement tees: white Bella+Canvas 3001, front print.
// Art: print-art/to_be.py (Luckiest Guy lettering, espresso ink, red heart, Psalm 127:3).
//   node --env-file=.env scripts/build-to-be.js          # draft products + Printful mockups
//   node --env-file=.env scripts/build-to-be.js --live   # make both ACTIVE on the Online Store
// Re-run safe: reuses products, rewrites metafields and photos.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { gql } from "./lib/shopify.js";
import { pf } from "./lib/printful.js";
import { uploadImage } from "./lib/shopify-files.js";

const LIVE = process.argv.includes("--live");
const root = new URL("../", import.meta.url);
const MOCK = new URL("assets/to-be/", root).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SIZES = { S: "24.99", M: "24.99", L: "24.99", XL: "24.99", "2XL": "24.99", "3XL": "26.99" };
const VERSE = `<p><strong>"Lo, children are an heritage of the LORD: and the fruit of the womb is his reward."</strong> Psalm 127:3 (KJV)</p>`;
const CARE = `<p>Printed to order on a soft Bella+Canvas 3001 tee in white (100% Airlume combed ring-spun cotton). Relaxed unisex fit. Misprints reprinted free.</p>`;

const TEES = [
  {
    handle: "dad-to-be-pregnancy-announcement-tee", art: "dad-to-be", partner: "mom-to-be-pregnancy-announcement-tee",
    title: "Dad to Be — Men's Pregnancy Announcement Tee",
    tags: ["new", "faith", "couples", "better-together", "men", "mens", "pregnancy-announcement", "baby", "psalm-127", "gift-for-dad"],
    seo: { title: "Dad to Be Men's Christian Pregnancy Announcement Shirt", description: "Dad to Be Christian t-shirt with Psalm 127:3. Playful lettering and a little red heart on a white tee. Pairs with the Mom to Be shirt for your baby announcement." },
    body: `<p>Big news, bold letters. <strong>DAD to be</strong> in playful lettering with a little red heart, and Psalm 127:3 underneath, because this baby is a gift.</p>
<p>Wear it for the announcement photo, the gender reveal or the hospital bag. Her shirt: <a href="/products/mom-to-be-pregnancy-announcement-tee">Mom to Be</a>. <strong>Buy both and save 15%.</strong></p>`,
  },
  {
    handle: "mom-to-be-pregnancy-announcement-tee", art: "mom-to-be", partner: "dad-to-be-pregnancy-announcement-tee",
    title: "Mom to Be — Women's Pregnancy Announcement Tee",
    tags: ["new", "faith", "couples", "better-together", "women", "womens", "pregnancy-announcement", "baby", "psalm-127"],
    seo: { title: "Mom to Be Women's Christian Pregnancy Announcement Shirt", description: "Mom to Be Christian t-shirt with Psalm 127:3. Playful lettering and a little red heart on a white tee. Pairs with the Dad to Be shirt for your baby announcement." },
    body: `<p>Say it with a smile. <strong>MOM to be</strong> in playful lettering with a little red heart, and Psalm 127:3 underneath, a reminder of whose gift this is.</p>
<p>Made for announcement photos, baby showers and every "you're glowing" moment. Relaxed unisex fit; size up for room as your bump grows. His shirt: <a href="/products/dad-to-be-pregnancy-announcement-tee">Dad to Be</a>. <strong>Buy both and save 15%.</strong></p>`,
  },
];

// Printful 3001 front: 1800x2400 px at 150 dpi. Art is 300 dpi, so px / 2. 2 in from the top.
async function frontFile(name) {
  const path = new URL(`print-art/print-ready/${name}.png`, root).pathname;
  const b = await readFile(path);
  const w = Math.round(b.readUInt32BE(16) / 2), h = Math.round(b.readUInt32BE(20) / 2);
  return { type: "front", url: await uploadImage(path), position: { area_width: 1800, area_height: 2400, width: w, height: h, top: 300, left: Math.round((1800 - w) / 2) } };
}

const { variants: pfv } = await pf("/products/71");
const pfId = (s) => pfv.find((v) => v.color === "White" && v.size === s)?.id ?? (() => { throw new Error(`Printful has no White / ${s}`); })();
const online = (await gql(`{ publications(first:10){ nodes{ id name } } }`)).publications.nodes.find((p) => /online store/i.test(p.name)).id;
await mkdir(MOCK, { recursive: true });

for (const t of TEES) {
  let { products } = await gql(`query($q:String!){ products(first:1, query:$q){ nodes{ id } } }`, { q: `handle:${t.handle}` });
  let id = products.nodes[0]?.id;
  if (!id) {
    const r = await gql(`mutation($p:ProductCreateInput!){ productCreate(product:$p){ product{ id } userErrors{ field message } } }`, { p: {
      title: t.title, handle: t.handle, status: "DRAFT", productType: "T-Shirt", vendor: "FlockThreads", tags: t.tags, seo: t.seo,
      descriptionHtml: t.body + VERSE + CARE,
      productOptions: [{ name: "Size", values: Object.keys(SIZES).map((name) => ({ name })) }],
    } });
    if (r.productCreate.userErrors.length) throw new Error(JSON.stringify(r.productCreate.userErrors));
    id = r.productCreate.product.id;
    const v = await gql(`mutation($id:ID!,$v:[ProductVariantsBulkInput!]!){ productVariantsBulkCreate(productId:$id, variants:$v, strategy:REMOVE_STANDALONE_VARIANT){ userErrors{ field message } } }`, {
      id, v: Object.entries(SIZES).map(([s, price]) => ({ price, inventoryPolicy: "CONTINUE", optionValues: [{ optionName: "Size", name: s }] })) });
    if (v.productVariantsBulkCreate.userErrors.length) throw new Error(JSON.stringify(v.productVariantsBulkCreate.userErrors));
    console.log(`created ${t.handle}`);
  }

  // Printful wiring.
  const front = await frontFile(t.art);
  const { product } = await gql(`query($id:ID!){ product(id:$id){ variants(first:20){ nodes{ id selectedOptions{ name value } } } media(first:20){ nodes{ id } } } }`, { id });
  const mf = product.variants.nodes.flatMap((v) => {
    const s = v.selectedOptions.find((o) => o.name === "Size").value;
    return [
      { ownerId: v.id, namespace: "printful", key: "variant_id", type: "single_line_text_field", value: String(pfId(s)) },
      { ownerId: v.id, namespace: "printful", key: "files", type: "json", value: JSON.stringify([front]) },
    ];
  });
  const m = await gql(`mutation($m:[MetafieldsSetInput!]!){ metafieldsSet(metafields:$m){ userErrors{ field message } } }`, { m: mf });
  if (m.metafieldsSet.userErrors.length) throw new Error(JSON.stringify(m.metafieldsSet.userErrors));

  // Mockups from the real print file.
  let task;
  for (let i = 0; !task; i++) {
    try { task = await pf(`/mockup-generator/create-task/71`, { method: "POST", body: { variant_ids: [pfId("M")], format: "jpg", files: [{ placement: "front", image_url: front.url, position: front.position }] } }); }
    catch (e) { if (!/429/.test(e.message) || i > 6) throw e; await sleep(60000); }
  }
  const shots = [];
  for (let i = 0; i < 120 && !shots.length; i++) {
    await sleep(3000);
    const o = await pf(`/mockup-generator/task?task_key=${task.task_key}`);
    if (o.status === "failed") throw new Error(`${t.handle} mockup: ${JSON.stringify(o.error)}`);
    if (o.status !== "completed") continue;
    const urls = o.mockups.flatMap((x) => [x.mockup_url, ...(x.extra || []).map((e) => e.url)]).slice(0, 2);  // third is a blank back view
    for (const [k, u] of urls.entries()) {
      const path = `${MOCK}${t.art}-${k}.jpg`;
      await writeFile(path, Buffer.from(await (await fetch(u)).arrayBuffer()));
      shots.push(path);
    }
  }
  const media = [];
  for (const p of shots) media.push({ originalSource: await uploadImage(p), mediaContentType: "IMAGE", alt: t.title.replace(" —", "") });
  const made = await gql(`mutation($id:ID!,$m:[CreateMediaInput!]!){ productCreateMedia(productId:$id, media:$m){ mediaUserErrors{ message } } }`, { id, m: media });
  if (made.productCreateMedia.mediaUserErrors.length) throw new Error(JSON.stringify(made.productCreateMedia.mediaUserErrors));
  if (product.media.nodes.length)
    await gql(`mutation($id:ID!,$m:[ID!]!){ productDeleteMedia(productId:$id, mediaIds:$m){ mediaUserErrors{ message } } }`, { id, m: product.media.nodes.map((x) => x.id) });
  console.log(`${t.handle}: ${product.variants.nodes.length} sizes wired, ${shots.length} photos`);

  if (LIVE) {
    await gql(`mutation($p:ProductUpdateInput!){ productUpdate(product:$p){ userErrors{ message } } }`, { p: { id, status: "ACTIVE" } });
    await gql(`mutation($id:ID!,$p:ID!){ publishablePublish(id:$id, input:{publicationId:$p}){ userErrors{ message } } }`, { id, p: online });
    console.log(`${t.handle}: live`);
  }
}
