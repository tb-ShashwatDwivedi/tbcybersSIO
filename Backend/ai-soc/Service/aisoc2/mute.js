const FP_VERDICTS = new Set(["fp", "false_positive", "benign", "expected"]);
const ALLOWED_VERDICTS = new Set(["tp", "fp", "benign", "expected", "suspicious"]);

function muteDecision(verdict, suppress) {
  if (!FP_VERDICTS.has(verdict)) return false;
  if (suppress === undefined) return true;
  return Boolean(suppress);
}

module.exports = { FP_VERDICTS, ALLOWED_VERDICTS, muteDecision };
