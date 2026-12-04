import { ArrowDownWideNarrow, Plus } from "lucide-react";
import { useState } from "react";

import { Pager } from "../components/pager";
import { ProductTable } from "../components/product-table";
import { PageHeader, Empty, ErrorNote, Select, SearchBox } from "../components/ui";
import { useDetails } from "../hooks/use-product-details";
import { productName } from "../lib/products";
import type { Workspace, DetailLoader } from "../lib/types";

const pageSize = 12;

export function Products({ workspace, loadDetails, revision, competitorId, onAdd }: {
  workspace: Workspace; loadDetails: DetailLoader; revision: number; competitorId: string; onAdd: () => void;
}) {
  const [search, setSearch] = useState("");
  const [shop, setShop] = useState(competitorId);
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const [order, setOrder] = useState("newest");
  const shops = new Map(workspace.competitors.map((item) => [item.id, item]));
  const query = search.trim().toLowerCase();
  const filtered = workspace.products.filter((product) => {
    const competitor = shops.get(product.competitorId);
    const active = product.active && competitor?.active !== false;
    return (!shop || product.competitorId === shop)
      && (!status || String(active) === status)
      && (!query || [product.url, productName(product), competitor?.name].some((value) => value?.toLowerCase().includes(query)));
  });
  if (order === "recent") filtered.sort((a, b) => (b.lastSuccessAt ?? 0) - (a.lastSuccessAt ?? 0));
  const currentPage = Math.min(page, Math.max(0, Math.ceil(filtered.length / pageSize) - 1));
  const start = currentPage * pageSize;
  const products = filtered.slice(start, start + pageSize);
  const details = useDetails(products, loadDetails, revision);
  return <>
    <PageHeader title="Products" description="Track product URLs and explore the latest snapshots from each storefront."
      actions={<button className="button primary" onClick={onAdd}><Plus />Track product</button>} />
    <section className="panel">
      <div className="filter-bar">
        <SearchBox value={search} onChange={(value) => { setSearch(value); setPage(0); }} />
        <Select label="Filter by competitor" value={shop} onChange={(value) => { setShop(value); setPage(0); }}>
          <option value="">All competitors</option>
          {workspace.competitors.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </Select>
        <Select label="Tracking status" value={status} onChange={(value) => { setStatus(value); setPage(0); }}>
          <option value="">All statuses</option><option value="true">Active</option><option value="false">Paused</option>
        </Select>
        <span className="sort-control"><ArrowDownWideNarrow /><Select label="Sort products" value={order} onChange={(value) => { setOrder(value); setPage(0); }}>
          <option value="newest">Newest added</option><option value="recent">Last checked</option>
        </Select></span>
      </div>
      {details.error && <ErrorNote>Some snapshots couldn’t load · {details.error}</ErrorNote>}
      {products.length ? <>
        <ProductTable products={products} details={details.value ?? {}} competitors={workspace.competitors} pending={details.pending} />
        <Pager page={currentPage} setPage={setPage} length={products.length} hasMore={start + pageSize < filtered.length} />
      </> : <Empty title={workspace.products.length ? "No matching products" : "No products are being tracked"}>
        {workspace.products.length ? "Try another search or clear a filter" : "Add a product URL to start collecting prices"}
      </Empty>}
    </section>
  </>;
}
