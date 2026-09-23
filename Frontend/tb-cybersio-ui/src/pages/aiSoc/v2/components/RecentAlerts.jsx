import { ArrowRight, Cpu, Clock, Sparkles, Lightbulb } from 'lucide-react';
import { SeverityBadge, StatusBadge, timeAgo } from './ui';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
export function RecentAlertsSection({
  alerts,
  aiSummary,
  onAlertClick,
  onViewAll
}) {
  return /*#__PURE__*/_jsxs("div", {
    className: "grid grid-cols-1 lg:grid-cols-3 gap-4",
    children: [/*#__PURE__*/_jsx("div", {
      className: "lg:col-span-2",
      children: /*#__PURE__*/_jsxs("div", {
        className: "rounded-xl border border-white/10 bg-slate-900/60 overflow-hidden",
        children: [/*#__PURE__*/_jsxs("div", {
          className: "flex items-center justify-between px-5 py-3 border-b border-white/10",
          children: [/*#__PURE__*/_jsxs("h2", {
            className: "text-sm font-semibold text-white flex items-center gap-2",
            children: [/*#__PURE__*/_jsx("span", {
              className: "w-1 h-4 rounded-full bg-sky-500"
            }), "Recent Security Alerts"]
          }), /*#__PURE__*/_jsxs("button", {
            onClick: onViewAll,
            className: "flex items-center gap-1 text-xs font-medium text-sky-400 hover:text-sky-300 transition-colors",
            children: ["View All", /*#__PURE__*/_jsx(ArrowRight, {
              className: "w-3.5 h-3.5"
            })]
          })]
        }), /*#__PURE__*/_jsx("div", {
          className: "divide-y divide-white/5",
          children: alerts.length === 0 ? /*#__PURE__*/_jsx("p", {
            className: "px-5 py-8 text-sm text-slate-500 text-center",
            children: "No alerts in this window."
          }) : alerts.map(alert => /*#__PURE__*/_jsxs("button", {
            onClick: () => onAlertClick(alert),
            className: "w-full text-left px-5 py-3 hover:bg-white/5 transition-colors group",
            children: [/*#__PURE__*/_jsxs("div", {
              className: "flex items-center gap-3 mb-1.5",
              children: [/*#__PURE__*/_jsx(SeverityBadge, {
                severity: alert.severity
              }), /*#__PURE__*/_jsx("span", {
                className: "text-xs text-slate-500 tabular-nums",
                children: timeAgo(alert.timestamp)
              }), /*#__PURE__*/_jsx(StatusBadge, {
                status: alert.status
              }), /*#__PURE__*/_jsx(ArrowRight, {
                className: "w-3.5 h-3.5 text-slate-600 ml-auto group-hover:text-sky-400 group-hover:translate-x-0.5 transition-all"
              })]
            }), /*#__PURE__*/_jsx("div", {
              className: "text-sm font-medium text-slate-100",
              children: alert.title
            }), /*#__PURE__*/_jsxs("div", {
              className: "flex items-center gap-4 mt-1 text-[11px] text-slate-500",
              children: [/*#__PURE__*/_jsxs("span", {
                children: ["Detector: ", /*#__PURE__*/_jsx("span", {
                  className: "text-slate-400 font-mono",
                  children: alert.detector
                })]
              }), /*#__PURE__*/_jsxs("span", {
                children: ["Entity: ", /*#__PURE__*/_jsx("span", {
                  className: "text-slate-400",
                  children: alert.entity
                })]
              })]
            })]
          }, alert.id))
        })]
      })
    }), /*#__PURE__*/_jsx(AIDetectionSummary, {
      summary: aiSummary
    })]
  });
}
function AIDetectionSummary({
  summary
}) {
  if (!summary) {
    return /*#__PURE__*/_jsx("div", {
      className: "rounded-xl border border-white/10 bg-slate-900/60 p-5 text-sm text-slate-500",
      children: "Loading detection summary\u2026"
    });
  }
  return /*#__PURE__*/_jsxs("div", {
    className: "rounded-xl border border-white/10 bg-slate-900/60 overflow-hidden",
    children: [/*#__PURE__*/_jsx("div", {
      className: "px-5 py-3 border-b border-white/10",
      children: /*#__PURE__*/_jsxs("h2", {
        className: "text-sm font-semibold text-white flex items-center gap-2",
        children: [/*#__PURE__*/_jsx("span", {
          className: "w-1 h-4 rounded-full bg-violet-500"
        }), "Detection Summary"]
      })
    }), /*#__PURE__*/_jsxs("div", {
      className: "p-5 space-y-4",
      children: [/*#__PURE__*/_jsxs(SummaryRow, {
        icon: /*#__PURE__*/_jsx(Cpu, {
          className: "w-4 h-4 text-emerald-400"
        }),
        label: "High-Confidence Rate",
        children: [/*#__PURE__*/_jsxs("div", {
          className: "text-2xl font-bold text-white tabular-nums",
          children: [summary.accuracy, "%"]
        }), /*#__PURE__*/_jsxs("div", {
          className: "flex items-center gap-1.5 mt-1",
          children: [/*#__PURE__*/_jsx("span", {
            className: "w-2 h-2 rounded-full bg-emerald-400"
          }), /*#__PURE__*/_jsx("span", {
            className: "text-xs text-emerald-400 font-medium",
            children: summary.accuracyLabel
          })]
        })]
      }), /*#__PURE__*/_jsx("div", {
        className: "border-t border-white/5"
      }), /*#__PURE__*/_jsx(SummaryRow, {
        icon: /*#__PURE__*/_jsx(Clock, {
          className: "w-4 h-4 text-sky-400"
        }),
        label: "Ingest Lag",
        children: /*#__PURE__*/_jsxs("div", {
          className: "text-2xl font-bold text-white tabular-nums",
          children: [summary.triageSec != null ? summary.triageSec : '—', summary.triageSec != null && /*#__PURE__*/_jsx("span", {
            className: "text-sm font-normal text-slate-400",
            children: " sec"
          })]
        })
      }), /*#__PURE__*/_jsx("div", {
        className: "border-t border-white/5"
      }), /*#__PURE__*/_jsx(SummaryRow, {
        icon: /*#__PURE__*/_jsx(Sparkles, {
          className: "w-4 h-4 text-violet-400"
        }),
        label: "Pipeline",
        children: /*#__PURE__*/_jsxs("div", {
          className: "flex items-center gap-1.5 mt-1",
          children: [/*#__PURE__*/_jsx("span", {
            className: "w-2 h-2 rounded-full bg-violet-400 animate-pulse"
          }), /*#__PURE__*/_jsx("span", {
            className: "text-sm text-violet-300 font-medium",
            children: summary.modelLabel
          })]
        })
      }), /*#__PURE__*/_jsx("div", {
        className: "border-t border-white/5"
      }), /*#__PURE__*/_jsx(SummaryRow, {
        icon: /*#__PURE__*/_jsx(Lightbulb, {
          className: "w-4 h-4 text-amber-400"
        }),
        label: "Key Takeaway",
        children: /*#__PURE__*/_jsx("p", {
          className: "text-xs text-slate-300 leading-relaxed mt-1",
          children: summary.takeaway
        })
      })]
    })]
  });
}
function SummaryRow({
  icon,
  label,
  children
}) {
  return /*#__PURE__*/_jsxs("div", {
    className: "flex items-start gap-3",
    children: [/*#__PURE__*/_jsx("div", {
      className: "mt-1",
      children: icon
    }), /*#__PURE__*/_jsxs("div", {
      className: "flex-1",
      children: [/*#__PURE__*/_jsx("div", {
        className: "text-[10px] font-bold tracking-widest text-slate-500 uppercase mb-1",
        children: label
      }), children]
    })]
  });
}