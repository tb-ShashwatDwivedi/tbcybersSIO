import { useState, useEffect, useMemo } from 'react';
import { X, AlertCircle, Target, Crosshair, Link2, Gavel, BellOff, Check } from 'lucide-react';
import { SeverityBadge, StatusBadge, formatIST } from './ui';
import { api } from '../api';
import { mapAlert } from '../adapter';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
const verdictOptions = ['True Positive', 'False Positive', 'Benign', 'Expected', 'Suspicious'];
function basename(path) {
  const s = path.replace(/\\\\/g, '\\');
  const parts = s.split(/[/\\]/);
  return parts[parts.length - 1] || path;
}
function isMitreId(value) {
  return /^T\d{4}(?:\.\d{3})?$/i.test(String(value || '').trim());
}
function parseMitre(raw) {
  if (!raw) return {
    technique: '—',
    tactic: '—'
  };
  const parts = raw.split('·').map(s => s.trim());
  if (parts.length >= 2) return {
    technique: parts[0],
    tactic: parts.slice(1).join(' · ')
  };
  return {
    technique: raw,
    tactic: '—'
  };
}
function riskLevel(score) {
  if (score >= 80) return 'Critical';
  if (score >= 60) return 'High';
  if (score >= 40) return 'Medium';
  return 'Low';
}
function formatRiskLevelLabel(level) {
  const s = String(level || '').trim().toLowerCase();
  if (!s) return null;
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function panelRiskFromDetail(entityDetail) {
  if (!entityDetail || entityDetail.score == null) return null;
  const score = Math.round(Number(entityDetail.score) * 10) / 10;
  if (!Number.isFinite(score)) return null;
  const fromReason = String(entityDetail.reason || '').match(/^(\w+)\s·/i);
  const level = entityDetail.riskLevel || fromReason?.[1] || null;
  return { score, level };
}
function entityLabel(type) {
  if (type === 'user') return 'User';
  if (type === 'host') return 'Host';
  if (type === 'process' || type === 'process_path') return 'Process';
  if (type === 'source_ip' || type === 'ip') return 'Source IP';
  return 'Entity';
}
function uniqueEvidence(items) {
  const seen = new Set();
  return items.filter(item => {
    const key = item.trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
export function ReviewDrawer({
  open,
  range,
  onClose,
  alert,
  kpiTitle,
  mitreFilter,
  entity,
  entityType,
  entityDetail,
  alerts,
  onVerdictSaved,
  onRelatedAlertClick
}) {
  const [selectedVerdict, setSelectedVerdict] = useState(null);
  const [analystNote, setAnalystNote] = useState('');
  const [saved, setSaved] = useState(false);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [filteredAlerts, setFilteredAlerts] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  useEffect(() => {
    setSelectedVerdict(null);
    setAnalystNote('');
    setSaved(false);
    setDetail(null);
    setError(null);
    setFilteredAlerts([]);
    setSelectedId(null);
    if (!open) return;
    if (mitreFilter) {
      setLoading(true);
      api.alertsFiltered(range, {
        mitre: mitreFilter,
        limit: 80
      }).then(rows => {
        const mapped = rows.map(mapAlert);
        setFilteredAlerts(mapped);
        setSelectedId(mapped[0]?.id || null);
        if (!mapped.length) setError(`No alerts tagged ${mitreFilter} in this window`);
      }).catch(e => setError(e instanceof Error ? e.message : 'Failed to load alerts')).finally(() => setLoading(false));
      return;
    }
    if (!alert?.id && entity && !isMitreId(entity)) {
      setLoading(true);
      api.alertsFiltered(range, {
        entity,
        limit: 80
      }).then(rows => {
        const mapped = rows.map(mapAlert);
        setFilteredAlerts(mapped);
        setSelectedId(mapped[0]?.id || null);
        if (!mapped.length) setError(`No alerts for ${entity} in this window`);
      }).catch(e => setError(e instanceof Error ? e.message : 'Failed to load alerts')).finally(() => setLoading(false));
      return;
    }
    if (alert?.id) {
      setSelectedId(alert.id);
    }
  }, [alert?.id, entity, mitreFilter, open, range]);
  useEffect(() => {
    if (!open || !selectedId) {
      setDetail(null);
      return;
    }
    setLoading(true);
    setError(null);
    api.alert(selectedId, range).then(setDetail).catch(e => setError(e instanceof Error ? e.message : 'Failed to load alert')).finally(() => setLoading(false));
  }, [open, range, selectedId]);
  const displayAlert = useMemo(() => {
    if (alert) return alert;
    if (selectedId) {
      const fromFilter = filteredAlerts.find(a => a.id === selectedId);
      if (fromFilter) return fromFilter;
    }
    return undefined;
  }, [alert, filteredAlerts, selectedId]);
  const relatedAlerts = useMemo(() => {
    if (!displayAlert) return [];
    const pool = mitreFilter ? filteredAlerts : alerts;
    const technique = detail?.howFired?.mitre?.split('·')[0]?.trim() || displayAlert.mitreTechnique || mitreFilter || '';
    return pool.filter(a => {
      if (a.id === displayAlert.id) return false;
      if (mitreFilter || technique) {
        const t = a.mitreTechnique || '';
        const base = String(technique).split('.')[0];
        return t === technique || t.startsWith(`${base}.`) || t === base;
      }
      return a.entity === displayAlert.entity || a.host && a.host === displayAlert.host;
    }).slice(0, 4);
  }, [alerts, detail?.howFired?.mitre, displayAlert, filteredAlerts, mitreFilter]);
  if (!open) return null;
  if (!displayAlert && !kpiTitle && !entity && !mitreFilter) return null;
  const det = detail?.detection || {};
  const origins = detail?.origins;
  const primaryHost = origins?.hosts?.[0];
  const entityTypeRaw = String(det.entity_type || displayAlert?.entityType || entityType || '');
  const snapshotEntity = String(det.entity_value || '') || (entity && !isMitreId(entity) ? entity : '') || displayAlert?.entity || '—';
  const processLabel = entityTypeRaw === 'process' || entityTypeRaw === 'process_path' ? basename(snapshotEntity) : snapshotEntity;
  const hostname = primaryHost?.name || (entityTypeRaw === 'host' ? snapshotEntity : displayAlert?.host) || '—';
  const sourceIp = origins?.ips?.[0]?.ip || primaryHost?.ip || displayAlert?.sourceIp || '—';
  const user = origins?.users?.[0]?.name || primaryHost?.users?.[0]?.name || (entityTypeRaw === 'user' ? snapshotEntity : displayAlert?.user) || '—';
  const panelRisk = panelRiskFromDetail(entityDetail);
  const entityRisk = detail?.entityRisk || panelRisk;
  const detectionScoreRaw = Number(det.score ?? displayAlert?.score ?? NaN);
  const detectionScore = Number.isFinite(detectionScoreRaw) ? Math.round(detectionScoreRaw * 10) / 10 : null;
  const score =
    entityRisk?.score != null
      ? Math.round(Number(entityRisk.score) * 10) / 10
      : detectionScore;
  const riskLevelLabel =
    formatRiskLevelLabel(entityRisk?.level) ||
    (score != null && !entityRisk ? riskLevel(score) : null) ||
    formatRiskLevelLabel(det.risk_level || det.severity);
  const dept = entityDetail?.department || '—';
  const mitre = detail?.howFired?.mitre ? parseMitre(detail.howFired.mitre) : displayAlert?.mitreTechnique ? {
    technique: displayAlert.mitreTechnique,
    tactic: displayAlert.mitreTactic || '—'
  } : parseMitre(undefined);
  const evidence = uniqueEvidence(detail?.evidenceChips?.length ? detail.evidenceChips : displayAlert?.evidence || []);
  const howLines = detail?.howFired?.lines?.length ? detail.howFired.lines : displayAlert?.howItFired ? [displayAlert.howItFired] : [];
  const whyFlagged = String(det.reason || '') || detail?.summary || entityDetail?.reason || entityDetail?.signals || howLines[0] || '—';
  const eventCount = origins?.events ?? displayAlert?.eventCount ?? 0;
  const confidencePct = det.confidence_score != null ? Math.round(Number(det.confidence_score)) : null;
  const handleSave = () => {
    if (!selectedVerdict) return;
    setSaved(true);
    setTimeout(() => {
      onVerdictSaved();
      onClose();
    }, 1200);
  };
  return /*#__PURE__*/_jsxs(_Fragment, {
    children: [/*#__PURE__*/_jsx("div", {
      className: "fixed inset-0 bg-black/50 backdrop-blur-sm z-50",
      onClick: onClose
    }), /*#__PURE__*/_jsxs("div", {
      className: "fixed right-0 top-0 bottom-0 w-full max-w-xl bg-slate-950 border-l border-white/10 z-50 overflow-y-auto shadow-2xl",
      children: [/*#__PURE__*/_jsx("div", {
        className: "sticky top-0 bg-slate-950/95 backdrop-blur-md border-b border-white/10 px-5 py-3 z-10",
        children: /*#__PURE__*/_jsxs("div", {
          className: "flex items-center justify-between",
          children: [/*#__PURE__*/_jsx("h2", {
            className: "text-sm font-semibold text-white",
            children: "Alert Investigation"
          }), /*#__PURE__*/_jsx("button", {
            onClick: onClose,
            className: "p-1 rounded-md hover:bg-white/10 transition-colors",
            children: /*#__PURE__*/_jsx(X, {
              className: "w-4 h-4 text-slate-400"
            })
          })]
        })
      }), /*#__PURE__*/_jsxs("div", {
        className: "p-5 space-y-5",
        children: [kpiTitle && /*#__PURE__*/_jsxs("div", {
          className: "rounded-lg bg-sky-500/10 border border-sky-500/20 p-3",
          children: [/*#__PURE__*/_jsx("div", {
            className: "text-[10px] font-bold tracking-widest text-sky-400 uppercase mb-1",
            children: "KPI Briefing"
          }), /*#__PURE__*/_jsxs("p", {
            className: "text-xs text-slate-300",
            children: ["Opened from ", /*#__PURE__*/_jsx("strong", {
              className: "text-sky-300",
              children: kpiTitle
            }), mitreFilter && filteredAlerts.length > 0 ? ` · ${filteredAlerts.length} matching alert${filteredAlerts.length === 1 ? '' : 's'}` : '', "."]
          })]
        }), (mitreFilter || entity && !isMitreId(entity)) && filteredAlerts.length > 1 && /*#__PURE__*/_jsxs("div", {
          children: [/*#__PURE__*/_jsx("div", {
            className: "text-[10px] font-bold tracking-widest text-slate-500 uppercase mb-2",
            children: mitreFilter ? 'Matching alerts' : `Alerts for ${entity}`
          }), /*#__PURE__*/_jsx("div", {
            className: "space-y-1 max-h-40 overflow-y-auto",
            children: filteredAlerts.map(a => /*#__PURE__*/_jsxs("button", {
              type: "button",
              onClick: () => setSelectedId(a.id),
              className: `w-full text-left px-3 py-2 rounded-lg text-xs transition-colors ${selectedId === a.id ? 'bg-sky-500/15 border border-sky-500/30 text-sky-200' : 'bg-white/5 hover:bg-white/10 text-slate-300'}`,
              children: [/*#__PURE__*/_jsx("span", {
                className: "font-medium truncate block",
                children: a.title
              }), /*#__PURE__*/_jsx("span", {
                className: "text-[10px] text-slate-500",
                children: a.entity
              })]
            }, a.id))
          })]
        }), loading && !detail && /*#__PURE__*/_jsx("p", {
          className: "text-xs text-slate-500",
          children: "Loading alert detail\u2026"
        }), error && /*#__PURE__*/_jsx("p", {
          className: "text-xs text-red-400",
          children: error
        }), displayAlert && /*#__PURE__*/_jsxs("div", {
          children: [/*#__PURE__*/_jsxs("div", {
            className: "flex items-center gap-2 mb-2",
            children: [/*#__PURE__*/_jsx(SeverityBadge, {
              severity: displayAlert.severity
            }), /*#__PURE__*/_jsx(StatusBadge, {
              status: displayAlert.status
            })]
          }), /*#__PURE__*/_jsx("h3", {
            className: "text-lg font-bold text-white",
            children: detail?.summary?.split('.')[0] || displayAlert.title
          })]
        }), displayAlert && /*#__PURE__*/_jsxs("div", {
          className: "rounded-lg border border-white/10 bg-slate-900/60 p-4",
          children: [/*#__PURE__*/_jsx("div", {
            className: "text-[10px] font-bold tracking-widest text-slate-500 uppercase mb-3",
            children: "Entity Snapshot"
          }), /*#__PURE__*/_jsxs("div", {
            className: "grid grid-cols-2 gap-3 text-xs",
            children: [/*#__PURE__*/_jsxs("div", {
              className: "col-span-2",
              children: [/*#__PURE__*/_jsxs("span", {
                className: "text-slate-500",
                children: [entityLabel(entityTypeRaw), ": "]
              }), /*#__PURE__*/_jsx("span", {
                className: "text-slate-200 font-medium break-all",
                children: processLabel
              })]
            }), entityTypeRaw && /*#__PURE__*/_jsxs("div", {
              children: [/*#__PURE__*/_jsx("span", {
                className: "text-slate-500",
                children: "Type: "
              }), /*#__PURE__*/_jsx("span", {
                className: "text-slate-200",
                children: entityTypeRaw.replace(/_/g, ' ')
              })]
            }), /*#__PURE__*/_jsxs("div", {
              children: [/*#__PURE__*/_jsx("span", {
                className: "text-slate-500",
                children: "Risk Score: "
              }), /*#__PURE__*/_jsx("span", {
                className: `font-bold ${score != null && score > 80 ? 'text-red-400' : score != null && score > 60 ? 'text-orange-400' : 'text-slate-300'}`,
                children: score ?? '—'
              })]
            }), /*#__PURE__*/_jsxs("div", {
              children: [/*#__PURE__*/_jsx("span", {
                className: "text-slate-500",
                children: "Risk Level: "
              }), /*#__PURE__*/_jsx("span", {
                className: "text-slate-200",
                children: riskLevelLabel || '—'
              })]
            }), detectionScore != null && score != null && Math.abs(detectionScore - score) >= 1 && /*#__PURE__*/_jsxs("div", {
              className: "col-span-2",
              children: [/*#__PURE__*/_jsx("span", {
                className: "text-slate-500",
                children: "This detection score: "
              }), /*#__PURE__*/_jsx("span", {
                className: "text-slate-400 tabular-nums",
                children: detectionScore
              })]
            }), entityTypeRaw !== 'user' && user !== '—' && /*#__PURE__*/_jsxs("div", {
              children: [/*#__PURE__*/_jsx("span", {
                className: "text-slate-500",
                children: "User: "
              }), /*#__PURE__*/_jsx("span", {
                className: "text-slate-200",
                children: user
              })]
            }), hostname !== '—' && /*#__PURE__*/_jsxs("div", {
              children: [/*#__PURE__*/_jsx("span", {
                className: "text-slate-500",
                children: "Host: "
              }), /*#__PURE__*/_jsx("span", {
                className: "text-slate-200 font-mono",
                children: hostname
              })]
            }), sourceIp !== '—' && /*#__PURE__*/_jsxs("div", {
              children: [/*#__PURE__*/_jsx("span", {
                className: "text-slate-500",
                children: "Source IP: "
              }), /*#__PURE__*/_jsx("span", {
                className: "text-slate-200 font-mono",
                children: sourceIp
              })]
            }), dept !== '—' && /*#__PURE__*/_jsxs("div", {
              children: [/*#__PURE__*/_jsx("span", {
                className: "text-slate-500",
                children: "Department: "
              }), /*#__PURE__*/_jsx("span", {
                className: "text-slate-200",
                children: dept
              })]
            })]
          }), /*#__PURE__*/_jsxs("div", {
            className: "mt-3 pt-3 border-t border-white/5",
            children: [/*#__PURE__*/_jsx("div", {
              className: "text-[10px] text-slate-500 mb-1",
              children: "Why flagged:"
            }), /*#__PURE__*/_jsx("p", {
              className: "text-xs text-slate-300 leading-relaxed",
              children: whyFlagged
            })]
          })]
        }), displayAlert && /*#__PURE__*/_jsxs(_Fragment, {
          children: [/*#__PURE__*/_jsxs("div", {
            className: "grid grid-cols-2 gap-3 text-xs",
            children: [/*#__PURE__*/_jsxs("div", {
              className: "rounded-lg bg-white/5 p-3",
              children: [/*#__PURE__*/_jsx("span", {
                className: "text-slate-500 block",
                children: "Detector"
              }), /*#__PURE__*/_jsx("span", {
                className: "text-slate-200 font-mono text-[11px]",
                children: String(det.detector_name || displayAlert.detector)
              })]
            }), /*#__PURE__*/_jsxs("div", {
              className: "rounded-lg bg-white/5 p-3",
              children: [/*#__PURE__*/_jsx("span", {
                className: "text-slate-500 block",
                children: "Module"
              }), /*#__PURE__*/_jsx("span", {
                className: "text-slate-200 font-mono text-[11px]",
                children: String(det.module || displayAlert.module || '—')
              })]
            })]
          }), /*#__PURE__*/_jsxs(Section, {
            title: "How It Fired",
            icon: /*#__PURE__*/_jsx(AlertCircle, {
              className: "w-3.5 h-3.5 text-sky-400"
            }),
            children: [/*#__PURE__*/_jsx("ul", {
              className: "text-xs text-slate-300 leading-relaxed space-y-1 list-disc pl-4",
              children: howLines.map((line, i) => /*#__PURE__*/_jsx("li", {
                children: line
              }, i))
            }), detail?.howFired?.nextSteps?.length ? /*#__PURE__*/_jsxs("div", {
              className: "mt-3 pt-3 border-t border-white/5",
              children: [/*#__PURE__*/_jsx("div", {
                className: "text-[10px] text-slate-500 mb-1",
                children: "Next steps"
              }), /*#__PURE__*/_jsx("ul", {
                className: "text-xs text-slate-400 space-y-1 list-disc pl-4",
                children: detail.howFired.nextSteps.map((s, i) => /*#__PURE__*/_jsx("li", {
                  children: s
                }, i))
              })]
            }) : null]
          }), evidence.length > 0 && /*#__PURE__*/_jsx(Section, {
            title: "Evidence",
            icon: /*#__PURE__*/_jsx(Crosshair, {
              className: "w-3.5 h-3.5 text-orange-400"
            }),
            children: /*#__PURE__*/_jsx("div", {
              className: "flex flex-wrap gap-2",
              children: evidence.map((e, i) => /*#__PURE__*/_jsx("span", {
                className: "text-[11px] px-2 py-1 rounded-md bg-orange-500/10 text-orange-300 border border-orange-500/20 font-medium",
                children: e
              }, i))
            })
          }), origins?.hosts?.length ? /*#__PURE__*/_jsx(Section, {
            title: "Origin",
            icon: /*#__PURE__*/_jsx(Target, {
              className: "w-3.5 h-3.5 text-red-400"
            }),
            children: /*#__PURE__*/_jsx("div", {
              className: "space-y-2",
              children: origins.hosts.slice(0, 5).map(h => /*#__PURE__*/_jsxs("div", {
                className: "text-xs flex justify-between gap-2 border-b border-white/5 pb-1",
                children: [/*#__PURE__*/_jsx("span", {
                  className: "text-slate-200 font-mono",
                  children: h.name
                }), /*#__PURE__*/_jsxs("span", {
                  className: "text-slate-500",
                  children: [h.ip || '—', h.users?.[0] ? ` · ${h.users[0].name}` : '', h.count ? ` · ${h.count} events` : '']
                })]
              }, h.name))
            })
          }) : null, relatedAlerts.length > 0 && /*#__PURE__*/_jsx(Section, {
            title: "Related Alerts",
            icon: /*#__PURE__*/_jsx(Link2, {
              className: "w-3.5 h-3.5 text-sky-400"
            }),
            children: /*#__PURE__*/_jsx("div", {
              className: "space-y-1.5",
              children: relatedAlerts.map(a => /*#__PURE__*/_jsxs("button", {
                onClick: () => onRelatedAlertClick(a),
                className: "w-full flex items-center justify-between px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors group",
                children: [/*#__PURE__*/_jsxs("div", {
                  className: "flex items-center gap-2 min-w-0",
                  children: [/*#__PURE__*/_jsx("span", {
                    className: "text-[10px] text-slate-500 tabular-nums shrink-0",
                    children: formatIST(a.timestamp)
                  }), /*#__PURE__*/_jsx("span", {
                    className: "text-xs text-slate-200 truncate",
                    children: a.title
                  })]
                }), /*#__PURE__*/_jsx(SeverityBadge, {
                  severity: a.severity,
                  size: "xs"
                })]
              }, a.id))
            })
          }), /*#__PURE__*/_jsx(Section, {
            title: "Incident Details",
            icon: /*#__PURE__*/_jsx(AlertCircle, {
              className: "w-3.5 h-3.5 text-amber-400"
            }),
            children: /*#__PURE__*/_jsxs("div", {
              className: "grid grid-cols-2 gap-2 text-xs",
              children: [/*#__PURE__*/_jsxs("div", {
                children: [/*#__PURE__*/_jsx("span", {
                  className: "text-slate-500",
                  children: "Severity: "
                }), /*#__PURE__*/_jsx("span", {
                  className: "text-slate-200 capitalize",
                  children: String(det.severity || displayAlert.severity)
                })]
              }), /*#__PURE__*/_jsxs("div", {
                children: [/*#__PURE__*/_jsx("span", {
                  className: "text-slate-500",
                  children: "Risk Score: "
                }), /*#__PURE__*/_jsx("span", {
                  className: "text-slate-200",
                  children: score ?? '—'
                })]
              }), /*#__PURE__*/_jsxs("div", {
                className: "col-span-2",
                children: [/*#__PURE__*/_jsx("span", {
                  className: "text-slate-500",
                  children: "Entity: "
                }), /*#__PURE__*/_jsx("span", {
                  className: "text-slate-200 break-all",
                  children: snapshotEntity
                })]
              }), /*#__PURE__*/_jsxs("div", {
                children: [/*#__PURE__*/_jsx("span", {
                  className: "text-slate-500",
                  children: "Event Count: "
                }), /*#__PURE__*/_jsx("span", {
                  className: "text-slate-200 tabular-nums",
                  children: eventCount
                })]
              }), /*#__PURE__*/_jsxs("div", {
                children: [/*#__PURE__*/_jsx("span", {
                  className: "text-slate-500",
                  children: "Confidence: "
                }), /*#__PURE__*/_jsx("span", {
                  className: "text-slate-200",
                  children: confidencePct != null ? `${confidencePct}%` : '—'
                })]
              }), /*#__PURE__*/_jsxs("div", {
                children: [/*#__PURE__*/_jsx("span", {
                  className: "text-slate-500",
                  children: "MITRE Tactic: "
                }), /*#__PURE__*/_jsx("span", {
                  className: "text-slate-200 capitalize",
                  children: mitre.tactic
                })]
              }), /*#__PURE__*/_jsxs("div", {
                children: [/*#__PURE__*/_jsx("span", {
                  className: "text-slate-500",
                  children: "MITRE Technique: "
                }), /*#__PURE__*/_jsx("span", {
                  className: "text-sky-400 font-mono",
                  children: mitre.technique
                })]
              })]
            })
          })]
        }), /*#__PURE__*/_jsxs("div", {
          className: "rounded-lg border border-white/10 bg-slate-900/60 p-4",
          children: [/*#__PURE__*/_jsxs("div", {
            className: "flex items-center gap-2 mb-3",
            children: [/*#__PURE__*/_jsx(Gavel, {
              className: "w-4 h-4 text-sky-400"
            }), /*#__PURE__*/_jsx("span", {
              className: "text-sm font-semibold text-white",
              children: "Analyst Verdict"
            }), /*#__PURE__*/_jsx("span", {
              className: "text-[10px] text-slate-500 ml-auto",
              children: "read-only \u2014 not saved to OpenSearch"
            })]
          }), /*#__PURE__*/_jsx("div", {
            className: "flex flex-wrap gap-2 mb-3",
            children: verdictOptions.map(v => /*#__PURE__*/_jsx("button", {
              onClick: () => {
                setSelectedVerdict(v);
                setSaved(false);
              },
              className: `px-3 py-1.5 text-xs font-medium rounded-lg border transition-all ${selectedVerdict === v ? 'bg-sky-500/20 text-sky-300 border-sky-500/40' : 'bg-white/5 text-slate-400 border-white/10 hover:bg-white/10'}`,
              children: v
            }, v))
          }), /*#__PURE__*/_jsx("textarea", {
            value: analystNote,
            onChange: e => setAnalystNote(e.target.value),
            placeholder: "Analyst Note...",
            className: "w-full text-xs text-slate-200 bg-white/5 border border-white/10 rounded-lg p-3 resize-none focus:outline-none focus:border-sky-500/40 transition-colors placeholder:text-slate-600",
            rows: 3
          }), /*#__PURE__*/_jsxs("div", {
            className: "flex items-center justify-between mt-4",
            children: [/*#__PURE__*/_jsxs("button", {
              className: "flex items-center gap-1.5 text-xs text-slate-500 cursor-not-allowed",
              disabled: true,
              children: [/*#__PURE__*/_jsx(BellOff, {
                className: "w-3.5 h-3.5"
              }), "Suppress Similar"]
            }), /*#__PURE__*/_jsx("button", {
              onClick: handleSave,
              disabled: !selectedVerdict || saved,
              className: "flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-sky-500 text-white hover:bg-sky-400 disabled:opacity-40 disabled:cursor-not-allowed transition-all",
              children: saved ? /*#__PURE__*/_jsxs(_Fragment, {
                children: [/*#__PURE__*/_jsx(Check, {
                  className: "w-3.5 h-3.5"
                }), " Saved locally"]
              }) : 'Save Verdict'
            })]
          })]
        })]
      })]
    })]
  });
}
function Section({
  title,
  icon,
  children
}) {
  return /*#__PURE__*/_jsxs("div", {
    children: [/*#__PURE__*/_jsxs("div", {
      className: "flex items-center gap-2 mb-2",
      children: [icon, /*#__PURE__*/_jsx("span", {
        className: "text-[10px] font-bold tracking-widest text-slate-400 uppercase",
        children: title
      })]
    }), /*#__PURE__*/_jsx("div", {
      className: "pl-5",
      children: children
    })]
  });
}