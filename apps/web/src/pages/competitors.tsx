import { ExternalLink, Pencil, Plus, RefreshCw, Store } from "lucide-react";

import { PageHeader, Empty, DetailLink } from "../components/ui";
import { number } from "../lib/format";
import type { Competitor, Workspace } from "../lib/types";

export function Competitors({ workspace, onAdd, onEdit, onRefresh, busy }: {
  workspace: Workspace; onAdd: () => void; onEdit: (value: Competitor) => void; onRefresh: (value: Competitor) => void; busy: boolean;
}) {
  return <>
    <PageHeader title="Competitors" description="Manage the storefronts your team tracks."
      actions={<button className="button primary" onClick={onAdd}><Plus />Add competitor</button>} />
    {workspace.competitors.length ? <div className="store-grid">
      {workspace.competitors.map((competitor) => {
        const count = workspace.products.filter((product) => product.competitorId === competitor.id).length;
        return <section className="panel store-card" key={competitor.id}>
          <div className="store-head"><span className="store-icon"><Store /></span><span className={`stock ${competitor.active ? "in_stock" : ""}`}><i />{competitor.active ? "Active" : "Paused"}</span></div>
          <h2>{competitor.name}</h2>
          <a className="source-link" href={`https://${competitor.hostname}`} target="_blank" rel="noreferrer">{competitor.hostname}<ExternalLink /></a>
          <div className="store-count"><strong>{number.format(count)}</strong><span>{count === 1 ? "tracked product" : "tracked products"}</span></div>
          <div className="store-actions">
            <DetailLink href={`#/products?competitor=${encodeURIComponent(competitor.id)}`}>View products</DetailLink>
            <span><button className="icon-button" aria-label={`Check products at ${competitor.name}`} title="Check active products" disabled={!competitor.active || count === 0 || busy} onClick={() => onRefresh(competitor)}><RefreshCw /></button>
              <button className="icon-button" aria-label={`Edit ${competitor.name}`} title="Edit competitor" onClick={() => onEdit(competitor)}><Pencil /></button></span>
          </div>
        </section>;
      })}
    </div> : <section className="panel"><Empty title="No competitors yet" icon={<Store />}>Add a storefront before tracking its product URLs</Empty></section>}
  </>;
}
