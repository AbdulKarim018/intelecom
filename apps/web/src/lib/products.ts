import type { Product, Variant } from "./types";

export function productName(product: Product, variant?: Variant) {
  if (variant) return variant.data.name;
  const url = new URL(product.url);
  const slug = url.pathname.split("/").filter(Boolean).at(-1);
  if (!slug) return url.hostname;
  let decoded = slug;
  try { decoded = decodeURIComponent(slug); } catch { /* Keep the stored path. */ }
  const text = decoded.replace(/[-_]+/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function preferredVariant(variants: Variant[] = []) {
  return variants.find(({ data }) => data.price !== null && data.availability === "in_stock")
    ?? variants.find(({ data }) => data.price !== null)
    ?? variants[0];
}

export const stockLabels = {
  in_stock: "In stock",
  out_of_stock: "Out of stock",
  preorder: "Preorder",
  backorder: "Backorder",
  discontinued: "Discontinued",
  unknown: "Unknown",
} as const;

export function variantLabel(item: Variant) {
  return Object.values(item.data.attributes).join(" / ") || item.data.sku || "Storefront variant";
}
