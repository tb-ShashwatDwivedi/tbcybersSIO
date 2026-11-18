#!/usr/bin/env python3
"""Consolidated DevSecOps report builder for the tb-CyberSIO pipeline.

Reads the reports the pipeline already produces (Trivy, ZAP API scan, ZAP UI
scan, frontend asset scan, SonarQube export, Gitleaks, Jest JUnit) and renders ONE PDF: an executive summary
followed by the top findings per tool.

Design rules:
  * Every input is optional. A missing or unreadable report becomes a
    "Not run" row, never a crash, so a partial report is always possible.
  * Read-only: the workspace is only ever read; output goes to --out.
  * Informational only: it rates findings for readability, it never gates.
"""
from __future__ import annotations

import argparse
import html
import json
import re
import sys
import xml.etree.ElementTree as ET
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

from jinja2 import Environment, FileSystemLoader

# Keep in sync with the images pinned in the Jenkinsfile.
TOOLS = [
    ("Trivy", "aquasec/trivy:0.50.1"),
    ("OWASP ZAP", "ghcr.io/zaproxy/zaproxy:stable"),
    ("SonarScanner CLI", "sonarsource/sonar-scanner-cli:12.1.0.3233_8.0.1"),
    ("Gitleaks", "ghcr.io/gitleaks/gitleaks:v8.21.2"),
]

TRIVY_RANK = {"CRITICAL": 0, "HIGH": 1, "MEDIUM": 2, "LOW": 3}
SONAR_RANK = {"BLOCKER": 0, "CRITICAL": 1, "MAJOR": 2, "MINOR": 3, "INFO": 4}
ZAP_RISKS = {"3": "High", "2": "Medium", "1": "Low", "0": "Informational"}
# How the pipeline ran ZAP (written to zap-reports/<scan>-meta.json by the Jenkinsfile).
ZAP_SCAN_LABELS = {
    "full": "Active scan (full)",
    "baseline": "Passive baseline scan (no active attacks were sent)",
    "plan": "Automation Framework plan (scan depth is defined by the plan file)",
}
ZAP_CONFIDENCE = {"0": "False positive", "1": "Low", "2": "Medium", "3": "High", "4": "Confirmed"}
SONAR_LABELS = {
    # Backends
    "cybersio-dist-api-gateway": "dist-api-gateway",
    "cybersio-tb-rbac-backend":  "tb-rbac-backend",
    "cybersio-ai-soc":           "ai-soc",
    "cybersio-auth-v2":          "auth-v2",
    # Frontends
    "cybersio-shared-lib":       "shared-lib",
    "cybersio-root-config":      "root-config",
    "cybersio-root-container":   "root-container",
    "cybersio-tb-cybersio-ui":   "tb-cybersio-ui",
    "cybersio-tb-thirdparty-ui": "tb-thirdparty-ui",
    "cybersio-tb-rbac":          "tb-rbac",
}
SONAR_METRICS = [
    ("bugs", "Bugs", ""),
    ("vulnerabilities", "Vulnerabilities", ""),
    ("security_hotspots", "Hotspots", ""),
    ("code_smells", "Code smells", ""),
    ("coverage", "Coverage", "%"),
    ("duplicated_lines_density", "Duplication", "%"),
]
IMPACT_TO_TYPE = {"SECURITY": "VULNERABILITY", "RELIABILITY": "BUG", "MAINTAINABILITY": "CODE_SMELL"}

_TAG_RE = re.compile(r"<[^>]+>")
NOT_RUN = "No report found; the stage did not run or produced no output."


# ----------------------------------------------------------------------------
# Helpers
# ----------------------------------------------------------------------------
def load_json(path: Path):
    """Return (data, error). error is None, 'missing' or a short reason."""
    try:
        with path.open("r", encoding="utf-8") as fh:
            return json.load(fh), None
    except FileNotFoundError:
        return None, "missing"
    except (json.JSONDecodeError, OSError, UnicodeDecodeError) as exc:
        return None, f"unreadable ({exc.__class__.__name__})"


def clean_text(value, limit: int = 200) -> str:
    """Strip HTML, collapse whitespace, truncate."""
    text = html.unescape(_TAG_RE.sub(" ", str(value or "")))
    text = " ".join(text.split())
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


