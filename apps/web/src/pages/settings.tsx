import { Bell, Clock3 } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Toggle, validateThreshold } from "../components/forms/fields";
import { PageHeader, Empty, ErrorNote } from "../components/ui";
import { previewSettings } from "../data/preview";
import { useRemote } from "../hooks/use-remote";
import { api } from "../lib/api";
import { errorText } from "../lib/format";
import type { Settings } from "../lib/types";

export function SettingsPage({ preview, revision, onSave, onOffline }: {
  preview: boolean; revision: number; onSave: () => void; onOffline: () => void;
}) {
  const remote = useRemote(preview ? null : String(revision), () => api.settings.get());
  const settings = preview ? previewSettings : remote.value;
  return <>
    <PageHeader title="Settings" description="Set the default check schedule and alert threshold for your workspace." />
    {remote.error ? <section className="panel"><ErrorNote>{remote.error}</ErrorNote></section>
      : settings ? <SettingsForm key={JSON.stringify(settings)} settings={settings} preview={preview} onSave={onSave} onOffline={onOffline} />
      : <section className="panel"><Empty title="Loading settings" icon={<Clock3 />} /></section>}
  </>;
}

function SettingsForm({ settings, preview, onSave, onOffline }: {
  settings: Settings; preview: boolean; onSave: () => void; onOffline: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (preview) { onOffline(); return; }
    const fields = new FormData(event.currentTarget);
    setError("");
    setBusy(true);
    try {
      await api.settings.update({
        intervalMinutes: Number(fields.get("interval")),
        alertThreshold: validateThreshold(Number(fields.get("threshold")))!,
        alertsEnabled: fields.has("alerts"),
      });
      onSave();
    } catch (error) { setError(errorText(error)); }
    finally { setBusy(false); }
  }
  return <form className="settings-form" onSubmit={submit}>
    <section className="panel settings-panel">
      <div className="panel-head"><span className="settings-icon"><Clock3 /></span><div><h2>Check schedule</h2><p>Applies to products using the workspace default</p></div></div>
      <div className="settings-fields"><label>Check interval (minutes)<input name="interval" type="number" required min="60" max="43200" step="1" defaultValue={settings.intervalMinutes} />
        <small>Between 60 and 43,200 minutes</small></label></div>
    </section>
    <section className="panel settings-panel">
      <div className="panel-head"><span className="settings-icon"><Bell /></span><div><h2>Price alerts</h2><p>Compare consecutive observations in the same currency</p></div></div>
      <div className="settings-fields">
        <Toggle name="alerts" defaultChecked={settings.alertsEnabled} description="Store new threshold alerts in the workspace inbox">Enable price alerts</Toggle>
        <label>Alert threshold (%)<input name="threshold" type="number" required min="0" max="1000" step="any" defaultValue={settings.alertThreshold} />
          <small>A price change must exceed this percentage to create an alert</small></label>
      </div>
    </section>
    {error && <ErrorNote>{error}</ErrorNote>}
    <div className="settings-actions"><button type="submit" className="button primary" disabled={busy}>{busy ? "Saving…" : "Save settings"}</button></div>
  </form>;
}
