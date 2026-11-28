import { isIP } from "node:net";

export function publicUrl(value: string): URL {
  const url = new URL(value);
  const host = url.hostname.toLowerCase();
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    (url.port && !["80", "443"].includes(url.port))
  ) {
    throw new Error(
      "Use a public HTTP(S) product URL without credentials or custom ports",
    );
  }
  if (
    !host.includes(".") ||
    host === "localhost" ||
    /\.(localhost|local|internal|test|invalid)$/.test(host) ||
    isIP(host.replace(/[\[\]]/g, "")) ||
    /^\d+(\.\d+){3}$/.test(host)
  ) {
    throw new Error("Use a public website hostname");
  }
  url.hash = "";
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_|fbclid$|gclid$)/i.test(key)) url.searchParams.delete(key);
  }
  url.searchParams.sort();
  return url;
}

export function hostname(value: string): string {
  return publicUrl(value).hostname.replace(/^www\./, "");
}

export async function fetchPage(
  value: string,
): Promise<{ html: string; status: number; url: string }> {
  let url = publicUrl(value);
  for (let redirects = 0; redirects <= 5; redirects++) {
    const response = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(15000),
      headers: {
        "User-Agent": "Intelecom-PriceTracker/1.0",
        Accept: "text/html",
      },
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location) throw new Error("Redirect has no location");
      url = publicUrl(new URL(location, url).href);
      if (hostname(url.href) !== hostname(value))
        throw new Error("Product redirects to a different competitor hostname");
      continue;
    }
    if (!response.ok) {
      await response.body?.cancel();
      return { html: "", status: response.status, url: url.href };
    }
    if (!response.headers.get("content-type")?.includes("text/html")) {
      await response.body?.cancel();
      throw new Error("Product URL did not return HTML");
    }
    const reader = response.body?.getReader();
    if (!reader) throw new Error("Empty product response");
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value: chunk } = await reader.read();
      if (done) break;
      size += chunk.byteLength;
      if (size > 5_000_000) {
        await reader.cancel();
        throw new Error("Product HTML exceeds 5 MB");
      }
      chunks.push(chunk);
    }
    const data = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      data.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return {
      html: new TextDecoder().decode(data),
      status: response.status,
      url: url.href,
    };
  }
  throw new Error("Too many product redirects");
}