_BREAK_RE = re.compile(r"([+\-./:~_=?&,])")
_HOST_RE = re.compile(r"^https?://[^/]+")


def softwrap(value) -> str:
    """Add zero-width spaces after punctuation so long versions, paths and URLs
    wrap at sensible points instead of mid-token."""
    return _BREAK_RE.sub("\\1\u200b", str(value or ""))


def as_int(value, default: int = 0) -> int:
    try:
        return int(float(value))
    except (TypeError, ValueError):
        return default


def seg(label: str, n: int, cls: str) -> dict:
    return {"label": label, "n": n, "cls": cls}


def safe_build(name: str, fn, *args):
    """A bug in one parser must never take the whole report down."""
    try:
        return fn(*args)
    except Exception as exc:  # noqa: BLE001 - deliberate catch-all
        print(f"⚠️  {name} section failed: {exc.__class__.__name__}: {exc}", file=sys.stderr)
        return {"status": "error", "detail": f"Could not be parsed ({exc.__class__.__name__})"}


# ----------------------------------------------------------------------------
# Trivy
# ----------------------------------------------------------------------------
def build_trivy(ws: Path, top_n: int) -> dict:
    files = sorted((ws / "trivy-reports").glob("*.json"))
    if not files:
        return {"status": "missing"}

    images, merged, problems = [], {}, []
    for path in files:
        data, err = load_json(path)
        if err or not isinstance(data, dict):
            problems.append(f"{path.name}: {err or 'unexpected format'}")
            continue

        name = data.get("ArtifactName") or path.stem
        os_meta = (data.get("Metadata") or {}).get("OS") or {}
        os_label = " ".join(p for p in (os_meta.get("Family"), os_meta.get("Name")) if p) or "n/a"
        counts, fixable = Counter(), 0

        for result in data.get("Results") or []:
            layer = "OS" if result.get("Class") == "os-pkgs" else "App"
            for vuln in result.get("Vulnerabilities") or []:
                sev = (vuln.get("Severity") or "UNKNOWN").upper()
                fixed = vuln.get("FixedVersion") or ""
                counts[sev] += 1
                fixable += 1 if fixed else 0
                key = (vuln.get("VulnerabilityID"), vuln.get("PkgName"), vuln.get("InstalledVersion"))
                entry = merged.setdefault(key, {
                    "id": vuln.get("VulnerabilityID") or "n/a",
                    "pkg": vuln.get("PkgName") or "n/a",
                    "installed": vuln.get("InstalledVersion") or "n/a",
                    "fixed": fixed,
                    "severity": sev,
                    "title": clean_text(vuln.get("Title"), 110),
                    "layer": layer,
                    "images": set(),
                })
                entry["images"].add(name)

        images.append({
            "name": name,
            "os": os_label,
            "critical": counts.get("CRITICAL", 0),
            "high": counts.get("HIGH", 0),
            "fixable": fixable,
            "total": sum(counts.values()),
        })

    if not images:
        return {"status": "error", "detail": "; ".join(problems) or "No readable Trivy reports"}

    images.sort(key=lambda i: (-i["critical"], -i["high"], i["name"]))
    findings = sorted(
        merged.values(),
        key=lambda f: (TRIVY_RANK.get(f["severity"], 9), 0 if f["fixed"] else 1, -len(f["images"]), f["id"]),
    )
    totals = Counter(f["severity"] for f in findings)
    top = [dict(f, image_count=len(f["images"])) for f in findings[:top_n]]

    return {
        "status": "ok",
        "images": images,
        "totals": dict(totals),
        "unique_total": len(findings),
        "unique_fixable": sum(1 for f in findings if f["fixed"]),
        "findings": top,
        "hidden": max(0, len(findings) - len(top)),
        "problems": problems,
        "bar": [seg("Critical", totals.get("CRITICAL", 0), "critical"),
                seg("High", totals.get("HIGH", 0), "high")],
    }


