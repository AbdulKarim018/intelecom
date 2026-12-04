import { useState } from "react";

import { AlertEntry, NoAlerts } from "../components/alert-entry";
import { Pager } from "../components/pager";
import { PageHeader, Empty, ErrorNote } from "../components/ui";
import { useDetails } from "../hooks/use-product-details";
import { useRemote } from "../hooks/use-remote";
import { api } from "../lib/api";
import type { Alert, Workspace, DetailLoader } from "../lib/types";

const pageSize = 12;

export function Alerts({ workspace, loadDetails, revision, preview, initialUnread, onRead, busy }: {
  workspace: Workspace; loadDetails: DetailLoader; revision: number; preview: boolean; initialUnread: boolean;
  onRead: (alert: Alert) => void; busy: boolean;
}) {
  const [unread, setUnread] = useState(initialUnread);
  const [page, setPage] = useState(0);
  const remote = useRemote(preview ? null : `${revision}:${unread}:${page}`, () =>
    api.alerts.list({ limit: pageSize + 1, offset: page * pageSize, ...(unread ? { unread: "true" } : {}) }));
  const alerts = preview ? workspace.recentAlerts.filter((item) => !unread || item.readAt === null) : remote.value ?? [];
  const visible = alerts.slice(0, pageSize);
  const ids = new Set(visible.map((alert) => alert.productId));
  const products = workspace.products.filter((item) => ids.has(item.id));
  const details = useDetails(products, loadDetails, revision);
  return <>
    <PageHeader title="Alerts" description="Review price movements that exceeded your tracking thresholds." />
    <section className="panel inbox">
      <div className="filter-bar">
        <div className="segmented" aria-label="Alert filter">
          <button aria-pressed={!unread} onClick={() => { setUnread(false); setPage(0); }}>All alerts</button>
          <button aria-pressed={unread} onClick={() => { setUnread(true); setPage(0); }}>Unread <span>{workspace.unreadCount}</span></button>
        </div>
      </div>
      {remote.error ? <ErrorNote>{remote.error}</ErrorNote> : remote.pending ? <Empty title="Loading alerts" />
        : visible.length ? <>
          <div className="inbox-list">{visible.map((alert) => {
            const product = products.find((item) => item.id === alert.productId);
            return <AlertEntry key={alert.id} alert={alert} product={product} detail={details.value?.[alert.productId]}
              competitor={workspace.competitors.find((item) => item.id === product?.competitorId)} onRead={() => {
                if (unread && visible.length === 1 && page > 0) setPage(page - 1);
                onRead(alert);
              }} busy={busy} />;
          })}</div>
          {!preview && <Pager page={page} setPage={setPage} length={visible.length} hasMore={alerts.length > pageSize} />}
        </> : <><NoAlerts unread={unread} />{page > 0 && <div className="panel-footer"><button className="button secondary" onClick={() => setPage(page - 1)}>Previous page</button></div>}</>}
    </section>
  </>;
}
