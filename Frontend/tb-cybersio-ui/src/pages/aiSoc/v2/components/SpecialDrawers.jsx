import { useEffect, useState } from 'react';
import { X, ArrowRight, ChevronDown, ChevronRight } from 'lucide-react';
import { api } from '../api';
import { formatClock } from './ui';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
function levelStyle(level) {
  const l = level.toLowerCase();
  if (l === 'critical') return 'text-red-300 bg-red-500/10 border-red-500/30';
  if (l === 'high') return 'text-orange-300 bg-orange-500/10 border-orange-500/30';
  if (l === 'medium') return 'text-amber-300 bg-amber-500/10 border-amber-500/30';
  return 'text-slate-300 bg-slate-500/10 border-slate-500/30';
}
function fmtNum(value) {
  if (value == null || !Number.isFinite(value)) return '—';
  if (Math.abs(value) >= 1000) return Math.round(value).toLocaleString();
  return String(Math.round(value * 10) / 10);
}
function groupDepartment(group) {
  if (group.type === 'department') return group.label;
  return '—';
}
export function BaselineDrawer({
  open,
  onClose,
  entity,
  onViewRelated
}) {
  if (!open) return null;
  return /*#__PURE__*/_jsxs(_Fragment, {
    children: [/*#__PURE__*/_jsx("div", {
      className: "fixed inset-0 bg-black/50 backdrop-blur-sm z-50",
      onClick: onClose
    }), /*#__PURE__*/_jsxs("div", {
      className: "fixed right-0 top-0 bottom-0 w-full max-w-md bg-slate-950 border-l border-white/10 z-50 overflow-y-auto shadow-2xl",
      children: [/*#__PURE__*/_jsxs("div", {
        className: "sticky top-0 bg-slate-950/95 backdrop-blur-md border-b border-white/10 px-5 py-3 z-10",
        children: [/*#__PURE__*/_jsxs("div", {
          className: "flex items-center justify-between",
          children: [/*#__PURE__*/_jsx("h2", {
            className: "text-sm font-semibold text-white",
            children: "Entity Baseline"
          }), /*#__PURE__*/_jsx("button", {
            onClick: onClose,
            className: "p-1 rounded-md hover:bg-white/10 transition-colors",
            children: /*#__PURE__*/_jsx(X, {
              className: "w-4 h-4 text-slate-400"
            })
          })]
        }), /*#__PURE__*/_jsxs("p", {
          className: "text-xs text-slate-500 mt-1",
          children: ["Entity: ", /*#__PURE__*/_jsx("span", {
            className: "text-slate-300 font-medium",
            children: entity
          })]
        })]
      }), /*#__PURE__*/_jsxs("div", {
        className: "p-5 space-y-5",
        children: [/*#__PURE__*/_jsx("p", {
          className: "text-xs text-slate-400",
          children: "Open baseline detail from the baselines API for full historical behavior. Showing entity context only."
        }), /*#__PURE__*/_jsxs("button", {
          onClick: onViewRelated,
          className: "w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-sky-500/10 text-sky-400 border border-sky-500/20 hover:bg-sky-500/20 transition-colors",
          children: ["View Related Alerts", /*#__PURE__*/_jsx(ArrowRight, {
            className: "w-4 h-4"
          })]
        })]
      })]
    })]
  });
}
function memberToUser(m, group) {
  const dept = groupDepartment(group);
  const topDev = m.deviations?.[0];
  const reason = topDev ? `${topDev.detector} (z=${topDev.z})` : (m.detectors || []).join(', ') || group.why || '';
  return {
    id: m.name,
    name: m.name,
    score: Math.round(m.score),
    department: dept !== '—' ? dept : 'Unknown',
    reason,
    status: m.isOutlier ? 'outlier' : 'normal',
    loginFailures: 0,
    privilegeEvents: m.detections || 0,
    rareEvents: 0
  };
}
function MemberRow({
  member,
  group,
  expanded,
  onToggle,
  onOpen
}) {
  const dept = groupDepartment(group);
  return /*#__PURE__*/_jsxs("div", {
    className: `rounded-lg border ${member.isOutlier ? 'border-orange-500/30 bg-orange-500/5' : expanded ? 'border-sky-500/30 bg-sky-500/5' : 'border-white/5 bg-white/5'}`,
    children: [/*#__PURE__*/_jsxs("button", {
      type: "button",
      onClick: onToggle,
      className: "w-full px-3 py-2.5 text-left hover:bg-white/5 rounded-lg transition-colors",
      children: [/*#__PURE__*/_jsxs("div", {
        className: "flex items-center justify-between gap-2",
        children: [/*#__PURE__*/_jsxs("div", {
          className: "flex items-center gap-2 min-w-0",
          children: [expanded ? /*#__PURE__*/_jsx(ChevronDown, {
            className: "w-3.5 h-3.5 text-slate-500 shrink-0"
          }) : /*#__PURE__*/_jsx(ChevronRight, {
            className: "w-3.5 h-3.5 text-slate-500 shrink-0"
          }), /*#__PURE__*/_jsx("span", {
            className: "text-xs text-slate-200 truncate",
            children: member.name
          })]
        }), /*#__PURE__*/_jsxs("div", {
          className: "flex items-center gap-2 shrink-0",
          children: [/*#__PURE__*/_jsx("span", {
            className: `text-sm font-bold tabular-nums ${member.score > 80 ? 'text-red-400' : member.score > 60 ? 'text-orange-400' : 'text-slate-400'}`,
            children: Math.round(member.score)
          }), member.isOutlier ? /*#__PURE__*/_jsx("span", {
            className: "text-[10px] font-medium text-orange-400",
            children: "Outlier"
          }) : /*#__PURE__*/_jsx("span", {
            className: "text-[10px] font-medium text-slate-500",
            children: "Normal"
          })]
        })]
      }), /*#__PURE__*/_jsx("p", {
        className: "text-[10px] text-slate-500 mt-1 pl-5 truncate",
        children: [dept !== '—' ? dept : null, member.level, member.detections ? `${member.detections} signals` : null, (member.detectors || []).slice(0, 2).join(', ')].filter(Boolean).join(' · ')
      })]
    }), expanded && /*#__PURE__*/_jsxs("div", {
      className: "px-3 pb-3 pt-1 border-t border-white/5 space-y-3",
      children: [/*#__PURE__*/_jsxs("div", {
        className: "grid grid-cols-2 gap-2 text-[11px]",
        children: [dept !== '—' && /*#__PURE__*/_jsxs("div", {
          children: [/*#__PURE__*/_jsx("span", {
            className: "text-slate-500",
            children: "Department"
          }), /*#__PURE__*/_jsx("div", {
            className: "text-slate-200",
            children: dept
          })]
        }), /*#__PURE__*/_jsxs("div", {
          children: [/*#__PURE__*/_jsx("span", {
            className: "text-slate-500",
            children: "Risk level"
          }), /*#__PURE__*/_jsx("div", {
            className: "text-slate-200 capitalize",
            children: member.level || '—'
          })]
        }), /*#__PURE__*/_jsxs("div", {
          children: [/*#__PURE__*/_jsx("span", {
            className: "text-slate-500",
            children: "Peer signals"
          }), /*#__PURE__*/_jsx("div", {
            className: "text-slate-200 tabular-nums",
            children: member.detections || 0
          })]
        }), /*#__PURE__*/_jsxs("div", {
          children: [/*#__PURE__*/_jsx("span", {
            className: "text-slate-500",
            children: "Score source"
          }), /*#__PURE__*/_jsx("div", {
            className: "text-slate-200",
            children: member.scoreSource?.replace(/_/g, ' ') || '—'
          })]
        })]
      }), member.compare && /*#__PURE__*/_jsxs("div", {
        className: "grid grid-cols-2 gap-2 text-[11px] rounded-md bg-black/20 p-2",
        children: [/*#__PURE__*/_jsxs("div", {
          children: [/*#__PURE__*/_jsx("span", {
            className: "text-slate-500",
            children: "Typical activity hour"
          }), /*#__PURE__*/_jsxs("div", {
            className: "text-slate-200",
            children: [fmtNum(member.compare.avgHour), " vs peer ", fmtNum(member.compare.peerAvgHour)]
          })]
        }), /*#__PURE__*/_jsxs("div", {
          children: [/*#__PURE__*/_jsx("span", {
            className: "text-slate-500",
            children: "After-hours events"
          }), /*#__PURE__*/_jsxs("div", {
            className: "text-slate-200",
            children: [fmtNum(member.compare.afterHours), " vs peer ", fmtNum(member.compare.peerAfterHours)]
          })]
        })]
      }), member.deviations?.length ? /*#__PURE__*/_jsxs("div", {
        children: [/*#__PURE__*/_jsx("div", {
          className: "text-[10px] text-slate-500 uppercase mb-1",
          children: "Deviations vs peers"
        }), /*#__PURE__*/_jsx("div", {
          className: "space-y-1",
          children: member.deviations.map(d => /*#__PURE__*/_jsxs("div", {
            className: "text-[11px] flex justify-between gap-2",
            children: [/*#__PURE__*/_jsx("span", {
              className: "text-slate-400",
              children: d.detector
            }), /*#__PURE__*/_jsxs("span", {
              className: "font-mono text-amber-400 shrink-0",
              children: ["z=", d.z]
            })]
          }, `${d.field}-${d.detector}`))
        })]
      }) : null, /*#__PURE__*/_jsxs("button", {
        type: "button",
        onClick: onOpen,
        className: "text-[11px] text-sky-400 hover:text-sky-300 flex items-center gap-1",
        children: ["Open user investigation", /*#__PURE__*/_jsx(ArrowRight, {
          className: "w-3 h-3"
        })]
      })]
    })]
  });
}
export function PeerGroupDrawer({
  open,
  onClose,
  groupId,
  range,
  onMemberClick
}) {
  const [group, setGroup] = useState(null);
  const [error, setError] = useState(null);
  const [expandedMember, setExpandedMember] = useState(null);
  useEffect(() => {
    if (!open || !groupId) return;
    setGroup(null);
    setError(null);
    setExpandedMember(null);
    api.peerGroup(groupId, range).then(setGroup).catch(e => setError(e instanceof Error ? e.message : 'Load failed'));
  }, [open, groupId, range]);
  if (!open) return null;
  const dept = group ? groupDepartment(group) : '—';
  const peakTrend = Math.max(...(group?.trend || []).map(t => t.score), 1);
  const outlierMembers = (group?.members || []).filter(m => m.isOutlier);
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
          children: [/*#__PURE__*/_jsxs("div", {
            children: [/*#__PURE__*/_jsx("h2", {
              className: "text-sm font-semibold text-white",
              children: "Peer Group"
            }), group && /*#__PURE__*/_jsx("p", {
              className: "text-[10px] text-slate-500 mt-0.5",
              children: group.typeLabel || group.type
            })]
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
        children: [error && /*#__PURE__*/_jsx("p", {
          className: "text-xs text-red-400",
          children: error
        }), !group && !error && /*#__PURE__*/_jsx("p", {
          className: "text-xs text-slate-500",
          children: "Loading peer group\u2026"
        }), group && /*#__PURE__*/_jsxs(_Fragment, {
          children: [/*#__PURE__*/_jsxs("div", {
            className: "rounded-lg border border-white/10 bg-slate-900/60 p-4 space-y-3",
            children: [/*#__PURE__*/_jsxs("div", {
              className: "flex items-start justify-between gap-2",
              children: [/*#__PURE__*/_jsx("h3", {
                className: "text-base font-bold text-white",
                children: group.label
              }), /*#__PURE__*/_jsx("span", {
                className: `text-[10px] px-2 py-0.5 rounded border font-medium capitalize ${levelStyle(group.level)}`,
                children: group.level
              })]
            }), /*#__PURE__*/_jsxs("div", {
              className: "grid grid-cols-2 gap-x-4 gap-y-2 text-xs",
              children: [dept !== '—' && /*#__PURE__*/_jsxs("div", {
                className: "col-span-2",
                children: [/*#__PURE__*/_jsx("span", {
                  className: "text-slate-500",
                  children: "Department: "
                }), /*#__PURE__*/_jsx("span", {
                  className: "text-slate-200 font-medium",
                  children: dept
                })]
              }), /*#__PURE__*/_jsxs("div", {
                children: [/*#__PURE__*/_jsx("span", {
                  className: "text-slate-500",
                  children: "Group type: "
                }), /*#__PURE__*/_jsx("span", {
                  className: "text-slate-200",
                  children: group.typeLabel || group.type
                })]
              }), /*#__PURE__*/_jsxs("div", {
                children: [/*#__PURE__*/_jsx("span", {
                  className: "text-slate-500",
                  children: "Training window: "
                }), /*#__PURE__*/_jsx("span", {
                  className: "text-slate-200",
                  children: group.trainingWindowDays ? `${group.trainingWindowDays}d` : '—'
                })]
              }), group.updatedAt && /*#__PURE__*/_jsxs("div", {
                className: "col-span-2",
                children: [/*#__PURE__*/_jsx("span", {
                  className: "text-slate-500",
                  children: "Last updated: "
                }), /*#__PURE__*/_jsx("span", {
                  className: "text-slate-200",
                  children: formatClock(new Date(group.updatedAt))
                })]
              })]
            }), /*#__PURE__*/_jsxs("div", {
              className: "grid grid-cols-3 gap-3 text-center pt-2 border-t border-white/5",
              children: [/*#__PURE__*/_jsxs("div", {
                children: [/*#__PURE__*/_jsx("div", {
                  className: "text-xl font-bold text-white tabular-nums",
                  children: group.memberCount
                }), /*#__PURE__*/_jsx("div", {
                  className: "text-[10px] text-slate-500 uppercase",
                  children: "Members"
                })]
              }), /*#__PURE__*/_jsxs("div", {
                children: [/*#__PURE__*/_jsx("div", {
                  className: "text-xl font-bold text-orange-400 tabular-nums",
                  children: group.outlierCount
                }), /*#__PURE__*/_jsx("div", {
                  className: "text-[10px] text-slate-500 uppercase",
                  children: "Outliers"
                })]
              }), /*#__PURE__*/_jsxs("div", {
                children: [/*#__PURE__*/_jsx("div", {
                  className: "text-xl font-bold text-red-400 tabular-nums",
                  children: Math.round(group.score)
                }), /*#__PURE__*/_jsx("div", {
                  className: "text-[10px] text-slate-500 uppercase",
                  children: "Risk Score"
                })]
              })]
            }), /*#__PURE__*/_jsxs("div", {
              className: "flex flex-wrap gap-1.5 text-[10px]",
              children: [group.maxZ != null && group.maxZ > 0 && /*#__PURE__*/_jsxs("span", {
                className: "px-2 py-0.5 rounded bg-white/5 text-slate-400 border border-white/10",
                children: ["max z ", group.maxZ]
              }), group.drift != null && group.drift !== 0 && /*#__PURE__*/_jsxs("span", {
                className: "px-2 py-0.5 rounded bg-white/5 text-slate-400 border border-white/10",
                children: ["drift ", group.drift > 0 ? '+' : '', group.drift]
              }), group.range && /*#__PURE__*/_jsxs("span", {
                className: "px-2 py-0.5 rounded bg-white/5 text-slate-400 border border-white/10",
                children: ["window ", group.range]
              })]
            })]
          }), group.explanation?.length ? /*#__PURE__*/_jsxs("div", {
            className: "rounded-lg border border-sky-500/20 bg-sky-500/5 p-4",
            children: [/*#__PURE__*/_jsx("div", {
              className: "text-[10px] font-bold tracking-widest text-sky-400 uppercase mb-2",
              children: "Why this score"
            }), /*#__PURE__*/_jsx("ul", {
              className: "space-y-1.5",
              children: group.explanation.map(line => /*#__PURE__*/_jsx("li", {
                className: "text-xs text-slate-300 leading-relaxed",
                children: line
              }, line.slice(0, 48)))
            })]
          }) : group.why ? /*#__PURE__*/_jsx("p", {
            className: "text-xs text-slate-400",
            children: group.why
          }) : null, /*#__PURE__*/_jsxs("div", {
            children: [/*#__PURE__*/_jsx("div", {
              className: "text-[10px] font-bold tracking-widest text-slate-500 uppercase mb-3",
              children: "Members"
            }), /*#__PURE__*/_jsx("div", {
              className: "space-y-1.5",
              children: (group.members || []).map(m => /*#__PURE__*/_jsx(MemberRow, {
                member: m,
                group: group,
                expanded: expandedMember === m.name,
                onToggle: () => setExpandedMember(expandedMember === m.name ? null : m.name),
                onOpen: () => onMemberClick(memberToUser(m, group))
              }, m.name))
            })]
          }), outlierMembers.some(m => m.deviations?.length) ? /*#__PURE__*/_jsxs("div", {
            children: [/*#__PURE__*/_jsx("div", {
              className: "text-[10px] font-bold tracking-widest text-slate-500 uppercase mb-3",
              children: "Outlier Deviations"
            }), /*#__PURE__*/_jsx("div", {
              className: "rounded-lg border border-white/10 bg-slate-900/60 p-4 space-y-3",
              children: outlierMembers.map(m => /*#__PURE__*/_jsxs("div", {
                children: [/*#__PURE__*/_jsx("div", {
                  className: "text-xs font-medium text-orange-300 mb-1",
                  children: m.name
                }), /*#__PURE__*/_jsx("div", {
                  className: "space-y-1",
                  children: (m.deviations || []).slice(0, 4).map(d => /*#__PURE__*/_jsxs("div", {
                    className: "text-[11px] text-slate-300 flex justify-between gap-2",
                    children: [/*#__PURE__*/_jsx("span", {
                      className: "text-slate-400",
                      children: d.detector
                    }), /*#__PURE__*/_jsxs("span", {
                      className: "font-mono text-amber-400 shrink-0",
                      children: ["z=", d.z]
                    })]
                  }, `${m.name}-${d.field}`))
                })]
              }, m.name))
            })]
          }) : null, group.benchmarks?.length ? /*#__PURE__*/_jsxs("div", {
            children: [/*#__PURE__*/_jsx("div", {
              className: "text-[10px] font-bold tracking-widest text-slate-500 uppercase mb-3",
              children: "Peer Benchmarks"
            }), /*#__PURE__*/_jsxs("div", {
              className: "rounded-lg border border-white/10 bg-slate-900/60 p-4",
              children: [/*#__PURE__*/_jsxs("div", {
                className: "grid grid-cols-4 gap-2 text-[10px] uppercase text-slate-500 mb-2",
                children: [/*#__PURE__*/_jsx("span", {
                  children: "Metric"
                }), /*#__PURE__*/_jsx("span", {
                  className: "text-right",
                  children: "Median"
                }), /*#__PURE__*/_jsx("span", {
                  className: "text-right",
                  children: "Mean"
                }), /*#__PURE__*/_jsx("span", {
                  className: "text-right",
                  children: "P95"
                })]
              }), /*#__PURE__*/_jsx("div", {
                className: "space-y-1",
                children: group.benchmarks.map(b => /*#__PURE__*/_jsxs("div", {
                  className: "grid grid-cols-4 gap-2 text-xs",
                  children: [/*#__PURE__*/_jsx("span", {
                    className: "text-slate-300 truncate",
                    children: b.label
                  }), /*#__PURE__*/_jsx("span", {
                    className: "text-slate-200 font-mono tabular-nums text-right",
                    children: fmtNum(b.median)
                  }), /*#__PURE__*/_jsx("span", {
                    className: "text-slate-400 font-mono tabular-nums text-right",
                    children: fmtNum(b.mean)
                  }), /*#__PURE__*/_jsx("span", {
                    className: "text-slate-400 font-mono tabular-nums text-right",
                    children: fmtNum(b.p95)
                  })]
                }, b.key))
              })]
            })]
          }) : null, (group.trend?.length || 0) > 1 && /*#__PURE__*/_jsxs("div", {
            children: [/*#__PURE__*/_jsx("div", {
              className: "text-[10px] font-bold tracking-widest text-slate-500 uppercase mb-3",
              children: "Risk Trend"
            }), /*#__PURE__*/_jsx("div", {
              className: "rounded-lg border border-white/10 bg-slate-900/60 p-4",
              children: /*#__PURE__*/_jsx("div", {
                className: "flex items-end gap-0.5 h-14",
                children: group.trend.map(point => /*#__PURE__*/_jsx("div", {
                  title: `score ${point.score} · ${point.outliers} outliers`,
                  className: "flex-1 rounded-t-sm bg-sky-500/60 min-h-[2px]",
                  style: {
                    height: `${point.score / peakTrend * 100}%`
                  }
                }, point.time))
              })
            })]
          }), group.workflow?.steps?.length ? /*#__PURE__*/_jsxs("div", {
            className: "rounded-lg border border-violet-500/20 bg-violet-500/5 p-4",
            children: [/*#__PURE__*/_jsx("div", {
              className: "text-[10px] font-bold tracking-widest text-violet-300 uppercase mb-2",
              children: "How to investigate"
            }), /*#__PURE__*/_jsx("ol", {
              className: "space-y-1 list-decimal list-inside",
              children: group.workflow.steps.map(step => /*#__PURE__*/_jsx("li", {
                className: "text-xs text-slate-300 leading-relaxed",
                children: step
              }, step.slice(0, 48)))
            })]
          }) : null]
        })]
      })]
    })]
  });
}