# ----------------------------------------------------------------------------
# ZAP (API scan) and frontend asset scan
# ----------------------------------------------------------------------------
def _zap_meta(ws: Path, stem: str) -> dict:
    """Optional <stem>-meta.json: how the scan ran (full/baseline/plan, authenticated)."""
    data, err = load_json(ws / "zap-reports" / f"{stem}-meta.json")
    if err or not isinstance(data, dict):
        return {}
    scan = str(data.get("scan") or "")
    auth = data.get("authenticated")
    return {
        "scan_kind": scan if scan in ZAP_SCAN_LABELS else "",
        "scan_label": ZAP_SCAN_LABELS.get(scan, ""),
        "authenticated": auth if isinstance(auth, bool) else None,
    }


def _build_zap_report(ws: Path, top_n: int, stem: str) -> dict:
    """Parse zap-reports/<stem>.json (the ZAP traditional JSON report). The API
    scan (stem 'api-scan') and the UI scan (stem 'ui-scan') share this format."""
    data, err = load_json(ws / "zap-reports" / f"{stem}.json")
    if err == "missing":
        return {"status": "missing"}
    if err or not isinstance(data, dict):
        return {"status": "error", "detail": err or "unexpected format"}

    alerts, targets = [], []
    for site in data.get("site") or []:
        if site.get("@name"):
            targets.append(site["@name"])
        for alert in site.get("alerts") or []:
            instances = alert.get("instances") or []
            first = instances[0] if instances else {}
            cwe = str(alert.get("cweid") or "")
            risk_code = str(alert.get("riskcode", "0"))
            raw_uri = first.get("uri") or ""
            uri = _HOST_RE.sub("", raw_uri) or ("/" if raw_uri else "")
            example = " ".join(p for p in (first.get("method"), uri) if p)
            alerts.append({
                "name": clean_text(alert.get("name") or alert.get("alert"), 90),
                "risk": ZAP_RISKS.get(risk_code, "Unknown"),
                "risk_code": as_int(risk_code),
                "confidence": ZAP_CONFIDENCE.get(str(alert.get("confidence", "")), "n/a"),
                "count": as_int(alert.get("count"), len(instances)),
                "cwe": cwe if cwe not in ("", "-1", "0") else "n/a",
                "example": clean_text(example, 100) or "n/a",
                "solution": clean_text(alert.get("solution"), 170) or "n/a",
            })

    alerts.sort(key=lambda a: (-a["risk_code"], -a["count"], a["name"]))
    by_risk = Counter(a["risk"] for a in alerts)
    unique_targets = sorted(set(targets))
    result = {
        "status": "ok",
        "version": data.get("@version") or "n/a",
        "generated": data.get("@generated") or "n/a",
        "targets": unique_targets[:6],
        "targets_more": max(0, len(unique_targets) - 6),
        "by_risk": dict(by_risk),
        "alert_total": len(alerts),
        "alerts": alerts[:top_n],
        "hidden": max(0, len(alerts) - top_n),
        "scan_kind": "", "scan_label": "", "authenticated": None,
        "bar": [seg("High", by_risk.get("High", 0), "high"),
                seg("Medium", by_risk.get("Medium", 0), "medium"),
                seg("Low", by_risk.get("Low", 0), "low"),
                seg("Informational", by_risk.get("Informational", 0), "info")],
    }
    result.update(_zap_meta(ws, stem))
    return result


def build_zap(ws: Path, top_n: int) -> dict:
    """ZAP API scan (OpenAPI driven)."""
    return _build_zap_report(ws, top_n, "api-scan")


def build_zap_ui(ws: Path, top_n: int) -> dict:
    """ZAP UI scan (AJAX spider against the single-spa root-config origin)."""
    return _build_zap_report(ws, top_n, "ui-scan")


def build_frontend(ws: Path) -> dict:
    data, err = load_json(ws / "zap-reports" / "frontend-assets.json")
    if err == "missing":
        return {"status": "missing"}
    if err or not isinstance(data, dict):
        return {"status": "error", "detail": err or "unexpected format"}
    source_map = data.get("source_map") or {}
    return {
        "status": "ok",
        "exposed": bool(source_map.get("exposed")),
        "http_status": source_map.get("http_status", "n/a"),
    }


# ----------------------------------------------------------------------------
# SonarQube
# ----------------------------------------------------------------------------
def _metric_label(key: str) -> str:
    return key.replace("_", " ").title()


