import { ArrowRight, ChevronRight } from 'lucide-react';
import { Donut, SeverityBars, LineChart } from './Charts';
import { severityConfig, SeverityBadge } from './ui';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
const cardClass = 'rounded-xl border border-white/10 bg-slate-900/60 p-5 hover:border-white/20 transition-colors';
const cardTitle = 'text-sm font-semibold text-white flex items-center gap-2 mb-4';
const barClass = 'w-1 h-4 rounded-full';
export function DetailPanels({
  data,
  onAlertClick,
  onUserClick,
  onHostClick,
  onIPClick,
  onTimeSliceClick,
  onSeverityClick,
  onPeerGroupClick,
  onMitreClick
}) {
  const {
    riskyUsers,
    riskyHosts,
    riskyIPs,
    mitreTechniques,
    mitreTactics,
    severityDistribution,
    alertTrendData,
    unusualActivityTimeline,
    rareEventTimeline,
    peerGroups,
    openIncidentPct,
    openIncidents,
    closedIncidents,
    outlierRate,
    highRiskOutliers,
    totalAlerts,
    alertTrendMax,
    bruteForceSamples,
    privilegeSamples,
    rangeLabel
  } = data;
  const hours = Array.from({
    length: 24
  }, (_, i) => `${String(i).padStart(2, '0')}:00`);
  return /*#__PURE__*/_jsxs("div", {
    className: "space-y-4",
    children: [/*#__PURE__*/_jsxs("div", {
      className: "flex items-center gap-2 mb-2",
      children: [/*#__PURE__*/_jsxs("h2", {
        className: "text-sm font-semibold text-white flex items-center gap-2",
        children: [/*#__PURE__*/_jsx("span", {
          className: "w-1 h-4 rounded-full bg-sky-500"
        }), "Detail Analytics"]
      }), /*#__PURE__*/_jsx("span", {
        className: "text-xs text-slate-500",
        children: "tbsiem-incidents-v8 \xB7 tbsiem-detections-v8 \xB7 tbsiem-entity-risk-v8"
      })]
    }), /*#__PURE__*/_jsxs("div", {
      className: "grid grid-cols-1 lg:grid-cols-2 gap-4",
      children: [/*#__PURE__*/_jsxs("button", {
        type: "button",
        onClick: () => onTimeSliceClick('Incident-grade alerts', {
          severity: 'high'
        }),
        className: `${cardClass} w-full text-left hover:border-amber-500/30 transition-colors`,
        children: [/*#__PURE__*/_jsxs("h3", {
          className: cardTitle,
          children: [/*#__PURE__*/_jsx("span", {
            className: `${barClass} bg-amber-500`
          }), "Open vs Closed Incidents"]
        }), /*#__PURE__*/_jsxs("div", {
          className: "flex items-center gap-6",
          children: [/*#__PURE__*/_jsx(Donut, {
            percentage: openIncidentPct,
            size: 120,
            strokeWidth: 10,
            color: "#f59e0b",
            label: `${openIncidentPct}%`,
            sublabel: "Open"
          }), /*#__PURE__*/_jsxs("div", {
            className: "space-y-2",
            children: [/*#__PURE__*/_jsxs("div", {
              className: "flex items-center gap-2",
              children: [/*#__PURE__*/_jsx("span", {
                className: "w-3 h-3 rounded-sm bg-amber-500"
              }), /*#__PURE__*/_jsxs("span", {
                className: "text-sm text-slate-300",
                children: ["Open: ", /*#__PURE__*/_jsx("strong", {
                  className: "text-white",
                  children: openIncidents
                })]
              })]
            }), /*#__PURE__*/_jsxs("div", {
              className: "flex items-center gap-2",
              children: [/*#__PURE__*/_jsx("span", {
                className: "w-3 h-3 rounded-sm bg-slate-600"
              }), /*#__PURE__*/_jsxs("span", {
                className: "text-sm text-slate-300",
                children: ["Closed: ", /*#__PURE__*/_jsx("strong", {
                  className: "text-white",
                  children: closedIncidents
                })]
              })]
            }), /*#__PURE__*/_jsxs("span", {
              className: "text-xs text-sky-400 flex items-center gap-1 mt-2",
              children: ["View high+ alerts ", /*#__PURE__*/_jsx(ArrowRight, {
                className: "w-3 h-3"
              })]
            })]
          })]
        })]
      }), /*#__PURE__*/_jsxs("button", {
        type: "button",
        onClick: () => onPeerGroupClick(peerGroups[0]?.id || ''),
        disabled: !peerGroups.length,
        className: `${cardClass} w-full text-left hover:border-violet-500/30 transition-colors disabled:opacity-50`,
        children: [/*#__PURE__*/_jsxs("h3", {
          className: cardTitle,
          children: [/*#__PURE__*/_jsx("span", {
            className: `${barClass} bg-violet-500`
          }), "Peer Group Outliers"]
        }), /*#__PURE__*/_jsxs("div", {
          className: "flex items-center gap-6",
          children: [/*#__PURE__*/_jsx(Donut, {
            percentage: outlierRate,
            size: 120,
            strokeWidth: 10,
            color: "#818cf8",
            label: `${outlierRate}%`,
            sublabel: "Outlier"
          }), /*#__PURE__*/_jsxs("div", {
            className: "space-y-2",
            children: [/*#__PURE__*/_jsxs("div", {
              className: "text-sm text-slate-300",
              children: ["Outlier Rate: ", /*#__PURE__*/_jsxs("strong", {
                className: "text-white",
                children: [outlierRate, "%"]
              })]
            }), /*#__PURE__*/_jsxs("div", {
              className: "text-sm text-slate-300",
              children: ["High Risk: ", /*#__PURE__*/_jsx("strong", {
                className: "text-white",
                children: highRiskOutliers
              })]
            }), /*#__PURE__*/_jsxs("div", {
              className: "text-sm text-slate-300",
              children: ["Peer Groups: ", /*#__PURE__*/_jsx("strong", {
                className: "text-white",
                children: peerGroups.length
              })]
            }), /*#__PURE__*/_jsxs("span", {
              className: "text-xs text-sky-400 flex items-center gap-1 mt-2",
              children: ["View peer groups ", /*#__PURE__*/_jsx(ArrowRight, {
                className: "w-3 h-3"
              })]
            })]
          })]
        })]
      })]
    }), /*#__PURE__*/_jsxs("div", {
      className: "grid grid-cols-1 lg:grid-cols-2 gap-4",
      children: [/*#__PURE__*/_jsxs("div", {
        className: cardClass,
        children: [/*#__PURE__*/_jsxs("h3", {
          className: cardTitle,
          children: [/*#__PURE__*/_jsx("span", {
            className: `${barClass} bg-red-500`
          }), "Alert Severity Distribution"]
        }), /*#__PURE__*/_jsx(SeverityBars, {
          data: [{
            label: 'Critical',
            count: severityDistribution.critical,
            color: '#ef4444',
            severity: 'critical'
          }, {
            label: 'High',
            count: severityDistribution.high,
            color: '#f59e0b',
            severity: 'high'
          }, {
            label: 'Medium',
            count: severityDistribution.medium,
            color: '#eab308',
            severity: 'medium'
          }, {
            label: 'Low',
            count: severityDistribution.low,
            color: '#3b82f6',
            severity: 'low'
          }],
          onBarClick: severity => onSeverityClick(severity)
        }), /*#__PURE__*/_jsxs("div", {
          className: "mt-4 text-xs text-slate-500",
          children: ["Total: ", /*#__PURE__*/_jsx("span", {
            className: "text-slate-300 font-semibold",
            children: severityDistribution.critical + severityDistribution.high + severityDistribution.medium + severityDistribution.low
          }), " alerts"]
        })]
      }), /*#__PURE__*/_jsxs("div", {
        className: cardClass,
        children: [/*#__PURE__*/_jsxs("h3", {
          className: cardTitle,
          children: [/*#__PURE__*/_jsx("span", {
            className: `${barClass} bg-orange-500`
          }), "Top Risky Users"]
        }), /*#__PURE__*/_jsxs("table", {
          className: "w-full text-xs",
          children: [/*#__PURE__*/_jsx("thead", {
            children: /*#__PURE__*/_jsxs("tr", {
              className: "text-slate-500 text-[10px] uppercase tracking-wide border-b border-white/5",
              children: [/*#__PURE__*/_jsx("th", {
                className: "text-left py-2 font-medium",
                children: "#"
              }), /*#__PURE__*/_jsx("th", {
                className: "text-left py-2 font-medium",
                children: "User"
              }), /*#__PURE__*/_jsx("th", {
                className: "text-right py-2 font-medium",
                children: "Score"
              }), /*#__PURE__*/_jsx("th", {
                className: "text-left py-2 font-medium pl-3",
                children: "Dept"
              }), /*#__PURE__*/_jsx("th", {
                className: "text-left py-2 font-medium",
                children: "Why"
              })]
            })
          }), /*#__PURE__*/_jsx("tbody", {
            children: riskyUsers.slice(0, 4).map((u, i) => /*#__PURE__*/_jsxs("tr", {
              onClick: () => onUserClick(u),
              className: "border-b border-white/5 hover:bg-white/5 cursor-pointer transition-colors group",
              children: [/*#__PURE__*/_jsx("td", {
                className: "py-2 text-slate-600 tabular-nums",
                children: i + 1
              }), /*#__PURE__*/_jsx("td", {
                className: "py-2 text-slate-200 font-medium group-hover:text-sky-400 transition-colors",
                children: u.name
              }), /*#__PURE__*/_jsx("td", {
                className: "py-2 text-right",
                children: /*#__PURE__*/_jsx("span", {
                  className: `font-bold tabular-nums ${u.score > 80 ? 'text-red-400' : u.score > 60 ? 'text-orange-400' : 'text-slate-400'}`,
                  children: u.score
                })
              }), /*#__PURE__*/_jsx("td", {
                className: "py-2 pl-3 text-slate-400",
                children: u.department
              }), /*#__PURE__*/_jsx("td", {
                className: "py-2 text-slate-500 text-[11px]",
                children: u.reason
              })]
            }, u.id))
          })]
        })]
      })]
    }), /*#__PURE__*/_jsxs("div", {
      className: "grid grid-cols-1 lg:grid-cols-2 gap-4",
      children: [/*#__PURE__*/_jsxs("div", {
        className: cardClass,
        children: [/*#__PURE__*/_jsxs("h3", {
          className: cardTitle,
          children: [/*#__PURE__*/_jsx("span", {
            className: `${barClass} bg-sky-500`
          }), "Top Risky Hosts"]
        }), /*#__PURE__*/_jsxs("table", {
          className: "w-full text-xs",
          children: [/*#__PURE__*/_jsx("thead", {
            children: /*#__PURE__*/_jsxs("tr", {
              className: "text-slate-500 text-[10px] uppercase tracking-wide border-b border-white/5",
              children: [/*#__PURE__*/_jsx("th", {
                className: "text-left py-2 font-medium",
                children: "Host"
              }), /*#__PURE__*/_jsx("th", {
                className: "text-left py-2 font-medium",
                children: "IP"
              }), /*#__PURE__*/_jsx("th", {
                className: "text-right py-2 font-medium",
                children: "Score"
              }), /*#__PURE__*/_jsx("th", {
                className: "text-left py-2 font-medium pl-3",
                children: "Signals"
              })]
            })
          }), /*#__PURE__*/_jsx("tbody", {
            children: riskyHosts.slice(0, 5).map(h => /*#__PURE__*/_jsxs("tr", {
              onClick: () => onHostClick(h),
              className: "border-b border-white/5 hover:bg-white/5 cursor-pointer transition-colors group",
              children: [/*#__PURE__*/_jsx("td", {
                className: "py-2 text-slate-200 font-medium group-hover:text-sky-400 transition-colors",
                children: h.hostname
              }), /*#__PURE__*/_jsx("td", {
                className: "py-2 text-slate-400 font-mono",
                children: h.ip
              }), /*#__PURE__*/_jsx("td", {
                className: "py-2 text-right",
                children: /*#__PURE__*/_jsx("span", {
                  className: `font-bold tabular-nums ${h.score > 80 ? 'text-red-400' : h.score > 70 ? 'text-orange-400' : 'text-slate-400'}`,
                  children: h.score
                })
              }), /*#__PURE__*/_jsx("td", {
                className: "py-2 pl-3 text-slate-500 text-[11px]",
                children: h.signals
              })]
            }, h.id))
          })]
        })]
      }), /*#__PURE__*/_jsxs("div", {
        className: cardClass,
        children: [/*#__PURE__*/_jsxs("h3", {
          className: cardTitle,
          children: [/*#__PURE__*/_jsx("span", {
            className: `${barClass} bg-rose-500`
          }), "Top Risky IPs"]
        }), /*#__PURE__*/_jsxs("table", {
          className: "w-full text-xs",
          children: [/*#__PURE__*/_jsx("thead", {
            children: /*#__PURE__*/_jsxs("tr", {
              className: "text-slate-500 text-[10px] uppercase tracking-wide border-b border-white/5",
              children: [/*#__PURE__*/_jsx("th", {
                className: "text-left py-2 font-medium",
                children: "Source IP"
              }), /*#__PURE__*/_jsx("th", {
                className: "text-left py-2 font-medium pl-3",
                children: "Country"
              }), /*#__PURE__*/_jsx("th", {
                className: "text-right py-2 font-medium",
                children: "Score"
              }), /*#__PURE__*/_jsx("th", {
                className: "text-left py-2 font-medium pl-3",
                children: "Attack Type"
              })]
            })
          }), /*#__PURE__*/_jsx("tbody", {
            children: riskyIPs.map(ip => /*#__PURE__*/_jsxs("tr", {
              onClick: () => onIPClick(ip),
              className: "border-b border-white/5 hover:bg-white/5 cursor-pointer transition-colors group",
              children: [/*#__PURE__*/_jsx("td", {
                className: "py-2 text-slate-200 font-mono group-hover:text-sky-400 transition-colors",
                children: ip.ip
              }), /*#__PURE__*/_jsx("td", {
                className: "py-2 pl-3 text-slate-400",
                children: ip.country
              }), /*#__PURE__*/_jsx("td", {
                className: "py-2 text-right",
                children: /*#__PURE__*/_jsx("span", {
                  className: `font-bold tabular-nums ${ip.score > 80 ? 'text-red-400' : 'text-orange-400'}`,
                  children: ip.score
                })
              }), /*#__PURE__*/_jsx("td", {
                className: "py-2 pl-3 text-slate-500 text-[11px]",
                children: ip.attackType
              })]
            }, ip.id))
          })]
        })]
      })]
    }), /*#__PURE__*/_jsxs("div", {
      className: cardClass,
      children: [/*#__PURE__*/_jsxs("div", {
        className: "flex items-center justify-between mb-4",
        children: [/*#__PURE__*/_jsxs("h3", {
          className: cardTitle,
          children: [/*#__PURE__*/_jsx("span", {
            className: `${barClass} bg-sky-500`
          }), "Security Alert Trend"]
        }), /*#__PURE__*/_jsxs("span", {
          className: "text-xs text-slate-500",
          children: [totalAlerts, " alerts \xB7 ", rangeLabel, " window"]
        })]
      }), /*#__PURE__*/_jsx("div", {
        onClick: () => onTimeSliceClick('Alert Trend'),
        className: "cursor-pointer",
        children: /*#__PURE__*/_jsx(LineChart, {
          data: alertTrendData,
          height: 220,
          color: "#38bdf8",
          labels: hours,
          yLabels: [0, Math.round(alertTrendMax * 0.25), Math.round(alertTrendMax * 0.5), Math.round(alertTrendMax * 0.75), alertTrendMax]
        })
      }), /*#__PURE__*/_jsx("div", {
        className: "flex justify-between mt-2 text-[10px] text-slate-600",
        children: hours.filter((_, i) => i % 3 === 0).map(h => /*#__PURE__*/_jsx("span", {
          children: h
        }, h))
      }), /*#__PURE__*/_jsx("div", {
        className: "text-center text-[10px] text-slate-600 mt-1",
        children: "Time IST"
      })]
    }), /*#__PURE__*/_jsxs("div", {
      className: "grid grid-cols-1 lg:grid-cols-2 gap-4",
      children: [/*#__PURE__*/_jsxs("div", {
        className: cardClass,
        children: [/*#__PURE__*/_jsxs("h3", {
          className: cardTitle,
          children: [/*#__PURE__*/_jsx("span", {
            className: `${barClass} bg-red-500`
          }), "MITRE ATT&CK Techniques"]
        }), /*#__PURE__*/_jsx("div", {
          className: "space-y-2",
          children: mitreTechniques.map(t => /*#__PURE__*/_jsxs("button", {
            onClick: () => onMitreClick(t.techniqueId),
            className: "w-full flex items-center justify-between px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors group",
            children: [/*#__PURE__*/_jsxs("div", {
              className: "flex items-center gap-3",
              children: [/*#__PURE__*/_jsx("span", {
                className: "text-xs font-mono text-sky-400 font-bold",
                children: t.techniqueId
              }), /*#__PURE__*/_jsx("span", {
                className: "text-sm text-slate-200",
                children: t.name
              })]
            }), /*#__PURE__*/_jsxs("div", {
              className: "flex items-center gap-2",
              children: [/*#__PURE__*/_jsx("span", {
                className: "text-sm font-bold text-white tabular-nums",
                children: t.count
              }), /*#__PURE__*/_jsx(ChevronRight, {
                className: "w-4 h-4 text-slate-600 group-hover:text-sky-400 transition-colors"
              })]
            })]
          }, t.id))
        })]
      }), /*#__PURE__*/_jsxs("div", {
        className: cardClass,
        children: [/*#__PURE__*/_jsxs("h3", {
          className: cardTitle,
          children: [/*#__PURE__*/_jsx("span", {
            className: `${barClass} bg-orange-500`
          }), "Top MITRE Tactics"]
        }), /*#__PURE__*/_jsx("div", {
          className: "space-y-3",
          children: mitreTactics.map(t => {
            const max = Math.max(...mitreTactics.map(x => x.count));
            return /*#__PURE__*/_jsxs("button", {
              onClick: () => onMitreClick(t.name),
              className: "w-full text-left group",
              children: [/*#__PURE__*/_jsxs("div", {
                className: "flex items-center justify-between mb-1",
                children: [/*#__PURE__*/_jsx("span", {
                  className: "text-sm text-slate-200 group-hover:text-sky-400 transition-colors",
                  children: t.name
                }), /*#__PURE__*/_jsxs("span", {
                  className: "text-xs text-slate-500 tabular-nums",
                  children: [t.count, " \xB7 ", t.techniqueCount, " tech"]
                })]
              }), /*#__PURE__*/_jsx("div", {
                className: "h-2 bg-white/5 rounded-full overflow-hidden",
                children: /*#__PURE__*/_jsx("div", {
                  className: "h-full rounded-full bg-gradient-to-r from-orange-500/60 to-red-500/60 transition-all duration-700",
                  style: {
                    width: `${t.count / max * 100}%`
                  }
                })
              })]
            }, t.id);
          })
        })]
      })]
    }), /*#__PURE__*/_jsxs("div", {
      className: "grid grid-cols-1 lg:grid-cols-2 gap-4",
      children: [/*#__PURE__*/_jsxs("div", {
        className: cardClass,
        children: [/*#__PURE__*/_jsxs("h3", {
          className: cardTitle,
          children: [/*#__PURE__*/_jsx("span", {
            className: `${barClass} bg-violet-500`
          }), "Unusual User Activities"]
        }), /*#__PURE__*/_jsxs("div", {
          className: "relative",
          children: [/*#__PURE__*/_jsx("div", {
            className: "absolute left-[60px] top-0 bottom-0 w-px bg-white/10"
          }), /*#__PURE__*/_jsxs("div", {
            className: "space-y-3",
            children: [unusualActivityTimeline.length === 0 && /*#__PURE__*/_jsx("p", {
              className: "text-xs text-slate-500 px-3",
              children: "No unusual activity in window."
            }), unusualActivityTimeline.map((event, i) => /*#__PURE__*/_jsxs("button", {
              onClick: () => event.alertId && onAlertClick({
                id: event.alertId
              }),
              disabled: !event.alertId,
              className: "w-full flex items-start gap-3 group text-left",
              children: [/*#__PURE__*/_jsx("span", {
                className: "text-[10px] text-slate-600 tabular-nums w-12 shrink-0 mt-0.5",
                children: event.time
              }), /*#__PURE__*/_jsx("span", {
                className: `w-2 h-2 rounded-full mt-1.5 shrink-0 ${severityConfig[event.severity].dot}`
              }), /*#__PURE__*/_jsxs("div", {
                className: "flex-1 min-w-0",
                children: [/*#__PURE__*/_jsx("div", {
                  className: "flex items-center gap-2",
                  children: /*#__PURE__*/_jsx("span", {
                    className: `text-[8px] font-bold uppercase ${severityConfig[event.severity].color}`,
                    children: event.type
                  })
                }), /*#__PURE__*/_jsx("p", {
                  className: "text-xs text-slate-300 group-hover:text-sky-400 transition-colors truncate",
                  children: event.description
                })]
              })]
            }, event.alertId || i))]
          })]
        })]
      }), /*#__PURE__*/_jsxs("div", {
        className: cardClass,
        children: [/*#__PURE__*/_jsxs("h3", {
          className: cardTitle,
          children: [/*#__PURE__*/_jsx("span", {
            className: `${barClass} bg-rose-500`
          }), "High-Risk Rare Events"]
        }), /*#__PURE__*/_jsxs("div", {
          className: "relative",
          children: [/*#__PURE__*/_jsx("div", {
            className: "absolute left-[60px] top-0 bottom-0 w-px bg-white/10"
          }), /*#__PURE__*/_jsxs("div", {
            className: "space-y-3",
            children: [rareEventTimeline.length === 0 && /*#__PURE__*/_jsx("p", {
              className: "text-xs text-slate-500 px-3",
              children: "No rare events in window."
            }), rareEventTimeline.map((event, i) => /*#__PURE__*/_jsxs("button", {
              onClick: () => event.alertId && onAlertClick({
                id: event.alertId
              }),
              disabled: !event.alertId,
              className: "w-full flex items-start gap-3 group text-left",
              children: [/*#__PURE__*/_jsx("span", {
                className: "text-[10px] text-slate-600 tabular-nums w-12 shrink-0 mt-0.5",
                children: event.time
              }), /*#__PURE__*/_jsx("span", {
                className: `w-2 h-2 rounded-full mt-1.5 shrink-0 ${severityConfig[event.severity].dot}`
              }), /*#__PURE__*/_jsxs("div", {
                className: "flex-1 min-w-0",
                children: [/*#__PURE__*/_jsx(SeverityBadge, {
                  severity: event.severity,
                  size: "xs"
                }), /*#__PURE__*/_jsx("p", {
                  className: "text-xs text-slate-300 group-hover:text-sky-400 transition-colors mt-1",
                  children: event.description
                })]
              })]
            }, event.alertId || i))]
          })]
        })]
      })]
    }), /*#__PURE__*/_jsx("div", {
      children: /*#__PURE__*/_jsxs("div", {
        className: cardClass,
        children: [/*#__PURE__*/_jsxs("h3", {
          className: cardTitle,
          children: [/*#__PURE__*/_jsx("span", {
            className: `${barClass} bg-violet-500`
          }), "Peer Groups"]
        }), /*#__PURE__*/_jsx("div", {
          className: "space-y-2",
          children: peerGroups.map(pg => /*#__PURE__*/_jsxs("button", {
            onClick: () => onPeerGroupClick(pg.id),
            className: "w-full flex items-center justify-between px-3 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 transition-colors group",
            children: [/*#__PURE__*/_jsxs("div", {
              className: "flex items-center gap-3",
              children: [/*#__PURE__*/_jsx("span", {
                className: "text-sm font-medium text-slate-200 group-hover:text-sky-400 transition-colors",
                children: pg.name
              }), pg.adSync ? /*#__PURE__*/_jsx("span", {
                className: "text-[8px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-medium",
                children: "AD Sync"
              }) : /*#__PURE__*/_jsx("span", {
                className: "text-[8px] px-1.5 py-0.5 rounded bg-slate-500/15 text-slate-400 font-medium",
                children: "No Sync"
              })]
            }), /*#__PURE__*/_jsxs("div", {
              className: "flex items-center gap-4 text-xs",
              children: [/*#__PURE__*/_jsxs("span", {
                className: "text-slate-400",
                children: [pg.members, " ", /*#__PURE__*/_jsx("span", {
                  className: "text-slate-600",
                  children: "members"
                })]
              }), /*#__PURE__*/_jsxs("span", {
                className: "text-slate-400",
                children: [pg.outliers, " ", /*#__PURE__*/_jsx("span", {
                  className: "text-slate-600",
                  children: "outliers"
                })]
              }), /*#__PURE__*/_jsx("span", {
                className: `font-bold tabular-nums ${pg.riskScore > 75 ? 'text-red-400' : 'text-orange-400'}`,
                children: pg.riskScore
              })]
            })]
          }, pg.id))
        })]
      })
    }), /*#__PURE__*/_jsxs("div", {
      className: "grid grid-cols-1 lg:grid-cols-2 gap-4",
      children: [/*#__PURE__*/_jsxs("div", {
        className: cardClass,
        children: [/*#__PURE__*/_jsxs("h3", {
          className: cardTitle,
          children: [/*#__PURE__*/_jsx("span", {
            className: `${barClass} bg-red-500`
          }), "Brute-Force Attacks", /*#__PURE__*/_jsx("span", {
            className: "text-[10px] font-mono text-slate-500 ml-2",
            children: "behavior_login_failure_ratio"
          })]
        }), /*#__PURE__*/_jsx("div", {
          className: "space-y-2",
          children: bruteForceSamples.length === 0 ? /*#__PURE__*/_jsx("p", {
            className: "text-xs text-slate-500",
            children: "No brute-force detections in window."
          }) : bruteForceSamples.map(s => /*#__PURE__*/_jsxs("button", {
            onClick: () => onAlertClick({
              id: s.id
            }),
            className: "w-full flex items-center justify-between px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors group",
            children: [/*#__PURE__*/_jsxs("div", {
              className: "flex items-center gap-3 min-w-0",
              children: [/*#__PURE__*/_jsx(SeverityBadge, {
                severity: s.severity,
                size: "xs"
              }), /*#__PURE__*/_jsx("span", {
                className: "text-xs text-slate-300 group-hover:text-sky-400 transition-colors truncate",
                children: s.entity
              })]
            }), /*#__PURE__*/_jsx("div", {
              className: "flex items-center gap-3 text-[11px] text-slate-500 shrink-0",
              children: /*#__PURE__*/_jsx("span", {
                className: "tabular-nums",
                children: s.time
              })
            })]
          }, s.id))
        })]
      }), /*#__PURE__*/_jsxs("div", {
        className: cardClass,
        children: [/*#__PURE__*/_jsxs("h3", {
          className: cardTitle,
          children: [/*#__PURE__*/_jsx("span", {
            className: `${barClass} bg-orange-500`
          }), "Privilege Escalation", /*#__PURE__*/_jsx("span", {
            className: "text-[10px] font-mono text-slate-500 ml-2",
            children: "behavior_privilege_abuse"
          })]
        }), /*#__PURE__*/_jsx("div", {
          className: "space-y-2",
          children: privilegeSamples.length === 0 ? /*#__PURE__*/_jsx("p", {
            className: "text-xs text-slate-500",
            children: "No privilege-abuse detections in window."
          }) : privilegeSamples.map(s => /*#__PURE__*/_jsxs("button", {
            onClick: () => onAlertClick({
              id: s.id
            }),
            className: "w-full flex items-center justify-between px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors group",
            children: [/*#__PURE__*/_jsxs("div", {
              className: "flex items-center gap-3 min-w-0",
              children: [/*#__PURE__*/_jsx(SeverityBadge, {
                severity: s.severity,
                size: "xs"
              }), /*#__PURE__*/_jsx("span", {
                className: "text-xs text-slate-300 group-hover:text-sky-400 transition-colors truncate",
                children: s.detail
              })]
            }), /*#__PURE__*/_jsx("div", {
              className: "flex items-center gap-3 text-[11px] text-slate-500 shrink-0",
              children: /*#__PURE__*/_jsx("span", {
                className: "tabular-nums",
                children: s.time
              })
            })]
          }, s.id))
        })]
      })]
    })]
  });
}