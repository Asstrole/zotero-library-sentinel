/* Library Sentinel — Pure-JS Core Engine (Layer 0)
 * Shared 2-way cmp -s byte-identical core between:
 *   - obsidian-taxonomy-zotero-sync/src/core/sentinel-core.js
 *   - zotero-library-sentinel/addon/content/sentinel-core.js
 * Zero DOM, zero Node built-ins, zero network globals, zero regex lookbehinds (iOS < 16.4 safe).
 * Exports module.exports (for Node / esbuild) and globalThis.LibrarySentinelCore.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.LibrarySentinelCore = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this, function () {
  "use strict";

  const CORE_VERSION = "1.3.0";
  const SENTINEL_PLUGIN_ID = "zotero-library-sentinel";

  const SCHOLARLY_ITEM_TYPES = new Set([
    "journalArticle",
    "book",
    "bookSection",
    "conferencePaper",
    "thesis",
    "report",
    "preprint",
    "magazineArticle",
    "newspaperArticle",
    "webpage",
  ]);

  const ACRONYM_LIST = [
    "NFT", "NFTs", "AI", "AGI", "LLM", "LLMs", "NLP", "ML", "DL", "GAN", "GANs", "CNN", "RNN",
    "MRI", "fMRI", "EEG", "MEG", "ERP", "DNA", "RNA", "PCR", "COVID-19", "SARS-CoV-2", "HIV", "AIDS",
    "PRISMA", "TARCiS", "APA", "MLA", "CMOS", "ISO", "IEEE", "ACM", "PDF", "PDFs", "HTML", "CSS",
    "SVG", "XML", "JSON", "CSV", "TSV", "DOI", "DOIs", "URL", "URLs", "URI", "URIs", "API", "APIs",
    "HTTP", "HTTPS", "IPFS", "DID", "VR", "AR", "XR", "MR", "3D", "2D", "HD", "4K", "UI", "UX",
    "USA", "US", "UK", "EU", "UN", "UNESCO", "WHO", "FDA", "CDC", "NIH", "NSF", "IRB", "GDPR",
    "PhD", "MFA", "EdD", "MD", "BA", "MA", "BS", "MS", "SES", "IQ", "EQ", "PTSD", "ADHD", "ASD",
    "RCT", "RCTs", "SEM", "ANOVA", "MANOVA", "PCA", "HCI", "STEM", "STEAM", "DAO", "DAOs", "DeFi",
    "ERC-721", "ERC-1155", "E-Ink", "OCR", "RAG", "SDK", "CLI", "SQL", "IDE", "OS", "CPU", "GPU",
    "GDP", "ROI", "CEO", "CTO", "NGO", "NGOs", "BBC", "CNN", "MIT", "NYU", "UCLA", "SCAD", "MoMA",
    "GIS", "IoT", "V2X", "EFL", "LSTM", "Bi-LSTM", "ESP32",
  ];

  const PROPER_NOUN_LIST = [
    "Zotero", "Obsidian", "Markdown", "JavaScript", "TypeScript", "Python", "LaTeX", "BibTeX",
    "Bayesian", "Boolean", "Gaussian", "Cartesian", "Euclidean", "Kantian", "Hegelian", "Platonic",
    "Socratic", "Aristotelian", "Nietzschean", "Heideggerian", "Foucauldian", "Derridean",
    "Deleuzian", "Benjaminian", "Adornian", "Freudian", "Jungian", "Lacanian", "Piagetian",
    "Vygotskian", "Darwinian", "Einsteinian", "Newtonian", "Marxist", "Weberian", "Habermasian",
    "Bourdieu", "Benjamin", "Baudrillard", "Plato", "Aristotle", "Kant", "Hegel", "Foucault",
    "Derrida", "Wittgenstein", "Heidegger", "Nietzsche", "Descartes", "Husserl", "Merleau-Ponty",
    "Sartre", "Deleuze", "Guattari", "Simondon", "Latour", "Haraway", "Goodman", "Danto", "Dutton",
    "Benjamin's", "Plato's", "Kant's", "Hegel's", "Foucault's", "Derrida's", "Danto's",
    "English", "French", "German", "Spanish", "Portuguese", "Italian", "Latin", "Greek",
    "Chinese", "Japanese", "Korean", "Arabic", "Russian", "Hebrew", "Dutch", "Swedish",
    "American", "North American", "Latin American", "European", "African", "Asian", "Australian",
    "British", "Canadian", "Brazilian", "Japanese", "Chinese", "Indian", "Korean", "Mexican",
    "Internet", "Web", "Web2", "Web3", "Ethereum", "Bitcoin", "Solana", "Tezos", "OpenSea",
    "Metaverse", "Wikipedia", "YouTube", "Google", "Apple", "Microsoft", "Meta", "Twitter",
    "Instagram", "TikTok", "Reddit", "GitHub", "OpenAlex", "Crossref", "PubMed", "Scopus",
    "arXiv", "bioRxiv", "medRxiv", "PsyArXiv", "SocArXiv", "ChemRxiv", "SSRN", "OSF",
    "iPad", "iPhone", "macOS", "iOS", "Android", "Linux", "Fedora", "Windows", "Kindle",
    "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday",
    "January", "February", "March", "April", "May", "June", "July", "August",
    "September", "October", "November", "December",
    "Renaissance", "Enlightenment", "Baroque", "Modernism", "Postmodernism", "Bauhaus",
    "Dada", "Surrealism", "Fluxus", "Impressionism", "Cubism", "Victorian", "Cold War",
    "Europe", "America", "Asia", "Africa", "Australia", "London", "Paris", "New York", "Tokyo",
    "Berlin", "Venice", "Florence", "Rome", "Athens", "Beijing", "Silicon Valley",
    "Luxembourg", "Italy", "Tuscany", "Austria", "Switzerland", "Netherlands", "Belgium", "Poland",
    "Turkey", "Türkiye", "Indonesia", "Java", "Central Java", "Malaysia", "Singapore", "Taiwan",
    "Vietnam", "Thailand", "Nigeria", "Kenya", "South Africa", "Argentina", "Chile", "Colombia",
    "Christie's", "Sotheby's", "Beeple", "Pak", "Warhol", "Duchamp", "Rothko", "Monet", "Picasso",
    "Belmont Report", "Helsinki", "Nuremberg",
  ];

  const MINOR_WORDS = new Set([
    "a", "an", "and", "as", "at", "but", "by", "for", "if", "in", "nor", "of", "on", "or",
    "per", "so", "the", "to", "up", "via", "vs", "vs.", "yet", "from", "into", "over", "with",
    "near", "upon", "off", "out",
  ]);

  const ROMAN_NUMERAL_RE = /^(?:I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)$/;

  const ACRONYM_MAP = new Map();
  for (let i = 0; i < ACRONYM_LIST.length; i++) {
    ACRONYM_MAP.set(ACRONYM_LIST[i].toLowerCase(), ACRONYM_LIST[i]);
  }

  const PROPER_NOUN_MAP = new Map();
  for (let i = 0; i < PROPER_NOUN_LIST.length; i++) {
    const p = PROPER_NOUN_LIST[i];
    if (p.indexOf(" ") === -1) PROPER_NOUN_MAP.set(p.toLowerCase(), p);
  }

  // Build pre-compiled multi-word proper noun rules once at module load (avoids 90k regex compiles on 18k-item libraries).
  const MULTI_PROPER_NOUNS = PROPER_NOUN_LIST.filter((p) => p.indexOf(" ") !== -1);
  const MULTI_PROPER_NOUN_RULES = MULTI_PROPER_NOUNS.map((mp) => ({
    mp,
    rx: new RegExp("\\b" + mp.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "gi"),
  }));

  const PREPRINT_RULES = [
    { server: "arXiv", doiPrefix: "10.48550/arxiv", urlRx: /arxiv\.org\//i, venueRx: /\barxiv\b/i },
    { server: "bioRxiv", doiPrefix: "10.1101/", urlRx: /biorxiv\.org\//i, venueRx: /\bbiorxiv\b/i },
    { server: "medRxiv", doiPrefix: "10.1101/", urlRx: /medrxiv\.org\//i, venueRx: /\bmedrxiv\b/i },
    { server: "PsyArXiv", doiPrefix: "10.31234/", urlRx: /psyarxiv\.com\//i, venueRx: /\bpsyarxiv\b/i },
    { server: "SocArXiv", doiPrefix: "10.31235/", urlRx: /socarxiv|osf\.io\/preprints\/socarxiv/i, venueRx: /\bsocarxiv\b/i },
    { server: "OSF Preprints", doiPrefix: "10.31219/", urlRx: /osf\.io\/preprints/i, venueRx: /\bosf\s+preprints\b/i },
    { server: "SSRN", doiPrefix: "10.2139/ssrn", urlRx: /ssrn\.com\//i, venueRx: /\bssrn\b/i },
    { server: "ChemRxiv", doiPrefix: "10.26434/chemrxiv", urlRx: /chemrxiv\.org\//i, venueRx: /\bchemrxiv\b/i },
    { server: "Research Square", doiPrefix: "10.21203/rs", urlRx: /researchsquare\.com\//i, venueRx: /\bresearch\s+square\b/i },
  ];

  // ── Normalization Helpers ─────────────────────────────────────────────────

  function normalizeDoi(raw) {
    let s = String(raw || "").trim();
    if (!s) return "";
    s = s.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "");
    s = s.replace(/^doi\s*:\s*/i, "");
    s = s.replace(/[.,;)\]]+$/, "").trim().toLowerCase();
    return /^10\.\d{4,9}\//.test(s) ? s : "";
  }

  function normalizeTitleKey(title) {
    let s = String(title || "");
    if (typeof s.normalize === "function") {
      s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    }
    return s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]+/gu, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function tokenizeTitle(title) {
    const key = normalizeTitleKey(title);
    if (!key) return [];
    const raw = key.split(" ");
    const out = [];
    for (let i = 0; i < raw.length; i++) {
      const t = raw[i];
      if (t.length >= 2 && !MINOR_WORDS.has(t)) out.push(t);
    }
    return out;
  }

  function titleJaccardSimilarity(a, b) {
    const ta = new Set(tokenizeTitle(a));
    const tb = new Set(tokenizeTitle(b));
    if (!ta.size || !tb.size) return 0;
    let inter = 0;
    ta.forEach((tok) => {
      if (tb.has(tok)) inter += 1;
    });
    const union = ta.size + tb.size - inter;
    return union > 0 ? inter / union : 0;
  }

  const DOTTED_INITIALISM_RE = /^(?:[A-Z]\.){2,}$/;
  const DEGREE_ABBR_MAP = new Map([
    ["ph.d.", "Ph.D."],
    ["ed.d.", "Ed.D."],
    ["m.d.", "M.D."],
    ["j.d.", "J.D."],
    ["m.f.a.", "M.F.A."],
    ["m.s.", "M.S."],
    ["m.a.", "M.A."],
    ["b.a.", "B.A."],
    ["b.s.", "B.S."],
    ["d.phil.", "D.Phil."],
    ["psy.d.", "Psy.D."],
  ]);
  const META_PREFIX_SUFFIX_RE = /^(?:analysis|analyses|analytic|analytical|ethnography|ethnographies|synthesis|syntheses|regression|regressions|cognitive|cognition|theory|theories|theoretical|review|reviews|study|studies|narrative|level|data|model|models|modeling|modelling|learning|discourse|critique|reflection|framing)$/i;

  function capitalizeFirstLetter(str) {
    const s = String(str || "");
    const m = /\p{L}/u.exec(s);
    if (!m) return s;
    const idx = m.index;
    const ch = m[0];
    return s.slice(0, idx) + ch.toUpperCase() + s.slice(idx + ch.length);
  }

  function isMixedCaseIdentifier(word) {
    if (!word || word.length < 2) return false;
    // Examples: iPad, iPhone, fMRI, arXiv, bioRxiv, LaTeX, Web3, OpenAlex, eBooks
    const hasInnerUpper = /^[a-z]+[A-Z][A-Za-z0-9]*$/.test(word);
    const hasCamelBrand = /^[A-Z][a-z]+[A-Z][A-Za-z0-9]*$/.test(word);
    return hasInnerUpper || hasCamelBrand;
  }

  function isAllCapsAcronym(word) {
    if (!word) return false;
    // e.g. NFT, AI, COVID-19, ERC-721, GIS–ML, V2X, NFTs (trailing lowercase plural 's'), U.S.A., U.K.
    if (DOTTED_INITIALISM_RE.test(word)) return true;
    if (/^[A-Z]{2,}s?$/.test(word)) return true;
    if (/^[A-Z0-9]{2,}(?:[-–—][A-Z0-9]+)+$/.test(word) && /[A-Z]/.test(word)) return true;
    if (/^[0-9]+[A-Z]+$/.test(word)) return true;
    return false;
  }

  function buildExtraProperNounMap(extraList) {
    const m = new Map();
    if (!extraList) return m;
    const arr = Array.isArray(extraList)
      ? extraList
      : String(extraList).split(/[,;\n]+/);
    for (let i = 0; i < arr.length; i++) {
      const w = String(arr[i] || "").trim();
      if (w) m.set(w.toLowerCase(), w);
    }
    return m;
  }

  function convertSingleToken(coreWord, opts) {
    const forceCap = Boolean(opts && opts.forceCap);
    const isAllCapsTitle = Boolean(opts && opts.isAllCapsTitle);
    const extraMap = (opts && opts.extraMap) || null;
    const prevWordCap = Boolean(opts && opts.prevWordCap);
    const suppressMetaBrand = Boolean(opts && opts.suppressMetaBrand);

    if (!coreWord) return coreWord;
    if (/^\uE020\d+\uE021$/.test(coreWord)) return coreWord;
    const low = coreWord.toLowerCase();
    if (low === "i") return "I";

    if (extraMap && extraMap.has(low)) {
      const custom = extraMap.get(low);
      return forceCap ? capitalizeFirstLetter(custom) : custom;
    }
    if (DEGREE_ABBR_MAP.has(low)) {
      return DEGREE_ABBR_MAP.get(low);
    }
    if (DOTTED_INITIALISM_RE.test(coreWord)) {
      return coreWord;
    }
    if (ACRONYM_MAP.has(low)) {
      return ACRONYM_MAP.get(low);
    }
    if (PROPER_NOUN_MAP.has(low) && !(suppressMetaBrand && low === "meta")) {
      return PROPER_NOUN_MAP.get(low);
    }

    // Handle possessives like "Kant's", "NFT's", or "U.S.A.'s"
    const possMatch = /^(.+)('s|\u2019s)$/i.exec(coreWord);
    if (possMatch) {
      const base = convertSingleToken(possMatch[1], {
        forceCap,
        isAllCapsTitle,
        extraMap,
        prevWordCap,
        suppressMetaBrand,
      });
      return base + possMatch[2].toLowerCase();
    }

    // Handle hyphenated / en-dashed / em-dashed words: keep first half capitalized if forceCap; preserve acronyms in each segment
    if (/[-–—]/.test(coreWord) && (isAllCapsTitle || !/^[A-Z0-9]+[-–—][A-Z0-9]+$/.test(coreWord))) {
      const segs = coreWord.split(/([-–—])/);
      const wordParts = segs.filter((_, idx) => idx % 2 === 0);
      const isMetaPrefixCompound =
        wordParts.length >= 2 &&
        wordParts[0].toLowerCase() === "meta" &&
        META_PREFIX_SUFFIX_RE.test(wordParts[1]);
      const outSegs = [];
      let wordIdx = 0;
      for (let i = 0; i < segs.length; i++) {
        if (i % 2 === 1) {
          outSegs.push(segs[i]);
        } else {
          outSegs.push(
            convertSingleToken(segs[i], {
              forceCap: wordIdx === 0 && forceCap,
              isAllCapsTitle,
              extraMap,
              prevWordCap: wordIdx > 0 ? false : prevWordCap,
              suppressMetaBrand: wordIdx === 0 && isMetaPrefixCompound,
            })
          );
          wordIdx += 1;
        }
      }
      return outSegs.join("");
    }

    // Preserve Roman numerals following a word like "Part II", "Phase III", "Study IV"
    if (prevWordCap && !isAllCapsTitle && ROMAN_NUMERAL_RE.test(coreWord)) {
      return coreWord;
    }

    // When original title is NOT all-caps, preserve acronyms & mixed-case identifiers
    if (!isAllCapsTitle) {
      if (isAllCapsAcronym(coreWord)) return coreWord;
      if (isMixedCaseIdentifier(coreWord)) return coreWord;
    } else if (/^(?:COVID|SARS|NFT|LLM|MRI|EEG|DNA|RNA|API|URL|DOI|PDF|HTML|SVG|UI|UX|VR|AR|XR)$/.test(coreWord)) {
      return coreWord;
    }

    return forceCap ? capitalizeFirstLetter(low) : low;
  }

  // ── APA 7 Sentence-Case Linter ────────────────────────────────────────────

  function toApa7SentenceCase(rawTitle, opts) {
    const original = String(rawTitle || "").trim();
    if (!original) {
      return { original: "", proposed: "", changed: false, issues: [] };
    }
    const extraMap = buildExtraProperNounMap(opts && opts.extraProperNouns);
    const issues = [];
    let working = original;

    // Mask $$...$$ display math and $...$ inline math spans verbatim during casing (zero lookbehinds)
    const mathTokens = [];
    const maskMath = (span) => {
      const idx = mathTokens.length;
      mathTokens.push(span);
      return "\uE020" + idx + "\uE021";
    };
    working = working.replace(/\$\$[\s\S]+?\$\$/g, maskMath);
    working = working.replace(/\$(?:[^$\s\n]|[^$\s\n][^$\n]*[^$\s\n])\$/g, maskMath);

    // Strip redundant trailing period on titles (preserve '?', '!', '...', dotted initialisms & degrees)
    if (
      /[^.\s]\.$/.test(working) &&
      !/(?:[A-Z]\.){2,}$/.test(working) &&
      !/\b(?:etc|al|e\.g|i\.e|U\.S|U\.S\.A|U\.K|Ph\.D|Ed\.D|M\.D|J\.D|M\.F\.A|vs|Jr|Sr|Dr|Mr|Mrs|Ms|Inc|Ltd|Co)\.$/i.test(working)
    ) {
      working = working.slice(0, -1).trim();
      issues.push("trailing-period");
    }

    const alphaChars = working.replace(/[^\p{L}]/gu, "");
    const upperChars = working.replace(/[^\p{Lu}]/gu, "");
    const isAllCapsTitle = alphaChars.length >= 8 && upperChars.length / alphaChars.length >= 0.85;
    if (isAllCapsTitle) issues.push("all-caps");

    // Tokenize while keeping exact whitespace and punctuation separators intact
    const tokenRe = /([(\["'\u201C\u2018]*)([^\s]+?)([)\]"'\u201D\u2019.,;:!?\u2014]*)(?=\s|$)/g;
    // Wait — avoid lookahead issues? Lookahead (?=\s|$) is ES3-safe (only lookbehinds are banned).
    let match;
    let out = "";
    let lastEnd = 0;
    let forceCap = true;
    let afterColon = false;
    let prevWordRaw = "";
    let capCount = 0;
    let lowerContentCount = 0;
    let sawSubtitleLower = false;

    while ((match = tokenRe.exec(working)) !== null) {
      if (match.index > lastEnd) out += working.slice(lastEnd, match.index);
      const leadPunct = match[1] || "";
      let coreWord = match[2] || "";
      let trailPunct = match[3] || "";

      // Keep trailing dot attached to dotted initialisms (U.S.A., U.K.) and degrees (Ph.D., Ed.D., M.D.)
      if (trailPunct.startsWith(".")) {
        const withDot = coreWord + ".";
        if (DOTTED_INITIALISM_RE.test(withDot) || DEGREE_ABBR_MAP.has(withDot.toLowerCase())) {
          coreWord = withDot;
          trailPunct = trailPunct.slice(1);
        }
      }

      // Check standalone em-dash or terminal punctuation separator
      if (coreWord === "\u2014" || coreWord === "--" || coreWord === "?" || coreWord === "!" || coreWord === ":") {
        out += leadPunct + coreWord + trailPunct;
        forceCap = true;
        afterColon = coreWord === ":" || coreWord === "\u2014" || coreWord === "--";
        prevWordRaw = coreWord;
        lastEnd = match.index + match[0].length;
        continue;
      }

      if (afterColon && /^\p{Ll}/u.test(coreWord) && !isMixedCaseIdentifier(coreWord)) {
        sawSubtitleLower = true;
      }

      const prevWordCap = /^(?:Part|Phase|Study|Volume|Vol\.?|Chapter|Section|Edition|Study|Experiment|Series|Paper|Essay|Act|Book)$/i.test(prevWordRaw);
      const converted = convertSingleToken(coreWord, {
        forceCap,
        isAllCapsTitle,
        extraMap,
        prevWordCap,
      });

      if (!forceCap && !MINOR_WORDS.has(coreWord.toLowerCase()) && /^\p{Lu}\p{Ll}{2,}$/u.test(coreWord)) {
        if (!PROPER_NOUN_MAP.has(coreWord.toLowerCase()) && !extraMap.has(coreWord.toLowerCase())) {
          capCount += 1;
        }
      } else if (!forceCap && !MINOR_WORDS.has(coreWord.toLowerCase()) && /^\p{Ll}{3,}$/u.test(coreWord)) {
        lowerContentCount += 1;
      }

      out += leadPunct + converted + trailPunct;
      prevWordRaw = coreWord;

      // Trigger capitalization after colon, question mark, exclamation mark, or em-dash
      if (/[:!?\u2014]$/.test(trailPunct) || coreWord.slice(-1) === ":") {
        forceCap = true;
        afterColon = trailPunct.indexOf(":") !== -1 || coreWord.slice(-1) === ":" || trailPunct.indexOf("\u2014") !== -1;
      } else {
        forceCap = false;
        afterColon = false;
      }
      lastEnd = match.index + match[0].length;
    }
    if (lastEnd < working.length) out += working.slice(lastEnd);

    // Restore multi-word proper nouns cleanly (case-insensitive boundary match)
    for (let i = 0; i < MULTI_PROPER_NOUN_RULES.length; i++) {
      const rule = MULTI_PROPER_NOUN_RULES[i];
      out = out.replace(rule.rx, rule.mp);
    }

    // Restore masked math spans verbatim
    if (mathTokens.length > 0) {
      out = out.replace(/\uE020(\d+)\uE021/g, (_m, idx) => mathTokens[Number(idx)] || "");
      working = working.replace(/\uE020(\d+)\uE021/g, (_m, idx) => mathTokens[Number(idx)] || "");
    }

    if (sawSubtitleLower) issues.push("subtitle-lowercase");
    if (!isAllCapsTitle && capCount >= 2 && capCount >= lowerContentCount) {
      issues.push("title-case");
    } else if (!isAllCapsTitle && out !== working && issues.length === 0) {
      issues.push("capitalization");
    }

    const changed = out !== original;
    return {
      original,
      proposed: out,
      changed,
      issues: changed ? (issues.length ? issues : ["capitalization"]) : [],
    };
  }

  function extractYearNum(raw) {
    const m = /\b(1[5-9]\d{2}|20\d{2})\b/.exec(String(raw || ""));
    return m ? Number(m[1]) : 0;
  }

  function lintApa7Title(item, opts) {
    const it = item || {};
    const itemType = String(it.itemType || "document").trim();
    const isScholarly = SCHOLARLY_ITEM_TYPES.has(itemType);
    const title = String(it.title || "").trim();
    const res = isScholarly ? toApa7SentenceCase(title, opts) : { original: title, proposed: title, changed: false, issues: [] };

    const metadataGaps = [];
    const yearStr = String(it.year || it.date || "").trim();
    const yearNum = extractYearNum(yearStr);
    const creatorsStr = String(it.creators || "").trim();
    const doi = normalizeDoi(it.doi);
    const venue = String(it.publicationTitle || it.publisher || "").trim();

    if (isScholarly) {
      if (!yearNum) metadataGaps.push("missing-year");
      if (!creatorsStr || creatorsStr === "Unknown creator") metadataGaps.push("missing-creators");
      if (itemType === "journalArticle" && yearNum >= 2000 && !doi) metadataGaps.push("missing-doi");
      if ((itemType === "journalArticle" || itemType === "conferencePaper") && !venue) metadataGaps.push("missing-venue");
    }

    let severity = "ok";
    if (res.changed || metadataGaps.indexOf("missing-year") !== -1 || metadataGaps.indexOf("missing-creators") !== -1) {
      severity = "warn";
    } else if (metadataGaps.length > 0) {
      severity = "info";
    }

    return {
      id: String(it.id || it.key || ""),
      key: String(it.key || ""),
      libraryScope: String(it.libraryScope || "users/0"),
      citekey: String(it.citekey || ""),
      itemType,
      year: yearNum ? String(yearNum) : "",
      creators: creatorsStr,
      title,
      proposedTitle: res.proposed,
      titleChanged: res.changed,
      titleIssues: res.issues,
      metadataGaps,
      severity,
    };
  }

  // ── Preprint Detection & Published Upgrade Planning ───────────────────────

  function buildPublishedLookupUrl(title, opts) {
    const clean = String(title || "").trim();
    if (!clean) return "";
    const provider = (opts && opts.provider) === "openalex" ? "openalex" : "crossref";
    const mailto = opts && opts.mailto ? String(opts.mailto).trim() : "";
    if (provider === "openalex") {
      let url = "https://api.openalex.org/works?search=" + encodeURIComponent(clean) + "&per-page=5";
      if (mailto) url += "&mailto=" + encodeURIComponent(mailto);
      return url;
    }
    let url = "https://api.crossref.org/works?query.title=" + encodeURIComponent(clean) + "&rows=5";
    if (mailto) url += "&mailto=" + encodeURIComponent(mailto);
    return url;
  }

  function extractPreprintId(server, doi, url, extra) {
    const combined = [doi, url, extra].join(" ");
    if (server === "arXiv") {
      const m = /arxiv[:/.\s]*(\d{4}\.\d{4,5}(?:v\d+)?)/i.exec(combined);
      if (m) return m[1];
    }
    if (server === "SSRN") {
      const m = /(?:abstract(?:_id)?=|ssrn\.)(\d{5,9})/i.exec(combined);
      if (m) return "SSRN-" + m[1];
    }
    if (doi) return doi;
    return "";
  }

  function detectPreprintSource(item, opts) {
    const it = item || {};
    const itemType = String(it.itemType || "").trim();
    const doi = normalizeDoi(it.doi);
    const url = String(it.url || "").trim();
    const venue = String(it.publicationTitle || "").trim();
    const extra = String(it.extra || "").trim();
    const combinedVenue = venue + " " + extra;

    let server = "";
    for (let i = 0; i < PREPRINT_RULES.length; i++) {
      const rule = PREPRINT_RULES[i];
      if (doi && doi.indexOf(rule.doiPrefix) === 0) {
        server = rule.server;
        // Distinguish bioRxiv vs medRxiv which share 10.1101/
        if (rule.doiPrefix === "10.1101/") {
          if (/medrxiv/i.test(url + " " + combinedVenue)) server = "medRxiv";
          else if (/biorxiv/i.test(url + " " + combinedVenue)) server = "bioRxiv";
          else if (itemType !== "preprint" && !/biorxiv|medrxiv/i.test(url + " " + combinedVenue)) {
            server = ""; // Regular Cold Spring Harbor journal article with 10.1101/
          }
        }
        if (server) break;
      }
      if (url && rule.urlRx.test(url)) {
        server = rule.server;
        break;
      }
      if (combinedVenue && rule.venueRx.test(combinedVenue)) {
        server = rule.server;
        break;
      }
    }

    const isPreprint = Boolean(server || itemType === "preprint");
    if (!isPreprint) {
      return {
        isPreprint: false,
        server: "",
        preprintId: "",
        doi,
        title: String(it.title || ""),
        year: String(it.year || ""),
        lookupUrl: "",
      };
    }

    const resolvedServer = server || "Preprint";
    return {
      isPreprint: true,
      server: resolvedServer,
      preprintId: extractPreprintId(resolvedServer, doi, url, extra),
      doi,
      title: String(it.title || ""),
      year: String(it.year || extractYearNum(it.date) || ""),
      id: String(it.id || it.key || ""),
      key: String(it.key || ""),
      libraryScope: String(it.libraryScope || "users/0"),
      citekey: String(it.citekey || ""),
      creators: String(it.creators || ""),
      url,
      lookupUrl: buildPublishedLookupUrl(it.title, opts),
    };
  }

  function isPreprintWorkCandidate(candDoi, candVenue, candType) {
    const lowType = String(candType || "").toLowerCase();
    if (lowType === "posted-content" || lowType === "preprint") return true;
    const d = normalizeDoi(candDoi);
    if (d && (d.indexOf("10.48550/arxiv") === 0 || d.indexOf("10.31234/") === 0 || d.indexOf("10.31235/") === 0 || d.indexOf("10.2139/ssrn") === 0 || d.indexOf("10.26434/chemrxiv") === 0 || d.indexOf("10.21203/rs") === 0)) {
      return true;
    }
    if (/\b(?:arxiv|biorxiv|medrxiv|psyarxiv|socarxiv|chemrxiv|ssrn|preprint)\b/i.test(String(candVenue || ""))) {
      return true;
    }
    return false;
  }

  function parsePublishedUpgradeCandidate(apiJson, source, originalPreprint) {
    if (!apiJson || typeof apiJson !== "object") return null;
    const orig = originalPreprint || {};
    const origTitle = String(orig.title || "");
    const origDoi = normalizeDoi(orig.doi);
    const src = source === "openalex" ? "openalex" : "crossref";
    const candidates = [];

    if (src === "crossref") {
      const items = (apiJson.message && Array.isArray(apiJson.message.items)) ? apiJson.message.items : [];
      for (let i = 0; i < items.length; i++) {
        const w = items[i];
        if (!w || typeof w !== "object") continue;
        const candTitle = Array.isArray(w.title) ? String(w.title[0] || "") : String(w.title || "");
        const candDoi = normalizeDoi(w.DOI);
        const venue = Array.isArray(w["container-title"]) ? String(w["container-title"][0] || "") : String(w["container-title"] || "");
        if (origDoi && candDoi && candDoi === origDoi) continue;
        if (isPreprintWorkCandidate(candDoi, venue, w.type)) continue;
        if (!venue) continue;
        const sim = titleJaccardSimilarity(origTitle, candTitle);
        if (sim < 0.72) continue;
        const issuedParts = w.issued && Array.isArray(w.issued["date-parts"]) && Array.isArray(w.issued["date-parts"][0])
          ? w.issued["date-parts"][0]
          : [];
        const yr = issuedParts[0] ? String(issuedParts[0]) : "";
        candidates.push({
          title: candTitle.trim(),
          doi: candDoi,
          publicationTitle: venue.trim(),
          volume: String(w.volume || "").trim(),
          issue: String(w.issue || "").trim(),
          pages: String(w.page || "").trim(),
          year: yr,
          publisher: String(w.publisher || "").trim(),
          source: "crossref",
          similarity: Math.round(sim * 100) / 100,
        });
      }
    } else {
      const items = Array.isArray(apiJson.results) ? apiJson.results : [];
      for (let i = 0; i < items.length; i++) {
        const w = items[i];
        if (!w || typeof w !== "object") continue;
        const candTitle = String(w.display_name || w.title || "");
        const candDoi = normalizeDoi(w.doi);
        const primaryLoc = w.primary_location && w.primary_location.source ? w.primary_location.source : null;
        const venue = primaryLoc ? String(primaryLoc.display_name || "") : "";
        if (origDoi && candDoi && candDoi === origDoi) continue;
        if (isPreprintWorkCandidate(candDoi, venue, w.type)) continue;
        if (!venue) continue;
        const sim = titleJaccardSimilarity(origTitle, candTitle);
        if (sim < 0.72) continue;
        candidates.push({
          title: candTitle.trim(),
          doi: candDoi,
          publicationTitle: venue.trim(),
          volume: String((w.biblio && w.biblio.volume) || "").trim(),
          issue: String((w.biblio && w.biblio.issue) || "").trim(),
          pages: (w.biblio && w.biblio.first_page)
            ? (w.biblio.last_page && w.biblio.last_page !== w.biblio.first_page
              ? w.biblio.first_page + "-" + w.biblio.last_page
              : String(w.biblio.first_page))
            : "",
          year: w.publication_year ? String(w.publication_year) : "",
          publisher: primaryLoc && primaryLoc.host_organization_name ? String(primaryLoc.host_organization_name) : "",
          source: "openalex",
          similarity: Math.round(sim * 100) / 100,
        });
      }
    }

    if (!candidates.length) return null;
    candidates.sort((a, b) => (b.similarity - a.similarity) || ((b.doi ? 1 : 0) - (a.doi ? 1 : 0)));
    return candidates[0];
  }

  function planPreprintUpgradeMerge(localItem, publishedWork) {
    const local = localItem || {};
    const pub = publishedWork || {};
    const updates = {};
    const changes = [];

    const setIfValue = (field, nextVal) => {
      const nv = String(nextVal || "").trim();
      if (!nv) return;
      const cur = String(local[field] || "").trim();
      if (nv !== cur) {
        updates[field] = nv;
        changes.push({ field, from: cur, to: nv });
      }
    };

    if (String(local.itemType || "") !== "journalArticle") {
      updates.itemType = "journalArticle";
      changes.push({ field: "itemType", from: String(local.itemType || ""), to: "journalArticle" });
    }
    setIfValue("publicationTitle", pub.publicationTitle);
    setIfValue("volume", pub.volume);
    setIfValue("issue", pub.issue);
    setIfValue("pages", pub.pages);
    setIfValue("date", pub.year);
    setIfValue("doi", normalizeDoi(pub.doi));
    setIfValue("publisher", pub.publisher);

    const oldDoi = normalizeDoi(local.doi);
    const newDoi = normalizeDoi(pub.doi);
    const extraLine = oldDoi && oldDoi !== newDoi
      ? "Preprint-DOI: " + oldDoi
      : (local.preprintId ? "Preprint-ID: " + local.preprintId : "");

    return {
      updates,
      changes,
      extraLine,
      preserved: ["notes", "annotations", "attachments", "tags", "collections"],
      summary: changes.length
        ? "Upgrade " + changes.length + " bibliographic field(s) to " + (pub.publicationTitle || "published version") + " while preserving all notes, annotations, tags, and collections."
        : "No bibliographic field differences detected.",
    };
  }

  // ── Library Hygiene Audit (Single-Pass Offline) ───────────────────────────

  function auditLibraryHygiene(items, opts) {
    const list = Array.isArray(items) ? items : [];
    const apaIssues = [];
    const metadataGaps = [];
    const preprints = [];
    const missingPdfs = [];
    const brokenAttachments = [];

    const doiBuckets = new Map();
    const titleYearBuckets = new Map();

    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (!it || typeof it !== "object") continue;

      const lint = lintApa7Title(it, opts);
      if (lint.titleChanged) apaIssues.push(lint);
      if (lint.metadataGaps.length > 0) metadataGaps.push(lint);

      const pp = detectPreprintSource(it, opts);
      if (pp.isPreprint) preprints.push(pp);

      if (SCHOLARLY_ITEM_TYPES.has(String(it.itemType || "")) && !it.hasPdf) {
        missingPdfs.push({
          id: String(it.id || it.key || ""),
          key: String(it.key || ""),
          libraryScope: String(it.libraryScope || "users/0"),
          citekey: String(it.citekey || ""),
          title: String(it.title || ""),
          creators: String(it.creators || ""),
          year: String(it.year || ""),
          itemType: String(it.itemType || ""),
          doi: normalizeDoi(it.doi),
          url: String(it.url || ""),
        });
      }

      if (it.brokenAttachment || (Array.isArray(it.brokenAttachments) && it.brokenAttachments.length > 0)) {
        brokenAttachments.push({
          id: String(it.id || it.key || ""),
          key: String(it.key || ""),
          libraryScope: String(it.libraryScope || "users/0"),
          title: String(it.title || ""),
          detail: typeof it.brokenAttachment === "string"
            ? it.brokenAttachment
            : (Array.isArray(it.brokenAttachments) ? it.brokenAttachments.join(", ") : "Missing attachment file"),
        });
      }

      const normDoi = normalizeDoi(it.doi);
      const compactItem = {
        id: String(it.id || it.key || ""),
        key: String(it.key || ""),
        libraryScope: String(it.libraryScope || "users/0"),
        libraryName: String(it.libraryName || ""),
        citekey: String(it.citekey || ""),
        title: String(it.title || ""),
        creators: String(it.creators || ""),
        year: String(it.year || ""),
        doi: normDoi,
        hasPdf: Boolean(it.hasPdf),
      };

      if (normDoi) {
        if (!doiBuckets.has(normDoi)) doiBuckets.set(normDoi, []);
        doiBuckets.get(normDoi).push(compactItem);
      }

      const tKey = normalizeTitleKey(it.title);
      const yr = String(it.year || extractYearNum(it.date) || "");
      if (tKey.length >= 12 && yr) {
        const tyKey = tKey + "|" + yr;
        if (!titleYearBuckets.has(tyKey)) titleYearBuckets.set(tyKey, { title: String(it.title || ""), year: yr, items: [] });
        titleYearBuckets.get(tyKey).items.push(compactItem);
      }
    }

    const duplicateDois = [];
    const doiMatchedPairs = new Set();
    doiBuckets.forEach((group, doi) => {
      if (group.length >= 2) {
        duplicateDois.push({ doi, items: group });
        const ids = group.map((g) => g.id).sort();
        for (let a = 0; a < ids.length; a++) {
          for (let b = a + 1; b < ids.length; b++) {
            doiMatchedPairs.add(ids[a] + "::" + ids[b]);
          }
        }
      }
    });

    const duplicateTitleYears = [];
    titleYearBuckets.forEach((bucket, key) => {
      if (bucket.items.length < 2) return;
      const ids = bucket.items.map((g) => g.id).sort();
      let allAlreadyInDoiDup = true;
      for (let a = 0; a < ids.length; a++) {
        for (let b = a + 1; b < ids.length; b++) {
          if (!doiMatchedPairs.has(ids[a] + "::" + ids[b])) {
            allAlreadyInDoiDup = false;
            break;
          }
        }
        if (!allAlreadyInDoiDup) break;
      }
      if (!allAlreadyInDoiDup) {
        duplicateTitleYears.push({ key, title: bucket.title, year: bucket.year, items: bucket.items });
      }
    });

    const total = list.length;
    const duplicateGroupCount = duplicateDois.length + duplicateTitleYears.length;
    const duplicateItemCount = duplicateDois.reduce((acc, g) => acc + g.items.length, 0)
      + duplicateTitleYears.reduce((acc, g) => acc + g.items.length, 0);

    // Bounded 0–100 library hygiene score (weighted by ratio of clean items)
    let healthScore = 100;
    if (total > 0) {
      const apaPenalty = Math.min(30, Math.round((apaIssues.length / total) * 45));
      const dupPenalty = Math.min(25, Math.round((duplicateGroupCount / Math.max(1, total)) * 120));
      const pdfPenalty = Math.min(25, Math.round((missingPdfs.length / total) * 30));
      const gapPenalty = Math.min(20, Math.round((metadataGaps.length / total) * 25));
      healthScore = Math.max(0, 100 - apaPenalty - dupPenalty - pdfPenalty - gapPenalty);
    }

    return {
      apaIssues,
      metadataGaps,
      preprints,
      missingPdfs,
      brokenAttachments,
      duplicateDois,
      duplicateTitleYears,
      summary: {
        totalItems: total,
        apaCount: apaIssues.length,
        metadataGapCount: metadataGaps.length,
        preprintCount: preprints.length,
        missingPdfCount: missingPdfs.length,
        brokenAttachmentCount: brokenAttachments.length,
        duplicateGroupCount,
        duplicateItemCount,
        healthScore,
      },
    };
  }

  // ── Living Literature Frontier & Markdown Formatters ──────────────────────

  function normalizeOpenAlexWorkId(raw) {
    const s = String(raw || "").trim();
    if (!s) return "";
    const m = /(?:^|openalex\.org\/)(W\d{2,18})(?:$|[/?#])/i.exec(s);
    return m ? "W" + m[1].slice(1) : "";
  }

  function reconstructOpenAlexAbstract(invertedIndex) {
    if (!invertedIndex || typeof invertedIndex !== "object" || Array.isArray(invertedIndex)) {
      return "";
    }
    const keys = Object.keys(invertedIndex);
    if (!keys.length) return "";
    let maxIdx = -1;
    for (let i = 0; i < keys.length; i++) {
      const positions = invertedIndex[keys[i]];
      if (!Array.isArray(positions)) continue;
      for (let j = 0; j < positions.length; j++) {
        const pos = Number(positions[j]);
        if (Number.isInteger(pos) && pos >= 0 && pos <= 4000 && pos > maxIdx) {
          maxIdx = pos;
        }
      }
    }
    if (maxIdx < 0) return "";
    const words = new Array(maxIdx + 1);
    for (let i = 0; i < keys.length; i++) {
      const word = String(keys[i] || "").trim();
      if (!word) continue;
      const positions = invertedIndex[keys[i]];
      if (!Array.isArray(positions)) continue;
      for (let j = 0; j < positions.length; j++) {
        const pos = Number(positions[j]);
        if (Number.isInteger(pos) && pos >= 0 && pos <= maxIdx) {
          words[pos] = word;
        }
      }
    }
    const joined = words
      .filter((w) => typeof w === "string" && w.length > 0)
      .join(" ")
      .replace(/\s+/g, " ")
      .replace(/^(?:abstract|summary)\s*[:.\-\u2014]?\s+/i, "")
      .trim();
    return joined;
  }

  function isLikelyDirectPdfUrl(url) {
    const u = safeHttpUrl(url);
    if (!u) return false;
    return (
      /\.pdf(?:$|[?#])/i.test(u) ||
      /\/pdf\/|\/epdf\/|download=true|article\/download\/|bitstream\/.+\/download/i.test(u)
    );
  }

  function buildOpenAlexFrontierUrl(query, opts) {
    const q = String(query || "").trim();
    const o = opts || {};
    const limit = Number(o.perPage) > 0 ? Math.min(50, Math.round(Number(o.perPage))) : 15;
    const citesId = normalizeOpenAlexWorkId(o.citesWorkId);
    const referencedById = normalizeOpenAlexWorkId(o.referencedByWorkId);
    const isAllTime =
      o.days === 0 ||
      o.days === "0" ||
      String(o.days || "").toLowerCase() === "all" ||
      (Boolean(referencedById) && !o.fromDate && o.enforceDateWindow !== true);
    const days = !isAllTime && Number(o.days) > 0 ? Math.min(3650, Math.round(Number(o.days))) : 30;

    const filters = [];
    if (o.fromDate) {
      filters.push("from_publication_date:" + encodeURIComponent(String(o.fromDate).slice(0, 10)));
    } else if (!isAllTime) {
      const sinceDate = new Date(Date.now() - days * 86400 * 1000).toISOString().slice(0, 10);
      filters.push("from_publication_date:" + encodeURIComponent(sinceDate));
    }
    if (o.peerReviewedOnly === true) {
      filters.push("primary_location.source.type:journal");
      filters.push("type:article|review");
    }
    if (o.oaOnly === true) {
      filters.push("is_oa:true");
    }
    if (citesId) {
      filters.push("cites:" + citesId);
    }
    if (referencedById) {
      filters.push("cited_by:" + referencedById);
    }

    const params = [];
    if (filters.length) {
      params.push("filter=" + filters.join(","));
    }
    if (q) {
      params.push("search=" + encodeURIComponent(q));
    }
    const rawSort = String(o.sort || "date").trim().toLowerCase();
    let sortExpr = "publication_date:desc";
    if (rawSort === "cited" || rawSort === "citations") {
      sortExpr = "cited_by_count:desc";
    } else if (rawSort === "relevance") {
      sortExpr = q ? "relevance_score:desc" : "cited_by_count:desc";
    }
    params.push("sort=" + sortExpr);
    params.push("per-page=" + limit);
    if (o.mailto) {
      params.push("mailto=" + encodeURIComponent(String(o.mailto).trim()));
    }
    return "https://api.openalex.org/works?" + params.join("&");
  }

  function buildOpenAlexResolveWorkUrl(itemOrQuery, opts) {
    const o = opts || {};
    const mailto = o.mailto ? String(o.mailto).trim() : "";
    const mailQuery = mailto ? "?mailto=" + encodeURIComponent(mailto) : "";
    const mailParam = mailto ? "&mailto=" + encodeURIComponent(mailto) : "";

    if (typeof itemOrQuery === "string") {
      const asWorkId = normalizeOpenAlexWorkId(itemOrQuery);
      if (asWorkId) return "https://api.openalex.org/works/" + asWorkId + mailQuery;
      const asDoi = normalizeDoi(itemOrQuery);
      if (asDoi) return "https://api.openalex.org/works/https://doi.org/" + encodeDoiPath(asDoi) + mailQuery;
      const cleanQ = itemOrQuery.trim();
      return cleanQ ? "https://api.openalex.org/works?search=" + encodeURIComponent(cleanQ) + "&per-page=3" + mailParam : "";
    }

    const it = itemOrQuery || {};
    const workId = normalizeOpenAlexWorkId(it.openAlexId || it.id);
    if (workId) return "https://api.openalex.org/works/" + workId + mailQuery;
    const doi = normalizeDoi(it.doi || it.DOI);
    if (doi) return "https://api.openalex.org/works/https://doi.org/" + encodeDoiPath(doi) + mailQuery;
    const title = String(it.title || "").trim();
    if (!title) return "";
    return "https://api.openalex.org/works?search=" + encodeURIComponent(title) + "&per-page=3" + mailParam;
  }

  function indexLibraryItemsForLookup(libraryItems) {
    if (
      libraryItems &&
      typeof libraryItems === "object" &&
      !Array.isArray(libraryItems) &&
      libraryItems._isSentinelLibIndex === true
    ) {
      return libraryItems;
    }
    const libItems = Array.isArray(libraryItems) ? libraryItems : [];
    const byDoi = new Map();
    const byTitleYear = new Map();
    const byLongTitle = new Map();
    for (let i = 0; i < libItems.length; i++) {
      const li = libItems[i];
      if (!li || typeof li !== "object") continue;
      const entry = {
        id: String(li.id || ""),
        itemID: li.itemID != null ? li.itemID : null,
        key: String(li.key || ""),
        citekey: String(li.citekey || ""),
        title: String(li.title || ""),
        hasPdf: Boolean(li.hasPdf),
        libraryScope: String(li.libraryScope || "users/0"),
      };
      const lDoi = normalizeDoi(li.doi || li.DOI);
      if (lDoi && !byDoi.has(lDoi)) byDoi.set(lDoi, entry);
      const tKey = normalizeTitleKey(li.title);
      const lYr = String(li.year || extractYearNum(li.date) || "");
      if (tKey.length >= 12 && lYr) {
        const ty = tKey + "|" + lYr;
        if (!byTitleYear.has(ty)) byTitleYear.set(ty, entry);
      }
      if (tKey.length >= 26 && !byLongTitle.has(tKey)) {
        byLongTitle.set(tKey, entry);
      }
    }
    return {
      _isSentinelLibIndex: true,
      byDoi,
      byTitleYear,
      byLongTitle,
    };
  }

  function matchCandidateInLibrary(candOrParsed, libraryItemsOrIndex) {
    if (!candOrParsed || typeof candOrParsed !== "object" || !libraryItemsOrIndex) return null;
    const idx = indexLibraryItemsForLookup(libraryItemsOrIndex);
    const doi = normalizeDoi(candOrParsed.doi || candOrParsed.DOI);
    if (doi && idx.byDoi.has(doi)) return idx.byDoi.get(doi);
    const rawTitle = String(
      candOrParsed.title ||
        candOrParsed.proposedApaTitle ||
        candOrParsed.titleQuery ||
        ""
    ).trim();
    const tKey = normalizeTitleKey(rawTitle);
    const year = String(
      candOrParsed.year || extractYearNum(candOrParsed.publicationDate || candOrParsed.date) || ""
    );
    if (tKey.length >= 12 && year && idx.byTitleYear.has(tKey + "|" + year)) {
      return idx.byTitleYear.get(tKey + "|" + year);
    }
    if (tKey.length >= 26 && idx.byLongTitle.has(tKey)) {
      return idx.byLongTitle.get(tKey);
    }
    return null;
  }

  function normalizeFrontierResults(rawResults, opts) {
    const list = Array.isArray(rawResults) ? rawResults : [];
    const o = opts || {};
    const libIdx = indexLibraryItemsForLookup(o.libraryItems);
    const libByDoi = libIdx.byDoi;
    const libByTitleYear = libIdx.byTitleYear;
    const libByLongTitle = libIdx.byLongTitle;
    const deduplicate = o.deduplicate !== false;
    const hideBareIssues = o.hideBareIssues !== false;

    const mapped = [];
    for (let i = 0; i < list.length; i++) {
      const w = list[i];
      if (!w || typeof w !== "object") continue;
      const rawWorkType = String(w.type || w.rawWorkType || "").toLowerCase();
      if (hideBareIssues && (rawWorkType === "paratext" || rawWorkType === "journal-issue" || rawWorkType === "component")) {
        continue;
      }

      const rawTitle = String(w.display_name || w.title || "").replace(/\s+/g, " ").trim();
      const doi = normalizeDoi(w.doi || w.DOI);
      if (!rawTitle && !doi) continue;

      const primaryLoc = w.primary_location || null;
      const primarySource = primaryLoc && primaryLoc.source ? primaryLoc.source : null;
      const venue = primarySource
        ? String(primarySource.display_name || "").trim()
        : String(w.publicationTitle || w.venue || "").trim();
      const sourceType = primarySource
        ? String(primarySource.type || "").toLowerCase()
        : String(w.sourceType || "").toLowerCase();
      const publisher = (primarySource && primarySource.host_organization_name)
        ? String(primarySource.host_organization_name).trim()
        : String(w.publisher || "").trim();

      let creators = [];
      if (Array.isArray(w.creators) && w.creators.length) {
        creators = w.creators.slice();
      } else if (Array.isArray(w.authorships)) {
        creators = w.authorships
          .map((a) => splitDisplayNameToCreator(a && a.author && a.author.display_name))
          .filter(Boolean);
      } else if (typeof w.authors === "string" && w.authors.trim()) {
        creators = w.authors
          .split(",")
          .map((nm) => splitDisplayNameToCreator(nm))
          .filter(Boolean);
      }

      // Suppress nameless bare journal-issue dumps (e.g., title == journal name with 0 authors)
      if (hideBareIssues && creators.length === 0) {
        const tNorm = normalizeTitleKey(rawTitle);
        const vNorm = normalizeTitleKey(venue);
        if (!tNorm || (vNorm && tNorm === vNorm) || /^(?:journal|proceedings|volume|issue|editorial\s+board)\b/i.test(rawTitle)) {
          continue;
        }
      }

      const authorNames = creators
        .map((c) => c.lastName ? (c.firstName ? c.firstName + " " + c.lastName : c.lastName) : (c.name || ""))
        .filter(Boolean);
      const authorsLabel = authorNames.length > 3
        ? authorNames.slice(0, 3).join(", ") + " et al."
        : authorNames.join(", ");
      const firstAuthorKey = creators.length
        ? normalizeTitleKey(creators[0].lastName || creators[0].name || "")
        : "";

      const biblio = w.biblio || {};
      const pages = w.pages
        ? String(w.pages).trim()
        : (biblio.first_page
          ? (biblio.last_page && biblio.last_page !== biblio.first_page
            ? String(biblio.first_page) + "-" + String(biblio.last_page)
            : String(biblio.first_page))
          : "");
      const year = w.publication_year
        ? String(w.publication_year)
        : String(w.year || extractYearNum(w.publication_date || w.date) || "");
      const publicationDate = String(w.publication_date || w.date || "").slice(0, 10);

      const bestOa = w.best_oa_location || null;
      const rawOaUrl = safeHttpUrl(w.open_access && w.open_access.oa_url) || safeHttpUrl(w.oaUrl);
      const directPdfUrl = safeHttpUrl(bestOa && bestOa.pdf_url)
        || safeHttpUrl(primaryLoc && primaryLoc.pdf_url)
        || safeHttpUrl(w.oaPdfUrl)
        || (isLikelyDirectPdfUrl(rawOaUrl) ? rawOaUrl : "");
      const oaLandingUrl = rawOaUrl || safeHttpUrl(bestOa && bestOa.landing_page_url);
      const oaStatus = String((w.open_access && w.open_access.oa_status) || w.oaStatus || "").toLowerCase();
      const isOa = Boolean((w.open_access && w.open_access.is_oa) || directPdfUrl || oaLandingUrl);

      const openAlexId = normalizeOpenAlexWorkId(w.openAlexId || w.id);
      const openAlexUrl = openAlexId ? "https://openalex.org/" + openAlexId : safeHttpUrl(w.id);
      const landingUrl = safeHttpUrl(primaryLoc && primaryLoc.landing_page_url)
        || safeHttpUrl(w.url)
        || (doi ? "https://doi.org/" + doi : openAlexUrl);

      const apaCheck = toApa7SentenceCase(rawTitle, { extraProperNouns: o.extraProperNouns });
      const abstractText = typeof w.abstractText === "string"
        ? w.abstractText.trim()
        : reconstructOpenAlexAbstract(w.abstract_inverted_index);
      const citedByCount = typeof w.cited_by_count === "number"
        ? w.cited_by_count
        : (typeof w.citedByCount === "number" ? w.citedByCount : 0);

      const isPreprintOrRepo = Boolean(
        sourceType === "repository" ||
        rawWorkType === "preprint" ||
        rawWorkType === "posted-content" ||
        isPreprintWorkCandidate(doi, venue, rawWorkType)
      );
      const isJournalArticle = Boolean(
        !isPreprintOrRepo &&
        (sourceType === "journal" || (!sourceType && venue)) &&
        (rawWorkType === "article" || rawWorkType === "review" || !rawWorkType)
      );

      const tKey = normalizeTitleKey(rawTitle);
      const dedupBaseTitle =
        isPreprintOrRepo || /^10\.5281\/zenodo\./i.test(doi)
          ? String(rawTitle || "")
              .replace(/\s*(?:[:\-–(]\s*)?\b(?:v|ver|version)\.?\s*\d+(?:\.\d+){0,3}[a-z0-9.-]*\)?\s*$/i, "")
              .replace(/\s*[:\-–]\s*v?\d+\.\d+(?:\.\d+)*\s*$/i, "")
          : rawTitle;
      const dedupTitleKey = normalizeTitleKey(dedupBaseTitle) || tKey;
      const existingItem = (doi && libByDoi.get(doi))
        || (tKey.length >= 12 && year && libByTitleYear.get(tKey + "|" + year))
        || (tKey.length >= 26 && libByLongTitle.get(tKey))
        || null;

      mapped.push({
        uid: openAlexId || doi || ("oa_" + i + "_" + tKey.slice(0, 24)),
        openAlexId,
        openAlexUrl,
        title: rawTitle || "Untitled work",
        proposedApaTitle: apaCheck.proposed || rawTitle || "Untitled work",
        titleChanged: Boolean(apaCheck.changed),
        creators,
        authorsLabel,
        firstAuthorKey,
        year,
        publicationDate,
        publicationTitle: venue,
        publisher,
        sourceType,
        rawWorkType,
        isJournalArticle,
        isPreprintOrRepo,
        volume: String(w.volume || biblio.volume || "").trim(),
        issue: String(w.issue || biblio.issue || "").trim(),
        pages,
        doi,
        url: landingUrl,
        itemType: w.itemType || mapOpenAlexTypeToZotero(rawWorkType || "article", Boolean(venue)),
        oaPdfUrl: directPdfUrl,
        oaLandingUrl,
        oaStatus,
        isOa,
        oaSource: directPdfUrl ? "openalex" : "",
        citedByCount,
        abstractText,
        existingItem,
        source: "openalex",
        _dedupKey: dedupTitleKey.length >= 16 ? (dedupTitleKey + "|" + firstAuthorKey) : "",
      });
    }

    if (!deduplicate) {
      return mapped.map((item) => {
        const copy = Object.assign({}, item);
        delete copy._dedupKey;
        return copy;
      });
    }

    const scoreCandidate = (c) =>
      (c.existingItem ? 1000 : 0) +
      (c.isJournalArticle ? 200 : 0) +
      (c.oaPdfUrl ? 80 : c.isOa ? 25 : 0) +
      (c.abstractText ? 20 : 0) +
      (c.doi ? 15 : 0) +
      Math.min(100, c.citedByCount || 0);

    const byDedup = new Map();
    const out = [];
    for (let i = 0; i < mapped.length; i++) {
      const cand = mapped[i];
      const dk = cand._dedupKey;
      if (!dk) {
        const clean = Object.assign({}, cand);
        delete clean._dedupKey;
        out.push(clean);
        continue;
      }
      if (!byDedup.has(dk)) {
        byDedup.set(dk, out.length);
        const clean = Object.assign({}, cand);
        delete clean._dedupKey;
        out.push(clean);
      } else {
        const prevIdx = byDedup.get(dk);
        const prev = out[prevIdx];
        if (scoreCandidate(cand) > scoreCandidate(prev)) {
          const clean = Object.assign({}, cand);
          delete clean._dedupKey;
          if (!clean.oaPdfUrl && prev.oaPdfUrl) {
            clean.oaPdfUrl = prev.oaPdfUrl;
            clean.oaSource = prev.oaSource || "openalex";
          }
          if (!clean.abstractText && prev.abstractText) {
            clean.abstractText = prev.abstractText;
          }
          out[prevIdx] = clean;
        }
      }
    }
    return out;
  }

  function summarizeFrontierTelemetry(results) {
    const list = Array.isArray(results) ? results : [];
    let oaPdfCount = 0;
    let directPdfCount = 0;
    let newCount = 0;
    let inLibraryCount = 0;
    let highImpactCount = 0;
    let peerReviewedCount = 0;
    for (let i = 0; i < list.length; i++) {
      const w = list[i];
      if (!w || typeof w !== "object") continue;
      if (w.oaPdfUrl) directPdfCount++;
      if (w.oaPdfUrl || w.isOa) oaPdfCount++;
      if (w.existingItem) inLibraryCount++;
      else newCount++;
      if ((Number(w.citedByCount) || 0) >= 10) highImpactCount++;
      if (w.isJournalArticle) peerReviewedCount++;
    }
    const totalCount = list.length;
    const oaPct = totalCount > 0 ? Math.round((oaPdfCount / totalCount) * 100) : 0;
    return {
      total: totalCount,
      totalCount,
      oaCount: oaPdfCount,
      oaPdfCount,
      directPdfCount,
      oaPct,
      newCount,
      newToLibraryCount: newCount,
      inLibraryCount,
      highImpactCount,
      peerReviewedCount,
    };
  }

  function filterFrontierResultsByLens(results, lensId, localQuery) {
    const list = Array.isArray(results) ? results : [];
    const lens = String(lensId || "all").trim().toLowerCase();
    const q = String(localQuery || "").trim().toLowerCase();
    return list.filter((w) => {
      if (!w || typeof w !== "object") return false;
      if (lens === "oa" && !(w.oaPdfUrl || w.isOa)) return false;
      if (lens === "new" && w.existingItem) return false;
      if (lens === "impact" && (Number(w.citedByCount) || 0) < 10) return false;
      if (lens === "library" && !w.existingItem) return false;
      if (q) {
        const hay = [
          w.proposedApaTitle,
          w.title,
          w.authorsLabel,
          w.publicationTitle,
          w.year,
          w.doi,
          w.openAlexId,
          w.abstractText,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function escapeSentinelXml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderFrontierTelemetryGaugeSVG(telemetry, theme) {
    const isLight = theme === "light";
    const t = telemetry && typeof telemetry === "object" ? telemetry : summarizeFrontierTelemetry([]);
    const hasData = (Number(t.totalCount) || 0) > 0;
    const pct = hasData ? Math.max(0, Math.min(100, Math.round(Number(t.oaPct) || 0))) : 0;
    const bg = isLight ? "#f1f5f9" : "#0b111c";
    const stroke = isLight ? "#cbd5e1" : "#1f2b3e";
    const track = isLight ? "#cbd5e1" : "#1e293b";
    const fg = isLight ? "#0f172a" : "#f1f5f9";
    const muted = isLight ? "#475569" : "#94a3b8";
    const arcColor = !hasData
      ? muted
      : pct >= 60
        ? (isLight ? "#059669" : "#34d399")
        : pct >= 30
          ? (isLight ? "#0d9488" : "#2dd4bf")
          : (isLight ? "#d97706" : "#fbbf24");
    const r = 34;
    const cx = 56;
    const cy = 46;
    const circumference = Math.PI * r;
    const dashLen = hasData ? Math.max(2, Number(((pct / 100) * circumference).toFixed(2))) : 0;
    const gapLen = Number((circumference + 4).toFixed(2));
    const readout = hasData ? pct + "%" : "—";
    const subLabel = hasData ? (t.oaPdfCount + "/" + t.totalCount + " OA") : "STANDBY";
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 112 62" width="112" height="62" role="img" aria-label="${escapeSentinelXml("Open-Access Full-Text Readiness: " + readout + " (" + subLabel + ")")}">`,
      `<rect x="0.6" y="0.6" width="110.8" height="60.8" rx="5.5" fill="${bg}" stroke="${stroke}" stroke-width="1"/>`,
      `<path d="M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none" stroke="${track}" stroke-width="6.2" stroke-linecap="butt"/>`,
      hasData
        ? `<path d="M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none" stroke="${arcColor}" stroke-width="6.2" stroke-linecap="butt" stroke-dasharray="${dashLen} ${gapLen}"/>`
        : "",
      `<text x="${cx}" y="38" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="13.5" font-weight="800" fill="${fg}">${escapeSentinelXml(readout)}</text>`,
      `<text x="${cx}" y="53" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="8.4" font-weight="700" letter-spacing="0.6" fill="${arcColor}">${escapeSentinelXml(subLabel)}</text>`,
      `</svg>`,
    ].join("");
  }

  function extractFrontierSeedsFromObjectives(objectives) {
    const list = Array.isArray(objectives) ? objectives : [];
    const NOISE = new Set([
      "and", "the", "for", "with", "from", "into", "that", "this", "how", "what", "why",
      "when", "where", "who", "which", "does", "shape", "shapes", "inform", "informs",
      "explore", "explores", "examine", "examines", "describe", "describes", "construct",
      "study", "research", "objective", "rq", "mrq", "sq1", "sq2", "sq3", "sq4", "sq5", "sq6",
      "lens", "lenses", "theory", "framework", "among", "across", "between", "within", "towards",
      "toward", "role", "analysis", "perspective", "perspectives", "investigation", "understanding",
    ]);
    const seeds = [];
    const seenQueries = new Set();

    for (let i = 0; i < list.length; i++) {
      const obj = list[i];
      if (!obj || typeof obj !== "object" || obj.archived) continue;
      const rawName = String(obj.name || obj.title || "").trim();
      const rawText = String(obj.objective || obj.description || "").trim();
      const lenses = Array.isArray(obj.lensEntries) ? obj.lensEntries : [];

      // Strip parenthetical author-year citations such as "(Newman 2019 + ...)"
      const cleanName = rawName.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
      const lensTerms = lenses
        .slice(0, 2)
        .map((l) => String((l && l.name) || l || "").replace(/\([^)]*\)/g, " ").trim())
        .filter(Boolean);

      const sourcePhrase = [cleanName, lensTerms.join(" "), cleanName ? "" : rawText].filter(Boolean).join(" ");
      const rawTokens = sourcePhrase
        .replace(/[^\p{L}\p{N}\s-]+/gu, " ")
        .split(/\s+/)
        .filter(Boolean);

      const picked = [];
      const pickedLow = new Set();
      for (let t = 0; t < rawTokens.length; t++) {
        const tok = rawTokens[t].replace(/^-+|-+$/g, "");
        const low = tok.toLowerCase();
        if (tok.length < 3 || /^\d+$/.test(tok) || NOISE.has(low) || pickedLow.has(low)) continue;
        pickedLow.add(low);
        picked.push(tok);
        if (picked.length >= 5) break;
      }
      if (!picked.length) continue;
      const query = picked.join(" ");
      const qLow = query.toLowerCase();
      if (seenQueries.has(qLow)) continue;
      seenQueries.add(qLow);
      const shortLabel = (cleanName || picked.slice(0, 3).join(" ")).slice(0, 34).trim();
      seeds.push({
        id: String(obj.id || "seed_" + i),
        label: shortLabel || query,
        query,
        studyTag: String(obj.studyTag || "").trim(),
        color: String(obj.color || "").trim(),
      });
      if (seeds.length >= 6) break;
    }
    return seeds;
  }

  function formatFrontierDigestMD(arrivals, opts) {
    const o = opts || {};
    const list = Array.isArray(arrivals) ? arrivals : [];
    const heading = String(o.title || "Weekly Living Literature Frontier Digest").trim();
    const queryLabel = o.query ? " — Query: `" + String(o.query).trim() + "`" : "";
    const stamp = o.date ? String(o.date) : new Date().toISOString().slice(0, 10);
    const lines = [
      "# " + heading,
      "",
      "- **Generated:** " + stamp + queryLabel,
      "- **Candidates:** " + list.length,
      "",
    ];
    if (!list.length) {
      lines.push("_No new OpenAlex works matched this window._");
      return lines.join("\n") + "\n";
    }
    for (let i = 0; i < list.length; i++) {
      const w = list[i] || {};
      const rawTitle = String(w.proposedApaTitle || w.title || w.display_name || "Untitled work").replace(/\s+/g, " ").trim();
      const authors = w.authorsLabel
        ? String(w.authorsLabel)
        : (Array.isArray(w.authorships)
          ? w.authorships.slice(0, 3).map((a) => a && a.author && a.author.display_name).filter(Boolean).join(", ")
          : String(w.authors || ""));
      const yr = String(w.publication_year || w.year || "");
      const venue = w.publicationTitle
        ? String(w.publicationTitle)
        : (w.primary_location && w.primary_location.source
          ? String(w.primary_location.source.display_name || "")
          : String(w.venue || ""));
      const doi = normalizeDoi(w.doi);
      const oaUrl = w.oaPdfUrl || (w.open_access && w.open_access.oa_url) || w.oaLandingUrl || w.oaUrl || "";
      const cites = typeof w.cited_by_count === "number"
        ? w.cited_by_count
        : (typeof w.citedByCount === "number" ? w.citedByCount : null);
      const meta = [authors, yr ? "(" + yr + ")" : "", venue, cites !== null ? (cites + " cites") : ""].filter(Boolean).join(" · ");
      lines.push("- [ ] **" + rawTitle + "**");
      if (meta) lines.push("  - " + meta);
      const links = [];
      if (doi) links.push("[DOI](https://doi.org/" + doi + ")");
      if (oaUrl) links.push("[OA PDF](" + oaUrl + ")");
      if (links.length) lines.push("  - " + links.join(" · "));
      if (o.includeAbstracts && w.abstractText) {
        lines.push("  - _Abstract:_ " + String(w.abstractText).slice(0, 420) + (w.abstractText.length > 420 ? "…" : ""));
      }
    }
    return lines.join("\n") + "\n";
  }

  function formatHygieneReportMD(report, opts) {
    const r = report || {};
    const s = r.summary || {};
    const stamp = (opts && opts.date) ? String(opts.date) : new Date().toISOString().slice(0, 10);
    const lines = [
      "# Library Sentinel Hygiene Report",
      "",
      "- **Date:** " + stamp,
      "- **Items Scanned:** " + (s.totalItems || 0),
      "- **Health Score:** " + (s.healthScore != null ? s.healthScore : 0) + "/100",
      "",
      "| Category | Count |",
      "| :--- | ---: |",
      "| APA 7 Title Fixes | " + (s.apaCount || 0) + " |",
      "| Preprints (Upgrade Candidates) | " + (s.preprintCount || 0) + " |",
      "| Missing PDFs | " + (s.missingPdfCount || 0) + " |",
      "| Duplicate Groups | " + (s.duplicateGroupCount || 0) + " |",
      "| Metadata Gaps | " + (s.metadataGapCount || 0) + " |",
      "",
    ];
    if (Array.isArray(r.apaIssues) && r.apaIssues.length) {
      lines.push("## Sample APA 7 Title Fixes (first 15)");
      for (let i = 0; i < Math.min(15, r.apaIssues.length); i++) {
        const a = r.apaIssues[i];
        lines.push("- `" + (a.citekey || a.key) + "`: " + a.title + " → **" + a.proposedTitle + "**");
      }
      lines.push("");
    }
    if (Array.isArray(r.preprints) && r.preprints.length) {
      lines.push("## Detected Preprints (first 15)");
      for (let i = 0; i < Math.min(15, r.preprints.length); i++) {
        const p = r.preprints[i];
        lines.push("- [" + p.server + "] `" + (p.citekey || p.key) + "` — " + p.title);
      }
      lines.push("");
    }
    return lines.join("\n") + "\n";
  }

  // ── In-Reader Citation Chaser (Pure-JS Parser, Lookup URLs & Import Plan) ──

  function encodeDoiPath(doi) {
    return String(doi || "").split("/").map(encodeURIComponent).join("/");
  }

  function safeHttpUrl(raw) {
    const s = String(raw || "").trim();
    return /^https?:\/\/[^\s"'<>]+$/i.test(s) ? s : "";
  }

  function cleanCandidateTrailingPunct(raw) {
    return String(raw || "").replace(/[.,;:)\]]+$/, "").trim();
  }

  function mapCrossrefTypeToZotero(rawType, hasVenue) {
    const t = String(rawType || "").toLowerCase();
    if (t === "journal-article") return "journalArticle";
    if (t === "book" || t === "monograph" || t === "edited-book") return "book";
    if (t === "book-chapter" || t === "book-section") return "bookSection";
    if (t === "proceedings-article") return "conferencePaper";
    if (t === "posted-content" || t === "preprint") return "preprint";
    if (t === "dissertation" || t === "thesis") return "thesis";
    if (t === "report") return "report";
    return hasVenue ? "journalArticle" : "document";
  }

  function mapOpenAlexTypeToZotero(rawType, hasVenue) {
    const t = String(rawType || "").toLowerCase();
    if (t === "article" || t === "review") return "journalArticle";
    if (t === "book") return "book";
    if (t === "book-chapter") return "bookSection";
    if (t === "preprint") return "preprint";
    if (t === "dissertation") return "thesis";
    if (t === "report") return "report";
    if (t === "conference-paper" || t === "proceedings-article") return "conferencePaper";
    return hasVenue ? "journalArticle" : "document";
  }

  function splitDisplayNameToCreator(displayName) {
    const name = String(displayName || "").replace(/\s+/g, " ").trim();
    if (!name) return null;
    const parts = name.split(" ");
    if (parts.length === 1) return { creatorType: "author", name };
    const lastName = parts.pop();
    return { creatorType: "author", firstName: parts.join(" "), lastName };
  }

  function parseSelectedReferenceText(rawText) {
    const raw = String(rawText || "");
    if (!raw.trim()) {
      return {
        raw,
        cleaned: "",
        doi: "",
        arxivId: "",
        pmid: "",
        isbn: "",
        year: "",
        firstAuthor: "",
        titleQuery: "",
        bibliographicQuery: "",
        hasIdentifier: false,
      };
    }

    // Repair PDF line-wrap hyphenation and collapse whitespace without regex lookbehinds.
    let cleaned = raw
      .replace(/([A-Za-z])-\s*\r?\n\s*([A-Za-z])/g, "$1$2")
      .replace(/[\r\n\t]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    // Strip leading citation index such as "[12]" or "12." or "(12)".
    cleaned = cleaned.replace(/^(?:\[\d{1,4}\]|\(\d{1,4}\)|\d{1,4}[.)])\s+/, "").trim();

    let doi = "";
    const doiLabelMatch = /\bdoi\s*:\s*([^\s,;>\]"']+)/i.exec(cleaned);
    if (doiLabelMatch) doi = normalizeDoi(cleanCandidateTrailingPunct(doiLabelMatch[1]));
    if (!doi) {
      const doiUrlMatch = /https?:\/\/(?:dx\.)?doi\.org\/([^\s,;>\]"']+)/i.exec(cleaned);
      if (doiUrlMatch) doi = normalizeDoi(cleanCandidateTrailingPunct(doiUrlMatch[1]));
    }
    if (!doi) {
      const bareDoiMatch = /\b(10\.\d{4,9}\/[^\s,;>\]"']+)/.exec(cleaned);
      if (bareDoiMatch) doi = normalizeDoi(cleanCandidateTrailingPunct(bareDoiMatch[1]));
    }

    let arxivId = "";
    const arxivMatch = /\barxiv\s*[:/]\s*(\d{4}\.\d{4,5}(?:v\d+)?|[a-z-]+(?:-[a-z]+)?\/\d{7})/i.exec(cleaned)
      || /arxiv\.org\/(?:abs|pdf)\/(\d{4}\.\d{4,5}(?:v\d+)?|[a-z-]+(?:-[a-z]+)?\/\d{7})/i.exec(cleaned);
    if (arxivMatch) {
      arxivId = cleanCandidateTrailingPunct(arxivMatch[1]).replace(/\.pdf$/i, "");
    }

    let pmid = "";
    const pmidMatch = /\bpmid\s*[:#]?\s*(\d{5,9})\b/i.exec(cleaned);
    if (pmidMatch) pmid = pmidMatch[1];

    let isbn = "";
    const isbnMatch = /\bisbn(?:-1[03])?\s*[:#]?\s*([0-9X][0-9X\-\s]{8,17}[0-9X])\b/i.exec(cleaned);
    if (isbnMatch) {
      const compact = isbnMatch[1].replace(/[\s-]+/g, "").toUpperCase();
      if (compact.length === 10 || compact.length === 13) isbn = compact;
    }

    let year = "";
    const parenYear = /\(\s*(1[5-9]\d{2}|20\d{2})[a-z]?\s*(?:[,;][^)]*)?\)/.exec(cleaned);
    if (parenYear) {
      year = parenYear[1];
    } else {
      const bareYear = /\b(1[5-9]\d{2}|20\d{2})\b/.exec(cleaned);
      if (bareYear) year = bareYear[1];
    }

    let firstAuthor = "";
    const authorMatch = /^([A-Z\u00C0-\u00D6\u00D8-\u00DE][A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF'\-]{1,32})\s*(?:,|&|\band\b|\bet\s+al\.?|\()/.exec(cleaned);
    if (authorMatch && !/^(?:DOI|ISBN|PMID|HTTP|HTTPS|arXiv|Retrieved|Available|In|The|See)$/i.test(authorMatch[1])) {
      firstAuthor = authorMatch[1];
    }

    // Build sanitized bibliographic query stripped of URLs and explicit ID labels.
    let bibQuery = cleaned
      .replace(/https?:\/\/\S+/gi, " ")
      .replace(/\bdoi\s*:\s*\S+/gi, " ")
      .replace(/\bpmid\s*[:#]?\s*\d+/gi, " ")
      .replace(/\bisbn(?:-1[03])?\s*[:#]?\s*[0-9X\-]+/gi, " ")
      .replace(/\barxiv\s*[:/]\s*\S+/gi, " ")
      .replace(/\bRetrieved\s+from\b.*$/i, " ")
      .replace(/\s+/g, " ")
      .replace(/[.,;:\s]+$/, "")
      .trim();
    if (bibQuery.length > 260) bibQuery = bibQuery.slice(0, 260).trim();

    let titleQuery = "";
    const quotedMatch = /["\u201C]([^"\u201D]{12,220})["\u201D]/.exec(bibQuery);
    if (quotedMatch) {
      titleQuery = quotedMatch[1].trim().replace(/[.,;:\s]+$/, "");
    } else if (year) {
      const afterYearRx = new RegExp("\\(" + year + "[a-z]?\\)\\.?\\s+([^.?!]{12,220})");
      const ay = afterYearRx.exec(bibQuery);
      if (ay) titleQuery = ay[1].trim().replace(/[.,;:\s]+$/, "");
    }
    if (!titleQuery) titleQuery = bibQuery;

    return {
      raw,
      cleaned,
      doi,
      arxivId,
      pmid,
      isbn,
      year,
      firstAuthor,
      titleQuery,
      bibliographicQuery: bibQuery,
      hasIdentifier: Boolean(doi || arxivId || pmid || isbn),
    };
  }

  function parseBibliographyBlock(rawText, opts) {
    const o = opts || {};
    const maxEntries = Number(o.maxEntries) > 0 ? Math.min(50, Math.round(Number(o.maxEntries))) : 25;
    const libIdx = o.libraryItems ? indexLibraryItemsForLookup(o.libraryItems) : null;
    const raw = String(rawText || "");
    if (!raw.trim()) return [];

    // Normalize line breaks & heal lowercase PDF word-wrap hyphenation across lines
    const precleaned = raw
      .replace(/\r\n?/g, "\n")
      .replace(/([a-z])-[ \t]*\n[ \t]*([a-z])/g, "$1$2");

    const NUMBERED_START_RE = /^(?:\[\d{1,4}\]|\(\d{1,4}\)|\d{1,4}[.)]|[-•▪▸*])\s+\S/;
    const AUTHOR_YEAR_START_RE =
      /^[A-Z\u00C0-\u00D6\u00D8-\u00DE][A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF'\-]{1,32},\s+(?:[A-Z]\.|[A-Z][a-z]+).*?(?:\(\s*(?:1[5-9]\d{2}|20\d{2})[a-z]?\b|,\s*(?:1[5-9]\d{2}|20\d{2})[a-z]?[.,)\s])/;
    const BARE_ID_LINE_RE =
      /^(?:doi\s*[:/]\s*10\.\d{4,9}\/\S+|https?:\/\/(?:dx\.)?doi\.org\/10\.\d{4,9}\/\S+|10\.\d{4,9}\/\S+|arXiv\s*[:/]\s*\d{4}\.\d{4,5})/i;
    const HAS_ID_IN_TEXT_RE =
      /(?:10\.\d{4,9}\/\S+|arXiv\s*[:/]\s*\d{4}\.\d{4,5}|\bpmid\s*[:/]\s*\d{5,10})/i;
    const PREV_LINE_COMPLETE_RE =
      /(?:[.?!)\]]|doi\s*[:/]\s*10\.\d{4,9}\/\S+|10\.\d{4,9}\/\S+|https?:\/\/\S+|\b\d{1,5}\s*[-–]\s*\d{1,5}\.?)$/i;

    const isPdfBibliographyNoiseLine = (ln) => {
      if (!ln) return false;
      if (/^(?:references|bibliography|works\s+cited|literature\s+cited)$/i.test(ln)) return true;
      if (/^\d{1,4}$/.test(ln)) return true; // isolated PDF page number
      if (/^page\s+\d+(?:\s+of\s+\d+)?$/i.test(ln)) return true; // Page 17 / Page 17 of 23
      // Multi-word ALL-CAPS PDF running header (guarded so DOIs/arXiv IDs/URLs/numbered/year lines are never dropped)
      if (
        /^[^a-z]{6,110}$/.test(ln) &&
        !BARE_ID_LINE_RE.test(ln) &&
        !HAS_ID_IN_TEXT_RE.test(ln) &&
        !/https?:\/\//i.test(ln) &&
        !NUMBERED_START_RE.test(ln) &&
        !/\(\s*(?:1[5-9]\d{2}|20\d{2})[a-z]?\s*\)/.test(ln) &&
        /[A-Z]{2,}\s+(?:[A-Z0-9&·•\-]+\s+)*[A-Z]{2,}/.test(ln)
      ) {
        return true;
      }
      return false;
    };

    const rawLines = precleaned
      .split("\n")
      .map((ln) => ln.replace(/[ \t]+/g, " ").trim())
      .filter((ln) => !ln || !isPdfBibliographyNoiseLine(ln));

    const nonEmptyLines = rawLines.filter(Boolean);
    if (!nonEmptyLines.length) return [];

    let chunks = [];

    // Strategy 1: Explicit numbered or bulleted bibliography entries ([1], 1., (1), - )
    const numberedCount = nonEmptyLines.filter((ln) => NUMBERED_START_RE.test(ln)).length;
    if (numberedCount >= 2) {
      let cur = [];
      for (let i = 0; i < nonEmptyLines.length; i++) {
        const ln = nonEmptyLines[i];
        if (NUMBERED_START_RE.test(ln) && cur.length > 0) {
          chunks.push(cur.join(" "));
          cur = [ln];
        } else {
          cur.push(ln);
        }
      }
      if (cur.length) chunks.push(cur.join(" "));
    } else if (nonEmptyLines.every((ln) => BARE_ID_LINE_RE.test(ln))) {
      // Strategy 2: List of bare DOIs / arXiv IDs (1 per line)
      chunks = nonEmptyLines.slice();
    } else {
      // Strategy 3: Split on blank lines first, then subdivide multi-reference single-spaced APA/Chicago blocks
      const paragraphs = precleaned
        .split(/\n[ \t]*\n+/)
        .map((p) =>
          p
            .split("\n")
            .map((ln) => ln.replace(/[ \t]+/g, " ").trim())
            .filter((ln) => ln && !isPdfBibliographyNoiseLine(ln))
        )
        .filter((arr) => arr.length > 0);

      for (let p = 0; p < paragraphs.length; p++) {
        const lines = paragraphs[p];
        if (lines.length === 1) {
          chunks.push(lines[0]);
          continue;
        }
        let cur = [lines[0]];
        for (let i = 1; i < lines.length; i++) {
          const prev = cur[cur.length - 1];
          const curJoined = cur.join(" ");
          const curTrim = curJoined.trim();
          const ln = lines[i];
          const startsNewRef =
            NUMBERED_START_RE.test(ln) ||
            (BARE_ID_LINE_RE.test(ln) && HAS_ID_IN_TEXT_RE.test(curJoined)) ||
            (AUTHOR_YEAR_START_RE.test(ln) &&
              (curJoined.length >= 42 || BARE_ID_LINE_RE.test(curTrim)) &&
              PREV_LINE_COMPLETE_RE.test(prev));
          if (startsNewRef) {
            chunks.push(curJoined);
            cur = [ln];
          } else {
            cur.push(ln);
          }
        }
        if (cur.length) chunks.push(cur.join(" "));
      }
    }

    const entries = [];
    const seenCleaned = new Set();
    for (let i = 0; i < chunks.length; i++) {
      if (entries.length >= maxEntries) break;
      const rawChunk = String(chunks[i] || "").trim();
      if (!rawChunk) continue;
      const parsed = parseSelectedReferenceText(rawChunk);
      if (!parsed.hasIdentifier && parsed.cleaned.length < 10) continue;
      const dedupKey = (parsed.doi ? "doi:" + parsed.doi : parsed.cleaned.toLowerCase().slice(0, 140));
      if (seenCleaned.has(dedupKey)) continue;
      seenCleaned.add(dedupKey);
      const existingItem = libIdx ? matchCandidateInLibrary(parsed, libIdx) : null;
      entries.push(
        Object.assign({}, parsed, {
          index: entries.length + 1,
          uid: "ref_" + (entries.length + 1),
          raw: rawChunk,
          titleQuery: (existingItem && existingItem.title) || parsed.titleQuery || parsed.cleaned,
          parsed,
          existingItem,
        })
      );
    }
    return entries;
  }

  function buildCitationChaserLookupUrls(parsedRef, opts) {
    const parsed = typeof parsedRef === "string"
      ? parseSelectedReferenceText(parsedRef)
      : (parsedRef || {});
    const mailto = opts && opts.mailto ? String(opts.mailto).trim() : "";
    const mailParam = mailto ? "&mailto=" + encodeURIComponent(mailto) : "";
    const mailQuery = mailto ? "?mailto=" + encodeURIComponent(mailto) : "";

    let crossrefUrl = "";
    if (parsed.doi) {
      crossrefUrl = "https://api.crossref.org/works/" + encodeDoiPath(parsed.doi) + mailQuery;
    } else {
      const q = String(parsed.bibliographicQuery || parsed.titleQuery || "").trim();
      if (q) crossrefUrl = "https://api.crossref.org/works?query.bibliographic=" + encodeURIComponent(q) + "&rows=5" + mailParam;
    }

    let openAlexUrl = "";
    if (parsed.doi) {
      openAlexUrl = "https://api.openalex.org/works/https://doi.org/" + encodeDoiPath(parsed.doi) + mailQuery;
    } else if (parsed.arxivId) {
      const bareArxiv = String(parsed.arxivId).replace(/v\d+$/i, "");
      openAlexUrl = "https://api.openalex.org/works?filter=doi:10.48550/arXiv." + encodeURIComponent(bareArxiv) + "&per-page=5" + mailParam;
    } else {
      const q = String(parsed.titleQuery || parsed.bibliographicQuery || "").trim();
      if (q) openAlexUrl = "https://api.openalex.org/works?search=" + encodeURIComponent(q) + "&per-page=5" + mailParam;
    }

    const arxivUrl = parsed.arxivId
      ? "https://export.arxiv.org/api/query?id_list=" + encodeURIComponent(parsed.arxivId)
      : "";

    return { crossrefUrl, openAlexUrl, arxivUrl };
  }

  function mapSingleChaserWork(w, src, opts) {
    if (!w || typeof w !== "object") return null;
    const o = opts || {};
    const libIdx = o.libraryItems ? indexLibraryItemsForLookup(o.libraryItems) : null;

    if (src === "crossref") {
      const title = (Array.isArray(w.title) ? String(w.title[0] || "") : String(w.title || "")).replace(/\s+/g, " ").trim();
      const venue = (Array.isArray(w["container-title"]) ? String(w["container-title"][0] || "") : String(w["container-title"] || "")).trim();
      const doi = normalizeDoi(w.DOI);
      if (!title && !doi) return null;
      const issuedParts = w.issued && Array.isArray(w.issued["date-parts"]) && Array.isArray(w.issued["date-parts"][0])
        ? w.issued["date-parts"][0]
        : (w.published && Array.isArray(w.published["date-parts"]) && Array.isArray(w.published["date-parts"][0])
          ? w.published["date-parts"][0]
          : []);
      const year = issuedParts[0] ? String(issuedParts[0]) : "";
      const creators = Array.isArray(w.author)
        ? w.author.map((a) => {
          if (!a || typeof a !== "object") return null;
          if (a.family || a.given) {
            return {
              creatorType: "author",
              firstName: String(a.given || "").trim(),
              lastName: String(a.family || "").trim(),
            };
          }
          if (a.name) return { creatorType: "author", name: String(a.name).trim() };
          return null;
        }).filter(Boolean)
        : [];
      const authorNames = creators
        .map((c) => (c.lastName ? (c.firstName ? c.firstName + " " + c.lastName : c.lastName) : (c.name || "")))
        .filter(Boolean);
      const authorsLabel = authorNames.length > 3
        ? authorNames.slice(0, 3).join(", ") + " et al."
        : authorNames.join(", ");
      let oaPdfUrl = "";
      let oaSource = "";
      if (Array.isArray(w.link)) {
        for (let i = 0; i < w.link.length; i++) {
          const lnk = w.link[i];
          if (!lnk || !lnk.URL) continue;
          const u = safeHttpUrl(lnk.URL);
          if (!u) continue;
          const ctype = String(lnk["content-type"] || "").toLowerCase();
          if (ctype === "application/pdf" || /\.pdf(?:$|\?)/i.test(u)) {
            oaPdfUrl = u;
            oaSource = "crossref";
            break;
          }
        }
      }
      const rawAbstract = typeof w.abstract === "string"
        ? w.abstract.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
        : "";
      const apaCheck = toApa7SentenceCase(title, { extraProperNouns: o.extraProperNouns });
      const cand = {
        title,
        proposedApaTitle: apaCheck.proposed || title,
        titleChanged: Boolean(apaCheck.changed),
        creators,
        authorsLabel,
        year,
        publicationTitle: venue,
        publisher: String(w.publisher || "").trim(),
        volume: String(w.volume || "").trim(),
        issue: String(w.issue || "").trim(),
        pages: String(w.page || "").trim(),
        doi,
        url: safeHttpUrl(w.URL) || (doi ? "https://doi.org/" + doi : ""),
        itemType: mapCrossrefTypeToZotero(w.type, Boolean(venue)),
        oaPdfUrl,
        oaSource,
        isOa: Boolean(oaPdfUrl),
        citedByCount: typeof w["is-referenced-by-count"] === "number" ? w["is-referenced-by-count"] : 0,
        abstractText: rawAbstract,
        source: "crossref",
      };
      cand.existingItem = libIdx ? matchCandidateInLibrary(cand, libIdx) : null;
      return cand;
    }

    const title = String(w.display_name || w.title || "").replace(/\s+/g, " ").trim();
    const doi = normalizeDoi(w.doi);
    if (!title && !doi) return null;
    const primaryLoc = w.primary_location || null;
    const venue = primaryLoc && primaryLoc.source ? String(primaryLoc.source.display_name || "").trim() : "";
    const publisher =
      primaryLoc && primaryLoc.source && primaryLoc.source.host_organization_name
        ? String(primaryLoc.source.host_organization_name).trim()
        : "";
    const biblio = w.biblio || {};
    const pages = biblio.first_page
      ? (biblio.last_page && biblio.last_page !== biblio.first_page
        ? String(biblio.first_page) + "-" + String(biblio.last_page)
        : String(biblio.first_page))
      : "";
    const creators = Array.isArray(w.authorships)
      ? w.authorships
        .map((a) => splitDisplayNameToCreator(a && a.author && a.author.display_name))
        .filter(Boolean)
      : [];
    const authorNames = creators
      .map((c) => (c.lastName ? (c.firstName ? c.firstName + " " + c.lastName : c.lastName) : (c.name || "")))
      .filter(Boolean);
    const authorsLabel = authorNames.length > 3
      ? authorNames.slice(0, 3).join(", ") + " et al."
      : authorNames.join(", ");
    const bestOa = w.best_oa_location || null;
    const rawOaUrl = safeHttpUrl(w.open_access && w.open_access.oa_url);
    const candidateOa = safeHttpUrl(bestOa && bestOa.pdf_url)
      || safeHttpUrl(primaryLoc && primaryLoc.pdf_url)
      || (isLikelyDirectPdfUrl(rawOaUrl) ? rawOaUrl : "")
      || rawOaUrl;
    const openAlexId = normalizeOpenAlexWorkId(w.openAlexId || w.id);
    const openAlexUrl = openAlexId ? "https://openalex.org/" + openAlexId : safeHttpUrl(w.id);
    const landingUrl = safeHttpUrl(primaryLoc && primaryLoc.landing_page_url)
      || (doi ? "https://doi.org/" + doi : openAlexUrl);
    const apaCheck = toApa7SentenceCase(title, { extraProperNouns: o.extraProperNouns });
    const abstractText = reconstructOpenAlexAbstract(w.abstract_inverted_index);
    const cand = {
      openAlexId,
      openAlexUrl,
      title,
      proposedApaTitle: apaCheck.proposed || title,
      titleChanged: Boolean(apaCheck.changed),
      creators,
      authorsLabel,
      year: w.publication_year ? String(w.publication_year) : "",
      publicationTitle: venue,
      publisher,
      volume: String(biblio.volume || "").trim(),
      issue: String(biblio.issue || "").trim(),
      pages,
      doi,
      url: landingUrl,
      itemType: mapOpenAlexTypeToZotero(w.type, Boolean(venue)),
      oaPdfUrl: candidateOa,
      oaSource: candidateOa ? "openalex" : "",
      isOa: Boolean((w.open_access && w.open_access.is_oa) || candidateOa),
      citedByCount: typeof w.cited_by_count === "number" ? w.cited_by_count : 0,
      abstractText,
      source: "openalex",
    };
    cand.existingItem = libIdx ? matchCandidateInLibrary(cand, libIdx) : null;
    return cand;
  }

  function parseCitationChaserCandidates(apiJson, source, opts) {
    if (!apiJson || typeof apiJson !== "object") return [];
    const src = source === "openalex" ? "openalex" : "crossref";
    const o = opts || {};
    const maxResults = Number(o.maxResults) > 0 ? Math.min(10, Math.round(Number(o.maxResults))) : 4;
    let rawItems = [];
    if (src === "crossref") {
      if (apiJson.message && Array.isArray(apiJson.message.items)) {
        rawItems = apiJson.message.items;
      } else if (apiJson.message && typeof apiJson.message === "object" && (apiJson.message.title || apiJson.message.DOI)) {
        rawItems = [apiJson.message];
      }
    } else {
      if (Array.isArray(apiJson.results)) {
        rawItems = apiJson.results;
      } else if (apiJson.display_name || apiJson.title || apiJson.doi) {
        rawItems = [apiJson];
      }
    }
    const out = [];
    const seen = new Set();
    for (let i = 0; i < rawItems.length; i++) {
      if (out.length >= maxResults) break;
      const mapped = mapSingleChaserWork(rawItems[i], src, o);
      if (!mapped) continue;
      const key = mapped.doi
        ? "doi:" + mapped.doi
        : "ty:" + normalizeTitleKey(mapped.title) + "|" + (mapped.year || "");
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(mapped);
    }
    return out;
  }

  function parseCitationChaserCandidate(apiJson, source, opts) {
    const list = parseCitationChaserCandidates(apiJson, source, Object.assign({}, opts || {}, { maxResults: 1 }));
    return list.length ? list[0] : null;
  }

  function buildUnpaywallLookupUrl(doi, email) {
    const normDoi = normalizeDoi(doi);
    const cleanEmail = String(email || "").trim();
    if (!normDoi || !cleanEmail) return "";
    return "https://api.unpaywall.org/v2/" + encodeDoiPath(normDoi) + "?email=" + encodeURIComponent(cleanEmail);
  }

  function extractUnpaywallPdfUrl(json) {
    if (!json || typeof json !== "object") return "";
    const best = json.best_oa_location && json.best_oa_location.url_for_pdf;
    if (safeHttpUrl(best)) return safeHttpUrl(best);
    if (Array.isArray(json.oa_locations)) {
      for (let i = 0; i < json.oa_locations.length; i++) {
        const u = json.oa_locations[i] && json.oa_locations[i].url_for_pdf;
        if (safeHttpUrl(u)) return safeHttpUrl(u);
      }
    }
    return "";
  }

  function planZoteroImportItem(candidate, opts) {
    const cand = candidate || {};
    const o = opts || {};
    const citingItemUri = String(o.citingItemUri || "").trim();
    const linkDcRelation = o.linkDcRelation !== false;
    const normDoi = normalizeDoi(cand.doi);
    const oaPdfUrl = safeHttpUrl(cand.oaPdfUrl);
    const rawTitle = String(cand.title || "").trim();
    const finalTitle = o.applyApa7Title === true && rawTitle
      ? (toApa7SentenceCase(rawTitle, { extraProperNouns: o.extraProperNouns }).proposed || rawTitle)
      : rawTitle;
    const abstractStr = String(cand.abstractText || cand.abstractNote || "").trim();
    const isFrontier = o.via === "living-frontier";
    const extraLines = [
      (isFrontier ? "Imported-via: Library Sentinel Living Frontier (" : "Chased-via: Library Sentinel (") +
        String(cand.source || "metadata") +
        ")",
    ];
    const oaWorkId = normalizeOpenAlexWorkId(cand.openAlexId || cand.id);
    if (oaWorkId) extraLines.push("OpenAlex-ID: " + oaWorkId);
    const resolvedItemType = String(cand.itemType || "journalArticle").trim() || "journalArticle";
    const venue = String(
      cand.publicationTitle ||
        cand.proceedingsTitle ||
        cand.bookTitle ||
        cand.repository ||
        cand.websiteTitle ||
        cand.venue ||
        ""
    ).trim();
    const pub = String(cand.publisher || "").trim();
    const vol = String(cand.volume || "").trim();
    const iss = String(cand.issue || "").trim();
    const pgs = String(cand.pages || "").trim();
    const fields = {
      title: finalTitle,
      date: String(cand.publicationDate || cand.year || "").trim(),
      DOI: normDoi,
      url: safeHttpUrl(cand.url) || (normDoi ? "https://doi.org/" + normDoi : ""),
      extra: extraLines.join("\n"),
    };
    if (resolvedItemType === "conferencePaper") {
      if (venue) fields.proceedingsTitle = venue;
      if (pgs) fields.pages = pgs;
      if (pub) fields.publisher = pub;
    } else if (resolvedItemType === "bookSection") {
      if (venue) fields.bookTitle = venue;
      if (pgs) fields.pages = pgs;
      if (pub) fields.publisher = pub;
    } else if (resolvedItemType === "preprint") {
      const repoVal = String(cand.repository || venue || pub || "").trim();
      if (repoVal) fields.repository = repoVal;
    } else if (resolvedItemType === "report") {
      const instVal = String(cand.institution || pub || venue || "").trim();
      if (instVal) fields.institution = instVal;
    } else if (resolvedItemType === "thesis") {
      const uniVal = String(cand.university || pub || venue || "").trim();
      if (uniVal) fields.university = uniVal;
    } else if (resolvedItemType === "webpage") {
      if (venue) fields.websiteTitle = venue;
    } else if (resolvedItemType === "book" || resolvedItemType === "document") {
      if (pub) fields.publisher = pub;
    } else {
      fields.publicationTitle = venue;
      fields.volume = vol;
      fields.issue = iss;
      fields.pages = pgs;
      if (pub && resolvedItemType !== "journalArticle" && resolvedItemType !== "magazineArticle" && resolvedItemType !== "newspaperArticle") {
        fields.publisher = pub;
      }
    }
    if (abstractStr) fields.abstractNote = abstractStr;
    const baseTag = isFrontier ? "#living-frontier" : "#library-sentinel-chased";
    const tagSet = new Set([baseTag]);
    if (Array.isArray(o.extraTags)) {
      for (let i = 0; i < o.extraTags.length; i++) {
        const t = String(o.extraTags[i] || "").trim();
        if (t) tagSet.add(t);
      }
    }
    return {
      itemType: resolvedItemType,
      fields,
      creators: Array.isArray(cand.creators) ? cand.creators.slice() : [],
      tags: Array.from(tagSet),
      oaPdfUrl,
      oaSource: oaPdfUrl ? String(cand.oaSource || cand.source || "") : "",
      dcRelationTargets: (linkDcRelation && citingItemUri) ? [citingItemUri] : [],
    };
  }

  /**
   * Pure Tag Case-Collision Detector (#llm vs #LLM vs #Llm).
   * Groups item tags case-insensitively and suggests the dominant (or cleanest upper/title-case) canonical tag.
   */
  function detectTagCaseCollisions(items) {
    const list = Array.isArray(items) ? items : [];
    const buckets = new Map();
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (!it) continue;
      const itemKey = String(it.key || it.id || "");
      const rawTags = Array.isArray(it.tags) ? it.tags : [];
      for (let t = 0; t < rawTags.length; t++) {
        const entry = rawTags[t];
        const tagStr = String(typeof entry === "string" ? entry : (entry && entry.tag) || "").trim();
        if (!tagStr) continue;
        const lower = tagStr.toLowerCase();
        if (!buckets.has(lower)) {
          buckets.set(lower, { counts: new Map(), itemKeys: new Set() });
        }
        const b = buckets.get(lower);
        b.counts.set(tagStr, (b.counts.get(tagStr) || 0) + 1);
        if (itemKey) b.itemKeys.add(itemKey);
      }
    }

    const collisions = [];
    buckets.forEach((b, lowerKey) => {
      if (b.counts.size < 2) return;
      const variants = [];
      b.counts.forEach((count, tag) => variants.push({ tag, count }));
      variants.sort((a, c) => {
        if (c.count !== a.count) return c.count - a.count;
        const upA = (a.tag.match(/[A-Z]/g) || []).length;
        const upC = (c.tag.match(/[A-Z]/g) || []).length;
        if (upC !== upA) return upC - upA;
        return a.tag.localeCompare(c.tag);
      });
      const totalUses = variants.reduce((acc, v) => acc + v.count, 0);
      collisions.push({
        lowerKey,
        canonicalTag: variants[0].tag,
        variants,
        totalUses,
        itemKeys: Array.from(b.itemKeys),
      });
    });

    collisions.sort((a, c) => c.totalUses - a.totalUses || a.lowerKey.localeCompare(c.lowerKey));
    return collisions;
  }

  const WINDOWS_RESERVED_FILENAME_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

  function sanitizeFilenameSegment(raw, maxLen) {
    let seg = String(raw || "")
      .replace(/[<>:"/\\|?*\x00-\x1F]+/g, " ")
      .replace(/\.\.+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, maxLen || 80)
      .replace(/^[. ]+|[. ]+$/g, "");
    if (WINDOWS_RESERVED_FILENAME_RE.test(seg)) seg += "_file";
    return seg;
  }

  /**
   * Pure Attachment Filename Linter ({{authorYear}} - {{title}}.pdf).
   * Flags opaque publisher/arXiv filenames (e.g. fulltext.pdf, 2401.12345v2.pdf, s41586-024.pdf)
   * or any attachment differing from the configured naming pattern.
   */
  function lintAttachmentFilenames(attachments, opts) {
    const list = Array.isArray(attachments) ? attachments : [];
    const o = opts || {};
    const pattern = String(o.pattern || "{{authorYear}} - {{title}}").trim() || "{{authorYear}} - {{title}}";
    const onlyOpaque = o.onlyOpaque === true;
    const out = [];

    for (let i = 0; i < list.length; i++) {
      const att = list[i];
      if (!att) continue;
      const cur = String(att.filename || "").trim();
      if (!cur) continue;
      const dotIdx = cur.lastIndexOf(".");
      const rawExt = dotIdx > 0 ? cur.slice(dotIdx).toLowerCase() : ".pdf";
      const ext = /^\.[a-z0-9]{1,8}$/.test(rawExt) ? rawExt : ".pdf";
      const curBase = dotIdx > 0 ? cur.slice(0, dotIdx) : cur;

      const creatorsStr = String(att.creators || "").trim();
      const firstAuthor = sanitizeFilenameSegment(creatorsStr.split(",")[0] || "Unknown", 36) || "Unknown";
      const year = sanitizeFilenameSegment(att.year || "n.d.", 10) || "n.d.";
      const authorYear = year && year !== "n.d." ? firstAuthor + " (" + year + ")" : firstAuthor;
      const shortTitle = sanitizeFilenameSegment(String(att.title || "Untitled").split(/[:?!]/)[0], 72) || "Untitled";
      const citekey = sanitizeFilenameSegment(att.citekey || (firstAuthor.toLowerCase() + year), 42);

      let proposedBase = pattern
        .replace(/\{\{\s*authorYear\s*\}\}/g, authorYear)
        .replace(/\{\{\s*firstAuthor\s*\}\}/g, firstAuthor)
        .replace(/\{\{\s*year\s*\}\}/g, year)
        .replace(/\{\{\s*title\s*\}\}/g, shortTitle)
        .replace(/\{\{\s*citekey\s*\}\}/g, citekey)
        .replace(/\{\{\s*itemKey\s*\}\}/g, sanitizeFilenameSegment(att.parentKey || att.key || "", 16));
      proposedBase = sanitizeFilenameSegment(proposedBase, 128);
      if (!proposedBase || proposedBase.includes("..") || /[\\/]/.test(proposedBase)) continue;
      if (WINDOWS_RESERVED_FILENAME_RE.test(proposedBase)) proposedBase += "_file";

      const proposedFilename = proposedBase + ext;
      const isOpaque =
        /^(?:fulltext|download|document|article|paper|main|content|pdf|view|unpaywall|out|index)$/i.test(curBase) ||
        /^(?:\d{4}\.\d{4,5}(?:v\d+)?|10\.\d{4,9}[_-].+|1-s2\.0-[a-z0-9_.-]+|s\d{5}-\d{3}-.+|pii[_-].+|[0-9a-f]{12,})$/i.test(curBase);

      if (cur !== proposedFilename && (!onlyOpaque || isOpaque)) {
        out.push({
          id: att.id != null ? att.id : null,
          key: String(att.key || ""),
          parentKey: String(att.parentKey || ""),
          title: String(att.title || ""),
          creators: creatorsStr,
          year: String(att.year || ""),
          currentFilename: cur,
          proposedFilename,
          isOpaque,
          changed: true,
        });
      }
    }
    return out;
  }

  // ── Pure-JS Interactive Sample Hygiene Demo Dataset (100% Zero-PII) ────────

  function buildSampleHygieneItems() {
    return [
      {
        id: "demo:SENT0001",
        key: "SENT0001",
        itemType: "journalArticle",
        title: "Perceptual Verisimilitude And The Framing Of Digital Art Editions",
        creators: "Sato, M. & Lin, H.",
        year: "2025",
        doi: "10.1093/aesthj/ayaf019",
        citekey: "satoPerceptualVerisimilitude2025",
        hasPdf: true,
        attachments: [{ key: "ATT00001", parentKey: "SENT0001", filename: "fulltext.pdf", contentType: "application/pdf", title: "Perceptual Verisimilitude And The Framing Of Digital Art Editions", creators: "Sato, M. & Lin, H.", year: "2025", citekey: "satoPerceptualVerisimilitude2025" }],
        tags: ["Authenticity", "Provenance"],
      },
      {
        id: "demo:SENT0002",
        key: "SENT0002",
        itemType: "preprint",
        title: "Custodial lineage and algorithmic originality in contemporary galleries",
        creators: "Okafor, T.",
        year: "2024",
        doi: "",
        url: "https://arxiv.org/abs/2404.11820",
        extra: "arXiv:2404.11820",
        citekey: "okaforCustodialLineage2024",
        hasPdf: true,
        attachments: [{ key: "ATT00002", parentKey: "SENT0002", filename: "2404.11820.pdf", contentType: "application/pdf", title: "Custodial lineage and algorithmic originality in contemporary galleries", creators: "Okafor, T.", year: "2024", citekey: "okaforCustodialLineage2024" }],
        tags: ["authenticity", "preprint"],
      },
      {
        id: "demo:SENT0003",
        key: "SENT0003",
        itemType: "journalArticle",
        title: "Museum lighting and aesthetic judgment in digital installations",
        creators: "Alvarez, C. & Chen, R.",
        year: "2023",
        doi: "10.1093/aesthj/ayac042",
        citekey: "alvarezMuseumLighting2023",
        hasPdf: true,
        attachments: [{ key: "ATT00003", parentKey: "SENT0003", filename: "Alvarez_2023_Museum_Lighting.pdf", contentType: "application/pdf", title: "Museum lighting and aesthetic judgment in digital installations", creators: "Alvarez, C. & Chen, R.", year: "2023", citekey: "alvarezMuseumLighting2023" }],
        tags: ["authenticity", "Exhibitions"],
      },
      {
        id: "demo:SENT0004",
        key: "SENT0004",
        itemType: "journalArticle",
        title: "Museum Lighting And Aesthetic Judgment In Digital Installations",
        creators: "Alvarez, C. & Chen, R.",
        year: "2023",
        doi: "10.1093/aesthj/ayac042",
        citekey: "alvarezMuseumLighting2023b",
        hasPdf: false,
        attachments: [],
        tags: ["exhibitions"],
      },
      {
        id: "demo:SENT0005",
        key: "SENT0005",
        itemType: "journalArticle",
        title: "Archival metadata governance across municipal collections",
        creators: "Patel, N.",
        year: "2024",
        doi: "10.1145/3613904.3642108",
        citekey: "patelArchivalMetadata2024",
        hasPdf: false,
        attachments: [],
        tags: ["provenance"],
      },
      {
        id: "demo:SENT0006",
        key: "SENT0006",
        itemType: "journalArticle",
        title: "Evaluating reflexive rigor in generic qualitative inquiry",
        creators: "Kowalski, E.",
        year: "2025",
        doi: "10.1177/1609406925101122",
        citekey: "kowalskiEvaluatingReflexive2025",
        hasPdf: true,
        attachments: [{ key: "ATT00006", parentKey: "SENT0006", filename: "Kowalski_2025_Reflexive_Rigor.pdf", contentType: "application/pdf", title: "Evaluating reflexive rigor in generic qualitative inquiry", creators: "Kowalski, E.", year: "2025", citekey: "kowalskiEvaluatingReflexive2025" }],
        tags: ["methodology"],
      },
    ];
  }

  function buildSampleHygieneAudit(opts) {
    const items = buildSampleHygieneItems();
    const report = auditLibraryHygiene(items, opts);
    const tagCollisions = detectTagCaseCollisions(items);
    const flatAtts = [];
    for (let i = 0; i < items.length; i++) {
      const atts = Array.isArray(items[i].attachments) ? items[i].attachments : [];
      for (let j = 0; j < atts.length; j++) flatAtts.push(atts[j]);
    }
    const filenameIssues = lintAttachmentFilenames(flatAtts);
    return {
      isDemo: true,
      items,
      report,
      tagCollisions,
      filenameIssues,
    };
  }

  // ── Study Chronicle Cohort Staleness Detector (Auto / On / Off) ────────────
  const SENTINEL_STALE_MODES = ["auto", "on", "off"];

  function normalizeSentinelStaleMode(raw) {
    const v = String(raw == null ? "auto" : raw).trim().toLowerCase();
    if (v === "off" || v === "false" || v === "disabled" || v === "0") return "off";
    if (v === "on" || v === "all" || v === "always" || v === "true" || v === "1") return "on";
    return "auto";
  }

  function extractChronicleCohortRefs(chronicleOrCohort) {
    const src = chronicleOrCohort && typeof chronicleOrCohort === "object" ? chronicleOrCohort : {};
    const citekeys = new Set();
    const zoteroKeys = new Set();
    const dois = new Set();
    const levelTimestamps = {};
    const recordedLevels = [];

    const addCk = (v) => {
      const clean = String(v || "").trim().replace(/^@+/, "").toLowerCase();
      if (clean) citekeys.add(clean);
    };
    const addZk = (v) => {
      const clean = String(v || "").trim().toUpperCase();
      if (clean) zoteroKeys.add(clean);
    };
    const addDoi = (v) => {
      const clean = normalizeDoi(v);
      if (clean) dois.add(clean);
    };
    const harvestObj = (obj) => {
      if (!obj || typeof obj !== "object") return;
      if (Array.isArray(obj.citekeys)) obj.citekeys.forEach(addCk);
      if (Array.isArray(obj.zoteroKeys)) obj.zoteroKeys.forEach(addZk);
      if (Array.isArray(obj.itemKeys)) obj.itemKeys.forEach(addZk);
      if (Array.isArray(obj.dois)) obj.dois.forEach(addDoi);
      if (obj.cohort && typeof obj.cohort === "object" && obj.cohort !== obj) harvestObj(obj.cohort);
      if (obj.rehydration && typeof obj.rehydration === "object" && obj.rehydration !== obj) harvestObj(obj.rehydration);
    };

    harvestObj(src);
    const levels = src.levels && typeof src.levels === "object" ? src.levels : null;
    if (levels) {
      const keys = Object.keys(levels);
      for (let i = 0; i < keys.length; i++) {
        const lk = keys[i];
        const lv = levels[lk];
        if (!lv || typeof lv !== "object") continue;
        const tsRaw = lv.updatedAt || lv.runAt || lv.timestamp || "";
        const tsMs = tsRaw ? Date.parse(String(tsRaw)) : NaN;
        if (lv.hasRun !== false && (Number.isFinite(tsMs) || lv.summary || lv.metrics)) {
          recordedLevels.push(lk);
          if (Number.isFinite(tsMs) && tsMs > 0) levelTimestamps[lk] = tsMs;
        }
        harvestObj(lv);
      }
    } else if (src.levelCode || src.stageId) {
      const lk = String(src.levelCode || src.stageId);
      recordedLevels.push(lk);
      const tsMs = Date.parse(String(src.updatedAt || src.runAt || src.timestamp || ""));
      if (Number.isFinite(tsMs) && tsMs > 0) levelTimestamps[lk] = tsMs;
    }

    let baselineMs = 0;
    const topTs = Date.parse(String(src.lastRunAt || src.updatedAt || ""));
    if (Number.isFinite(topTs) && topTs > 0) baselineMs = topTs;
    const lvKeys = Object.keys(levelTimestamps);
    for (let i = 0; i < lvKeys.length; i++) {
      const ms = levelTimestamps[lvKeys[i]];
      if (!baselineMs || ms < baselineMs) baselineMs = ms;
    }

    return {
      citekeys: Array.from(citekeys),
      zoteroKeys: Array.from(zoteroKeys),
      dois: Array.from(dois),
      levelTimestamps,
      recordedLevels,
      baselineMs,
    };
  }

  function evaluateStudyChronicleStaleness(chronicleOrCohort, libraryItems, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const mode = normalizeSentinelStaleMode(o.mode);
    const isActiveStudy = o.isActiveStudy !== false;
    if (mode === "off") {
      return {
        mode,
        evaluated: false,
        stale: false,
        severity: "green",
        skippedReason: "disabled",
        matchedCohortCount: 0,
        staleItemCount: 0,
        affectedLevels: [],
        reasons: [],
        counts: {
          retractions: 0,
          preprints: 0,
          missingPdfs: 0,
          missingDois: 0,
          apaTitleIssues: 0,
          tagCollisions: 0,
          untriagedNewItems: 0,
          modifiedSinceRun: 0,
          metadataDrift: 0,
        },
        itemFindings: [],
      };
    }
    if (mode === "auto" && !isActiveStudy) {
      return {
        mode,
        evaluated: false,
        stale: false,
        severity: "green",
        skippedReason: "auto-mode-inactive-study",
        matchedCohortCount: 0,
        staleItemCount: 0,
        affectedLevels: [],
        reasons: [],
        counts: {
          retractions: 0,
          preprints: 0,
          missingPdfs: 0,
          missingDois: 0,
          apaTitleIssues: 0,
          tagCollisions: 0,
          untriagedNewItems: 0,
          modifiedSinceRun: 0,
          metadataDrift: 0,
        },
        itemFindings: [],
      };
    }

    const refs = extractChronicleCohortRefs(chronicleOrCohort);
    const ckSet = new Set(refs.citekeys);
    const zkSet = new Set(refs.zoteroKeys);
    const doiSet = new Set(refs.dois);
    const studyTagSet = new Set(
      (Array.isArray(o.studyTags) ? o.studyTags : [])
        .map((t) => String(t || "").trim().replace(/^#+/, "").toLowerCase())
        .filter(Boolean)
    );
    const hasFilter = ckSet.size > 0 || zkSet.size > 0 || doiSet.size > 0 || studyTagSet.size > 0;
    const list = Array.isArray(libraryItems) ? libraryItems : [];

    if (!hasFilter && !o.allowUnfilteredLibrary) {
      return {
        mode,
        evaluated: true,
        stale: false,
        severity: "green",
        matchedCohortCount: 0,
        staleItemCount: 0,
        affectedLevels: [],
        reasons: [],
        counts: {
          retractions: 0,
          preprints: 0,
          missingPdfs: 0,
          missingDois: 0,
          apaTitleIssues: 0,
          tagCollisions: 0,
          untriagedNewItems: 0,
          modifiedSinceRun: 0,
          metadataDrift: 0,
        },
        itemFindings: [],
      };
    }

    const l2Level = chronicleOrCohort && chronicleOrCohort.levels && chronicleOrCohort.levels.L2;
    const l2CkSet = new Set(
      (l2Level && l2Level.rehydration && Array.isArray(l2Level.rehydration.citekeys) ? l2Level.rehydration.citekeys : [])
        .map((c) => String(c || "").trim().replace(/^@+/, "").toLowerCase())
        .filter(Boolean)
    );
    const l2TsMs = (refs.levelTimestamps && refs.levelTimestamps.L2) || refs.baselineMs || 0;

    const affectedSet = new Set();
    const itemFindings = [];
    const matchedItems = [];
    const counts = {
      retractions: 0,
      preprints: 0,
      missingPdfs: 0,
      missingDois: 0,
      apaTitleIssues: 0,
      tagCollisions: 0,
      untriagedNewItems: 0,
      modifiedSinceRun: 0,
      metadataDrift: 0,
    };

    const markRecordedDownstream = (candidates) => {
      for (let i = 0; i < candidates.length; i++) {
        const c = candidates[i];
        if (!refs.recordedLevels.length || refs.recordedLevels.indexOf(c) !== -1) {
          affectedSet.add(c);
        }
      }
    };

    let matchedCohortCount = 0;
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (!it || typeof it !== "object") continue;
      const ck = String(it.citekey || it.citationKey || "").trim().replace(/^@+/, "").toLowerCase();
      const zk = String(it.key || it.itemKey || "").trim().toUpperCase();
      const doi = normalizeDoi(it.doi || "");
      const normTags = Array.isArray(it.tags)
        ? it.tags.map((t) => String((t && t.tag) || t || "").trim().replace(/^#+/, "").toLowerCase()).filter(Boolean)
        : [];
      const inRecordedCohort = (ck && ckSet.has(ck)) || (zk && zkSet.has(zk)) || (doi && doiSet.has(doi));
      const inStudyTagScope = studyTagSet.size > 0 && normTags.some((t) => studyTagSet.has(t));

      if (hasFilter && !inRecordedCohort && !inStudyTagScope) {
        continue;
      }
      matchedCohortCount++;
      matchedItems.push(it);

      const issues = [];
      const isRetracted =
        Boolean(it.retracted || it.isRetracted) ||
        normTags.some((t) => t === "retracted" || t === "_retracted" || t === "retraction" || t.indexOf("retract") !== -1 || t === "expression-of-concern");
      if (isRetracted) {
        counts.retractions++;
        issues.push("retraction-or-concern");
        markRecordedDownstream(["L0", "L1", "L2", "L3", "L3.5", "L4"]);
      }

      const preprintInfo = detectPreprintSource(it);
      if (o.flagPreprints !== false && (it.publishedUpgradeDoi || it.publishedUpgradeAvailable || (preprintInfo && preprintInfo.isPreprint))) {
        counts.preprints++;
        issues.push(
          it.publishedUpgradeDoi || it.publishedUpgradeAvailable
            ? "preprint-upgrade-available"
            : `preprint-${(preprintInfo && preprintInfo.server) || "preprint"}`
        );
        markRecordedDownstream(["L0", "L2", "L3.5", "L4"]);
      }

      const iType = String(it.itemType || "journalArticle");
      if (it.hasPdf === false && SCHOLARLY_ITEM_TYPES.has(iType)) {
        counts.missingPdfs++;
        issues.push("missing-pdf");
        markRecordedDownstream(["L0", "L2", "L4"]);
      }

      if (o.checkMissingDois !== false && iType === "journalArticle" && !doi && Object.prototype.hasOwnProperty.call(it, "doi")) {
        counts.missingDois++;
        issues.push("missing-doi");
        markRecordedDownstream(["L0", "L3.5", "L4"]);
      }

      // Detect newly added un-triaged item matching study tag scope (not yet present in cohort/L2)
      if (!inRecordedCohort && inStudyTagScope) {
        const addedMs = Date.parse(String(it.dateAdded || it.dateModified || it.modifiedAt || ""));
        const notInL2 = !ck || !l2CkSet.has(ck);
        if (notInL2 && (!l2TsMs || !Number.isFinite(addedMs) || addedMs > l2TsMs + 1000)) {
          counts.untriagedNewItems++;
          issues.push("newly-added-untriaged");
          markRecordedDownstream(["L0", "L2", "L3", "L3.5"]);
        }
      }

      const modMs = Date.parse(String(it.dateModified || it.modifiedAt || it.annotationModifiedAt || ""));
      if (inRecordedCohort && Number.isFinite(modMs) && modMs > 0) {
        let newerThanAny = false;
        const tsKeys = Object.keys(refs.levelTimestamps);
        for (let k = 0; k < tsKeys.length; k++) {
          const lk = tsKeys[k];
          if (modMs > refs.levelTimestamps[lk] + 1000) {
            affectedSet.add(lk);
            newerThanAny = true;
          }
        }
        if (!tsKeys.length && refs.baselineMs > 0 && modMs > refs.baselineMs + 1000) {
          newerThanAny = true;
          markRecordedDownstream(["L0", "L1", "L2"]);
        }
        if (newerThanAny) {
          counts.modifiedSinceRun++;
          issues.push("modified-since-run");
        }
      }

      if (SCHOLARLY_ITEM_TYPES.has(iType) && (!String(it.year || "").trim() || !String(it.creators || it.author || "").trim())) {
        counts.metadataDrift++;
        issues.push("metadata-drift");
        markRecordedDownstream(["L0", "L3.5", "L4"]);
      }

      if (o.checkApaTitles !== false && it.title && SCHOLARLY_ITEM_TYPES.has(iType)) {
        const lint = lintApa7Title(it);
        if (lint && lint.titleChanged) {
          counts.apaTitleIssues++;
          issues.push("apa7-title-case");
          markRecordedDownstream(["L0", "L3.5", "L4"]);
        }
      }

      if (issues.length > 0) {
        itemFindings.push({
          key: zk || ck || doi || `item_${i}`,
          citekey: ck,
          title: String(it.title || "").slice(0, 140),
          issues,
        });
      }
    }

    // Check #tag case collisions across matched cohort items
    const tagCollisionList = o.checkTagCollisions !== false && matchedItems.length > 0
      ? detectTagCaseCollisions(matchedItems)
      : [];
    if (tagCollisionList.length > 0) {
      counts.tagCollisions = tagCollisionList.length;
      markRecordedDownstream(["L0", "L1", "L2"]);
    }

    const reasons = [];
    if (counts.retractions > 0) {
      reasons.push(`${counts.retractions} cohort source${counts.retractions === 1 ? "" : "s"} flagged retracted / expression of concern`);
    }
    if (counts.untriagedNewItems > 0) {
      reasons.push(`${counts.untriagedNewItems} newly added un-triaged source${counts.untriagedNewItems === 1 ? "" : "s"} in study scope`);
    }
    if (counts.modifiedSinceRun > 0) {
      reasons.push(`${counts.modifiedSinceRun} cohort source${counts.modifiedSinceRun === 1 ? "" : "s"} modified after Chronicle stage run`);
    }
    if (counts.preprints > 0) {
      reasons.push(`${counts.preprints} preprint${counts.preprints === 1 ? "" : "s"} in cohort — check Sentinel for published journal upgrade`);
    }
    if (counts.missingPdfs > 0) {
      reasons.push(`${counts.missingPdfs} cohort source${counts.missingPdfs === 1 ? "" : "s"} missing PDF attachment`);
    }
    if (counts.missingDois > 0) {
      reasons.push(`${counts.missingDois} cohort journal article${counts.missingDois === 1 ? "" : "s"} missing DOI`);
    }
    if (counts.apaTitleIssues > 0) {
      reasons.push(`${counts.apaTitleIssues} cohort title${counts.apaTitleIssues === 1 ? "" : "s"} with APA 7 title-case regression`);
    }
    if (counts.tagCollisions > 0) {
      const sampleCols = tagCollisionList
        .slice(0, 2)
        .map((c) =>
          (c.variants || [])
            .map((v) => String(typeof v === "string" ? v : (v && v.tag) || "").trim())
            .filter(Boolean)
            .join(" vs ")
        )
        .filter(Boolean)
        .join("; ");
      reasons.push(`${counts.tagCollisions} #tag case collision${counts.tagCollisions === 1 ? "" : "s"} in cohort${sampleCols ? ` (${sampleCols})` : ""}`);
    }
    if (counts.metadataDrift > 0) {
      reasons.push(`${counts.metadataDrift} cohort source${counts.metadataDrift === 1 ? "" : "s"} with incomplete citation metadata`);
    }

    const stale = reasons.length > 0;
    if (stale && affectedSet.size === 0) {
      affectedSet.add("L0");
    }

    return {
      mode,
      evaluated: true,
      stale,
      severity: stale ? "orange" : "green",
      matchedCohortCount,
      staleItemCount: itemFindings.length,
      affectedLevels: Array.from(affectedSet),
      reasons,
      counts,
      itemFindings,
    };
  }

  // ── 3-Mode Zotero Collection & Shared/Group Library Destination Engine ─────

  function foldDestinationSearchText(str) {
    const raw = String(str || "");
    const decomposed = typeof raw.normalize === "function" ? raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "") : raw;
    return decomposed.toLowerCase().replace(/\s+/g, " ").trim();
  }

  function buildImportDestinationsCatalog(rawLibraries, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const includeInbox = o.includeInbox !== false;
    const inboxName = String(o.inboxName || "_Frontier_Inbox").trim() || "_Frontier_Inbox";
    const inboxLow = inboxName.toLowerCase();
    const activeTarget = o.activeTarget && typeof o.activeTarget === "object" ? o.activeTarget : null;
    const activeScopeId = activeTarget && activeTarget.scopeId != null ? String(activeTarget.scopeId).trim() : "";
    const activeColKey = activeTarget && activeTarget.collectionKey ? String(activeTarget.collectionKey).trim().toUpperCase() : "";
    const activeColId = activeTarget && activeTarget.collectionId != null && activeTarget.collectionId !== ""
      ? String(activeTarget.collectionId).trim()
      : "";
    const recentList = Array.isArray(o.recentIds) ? o.recentIds.map((x) => String(x || "").trim()).filter(Boolean) : [];
    const recentRankMap = new Map();
    for (let ri = 0; ri < recentList.length; ri++) {
      if (!recentRankMap.has(recentList[ri])) recentRankMap.set(recentList[ri], ri);
    }

    const inputLibs = Array.isArray(rawLibraries) && rawLibraries.length
      ? rawLibraries
      : [{ scopeId: "users/0", name: "My Library", type: "user", editable: true, collections: [] }];

    const libraries = [];
    const personalLibraries = [];
    const groupLibraries = [];
    const editableGroupLibraries = [];
    const readOnlyGroupLibraries = [];
    const allDestinations = [];
    const byDestId = new Map();

    const registerDest = (dest) => {
      if (recentRankMap.has(dest.destId)) {
        dest.isRecent = true;
        dest.recentRank = recentRankMap.get(dest.destId);
      } else {
        dest.isRecent = false;
        dest.recentRank = 9999;
      }
      const searchParts = [
        dest.libraryName,
        dest.isGroup ? "shared group library" : "personal my library",
        dest.kind,
        dest.targetLabel,
        dest.shortTargetLabel,
        dest.pathLabel || "",
        dest.autoCreate ? "auto-create staging inbox" : "",
      ];
      dest._searchHay = foldDestinationSearchText(searchParts.filter(Boolean).join(" "));
      allDestinations.push(dest);
      byDestId.set(dest.destId, dest);
      return dest;
    };

    for (let li = 0; li < inputLibs.length; li++) {
      const rawLib = inputLibs[li];
      if (!rawLib || typeof rawLib !== "object") continue;
      const isGroup =
        rawLib.type === "group" ||
        rawLib.isGroup === true ||
        /^groups\//i.test(String(rawLib.scopeId || rawLib.apiPath || ""));
      const scopeId = String(
        rawLib.scopeId != null
          ? rawLib.scopeId
          : rawLib.apiPath != null
          ? rawLib.apiPath
          : rawLib.libraryID != null
          ? "lib:" + rawLib.libraryID
          : isGroup
          ? "groups/" + li
          : "users/0"
      ).trim();
      const libraryID = rawLib.libraryID != null ? rawLib.libraryID : null;
      const libraryName = String(rawLib.name || (isGroup ? "Shared Library" : "My Library")).trim() || (isGroup ? "Shared Library" : "My Library");
      const editable = rawLib.editable !== false;
      const filesEditable = rawLib.filesEditable !== false;
      const libItemCount = Number(rawLib.itemCount) || 0;

      const rawCols = Array.isArray(rawLib.collections) ? rawLib.collections : [];
      const normCols = [];
      const colByKey = new Map();
      const colById = new Map();

      for (let ci = 0; ci < rawCols.length; ci++) {
        const rc = rawCols[ci];
        if (!rc || typeof rc !== "object") continue;
        const d = rc.data && typeof rc.data === "object" ? rc.data : rc;
        if (rc.deleted || d.deleted) continue;
        const key = d.key ? String(d.key).trim().toUpperCase() : (rc.key ? String(rc.key).trim().toUpperCase() : "");
        const id = rc.id != null ? rc.id : (d.id != null ? d.id : null);
        if (!key && id == null) continue;
        const rawParent =
          d.parentCollection !== undefined && d.parentCollection !== false
            ? d.parentCollection
            : rc.parentKey !== undefined && rc.parentKey !== false
            ? rc.parentKey
            : rc.parentCollection !== undefined && rc.parentCollection !== false
            ? rc.parentCollection
            : "";
        const parentKey = rawParent ? String(rawParent).trim().toUpperCase() : "";
        const parentId = rc.parentID != null ? rc.parentID : (d.parentID != null ? d.parentID : null);
        const name = String(d.name || rc.name || key || id).trim() || String(key || id);
        const itemCount = Number(rc.totalCount != null ? rc.totalCount : rc.itemCount != null ? rc.itemCount : (rc.meta && rc.meta.numItems) || 0) || 0;
        const colEntry = {
          id,
          key,
          token: key || String(id),
          name,
          parentKey,
          parentId,
          itemCount,
          totalCount: itemCount,
          children: [],
          pathLabel: name,
          depth: 0,
        };
        normCols.push(colEntry);
        if (key) colByKey.set(key, colEntry);
        if (id != null) colById.set(String(id), colEntry);
      }

      // Link parent/child collection hierarchy
      const rootNodes = [];
      for (let ci = 0; ci < normCols.length; ci++) {
        const node = normCols[ci];
        const parent =
          (node.parentKey && colByKey.get(node.parentKey)) ||
          (node.parentId != null && colById.get(String(node.parentId))) ||
          null;
        if (parent && parent !== node) {
          parent.children.push(node);
        } else {
          rootNodes.push(node);
        }
      }

      const sortTree = (nodes, prefix, depth, visited) => {
        nodes.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
        let sum = 0;
        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i];
          const guardKey = n.token;
          if (visited.has(guardKey)) continue;
          visited.add(guardKey);
          n.depth = depth;
          n.pathLabel = prefix ? (prefix + " / " + n.name) : n.name;
          if (n.children.length > 0) {
            const childSum = sortTree(n.children, n.pathLabel, depth + 1, visited);
            if (!n.totalCount && childSum > 0) n.totalCount = childSum;
          }
          sum += n.totalCount || 0;
        }
        return sum;
      };
      sortTree(rootNodes, "", 0, new Set());

      let existingInbox = null;
      for (let ci = 0; ci < rootNodes.length; ci++) {
        if (rootNodes[ci].name.toLowerCase() === inboxLow) {
          existingInbox = rootNodes[ci];
          break;
        }
      }
      if (!existingInbox) {
        for (let ci = 0; ci < normCols.length; ci++) {
          if (normCols[ci].name.toLowerCase() === inboxLow) {
            existingInbox = normCols[ci];
            break;
          }
        }
      }

      let inboxDest = null;
      let rootDest = null;
      const libColDests = [];

      if (editable) {
        if (includeInbox) {
          const isActInbox = Boolean(
            existingInbox &&
            activeScopeId === scopeId &&
            ((activeColKey && existingInbox.key === activeColKey) ||
              (activeColId && existingInbox.id != null && String(existingInbox.id) === activeColId))
          );
          inboxDest = registerDest({
            destId: scopeId + "::inbox",
            kind: "inbox",
            scopeId,
            libraryID,
            libraryName,
            isGroup,
            editable: true,
            filesEditable,
            inboxName,
            inboxExists: Boolean(existingInbox),
            autoCreate: !existingInbox,
            collectionKey: existingInbox ? existingInbox.key : "",
            collectionId: existingInbox ? existingInbox.id : null,
            itemCount: existingInbox ? (existingInbox.totalCount || 0) : 0,
            isActiveScope: isActInbox,
            targetLabel: existingInbox ? inboxName : (inboxName + " (auto-create)"),
            shortTargetLabel: inboxName,
            pathLabel: existingInbox ? existingInbox.pathLabel : inboxName,
            fullLabel: isGroup ? (libraryName + " / " + inboxName) : inboxName,
          });
        }

        const isActRoot = Boolean(activeScopeId === scopeId && !activeColKey && !activeColId);
        rootDest = registerDest({
          destId: scopeId + "::root",
          kind: "root",
          scopeId,
          libraryID,
          libraryName,
          isGroup,
          editable: true,
          filesEditable,
          collectionKey: "",
          collectionId: null,
          itemCount: libItemCount,
          isActiveScope: isActRoot,
          targetLabel: "Library Root (Unfiled)",
          shortTargetLabel: "Library Root",
          pathLabel: "",
          fullLabel: libraryName + " (Root)",
        });

        const flattenTreeDests = (nodes) => {
          for (let i = 0; i < nodes.length; i++) {
            const n = nodes[i];
            const skipTopInbox = Boolean(includeInbox && existingInbox && n === existingInbox && n.children.length === 0);
            if (!skipTopInbox) {
              const isActCol = Boolean(
                activeScopeId === scopeId &&
                ((activeColKey && n.key === activeColKey) ||
                  (activeColId && n.id != null && String(n.id) === activeColId))
              );
              const d = registerDest({
                destId: scopeId + "::col:" + n.token,
                kind: "collection",
                scopeId,
                libraryID,
                libraryName,
                isGroup,
                editable: true,
                filesEditable,
                collectionKey: n.key,
                collectionId: n.id,
                name: n.name,
                pathLabel: n.pathLabel,
                depth: n.depth,
                itemCount: n.totalCount || 0,
                isActiveScope: isActCol,
                targetLabel: n.pathLabel,
                shortTargetLabel: n.name,
                fullLabel: libraryName + " / " + n.pathLabel,
              });
              n.destId = d.destId;
              n.isActiveScope = isActCol;
              libColDests.push(d);
            } else if (inboxDest) {
              n.destId = inboxDest.destId;
            }
            if (n.children.length > 0) flattenTreeDests(n.children);
          }
        };
        flattenTreeDests(rootNodes);
      }

      const displayTreeNodes = includeInbox && existingInbox
        ? rootNodes.filter((n) => !(n === existingInbox && n.children.length === 0))
        : rootNodes;

      const libRec = {
        scopeId,
        libraryID,
        name: libraryName,
        type: isGroup ? "group" : "user",
        isGroup,
        editable,
        filesEditable,
        itemCount: libItemCount,
        collectionCount: normCols.length,
        treeNodes: displayTreeNodes,
        allCollections: normCols,
        inboxDest,
        rootDest,
        collectionDests: libColDests,
      };
      libraries.push(libRec);
      if (isGroup) {
        groupLibraries.push(libRec);
        if (editable) editableGroupLibraries.push(libRec);
        else readOnlyGroupLibraries.push(libRec);
      } else {
        personalLibraries.push(libRec);
      }
    }

    const activeDestination = allDestinations.find((d) => d.isActiveScope) || null;
    const recentDestinations = recentList
      .map((id) => byDestId.get(id))
      .filter(Boolean);

    const primaryPersonal = personalLibraries.find((l) => l.editable) || libraries.find((l) => l.editable) || null;
    const defaultDestination =
      (primaryPersonal && (primaryPersonal.inboxDest || primaryPersonal.rootDest)) ||
      allDestinations[0] ||
      null;

    return {
      inboxName,
      includeInbox,
      libraries,
      personalLibraries,
      groupLibraries,
      editableGroupLibraries,
      readOnlyGroupLibraries,
      allDestinations,
      byDestId,
      recentDestinations,
      activeDestination,
      defaultDestination,
    };
  }

  function resolveImportDestination(catalog, selection, fallbackScopeId) {
    if (!catalog || !Array.isArray(catalog.allDestinations) || !catalog.allDestinations.length) {
      return null;
    }
    const prefScope = String(fallbackScopeId || (catalog.defaultDestination && catalog.defaultDestination.scopeId) || "users/0").trim();
    if (!selection) {
      const scopedLib = catalog.libraries.find((l) => l.scopeId === prefScope && l.editable);
      return (scopedLib && (scopedLib.inboxDest || scopedLib.rootDest)) || catalog.defaultDestination;
    }
    if (typeof selection === "object") {
      if (selection.destId && catalog.byDestId.has(selection.destId)) {
        return catalog.byDestId.get(selection.destId);
      }
      const sc = String(selection.scopeId || selection.libraryScope || prefScope).trim();
      const k = String(selection.kind || selection.mode || "inbox").trim();
      if (k === "inbox" && catalog.byDestId.has(sc + "::inbox")) return catalog.byDestId.get(sc + "::inbox");
      if (k === "root" && catalog.byDestId.has(sc + "::root")) return catalog.byDestId.get(sc + "::root");
      if (k === "active" && catalog.activeDestination) return catalog.activeDestination;
      const tok = selection.collectionKey
        ? String(selection.collectionKey).trim().toUpperCase()
        : selection.collectionId != null
        ? String(selection.collectionId).trim()
        : "";
      if (tok && catalog.byDestId.has(sc + "::col:" + tok)) return catalog.byDestId.get(sc + "::col:" + tok);
    }

    const raw = String(selection).trim();
    if (catalog.byDestId.has(raw)) return catalog.byDestId.get(raw);
    if (raw === "active" && catalog.activeDestination) return catalog.activeDestination;
    if (raw === "inbox") {
      return catalog.byDestId.get(prefScope + "::inbox") || catalog.defaultDestination;
    }
    if (raw === "root") {
      return catalog.byDestId.get(prefScope + "::root") || catalog.defaultDestination;
    }
    if (raw.indexOf("col:") === 0) {
      const tok = raw.slice(4).trim();
      const tokUp = tok.toUpperCase();
      if (catalog.byDestId.has(prefScope + "::col:" + tokUp)) return catalog.byDestId.get(prefScope + "::col:" + tokUp);
      if (catalog.byDestId.has(prefScope + "::col:" + tok)) return catalog.byDestId.get(prefScope + "::col:" + tok);
      const anyHit = catalog.allDestinations.find(
        (d) => d.kind === "collection" && (d.collectionKey === tokUp || String(d.collectionId) === tok)
      );
      if (anyHit) return anyHit;
    }
    return catalog.defaultDestination;
  }

  function filterImportDestinations(catalog, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    if (!catalog) return { mode: "search", items: [], treeEntries: [], selectedLibrary: null, sharedCards: [], quickTargets: [], recentTargets: [] };
    const mode = o.mode === "tree" || o.mode === "shared" ? o.mode : "search";
    const qFold = foldDestinationSearchText(o.query || "");
    const qTokens = qFold ? qFold.split(" ").filter(Boolean) : [];

    const matchesQuery = (hay) => {
      if (!qTokens.length) return true;
      for (let i = 0; i < qTokens.length; i++) {
        if (hay.indexOf(qTokens[i]) === -1) return false;
      }
      return true;
    };

    if (mode === "search") {
      const matched = catalog.allDestinations.filter((d) => matchesQuery(d._searchHay));
      matched.sort((a, b) => {
        if (!qTokens.length) {
          if (a.isActiveScope !== b.isActiveScope) return a.isActiveScope ? -1 : 1;
          if (a.isRecent !== b.isRecent) return a.isRecent ? -1 : 1;
          if (a.isRecent && b.isRecent && a.recentRank !== b.recentRank) return a.recentRank - b.recentRank;
          const rankKind = (d) => {
            if (!d.isGroup && d.kind === "inbox") return 0;
            if (d.isGroup && d.kind === "inbox") return 1;
            if (d.isGroup && d.kind === "root") return 2;
            if (!d.isGroup && d.kind === "root") return 3;
            return d.isGroup ? 4 : 5;
          };
          const rkA = rankKind(a);
          const rkB = rankKind(b);
          if (rkA !== rkB) return rkA - rkB;
        } else {
          const exactNameA = foldDestinationSearchText(a.shortTargetLabel || "") === qFold || foldDestinationSearchText(a.libraryName) === qFold ? 0 : 1;
          const exactNameB = foldDestinationSearchText(b.shortTargetLabel || "") === qFold || foldDestinationSearchText(b.libraryName) === qFold ? 0 : 1;
          if (exactNameA !== exactNameB) return exactNameA - exactNameB;
          if (a.kind !== b.kind) {
            const kr = { inbox: 0, root: 1, collection: 2 };
            if ((kr[a.kind] ?? 3) !== (kr[b.kind] ?? 3)) return (kr[a.kind] ?? 3) - (kr[b.kind] ?? 3);
          }
        }
        if (a.libraryName !== b.libraryName) return a.libraryName.localeCompare(b.libraryName);
        return String(a.targetLabel || "").localeCompare(String(b.targetLabel || ""), undefined, { numeric: true, sensitivity: "base" });
      });
      return { mode, items: matched };
    }

    if (mode === "tree") {
      const requestedScope = String(o.selectedScopeId || "").trim();
      const selectedLibrary =
        catalog.libraries.find((l) => l.scopeId === requestedScope) ||
        catalog.personalLibraries[0] ||
        catalog.libraries[0] ||
        null;
      const filterNodes = (nodes) => {
        const out = [];
        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i];
          const hay = foldDestinationSearchText(n.name + " " + n.pathLabel);
          const selfOk = matchesQuery(hay);
          const childHits = n.children && n.children.length ? filterNodes(n.children) : [];
          if (selfOk || childHits.length > 0) {
            out.push({
              node: n,
              children: selfOk && !qTokens.length
                ? (n.children || []).map((c) => ({ node: c, children: null, autoExpand: false }))
                : (childHits.length > 0 ? childHits : (selfOk ? (n.children || []).map((c) => ({ node: c, children: null, autoExpand: false })) : [])),
              autoExpand: Boolean(qTokens.length > 0 && childHits.length > 0),
            });
          }
        }
        return out;
      };
      const treeEntries = selectedLibrary ? filterNodes(selectedLibrary.treeNodes || []) : [];
      return {
        mode,
        selectedLibrary,
        treeEntries,
      };
    }

    // Mode 3: "shared" — Shared/Group Libraries + Quick Staging Targets + Recent
    const sharedCards = catalog.groupLibraries
      .filter((g) => !qTokens.length || matchesQuery(foldDestinationSearchText(g.name + " shared group library")))
      .map((g) => ({
        scopeId: g.scopeId,
        libraryID: g.libraryID,
        name: g.name,
        editable: g.editable,
        filesEditable: g.filesEditable,
        itemCount: g.itemCount,
        collectionCount: g.collectionCount,
        inboxDest: g.inboxDest,
        rootDest: g.rootDest,
        topCollections: (g.collectionDests || []).slice(0, 4),
      }));

    const quickTargets = [];
    if (catalog.activeDestination && matchesQuery(catalog.activeDestination._searchHay)) {
      quickTargets.push(catalog.activeDestination);
    }
    for (let i = 0; i < catalog.personalLibraries.length; i++) {
      const pl = catalog.personalLibraries[i];
      if (pl.inboxDest && !quickTargets.includes(pl.inboxDest) && matchesQuery(pl.inboxDest._searchHay)) {
        quickTargets.push(pl.inboxDest);
      }
      if (pl.rootDest && !quickTargets.includes(pl.rootDest) && matchesQuery(pl.rootDest._searchHay)) {
        quickTargets.push(pl.rootDest);
      }
    }
    const recentTargets = (catalog.recentDestinations || []).filter((d) => matchesQuery(d._searchHay));
    return {
      mode,
      sharedCards,
      quickTargets,
      recentTargets,
    };
  }

  function formatDestinationButtonParts(dest) {
    if (!dest) {
      return {
        scopeBadge: "My Library",
        isGroup: false,
        kind: "inbox",
        targetText: "_Frontier_Inbox (auto-create)",
        autoCreate: true,
        tooltip: "Import destination: My Library / _Frontier_Inbox (click to browse Collections & Shared Libraries)",
      };
    }
    const scopeBadge = dest.isGroup ? dest.libraryName : (dest.libraryName || "My Library");
    let targetText = dest.targetLabel || dest.shortTargetLabel || "Library Root";
    if (dest.kind === "inbox") {
      targetText = dest.autoCreate ? (dest.inboxName + " (auto-create)") : dest.inboxName;
    } else if (dest.kind === "root") {
      targetText = "Library Root";
    } else if (dest.kind === "collection") {
      targetText = dest.pathLabel || dest.name || dest.targetLabel;
    }
    return {
      scopeBadge,
      isGroup: Boolean(dest.isGroup),
      kind: dest.kind,
      targetText,
      autoCreate: Boolean(dest.autoCreate),
      filesEditable: dest.filesEditable !== false,
      tooltip:
        "Destination: " +
        scopeBadge +
        (dest.isGroup ? " (Shared Zotero Library)" : "") +
        " ▸ " +
        targetText +
        " — Click to open 3-Mode Collection & Shared Library Browser",
    };
  }

  return {
    CORE_VERSION,
    SENTINEL_PLUGIN_ID,
    SCHOLARLY_ITEM_TYPES,
    SENTINEL_STALE_MODES,
    normalizeSentinelStaleMode,
    extractChronicleCohortRefs,
    evaluateStudyChronicleStaleness,
    normalizeDoi,
    normalizeTitleKey,
    titleJaccardSimilarity,
    toApa7SentenceCase,
    lintApa7Title,
    detectPreprintSource,
    buildPublishedLookupUrl,
    parsePublishedUpgradeCandidate,
    planPreprintUpgradeMerge,
    auditLibraryHygiene,
    normalizeOpenAlexWorkId,
    reconstructOpenAlexAbstract,
    buildOpenAlexFrontierUrl,
    buildOpenAlexResolveWorkUrl,
    indexLibraryItemsForLookup,
    matchCandidateInLibrary,
    normalizeFrontierResults,
    summarizeFrontierTelemetry,
    filterFrontierResultsByLens,
    renderFrontierTelemetryGaugeSVG,
    extractFrontierSeedsFromObjectives,
    formatFrontierDigestMD,
    formatHygieneReportMD,
    parseSelectedReferenceText,
    parseBibliographyBlock,
    buildCitationChaserLookupUrls,
    parseCitationChaserCandidate,
    parseCitationChaserCandidates,
    buildUnpaywallLookupUrl,
    extractUnpaywallPdfUrl,
    planZoteroImportItem,
    detectTagCaseCollisions,
    lintAttachmentFilenames,
    buildSampleHygieneItems,
    buildSampleHygieneAudit,
    foldDestinationSearchText,
    buildImportDestinationsCatalog,
    resolveImportDestination,
    filterImportDestinations,
    formatDestinationButtonParts,
  };
});
