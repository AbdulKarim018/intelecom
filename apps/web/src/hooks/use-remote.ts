import { useEffect, useState } from "react";

import { errorText } from "../lib/format";

interface Result<T> {
  key: string;
  value?: T;
  error?: string;
}

export function useRemote<T>(key: string | null, load: () => Promise<T>) {
  const [result, setResult] = useState<Result<T>>();
  useEffect(() => {
    if (key === null) return;
    let current = true;
    load().then(
      (value) => { if (current) setResult({ key, value }); },
      (error: unknown) => { if (current) setResult({ key, error: errorText(error) }); },
    );
    return () => { current = false; };
  }, [key]);
  if (result?.key !== key) return { pending: key !== null, value: undefined, error: undefined };
  return { pending: false, value: result.value, error: result.error };
}