def _fmt_condition_value(metric: str, value) -> str:
    if value in (None, ""):
        return "n/a"
    if metric.endswith("_rating"):
        idx = as_int(value, 0)
        return "ABCDE"[idx - 1] if 1 <= idx <= 5 else str(value)
    if metric.endswith(("coverage", "density", "reviewed")):
        return f"{value}%"
    return str(value)


def _sonar_type(issue: dict) -> str:
    if issue.get("type"):
        return issue["type"]
    for impact in issue.get("impacts") or []:
        mapped = IMPACT_TO_TYPE.get(impact.get("softwareQuality"))
        if mapped:
            return mapped
    return "CODE_SMELL"


def _build_sonar_project(base: Path, key: str, top_n: int) -> dict:
    gate, gate_err = load_json(base / f"{key}-qualitygate.json")
    metrics, metrics_err = load_json(base / f"{key}-metrics.json")
    issues, issues_err = load_json(base / f"{key}-issues.json")
    label = SONAR_LABELS.get(key, key)
    if all(e == "missing" for e in (gate_err, metrics_err, issues_err)):
        return {"key": key, "label": label, "status": "missing"}

    project = {"key": key, "label": label, "status": "ok", "gate": "UNKNOWN",
               "conditions": [], "metrics": [], "bug_count": "n/a", "vuln_count": "n/a",
               "issue_total": None, "fetched": 0, "bar": [], "top": [], "hidden": 0,
               "low_omitted": 0, "notes": []}

    if isinstance(gate, dict):
        status = gate.get("projectStatus") or {}
        project["gate"] = status.get("status") or "UNKNOWN"
        for cond in status.get("conditions") or []:
            if cond.get("status") != "ERROR":
                continue
            metric = cond.get("metricKey") or "metric"
            op = cond.get("comparator")
            threshold = _fmt_condition_value(metric, cond.get("errorThreshold"))
            required = {"LT": "≥ ", "GT": "≤ "}.get(op, "") + threshold
            project["conditions"].append({
                "metric": _metric_label(metric),
                "actual": _fmt_condition_value(metric, cond.get("actualValue")),
                "required": required,
            })
    else:
        project["notes"].append(f"Quality gate unavailable ({gate_err}).")

    values = {}
    if isinstance(metrics, dict):
        for m in (metrics.get("component") or {}).get("measures") or []:
            values[m.get("metric")] = m.get("value")
    else:
        project["notes"].append(f"Metrics unavailable ({metrics_err}).")
    project["metrics"] = [
        {"label": lbl, "value": (f"{values[k]}{suffix}" if values.get(k) not in (None, "") else "—")}
        for k, lbl, suffix in SONAR_METRICS
    ]
    project["bug_count"] = values.get("bugs", "n/a")
    project["vuln_count"] = values.get("vulnerabilities", "n/a")

    if isinstance(issues, dict):
        listed = issues.get("issues") or []
        total = issues.get("total", (issues.get("paging") or {}).get("total", len(listed)))
        project["issue_total"] = as_int(total, len(listed))
        project["fetched"] = len(listed)
        by_sev = Counter((i.get("severity") or "MAJOR").upper() for i in listed)
        project["bar"] = [
            seg("Blocker", by_sev.get("BLOCKER", 0), "critical"),
            seg("Critical", by_sev.get("CRITICAL", 0), "high"),
            seg("Major", by_sev.get("MAJOR", 0), "medium"),
            seg("Minor", by_sev.get("MINOR", 0), "low"),
            seg("Info", by_sev.get("INFO", 0), "info"),
        ]
        bug_vuln = [i for i in listed if _sonar_type(i) in ("BUG", "VULNERABILITY")]
        # Minor/Info bugs (mostly accessibility nits) would drown out real problems.
        relevant = [i for i in bug_vuln
                    if (i.get("severity") or "MAJOR").upper() in ("BLOCKER", "CRITICAL", "MAJOR")]
        project["low_omitted"] = len(bug_vuln) - len(relevant)
        relevant.sort(key=lambda i: (SONAR_RANK.get((i.get("severity") or "MAJOR").upper(), 9),
                                     0 if _sonar_type(i) == "VULNERABILITY" else 1))
        prefix = f"{key}:"
        for issue in relevant[:top_n]:
            component = issue.get("component") or ""
            path = component[len(prefix):] if component.startswith(prefix) else component
            line = issue.get("line")
            project["top"].append({
                "severity": (issue.get("severity") or "MAJOR").upper(),
                "type": _sonar_type(issue).replace("_", " ").title(),
                "rule": issue.get("rule") or "n/a",
                "where": f"{path}:{line}" if line else path,
                "message": clean_text(issue.get("message"), 140),
            })
        project["hidden"] = max(0, len(relevant) - top_n)
        if project["issue_total"] > len(listed):
            project["notes"].append(
                f"Export holds the first {len(listed)} of {project['issue_total']} open issues; "
                "severity split and top findings reflect that subset. Counts above are complete."
            )
    else:
        project["notes"].append(f"Issues unavailable ({issues_err}).")
    return project


