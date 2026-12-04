import { useState, type ReactNode, type FormEvent } from "react";

import { ErrorNote, Modal } from "../ui";
import { errorText } from "../../lib/format";

export type FormSpec = {
  title: string;
  description: string;
  submitLabel: string;
  fields: ReactNode;
  submit: (form: FormData) => Promise<void>;
};

export function Editor({ spec, close }: { spec: FormSpec; close: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    try { await spec.submit(new FormData(event.currentTarget)); }
    catch (error) { setError(errorText(error)); }
    finally { setBusy(false); }
  }

  return <Modal title={spec.title} close={() => { if (!busy) close(); }}>
    <p className="modal-copy">{spec.description}</p>
    <form className="editor-form" onSubmit={submit}>
      {spec.fields}
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="form-actions">
        <button type="button" className="button secondary" onClick={close} disabled={busy}>Cancel</button>
        <button type="submit" className="button primary" disabled={busy}>{busy ? "Saving…" : spec.submitLabel}</button>
      </div>
    </form>
  </Modal>;
}