export function RiskyEntitiesDrawer({
  open,
  onClose,
  title,
  subtitle,
  users,
  totalCount,
  onUserClick,
  entityNoun = "users",
  emptyLabel = "No entities in this window",
  sourceHint,
}) {
  if (!open) return null;
  const list = users || [];
  const total = totalCount ?? list.length;
  return /*#__PURE__*/_jsxs(_Fragment, {
    children: [/*#__PURE__*/_jsx("div", {
      className: "fixed inset-0 bg-black/50 backdrop-blur-sm z-50",
      onClick: onClose
    }), /*#__PURE__*/_jsxs("div", {
      className: "fixed right-0 top-0 bottom-0 w-full max-w-lg bg-slate-950 border-l border-white/10 z-50 overflow-y-auto shadow-2xl",
      children: [/*#__PURE__*/_jsxs("div", {
        className: "sticky top-0 bg-slate-950/95 backdrop-blur-md border-b border-white/10 px-5 py-3 z-10",
        children: [/*#__PURE__*/_jsxs("div", {
          className: "flex items-center justify-between mb-1",
          children: [/*#__PURE__*/_jsx("h2", {
            className: "text-sm font-semibold text-white",
            children: title || "Risky users"
          }), /*#__PURE__*/_jsx("button", {
            type: "button",
            onClick: onClose,
            className: "p-1 rounded-md hover:bg-white/10 transition-colors",
            children: /*#__PURE__*/_jsx(X, {
              className: "w-4 h-4 text-slate-400"
            })
          })]
        }), subtitle && /*#__PURE__*/_jsx("p", {
          className: "text-xs text-slate-500",
          children: subtitle
        }), sourceHint && /*#__PURE__*/_jsx("p", {
          className: "text-[10px] text-slate-600 mt-2",
          children: sourceHint
        })]
      }), /*#__PURE__*/_jsxs("div", {
        className: "p-5 space-y-4",
        children: [/*#__PURE__*/_jsxs("div", {
          className: "flex items-baseline gap-2",
          children: [/*#__PURE__*/_jsx("span", {
            className: "text-2xl font-bold text-white tabular-nums",
            children: total
          }), /*#__PURE__*/_jsxs("span", {
            className: "text-sm text-slate-400",
            children: [entityNoun, " in window"]
          })]
        }), list.length < total && /*#__PURE__*/_jsxs("p", {
          className: "text-[10px] text-slate-500",
          children: ["Showing top ", list.length, " by risk score"]
        }), /*#__PURE__*/_jsx("div", {
          className: "space-y-1.5",
          children: list.length === 0 ? /*#__PURE__*/_jsx("p", {
            className: "text-sm text-slate-500 py-8 text-center",
            children: emptyLabel
          }) : list.map(u => /*#__PURE__*/_jsxs("button", {
            type: "button",
            onClick: () => onUserClick(u),
            className: "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 transition-colors text-left group",
            children: [/*#__PURE__*/_jsx("span", {
              className: `text-[10px] px-1.5 py-0.5 rounded border font-medium capitalize shrink-0 ${levelStyle(u.riskLevel || (u.score >= 70 ? "high" : "medium"))}`,
              children: u.riskLevel || "elevated"
            }), /*#__PURE__*/_jsxs("div", {
              className: "flex-1 min-w-0",
              children: [/*#__PURE__*/_jsx("div", {
                className: "text-sm text-white truncate group-hover:text-sky-400",
                children: u.name
              }), /*#__PURE__*/_jsx("div", {
                className: "text-[10px] text-slate-500 truncate",
                children: u.reason || "Elevated risk"
              })]
            }), /*#__PURE__*/_jsxs("span", {
              className: "text-sm font-semibold text-sky-300 tabular-nums shrink-0",
              children: [u.score, /*#__PURE__*/_jsx("span", {
                className: "text-[10px] text-slate-500 font-normal",
                children: " risk"
              })]
            }), /*#__PURE__*/_jsx(ArrowRight, {
              className: "w-3 h-3 text-slate-600 group-hover:text-sky-400 shrink-0"
            })]
          }, u.id || u.name))
        })]
      })]
    })]
  });
}

