const { asStringList, appendEvidenceDetailLines } = require("./evidence");

function who(det) {
  const v = String(det.entity_value || "").trim();
  if (!v || v === "unknown") return "unknown asset";
  if (v.startsWith("sip:")) return v.slice(4);
  return v;
}

function kind(det) {
  const t = String(det.entity_type || "");
  if (t === "user" || t === "user_domain") return "user";
  if (t === "host" || t === "host_ip") return "host";
  if (t.includes("ip") || t === "source_ip" || t === "destination_ip") return "ip";
  if (t.includes("process")) return "process";
  if (t === "application") return "app";
  if (t.includes("domain")) return "domain";
  return t.replace(/_/g, " ") || "asset";
}

const TITLE_RULES = [
  [/ua_validation|empty_or_junk_ua|junk_ua/i, (d) => `Suspicious client with no user-agent from ${who(d)}`],
  [/session_automation|robotic_session/i, (d) => `Automated / bot-like session from ${who(d)}`],
  [/high_frequency|robotic_high/i, (d) => `High-frequency bot activity from ${who(d)}`],
  [/repetitive/i, (d) => `Repetitive robotic actions on ${who(d)}`],
  [/auth_failure_then_success|brute|T1110/i, (d) => `Failed logins then a successful login on ${who(d)}`],
  [/kill_chain|multistage/i, (d) => `Multi-stage attack on ${who(d)}`],
  [/replay/i, (d) => `Repeated process-event pattern for ${who(d)}`],
  [/event_transition/i, (d) => `Unusual event sequence on ${who(d)}`],
  [/process_execution/i, (d) => `Many different processes for ${who(d)}`],
  [/bot_signature/i, (d) => `Bot-like client signature on ${who(d)}`],
  [/login_volume_deviation|access_pattern_deviation/i, (d) => `Activity unlike peers for ${who(d)}`],
  [/authentication_flow/i, (d) => `Abnormal login sequence on ${who(d)}`],
  [/temporal_correlation/i, (d) => `Timed attack pattern on ${who(d)}`],
  [/login_failure/i, (d) => `High failed-login rate for ${who(d)}`],
  [/after_hours|login_after_hours/i, (d) => `After-hours login by ${who(d)}`],
  [/geo_deviation|impossible_travel/i, (d) => `Login from a new location for ${who(d)}`],
  [/session_volume|session_duration/i, (d) => `Abnormal session activity for ${who(d)}`],
  [/privilege/i, (d) => `Unusual privileged activity by ${who(d)}`],
  [/insider/i, (d) => `Possible insider-threat behavior by ${who(d)}`],
  [/device_fingerprint|new_device/i, (d) => `New or unexpected device for ${who(d)}`],
  [/access_frequency/i, (d) => `Unusual access frequency for ${who(d)}`],
  [/multi_signal_priority/i, (d) => `Multiple suspicious signals on ${who(d)}`],
  [/ml_deviation|ml_cross|isolation/i, (d) => `Behavior outside normal baseline for ${who(d)}`],
  [/first_seen/i, (d) => `First time seeing this ${kind(d)}: ${who(d)}`],
  [/right-tail|right_tail/i, (d) => `Unusually high volume for ${who(d)}`],
  [/left-tail|left_tail/i, (d) => `Rare (low-frequency) activity for ${who(d)}`],
  [
    /event_entropy/i,
    (d) => {
      const base = String(d.entity_value || "").split(/[/\\]/).pop() || who(d);
      return `Unusually complex name: ${base}`;
    },
  ],
  [/rare_|rarity|first_seen_rolling/i, (d) => `Rare activity involving ${who(d)}`],
  [/dga|algo_generated|generated_domain/i, (d) => `Suspected algorithm-generated domain ${who(d)}`],
  // threat_intel before generic ioc — reason often contains "ioc_matches=0" which must not
  // become "Threat indicator match".
  [
    /threat_intel/i,
    (d) => {
      const ev = d.evidence && typeof d.evidence === "object" ? d.evidence : {};
      const n = Number(ev.ioc_matches);
      if (ev.ti_match === true || (Number.isFinite(n) && n >= 1)) {
        return `Threat-intel hit involving ${who(d)}`;
      }
      return `Threat-score enrichment on ${who(d)} (no IOC match)`;
    },
  ],
  [
    /string_|exact_ioc|partial_ioc|threat.?string|ioc_exact|ioc_partial|ioc_domain|ioc_url|ioc_path|ioc_keyword|ioc_wildcard|ioc_regex|ioc_field/i,
    (d) => `Threat indicator match on ${who(d)}`,
  ],
  [/peer_/i, (d) => `Activity unlike peers for ${who(d)}`],
  [/data_access|bytes_outlier|exfil/i, (d) => `Unusual data movement by ${who(d)}`],
];

function alertTitle(det) {
  const name = `${det.detector_name || ""} ${det.reason || ""} ${det.explanation || ""}`;
  for (const [re, fn] of TITLE_RULES) {
    if (re.test(name)) return fn(det);
  }
  const label = String(det.detector_name || "security alert").replace(/_/g, " ");
  return `${capitalize(label)} on ${who(det)}`;
}

