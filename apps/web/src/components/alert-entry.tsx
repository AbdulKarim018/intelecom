import { ArrowDownRight, ArrowUpRight, Bell } from "lucide-react";

import { Empty } from "./ui";
import { price, timestamp, relative, percent } from "../lib/format";
import { productName } from "../lib/products";
import { productPath } from "../lib/routes";
import type { Product, ProductDetail, Competitor, Alert } from "../lib/types";

export function Change({ value }: { value: number }) {
  return <span className={`change ${value < 0 ? "down" : value > 0 ? "up" : ""}`}>{percent(value)}</span>;
}

export function AlertEntry({ alert, product, detail, competitor, onRead, busy }: {
  alert: Alert; product?: Product; detail?: ProductDetail; competitor?: Competitor;
  onRead?: () => void; busy?: boolean;
}) {
  const variant = detail?.variants.find((item) => item.id === alert.variantId);
  return <div className="alert-entry">
    {product
      ? <a className="alert-item" href={`${productPath(product.id)}?variant=${encodeURIComponent(alert.variantId)}`}>
        <AlertSummary alert={alert} name={productName(product, variant)} competitor={competitor?.name} />
      </a>
      : <div className="alert-item"><AlertSummary alert={alert} name="Tracked product" competitor={competitor?.name} /></div>}
    {onRead && alert.readAt === null && <button className="button subtle small read-button" onClick={onRead} disabled={busy}>Mark as read</button>}
  </div>;
}

function AlertSummary({ alert, name, competitor }: { alert: Alert; name: string; competitor?: string }) {
  const down = alert.changePercent < 0;
  return <>
    <span className={`movement-icon ${down ? "down" : "up"}`} aria-hidden="true">{down ? <ArrowDownRight /> : <ArrowUpRight />}</span>
    <span className="alert-copy">
      <strong title={name}>{name}</strong>
      <span className="alert-prices" title={competitor}>{price(alert.oldPrice, alert.currency)} <span aria-label="to">→</span> {price(alert.newPrice)}</span>
    </span>
    <span className="alert-meta"><Change value={alert.changePercent} /><time dateTime={new Date(alert.createdAt).toISOString()} title={timestamp(alert.createdAt)}>{relative(alert.createdAt)}</time></span>
  </>;
}

export function NoAlerts({ unread = false }: { unread?: boolean }) {
  return <Empty title={unread ? "You’re all caught up" : "No price movements yet"} icon={<Bell />}>
    {unread ? "New alerts will appear here" : "Alerts appear when a price crosses its configured threshold"}
  </Empty>;
}
