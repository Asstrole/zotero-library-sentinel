"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../addon/content/sentinel-core.js");
const adapter = require("../addon/content/zotero-sentinel.js");

test("sentinel-core APA 7 sentence case, preprint detection, and hygiene report", () => {
  const apa = core.toApa7SentenceCase("Visual Authenticity In Digital Art: An EEG Investigation.");
  assert.equal(apa.changed, true);
  assert.equal(apa.proposed, "Visual authenticity in digital art: An EEG investigation");

  const pp = core.detectPreprintSource({
    itemType: "preprint",
    title: "Testing provenance cues",
    doi: "10.31234/osf.io/abcd1",
  });
  assert.equal(pp.isPreprint, true);
  assert.equal(pp.server, "PsyArXiv");

  const rep = core.auditLibraryHygiene([
    { id: "1", key: "K1", itemType: "journalArticle", title: "Title Case Article Here", doi: "10.1000/a", hasPdf: false },
    { id: "2", key: "K2", itemType: "journalArticle", title: "Title case article here", doi: "10.1000/a", hasPdf: true },
  ]);
  assert.equal(rep.duplicateDois.length, 1);
  assert.equal(rep.summary.missingPdfCount, 1);
});

test("zotero-sentinel pure helpers normalize items and plan non-destructive Extra updates", () => {
  const fakeItem = {
    id: 42,
    key: "ABCD1234",
    libraryID: 1,
    itemType: "preprint",
    fields: {
      title: "Early Study",
      date: "2024-05-01",
      DOI: "10.48550/arXiv.2405.00001",
      extra: "Citation Key: early2024",
    },
    getField(k) { return this.fields[k] || ""; },
    getCreators() { return [{ lastName: "Sato" }]; },
  };
  const norm = adapter.normalizeZoteroItem(fakeItem);
  assert.equal(norm.citekey, "early2024");
  assert.equal(norm.year, "2024");
  assert.equal(norm.creators, "Sato");

  const plan = core.planPreprintUpgradeMerge(norm, {
    publicationTitle: "Visual Studies",
    year: "2025",
    doi: "10.1080/123456",
  });
  const preview = adapter.buildApplyUpgradePreview(fakeItem, plan);
  assert.equal(preview.fieldsToSet.itemType, "journalArticle");
  assert.equal(preview.fieldsToSet.doi, "10.1080/123456");
  assert.match(preview.extraAfter, /Citation Key: early2024/);
  assert.match(preview.extraAfter, /Preprint-DOI: 10\.48550\/arxiv\.2405\.00001/);
  assert.ok(preview.preserved.includes("annotations"));
});