function capitalize(s) {
  const t = String(s || "");
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
}

function buildSummary(det) {
  const title = alertTitle(det);
  const severity = det.severity || "unknown";
  const score = det.score != null ? Number(det.score).toFixed(0) : "n/a";
  const conf = det.confidence_score != null ? Number(det.confidence_score).toFixed(0) : "n/a";
  const evidence = det.evidence && typeof det.evidence === "object" ? det.evidence : {};
  const mitre = [evidence.mitre_technique, evidence.mitre_tactic].filter(Boolean);
  const mitreLine = mitre.length ? ` Mapped to MITRE ${mitre.join(" / ")}.` : "";
  return (
    `${title}. This is a ${severity} alert (score ${score}, confidence ${conf}) ` +
    `from ${String(det.module || "analytics").replace(/_/g, " ")}.` +
    mitreLine
  );
}

function isJunkEntity(value) {
  const v = String(value || "").replace(/^sip:/, "");
  return ["0.0.0.0", "127.0.0.1", "::1", "255.255.255.255", "", "unknown", "-"].includes(v);
}

function shortName(value) {
  const s = String(value || "").trim();
  if (s.startsWith("sip:")) return s.slice(4);
  return s.split(/[/\\]/).pop() || s;
}

function pickNum(ev, key, text, re) {
  const fromEv = Number(ev?.[key]);
  if (Number.isFinite(fromEv)) return fromEv;
  const m = String(text || "").match(re);
  const n = m ? Number(m[1]) : NaN;
  return Number.isFinite(n) ? n : null;
}