export function IncidentsDrawer({ open, onClose, title, subtitle, range, filter, onIncidentClick }) {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setError(null);
    api
      .incidentsPage(range, { ...filter, limit: 100 })
      .then(({ items, pagination }) => {
        setRows(items || []);
        setTotal(pagination.total ?? items.length);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load incidents"))
      .finally(() => setLoading(false));
  }, [open, range, filter?.status, filter?.severity]);
  if (!open) return null;
  return /*#__PURE__*/_jsxs(_Fragment, {
    children: [/*#__PURE__*/_jsx("div", {
      className: "fixed inset-0 bg-black/50 backdrop-blur-sm z-50",
      onClick: onClose
    }), /*#__PURE__*/_jsxs("div", {
      className: "fixed right-0 top-0 bottom-0 w-full max-w-lg bg-slate-950 border-l border-white/10 z-50 overflow-y-auto shadow-2xl",
      children: [/*#__PURE__*/_jsxs("div", {
        className: "sticky top-0 bg-slate-950/95 backdrop-blur-md border-b border-white/10 px-5 py-3 z-10",
        children: [/*#__PURE__*/_jsxs("div", {
          className: "flex items-center justify-between mb-1",
          children: [/*#__PURE__*/_jsx("h2", {
            className: "text-sm font-semibold text-white",
            children: title || "Incidents"
          }), /*#__PURE__*/_jsx("button", {
            type: "button",
            onClick: onClose,
            className: "p-1 rounded-md hover:bg-white/10",
            children: /*#__PURE__*/_jsx(X, {
              className: "w-4 h-4 text-slate-400"
            })
          })]
        }), subtitle && /*#__PURE__*/_jsx("p", {
          className: "text-xs text-slate-500",
          children: subtitle
        }), /*#__PURE__*/_jsx("p", {
          className: "text-[10px] text-slate-600 mt-2",
          children: "tbsiem-incidents-v8"
        })]
      }), /*#__PURE__*/_jsxs("div", {
        className: "p-5 space-y-4",
        children: [loading ? /*#__PURE__*/_jsx("p", {
          className: "text-sm text-slate-500",
          children: "Loading incidents\u2026"
        }) : error ? /*#__PURE__*/_jsx("p", {
          className: "text-xs text-red-400",
          children: error
        }) : /*#__PURE__*/_jsxs(_Fragment, {
          children: [/*#__PURE__*/_jsxs("div", {
            className: "flex items-baseline gap-2",
            children: [/*#__PURE__*/_jsx("span", {
              className: "text-2xl font-bold text-white tabular-nums",
              children: total
            }), /*#__PURE__*/_jsx("span", {
              className: "text-sm text-slate-400",
              children: "incidents"
            })]
          }), /*#__PURE__*/_jsx("div", {
            className: "space-y-1.5",
            children: rows.map((inc) => /*#__PURE__*/_jsxs("button", {
              type: "button",
              onClick: () => onIncidentClick?.(inc),
              className: "w-full text-left px-3 py-2.5 rounded-lg bg-white/5 hover:bg-white/10",
              children: [/*#__PURE__*/_jsxs("div", {
                className: "flex items-center gap-2 mb-0.5",
                children: [/*#__PURE__*/_jsx("span", {
                  className: `text-[10px] px-1.5 py-0.5 rounded border capitalize ${levelStyle(inc.severity)}`,
                  children: inc.severity || "—"
                }), /*#__PURE__*/_jsx("span", {
                  className: "text-[10px] text-slate-500 capitalize",
                  children: inc.status || "—"
                })]
              }), /*#__PURE__*/_jsx("div", {
                className: "text-sm text-white truncate",
                children: inc.title || inc.entity_value
              }), /*#__PURE__*/_jsx("div", {
                className: "text-[10px] text-slate-500 truncate",
                children: inc.entity_value
              })]
            }, inc.id))
          })]
        })]
      })]
    })]
  });
}

