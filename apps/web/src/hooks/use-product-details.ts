import { useRemote } from "./use-remote";
import type { Product, DetailLoader } from "../lib/types";

export function useDetails(products: Product[], load: DetailLoader, revision: number) {
  const ids = products.map(({ id }) => id);
  return useRemote(ids.length ? `${revision}:${JSON.stringify(ids)}` : null, () => load(ids));
}