function explainHowFired(det) {
  const ev = det.evidence && typeof det.evidence === "object" ? det.evidence : {};
  const reason = String(det.reason || "").trim();
  const detector = String(det.detector_name || "");
  const blob = `${detector} ${reason} ${det.explanation || ""}`;
  const entity = shortName(det.entity_value);
  const lines = [];

  if (/entropy/i.test(blob)) {
    const score = pickNum(ev, "entropy", reason, /entropy=([\d.]+)/i);
    const limit = pickNum(ev, "threshold", reason, /threshold=([\d.]+)/i) ?? 4.2;
    const what = /command/i.test(blob) ? "command line" : /dns|domain/i.test(blob) ? "domain name" : "process path";
    lines.push(
      `The ${what} for ${entity || "this item"} looks unusually mixed or random` +
        (score != null ? ` (complexity ${score.toFixed(2)}; we flag above ${limit.toFixed(1)})` : "") +
        "."
    );
    lines.push(
      "This check is meant to catch obfuscated or generated names. Long Windows, Store, and driver paths often look “complex” even when they are normal software."
    );
  } else if (/right-tail|right_tail/i.test(blob)) {
    const count = pickNum(ev, "count", reason, /count=([\d.]+)/i);
    const p95 = pickNum(ev.distribution, "p95", reason, /P95=([\d.]+)/i);
    lines.push(
      `${entity || "This item"} showed up far more often than usual` +
        (count != null ? ` (${Math.round(count).toLocaleString()} events` : "") +
        (p95 != null ? `; typical busy ones stay around ${Math.round(p95).toLocaleString()}` : "") +
        (count != null ? ")" : "") +
        "."
    );
    lines.push("This is a volume spike, not something rare. Everyday apps often land here.");
  } else if (/left-tail|left_tail/i.test(blob)) {
    const count = pickNum(ev, "count", reason, /count=([\d.]+)/i);
    lines.push(
      `${entity || "This item"} barely appeared in this window` +
        (count != null ? ` (${Math.round(count)} time${Math.round(count) === 1 ? "" : "s"})` : "") +
        ", which is in the lowest 5% of similar items."
    );
  } else if (/first.?seen/i.test(blob)) {
    lines.push(`First time we have a baseline for ${entity || "this item"}. New does not always mean bad.`);
  } else if (/parent|rare_parent/i.test(detector) || /parent→child|parent->child/i.test(reason)) {
    lines.push(`${entity || "This process"} ran in a parent/child pair we rarely see together.`);
  } else if (/after.?hours|login_after_hours/i.test(blob)) {
    lines.push(`${entity || "This account"} was active outside normal working hours.`);
  } else if (/session_volume|session_duration/i.test(blob)) {
    lines.push(`${entity || "This item"} had a much larger or longer session than its own usual pattern.`);
  } else if (/multi_signal/i.test(blob)) {
    lines.push(`Several different checks all pointed at ${entity || "this item"} at once, so it was raised in priority.`);
  } else if (/ml_deviation|isolation|ml_cross/i.test(blob)) {
    lines.push(`${entity || "This item"} did not look like its usual pattern or its peer group.`);
  } else if (/high.frequency|events\/hour|eph=/i.test(blob)) {
    lines.push(`${entity || "This source"} generated events much faster than a person typically would.`);
  } else if (/repetitive|repeat_ratio/i.test(blob)) {
    const ratio = pickNum(ev, "repeat_ratio", reason, /ratio=([\d.]+)/i);
    lines.push(
      `${entity || "This source"} kept repeating the same event type` +
        (ratio != null ? ` (repeat ratio ${(ratio * 100).toFixed(0)}% — almost every logged action looked identical)` : "") +
        "."
    );
    lines.push(
      "“Robotic” here means event-category sameness (e.g. lots of process creates), not a named bot or malware. Check the process list below for what actually ran."
    );
  } else if (/session_automation|burst/i.test(blob)) {
    lines.push(`${entity || "This source"} showed bursty, automated session behavior.`);
  } else if (/bot.?signature|headless|automation UA/i.test(blob)) {
    const sigs = asStringList(ev.matched_signatures).length
      ? asStringList(ev.matched_signatures)
      : asStringList(ev.behavior_signatures);
    lines.push(
      sigs.length
        ? `Bot-signature check matched: ${sigs.join(", ").replace(/_/g, " ")}.`
        : `The client looked like a bot or automated tool (browser / user-agent signature).`
    );
    if (sigs.some((s) => /behavior_repeat|behavior_high_freq/i.test(String(s)))) {
      lines.push(
        "Those are behavior flags (high frequency / same action repeating) — not a Chrome user-agent string. Often normal desktop log noise."
      );
    }
  } else if (/threat_intel_enrichment|threat.?intel enrichment|Live TI enrichment/i.test(blob)) {
    const iocN = pickNum(ev, "ioc_matches", reason, /ioc[_\s-]?matches?=([\d.]+)/i);
    const tmax = pickNum(ev, "threat_score_max", reason, /threat_score_max=([\d.]+)/i);
    if ((iocN != null && iocN < 1) || ev.ti_match === false || /ioc_matches=0/i.test(reason)) {
      lines.push(
        `No IOC / MISP indicator matched on ${entity || "this asset"}` +
          (tmax != null ? ` (recorded threat_score_max=${tmax})` : "") +
          "."
      );
      lines.push(
        "That score was often a Wazuh SCA compliance percentage (e.g. “Score less than 80% (68)”), not a threat-intel reputation. Treat as false positive unless a real IOC appears."
      );
    } else {
      lines.push(
        `Threat-intel enrichment matched ${iocN != null ? Math.round(iocN) : "one or more"} IOC(s) on ${entity || "this asset"}` +
          (tmax != null ? ` (max reputation ${tmax})` : "") +
          "."
      );
      lines.push("Confirm the matched indicator against the process / DNS / URL samples in this window.");
    }
  } else if (/beacon/i.test(blob)) {
    lines.push(`${entity || "This source"} talked on a very regular interval, like a beacon.`);
  } else if (/credential stuffing|fail_rate/i.test(blob)) {
    lines.push(`Many failed logins then a pattern that looks like password guessing.`);
  } else if (/peer_centroid|centroid_distance/i.test(blob)) {
    const dist = pickNum(ev, "centroid_distance", reason, /centroid[_\s-]?dist(?:ance)?=([\d.]+)/i);
    lines.push(
      `${entity || "This item"} is far from its peer-group centroid in behavior space` +
        (dist != null ? ` (distance ${dist.toFixed(2)})` : "") +
        "."
    );
    lines.push("Peer ML compares login timing, volume, and activity mix — not a single threshold spike.");
  } else if (/peer_|unlike peers|login_volume_deviation|access_pattern/i.test(blob)) {
    lines.push(`${entity || "This user"} behaved differently from similar users or systems.`);
  } else if (/authentication_flow/i.test(blob)) {
    lines.push(`${entity || "This account"} had an unusual login / authentication sequence.`);
  } else if (/replay/i.test(blob)) {
    const replays = pickNum(ev, "replays", reason, /repeats?=([\d.]+)/i);
    const window = asStringList(ev.window);
    const winLabel = window.length ? window.join(" → ") : "";
    const allProcess = window.length > 0 && window.every((t) => String(t).toLowerCase() === "process");
    lines.push(
      `Sequence replay: the same ${window.length || 8}-step event pattern` +
        (winLabel ? ` (${winLabel})` : "") +
        ` repeated ${replays != null ? Math.round(replays) : "many"} times for ${entity || "this item"}.`
    );
    lines.push(
      allProcess
        ? "That pattern is only process→process→… (Windows process-create churn). It is not a custom attack script unless the process names below look hostile."
        : "Replay means the category sequence looked identical over and over — confirm whether the processes/actions below are expected."
    );
  } else if (/event_transition/i.test(blob)) {
    lines.push(`${entity || "This item"} jumped between event types we rarely see together.`);
  } else if (/process_execution/i.test(blob)) {
    const uniq = pickNum(ev, "unique_processes", reason, /unique_procs=([\d.]+)/i);
    const n = pickNum(ev, "process_events", reason, /process_events=([\d.]+)/i);
    lines.push(
      `${entity || "This user"} had a busy process-create window` +
        (uniq != null ? `: ${Math.round(uniq)} different process names` : "") +
        (n != null ? ` across ${Math.round(n)} process events` : "") +
        "."
    );
    lines.push(
      "This detector flags process diversity (≥8 unique names in ≥10 process events) — not a specific parent→child attack chain. See “What ran” below for the actual binaries."
    );
  } else if (/statistical_outlier|event-count z=/i.test(blob)) {
    lines.push(`${entity || "This user"} had an event count far from the group average.`);
  } else if (/rare command|adaptive P5/i.test(blob)) {
    lines.push(`This command rarely appears in the baseline.`);
  } else if (/rare geographic|rare geo/i.test(blob)) {
    lines.push(`Access came from a location we rarely see here.`);
  } else if (/destination\.ip|rare destination/i.test(blob)) {
    lines.push(`Traffic went to an uncommon destination.`);
  } else if (/network connection|src.*dst/i.test(blob)) {
    lines.push(`This source-to-destination pair is uncommon in the baseline.`);
  } else if (/service install/i.test(blob)) {
    lines.push(`A service install was seen for ${entity || "this item"}.`);
  } else if (/dga|generated.domain|nxdomain/i.test(blob)) {
    lines.push(`The domain or DNS pattern for ${entity || "this name"} looks generated or suspicious.`);
  } else if (/rare_|rarity|first_seen_rolling|rare process|rare activity/i.test(blob)) {
    const recent = pickNum(ev, "recent", reason, /recent=([\d.]+)/i);
    const hist = pickNum(ev, "hist", reason, /hist=([\d.]+)/i);
    const thr = pickNum(ev, "threshold", reason, /(?:adaptive )?thr(?:eshold)?=([\d.]+)/i);
    lines.push(
      `${entity || "This item"} is behaving differently from its usual 30-day pattern` +
        (recent != null && hist != null
          ? ` (recently ~${Math.round(recent).toLocaleString()} events vs a typical ~${Math.round(hist).toLocaleString()} in training)`
          : "") +
        "."
    );
    lines.push(
      "Event rarity watches for unusual quietness or unusual spikes versus what this same process / entity usually does — not whether the binary itself is malware."
    );
    if (thr != null) lines.push(`The model’s adaptive threshold for raising this check was ${thr}.`);
  } else if (/string_|ioc.?keyword|token.?ioc|threat.?string|exact_ioc|partial_ioc/i.test(blob)) {
    const tokenList = asStringList(ev.matched_tokens);
    const token =
      (tokenList[0] != null ? tokenList[0] : null) ||
      (ev.matched_tokens != null && !Array.isArray(ev.matched_tokens) ? String(ev.matched_tokens) : null) ||
      (reason.match(/keyword[_\s-]?(\w+)/i) || [])[1] ||
      (detector.match(/keyword[_-]?(\w+)/i) || [])[1] ||
      null;
    lines.push(
      `A string-comparator policy matched a sensitive keyword` +
        (token ? ` (“${token}”)` : "") +
        ` on ${entity || "this item"}.`
    );
    lines.push(
      "These rules catch known risky strings (credential tools, living-off-the-land markers, IOC fragments). A match means the name or command line looked like that pattern — confirm context before treating it as an attack."
    );
  } else if (/device_fingerprint|new_device/i.test(blob)) {
    lines.push(`${entity || "This user"} showed up on a new or unexpected device.`);
  } else if (/privilege/i.test(blob)) {
    lines.push(`${entity || "This account"} did something that looks privileged or unusual for them.`);
  } else if (/geo_deviation|impossible_travel/i.test(blob)) {
    lines.push(`${entity || "This user"} appeared in a new location too quickly to be normal travel.`);
  } else if (reason) {
    lines.push(reason.replace(/_/g, " "));
  }
  appendEvidenceDetailLines(ev, lines);
  const noise = noiseExplain(det);
  if (noise) lines.push(noise);
  const mitre = [ev.mitre_technique, ev.mitre_tactic].filter(Boolean).join(" · ");
  return { lines, mitre, nextSteps: analystNextSteps(det) };
}

