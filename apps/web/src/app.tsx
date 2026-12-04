import { X, RefreshCw, CircleHelp } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { AppShell } from "./components/app-shell";
import { competitorForm } from "./components/forms/competitor-form";
import { Editor, type FormSpec } from "./components/forms/editor";
import { productForm } from "./components/forms/product-form";
import { PageHeader, Empty, ErrorNote, Modal } from "./components/ui";
import { previewDetails } from "./data/preview";
import { useRemote } from "./hooks/use-remote";
import { useWorkspace } from "./hooks/use-workspace";
import { api, isJobRunning } from "./lib/api";
import { errorText } from "./lib/format";
import { loadDetails, loadDaily, loadPreviewDetails, loadPreviewDaily } from "./lib/loaders";
import { readRoute, productPath } from "./lib/routes";
import type { Product, Competitor, Alert } from "./lib/types";
import { Alerts } from "./pages/alerts";
import { Competitors } from "./pages/competitors";
import { Overview } from "./pages/overview";
import { ProductPage } from "./pages/product-detail";
import { Products } from "./pages/products";
import { SettingsPage } from "./pages/settings";

type Notice = { message: string; error?: boolean };

export function App() {
  const [route, setRoute] = useState(readRoute);
  const { workspace, setWorkspace, source, refreshing, revision, connectionError, reload } = useWorkspace();
  const [modal, setModal] = useState<FormSpec>();
  const [offlineModal, setOfflineModal] = useState(false);
  const [offlineRetryFailed, setOfflineRetryFailed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notice, setNotice] = useState<Notice>();
  const [busy, setBusy] = useState(false);
  const focusOnRoute = useRef(false);
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    const navigate = () => {
      focusOnRoute.current = true;
      setRoute(readRoute());
      setMobileOpen(false);
      setModal(undefined);
      setOfflineModal(false);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);

  useEffect(() => {
    const page = route.section?.label === "Overview" ? "Price overview" : route.id ? "Product details" : route.section?.label ?? "Page unavailable";
    document.title = `Intelecom · ${page}`;
    if (focusOnRoute.current) main.current?.focus({ preventScroll: true });
  }, [route]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(undefined), 6500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const preview = source === "preview";
  const detailRequest = useRemote(route.id && source === "live" ? `${route.id}:${revision}` : null, () => api.products.get({ id: route.id! }));
  const detail = route.id ? preview ? previewDetails[route.id] : detailRequest.value : undefined;
  const product = detail?.product ?? workspace?.products.find(({ id }) => id === route.id);
  const getDetails = preview ? loadPreviewDetails : loadDetails;
  const getDaily = preview ? loadPreviewDaily : loadDaily;
  const close = () => setModal(undefined);

  function openOffline() {
    setOfflineRetryFailed(false);
    setOfflineModal(true);
  }

  function requireLive(action: () => void) {
    if (source !== "live") { openOffline(); return; }
    action();
  }

  async function productSaved(value: Product, editing = false) {
    setWorkspace((current) => current ? {
      ...current,
      products: editing ? current.products.map((item) => item.id === value.id ? value : item) : [value, ...current.products],
    } : current);
    close();
    window.location.hash = productPath(value.id);
    setNotice({ message: editing ? "Tracking updated" : value.lastJobId ? "Product added · first check queued" : "Product added" });
    await reload();
  }

  function openTrackProduct() {
    requireLive(() => {
      if (workspace?.competitors.length) {
        setModal(productForm(workspace.competitors, (value) => productSaved(value)));
      } else {
        setModal(competitorForm(async (value) => {
          setNotice({ message: "Competitor added" });
          setModal(productForm([value], (value) => productSaved(value)));
          await reload();
        }));
      }
    });
  }

  function openCompetitor(competitor?: Competitor) {
    requireLive(() => setModal(competitorForm(async () => {
      close();
      setNotice({ message: competitor ? "Competitor updated" : "Competitor added" });
      await reload();
    }, competitor)));
  }

  async function run(action: () => Promise<string>) {
    if (busy) return;
    setBusy(true);
    try {
      const message = await action();
      setNotice({ message });
      await reload();
    } catch (error) {
      setNotice({ message: errorText(error), error: true });
    } finally { setBusy(false); }
  }

  function refreshCompetitor(competitor: Competitor) {
    requireLive(() => void run(async () => {
      const jobs = new Set<string>();
      for (let offset = 0; offset <= 100_000; offset += 100) {
        try {
          const result = await api.competitors.refresh({ id: competitor.id, limit: 100, offset });
          for (const id of result.jobIds) jobs.add(id);
          if (!result.hasMore) break;
        } catch (error) {
          if (!jobs.size) throw error;
          await reload();
          throw new Error(`${jobs.size} checks requested before refresh stopped · ${errorText(error)}`);
        }
      }
      return jobs.size ? `${jobs.size} product ${jobs.size === 1 ? "check" : "checks"} requested` : "No active products to check";
    }));
  }

  function markRead(alert: Alert) {
    requireLive(() => void run(async () => {
      await api.alerts.read({ id: alert.id });
      return "Alert marked as read";
    }));
  }

  function refreshProduct(value: Product) {
    requireLive(() => void run(async () => {
      const job = await api.products.refresh({ id: value.id });
      if (job.status === "processing") return "Product check is running";
      return isJobRunning(job.status) ? "Product check requested" : "Product check finished";
    }));
  }

  const isPage = (path: string) => route.section?.path === path;

  return <>
    <AppShell route={route} source={source} connectionError={connectionError} workspace={workspace}
      refreshing={refreshing} mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} main={main} reload={() => void reload()}>
      {source === "live" && connectionError && <ErrorNote>Workspace refresh failed · {connectionError}</ErrorNote>}
      {!workspace ? <section className="panel"><Empty title="Connecting to your workspace" /></section>
        : isPage("/") ? <Overview key={source} workspace={workspace} loadDetails={getDetails} loadDaily={getDaily} revision={revision} onAdd={openTrackProduct} />
        : route.id ? product ? <ProductPage key={`${source}:${route.id}:${route.query.get("variant") ?? ""}`}
            product={product} detail={detail} detailError={detailRequest.error} competitor={workspace.competitors.find((item) => item.id === product.competitorId)}
            variantId={route.query.get("variant") ?? ""} loadDaily={getDaily} revision={revision} preview={preview} busy={busy}
            onEdit={() => requireLive(() => setModal(productForm(workspace.competitors, (value) => productSaved(value, true), product)))}
            onRefresh={() => refreshProduct(product)} onJobFinish={reload} />
          : <section className="panel"><Empty title={detailRequest.pending ? "Loading product" : "Product unavailable"}>{detailRequest.error}</Empty></section>
        : isPage("/products") ? <Products key={`${source}:${route.query.get("competitor") ?? ""}`} workspace={workspace} loadDetails={getDetails} revision={revision} competitorId={route.query.get("competitor") ?? ""} onAdd={openTrackProduct} />
        : isPage("/competitors") ? <Competitors workspace={workspace} onAdd={() => openCompetitor()} onEdit={openCompetitor} onRefresh={refreshCompetitor} busy={busy} />
        : isPage("/alerts") ? <Alerts key={`${source}:${route.query.get("unread")}`} workspace={workspace} loadDetails={getDetails} revision={revision} preview={preview} initialUnread={route.query.get("unread") === "true"} onRead={markRead} busy={busy} />
        : isPage("/settings") ? <SettingsPage key={source} preview={preview} revision={revision} onSave={() => {
            setNotice({ message: "Settings saved" }); void reload();
          }} onOffline={openOffline} />
        : <PageHeader title="Page unavailable" description="Choose a page from your workspace navigation." />}
      {preview && <footer className="preview-note"><CircleHelp /><span>Sample prices are illustrative. Connect the API to track your own products.</span></footer>}
    </AppShell>
    {modal && <Editor key={modal.title} spec={modal} close={close} />}
    {offlineModal && <Modal title="Connect the tracking API" close={() => setOfflineModal(false)}>
      <p className="modal-copy">This workspace is showing sample data. Start the API with <code>bun run dev:local</code> from your repository, then reload the connection.</p>
      {offlineRetryFailed && <ErrorNote>The API is still unavailable</ErrorNote>}
      <div className="form-actions">
        <button className="button secondary" onClick={() => setOfflineModal(false)}>Close</button>
        <button className="button primary" disabled={refreshing} onClick={async () => {
          setOfflineRetryFailed(false);
          if (await reload()) { setOfflineModal(false); setNotice({ message: "API connected" }); }
          else setOfflineRetryFailed(true);
        }}><RefreshCw />{refreshing ? "Connecting…" : "Retry connection"}</button>
      </div>
    </Modal>}
    {notice && <div className={`toast ${notice.error ? "toast-error" : ""}`} role={notice.error ? "alert" : "status"}>
      <span>{notice.message}</span><button className="icon-button" aria-label="Dismiss notification" onClick={() => setNotice(undefined)}><X /></button>
    </div>}
  </>;
}