def build_sonar(ws: Path, top_n: int) -> dict:
    base = ws / "sonar-reports"
    keys = set()
    for suffix in ("-qualitygate.json", "-metrics.json", "-issues.json"):
        keys.update(p.name[: -len(suffix)] for p in base.glob(f"*{suffix}"))
    if not keys:
        return {"status": "missing"}
    projects = [_build_sonar_project(base, k, top_n) for k in sorted(keys)]
    return {"status": "ok", "projects": projects}


# ----------------------------------------------------------------------------
# Secret detection (Gitleaks)
# ----------------------------------------------------------------------------
def build_secrets(ws: Path, top_n: int) -> dict:
    """Summarise Gitleaks findings. Secret values are never read or shown:
    the pipeline runs Gitleaks with --redact and this parser ignores the
    Secret/Match fields entirely."""
    data, err = load_json(ws / "secret-reports" / "gitleaks.json")
    if err == "missing":
        return {"status": "missing"}
    if err or not isinstance(data, list):
        return {"status": "error", "detail": err or "unexpected format"}

    groups = {}
    for finding in data:
        rule = finding.get("RuleID") or "unknown"
        path = finding.get("File") or "unknown"
        g = groups.setdefault((rule, path), {
            "rule": rule,
            "file": path,
            "description": clean_text(finding.get("Description"), 80),
            "lines": set(),
            "commits": set(),
            "date": "",
        })
        if finding.get("StartLine") is not None:
            g["lines"].add(as_int(finding.get("StartLine")))
        if finding.get("Commit"):
            g["commits"].add(str(finding["Commit"])[:8])
        g["date"] = max(g["date"], str(finding.get("Date") or "")[:10])

    rules = Counter(f.get("RuleID") or "unknown" for f in data)
    rows = []
    for g in groups.values():
        lines = sorted(g["lines"])
        shown = ", ".join(str(n) for n in lines[:3]) + (" …" if len(lines) > 3 else "")
        rows.append({
            "rule": g["rule"],
            "description": g["description"] or "n/a",
            "where": f"{g['file']}:{shown}" if lines else g["file"],
            "commits": len(g["commits"]),
            "date": g["date"] or "n/a",
        })
    rows.sort(key=lambda r: (-r["commits"], r["rule"], r["where"]))

    return {
        "status": "ok",
        "total": len(data),
        "files": len({f.get("File") for f in data}),
        "rules": [{"rule": r, "count": c} for r, c in rules.most_common(8)],
        "rule_total": len(rules),
        "findings": rows[:top_n],
        "hidden": max(0, len(rows) - top_n),
    }


# ----------------------------------------------------------------------------
# Unit tests (Jest JUnit)
# ----------------------------------------------------------------------------
def build_unit_tests(ws: Path) -> dict:
    path = ws / "ut-reports" / "backend" / "junit.xml"
    if not path.exists():
        return {"status": "missing"}
    try:
        root = ET.parse(path).getroot()
    except ET.ParseError as exc:
        return {"status": "error", "detail": f"junit.xml unreadable ({exc.__class__.__name__})"}

    suites = [root] if root.tag == "testsuite" else root.findall("testsuite")
    totals = Counter()
    seconds = 0.0
    for suite in suites:
        for attr in ("tests", "failures", "errors", "skipped"):
            totals[attr] += as_int(suite.get(attr))
        try:
            seconds += float(suite.get("time") or 0)
        except ValueError:
            pass

    failed = []
    for case in root.iter("testcase"):
        problem = case.find("failure")
        if problem is None:
            problem = case.find("error")
        if problem is not None:
            failed.append({
                "name": clean_text(case.get("name"), 90),
                "suite": clean_text(case.get("classname"), 60),
                "message": clean_text(problem.get("message") or problem.text, 140),
            })

    bad = totals["failures"] + totals["errors"]
    return {
        "status": "ok",
        "tests": totals["tests"],
        "failed": bad,
        "skipped": totals["skipped"],
        "passed": max(0, totals["tests"] - bad - totals["skipped"]),
        "seconds": round(seconds, 1),
        "failed_cases": failed[:10],
        "hidden": max(0, len(failed) - 10),
    }