/** Short hunt checklist for analysts — what to verify after reading why it fired. */
function analystNextSteps(det) {
  const module = String(det.module || "");
  const et = String(det.entity_type || "").toLowerCase();
  const detector = String(det.detector_name || "");
  const blob = `${detector} ${det.reason || ""} ${det.explanation || ""}`;
  const entity = shortName(det.entity_value) || "this entity";
  const steps = [];

  if (et.includes("user") || et === "user_domain") {
    steps.push(`Confirm whether ${entity}’s recent logins / hosts look expected for their role.`);
  } else if (et.includes("host")) {
    steps.push(`Check who was logged into ${entity} and which processes ran in the same window.`);
  } else if (et.includes("ip")) {
    steps.push(`Pivot on ${entity}: which users/hosts talked to it, and is the IP internal or external?`);
  } else if (et.includes("process") || /\.(exe|dll|bin|scr)$/i.test(String(det.entity_value || ""))) {
    steps.push(`Verify whether ${entity} is expected software on that host (path, parent, signed binary).`);
  } else if (et.includes("domain") || module === "algo_generated_domain") {
    steps.push(`Check DNS/resolvers for ${entity}: NXDOMAIN spikes, rare TLDs, or known-good CDN noise.`);
  } else {
    steps.push(`Open the entity context for ${entity} and scan related hosts/users in the same window.`);
  }

  if (module === "string_comparators" || /string_|exact_ioc|partial_ioc|ioc_exact|ioc_partial/i.test(blob)) {
    steps.push("Read the matched IOC / policy pattern — is it a true tool name, or a substring false positive?");
  } else if (/threat_intel/i.test(blob)) {
    const ev = det.evidence && typeof det.evidence === "object" ? det.evidence : {};
    if (ev.ti_match === true || Number(ev.ioc_matches) >= 1) {
      steps.push("Read the matched IOC / policy pattern — is it a true tool name, or a substring false positive?");
    } else {
      steps.push("No IOC matched — treat bare threat_score enrichment as weak unless you find a real indicator.");
    }
  } else if (module === "event_rarity" || /rare_|rarity|right-tail|left-tail/i.test(blob)) {
    steps.push("Compare volume to this entity’s own baseline — spike of a known app is often noise.");
  } else if (module === "robotic_behavior" || /robotic|bot.?signature|high.?freq/i.test(blob)) {
    steps.push("Look at process / UA list — automation tools and agents often look “robotic” without being malware.");
  } else if (module === "sequence_analysis" || /sequence|multistage|replay|kill.?chain/i.test(blob)) {
    steps.push("Walk the stage order (exploitation → install → C2, etc.) and confirm each stage has real evidence.");
  } else if (module === "peer_group_analysis" || /peer_/i.test(blob)) {
    steps.push("Compare this user to department peers — one-off admins and shared accounts often look like outliers.");
  } else if (module === "behavior_analysis") {
    steps.push("Check whether multiple detectors agree; a single weak signal with “usual pattern” is lower priority.");
  } else if (module === "algo_generated_domain") {
    steps.push("Confirm the domain is not a software update CDN or telemetry endpoint before escalating.");
  }

  if (det.self_baseline_consistent) {
    steps.push("Risk engine marked this as consistent with usual activity — prefer FP/benign unless other signals stack.");
  } else if (["high", "critical"].includes(String(det.severity || "").toLowerCase())) {
    steps.push("Severity is high/critical — decide TP vs FP before leaving; suppress only if you are sure it is noise.");
  } else {
    steps.push("If this is expected change-window activity, mark expected/benign; if unclear, mark suspicious and keep hunting.");
  }

  return steps.slice(0, 3);
}

