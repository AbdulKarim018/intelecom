import { load } from "cheerio";
import { snapshotSchema, type Snapshot } from "@intelecom/api/models";
import { currencyCode, decimalPrice, minorUnits } from "./money";

type Node = Record<string, unknown>;
export type Extraction = {
  variants: Snapshot[];
  coverage: "complete" | "partial" | "unknown";
  warnings: string[];
};
const record = (value: unknown): Node =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Node)
    : {};
const list = (value: unknown): unknown[] =>
  value === undefined || value === null
    ? []
    : Array.isArray(value)
      ? value
      : [value];
const text = (value: unknown): string | null =>
  typeof value === "string" || typeof value === "number"
    ? String(value).trim() || null
    : null;
const decode = (value: unknown): string | null => {
  const result = text(value);
  return result ? load(result).text().trim() || null : null;
};

function absolute(value: unknown, base: string): string | null {
  const candidate = text(value);
  if (!candidate) return null;
  try {
    const url = new URL(candidate, base);
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function images(value: unknown, base: string): string[] {
  return [
    ...new Set(
      list(value)
        .map((image) =>
          absolute(
            typeof image === "object"
              ? (record(image).url ?? record(image).contentUrl)
              : image,
            base,
          ),
        )
        .filter((url): url is string => url !== null),
    ),
  ];
}

function availability(value: unknown): Snapshot["availability"] {
  const state = String(value ?? "")
    .split("/")
    .pop()
    ?.toLowerCase();
  switch (state) {
    case "instock":
    case "limitedavailability":
      return "in_stock";
    case "outofstock":
    case "soldout":
      return "out_of_stock";
    case "preorder":
    case "presale":
      return "preorder";
    case "backorder":
      return "backorder";
    case "discontinued":
      return "discontinued";
    default:
      return "unknown";
  }
}

function attributes(node: Node): Record<string, string> {
  const result: Record<string, string> = {};
  for (const key of ["color", "size", "material", "pattern"]) {
    const value = text(node[key]);
    if (value) result[key] = value;
  }
  for (const item of list(node.additionalProperty)) {
    const property = record(item);
    const name = text(property.name);
    const value = text(property.value);
    if (name && value) result[name] = value;
  }
  return result;
}

export function identifyVariant(
  value: {
    sourceId: string | null;
    sku: string | null;
    attributes: Record<string, string>;
    url: string;
  },
  multiple: boolean,
): string {
  if (value.sourceId) return `id:${value.sourceId}`;
  if (value.sku) return `sku:${value.sku}`;
  const attrs = Object.entries(value.attributes).sort(([a], [b]) =>
    a.localeCompare(b),
  );
  if (attrs.length) return `attributes:${JSON.stringify(attrs)}`;
  return multiple ? `url:${value.url}` : "default";
}

function snapshot(
  product: Node,
  offer: Node,
  url: string,
  source: Snapshot["source"],
  multiple: boolean,
): Snapshot | null {
  const offerUrl = absolute(offer.url ?? product.url, url) ?? url;
  const attrs = { ...attributes(product), ...attributes(offer) };
  const currency = currencyCode(offer.priceCurrency ?? product.priceCurrency);
  const price = decimalPrice(offer.price, currency);
  const stock = Number(record(offer.inventoryLevel).value);
  const stockQuantity =
    record(offer.inventoryLevel).value !== undefined &&
    Number.isInteger(stock) &&
    stock >= 0
      ? stock
      : null;
  const sourceId =
    new URL(offerUrl).searchParams.get("variant") ??
    text(product.productID ?? product.productId);
  const sku = text(offer.sku ?? product.sku);
  const name = decode(offer.name ?? product.name);
  if (!name) return null;
  const value = {
    sourceId,
    sku,
    name,
    description: decode(product.description),
    brand: decode(record(product.brand).name ?? product.brand),
    gtin: text(
      offer.gtin ??
        product.gtin ??
        offer.gtin13 ??
        product.gtin13 ??
        offer.gtin14 ??
        product.gtin14,
    ),
    attributes: attrs,
    images: images(offer.image ?? product.image, url),
    url: offerUrl,
    price,
    regularPrice: null,
    salePrice: null,
    currency,
    availability: availability(offer.availability),
    stockQuantity,
    source,
  };
  return snapshotSchema.parse({
    ...value,
    identityKey: identifyVariant(value, multiple),
  });
}

function samePage(candidate: unknown, target: string): boolean {
  const value = absolute(candidate, target);
  if (!value) return false;
  const path = (url: string) => new URL(url).pathname.replace(/\/$/, "");
  return (
    path(value) === path(target) &&
    new URL(value).hostname === new URL(target).hostname
  );
}

export function extractStructured(
  html: string,
  url: string,
  source: Snapshot["source"],
): Extraction {
  const $ = load(html);
  const nodes: Node[] = [];
  const warnings: string[] = [];
  const visit = (value: unknown) => {
    for (const item of list(value)) {
      const node = record(item);
      if (Object.keys(node).length) nodes.push(node);
      if (node["@graph"]) visit(node["@graph"]);
      if (node.mainEntity) visit(node.mainEntity);
    }
  };
  $("script[type='application/ld+json']").each((_, script) => {
    try {
      visit(JSON.parse($(script).text()));
    } catch {
      warnings.push("Malformed JSON-LD script");
    }
  });
  const byId = new Map(
    nodes
      .filter((node) => node["@id"])
      .map((node) => [String(node["@id"]), node]),
  );
  const resolve = (value: unknown): Node => {
    const node = record(value);
    return { ...byId.get(String(node["@id"])), ...node };
  };
  const products = nodes.filter((node) =>
    list(node["@type"]).some(
      (type) => type === "Product" || type === "ProductGroup",
    ),
  );
  const matches = products.filter((node) =>
    samePage(
      node.url ?? record(node.mainEntityOfPage)["@id"] ?? node["@id"],
      url,
    ),
  );
  const selected = matches.length
    ? matches
    : products.length === 1
      ? products
      : [];
  const found = new Map<string, Snapshot>();
  let explicitInventory = false;
  let unresolved = false;
  for (const product of selected) {
    const childNodes = list(product.hasVariant);
    if (childNodes.length) explicitInventory = true;
    const children = childNodes.length
      ? childNodes.map((child) => ({
          ...product,
          productID: undefined,
          productId: undefined,
          ...resolve(child),
          hasVariant: undefined,
          offers: resolve(child).offers,
        }))
      : [product];
    for (const child of children) {
      const offers = list(child.offers).map(resolve);
      const variants = offers.filter(
        (offer) => !list(offer["@type"]).includes("AggregateOffer"),
      );
      if (!variants.length) {
        unresolved = true;
        continue;
      }
      // Multiple offers are variants only when they carry distinct identities.
      if (variants.length > 1) explicitInventory = true;
      const productData =
        variants.length > 1
          ? {
              ...child,
              productID: undefined,
              productId: undefined,
              sku: undefined,
            }
          : child;
      for (const offer of variants) {
        const value = snapshot(
          productData,
          offer,
          url,
          source,
          childNodes.length > 1 || variants.length > 1,
        );
        if (!value) {
          unresolved = true;
          continue;
        }
        if (variants.length > 1 && value.identityKey === `url:${url}`) {
          unresolved = true;
          continue;
        }
        const previous = found.get(value.identityKey);
        if (
          previous &&
          (previous.price !== value.price ||
            previous.availability !== value.availability)
        ) {
          warnings.push(
            `Conflicting structured offers for ${value.identityKey}`,
          );
          unresolved = true;
          continue;
        }
        found.set(
          value.identityKey,
          previous
            ? {
                ...previous,
                name:
                  value.name.length > previous.name.length
                    ? value.name
                    : previous.name,
                images: [...new Set([...value.images, ...previous.images])],
              }
            : value,
        );
      }
    }
  }
  // Shopify embeds full variant details in JSON scripts even when JSON-LD images are generic.
  $("script[type='application/json']").each((_, script) => {
    let data: Node;
    try {
      data = record(JSON.parse($(script).text()));
    } catch {
      return;
    }
    const product = Array.isArray(data.variants) ? data : record(data.product);
    if (!Array.isArray(product.variants)) return;
    if (
      !samePage(product.url, url) &&
      text(product.handle) !== new URL(url).pathname.split("/").pop()
    )
      return;
    for (const raw of product.variants) {
      const variant = record(raw);
      const key = `id:${variant.id}`;
      const current = found.get(key);
      if (!current) continue;
      const attrs = { ...current.attributes };
      list(product.options).forEach((option, index) => {
        const name = text(record(option).name ?? option);
        const value = text(variant[`option${index + 1}`]);
        if (name && value) attrs[name] = value;
      });
      const ownImages = images(variant.featured_image ?? variant.image, url);
      const regular =
        typeof variant.compare_at_price === "number" && current.currency
          ? decimalPrice(variant.compare_at_price / 100, current.currency)
          : null;
      const discounted =
        regular &&
        current.price &&
        minorUnits(regular, current.currency)! >
          minorUnits(current.price, current.currency)!;
      found.set(key, {
        ...current,
        attributes: attrs,
        images: ownImages.length ? ownImages : current.images,
        regularPrice: discounted ? regular : null,
        salePrice: discounted ? current.price : null,
      });
    }
  });
  if (found.size === 1) {
    const current = [...found.values()][0]!;
    const regularText = $(".summary .price del .woocommerce-Price-amount")
      .first()
      .text()
      .replace(/[^\d.,]/g, "");
    const regular = decimalPrice(regularText, current.currency);
    if (
      regular &&
      current.price &&
      minorUnits(regular, current.currency)! >
        minorUnits(current.price, current.currency)!
    ) {
      found.set(current.identityKey, {
        ...current,
        regularPrice: regular,
        salePrice: current.price,
      });
    }
  }
  if (found.size && !explicitInventory)
    warnings.push("Page does not declare a complete variant inventory");
  if (unresolved)
    warnings.push("Some structured offers were ambiguous or incomplete");
  return {
    variants: [...found.values()],
    coverage: unresolved
      ? "partial"
      : explicitInventory
        ? "complete"
        : "unknown",
    warnings: [...new Set(warnings)],
  };
}

export function cleanedMarkup(html: string): string {
  const $ = load(html);
  $(
    "script, style, noscript, nav, header, footer, iframe, svg, template",
  ).remove();
  $("*").each((_, element) => {
    if (element.type !== "tag") return;
    for (const key of Object.keys(element.attribs)) {
      if (
        ![
          "src",
          "srcset",
          "alt",
          "href",
          "content",
          "itemprop",
          "itemtype",
          "class",
          "id",
          "value",
          "name",
          "selected",
        ].includes(key)
      )
        $(element).removeAttr(key);
    }
  });
  const main = $(
    "main, [itemtype*='schema.org/Product'], .product-summary, .product-detail",
  ).first();
  return (main.length ? $.html(main) : ($("body").html() ?? ""))
    .replace(/\s+/g, " ")
    .slice(0, 40000);
}