# ----------------------------------------------------------------------------
# Executive summary
# ----------------------------------------------------------------------------
def na_row(short: str, tool: str, section: dict) -> dict:
    failed = section.get("status") == "error"
    return {
        "short": short, "tool": tool, "level": "na",
        "headline": section.get("detail") if failed else NOT_RUN,
        "metric": "—", "caption": "unreadable" if failed else "not run",
        "chat": "Report unreadable" if failed else "Not run",
    }


def zap_row(short: str, z: dict) -> dict:
    """Summary row for one ZAP scan. The rating follows the findings only; how
    the scan ran (unauthenticated / passive) is stated next to it, so a clean
    result never reads as more coverage than the scan really had."""
    if z["status"] != "ok":
        return na_row(short, "OWASP ZAP", z)
    risk = z["by_risk"]
    high, med = risk.get("High", 0), risk.get("Medium", 0)
    unauth = z.get("authenticated") is False
    passive = z.get("scan_kind") == "baseline"
    tags = [t for t, on in (("unauthenticated", unauth), ("passive", passive)) if on]
    headline = (f"{high} High, {med} Medium, {risk.get('Low', 0)} Low, "
                f"{risk.get('Informational', 0)} Informational alert type(s).")
    if z.get("scan_label"):
        headline += f" {z['scan_label']}."
    if unauth:
        headline += " Login-protected routes are not covered: a clean result applies to public routes only."
    return {
        "short": short, "tool": "OWASP ZAP",
        "level": "action" if high else "review" if med else "clean",
        "headline": headline,
        "chat": ((f"{high} High · {med} Medium" if high or med else "No High or Medium alerts")
                 + (" (" + ", ".join(tags) + ")" if tags else "")),
        "metric": f"{high} / {med}",
        "caption": "High / Medium alerts" + (" · " + ", ".join(tags) if tags else ""),
    }