function processBase(p) {
  const s = String(p || "").trim();
  if (!s) return "";
  return s.split(/[/\\]/).pop() || s;
}

/** Concrete “what ran / what repeated” from origin window samples + aggs. */
function describeWhatRan(origins) {
  if (!origins) return { lines: [], processes: [], chain: [] };
  const fromAgg = (origins.processes || [])
    .map((p) => ({
      name: processBase(p.name) || String(p.name || ""),
      path: String(p.name || ""),
      count: Number(p.count) || 0,
    }))
    .filter((p) => p.name);
  const samples = origins.samples || [];
  const counts = new Map();
  for (const s of samples) {
    const base = processBase(s.process);
    if (!base) continue;
    const prev = counts.get(base) || { name: base, path: s.process, count: 0 };
    prev.count += s.dupes || 1;
    if (!prev.path) prev.path = s.process;
    counts.set(base, prev);
  }
  const fromSamples = [...counts.values()].sort((a, b) => b.count - a.count);
  const processes = fromAgg.length ? fromAgg : fromSamples;
  const chain = [];
  const seen = new Set();
  for (const s of samples) {
    const base = processBase(s.process);
    if (!base || seen.has(base)) continue;
    if (String(s.eventCode) === "4688" || /process was created/i.test(String(s.summary || ""))) {
      seen.add(base);
      chain.push(base);
    }
  }
  if (!chain.length) {
    for (const p of processes.slice(0, 12)) {
      if (!seen.has(p.name)) {
        seen.add(p.name);
        chain.push(p.name);
      }
    }
  }
  const lines = [];
  if (processes.length) {
    lines.push(
      `What ran (top): ${processes
        .slice(0, 10)
        .map((p) => (p.count > 1 ? `${p.name} ×${p.count}` : p.name))
        .join(", ")}.`
    );
  }
  if (chain.length >= 2) {
    lines.push(`Process order seen in samples: ${chain.slice(0, 12).join(" → ")}.`);
  }
  const codes = origins.eventCodes || [];
  if (codes.length) {
    lines.push(
      `Event mix: ${codes
        .slice(0, 5)
        .map((c) => {
          const hint = EVENT_CODE_HINTS[c.code];
          return hint ? `${c.code} ${hint} ×${c.count}` : `${c.code}×${c.count}`;
        })
        .join("; ")}.`
    );
  }
  return { lines, processes, chain };
}

/** Merge detection math + concrete window activity into howFired. */
function enrichHowFired(det, origins) {
  const base = explainHowFired(det);
  const activity = describeWhatRan(origins);
  const lines = [...base.lines];
  for (const line of activity.lines) {
    if (!lines.includes(line)) lines.push(line);
  }
  return {
    lines,
    mitre: base.mitre,
    nextSteps: base.nextSteps || analystNextSteps(det),
    activity: {
      processes: activity.processes.slice(0, 12),
      chain: activity.chain.slice(0, 12),
    },
  };
}

