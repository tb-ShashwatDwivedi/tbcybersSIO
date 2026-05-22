import { useEffect, useRef, useCallback } from "react";
import { fetchConfig } from "../config";
import Swal from "sweetalert2";
import { TOAST_ERROR_CONFIG } from "../config/Config";

const DEFAULT_IDLE_MS = 30 * 60 * 1000;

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

/**
 * Logs the user out after a period with no user activity.
 * Mount once inside UserProvider when the user is authenticated.
 */
export function useIdleSessionTimeout({ enabled, onIdleLogout }) {
  const timeoutMsRef = useRef(DEFAULT_IDLE_MS);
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
    if (!enabled || loggingOutRef.current) return;
    clearIdleTimer();
    timerRef.current = setTimeout(() => {
      runIdleLogout();
    }, timeoutMsRef.current);
  }, [enabled, clearIdleTimer, runIdleLogout]);

  useEffect(() => {
    if (!enabled) {
      clearIdleTimer();
      return undefined;
    }

    let cancelled = false;

    (async () => {
      try {
        const config = await fetchConfig();
        if (!cancelled) {
          timeoutMsRef.current = parseIdleTimeoutMs(config);
        }
      } catch (error) {
        console.error("Failed to load idle timeout from config:", error);
      }
      if (!cancelled) {
        resetIdleTimer();
      }
    })();

    let lastActivityAt = 0;
    const onActivity = () => {
      const now = Date.now();
      if (now - lastActivityAt < ACTIVITY_THROTTLE_MS) return;
      lastActivityAt = now;
      resetIdleTimer();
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
      if (document.visibilityState === "visible") {
        resetIdleTimer();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      cancelled = true;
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
  }, [enabled, resetIdleTimer, clearIdleTimer]);

  return { resetIdleTimer };
}
