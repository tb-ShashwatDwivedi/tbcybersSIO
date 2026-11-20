import { useEffect, useState } from "react";
import { getData } from "../utils/api/apiHelper";
import { parseApiErrorMessage } from "../utils/apiNotice";

/** Probe a list API once; show permission/load errors as neutral help text (no toast). */
export function useListEndpointNotice(apiPath, fallback) {
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!apiPath) return undefined;
    let cancelled = false;

    (async () => {
      try {
        const sep = apiPath.includes("?") ? "&" : "?";
        await getData(`${apiPath}${sep}page=0&limit=1`);
        if (!cancelled) setNotice("");
      } catch (err) {
        if (!cancelled) {
          setNotice(parseApiErrorMessage(err, fallback));
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [apiPath, fallback]);

  return notice;
}