function noiseExplain(det) {
  const caps = ((det.score_breakdown || {}).caps || []).join(" ");
  if (det.self_baseline_consistent) {
    return "Matches this entity's usual daily pattern — capped from escalating.";
  }
  if (/volume_only|weak_volume|own_baseline/i.test(caps) || det.signal_class === "weak_volume") {
    return "Treated as routine volume / peer noise by the risk engine — not a confirmed attack.";
  }
  return "";
}

/** Display score for incidents — capped 0–100. */
function incidentScore(raw, max = 100) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 0;
  return Math.round(Math.min(Math.max(n, 0), max) * 10) / 10;
}

function explainIncident(inc) {
  const entity = shortName(inc.entity_value);
  const type = String(inc.entity_type || "item").replace(/_/g, " ");
  const mods = (inc.modules || []).map((m) => String(m).replace(/_/g, " "));
  const score = incidentScore(inc.calculated_score ?? inc.incident_score ?? inc.score);
  const sev = String(inc.severity || "").toLowerCase();

  const bits = [
    `Several alerts about the same ${type} (${entity || "unknown"}) were rolled into one incident` +
      (mods.length >= 2 ? ` because ${mods.join(" and ")} both flagged it` : mods.length === 1 ? ` from ${mods[0]}` : "") +
      ".",
  ];
  if (score > 0) {
    bits.push(`Priority score ${score.toFixed(0)}${sev ? ` (${sev})` : ""}.`);
  }
  return bits.join(" ");
}

const EVENT_CODE_HINTS = {
  "4624": "successful logon",
  "4625": "failed logon",
  "4672": "special privileges assigned",
  "4673": "failed privileged operation (often sensitive API / LSASS-related)",
  "4674": "operation attempted on privileged object",
  "4688": "new process created",
  "4648": "logon with explicit credentials",
};

/** Extra bullet list for UI "What this means" — plain language takeaways. */
function incidentTakeaways(inc, origins) {
  const lines = [];
  const entity = shortName(inc.entity_value);
  const type = String(inc.entity_type || "").toLowerCase();
  const mods = (inc.modules || []).map((m) => String(m).replace(/_/g, " "));
  const dets = (inc.detectors || []).map((d) => String(d));
  const primary = origins?.primary;
  const hosts = origins?.hostUsers || origins?.hosts || [];
  const codes = origins?.eventCodes || [];

  if (/lsass/i.test(String(inc.entity_value || ""))) {
    lines.push(
      "lsass.exe is a normal Windows login/security process on every PC — seeing it alone is not a breach."
    );
  } else {
    lines.push(`This is about ${type || "entity"} “${entity}”.`);
  }

  if (mods.some((m) => /rarity|rare/i.test(m)) || dets.some((d) => /rare|rarity/i.test(d))) {
    lines.push(
      "“Event rarity” only means recent activity doesn’t match this process’s own 30-day habit (quieter or busier) — not that the file is malware."
    );
  }
  if (mods.some((m) => /string/i.test(m)) || dets.some((d) => /string|ioc|keyword/i.test(d))) {
    const kw = (dets.find((d) => /keyword/i.test(d)) || "").match(/keyword[_-]?(\w+)/i)?.[1];
    lines.push(
      `A string rule matched` +
        (kw ? ` the keyword “${kw}”` : " a watched keyword") +
        " — use it as a hunting tip, then check users and event codes."
    );
  }

  if (primary?.host || primary?.user) {
    lines.push(
      `Started mostly on ${[primary.user && `user ${primary.user}`, primary.host && `host ${primary.host}`]
        .filter(Boolean)
        .join(" / ")}.`
    );
  }
  if (hosts.length > 1) {
    lines.push(`Also seen on ${hosts.length} hosts — ask: is multi-host lsass/privilege noise normal here?`);
  }

  if (codes.length) {
    const top = codes.slice(0, 3).map((c) => {
      const hint = EVENT_CODE_HINTS[c.code];
      return hint ? `${c.code} (${hint}, ×${c.count})` : `${c.code} (×${c.count})`;
    });
    lines.push(`Windows event codes in the window: ${top.join("; ")}.`);
  }

  const ran = describeWhatRan(origins);
  for (const line of ran.lines.slice(0, 2)) lines.push(line);

  if (dets.some((d) => /process_execution|replay|repetitive|robotic/i.test(d))) {
    lines.push(
      "Sequence/robotic alerts here often mean busy desktop process churn (Chrome, RuntimeBroker, audio helpers) — confirm before treating as malware."
    );
  }

  lines.push(
    "What to do: confirm if this is admin tooling / AV / backup noise. If not expected — treat as possible credential access and review the related alerts below."
  );
  return lines;
}

const MODULE_LABELS = {
  behavior_analysis: "Behavior analysis",
  string_comparators: "String comparator",
  peer_group_analysis: "Peer group analysis",
  robotic_behavior: "Robotic behavior",
  sequence_analysis: "Sequence analysis",
  event_rarity: "Event rarity",
  algo_generated_domain: "DGA detection",
};

function round1(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return null;
  return Math.round(v * 10) / 10;
}

function windowMinutes(first, last) {
  const a = Date.parse(first);
  const b = Date.parse(last);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(1, Math.round(Math.abs(b - a) / 60000));
}

