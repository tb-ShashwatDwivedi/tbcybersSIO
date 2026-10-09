const { rangeToGte, rangeToLte } = require("./modules");

function rangeStartMs(range) {
  const gte = rangeToGte(range);
  if (String(gte).startsWith("now-")) {
    const m = String(gte).match(/^now-(\d+)([dh])$/);
    if (!m) return Date.now() - 24 * 3600000;
    const n = Number(m[1]);
    const unit = m[2] === "d" ? 24 * 3600000 : 3600000;
    return Date.now() - n * unit;
  }
  const parsed = Date.parse(gte);
  return Number.isFinite(parsed) ? parsed : Date.now() - 24 * 3600000;
}

const DASH_TZ = "Asia/Kolkata";
const DAY_MAP = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function istParts(date) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: DASH_TZ,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
    hour12: false,
  });
  const parts = Object.fromEntries(
    fmt
      .formatToParts(date)
      .filter((p) => p.type !== "literal")
      .map((p) => [p.type, p.value])
  );
  let hour = Number(parts.hour);
  if (hour === 24) hour = 0;
  return {
    weekday: parts.weekday,
    dateStr: `${parts.year}-${parts.month}-${parts.day}`,
    hour,
  };
}

/** All IST day-of-week + hour windows inside a dashboard range (matches heatmap cell rollup). */
/**
 * Windows aligned with dashboard heatmap rollup: UTC calendar-hour buckets whose
 * IST label matches the clicked day/hour cell (same as date_histogram key → istParts).
 */
function rangeEndMs(range) {
  const lte = rangeToLte(range);
  if (!lte || lte === "now") return Date.now();
  const parsed = Date.parse(lte);
  return Number.isFinite(parsed) ? parsed : Date.now();
}

function heatmapCellWindows(dayIdx, hour, range = "7d") {
  const startMs = rangeStartMs(range);
  const endMs = rangeEndMs(range);
  if (startMs >= endMs) return [];
  const windows = [];
  let t = Math.floor(startMs / 3600000) * 3600000;
  while (t < endMs) {
    const key = new Date(t);
    const p = istParts(key);
    if (DAY_MAP[p.weekday] === dayIdx && p.hour === hour) {
      windows.push({
        from: key.toISOString(),
        to: new Date(t + 3600000).toISOString(),
        dateStr: p.dateStr,
      });
    }
    t += 3600000;
  }
  return windows;
}

function heatmapCellLabel(dayIdx, hour, windows) {
  const day = DAY_NAMES[dayIdx] || "?";
  const hh = String(hour).padStart(2, "0");
  const dates = [...new Set((windows || []).map((w) => w.dateStr))].sort();
  const suffix = dates.length === 1 ? ` · ${dates[0]}` : dates.length > 1 ? ` · ${dates.length} days` : "";
  return `${day} ${hh}:00 IST${suffix}`;
}

module.exports = { heatmapCellWindows, heatmapCellLabel, DAY_NAMES, istParts };
