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
  assert.equal(core.CORE_VERSION, "1.3.0");
  assert.equal(adapter.DEFAULT_VERSION, "1.3.14");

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

test("Living Frontier v1.2 helpers reconstruct abstracts, filter/deduplicate OpenAlex noise, match library items, and seed queries", () => {
  const abs = core.reconstructOpenAlexAbstract({
    "Abstract:": [0],
    Perceived: [1],
    authenticity: [2, 7],
    shapes: [3],
    collector: [4],
    valuation: [5],
    and: [6],
    judgments: [8],
  });
  assert.equal(abs, "Perceived authenticity shapes collector valuation and authenticity judgments");

  const filteredUrl = core.buildOpenAlexFrontierUrl("NFT authenticity", {
    days: 90,
    peerReviewedOnly: true,
    oaOnly: true,
    citesWorkId: "https://openalex.org/W2123456789",
    sort: "cited",
    perPage: 25,
    mailto: "scholar@example.org",
  });
  assert.match(filteredUrl, /primary_location\.source\.type:journal/);
  assert.match(filteredUrl, /type:article\|review/);
  assert.match(filteredUrl, /is_oa:true/);
  assert.match(filteredUrl, /cites:W2123456789/);
  assert.match(filteredUrl, /sort=cited_by_count:desc/);
  assert.match(filteredUrl, /per-page=25/);

  const allTimeUrl = core.buildOpenAlexFrontierUrl("digital provenance", { days: "all", sort: "relevance" });
  assert.equal(allTimeUrl.includes("from_publication_date"), false);
  assert.match(allTimeUrl, /sort=relevance_score:desc/);

  const normalized = core.normalizeFrontierResults(
    [
      // Duplicate Zenodo v1 & v2 of the same paper
      {
        id: "https://openalex.org/W1001",
        display_name: "A Library on a Piece of Paper: Folding and Signed Spurts",
        type: "preprint",
        publication_year: 2026,
        doi: "https://doi.org/10.5281/zenodo.25584798",
        cited_by_count: 0,
        authorships: [{ author: { display_name: "Larry Brunken" } }],
        primary_location: { source: { display_name: "Zenodo", type: "repository" } },
      },
      {
        id: "https://openalex.org/W1002",
        display_name: "A Library on a Piece of Paper: folding and signed spurts",
        type: "preprint",
        publication_year: 2026,
        doi: "https://doi.org/10.5281/zenodo.25584855",
        cited_by_count: 2,
        authorships: [{ author: { display_name: "Larry Brunken" } }],
        primary_location: { source: { display_name: "Zenodo", type: "repository" } },
        best_oa_location: { pdf_url: "https://zenodo.org/records/25584855/files/paper.pdf" },
      },
      // Nameless bare journal issue dump (should be suppressed)
      {
        id: "https://openalex.org/W1003",
        display_name: "JOURNAL OF HUMANITIES AND SOCIAL STUDIES",
        type: "article",
        publication_year: 2026,
        doi: "https://doi.org/10.48047/jhss",
        authorships: [],
        primary_location: { source: { display_name: "Journal of Humanities and Social Studies", type: "journal" } },
      },
      // ALL-CAPS peer-reviewed item already in library + HTML oa_url (should not masquerade as direct PDF)
      {
        id: "https://openalex.org/W1004",
        display_name: "BUILDING BRAND EQUITY THROUGH VIRTUAL EXPERIENCES",
        type: "article",
        publication_year: 2026,
        doi: "https://doi.org/10.1016/j.aprep.2026.100018",
        cited_by_count: 10,
        authorships: [{ author: { display_name: "Horst Treiblmaier" } }],
        primary_location: { source: { display_name: "Acta Psychologica Reports", type: "journal" } },
        open_access: { is_oa: true, oa_url: "https://www.sciencedirect.com/science/article/pii/S311798" },
        abstract_inverted_index: { Blockchain: [0], psychology: [1], agenda: [2] },
      },
    ],
    {
      libraryItems: [
        { key: "EXISTING1", itemID: 99, citekey: "treiblmaier2026", title: "Building brand equity through virtual experiences", year: "2026", doi: "10.1016/j.aprep.2026.100018", hasPdf: true },
      ],
    }
  );

  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].openAlexId, "W1002");
  assert.equal(normalized[0].citedByCount, 2);
  assert.equal(normalized[0].oaPdfUrl, "https://zenodo.org/records/25584855/files/paper.pdf");

  assert.equal(normalized[1].proposedApaTitle, "Building brand equity through virtual experiences");
  assert.equal(normalized[1].titleChanged, true);
  assert.equal(normalized[1].oaPdfUrl, "");
  assert.equal(normalized[1].oaLandingUrl, "https://www.sciencedirect.com/science/article/pii/S311798");
  assert.equal(normalized[1].abstractText, "Blockchain psychology agenda");
  assert.equal(normalized[1].existingItem.key, "EXISTING1");

  const frontierPlan = core.planZoteroImportItem(normalized[1], {
    via: "living-frontier",
    applyApa7Title: true,
    extraTags: ["#frontier-inbox"],
  });
  assert.equal(frontierPlan.fields.title, "Building brand equity through virtual experiences");
  assert.equal(frontierPlan.fields.abstractNote, "Blockchain psychology agenda");
  assert.match(frontierPlan.fields.extra, /OpenAlex-ID: W1004/);
  assert.deepEqual(frontierPlan.tags, ["#living-frontier", "#frontier-inbox"]);

  const seeds = core.extractFrontierSeedsFromObjectives([
    {
      id: "obj1",
      name: "Authenticity (Newman 2019 + Dutton 2003)",
      studyTag: "#authenticity",
      color: "#38BDF8",
      lensEntries: [{ name: "Custodial Provenance" }, { name: "Artistic Aura" }],
    },
  ]);
  assert.equal(seeds.length, 1);
  assert.match(seeds[0].query, /Authenticity Custodial Provenance/i);
});

