import type { FormSpec } from "./editor";
import { stringField, Toggle } from "./fields";
import { api } from "../../lib/api";
import type { Competitor } from "../../lib/types";

export function competitorForm(save: (value: Competitor) => Promise<void>, competitor?: Competitor): FormSpec {
  return {
    title: competitor ? "Edit competitor" : "Add competitor",
    description: competitor ? "Pausing a competitor pauses checks across its products." : "Add a storefront before tracking its product URLs.",
    submitLabel: competitor ? "Save changes" : "Add competitor",
    fields: <>
      <label>Competitor name<input name="name" required maxLength={200} placeholder="e.g. Chase Value" defaultValue={competitor?.name} /></label>
      {competitor ? <Toggle name="active" defaultChecked={competitor.active}>Tracking active</Toggle>
        : <label>Storefront URL<input name="website" type="url" required placeholder="https://store.example" /></label>}
    </>,
    async submit(form) {
      const name = stringField(form, "name");
      const result = competitor
        ? await api.competitors.update({ id: competitor.id, name, active: form.has("active") })
        : await api.competitors.create({ name, website: stringField(form, "website") });
      await save(result);
    },
  };
}
