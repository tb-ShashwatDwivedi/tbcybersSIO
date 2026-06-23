import { useEffect, useRef, useCallback } from "react";
import { fetchConfig } from "../config";
import { getBackendAPI } from "../config/getBackendAPI";
import Swal from "sweetalert2";
import { TOAST_ERROR_CONFIG } from "../config/Config";

const DEFAULT_IDLE_MS = 30 * 60 * 1000;
// setTimeout delay is a 32-bit signed int in browsers (~24.8 days max).
const MAX_SET_TIMEOUT_MS = 2147483647;
const TBIAM_REALM_STORAGE_KEYS = ["tbiam_realm", "tbiam_role"];
const SSO_SUMMARY_PATH = "/v1/tbiam/sessions/realm/settings/sso-summary";

// scroll does not bubble — use capture on window/document for #scroll-container etc.
const BUBBLE_ACTIVITY_EVENTS = [
  "mousedown",
  "keydown",
  "keyup",
  "touchstart",
  "touchend",
  "click",
  "pointerdown",
];

const CAPTURE_ACTIVITY_EVENTS = [
  "scroll",
  "wheel",
  "touchmove",
  "pointermove",
];

const ACTIVITY_THROTTLE_MS = 250;

/**
 * Resolve idle timeout from config.json (decrypted via fetchConfig).
 * Supported keys (first match wins):
 *   - idleTimeoutMinutes / SESSION_IDLE_TIMEOUT_MINUTES → minutes
 *   - idleTimeout → seconds
 *   - sessionTimeout → milliseconds if value >= 1000, else seconds
 */
export const parseIdleTimeoutMs = (config = {}) => {
  const minutesRaw =
    config.idleTimeoutMinutes ??
    config.SESSION_IDLE_TIMEOUT_MINUTES;
  if (minutesRaw != null && minutesRaw !== "") {
    const minutes = Number(minutesRaw);
    if (Number.isFinite(minutes) && minutes > 0) {
      return minutes * 60 * 1000;
    }
  }

  const idleSecondsRaw = config.idleTimeout;
  if (idleSecondsRaw != null && idleSecondsRaw !== "") {
    const seconds = Number(idleSecondsRaw);
    if (Number.isFinite(seconds) && seconds > 0) {
      return seconds * 1000;
    }
  }

  const sessionRaw = config.sessionTimeout;
  if (sessionRaw != null && sessionRaw !== "") {
    const n = Number(sessionRaw);
    if (Number.isFinite(n) && n > 0) {
      return n >= 1000 ? n : n * 1000;
    }
  }

  return DEFAULT_IDLE_MS;
};

