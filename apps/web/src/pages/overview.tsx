import { ArrowRight, Plus } from "lucide-react";
import { useState, type ReactNode } from "react";

import { AlertEntry, NoAlerts } from "../components/alert-entry";
import { PriceHistory } from "../components/price-history";
import { ProductTable } from "../components/product-table";
import { PageHeader, Empty, ErrorNote, DetailLink } from "../components/ui";
import { useDetails } from "../hooks/use-product-details";
import { number, relative } from "../lib/format";
import type { Workspace, Details, DetailLoader, DailyLoader } from "../lib/types";

function Stat({ label, value, caption, href }: { label: string; value: number; caption: ReactNode; href: string }) {
  return <a className="stat" href={href}><div className="stat-label">{label}<ArrowRight aria-hidden="true" /></div>
    <strong>{number.format(value)}</strong><span>{caption}</span>
  </a>;
}

function LatestMovement({ workspace, details }: { workspace: Workspace; details: Details }) {
  const indexed = new Map(workspace.products.map((product) => [product.id, product]));
  return <section className="panel movement-panel">
    <div className="panel-head"><div><h2>Price movements</h2><p>Latest threshold alerts</p></div></div>
    {workspace.recentAlerts.length === 0 ? <NoAlerts /> : <div className="movement-list">
      {workspace.recentAlerts.map((alert) => {
        const product = indexed.get(alert.productId);
        return <AlertEntry key={alert.id} alert={alert} product={product} detail={details[alert.productId]} competitor={workspace.competitors.find((item) => item.id === product?.competitorId)} />;
      })}
    </div>}
    <div className="panel-footer"><DetailLink href="#/alerts">View all alerts</DetailLink></div>
  </section>;
}

export function Overview({ workspace, loadDetails, loadDaily, revision, onAdd }: {
  workspace: Workspace; loadDetails: DetailLoader; loadDaily: DailyLoader; revision: number; onAdd: () => void;
}) {
  const [chartId, setChartId] = useState("");
  const recent = workspace.products.slice(0, 5);
  const overviewIds = new Set([...recent.map((item) => item.id), ...workspace.recentAlerts.map((item) => item.productId)]);
  const loaded = useDetails(workspace.products.filter((item) => overviewIds.has(item.id)), loadDetails, revision);
  const details = loaded.value ?? {};
  const variants = workspace.products.flatMap((item) => details[item.id]?.variants ?? []);
  const selected = variants.find((item) => item.id === chartId)
    ?? variants.find((item) => item.data.price !== null && item.data.currency) ?? variants[0];
  const activeShops = new Set(workspace.competitors.filter(({ active }) => active).map(({ id }) => id));
  const activeProducts = workspace.products.filter((item) => item.active && activeShops.has(item.competitorId));
  const lastCheck = workspace.products.reduce((latest, item) => Math.max(latest, item.lastSuccessAt ?? 0), 0);

  return <>
    <PageHeader title="Price overview" description="Track prices, stock and changes across competitor storefronts."
      actions={<button className="button primary" onClick={onAdd}><Plus />Track product</button>} />
    <div className="stats panel" aria-label="Tracking summary">
      <Stat label="Tracked products" value={workspace.products.length} caption={`${activeProducts.length} actively tracked`} href="#/products" />
      <Stat label="Competitors" value={workspace.competitors.length} caption={`${activeShops.size} active storefronts`} href="#/competitors" />
      <Stat label="Unread alerts" value={workspace.unreadCount} caption="Price threshold alerts" href="#/alerts?unread=true" />
      <Stat label="Products checked" value={workspace.products.filter((item) => item.lastSuccessAt !== null).length}
        caption={lastCheck ? `Latest check · ${relative(lastCheck)}` : "Awaiting first check"} href="#/products" />
    </div>
    <div className="overview-grid">
      <PriceHistory variants={variants} selected={selected} select={setChartId} load={loadDaily} revision={revision} />
      <LatestMovement workspace={workspace} details={details} />
    </div>
    <section className="panel">
      <div className="panel-head products-heading"><div><h2>Tracked products</h2><p>Latest observed prices and availability</p></div>
        <a href="#/products" className="button secondary">View all products<ArrowRight /></a>
      </div>
      {loaded.error && <ErrorNote>Some snapshots couldn’t load · {loaded.error}</ErrorNote>}
      {recent.length ? <ProductTable products={recent} details={details} competitors={workspace.competitors} pending={loaded.pending} />
        : <Empty title="No products are being tracked">Add a product URL to start collecting prices</Empty>}
    </section>
  </>;
}
