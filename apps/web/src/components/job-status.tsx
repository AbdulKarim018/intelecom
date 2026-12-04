import { useEffect, useState } from "react";

import { ErrorNote } from "./ui";
import { api, isJobRunning } from "../lib/api";
import { timestamp, errorText } from "../lib/format";
import type { JobDetail } from "../lib/types";

const jobLabels: Record<JobDetail["job"]["status"], string> = {
  pending: "Pending dispatch", queued: "Queued", processing: "Checking storefront", succeeded: "Succeeded",
  partial: "Partial result", failed: "Failed", cancelled: "Cancelled",
};

export function JobStatus({ id, lastSuccessAt, onFinish }: { id: string; lastSuccessAt: number | null; onFinish: () => void }) {
  const [job, setJob] = useState<JobDetail>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let live = true;
    let timer: number | undefined;
    let wasRunning = false;
    async function poll() {
      try {
        const result = await api.jobs.get({ id });
        if (!live) return;
        setJob(result);
        setError("");
        if (isJobRunning(result.job.status)) {
          wasRunning = true;
          timer = window.setTimeout(poll, 4_000);
        } else if (wasRunning || (
          (result.job.status === "succeeded" || result.job.status === "partial")
          && result.job.completedAt !== null && result.job.completedAt > (lastSuccessAt ?? 0)
        )) {
          onFinish();
        }
      } catch (error) {
        if (live) setError(errorText(error));
      }
    }
    void poll();
    return () => { live = false; window.clearTimeout(timer); };
  }, [id, retry, lastSuccessAt, onFinish]);

  return <section className="panel job-panel">
    <div className="panel-head">
      <div><h2>Latest check</h2><p>{job ? `${job.job.trigger[0].toUpperCase()}${job.job.trigger.slice(1)} check · ${timestamp(job.job.createdAt)}` : "Loading check status"}</p></div>
      {job && <span className={`stock ${job.job.status === "succeeded" ? "in_stock" : job.job.status === "failed" ? "out_of_stock" : ""}`} aria-live="polite"><i />{jobLabels[job.job.status]}</span>}
    </div>
    {error && <div className="job-error"><ErrorNote>{error}</ErrorNote><button className="button secondary small" onClick={() => setRetry(retry + 1)}>Retry status</button></div>}
    {job?.job.error && <ErrorNote>{job.job.error}</ErrorNote>}
    {Boolean(job?.attempts.length) && <div className="attempts">
      {job?.attempts.map((attempt) => <details key={attempt.id}>
        <summary>Attempt {attempt.number} · {attempt.finishedAt ? timestamp(attempt.finishedAt) : "In progress"}</summary>
        {attempt.error && <ErrorNote>{attempt.error}</ErrorNote>}
        {attempt.stages.length > 0 && <pre>{JSON.stringify(attempt.stages, null, 2)}</pre>}
      </details>)}
    </div>}
  </section>;
}
