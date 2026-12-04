import type { FormSpec } from "./editor";
import { stringField, optionalNumber, Toggle, TrackingFields, validateThreshold } from "./fields";
import { api } from "../../lib/api";
import type { Product, Competitor } from "../../lib/types";

export function productForm(competitors: Competitor[], save: (value: Product) => Promise<void>, product?: Product): FormSpec {
  return {
    title: product ? "Edit product tracking" : "Track a product",
    description: product ? "Leave an override blank to use workspace defaults." : "Enter a product URL from one of your competitor storefronts.",
    submitLabel: product ? "Save changes" : "Track product",
    fields: <>
      {product ? <Toggle name="active" defaultChecked={product.active}>Tracking active</Toggle> : <>
        <label>Competitor<select name="competitor" aria-label="Competitor" required defaultValue=""><option value="" disabled>Select a competitor</option>
          {competitors.map((item) => <option key={item.id} value={item.id}>{item.name}{item.active ? "" : " (paused)"}</option>)}
        </select></label>
        <label>Product URL<input name="url" type="url" required placeholder="https://store.example/products/item" /></label>
      </>}
      {!product && <details className="form-options"><summary>Tracking overrides</summary><TrackingFields /></details>}
      {product && <TrackingFields product={product} />}
    </>,
    async submit(form) {
      const options = { intervalMinutes: optionalNumber(form, "interval"), alertThreshold: validateThreshold(optionalNumber(form, "threshold")) };
      const result = product
        ? await api.products.update({ id: product.id, active: form.has("active"), ...options })
        : await api.products.create({ competitorId: stringField(form, "competitor"), url: stringField(form, "url"), ...options });
      await save(result);
    },
  };
}
