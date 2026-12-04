import { useEffect, useRef, useState, useCallback } from "react";

import { previewWorkspace } from "../data/preview";
import { loadWorkspace } from "../lib/api";
import { errorText } from "../lib/format";
import type { Workspace } from "../lib/types";

type Source = "connecting" | "live" | "preview";

export function useWorkspace() {
  const [workspaceState, setWorkspace] = useState<Workspace>();
  const [source, setSource] = useState<Source>("connecting");
  const [refreshing, setRefreshing] = useState(false);
  const [revision, setRevision] = useState(0);
  const [connectionError, setConnectionError] = useState("");
  const request = useRef(0);
  const liveSeen = useRef(false);

  const reload = useCallback(async () => {
    const token = ++request.current;
    setRefreshing(true);
    try {
      const data = await loadWorkspace();
      if (token !== request.current) return false;
      liveSeen.current = true;
      setWorkspace(data);
      setSource("live");
      setConnectionError("");
      setRevision((value) => value + 1);
      return true;
    } catch (error) {
      if (token !== request.current) return false;
      setConnectionError(errorText(error));
      if (!liveSeen.current) {
        setWorkspace(previewWorkspace);
        setSource("preview");
      }
      return false;
    } finally {
      if (token === request.current) setRefreshing(false);
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  return { workspace: workspaceState, setWorkspace, source, refreshing, revision, connectionError, reload };
}