function evidenceClassCounts(signalStack) {
  const counts = { strong_verified: 0, weak_volume: 0, corroborated: 0, informational: 0 };
  for (const key of signalStack?.evidence_classes || []) {
    const k = String(key || "").toLowerCase();
    if (k in counts) counts[k] += 1;
  }
  if (!Object.values(counts).some((n) => n > 0) && signalStack) {
    counts.strong_verified = Number(signalStack.strong_count) || 0;
    counts.weak_volume = Number(signalStack.weak_count) || 0;
    counts.corroborated = Number(signalStack.corroborated_count) || 0;
    counts.informational = Number(signalStack.informational_count) || 0;
  }
  return counts;
}

function primaryHumanUser(origins) {
  const users = origins?.users || [];
  const human = users.find((u) => u.name && !/\$$/.test(String(u.name)) && !/^T-LT-/i.test(String(u.name)));
  return human?.name || origins?.primary?.user || users[0]?.name || "";
}

function detectorMeaning(item) {
  const name = String(item.detector_name || "");
  const reason = String(item.reason || item.explanation || item.detail || "").trim();
  const disposition = String(item.disposition || "").toLowerCase();
  if (disposition === "false_positive" || /FALSE POSITIVE/i.test(reason)) {
    if (/threat_intel|sca|ioc_matches=0/i.test(`${name} ${reason}`)) {
      return "Invalidated: no IOC match — SCA compliance score was misread as threat intel (false positive).";
    }
    return `Invalidated false positive: ${reason.slice(0, 180)}`;
  }
  if (/threat_intel_enrichment/i.test(name) && /ioc_matches=0|no IOC|ti_match.: false/i.test(reason)) {
    return "No IOC match — bare threat_score only (often SCA %). Not a real threat-intel hit.";
  }
  if (reason) return reason.replace(/^Primary reason:\s*/i, "").slice(0, 220);
  if (/kill_chain/i.test(name)) return "Sequence engine mapped activity to kill-chain phases.";
  if (/robotic_session/i.test(name)) return "Session events look unusually uniform or automated.";
  if (/bot_signature/i.test(name)) return "Multiple robotic behavior signatures matched together.";
  if (/automated_response/i.test(name)) return "Playbook trigger because other robotic signals fired.";
  if (/rare_host/i.test(name)) return "Host activity differs from its own 30-day baseline.";
  if (/rarity_frequency|frequency_distribution/i.test(name)) return "Event volume sits in an unusual tail of this entity's baseline.";
  return "Detector fired on this entity during the incident window.";
}

function buildActivitySummary(origins) {
  const codes = origins?.eventCodes || [];
  return {
    eventCount: Number(origins?.events) || 0,
    topUsers: (origins?.users || []).slice(0, 5),
    topProcesses: (origins?.processes || []).slice(0, 10),
    eventCodes: codes.slice(0, 8),
    hostUsers: (origins?.hostUsers || []).slice(0, 6),
    negatives: [],
  };
}

