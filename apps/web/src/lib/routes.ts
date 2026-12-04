import { Bell, Package, Store, LayoutGrid, Settings as SettingsIcon } from "lucide-react";

export const navigation = [
  { path: "/", label: "Overview", icon: LayoutGrid },
  { path: "/products", label: "Products", icon: Package },
  { path: "/competitors", label: "Competitors", icon: Store },
  { path: "/alerts", label: "Alerts", icon: Bell },
] as const;
export const settings = { path: "/settings", label: "Settings", icon: SettingsIcon } as const;

export function readRoute() {
  const [path, query] = (window.location.hash.slice(1) || "/").split("?", 2);
  const product = /^\/products\/([^/]+)$/.exec(path);
  let id: string | undefined;
  if (product) {
    try { id = decodeURIComponent(product[1]); } catch { id = product[1]; }
  }
  const section = [...navigation, settings].find((item) => item.path === (id ? "/products" : path));
  return { path, id, query: new URLSearchParams(query), section };
}

export const productPath = (id: string) => `#/products/${encodeURIComponent(id)}`;