test("Citation Chaser helpers parse refs, build bare lookup URLs, normalize candidates, and plan imports", () => {
  assert.equal(core.CORE_VERSION, "1.1.0");
  assert.equal(adapter.DEFAULT_VERSION, "1.3.4");

  const parsedDoi = core.parseSelectedReferenceText(
    "[14] Newman, G. E., & Bloom, P. (2012). Art and authen-\nticity: The importance of originals in judgments of value. doi:10.1037/a0026035."
  );
  assert.equal(parsedDoi.doi, "10.1037/a0026035");
  assert.equal(parsedDoi.year, "2012");
  assert.equal(parsedDoi.firstAuthor, "Newman");
  assert.match(parsedDoi.cleaned, /authenticity/);
  assert.equal(parsedDoi.hasIdentifier, true);

  const parsedArxiv = core.parseSelectedReferenceText("12. Sato, K. (2025). Visual gaze in XR galleries. arXiv:2501.12345v2 PMID: 38123456 ISBN-13: 978-0-14-312774-1");
  assert.equal(parsedArxiv.arxivId, "2501.12345v2");
  assert.equal(parsedArxiv.pmid, "38123456");
  assert.equal(parsedArxiv.isbn, "9780143127741");

  const urls = core.buildCitationChaserLookupUrls(parsedDoi, { mailto: "reader@example.org" });
  assert.equal(urls.crossrefUrl, "https://api.crossref.org/works/10.1037/a0026035?mailto=reader%40example.org");
  assert.equal(urls.openAlexUrl, "https://api.openalex.org/works/https://doi.org/10.1037/a0026035?mailto=reader%40example.org");
  assert.equal(urls.arxivUrl, "");

  const arxUrls = core.buildCitationChaserLookupUrls(parsedArxiv);
  assert.equal(arxUrls.arxivUrl, "https://export.arxiv.org/api/query?id_list=2501.12345v2");

  const crCand = core.parseCitationChaserCandidate({
    message: {
      type: "journal-article",
      title: ["Art and authenticity"],
      "container-title": ["Journal of Experimental Psychology: General"],
      volume: "141",
      issue: "3",
      page: "558-569",
      DOI: "10.1037/a0026035",
      issued: { "date-parts": [[2012]] },
      author: [{ given: "George E.", family: "Newman" }, { given: "Paul", family: "Bloom" }],
      link: [{ URL: "https://example.org/newman2012.pdf", "content-type": "application/pdf" }],
    },
  }, "crossref");
  assert.equal(crCand.itemType, "journalArticle");
  assert.equal(crCand.creators.length, 2);
  assert.equal(crCand.oaPdfUrl, "https://example.org/newman2012.pdf");
  assert.equal(crCand.oaSource, "crossref");

  const oaCand = core.parseCitationChaserCandidate({
    display_name: "Art and authenticity",
    type: "article",
    doi: "https://doi.org/10.1037/a0026035",
    publication_year: 2012,
    biblio: { volume: "141", issue: "3", first_page: "558", last_page: "569" },
    authorships: [{ author: { display_name: "George E. Newman" } }],
    primary_location: { source: { display_name: "JEP: General" } },
    best_oa_location: { pdf_url: "https://oa.example.org/paper.pdf" },
  }, "openalex");
  assert.equal(oaCand.oaPdfUrl, "https://oa.example.org/paper.pdf");
  assert.equal(oaCand.pages, "558-569");

  assert.equal(
    core.buildUnpaywallLookupUrl("10.1037/a0026035", "reader@example.org"),
    "https://api.unpaywall.org/v2/10.1037/a0026035?email=reader%40example.org"
  );
  assert.equal(core.buildUnpaywallLookupUrl("10.1037/a0026035", ""), "");
  assert.equal(
    core.extractUnpaywallPdfUrl({ best_oa_location: { url_for_pdf: "https://up.example.org/oa.pdf" } }),
    "https://up.example.org/oa.pdf"
  );

  const plan = core.planZoteroImportItem(crCand, { citingItemUri: "http://zotero.org/users/1/items/AAA111", linkDcRelation: true });
  assert.equal(plan.itemType, "journalArticle");
  assert.equal(plan.fields.DOI, "10.1037/a0026035");
  assert.deepEqual(plan.dcRelationTargets, ["http://zotero.org/users/1/items/AAA111"]);
  assert.equal(plan.oaPdfUrl, "https://example.org/newman2012.pdf");

  const staleTagCheck = core.evaluateStudyChronicleStaleness(
    { cohort: { citekeys: ["newman2012", "keller2026"] }, levels: { L0: { hasRun: true, lastRunISO: "2026-12-20T00:00:00Z" } } },
    [
      { key: "K1", citekey: "newman2012", title: "Art and authenticity", itemType: "journalArticle", year: "2012", creators: "Newman", doi: "10.1037/a0026035", hasPdf: true, tags: [{ tag: "#LLM" }] },
      { key: "K2", citekey: "keller2026", title: "Cognitive load", itemType: "journalArticle", year: "2026", creators: "Keller", doi: "10.1000/keller", hasPdf: true, tags: [{ tag: "#llm" }] },
    ],
    { mode: "on" }
  );
  assert.equal(staleTagCheck.counts.tagCollisions, 1);
  assert.equal(staleTagCheck.reasons.some((r) => r.includes("[object Object]")), false);
  assert.equal(staleTagCheck.reasons.some((r) => /#LLM vs #llm|#llm vs #LLM/.test(r)), true);
});
