import { ChevronDown, ChevronRight, Package, Search, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { stockLabels } from "../lib/products";
import type { Variant } from "../lib/types";

export function PageHeader({ title, description, actions }: { title: string; description: string; actions?: ReactNode }) {
  return <div className="page-heading">
    <div><h1>{title}</h1><p>{description}</p></div>
    {actions && <div className="heading-actions">{actions}</div>}
  </div>;
}

export function Empty({ title, children, icon = <Package /> }: { title: string; children?: ReactNode; icon?: ReactNode }) {
  return <div className="empty"><span className="empty-icon">{icon}</span><strong>{title}</strong>{children && <p>{children}</p>}</div>;
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return <p className="error-note" role="alert">{children}</p>;
}

export function Select({ label, value, onChange, children, className = "" }: {
  label: string; value: string; onChange: (value: string) => void; children: ReactNode; className?: string;
}) {
  return <span className={`select-wrap ${className}`}>
    <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>{children}</select>
    <ChevronDown aria-hidden="true" />
  </span>;
}

export function SearchBox({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <label className="search-box"><Search aria-hidden="true" />
    <input type="search" aria-label="Search products" placeholder="Search products" value={value} onChange={(event) => onChange(event.target.value)} />
  </label>;
}

export function Thumbnail({ src }: { src?: string }) {
  const [failed, setFailed] = useState<string>();
  return <span className="thumbnail" aria-hidden="true">
    {src && src !== failed && /^https?:\/\//i.test(src)
      ? <img src={src} alt="" referrerPolicy="no-referrer" loading="lazy" onError={() => setFailed(src)} />
      : <Package />}
  </span>;
}

export function Stock({ stock }: { stock?: Variant["data"]["availability"] }) {
  return <span className={`stock ${stock ?? "unknown"}`}><i />{stock ? stockLabels[stock] : "Unknown"}</span>;
}

export function DetailLink({ href, children }: { href: string; children: ReactNode }) {
  return <a className="detail-link" href={href}>{children}<ChevronRight aria-hidden="true" /></a>;
}

export function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return <dialog ref={ref} aria-labelledby="modal-title" onCancel={(event) => { event.preventDefault(); close(); }}>
    <div className="modal-heading"><h2 id="modal-title">{title}</h2>
      <button className="icon-button" type="button" aria-label="Close dialog" onClick={close}><X /></button>
    </div>
    {children}
  </dialog>;
}
