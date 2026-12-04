import { createApiClient } from "@intelecom/api/client";

import type { JobDetail, Workspace } from "./types";

export const api = createApiClient(window.location.origin);

async function collect<T>(load: (offset: number) => Promise<T[]>, first: T[] = []) {
  const result = [...first];
  for (let offset = first.length; offset <= 100_000; offset += 100) {
    const page = await load(offset);
    result.push(...page);
    if (page.length < 100) break;
  }
  return result;
}

export async function loadWorkspace(): Promise<Workspace> {
  const unreadPage = (offset: number) => api.alerts.list({ unread: "true", limit: 100, offset });
  const [competitors, products, recentAlerts, firstUnread] = await Promise.all([
    collect((offset) => api.competitors.list({ limit: 100, offset })),
    collect((offset) => api.products.list({ limit: 100, offset })),
    api.alerts.list({ limit: 4 }),
    unreadPage(0),
  ]);
  const unreadCount = firstUnread.length < 100
    ? firstUnread.length
    : (await collect(unreadPage, firstUnread)).length;
  return { competitors, products, recentAlerts, unreadCount };
}

export const isJobRunning = (status: JobDetail["job"]["status"]) =>
  status === "pending" || status === "queued" || status === "processing";