test("B5-S2-F01 & B5-S2-F09: non-journal Zotero Web API v3 container field mapping, GIS–ML/proper nouns, and Zenodo version deduplication", () => {
  const confPlan = core.planZoteroImportItem({
    itemType: "conferencePaper",
    title: "Spatial GIS–ML modeling in Luxembourg and Central Java for V2X networks",
    publicationTitle: "Proceedings of the 2026 ACM CHI Conference",
    volume: "12",
    issue: "3",
    pages: "89-109",
    publisher: "ACM",
    year: "2026",
  }, { applyApa7Title: true });
  assert.equal(confPlan.itemType, "conferencePaper");
  assert.equal(confPlan.fields.proceedingsTitle, "Proceedings of the 2026 ACM CHI Conference");
  assert.equal(confPlan.fields.publicationTitle, undefined, "conferencePaper must not emit publicationTitle");
  assert.equal(confPlan.fields.issue, undefined, "conferencePaper must not emit issue");
  assert.match(confPlan.fields.title, /GIS–ML/);
  assert.match(confPlan.fields.title, /Luxembourg/);
  assert.match(confPlan.fields.title, /Central Java/);
  assert.match(confPlan.fields.title, /V2X/);

  const prepPlan = core.planZoteroImportItem({
    itemType: "preprint",
    title: "Preprint working paper",
    publicationTitle: "arXiv",
    volume: "1",
    issue: "1",
  });
  assert.equal(prepPlan.fields.repository, "arXiv");
  assert.equal(prepPlan.fields.publicationTitle, undefined);
  assert.equal(prepPlan.fields.volume, undefined);
  assert.equal(prepPlan.fields.issue, undefined);

  const repPlan = core.planZoteroImportItem({
    itemType: "report",
    title: "Technical report",
    publicationTitle: "UNESCO Research Institute",
  });
  assert.equal(repPlan.fields.institution, "UNESCO Research Institute");
  assert.equal(repPlan.fields.publicationTitle, undefined);

  const thesisPlan = core.planZoteroImportItem({
    itemType: "thesis",
    title: "Doctoral dissertation",
    publicationTitle: "Oxford University",
  });
  assert.equal(thesisPlan.fields.university, "Oxford University");
  assert.equal(thesisPlan.fields.publicationTitle, undefined);

  // Zenodo version-suffixed preprints collapse cleanly
  const deduped = core.normalizeFrontierResults([
    {
      id: "https://openalex.org/W9001",
      title: "Open Qualitative Benchmark Dataset (v1.1)",
      publication_year: 2026,
      type: "dataset",
      authorships: [{ author: { display_name: "Elena Navarro" } }],
      primary_location: { source: { display_name: "Zenodo", type: "repository" } },
    },
    {
      id: "https://openalex.org/W9002",
      title: "Open Qualitative Benchmark Dataset v1.2",
      publication_year: 2026,
      type: "dataset",
      cited_by_count: 4,
      authorships: [{ author: { display_name: "Elena Navarro" } }],
      primary_location: { source: { display_name: "Zenodo", type: "repository" } },
    },
  ], { deduplicate: true });
  assert.equal(deduped.length, 1, "Zenodo version variants should collapse to 1 canonical card");
});

