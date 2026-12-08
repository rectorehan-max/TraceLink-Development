// Author: Amiel Chavez
// Created date: 20261122

// Modified by: Rehan Recto
// date: 20261202
const { evaluateMock } = require("./mockEvaluator");

// <---- Mock Evaluation Pipeline START ---->
const allowed = {
  relevance: ["RELEVANT", "PARTIAL", "IRRELEVANT"],
  quality: ["GOOD", "FAIR", "POOR"],
  keywordAlignment: ["ALIGNED", "PARTIAL", "NOT_ALIGNED"],
  spamSignals: ["PRESENT", "ABSENT"],
};

// Who produces evaluations. A stored evaluation is only reused while these match.
// Bump the rubric suffix when criteria, output interpretation or prompt changes.
const EVALUATOR = { provider: "mock", model: "deterministic-v1+rubric-v1" };

// Only an analyzed page with a target keyword is sent to the evaluator.
function isEvaluable(page, targetKeyword) {
  return page?.analysisStatus === "COMPLETED" && typeof targetKeyword === "string" && targetKeyword.trim() !== "";
}

async function evaluateEligiblePage(page, targetKeyword, report = {}) {
  if (!isEvaluable(page, targetKeyword)) return null;

  const identity = { targetKeyword, ...EVALUATOR };

  try {
    const output = await evaluateMock(page, targetKeyword);
    const fields = {};
    for (const [field, labels] of Object.entries(allowed)) {
      if (!labels.includes(output?.[field])) throw new Error("Invalid evaluation label");
      fields[field] = output[field];
    }
    for (const field of ["explanation", "recommendation"]) {
      const value = output[field];
      if (typeof value !== "string" || !value.trim() || value.includes("\0")) {
        throw new Error("Invalid evaluation text");
      }
      fields[field] = value.trim();
    }
    return { ...identity, ...fields, evaluationStatus: "COMPLETED" };
    } catch (error) {
      report.error = error; // lets the caller log why the evaluation failed
      return { ...identity, evaluationStatus: "FAILED" };
  }
}
// <---- Mock Evaluation Pipeline END ---->

module.exports = { EVALUATOR, evaluateEligiblePage, isEvaluable };