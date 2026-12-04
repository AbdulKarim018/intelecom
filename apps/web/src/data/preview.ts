import { dayMs } from "../lib/format";
import type { ProductDetail, Alert, Settings, Daily, Observation, Workspace } from "../lib/types";

const now = Date.now();
const today = Math.floor(now / dayMs) * dayMs;
const records = [
  {
    id: "watch",
    shop: "Chase Value",
    name: "Men’s Silver Watch",
    url: "https://chasevalue.pk/products/mens-watch-chase-value-109681-a1-silver?variant=43600677994573",
    image: "https://chasevalue.pk/cdn/shop/files/DSC05726_386c53a6-950c-4b19-a9f9-91144ceb81b3_2000x.jpg?v=1790343756&width=96",
    checkpoints: [[0, 2799], [3, 2699], [7, 2899], [12, 2599], [16, 2699], [21, 2499], [24, 2699], [27, 2499]],
    stock: "in_stock",
    sku: "109681-A1",
    checked: 35,
    alertDay: 2,
  },
  {
    id: "sword",
    shop: "Kidzify Toys",
    name: "Spark Effect LED Sword",
    url: "https://kidzifytoys.com/product/spark-effect-led-sword-futuristic-light-up-battle-toy-for-kids/",
    image: "https://kidzifytoys.com/wp-content/uploads/2026/10/images-2026-10-09T090849-785-hd-1.webp",
    checkpoints: [[0, 1649], [10, 1799], [26, 1999]],
    stock: "in_stock",
    sku: null,
    checked: 62,
    alertDay: 3,
  },
  {
    id: "mandi",
    shop: "Kababjees Fried Chicken",
    name: "Smoky Fried Chicken Mandi",
    url: "https://kababjeesfriedchicken.com/product/SMOKY-FRIED-CHICKEN-MANDI",
    image: "https://assets.indolj.io/upload/1788862720-INDOLJ1.jpg",
    checkpoints: [[0, 1599], [12, 1549], [25, 1399]],
    stock: "in_stock",
    sku: null,
    checked: 120,
    alertDay: 4,
  },
  {
    id: "tomatoes",
    shop: "Imtiaz",
    name: "Fresh Tomatoes · 500 g",
    url: "https://shop.imtiaz.com.pk/product/fresh-tomatoes-500g-363780",
    image: "https://imtiaz-i-new.s3.ap-southeast-1.amazonaws.com/55126/gallery/FRE220000188.jpg",
    checkpoints: [[0, 145], [16, 129], [24, 149]],
    stock: "out_of_stock",
    sku: "363780",
    checked: 180,
    alertDay: 5,
  },
] as const;

const originDay = today - 29 * dayMs;
const decimal = (value: number) => value.toFixed(2);
export const previewDetails = Object.fromEntries(records.map((record): [string, ProductDetail] => {
  const lastSeenAt = Math.max(today, now - record.checked * 60_000);
  return [record.id, {
    product: {
      id: record.id, competitorId: record.id, url: record.url, active: true, intervalMinutes: null,
      alertThreshold: null, nextCheckAt: lastSeenAt + dayMs, lastSuccessAt: lastSeenAt, lastJobId: null,
      variantCoverage: "complete", warnings: [], createdAt: originDay,
    },
    variants: [{
      id: record.id, productId: record.id, identityKey: record.id, latestObservationId: `${record.id}-29`, lastSeenAt,
      data: {
        identityKey: record.id, sourceId: null, name: record.name, description: null, brand: null, sku: record.sku,
        gtin: null, attributes: {}, images: record.image ? [record.image] : [], url: record.url,
        price: decimal(record.checkpoints.at(-1)![1]), regularPrice: null, salePrice: null, currency: "PKR",
        availability: record.stock, stockQuantity: null, source: "fetch_jsonld",
      },
    }],
  }];
}));

const alerts: Alert[] = records.map((record, index) => {
  const oldPrice = record.checkpoints.at(-2)![1];
  const newPrice = record.checkpoints.at(-1)![1];
  return {
    id: `alert-${record.id}`, productId: record.id, variantId: record.id,
    previousObservationId: `${record.id}-before`, observationId: `${record.id}-after`,
    oldPrice: decimal(oldPrice), newPrice: decimal(newPrice), currency: "PKR",
    changePercent: (newPrice - oldPrice) / oldPrice * 100, threshold: 5,
    createdAt: today - record.alertDay * dayMs + 10 * 3_600_000, readAt: index === 3 ? now : null,
  };
});

export const previewWorkspace: Workspace = {
  competitors: records.map((record) => ({
    id: record.id, name: record.shop, hostname: new URL(record.url).hostname, active: true, createdAt: originDay,
  })),
  products: records.map((record) => previewDetails[record.id].product),
  recentAlerts: alerts,
  unreadCount: alerts.filter((alert) => alert.readAt === null).length,
};

export const previewSettings: Settings = { intervalMinutes: 1440, alertThreshold: 5, alertsEnabled: true };

export function previewHistory(id: string): Observation[] {
  const record = records.find((item) => item.id === id);
  if (!record) return [];
  const variant = previewDetails[id].variants[0];
  return Array.from({ length: 30 }, (_, offset) => {
    const index = 29 - offset;
    const checkpoint = record.checkpoints.findLast(([day]) => index >= day) ?? record.checkpoints[0];
    return {
      id: `${id}-${index}`, variantId: id, jobId: `check-${id}-${index}`,
      observedAt: offset === 0 ? variant.lastSeenAt : originDay + index * dayMs + 10 * 3_600_000,
      data: { ...variant.data, price: decimal(checkpoint[1]) },
    };
  });
}

export function previewDaily(id: string, from: number, to: number): Daily[] {
  return previewHistory(id).filter(({ observedAt }) => observedAt >= from && observedAt <= to)
    .reverse().map(({ observedAt, data }) => ({
      day: new Date(observedAt).toISOString().slice(0, 10), currency: data.currency,
      min: data.price, max: data.price, last: data.price, observations: 1, availability: data.availability,
    }));
}