export function MitrePickDrawer({ open, onClose, title, subtitle, techniques, tactics, onPick }) {
  if (!open) return null;
  const list = techniques?.length
    ? techniques.map((t) => ({
        key: t.techniqueId,
        label: t.techniqueId,
        sub: t.name,
        count: t.count,
      }))
    : (tactics || []).map((t) => ({
        key: t.name,
        label: t.name,
        sub: `${t.techniqueCount || 0} techniques`,
        count: t.count,
        techniqueIds: t.techniqueIds || [],
      }));
  return /*#__PURE__*/_jsxs(_Fragment, {
    children: [/*#__PURE__*/_jsx("div", {
      className: "fixed inset-0 bg-black/50 backdrop-blur-sm z-50",
      onClick: onClose
    }), /*#__PURE__*/_jsxs("div", {
      className: "fixed right-0 top-0 bottom-0 w-full max-w-lg bg-slate-950 border-l border-white/10 z-50 overflow-y-auto shadow-2xl",
      children: [/*#__PURE__*/_jsxs("div", {
        className: "sticky top-0 bg-slate-950/95 backdrop-blur-md border-b border-white/10 px-5 py-3 z-10",
        children: [/*#__PURE__*/_jsxs("div", {
          className: "flex items-center justify-between",
          children: [/*#__PURE__*/_jsx("h2", {
            className: "text-sm font-semibold text-white",
            children: title
          }), /*#__PURE__*/_jsx("button", {
            type: "button",
            onClick: onClose,
            className: "p-1 rounded-md hover:bg-white/10",
            children: /*#__PURE__*/_jsx(X, {
              className: "w-4 h-4 text-slate-400"
            })
          })]
        }), subtitle && /*#__PURE__*/_jsx("p", {
          className: "text-xs text-slate-500 mt-1",
          children: subtitle
        })]
      }), /*#__PURE__*/_jsx("div", {
        className: "p-5 space-y-1.5",
        children: list.map((row) => /*#__PURE__*/_jsxs("button", {
          type: "button",
          onClick: () =>
            onPick(
              techniques?.length
                ? row.key
                : { name: row.key, techniqueIds: row.techniqueIds, count: row.count }
            ),
          className: "w-full flex items-center justify-between px-3 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-left",
          children: [/*#__PURE__*/_jsxs("div", {
            className: "min-w-0",
            children: [/*#__PURE__*/_jsx("div", {
              className: "text-sm font-mono text-sky-300",
              children: row.label
            }), /*#__PURE__*/_jsx("div", {
              className: "text-[10px] text-slate-500 truncate",
              children: row.sub
            })]
          }), /*#__PURE__*/_jsx("span", {
            className: "text-xs text-slate-400 tabular-nums shrink-0 ml-2",
            children: row.count
          })]
        }, row.key))
      })]
    })]
  });
}