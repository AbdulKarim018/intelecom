import { createApiClient } from "../packages/api/src/client";

const origin = process.env.API_ORIGIN ?? "http://localhost:8787";
const client = createApiClient(origin);
const samples = [
  {
    name: "Kidzify Toys",
    url: "https://kidzifytoys.com/product/spark-effect-led-sword-futuristic-light-up-battle-toy-for-kids/",
  },
  {
    name: "Imtiaz",
    url: "https://shop.imtiaz.com.pk/product/fresh-tomatoes-500g-363780",
  },
  {
    name: "Kababjees Fried Chicken",
    url: "https://kababjeesfriedchicken.com/product/SMOKY-FRIED-CHICKEN-MANDI",
  },
  {
    name: "Chase Value",
    url: "https://chasevalue.pk/products/mens-watch-chase-value-109681-a1-silver?variant=43600677994573",
  },
];
for (const sample of samples) {
  const website = new URL(sample.url).origin;
  let competitor = (await client.competitors.list({ limit: 100 })).find(
    (item) => item.hostname === new URL(website).hostname,
  );
  if (!competitor)
    competitor = await client.competitors.create({
      name: sample.name,
      website,
    });
  const existing = (
    await client.products.list({ competitorId: competitor.id, limit: 100 })
  ).find((item) => item.url === sample.url);
  const product =
    existing ??
    (await client.products.create({
      competitorId: competitor.id,
      url: sample.url,
    }));
  console.log(
    `${sample.name}: product ${product.id}, job ${product.lastJobId ?? "paused"}`,
  );
}
