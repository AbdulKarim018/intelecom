import { describe, expect, spyOn, test } from "bun:test";
import { readFileSync } from "node:fs";
import { extractStructured } from "../src/scraping/extract";
import { minorUnits, priceChange } from "../src/scraping/money";
import {
  cloudflareProviders,
  scrapeProduct,
  type ScrapeProviders,
} from "../src/scraping/pipeline";

const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}.html`, import.meta.url), "utf8");
const urls = {
  kidzify:
    "https://kidzifytoys.com/product/spark-effect-led-sword-futuristic-light-up-battle-toy-for-kids/",
  imtiaz: "https://shop.imtiaz.com.pk/product/fresh-tomatoes-500g-363780",
  kababjees:
    "https://kababjeesfriedchicken.com/product/SMOKY-FRIED-CHICKEN-MANDI",
  chase:
    "https://chasevalue.pk/products/mens-watch-chase-value-109681-a1-silver?variant=43600677994573",
};

describe("representative product pages", () => {
  test("extracts initial JSON-LD and rendered variants with their own images", () => {
    const sword = extractStructured(
      fixture("kidzify"),
      urls.kidzify,
      "fetch_jsonld",
    );
    expect(sword.variants[0]?.price).toBe("4999.00");
    expect(sword.variants[0]?.images.length).toBeGreaterThan(1);
    expect(
      extractStructured(fixture("imtiaz"), urls.imtiaz, "fetch_jsonld")
        .variants[0]?.price,
    ).toBe("122.20");
    expect(
      extractStructured(fixture("kababjees"), urls.kababjees, "browser_jsonld")
        .variants[0]?.price,
    ).toBe("1250.00");
    const watch = extractStructured(
      fixture("chase"),
      urls.chase,
      "browser_jsonld",
    );
    expect(watch.variants).toHaveLength(3);
    expect(
      new Set(watch.variants.map((variant) => variant.images[0])).size,
    ).toBe(3);
    expect(
      watch.variants.find((variant) => variant.sourceId === "43600677994573")
        ?.availability,
    ).toBe("in_stock");
  });

  test("falls back from fetch to rendered JSON-LD and stops before AI", async () => {
    const originalTimeout = globalThis.setTimeout;
    const timeout = spyOn(globalThis, "setTimeout").mockImplementation(
      (callback, milliseconds, ...args) =>
        originalTimeout(
          callback,
          milliseconds === 11000 ? 0 : milliseconds,
          ...args,
        ),
    );
    try {
      const binding = cloudflareProviders({
        BROWSER: {
          quickAction: async () =>
            Response.json({ success: true, result: fixture("kababjees") }),
        },
      } as unknown as Env);
      const result = await scrapeProduct(urls.kababjees, {
        fetch: async () => ({
          html: "<html>loading</html>",
          status: 200,
          url: urls.kababjees,
        }),
        render: binding.render,
        ai: async () => {
          throw new Error("AI should not be needed");
        },
      });
      expect(timeout).toHaveBeenCalledWith(expect.any(Function), 11000);
      expect(result.variants[0]?.source).toBe("browser_jsonld");
      expect(result.stages).toHaveLength(2);
    } finally {
      timeout.mockRestore();
    }
  });

  test("accepts evidenced AI output and rejects an invented price", async () => {
    const base = extractStructured(
      fixture("imtiaz"),
      urls.imtiaz,
      "fetch_jsonld",
    ).variants[0]!;
    const providers: ScrapeProviders = {
      fetch: async () => ({ html: "", status: 403, url: urls.imtiaz }),
      render: async () =>
        "<main><h1>Fresh Tomatoes 500g</h1><span>PKR 122.20</span></main>",
      ai: async () => ({
        variants: [{ ...base, currency: null, priceEvidence: "PKR 122.20" }],
      }),
    };
    const extracted = (await scrapeProduct(urls.imtiaz, providers)).variants[0];
    expect(extracted?.price).toBe("122.20");
    expect(extracted?.currency).toBe("PKR");
    providers.ai = async () => ({
      variants: [{ ...base, price: "999.00", priceEvidence: "PKR 122.20" }],
    });
    expect(
      (await scrapeProduct(urls.imtiaz, providers)).variants[0]?.price,
    ).toBeNull();
  });

  test("uses precise money and a strict percentage threshold", () => {
    expect(minorUnits("122.20", "PKR")).toBe(12220);
    expect(minorUnits("1.001", "PKR")).toBeNull();
    expect(priceChange(10000, 10500, 5)).toBeNull();
    expect(priceChange(10000, 10501, 5)).toBeGreaterThan(5);
    expect(priceChange(10000, 9000, 5)).toBe(-10);
    expect(priceChange(0, 100, 5)).toBeNull();
  });
});