def build_summary(trivy, zap, zap_ui, frontend, sonar, secrets, tests) -> list:
    """One row per area: a rating, a one-line headline and a big 'metric'
    number/word that the dashboard cards on page 1 show."""
    rows = []

    if trivy["status"] == "ok":
        crit, high = trivy["totals"].get("CRITICAL", 0), trivy["totals"].get("HIGH", 0)
        rows.append({
            "short": "Container images", "tool": "Trivy",
            "level": "action" if crit else "review" if high else "clean",
            "headline": (f"{crit} Critical, {high} High unique vulnerabilities across "
                         f"{len(trivy['images'])} image(s); {trivy['unique_fixable']} have a fix available."),
            "metric": f"{crit} / {high}", "caption": "Critical / High",
            "chat": f"{crit} Critical · {high} High" if crit or high else "No Critical or High",
        })
    else:
        rows.append(na_row("Container images", "Trivy", trivy))

    rows.append(zap_row("API security", zap))
    rows.append(zap_row("UI security", zap_ui))

    if frontend["status"] == "ok":
        rows.append({
            "short": "Frontend assets", "tool": "Asset scan",
            "level": "action" if frontend["exposed"] else "clean",
            "headline": ("Source map is publicly accessible." if frontend["exposed"]
                         else f"Source map not exposed (HTTP {frontend['http_status']})."),
            "metric": "Exposed" if frontend["exposed"] else "Clean", "caption": "source map",
            "chat": "Source map exposed" if frontend["exposed"] else "Source map not exposed",
        })
    else:
        rows.append(na_row("Frontend assets", "Asset scan", frontend))

    readable = [p for p in sonar.get("projects", []) if p["status"] == "ok"] if sonar["status"] == "ok" else []
    if readable:
        gates = [p["gate"] for p in readable]
        failed = sum(1 for g in gates if g == "ERROR")
        rows.append({
            "short": "Static analysis", "tool": "SonarQube",
            "level": "action" if failed else "review" if any(g != "OK" for g in gates) else "clean",
            "headline": " ".join(
                f"{p['label']}: gate {p['gate']}, {p['bug_count']} bugs, {p['vuln_count']} vulnerabilities."
                for p in readable),
            "metric": f"{failed} / {len(readable)}", "caption": "quality gates failed",
            "chat": (f"{failed} of {len(readable)} quality gates failed" if failed else
                     f"All {len(readable)} quality gates passed" if all(g == "OK" for g in gates)
                     else "Quality gates need review"),
        })
    else:
        rows.append(na_row("Static analysis", "SonarQube", sonar if sonar["status"] != "ok" else {"status": "missing"}))

    if secrets["status"] == "ok":
        n = secrets["total"]
        rows.append({
            "short": "Secret detection", "tool": "Gitleaks",
            "level": "action" if n else "clean",
            "headline": (f"{n} potential secret(s) in {secrets['files']} file(s) across "
                         f"{secrets['rule_total']} rule type(s); values are redacted."
                         if n else "No secrets detected in the scanned git history."),
            "metric": str(n), "caption": "potential secrets",
            "chat": f"{n} potential secret{'' if n == 1 else 's'}" if n else "No secrets found",
        })
    else:
        rows.append(na_row("Secret detection", "Gitleaks", secrets))

    if tests["status"] == "ok":
        rows.append({
            "short": "Unit tests", "tool": "Jest",
            "level": "action" if tests["failed"] else "clean",
            "headline": f"{tests['tests']} tests: {tests['passed']} passed, "
                        f"{tests['failed']} failed, {tests['skipped']} skipped.",
            "metric": f"{tests['passed']} / {tests['tests']}", "caption": "tests passed",
            "chat": (f"{tests['passed']} of {tests['tests']} tests passed" if tests["failed"]
                     else f"All {tests['tests']} tests passed"),
        })
    else:
        rows.append(na_row("Unit tests", "Jest", tests))

    return rows


def build_posture(rows: list) -> dict:
    """Overall headline shown in the banner on page 1."""
    counts = Counter(r["level"] for r in rows)
    if counts["action"]:
        level, label = "action", "Attention needed"
    elif counts["review"]:
        level, label = "review", "Review recommended"
    elif counts["na"] == len(rows):
        level, label = "na", "No data"
    else:
        level, label = "clean", "All clear"
    return {
        "level": level,
        "label": label,
        "detail": f"{counts['action']} need attention · {counts['review']} to review · {counts['na']} not run",
    }


def inventory(ws: Path) -> list:
    wanted = [
        ("Trivy image reports", "trivy-reports/*.json"),
        ("Backend unit tests", "ut-reports/backend/junit.xml"),
        ("SonarQube export", "sonar-reports/*.json"),
        ("Secret detection", "secret-reports/gitleaks.json"),
        ("Frontend asset scan", "zap-reports/frontend-assets.json"),
        ("ZAP API scan", "zap-reports/api-scan.json"),
        ("ZAP UI scan", "zap-reports/ui-scan.json"),
    ]
    return [{"label": label, "pattern": pattern, "count": len(list(ws.glob(pattern)))}
            for label, pattern in wanted]


# ----------------------------------------------------------------------------
# Main
# ----------------------------------------------------------------------------
def parse_args(argv=None):
    p = argparse.ArgumentParser(description="Build the consolidated DevSecOps PDF report.")
    p.add_argument("--workspace", required=True, help="Jenkins workspace (read-only is fine)")
    p.add_argument("--out", required=True, help="Output directory for the PDF/HTML")
    p.add_argument("--product", default="tb-CyberSIO")
    p.add_argument("--build-number", default="0")
    p.add_argument("--branch", default="unknown")
    p.add_argument("--commit", default="unknown")
    p.add_argument("--build-url", default="")
    p.add_argument("--result", default="UNKNOWN", help="Pipeline result at report time")
    p.add_argument("--top-n", type=int, default=15, help="Max findings listed per table")
    p.add_argument("--html-only", action="store_true", help="Skip PDF rendering (debugging)")
    p.add_argument("--no-cursor-prompt", action="store_true", help="Do not write the Cursor fix-prompt (.md)")
    return p.parse_args(argv)


