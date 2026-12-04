import { ExternalLink, Pencil, RefreshCw, ArrowLeft } from "lucide-react";
import { useState } from "react";

import { JobStatus } from "../components/job-status";
import { PriceHistory } from "../components/price-history";
import { PageHeader, Empty, ErrorNote, Select, Thumbnail, Stock } from "../components/ui";
import { previewHistory } from "../data/preview";
import { useRemote } from "../hooks/use-remote";
import { api } from "../lib/api";
import { price, timestamp, relative, intervalText } from "../lib/format";
import { productName, preferredVariant, variantLabel } from "../lib/products";
import type { Product, ProductDetail, Competitor, DailyLoader } from "../lib/types";

const pageSize = 12;

export function ProductPage({ product, detail, detailError, competitor, variantId, loadDaily, revision, preview, busy, onEdit, onRefresh, onJobFinish }: {
  product: Product; detail?: ProductDetail; detailError?: string; competitor?: Competitor; variantId: string;
  loadDaily: DailyLoader; revision: number; preview: boolean; busy: boolean; onEdit: () => void; onRefresh: () => void;
  onJobFinish: () => void;
}) {
  const [variantChoice, setVariantChoice] = useState(variantId);
  const [page, setPage] = useState(0);
  const variants = detail?.variants ?? [];
  const selected = variants.find((item) => item.id === variantChoice) ?? preferredVariant(variants);
  const history = useRemote(selected ? `${revision}:${selected.id}:${page}` : null, () => preview
    ? Promise.resolve(previewHistory(selected!.id).slice(page * pageSize, page * pageSize + pageSize + 1))
    : api.variants.history({ id: selected!.id, limit: pageSize + 1, offset: page * pageSize }));
  const name = productName(product, preferredVariant(variants));
  const active = product.active && competitor?.active !== false;
  function select(id: string) { setVariantChoice(id); setPage(0); }

  return <>
    <a href="#/products" className="back-link"><ArrowLeft />Products</a>
    <PageHeader title={name} description={`${competitor?.name ?? new URL(product.url).hostname} · ${active ? "Tracking active" : "Tracking paused"}`}
      actions={<><a className="button secondary" href={product.url} target="_blank" rel="noreferrer"><ExternalLink />Visit storefront</a>
        <button className="button secondary" onClick={onEdit}><Pencil />Edit tracking</button>
        <button className="button primary" disabled={!active || busy} onClick={onRefresh}><RefreshCw />Check now</button></>} />
    {detailError && <ErrorNote>{detailError}</ErrorNote>}
    <div className="product-detail-grid">
      <PriceHistory variants={variants} selected={selected} select={select} load={loadDaily} revision={revision} />
      <section className="panel snapshot">
        <div className="panel-head"><div><h2>Latest snapshot</h2><p>{selected ? relative(selected.lastSeenAt) : "Awaiting first observation"}</p></div></div>
        {selected && <div className="snapshot-item"><Thumbnail src={selected.data.images[0]} /><div>
          <strong>{selected.data.name}</strong><span>{variantLabel(selected)}</span>
        </div></div>}
        <dl>
          <div><dt>Price</dt><dd>{price(selected?.data.price, selected?.data.currency)}</dd></div>
          <div><dt>Availability</dt><dd><Stock stock={selected?.data.availability} /></dd></div>
          <div><dt>Variant coverage</dt><dd className="capitalized">{product.variantCoverage}</dd></div>
          <div><dt>Check interval</dt><dd>{product.intervalMinutes ? intervalText(product.intervalMinutes) : "Workspace default"}</dd></div>
          <div><dt>Alert threshold</dt><dd>{product.alertThreshold ? `${product.alertThreshold}%` : "Workspace default"}</dd></div>
          <div><dt>Next check</dt><dd>{active ? timestamp(product.nextCheckAt) : "Paused"}</dd></div>
        </dl>
        {product.warnings.length > 0 && <ul className="snapshot-warnings">{product.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>}
      </section>
    </div>
    {product.lastJobId && !preview && <JobStatus key={product.lastJobId} id={product.lastJobId} lastSuccessAt={product.lastSuccessAt} onFinish={onJobFinish} />}
    {variants.length > 0 && <section className="panel">
      <div className="panel-head"><div><h2>Observations</h2><p>Recorded prices and availability for this variant</p></div>
        <Select label="Observation variant" value={selected?.id ?? ""} onChange={select} className="variant-select">
          {variants.map((variant) => <option key={variant.id} value={variant.id}>{variant.data.name} · {variantLabel(variant)}</option>)}
        </Select>
      </div>
      {history.error ? <ErrorNote>{history.error}</ErrorNote> : history.pending ? <Empty title="Loading observations" />
        : history.value?.length ? <>
          <div className="table-scroll"><table className="observation-table">
            <thead><tr><th scope="col">Checked at</th><th scope="col">Price</th><th scope="col">Availability</th><th scope="col">Source</th></tr></thead>
            <tbody>{history.value.slice(0, pageSize).map((item) => <tr key={item.id}>
              <td>{timestamp(item.observedAt)}</td><td>{price(item.data.price, item.data.currency)}</td>
              <td><Stock stock={item.data.availability} /></td><td>{{ fetch_jsonld: "Page markup", browser_jsonld: "Rendered page", browser_ai: "Rendered page with AI" }[item.data.source]}</td>
            </tr>)}</tbody>
          </table></div>
          <div className="panel-footer pager"><span>Page {page + 1}</span><div>
            <button className="button secondary small" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
            <button className="button secondary small" disabled={history.value.length <= pageSize} onClick={() => setPage(page + 1)}>Next</button>
          </div></div>
        </> : <Empty title="No observations found" />}
    </section>}
  </>;
}
