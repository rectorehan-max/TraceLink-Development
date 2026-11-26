// Author: Amiel Chavez
// Created date: 20261122

// <---- Deterministic Evaluation Mock START ---->
function evaluateMock(page, keyword) {
  const target = keyword.toLowerCase();
  const titleMatches = page.title?.toLowerCase().includes(target);
  const textMatches = page.textExcerpt?.toLowerCase().includes(target);
  return {
    relevance: titleMatches ? "RELEVANT" : textMatches ? "PARTIAL" : "IRRELEVANT",
    quality: page.title && page.metaDescription ? "GOOD" : "FAIR",
    keywordAlignment: titleMatches ? "ALIGNED" : textMatches ? "PARTIAL" : "NOT_ALIGNED",
    spamSignals: "ABSENT",
    explanation: "Deterministic development mock output.",
    recommendation: "Use a live evaluation before relying on this judgment.",
  };
}
// <---- Deterministic Evaluation Mock END ---->

module.exports = { evaluateMock };
