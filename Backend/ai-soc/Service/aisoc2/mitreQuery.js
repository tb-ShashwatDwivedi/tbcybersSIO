/** OpenSearch clauses for MITRE technique / tactic drill-down. */

const TACTIC_TA = {
  reconnaissance: "TA0043",
  "resource-development": "TA0042",
  "initial-access": "TA0001",
  execution: "TA0002",
  persistence: "TA0003",
  "privilege-escalation": "TA0004",
  "defense-evasion": "TA0005",
  "credential-access": "TA0006",
  discovery: "TA0007",
  "lateral-movement": "TA0008",
  collection: "TA0009",
  "command-and-control": "TA0011",
  exfiltration: "TA0010",
  impact: "TA0040",
};

function slugVariants(slug) {
  const s = String(slug || "").trim();
  if (!s) return [];
  const out = new Set([s, s.toLowerCase()]);
  if (s.includes("-")) {
    const parts = s.split("-").filter(Boolean);
    const title = parts.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(" ");
    out.add(title);
    out.add(parts.join(" "));
    out.add(parts.join("_"));
  }
  const ta = TACTIC_TA[s.toLowerCase()];
  if (ta) out.add(ta);
  return [...out];
}

function isTechniqueId(m) {
  return /^T\d{4}(?:\.\d{3})?$/i.test(String(m || "").trim());
}

function isTacticSlug(m) {
  const s = String(m || "").trim().toLowerCase();
  if (!s || isTechniqueId(s)) return false;
  return s.includes("-") || Boolean(TACTIC_TA[s]);
}

function tacticShouldClauses(m) {
  const should = [];
  should.push({ term: { "evidence.mitre_tactic.keyword": m } });
  for (const v of slugVariants(m)) {
    should.push({ term: { "evidence.mitre_tactic.keyword": v } });
  }
  return should;
}

function techniqueShouldClauses(ids) {
  const should = [];
  if (!ids.length) return should;
  should.push({ terms: { "evidence.mitre_technique.keyword": ids } });
  for (const tid of ids) {
    const t = String(tid).toUpperCase();
    if (/^T\d{4}$/.test(t)) {
      should.push({ prefix: { "evidence.mitre_technique.keyword": `${t}.` } });
    }
  }
  return should;
}

function techniqueOnlyShould(m) {
  const should = [
    { term: { "evidence.mitre_technique.keyword": m } },
    { term: { "evidence.mitre_tactic.keyword": m } },
  ];
  if (!String(m).includes(".")) {
    if (/^T\d{4}$/i.test(m)) {
      should.push({ prefix: { "evidence.mitre_technique.keyword": `${m.toUpperCase()}.` } });
    } else if (!String(m).includes("-")) {
      should.push({ prefix: { "evidence.mitre_technique.keyword": `${m}.` } });
    }
  }
  for (const v of slugVariants(m)) {
    should.push({ term: { "evidence.mitre_tactic.keyword": v } });
  }
  return should;
}

/**
 * Tactic bar drill: tactic slug + technique IDs from dashboard rollup → AND (same doc must match both).
 * Technique card drill: Txxxx only → match technique (incl. sub-techniques).
 */
function buildMitreMustClause(mitre, techniqueIds = []) {
  const m = String(mitre || "").trim();
  const ids = (Array.isArray(techniqueIds) ? techniqueIds : [])
    .map((x) => String(x || "").trim())
    .filter(Boolean);
  if (!m && !ids.length) return null;

  if (ids.length && m && isTacticSlug(m)) {
    return {
      bool: {
        must: [
          { bool: { should: tacticShouldClauses(m), minimum_should_match: 1 } },
          { bool: { should: techniqueShouldClauses(ids), minimum_should_match: 1 } },
        ],
      },
    };
  }

  if (ids.length && !m) {
    return { bool: { should: techniqueShouldClauses(ids), minimum_should_match: 1 } };
  }

  if (m && isTacticSlug(m) && !ids.length) {
    return { bool: { should: tacticShouldClauses(m), minimum_should_match: 1 } };
  }

  if (m) {
    return { bool: { should: techniqueOnlyShould(m), minimum_should_match: 1 } };
  }

  return null;
}

module.exports = { buildMitreMustClause, slugVariants, isTacticSlug, isTechniqueId };
