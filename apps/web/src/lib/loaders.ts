import { previewDaily, previewDetails } from "../data/preview";
import { api } from "./api";
import type { DetailLoader, DailyLoader } from "./types";

export const loadDetails: DetailLoader = async (ids) => Object.fromEntries(await Promise.all(ids.map(async (id) =>
  [id, await api.products.get({ id })] as const)));
export const loadDaily: DailyLoader = (id, from, to) => api.variants.daily({ id, from, to });
export const loadPreviewDetails: DetailLoader = async (ids) => Object.fromEntries(ids.map((id) => [id, previewDetails[id]]));
export const loadPreviewDaily: DailyLoader = async (id, from, to) => previewDaily(id, from, to);