def main(argv=None) -> int:
    args = parse_args(argv)
    ws = Path(args.workspace).resolve()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    trivy = safe_build("Trivy", build_trivy, ws, args.top_n)
    zap = safe_build("ZAP API", build_zap, ws, args.top_n)
    zap_ui = safe_build("ZAP UI", build_zap_ui, ws, args.top_n)
    frontend = safe_build("Frontend", build_frontend, ws)
    sonar = safe_build("SonarQube", build_sonar, ws, args.top_n)
    secrets = safe_build("Secrets", build_secrets, ws, args.top_n)
    tests = safe_build("Unit tests", build_unit_tests, ws)
    rows = build_summary(trivy, zap, zap_ui, frontend, sonar, secrets, tests)

    tools = [{"name": n, "image": i} for n, i in TOOLS]
    zap_version = next((z["version"] for z in (zap, zap_ui) if z.get("status") == "ok"), None)
    if zap_version:
        tools[1]["image"] += f" (ZAP {zap_version})"

    context = {
        "product": args.product,
        "meta": {
            "build_number": args.build_number,
            "branch": args.branch,
            "commit": args.commit[:12],
            "build_url": args.build_url,
            "result": (args.result or "UNKNOWN").upper(),
            "generated": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
        },
        "rows": rows,
        "posture": build_posture(rows),
        "level_counts": Counter(r["level"] for r in rows),
        "trivy": trivy, "zap": zap, "zap_ui": zap_ui, "frontend": frontend, "sonar": sonar,
        "secrets": secrets, "tests": tests,
        "tools": tools,
        "inputs": inventory(ws),
        "top_n": args.top_n,
    }

    env = Environment(loader=FileSystemLoader(str(Path(__file__).parent)),
                      autoescape=True, trim_blocks=True, lstrip_blocks=True)
    env.filters["softwrap"] = softwrap
    html_text = env.get_template("report.html.j2").render(**context)

    base = out / f"DevSecOps-Report-{args.build_number}"
    html_path = base.with_suffix(".html")
    html_path.write_text(html_text, encoding="utf-8")
    print(f"📄 HTML written: {html_path}")

    # Machine-readable headline for the Jenkins notifications (Teams card). Counts
    # and ratings only: no finding text, so it is safe to post to a chat channel.
    try:
        (out / "posture.json").write_text(json.dumps({
            "posture": context["posture"],
            "rows": [{"short": r["short"], "tool": r["tool"], "level": r["level"],
                      "metric": r["metric"], "caption": r["caption"],
                      "chat": r.get("chat", r["metric"])} for r in rows],
        }, ensure_ascii=False), encoding="utf-8")
    except Exception as exc:  # noqa: BLE001
        print(f"⚠️  posture.json failed: {exc.__class__.__name__}: {exc}", file=sys.stderr)

    # Markdown fix-prompt for Cursor. Written before PDF rendering and isolated in
    # try/except, so neither a PDF failure nor a prompt bug can block the other.
    if not args.no_cursor_prompt:
        try:
            from cursor_prompt import write_prompt
            prompt_path = write_prompt(ws, out, {
                "product": args.product, "build_number": args.build_number, "branch": args.branch,
                "commit": args.commit, "build_url": args.build_url,
            })
            print(f"🧠 Cursor prompt written: {prompt_path}")
        except Exception as exc:  # noqa: BLE001
            print(f"⚠️  Cursor prompt failed: {exc.__class__.__name__}: {exc}", file=sys.stderr)

    if args.html_only:
        return 0

    try:
        from weasyprint import HTML  # imported late so --html-only works without it
        pdf_path = base.with_suffix(".pdf")
        HTML(string=html_text, base_url=str(out)).write_pdf(str(pdf_path))
    except Exception as exc:  # noqa: BLE001
        print(f"❌ PDF rendering failed: {exc.__class__.__name__}: {exc}", file=sys.stderr)
        return 1

    print(f"✅ PDF written: {pdf_path} ({pdf_path.stat().st_size // 1024} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
