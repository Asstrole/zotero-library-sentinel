"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const sentinel = require("../addon/content/sentinel-core.js");

test("Wave B: detectTagCaseCollisions identifies case-variant tags (#llm vs #LLM) and selects dominant uppercase canonical tag", () => {
  const items = [
    { key: "IT01", tags: ["#llm", "Provenance"] },
    { key: "IT02", tags: [{ tag: "#LLM" }, { tag: "provenance" }] },
    { key: "IT03", tags: ["#LLM", "SingleCleanTag"] },
  ];
  const collisions = sentinel.detectTagCaseCollisions(items);
  assert.equal(collisions.length, 2);
  const llmGroup = collisions.find((c) => c.lowerKey === "#llm");
  assert.ok(llmGroup);
  assert.equal(llmGroup.canonicalTag, "#LLM");
  assert.equal(llmGroup.totalUses, 3);

  const provGroup = collisions.find((c) => c.lowerKey === "provenance");
  assert.ok(provGroup);
  assert.equal(provGroup.canonicalTag, "Provenance");
});

test("Wave B: lintAttachmentFilenames flags opaque arXiv/publisher PDF filenames and proposes {{authorYear}} - {{title}}.pdf", () => {
  const attachments = [
    {
      id: 101,
      key: "ATT101",
      parentKey: "PAR101",
      filename: "2401.12345v2.pdf",
      title: "Epistemic Provenance: Verification in Scholarly Networks",
      creators: "Rivera, Chen",
      year: "2025",
      citekey: "rivera2025",
    },
    {
      id: 102,
      key: "ATT102",
      parentKey: "PAR102",
      filename: "Rivera (2025) - Epistemic Provenance.pdf",
      title: "Epistemic Provenance: Verification in Scholarly Networks",
      creators: "Rivera, Chen",
      year: "2025",
      citekey: "rivera2025",
    },
  ];
  const flagged = sentinel.lintAttachmentFilenames(attachments, {
    pattern: "{{authorYear}} - {{title}}",
    onlyOpaque: true,
  });
  assert.equal(flagged.length, 1);
  assert.equal(flagged[0].id, 101);
  assert.equal(flagged[0].isOpaque, true);
  assert.equal(flagged[0].proposedFilename, "Rivera (2025) - Epistemic Provenance.pdf");
});