/** Normalize ms for setTimeout (reject invalid values, clamp browser max). */
export const normalizeIdleTimeoutMs = (ms, fallback = DEFAULT_IDLE_MS) => {
  const value = Number(ms);
  if (!Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  return Math.min(value, MAX_SET_TIMEOUT_MS);
};

/** Current TB IAM realm from localStorage (set on SSO login). */
export const getTbiamRealmFromStorage = () => {
  for (const key of TBIAM_REALM_STORAGE_KEYS) {
    try {
      const value = localStorage.getItem(key);
      if (value && String(value).trim()) {
        return String(value).trim();
      }
    } catch {
      // ignore storage errors
    }
  }

  try {
    const raw = localStorage.getItem("user_info");
    if (raw) {
      const user = JSON.parse(raw);
      const realm = user?.keycloak_realm ?? user?.realm;
      if (realm && String(realm).trim()) {
        return String(realm).trim();
      }
    }
  } catch {
    // ignore parse/storage errors
  }

  return null;
};

const normalizeRealmName = (name) =>
  String(name ?? "").trim().toLowerCase();

/** Parse `ssoSessionIdleTimeout` (seconds) from a realm entry in the SSO summary. */
export const parseRealmSsoIdleTimeoutMs = (realmEntry) => {
  if (!realmEntry || typeof realmEntry !== "object") return null;

  const secondsRaw = realmEntry.ssoSessionIdleTimeout;
  if (secondsRaw != null && secondsRaw !== "") {
    const seconds = Number(secondsRaw);
    if (Number.isFinite(seconds) && seconds > 0) {
      return seconds * 1000;
    }
  }

  const minutesRaw = realmEntry.ssoSessionIdleTimeoutMinutes;
  if (minutesRaw != null && minutesRaw !== "") {
    const minutes = Number(minutesRaw);
    if (Number.isFinite(minutes) && minutes > 0) {
      return minutes * 60 * 1000;
    }
  }

  return null;
};

/** Match realm name against SSO summary payload and return idle timeout in ms. */
export const resolveRealmSsoIdleTimeoutMs = (ssoSummary, realmName) => {
  if (!realmName) return null;

  const realms =
    ssoSummary?.data?.realms ??
    ssoSummary?.realms ??
    (Array.isArray(ssoSummary?.data) ? ssoSummary.data : null);
  if (!Array.isArray(realms)) return null;

  const target = normalizeRealmName(realmName);
  const match = realms.find(
    (entry) => normalizeRealmName(entry?.realm) === target
  );
  return parseRealmSsoIdleTimeoutMs(match);
};

/** Fetch SSO summary without api interceptor 401 logout side-effects. */
const fetchSsoSessionSettingsSummary = async (backendUrl) => {
  const token =
    localStorage.getItem("access_token") ||
    localStorage.getItem("userJWT");
  const headers = { Accept: "application/json" };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${backendUrl}${SSO_SUMMARY_PATH}`, {
    method: "GET",
    headers,
    credentials: "same-origin",
  });

  if (!response.ok) {
    throw new Error(`SSO summary request failed (${response.status})`);
  }

  return response.json();
};

/**
 * Prefer realm SSO idle timeout from TB IAM; fall back to config.json.
 */
export const resolveIdleTimeoutMs = async () => {
  let config = {};
  try {
    config = await fetchConfig();
  } catch (error) {
    console.error("Failed to load idle timeout from config:", error);
  }

  const configMs = normalizeIdleTimeoutMs(parseIdleTimeoutMs(config));
  const realm = getTbiamRealmFromStorage();
  if (!realm) {
    return configMs;
  }

  try {
    const backendUrl = await getBackendAPI();
    if (!backendUrl) {
      return configMs;
    }

    const summary = await fetchSsoSessionSettingsSummary(backendUrl);
    const realmMs = resolveRealmSsoIdleTimeoutMs(summary, realm);
    if (realmMs != null) {
      return normalizeIdleTimeoutMs(realmMs, configMs);
    }
  } catch (error) {
    console.error("Failed to load SSO session idle timeout:", error);
  }
   console.log("configMs: ", configMs);
  return configMs;
};

/**
 * Logs the user out after a period with no user activity.
 * Mount once inside UserProvider when the user is authenticated.
 */
export function useIdleSessionTimeout({ enabled, onIdleLogout }) {
  const timeoutMsRef = useRef(DEFAULT_IDLE_MS);
  const timeoutReadyRef = useRef(false);
  const timerRef = useRef(null);
  const loggingOutRef = useRef(false);
  const onIdleLogoutRef = useRef(onIdleLogout);
  onIdleLogoutRef.current = onIdleLogout;

  const clearIdleTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const runIdleLogout = useCallback(async () => {
    if (loggingOutRef.current) return;
    loggingOutRef.current = true;
    clearIdleTimer();

    await Swal.fire({
      ...TOAST_ERROR_CONFIG,
      icon: "warning",
      title: "Session expired",
      text: "You were signed out due to inactivity.",
      confirmButtonText: "OK",
    });

    try {
      await onIdleLogoutRef.current?.();
    } finally {
      loggingOutRef.current = false;
    }
  }, [clearIdleTimer]);

  const resetIdleTimer = useCallback(() => {
    if (!enabled || loggingOutRef.current || !timeoutReadyRef.current) return;
    clearIdleTimer();
    const delayMs = normalizeIdleTimeoutMs(
      timeoutMsRef.current,
      DEFAULT_IDLE_MS
    );
    timeoutMsRef.current = delayMs;
    timerRef.current = setTimeout(() => {
      runIdleLogout();
    }, delayMs);
  }, [enabled, clearIdleTimer, runIdleLogout]);

  const resetIdleTimerRef = useRef(resetIdleTimer);
  resetIdleTimerRef.current = resetIdleTimer;

  useEffect(() => {
    if (!enabled) {
      timeoutReadyRef.current = false;
      clearIdleTimer();
      return undefined;
    }

    let cancelled = false;
    timeoutReadyRef.current = false;

    (async () => {
      try {
        const idleMs = await resolveIdleTimeoutMs();
        console.log("idleMs: ", idleMs);
        if (!cancelled) {
          timeoutMsRef.current = idleMs;
        }
      } catch (error) {
        console.error("Failed to resolve idle timeout:", error);
      }
      if (!cancelled) {
        timeoutReadyRef.current = true;
        resetIdleTimerRef.current();
      }
    })();

    let lastActivityAt = 0;
    const onActivity = () => {
      if (!timeoutReadyRef.current) return;
      const now = Date.now();
      if (now - lastActivityAt < ACTIVITY_THROTTLE_MS) return;
      lastActivityAt = now;
      resetIdleTimerRef.current();
    };

    const bubbleOpts = { passive: true };
    const captureOpts = { passive: true, capture: true };

    BUBBLE_ACTIVITY_EVENTS.forEach((event) => {
      document.addEventListener(event, onActivity, bubbleOpts);
      window.addEventListener(event, onActivity, bubbleOpts);
    });

    CAPTURE_ACTIVITY_EVENTS.forEach((event) => {
      document.addEventListener(event, onActivity, captureOpts);
      window.addEventListener(event, onActivity, captureOpts);
    });

    let scrollContainerEl = null;
    const bindScrollContainer = () => {
      const el = document.getElementById("scroll-container");
      if (!el || el === scrollContainerEl) return;
      if (scrollContainerEl) {
        scrollContainerEl.removeEventListener("scroll", onActivity, bubbleOpts);
      }
      scrollContainerEl = el;
      scrollContainerEl.addEventListener("scroll", onActivity, bubbleOpts);
    };
    bindScrollContainer();
    const scrollBindInterval = window.setInterval(bindScrollContainer, 500);
    const scrollBindStop = window.setTimeout(
      () => window.clearInterval(scrollBindInterval),
      10000
    );

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible" && timeoutReadyRef.current) {
        resetIdleTimerRef.current();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      cancelled = true;
      timeoutReadyRef.current = false;
      clearIdleTimer();
      BUBBLE_ACTIVITY_EVENTS.forEach((event) => {
        document.removeEventListener(event, onActivity, bubbleOpts);
        window.removeEventListener(event, onActivity, bubbleOpts);
      });
      CAPTURE_ACTIVITY_EVENTS.forEach((event) => {
        document.removeEventListener(event, onActivity, captureOpts);
        window.removeEventListener(event, onActivity, captureOpts);
      });
      window.clearInterval(scrollBindInterval);
      window.clearTimeout(scrollBindStop);
      if (scrollContainerEl) {
        scrollContainerEl.removeEventListener("scroll", onActivity, bubbleOpts);
      }
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [enabled, clearIdleTimer]);

  return { resetIdleTimer };
}