test("3-Mode Zotero Destination Catalog supports Personal + Shared Group Libraries in Zotero Desktop", () => {
  const catalog = core.buildImportDestinationsCatalog(
    [
      {
        scopeId: "lib:1",
        libraryID: 1,
        name: "My Library",
        type: "user",
        editable: true,
        collections: [{ id: 10, key: "AAA11111", name: "Core Theory", parentKey: "" }],
      },
      {
        scopeId: "lib:2",
        libraryID: 2,
        name: "LabGroup",
        type: "group",
        editable: true,
        collections: [],
      },
      {
        scopeId: "lib:3",
        libraryID: 3,
        name: "SeminarArchive",
        type: "group",
        editable: true,
        collections: [{ id: 31, key: "BBB22222", name: "Shared Docs", parentKey: "" }],
      },
    ],
    { includeInbox: true, activeTarget: { scopeId: "lib:1", collectionId: 10 } }
  );

  assert.equal(catalog.editableGroupLibraries.length, 2);
  const devRoot = core.resolveImportDestination(catalog, "lib:2::root");
  assert.equal(devRoot.libraryID, 2);
  assert.equal(devRoot.isGroup, true);
  assert.equal(devRoot.libraryName, "LabGroup");

  const activeResolved = core.resolveImportDestination(catalog, "active", "lib:1");
  assert.equal(activeResolved.collectionId, 10);
  assert.equal(activeResolved.libraryName, "My Library");

  const jbSearch = core.filterImportDestinations(catalog, { mode: "search", query: "seminar shared docs" });
  assert.equal(jbSearch.items.length, 1);
  assert.equal(jbSearch.items[0].collectionKey, "BBB22222");
  assert.equal(jbSearch.items[0].libraryID, 3);
});

test("Bidirectional OpenAlex snowballing (cites + cited_by), OA readiness telemetry gauge, and lens filtering", () => {
  assert.equal(core.normalizeOpenAlexWorkId("https://openalex.org/W99"), "W99");
  assert.equal(core.normalizeOpenAlexWorkId("W123456789012345678"), "W123456789012345678");

  const forwardUrl = core.buildOpenAlexFrontierUrl("", {
    days: 30,
    citesWorkId: "https://openalex.org/W2741809807",
    sort: "cited",
  });
  assert.match(forwardUrl, /cites:W2741809807/);

  const backwardUrl = core.buildOpenAlexFrontierUrl("", {
    days: 30,
    referencedByWorkId: "https://openalex.org/W2741809807",
    sort: "cited",
  });
  assert.match(backwardUrl, /cited_by:W2741809807/);
  assert.equal(
    backwardUrl.includes("from_publication_date"),
    false,
    "Backward reference snowballing must default to all-time so foundational older references are not clipped by 30d window"
  );

  const sampleWorks = [
    {
      uid: "W1",
      openAlexId: "W1",
      title: "Foundational art authenticity study",
      proposedApaTitle: "Foundational art authenticity study",
      authorsLabel: "Newman, G.",
      year: "2019",
      publicationTitle: "Cognition",
      oaPdfUrl: "https://example.org/w1.pdf",
      isOa: true,
      isJournalArticle: true,
      citedByCount: 84,
      existingItem: { key: "LIB01", citekey: "newman2019" },
    },
    {
      uid: "W2",
      openAlexId: "W2",
      title: "Emerging provenance cues in digital galleries",
      proposedApaTitle: "Emerging provenance cues in digital galleries",
      authorsLabel: "Sato, K.",
      year: "2026",
      publicationTitle: "Psychology of Aesthetics",
      oaPdfUrl: "",
      isOa: false,
      isJournalArticle: true,
      citedByCount: 4,
      existingItem: null,
    },
    {
      uid: "W3",
      openAlexId: "W3",
      title: "Open-access museum eye-tracking replication",
      proposedApaTitle: "Open-access museum eye-tracking replication",
      authorsLabel: "Okonkwo, T.",
      year: "2025",
      publicationTitle: "PLOS ONE",
      oaPdfUrl: "https://example.org/w3.pdf",
      isOa: true,
      isJournalArticle: true,
      citedByCount: 16,
      existingItem: null,
    },
  ];

  const tel = core.summarizeFrontierTelemetry(sampleWorks);
  assert.equal(tel.total, 3);
  assert.equal(tel.totalCount, 3);
  assert.equal(tel.oaPdfCount, 2);
  assert.equal(tel.oaPct, 67);
  assert.equal(tel.newCount, 2);
  assert.equal(tel.newToLibraryCount, 2);
  assert.equal(tel.inLibraryCount, 1);
  assert.equal(tel.highImpactCount, 2);

  assert.equal(core.filterFrontierResultsByLens(sampleWorks, "oa", "").length, 2);
  assert.equal(core.filterFrontierResultsByLens(sampleWorks, "new", "").length, 2);
  assert.equal(core.filterFrontierResultsByLens(sampleWorks, "impact", "").length, 2);
  assert.equal(core.filterFrontierResultsByLens(sampleWorks, "all", "okonkwo").length, 1);

  for (const theme of ["dark", "light"]) {
    const svg = core.renderFrontierTelemetryGaugeSVG(tel, theme);
    assert.match(svg, /^<svg\b[\s\S]*67%[\s\S]*2\/3 OA[\s\S]*<\/svg>$/);
  }
});

