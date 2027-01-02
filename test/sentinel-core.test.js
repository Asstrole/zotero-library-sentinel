"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../addon/content/sentinel-core.js");
const adapter = require("../addon/content/zotero-sentinel.js");

test("sentinel-core APA 7 sentence case, preprint detection, and hygiene report", () => {
  const apa = core.toApa7SentenceCase("Visual Cognition In Digital Lab: An EEG Investigation.");
  assert.equal(apa.changed, true);
  assert.equal(apa.proposed, "Visual cognition in digital lab: An EEG investigation");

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
  assert.equal(adapter.DEFAULT_VERSION, "1.3.15");

  const parsedDoi = core.parseSelectedReferenceText(
    "[14] Sweller, G. E., & Bloom, P. (2012). Lab and cogni-\ntion: The importance of originals in judgments of value. doi:10.1037/a0026035."
  );
  assert.equal(parsedDoi.doi, "10.1037/a0026035");
  assert.equal(parsedDoi.year, "2012");
  assert.equal(parsedDoi.firstAuthor, "Sweller");
  assert.match(parsedDoi.cleaned, /cognition/);
  assert.equal(parsedDoi.hasIdentifier, true);

  const parsedArxiv = core.parseSelectedReferenceText("12. Sato, K. (2025). Visual gaze in XR classrooms. arXiv:2501.12345v2 PMID: 38123456 ISBN-13: 978-0-14-312774-1");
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
      title: ["Lab and cognition"],
      "container-title": ["Journal of Experimental Psychology: General"],
      volume: "141",
      issue: "3",
      page: "558-569",
      DOI: "10.1037/a0026035",
      issued: { "date-parts": [[2012]] },
      author: [{ given: "George E.", family: "Sweller" }, { given: "Paul", family: "Bloom" }],
      link: [{ URL: "https://example.org/sweller2012.pdf", "content-type": "application/pdf" }],
    },
  }, "crossref");
  assert.equal(crCand.itemType, "journalArticle");
  assert.equal(crCand.creators.length, 2);
  assert.equal(crCand.oaPdfUrl, "https://example.org/sweller2012.pdf");
  assert.equal(crCand.oaSource, "crossref");

  const oaCand = core.parseCitationChaserCandidate({
    display_name: "Lab and cognition",
    type: "article",
    doi: "https://doi.org/10.1037/a0026035",
    publication_year: 2012,
    biblio: { volume: "141", issue: "3", first_page: "558", last_page: "569" },
    authorships: [{ author: { display_name: "George E. Sweller" } }],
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
  assert.equal(plan.oaPdfUrl, "https://example.org/sweller2012.pdf");

  const staleTagCheck = core.evaluateStudyChronicleStaleness(
    { cohort: { citekeys: ["sweller2012", "keller2026"] }, levels: { L0: { hasRun: true, lastRunISO: "2026-12-20T00:00:00Z" } } },
    [
      { key: "K1", citekey: "sweller2012", title: "Lab and cognition", itemType: "journalArticle", year: "2012", creators: "Sweller", doi: "10.1037/a0026035", hasPdf: true, tags: [{ tag: "#LLM" }] },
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
    cognition: [2, 7],
    shapes: [3],
    collector: [4],
    valuation: [5],
    and: [6],
    judgments: [8],
  });
  assert.equal(abs, "Perceived cognition shapes collector valuation and cognition judgments");

  const filteredUrl = core.buildOpenAlexFrontierUrl("API cognition", {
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
      name: "Cognition (Sweller 2019 + Baddeley 2003)",
      studyTag: "#cognition",
      color: "#38BDF8",
      lensEntries: [{ name: "Custodial Provenance" }, { name: "Empirical Schema" }],
    },
  ]);
  assert.equal(seeds.length, 1);
  assert.match(seeds[0].query, /Cognition Custodial Provenance/i);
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
      title: "Foundational lab cognition study",
      proposedApaTitle: "Foundational lab cognition study",
      authorsLabel: "Sweller, G.",
      year: "2019",
      publicationTitle: "Cognition",
      oaPdfUrl: "https://example.org/w1.pdf",
      isOa: true,
      isJournalArticle: true,
      citedByCount: 84,
      existingItem: { key: "LIB01", citekey: "sweller1988" },
    },
    {
      uid: "W2",
      openAlexId: "W2",
      title: "Emerging provenance cues in digital classrooms",
      proposedApaTitle: "Emerging provenance cues in digital classrooms",
      authorsLabel: "Sato, K.",
      year: "2026",
      publicationTitle: "Psychology of Cognition",
      oaPdfUrl: "",
      isOa: false,
      isJournalArticle: true,
      citedByCount: 4,
      existingItem: null,
    },
    {
      uid: "W3",
      openAlexId: "W3",
      title: "Open-access archive eye-tracking replication",
      proposedApaTitle: "Open-access archive eye-tracking replication",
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
      citekey: "sweller1988",
      title: "The psychology of cognition",
      year: "2019",
      doi: "10.1177/0963721419831990",
      hasPdf: true,
    },
  ];
  const apaBlock = [
    "References",
    "Sweller, G. E. (2019). The psychology of cogni-",
    "tion. Current Directions in Psychological Science, 28(3), 231-236. https://doi.org/10.1177/0963721419831990",
    "Cowan, H., Belke, B., Oeberst, A., & Augustin, D. (2004). A model of cognitive appreciation and cognitive judgments. British Journal of Psychology, 95(4), 489-508.",
  ].join("\n");
  const blocks = core.parseBibliographyBlock(apaBlock, { libraryItems: lib });
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].doi, "10.1177/0963721419831990");
  assert.equal(blocks[0].titleQuery, "The psychology of cognition");
  assert.ok(core.buildCitationChaserLookupUrls(blocks[0]).crossrefUrl.includes("10.1177"));
  assert.equal(blocks[0].existingItem?.citekey, "sweller1988");
  assert.equal(blocks[1].existingItem, null);

  const oaMulti = core.parseCitationChaserCandidates(
    {
      results: [
        {
          id: "https://openalex.org/W901",
          display_name: "The Psychology of Cognition",
          publication_year: 2019,
          doi: "https://doi.org/10.1177/0963721419831990",
          cited_by_count: 215,
          authorships: [{ author: { display_name: "George E. Sweller" } }],
          abstract_inverted_index: { Cognition: [0], shapes: [1], value: [2] },
        },
        {
          id: "https://openalex.org/W902",
          display_name: "Lab and Cognition Reconsidered",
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
  assert.equal(oaMulti[0].existingItem.citekey, "sweller1988");

  // Battery 08 F01 & F02 regression: wrapped DOI on its own line + ALL-CAPS PDF running headers & Page X of Y footers
  const pdfWrappedDoiAndRunningHeaders = [
    "Simon, N. (1968). Languages of lab: An approach to a theory of sym-",
    "bols. Bobbs-Merrill.",
    "JOURNAL OF COGNITION AND LAB CRITICISM",
    "Page 17 of 23",
    "Sweller, G. E., & Bloom, P. (2012). Lab and cognition: The importance of originals in judg-",
    "ments of value. Journal of Experimental Psychology: General, 141(3), 558–569.",
    "https://doi.org/10.1037/a0026035",
    "Ostrom, M. (2018). Digital lab as monetised graphics: Enforcing intellectual property on the block-",
    "chain. Philosophy & Technology, 31(1), 15–41.",
  ].join("\n");
  const pdfParsed = core.parseBibliographyBlock(pdfWrappedDoiAndRunningHeaders);
  assert.equal(pdfParsed.length, 3);
  assert.equal(pdfParsed[0].firstAuthor, "Simon");
  assert.equal(pdfParsed[0].doi, "");
  assert.ok(!/JOURNAL OF COGNITION/i.test(pdfParsed[0].cleaned));
  assert.equal(pdfParsed[1].firstAuthor, "Sweller");
  assert.equal(pdfParsed[1].doi, "10.1037/a0026035");
  assert.equal(pdfParsed[2].firstAuthor, "Ostrom");
  assert.equal(pdfParsed[2].doi, "");
});

test("extractFrontierSeedsFromObjectives skips disarmed objectives and mergeActiveFrontierSeeds handles dismiss, override, restore & custom seeds", () => {
  const objectives = [
    { id: "obj_load", name: "Cognitive Load", keywords: ["cognitive load", "working memory"], enabled: true },
    { id: "obj_disabled", name: "Disarmed Objective", keywords: ["legacy"], enabled: false },
    { id: "obj_sleep", name: "Sleep Consolidation", keywords: ["sleep spindles", "memory consolidation"] },
  ];
  const extracted = core.extractFrontierSeedsFromObjectives(objectives);
  assert.equal(extracted.length, 2);
  assert.equal(extracted[0].id, "obj_load");
  assert.equal(extracted[1].id, "obj_sleep");

  const merged = core.mergeActiveFrontierSeeds(extracted, {
    dismissedIds: ["obj_sleep"],
    overrides: { obj_load: { label: "Working Memory & Load", query: "cognitive load OR working memory" } },
    customSeeds: [{ id: "custom_hci", label: "Distributed Cognition", query: "distributed cognition OR external representations" }],
  });
  assert.equal(merged.totalObjectiveCount, 2);
  assert.equal(merged.dismissedCount, 1);
  assert.equal(merged.visibleSeeds.length, 2);
  assert.equal(merged.visibleSeeds[0].id, "obj_load");
  assert.equal(merged.visibleSeeds[0].label, "Working Memory & Load");
  assert.equal(merged.visibleSeeds[0].query, "cognitive load OR working memory");
  assert.equal(merged.visibleSeeds[1].id, "custom_hci");
  assert.equal(merged.visibleSeeds[1].isCustom, true);
});

test("extractPdfPageLinesForBibliography, extractBibliographySectionFromText, and 200-entry parseBibliographyBlock harvest 2-column & large bibliographies", () => {
  const twoColItems = [
    { str: "References", transform: [1, 0, 0, 11, 48, 740], width: 65, height: 11 },
    { str: "Sweller, J. (1988). Cognitive load during", transform: [1, 0, 0, 9.5, 48, 718], width: 195, height: 9.5 },
    { str: "Kahneman, D., & Tversky, A. (1979). Prospect", transform: [1, 0, 0, 9.5, 320, 718], width: 210, height: 9.5 },
    { str: "problem solving. Cognitive Science, 12(2), 257-285.", transform: [1, 0, 0, 9.5, 66, 706], width: 205, height: 9.5 },
    { str: "theory. Econometrica, 47(2), 263-291.", transform: [1, 0, 0, 9.5, 338, 706], width: 180, height: 9.5 },
    { str: "Ostrom, E. (1990). Governing the commons.", transform: [1, 0, 0, 9.5, 48, 692], width: 190, height: 9.5 },
    { str: "Vaswani, A., et al. (2017). Attention is all you need.", transform: [1, 0, 0, 9.5, 320, 692], width: 215, height: 9.5 },
    { str: "Cambridge University Press.", transform: [1, 0, 0, 9.5, 66, 680], width: 140, height: 9.5 },
    { str: "Advances in Neural Information Processing Systems, 30.", transform: [1, 0, 0, 9.5, 338, 680], width: 215, height: 9.5 },
    { str: "Baddeley, A. (2003). Working memory: Looking back.", transform: [1, 0, 0, 9.5, 48, 666], width: 205, height: 9.5 },
    { str: "Simon, H. A. (1955). A behavioral model of choice.", transform: [1, 0, 0, 9.5, 320, 666], width: 205, height: 9.5 },
    { str: "Nature Reviews Neuroscience, 4(10), 829-839.", transform: [1, 0, 0, 9.5, 66, 654], width: 195, height: 9.5 },
    { str: "Quarterly Journal of Economics, 69(1), 99-118.", transform: [1, 0, 0, 9.5, 338, 654], width: 195, height: 9.5 },
  ];
  const pageText = core.extractPdfPageLinesForBibliography(twoColItems, 612);
  const docWithTocAndAppendix = [
    "Table of Contents",
    "7. References ................ 18",
    "1. Introduction",
    "Working memory constraints shape instructional design (Sweller, 1988).",
    pageText,
    "Appendix A",
    "Supplementary stimulus table 1.",
  ].join("\n");
  const harvested = core.extractBibliographySectionFromText(docWithTocAndAppendix);
  assert.equal(harvested.foundHeading, true);
  assert.equal(harvested.headingText, "References");
  assert.ok(!/Appendix A|Supplementary stimulus/i.test(harvested.sectionText));

  const parsed = core.parseBibliographyBlock(harvested.sectionText, { maxEntries: 200 });
  assert.equal(parsed.length, 6);
  assert.equal(parsed[0].firstAuthor, "Sweller");
  assert.equal(parsed[1].firstAuthor, "Ostrom");
  assert.equal(parsed[2].firstAuthor, "Baddeley");
  assert.equal(parsed[3].firstAuthor, "Kahneman");
  assert.equal(parsed[4].firstAuthor, "Vaswani");
  assert.equal(parsed[5].firstAuthor, "Simon");

  const manyRefs = Array.from({ length: 65 }, (_, idx) => `${idx + 1}. Author${idx + 1}, A. (${1960 + (idx % 60)}). Empirical study number ${idx + 1}. Journal of Testing, ${idx + 1}(1), 1-10.`).join("\n");
  const parsed65 = core.parseBibliographyBlock(manyRefs, { maxEntries: 200 });
  assert.equal(parsed65.length, 65);
});

test("Wave A [A1, A2, A9, C1/C2, Step 5, C4, C5]: similarity-verified Chaser, proper-name preservation, 0% active gauge, OpenAlex pagination, harvester & exporters", () => {
  // A1: Ostrom (1990) rejects 1992 Finnish "Kirjat" review and selects genuine book
  const ostromParsed = core.parseSelectedReferenceText(
    "#3 Ostrom, E. (1990). Governing the commons: The evolution of institutions for collective action. Cambridge University Press."
  );
  const urls = core.buildCitationChaserLookupUrls(ostromParsed);
  assert.match(urls.crossrefUrl, /&rows=5/);
  assert.match(urls.openAlexUrl, /&per_page=5/);

  const crKirjatJson = {
    message: {
      items: [
        {
          type: "journal-article",
          DOI: "10.1234/finnish.1992.99",
          title: ["Kirjat"],
          "container-title": ["Politiikka"],
          issued: { "date-parts": [[1992]] },
          author: [{ given: "Matti", family: "Virtanen" }],
        },
      ],
    },
  };
  assert.equal(
    core.parseCitationChaserCandidate(crKirjatJson, "crossref", { parsedEntry: ostromParsed }),
    null
  );
  const rawKirjat = core.parseCitationChaserCandidate(crKirjatJson, "crossref");
  assert.equal(core.scoreCitationChaserCandidate(rawKirjat, ostromParsed).accepted, false);

  const oaOstromJson = {
    results: [
      {
        id: "https://openalex.org/W2123456789",
        display_name: "Governing the Commons: The Evolution of Institutions for Collective Action",
        type: "book",
        publication_year: 1990,
        doi: "https://doi.org/10.1017/cbo9780511807763",
        cited_by_count: 48200,
        authorships: [{ author: { display_name: "Elinor Ostrom" } }],
        primary_location: { source: { display_name: "Cambridge University Press" } },
      },
    ],
  };
  const oaCand = core.parseCitationChaserCandidate(oaOstromJson, "openalex", { parsedEntry: ostromParsed });
  const best = core.selectBestCitationChaserCandidate([rawKirjat, oaCand], ostromParsed);
  assert.ok(best);
  assert.equal(best.openAlexId, "W2123456789");
  assert.equal(best.itemType, "book");

  // A2: Preserve proper names in sentence-case titles + alphanumeric codes
  assert.equal(core.isAllCapsAcronym("T01"), true);
  assert.equal(core.isAllCapsAcronym("COVID19"), true);
  assert.equal(
    core.toApa7SentenceCase("Eye movements and beauty: Fernand Léger and visual perception").proposed,
    "Eye movements and beauty: Fernand Léger and visual perception"
  );
  assert.equal(
    core.toApa7SentenceCase("One of the world's most famous works by Damien Hirst").proposed,
    "One of the world's most famous works by Damien Hirst"
  );

  // A9: Gauge renders 0% + 0/3 OWNED when total > 0 and oaPct === 0
  const zeroGauge = core.renderFrontierTelemetryGaugeSVG({ total: 3, oaPct: 0, mode: "chaser" }, "dark");
  assert.match(zeroGauge, /0%/);
  assert.match(zeroGauge, /0\/3 OWNED/);
  assert.equal(zeroGauge.includes("STANDBY"), false);

  // C1 & C2: Pagination & response meta
  assert.match(core.buildOpenAlexFrontierUrl("cognition", { days: 3650, page: 3 }), /&page=3\b/);
  assert.match(core.buildOpenAlexFrontierUrl("cognition", { fromYear: 2019 }), /from_publication_date:2019-01-01/);
  assert.deepEqual(
    core.extractOpenAlexResponseMeta({ meta: { count: 90, page: 1, per_page: 25 } }, 25),
    { totalCount: 90, page: 1, perPage: 25, hasMore: true }
  );

  // Step 5, C4, C5: Harvester + Fallback Builder + Exporters
  const lib = [
    {
      key: "SWEL88",
      citekey: "sweller1988",
      title: "Cognitive load during problem solving: Effects on learning",
      creators: "Sweller, J.",
      year: "1988",
      doi: "10.1207/s15516709cog1202_4",
      hasPdf: true,
      notePath: "_Literature_Notes/@sweller1988.md",
      readingTier: "Tier 1",
    },
  ];
  const doc = [
    "Working memory load shapes problem solving (Sweller, 1988) and commons governance (Ostrom, 1990).",
    "References",
    "Sweller, J. (1988). Cognitive load during problem solving: Effects on learning. Cognitive Science, 12(2), 257-285. https://doi.org/10.1207/s15516709cog1202_4",
    "Ostrom, E. (1990). Governing the commons: The evolution of institutions for collective action. Cambridge University Press.",
  ].join("\n");
  const harvested = core.harvestDocumentReferences(doc, { libraryItems: lib });
  assert.equal(harvested.totalParsed, 2);
  assert.equal(harvested.ownedCount, 1);
  assert.equal(harvested.entries[0].inTextCount, 1);
  assert.equal(harvested.entries[0].libraryStatus.hasLitNote, true);
  assert.equal(harvested.entries[1].inTextCount, 1);

  const fb = core.buildFallbackCandidateFromParsedEntry(harvested.entries[1], { applyApa7Title: true });
  assert.equal(fb.itemType, "book");
  assert.equal(fb.source, "parsed-bibliography");
  assert.match(core.formatCandidatesBibtex([fb]), /@book\{ostrom1990governing,/);
  assert.match(core.formatCandidatesRis([fb]), /TY  - BOOK/);
  assert.match(core.formatCandidatesApa7([fb]), /Ostrom, E\. \(1990\)\./);
  assert.match(core.formatChaserAuditMD(harvested.entries, { source: "Paper.pdf", date: "2027-01-01" }), /In Library \(\$0\.00\) \| 1/);
});