function buildIncidentBreakdown(inc, { origins = null, entityRisk = null, alerts = [] } = {}) {
  const evidenceItems = Array.isArray(inc.evidence) ? inc.evidence : [];
  const maxDetectorRisk = evidenceItems.reduce(
    (m, item) => Math.max(m, Number(item.risk_score) || 0),
    Number(inc.max_risk_score) || 0
  );
  const entityRiskScore = entityRisk?.risk_score != null ? Number(entityRisk.risk_score) : null;
  const entityRiskLevel = entityRisk?.risk_level || "";
  const evidenceClass = evidenceClassCounts(inc.signal_stack);
  const contributors = inc.score_breakdown?.contributors || {};
  const minutes = windowMinutes(inc.first_seen, inc.last_seen);
  const primaryUser = primaryHumanUser(origins);
  const host =
    String(inc.entity_type || "").toLowerCase() === "host"
      ? inc.entity_value
      : origins?.primary?.host || origins?.hosts?.[0]?.name || "";
  const ip =
    origins?.primary?.ip ||
    origins?.hosts?.[0]?.ip ||
    (String(inc.entity_type || "").toLowerCase().includes("ip") ? inc.entity_value : "");
  const activity = buildActivitySummary(origins);
  const verdict = String(inc.analyst_verdict || inc.disposition || inc.close_reason || "").toLowerCase();
  const isFp =
    verdict === "fp" ||
    verdict === "false_positive" ||
    (String(inc.status || "").toLowerCase() === "closed" &&
      /false.?positive/i.test(`${inc.analyst_action || ""} ${inc.reason || ""} ${inc.title || ""}`));

  const byDetector = new Map();
  for (const item of evidenceItems) {
    const name = String(item.detector_name || "").trim();
    if (!name) continue;
    const prev = byDetector.get(name);
    if (!prev || (Number(item.risk_score) || 0) > (Number(prev.score) || 0)) {
      byDetector.set(name, {
        name,
        score: round1(item.risk_score),
        meaning: detectorMeaning(item),
        module: item.module || "",
        riskLevel: item.risk_level || "",
        disposition: item.disposition || "",
      });
    }
  }
  for (const row of inc.timeline || []) {
    const name = String(row.detector_name || "").trim();
    if (!name || byDetector.has(name)) continue;
    byDetector.set(name, {
      name,
      score: round1(row.risk_score),
      meaning: detectorMeaning(row),
      module: row.module || "",
      riskLevel: "",
      disposition: row.disposition || "",
    });
  }

  const detectorsByModule = [];
  const modules = inc.modules || [...new Set([...byDetector.values()].map((d) => d.module).filter(Boolean))];
  // Still show invalidated TI detector so analysts see why it was wrong
  const moduleSet = new Set(modules);
  for (const d of byDetector.values()) {
    if (d.module) moduleSet.add(d.module);
  }
  for (const mod of moduleSet) {
    const detectors = [...byDetector.values()]
      .filter((d) => d.module === mod)
      .sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0));
    if (!detectors.length) continue;
    detectorsByModule.push({
      module: mod,
      label: MODULE_LABELS[mod] || String(mod).replace(/_/g, " "),
      detectors,
    });
  }

  const sev = String(inc.severity || "unknown");
  const conf = round1(inc.correlation_confidence ?? inc.confidence_score);
  const promotionLines = [];
  if (isFp) {
    promotionLines.push(
      "Closed as false positive — the original “threat intel” signal had zero IOC matches."
    );
    promotionLines.push(
      "Root cause: Wazuh SCA compliance score (e.g. 68%) was stored as threat.threat_score and triggered behavior_threat_intel_enrichment."
    );
    promotionLines.push(
      "rare_host_activity only reflects volume vs the 30-day baseline (often quieter), not malware."
    );
  } else {
    promotionLines.push(
      `${inc.detector_count || (inc.detectors || []).length || 0} detectors across ${inc.module_count || (inc.modules || []).length || 0} modules agreed on the same ${String(inc.entity_type || "entity").replace(/_/g, " ")}${minutes ? ` within ~${minutes} minutes` : ""}.`
    );
    if (contributors.correlation != null) {
      promotionLines.push(
        `Score contributors: correlation ${round1(contributors.correlation)}, confidence ${round1(contributors.correlation_confidence)}, max entity risk ${round1(contributors.max_entity_risk)}, detector agreement ${round1(contributors.detector_agreement)}, module agreement ${round1(contributors.module_agreement)}, volume boost ${round1(contributors.volume_boost)}.`
      );
    }
    promotionLines.push(
      `Incident score ${round1(inc.calculated_score ?? inc.incident_score) ?? "—"} is mostly correlation stacking; strongest individual detector was ${round1(maxDetectorRisk) ?? "—"}.`
    );
  }
  if (inc.critical_gate_reason) promotionLines.push(String(inc.critical_gate_reason));

  return {
    overview: {
      entityType: inc.entity_type || "",
      entityValue: inc.entity_value || "",
      host: host || "",
      ip: ip || "",
      entityClass: inc.entity_class || entityRisk?.entity_class || "",
      primaryUser,
      severity: sev,
      status: inc.status || "",
      analystVerdict: inc.analyst_verdict || inc.disposition || inc.close_reason || "",
      dispositionReason: inc.disposition_reason || "",
      incidentScore: round1(inc.calculated_score ?? inc.incident_score),
      correlationScore: round1(inc.correlation_score),
      confidence: conf,
      criticalEligible: Boolean(inc.critical_eligible),
      criticalGateReason: inc.critical_gate_reason || inc.score_breakdown?.critical_gate_reason || "",
      maxDetectorRisk: round1(maxDetectorRisk),
      entityRisk: round1(entityRiskScore),
      entityRiskLevel,
      evidenceWindowFrom: inc.first_seen || null,
      evidenceWindowTo: inc.last_seen || null,
      incidentId: inc.incident_id || inc.id || "",
    },
    disposition: isFp
      ? {
          label: "False positive",
          title: "No threat-intel match",
          summary:
            "Closed FP: behavior_threat_intel_enrichment had ioc_matches=0. Score 68 was Wazuh SCA compliance %, not MISP/TI.",
        }
      : null,
    promotion: {
      title: isFp
        ? "Why this was closed as a false positive"
        : `Why it became ${sev.charAt(0).toUpperCase()}${sev.slice(1)}`,
      lines: promotionLines,
      contributors,
    },
    detectorsByModule,
    evidenceClassification: evidenceClass,
    timeline: (inc.timeline || [])
      .map((row) => ({
        time: row.timestamp || row.event_time || null,
        detector: row.detector_name || "",
        module: row.module || "",
        score: round1(row.risk_score),
        confidence: round1(row.confidence_score),
        detail: String(row.detail || row.reason || "").slice(0, 280),
        disposition: row.disposition || "",
      }))
      .sort((a, b) => (Date.parse(a.time || "") || 0) - (Date.parse(b.time || "") || 0)),
    activity,
    alerts,
  };
}

module.exports = {
  buildSummary,
  alertTitle,
  who,
  isJunkEntity,
  explainHowFired,
  enrichHowFired,
  describeWhatRan,
  explainIncident,
  incidentTakeaways,
  incidentScore,
  buildIncidentBreakdown,
};