test("parseBibliographyBlock splits numbered, APA single-spaced PDF blocks, and flags $0.00 offline library matches", () => {
  const lib = [
    {
      id: "users/0:NEWM19",
      key: "NEWM19",
      citekey: "newman2019",
      title: "The psychology of authenticity",
      year: "2019",
      doi: "10.1177/0963721419831990",
      hasPdf: true,
    },
  ];
  const apaBlock = [
    "References",
    "Newman, G. E. (2019). The psychology of authen-",
    "ticity. Current Directions in Psychological Science, 28(3), 231-236. https://doi.org/10.1177/0963721419831990",
    "Leder, H., Belke, B., Oeberst, A., & Augustin, D. (2004). A model of aesthetic appreciation and aesthetic judgments. British Journal of Psychology, 95(4), 489-508.",
  ].join("\n");
  const blocks = core.parseBibliographyBlock(apaBlock, { libraryItems: lib });
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].doi, "10.1177/0963721419831990");
  assert.equal(blocks[0].titleQuery, "The psychology of authenticity");
  assert.ok(core.buildCitationChaserLookupUrls(blocks[0]).crossrefUrl.includes("10.1177"));
  assert.equal(blocks[0].existingItem?.citekey, "newman2019");
  assert.equal(blocks[1].existingItem, null);

  const oaMulti = core.parseCitationChaserCandidates(
    {
      results: [
        {
          id: "https://openalex.org/W901",
          display_name: "The Psychology of Authenticity",
          publication_year: 2019,
          doi: "https://doi.org/10.1177/0963721419831990",
          cited_by_count: 215,
          authorships: [{ author: { display_name: "George E. Newman" } }],
          abstract_inverted_index: { Authenticity: [0], shapes: [1], value: [2] },
        },
        {
          id: "https://openalex.org/W902",
          display_name: "Art and Authenticity Reconsidered",
          publication_year: 2024,
          cited_by_count: 11,
          authorships: [{ author: { display_name: "Paul Bloom" } }],
        },
      ],
    },
    "openalex",
    { libraryItems: lib, maxResults: 4 }
  );
  assert.equal(oaMulti.length, 2);
  assert.equal(oaMulti[0].openAlexId, "W901");
  assert.equal(oaMulti[0].existingItem.citekey, "newman2019");

  // Battery 08 F01 & F02 regression: wrapped DOI on its own line + ALL-CAPS PDF running headers & Page X of Y footers
  const pdfWrappedDoiAndRunningHeaders = [
    "Goodman, N. (1968). Languages of art: An approach to a theory of sym-",
    "bols. Bobbs-Merrill.",
    "JOURNAL OF AESTHETICS AND ART CRITICISM",
    "Page 17 of 23",
    "Newman, G. E., & Bloom, P. (2012). Art and authenticity: The importance of originals in judg-",
    "ments of value. Journal of Experimental Psychology: General, 141(3), 558–569.",
    "https://doi.org/10.1037/a0026035",
    "Zeilinger, M. (2018). Digital art as monetised graphics: Enforcing intellectual property on the block-",
    "chain. Philosophy & Technology, 31(1), 15–41.",
  ].join("\n");
  const pdfParsed = core.parseBibliographyBlock(pdfWrappedDoiAndRunningHeaders);
  assert.equal(pdfParsed.length, 3);
  assert.equal(pdfParsed[0].firstAuthor, "Goodman");
  assert.equal(pdfParsed[0].doi, "");
  assert.ok(!/JOURNAL OF AESTHETICS/i.test(pdfParsed[0].cleaned));
  assert.equal(pdfParsed[1].firstAuthor, "Newman");
  assert.equal(pdfParsed[1].doi, "10.1037/a0026035");
  assert.equal(pdfParsed[2].firstAuthor, "Zeilinger");
  assert.equal(pdfParsed[2].doi, "");
});
