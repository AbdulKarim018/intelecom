import type { ApiClient } from "@intelecom/api/client";

export type Product = Awaited<ReturnType<ApiClient["products"]["list"]>>[number];
export type ProductDetail = Awaited<ReturnType<ApiClient["products"]["get"]>>;
export type Variant = ProductDetail["variants"][number];
export type Competitor = Awaited<ReturnType<ApiClient["competitors"]["list"]>>[number];
export type Alert = Awaited<ReturnType<ApiClient["alerts"]["list"]>>[number];
export type Settings = Awaited<ReturnType<ApiClient["settings"]["get"]>>;
export type Daily = Awaited<ReturnType<ApiClient["variants"]["daily"]>>[number];
export type Observation = Awaited<ReturnType<ApiClient["variants"]["history"]>>[number];
export type JobDetail = Awaited<ReturnType<ApiClient["jobs"]["get"]>>;

export interface Workspace {
  competitors: Competitor[];
  products: Product[];
  recentAlerts: Alert[];
  unreadCount: number;
}

export type Details = Record<string, ProductDetail | undefined>;
export type DetailLoader = (ids: string[]) => Promise<Details>;
export type DailyLoader = (id: string, from: number, to: number) => Promise<Daily[]>;
