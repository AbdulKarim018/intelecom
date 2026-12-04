import { ChevronRight } from "lucide-react";

import { Thumbnail, Stock } from "./ui";
import { price, timestamp, relative } from "../lib/format";
import { productName, preferredVariant } from "../lib/products";
import { productPath } from "../lib/routes";
import type { Product, Competitor, Details } from "../lib/types";

export function ProductTable({ products, details, competitors, pending }: {
  products: Product[]; details: Details; competitors: Competitor[]; pending: boolean;
}) {
  const shops = new Map(competitors.map((value) => [value.id, value]));
  return <div className="table-scroll"><table className="product-table">
    <thead><tr><th scope="col">Product</th><th scope="col">Competitor</th><th scope="col" className="price-cell">Latest price</th>
      <th scope="col">Availability</th><th scope="col">Last checked</th><th scope="col"><span className="sr-only">Details</span></th>
    </tr></thead>
    <tbody>{products.map((product) => {
      const variants = details[product.id]?.variants;
      const variant = preferredVariant(variants);
      const competitor = shops.get(product.competitorId);
      const name = productName(product, variant);
      const url = productPath(product.id);
      const hasPrice = variant?.data.price != null;
      return <tr key={product.id}>
        <td><a href={url} className="product-name">
          <Thumbnail src={variant?.data.images[0]} />
          <span><strong title={name}>{name}</strong><small>{variants?.length ? `${variants.length} observed ${variants.length === 1 ? "variant" : "variants"}` : pending ? "Loading snapshot" : product.lastSuccessAt ? "Snapshot unavailable" : "Awaiting snapshot"}</small></span>
        </a></td>
        <td><span className="shop-name">{competitor?.name ?? new URL(product.url).hostname}</span></td>
        <td className="price-cell" title={hasPrice ? variant.data.name : undefined}>{hasPrice && <small>{variant.data.currency}</small>}{hasPrice ? price(variant.data.price) : "—"}</td>
        <td>{!product.active || competitor?.active === false ? <span className="stock"><i />Paused</span> : <Stock stock={variant?.data.availability} />}</td>
        <td className="last-cell" title={product.lastSuccessAt ? timestamp(product.lastSuccessAt) : undefined}>{relative(product.lastSuccessAt)}</td>
        <td><a href={url} className="icon-button row-link" aria-label={`Open ${name}`}><ChevronRight /></a></td>
      </tr>;
    })}</tbody>
  </table></div>;
}
