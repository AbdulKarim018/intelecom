import type { ReactNode } from "react";

import type { Product } from "../../lib/types";

export const stringField = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
export const optionalNumber = (form: FormData, key: string) => stringField(form, key) ? Number(form.get(key)) : null;

export function Toggle({ name, defaultChecked, children, description }: {
  name: string; defaultChecked: boolean; children: ReactNode; description?: string;
}) {
  return <label className="toggle-row"><span><strong>{children}</strong>{description && <small>{description}</small>}</span>
    <input type="checkbox" className="toggle" name={name} defaultChecked={defaultChecked} />
  </label>;
}

export function TrackingFields({ product }: { product?: Product }) {
  return <div className="form-columns">
    <label>Check interval (minutes)<input name="interval" type="number" min="60" max="43200" step="1" placeholder="Workspace default" defaultValue={product?.intervalMinutes ?? ""} /></label>
    <label>Alert threshold (%)<input name="threshold" type="number" min="0" max="1000" step="any" placeholder="Workspace default" defaultValue={product?.alertThreshold ?? ""} /></label>
  </div>;
}

export function validateThreshold(value: number | null) {
  if (value !== null && value <= 0) throw new Error("Alert threshold must be greater than zero");
  return value;
}
