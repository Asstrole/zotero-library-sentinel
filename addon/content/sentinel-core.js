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
    "Sartre", "Deleuze", "Guattari", "Simondon", "Latour", "Haraway", "Turing", "Shannon", "Dijkstra",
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

  function stripUnbalancedTrailingParensAndPunct(raw) {
    let s = String(raw || "").trim();
    while (s) {
      if (/[.,;\]`*>_]$/.test(s)) {
        s = s.slice(0, -1).trim();
        continue;
      }
      if (s.endsWith(")")) {
        const opens = (s.match(/\(/g) || []).length;
        const closes = (s.match(/\)/g) || []).length;
        if (closes > opens) {
          s = s.slice(0, -1).trim();
          continue;
        }
      }
      break;
    }
    return s;
  }

  const ARXIV_ID_CLEAN_RE = /^(?:\d{4}\.\d{4,5}|[a-z-]+(?:\.[A-Z]{2})?\/\d{7})(?:v\d+)?$/i;

  function normalizeArxivId(raw) {
    const s = String(raw || "")
      .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, "")
      .trim()
      .replace(/^arxiv:\s*/i, "")
      .trim();
    return ARXIV_ID_CLEAN_RE.test(s) ? s : "";
  }

  function normalizeDoi(raw) {
    let s = String(raw || "").replace(/[\u200B-\u200D\uFEFF\u00AD]/g, "").trim();
    if (!s) return "";
    s = s.replace(/^[`*<([\s]+/, "");
    s = s.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "");
    s = s.replace(/^doi\s*:\s*/i, "");
    s = s.split(/[\s"'<>\\\x00-\x1F\x7F]/)[0] || "";
    s = stripUnbalancedTrailingParensAndPunct(s).toLowerCase();
    if (!s || /[\s"'<>\\\x00-\x1F\x7F]/.test(s)) return "";
    return /^10\.\d{4,9}\/\S+$/.test(s) ? s : "";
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
    // e.g. LLM, AI, COVID-19, COVID19, T01, L0, L1, G20, H1N1, B12, 3D, 5G, S1, RQ1, SHA-256, GIS–ML, V2X, LLMs, U.S.A.
    if (DOTTED_INITIALISM_RE.test(word)) return true;
    if (/^[A-Z]{2,}s?$/.test(word)) return true;
    if (/^(?:[A-Z]{1,6}\d+[A-Z0-9-]*|\d+[A-Z]{1,4}[A-Z0-9-]*)s?$/.test(word)) return true;
    if (/^[A-Z0-9]{2,}(?:[-–—][A-Z0-9]+)+$/.test(word) && /[A-Z]/.test(word)) return true;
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
    const preserveProperNounCase = Boolean(opts && opts.preserveProperNounCase);
    const hasInitialDot = Boolean(opts && opts.hasInitialDot);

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

    // Handle possessives like "Bayes's", "Hirst's", "LLM's", or "U.S.A.'s"
    const possMatch = /^(.+)('s|\u2019s)$/i.exec(coreWord);
    if (possMatch) {
      const base = convertSingleToken(possMatch[1], {
        forceCap,
        isAllCapsTitle,
        extraMap,
        prevWordCap,
        suppressMetaBrand,
        preserveProperNounCase,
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
              preserveProperNounCase: preserveProperNounCase && !isMetaPrefixCompound,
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

    // When original title is NOT all-caps, preserve acronyms, alphanumeric codes, mixed-case identifiers, and proper names in already-sentence-case titles
    if (!isAllCapsTitle) {
      if (isAllCapsAcronym(coreWord)) return coreWord;
      if (isMixedCaseIdentifier(coreWord)) return coreWord;
      if (preserveProperNounCase && !forceCap && !MINOR_WORDS.has(low)) {
        if (/^\p{Lu}[\p{Ll}'\u2019]+$/u.test(coreWord)) return coreWord;
        if (hasInitialDot && /^\p{Lu}$/u.test(coreWord)) return coreWord;
      }
    } else if (
      /^(?:COVID|SARS|PCR|NFT|LLM|MRI|EEG|DNA|RNA|API|URL|DOI|PDF|HTML|SVG|UI|UX|VR|AR|XR)$/.test(coreWord) ||
      /^(?:[A-Z]{1,6}\d+[A-Z0-9]*|\d+[A-Z]{1,4}[A-Z0-9]*)$/.test(coreWord)
    ) {
      return coreWord;
    }

    return forceCap ? capitalizeFirstLetter(low) : low;
  }

  function detectAlreadySentenceCaseTitle(working, isAllCapsTitle, extraMap) {
    if (isAllCapsTitle || !working) return false;
    const scanRe = /([(\["'\u201C\u2018]*)([^\s]+?)([)\]"'\u201D\u2019.,;:!?\u2014]*)(?=\s|$)/g;
    let m;
    let segForceCap = true;
    let prevRaw = "";
    let lowerContentWords = 0;
    let capNonDictWords = 0;
    let segLower = 0;
    let segCap = 0;
    let hasTitleCaseSegment = false;
    let prevWasCapNonDict = false;
    let adjacentCapPairCount = 0;

    const flushSegment = () => {
      if (segCap >= 2 && segLower === 0) {
        hasTitleCaseSegment = true;
      }
      segLower = 0;
      segCap = 0;
      prevWasCapNonDict = false;
    };

    while ((m = scanRe.exec(working)) !== null) {
      let cw = m[2] || "";
      let tp = m[3] || "";
      if (/^\uE020\d+\uE021$/.test(cw)) {
        segForceCap = /[:!?\u2014]$/.test(tp);
        prevRaw = cw;
        prevWasCapNonDict = false;
        continue;
      }
      if (tp.startsWith(".")) {
        const wd = cw + ".";
        if (DOTTED_INITIALISM_RE.test(wd) || DEGREE_ABBR_MAP.has(wd.toLowerCase())) {
          cw = wd;
          tp = tp.slice(1);
        }
      }
      if (cw === "\u2014" || cw === "--" || cw === "?" || cw === "!" || cw === ":") {
        flushSegment();
        segForceCap = true;
        prevRaw = cw;
        continue;
      }

      const baseWord = cw.replace(/(?:'s|\u2019s)$/i, "");
      const low = baseWord.toLowerCase();
      const prevWordCap = /^(?:Part|Phase|Study|Volume|Vol\.?|Chapter|Section|Edition|Experiment|Series|Paper|Essay|Act|Book)$/i.test(prevRaw);

      if (!segForceCap && low !== "i" && !MINOR_WORDS.has(low)) {
        const isKnownDictOrCode =
          DEGREE_ABBR_MAP.has(low) ||
          DOTTED_INITIALISM_RE.test(baseWord) ||
          ACRONYM_MAP.has(low) ||
          PROPER_NOUN_MAP.has(low) ||
          Boolean(extraMap && extraMap.has(low)) ||
          isAllCapsAcronym(baseWord) ||
          isMixedCaseIdentifier(baseWord) ||
          (prevWordCap && ROMAN_NUMERAL_RE.test(baseWord));

        if (!isKnownDictOrCode) {
          const lettersOnly = baseWord.replace(/[^\p{L}]/gu, "");
          if (lettersOnly.length >= 4) {
            if (/^\p{Ll}+(?:[-–'\u2019]\p{Ll}+)*$/u.test(baseWord)) {
              lowerContentWords += 1;
              segLower += 1;
              prevWasCapNonDict = false;
            } else if (/^\p{Lu}/u.test(baseWord) || /[-–'\u2019]\p{Lu}/u.test(baseWord)) {
              capNonDictWords += 1;
              segCap += 1;
              if (prevWasCapNonDict) adjacentCapPairCount += 1;
              prevWasCapNonDict = true;
            } else {
              prevWasCapNonDict = false;
            }
          } else {
            prevWasCapNonDict = false;
          }
        } else {
          prevWasCapNonDict = false;
        }
      } else {
        prevWasCapNonDict = false;
      }

      prevRaw = cw;
      if (/[:!?\u2014]$/.test(tp) || cw.slice(-1) === ":") {
        flushSegment();
        segForceCap = true;
      } else {
        segForceCap = false;
      }
    }
    flushSegment();

    if (hasTitleCaseSegment || lowerContentWords < 2) return false;
    if (lowerContentWords >= capNonDictWords * 2) return true;
    const totalMeasured = lowerContentWords + capNonDictWords;
    if (totalMeasured > 0 && capNonDictWords / totalMeasured <= 0.34) return true;
    if (lowerContentWords >= 3 && capNonDictWords === 2 && adjacentCapPairCount === 1) return true;
    return false;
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
    const preserveProperNounCase = detectAlreadySentenceCaseTitle(working, isAllCapsTitle, extraMap);

    // Tokenize while keeping exact whitespace and punctuation separators intact
    const tokenRe = /([(\["'\u201C\u2018]*)([^\s]+?)([)\]"'\u201D\u2019.,;:!?\u2014]*)(?=\s|$)/g;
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
        preserveProperNounCase,
        hasInitialDot: trailPunct.startsWith("."),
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

    const brokenLinkedAttachments = detectBrokenLinkedAttachments(list);
    const scannedPdfItems = detectScannedImageOnlyPdfs(list);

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
      brokenLinkedAttachments,
      brokenLinkCount: brokenLinkedAttachments.length,
      scannedPdfItems,
      scannedPdfCount: scannedPdfItems.length,
      duplicateDois,
      duplicateTitleYears,
      summary: {
        totalItems: total,
        apaCount: apaIssues.length,
        metadataGapCount: metadataGaps.length,
        preprintCount: preprints.length,
        missingPdfCount: missingPdfs.length,
        brokenAttachmentCount: brokenAttachments.length,
        brokenLinkCount: brokenLinkedAttachments.length,
        scannedPdfCount: scannedPdfItems.length,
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
    const limit = Number(o.perPage) > 0 ? Math.min(100, Math.round(Number(o.perPage))) : 15;
    const page = Number(o.page) >= 1 ? Math.max(1, Math.floor(Number(o.page))) : 1;
    const citesId = normalizeOpenAlexWorkId(o.citesWorkId);
    const referencedById = normalizeOpenAlexWorkId(o.referencedByWorkId);
    const fromYearNum = o.fromYear != null && o.fromYear !== "" ? Math.floor(Number(o.fromYear)) : 0;
    const hasFromYear = Number.isInteger(fromYearNum) && fromYearNum >= 1400 && fromYearNum <= 2100;
    const isAllTime =
      o.days === 0 ||
      o.days === "0" ||
      String(o.days || "").toLowerCase() === "all" ||
      (Boolean(referencedById) && !o.fromDate && !hasFromYear && o.enforceDateWindow !== true);
    const days = !isAllTime && Number(o.days) > 0 ? Math.min(36500, Math.round(Number(o.days))) : 30;

    const filters = [];
    if (o.fromDate) {
      filters.push("from_publication_date:" + encodeURIComponent(String(o.fromDate).slice(0, 10)));
    } else if (hasFromYear) {
      filters.push("from_publication_date:" + fromYearNum + "-01-01");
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
    if (page > 1 || o.includePageParam === true) {
      params.push("page=" + page);
    }
    if (o.mailto) {
      params.push("mailto=" + encodeURIComponent(String(o.mailto).trim()));
    }
    return "https://api.openalex.org/works?" + params.join("&");
  }

  function extractOpenAlexResponseMeta(json, loadedCount) {
    const meta = json && typeof json === "object" && json.meta && typeof json.meta === "object" ? json.meta : {};
    const resultsLen = json && Array.isArray(json.results) ? json.results.length : 0;
    const effLoaded = loadedCount != null && Number.isFinite(Number(loadedCount))
      ? Math.max(0, Math.floor(Number(loadedCount)))
      : resultsLen;
    const totalCount = Number(meta.count) || effLoaded || 0;
    const page = Number(meta.page) || 1;
    const perPage = Number(meta.per_page) || 25;
    const exhaustedEmptyPage = Boolean(json && Array.isArray(json.results) && json.results.length === 0 && page > 1);
    return {
      totalCount,
      page,
      perPage,
      hasMore: !exhaustedEmptyPage && totalCount > effLoaded,
    };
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
    const byCitekey = new Map();
    const byItemKey = new Map();
    const byScopedItemKey = new Map();
    const byTitleYear = new Map();
    const byLongTitle = new Map();
    for (let i = 0; i < libItems.length; i++) {
      const li = libItems[i];
      if (!li || typeof li !== "object") continue;
      const hasAttachmentPdf =
        Array.isArray(li.attachments) &&
        li.attachments.some((a) => /pdf/i.test(String((a && (a.contentType || a.filename)) || "")));
      const lDoi = normalizeDoi(li.doi || li.DOI);
      const lYr = String(li.year || extractYearNum(li.date) || "");
      const rawCk = String(li.citekey || li.citationKey || "").trim().replace(/^@+/, "");
      const rawItemKey = String(li.key || li.itemKey || "").trim();
      const notePath = String(li.notePath || "");
      const readingTier = String(
        li.readingTier || (li.suiteSignals && li.suiteSignals.triageLabel) || ""
      );
      const libraryScope = String(li.libraryScope || "users/0");
      const entry = {
        id: String(li.id || ""),
        itemID: li.itemID != null ? li.itemID : null,
        key: rawItemKey,
        citekey: rawCk,
        title: String(li.title || ""),
        creators: typeof li.creators === "string" ? li.creators : "",
        rawCreators: Array.isArray(li.rawCreators)
          ? li.rawCreators
          : (Array.isArray(li.creators) ? li.creators : null),
        year: lYr,
        doi: lDoi,
        itemType: String(li.itemType || ""),
        hasPdf: Boolean(li.hasPdf || hasAttachmentPdf),
        attachments: Array.isArray(li.attachments) ? li.attachments : undefined,
        notePath,
        hasLitNote: Boolean(li.hasLitNote || notePath),
        readingTier,
        suiteSignals: li.suiteSignals && typeof li.suiteSignals === "object" ? li.suiteSignals : undefined,
        libraryScope,
      };
      if (rawItemKey) {
        const keyUp = rawItemKey.toUpperCase();
        const scopedUp = libraryScope.toLowerCase() + "::" + keyUp;
        if (!byScopedItemKey.has(scopedUp)) byScopedItemKey.set(scopedUp, entry);
        if (!byItemKey.has(keyUp)) byItemKey.set(keyUp, entry);
      }
      if (lDoi && !byDoi.has(lDoi)) byDoi.set(lDoi, entry);
      if (rawCk) {
        const ckLow = rawCk.toLowerCase();
        if (!byCitekey.has(ckLow)) byCitekey.set(ckLow, entry);
      }
      const tKey = normalizeTitleKey(li.title);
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
      byCitekey,
      byItemKey,
      byScopedItemKey,
      byTitleYear,
      byLongTitle,
    };
  }

  function matchCandidateInLibrary(candOrParsed, libraryItemsOrIndex) {
    if (!candOrParsed || typeof candOrParsed !== "object" || !libraryItemsOrIndex) return null;
    const idx = indexLibraryItemsForLookup(libraryItemsOrIndex);
    const ck = String(candOrParsed.citekey || candOrParsed.citationKey || "").trim().replace(/^@+/, "").toLowerCase();
    if (ck && idx.byCitekey && idx.byCitekey.has(ck)) return idx.byCitekey.get(ck);
    const doi = normalizeDoi(candOrParsed.doi || candOrParsed.DOI);
    if (doi && idx.byDoi.has(doi)) return idx.byDoi.get(doi);
    const wantKey = String(candOrParsed.itemKey || candOrParsed.key || "").trim().toUpperCase();
    if (wantKey && idx.byItemKey) {
      const wantScope = String(candOrParsed.libraryScope || "").trim().toLowerCase();
      if (wantScope && idx.byScopedItemKey && idx.byScopedItemKey.has(wantScope + "::" + wantKey)) {
        return idx.byScopedItemKey.get(wantScope + "::" + wantKey);
      }
      if (idx.byItemKey.has(wantKey)) return idx.byItemKey.get(wantKey);
    }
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

  function deriveWorkPeerReviewSignals(params) {
    const p = params && typeof params === "object" ? params : {};
    const venue = String(p.venue || p.publicationTitle || "").trim();
    const doi = normalizeDoi(p.doi || "");
    const sourceType = String(p.sourceType || "").toLowerCase().trim();
    const rawWorkType = String(p.rawWorkType || "").toLowerCase().trim();
    const locVersion = String(p.locVersion || "").toLowerCase().trim();
    const title = String(p.title || "").trim();

    const isRetracted = Boolean(
      p.isRetracted ||
      rawWorkType === "retraction" ||
      /^\[?\s*retracted(?:\s+article|\s+paper|\s+publication)?\s*[:\]]/i.test(title)
    );

    const isPreprintOrRepo = Boolean(
      p.isPreprintOrRepo ||
      sourceType === "repository" ||
      rawWorkType === "preprint" ||
      rawWorkType === "posted-content" ||
      locVersion === "submittedversion" ||
      isPreprintWorkCandidate(doi, venue, rawWorkType)
    );

    const isNonReviewedFrontmatter = Boolean(
      rawWorkType === "paratext" ||
      rawWorkType === "dataset" ||
      rawWorkType === "peer-review" ||
      rawWorkType === "grant" ||
      rawWorkType === "supplementary-materials" ||
      rawWorkType === "erratum"
    );

    const isJournalArticle = Boolean(
      !isPreprintOrRepo &&
      !isNonReviewedFrontmatter &&
      (
        p.isJournalArticle ||
        rawWorkType === "journal-article" ||
        ((sourceType === "journal" || (!sourceType && venue)) &&
          (rawWorkType === "article" || rawWorkType === "review" || !rawWorkType))
      )
    );

    const isConferencePaper = Boolean(
      !isPreprintOrRepo &&
      !isNonReviewedFrontmatter &&
      (
        rawWorkType === "proceedings-article" ||
        rawWorkType === "conference-paper" ||
        (sourceType === "conference" && (rawWorkType === "article" || rawWorkType === "proceedings-article" || !rawWorkType))
      )
    );

    const isPeerReviewed = Boolean(
      !isRetracted &&
      !isPreprintOrRepo &&
      !isNonReviewedFrontmatter &&
      (
        Boolean(p.isPeerReviewed) ||
        (isJournalArticle && Boolean(venue)) ||
        (isConferencePaper && Boolean(venue)) ||
        (sourceType === "journal" && (locVersion === "publishedversion" || locVersion === "acceptedversion" || Boolean(p.isPublished)))
      )
    );

    const rawFwci = typeof p.fwci === "number" ? p.fwci : Number.NaN;
    const fwci = Number.isFinite(rawFwci) && rawFwci > 0 ? Math.round(rawFwci * 100) / 100 : null;

    const peerReviewStatus = isRetracted
      ? "retracted"
      : isPeerReviewed
      ? "peer-reviewed"
      : isPreprintOrRepo
      ? "preprint"
      : "other";

    return {
      isRetracted,
      isPreprintOrRepo,
      isJournalArticle,
      isConferencePaper,
      isPeerReviewed,
      peerReviewStatus,
      fwci,
    };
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

      const prSig = deriveWorkPeerReviewSignals({
        venue,
        doi,
        sourceType,
        rawWorkType,
        locVersion: primaryLoc && primaryLoc.version,
        isPublished: primaryLoc && primaryLoc.is_published,
        isRetracted: Boolean(w.is_retracted || w.isRetracted),
        isPeerReviewed: Boolean(w.isPeerReviewed),
        fwci: typeof w.fwci === "number" ? w.fwci : null,
        title: rawTitle,
      });
      const isPreprintOrRepo = prSig.isPreprintOrRepo;
      const isJournalArticle = prSig.isJournalArticle;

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
        isConferencePaper: prSig.isConferencePaper,
        isPreprintOrRepo,
        isPeerReviewed: prSig.isPeerReviewed,
        isRetracted: prSig.isRetracted,
        peerReviewStatus: prSig.peerReviewStatus,
        fwci: prSig.fwci,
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
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\uFFFE\uFFFF]/g, "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderFrontierTelemetryGaugeSVG(telemetry, theme, opts) {
    const isLight = theme === "light";
    const o = opts && typeof opts === "object" ? opts : {};
    const t = telemetry && typeof telemetry === "object" ? telemetry : summarizeFrontierTelemetry([]);
    const totalCount = Math.max(0, Math.floor(Number(t.totalCount != null ? t.totalCount : t.total) || 0));
    const hasData = totalCount > 0;
    const pct = hasData ? Math.max(0, Math.min(100, Math.round(Number(t.oaPct != null ? t.oaPct : t.pct) || 0))) : 0;
    const explicitCount =
      o.count != null
        ? Number(o.count)
        : t.count != null
          ? Number(t.count)
          : t.oaPdfCount != null
            ? Number(t.oaPdfCount)
            : t.oaCount != null
              ? Number(t.oaCount)
              : t.ownedCount != null
                ? Number(t.ownedCount)
                : t.inLibraryCount != null && t.mode === "chaser"
                  ? Number(t.inLibraryCount)
                  : Math.round((pct / 100) * totalCount);
    const activeCount = hasData ? Math.max(0, Math.min(totalCount, Math.floor(Number(explicitCount) || 0))) : 0;
    const unitLabel = String(
      o.unitLabel || t.unitLabel || (t.mode === "chaser" ? "OWNED" : "OA")
    ).trim() || "OA";
    const customSub = o.centerSubLabel || o.subLabel || t.centerSubLabel || t.subLabel || "";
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
    const dashLen = hasData && pct > 0 ? Math.max(2, Number(((pct / 100) * circumference).toFixed(2))) : 0;
    const gapLen = Number((circumference + 4).toFixed(2));
    const readout = hasData ? pct + "%" : "—";
    const subLabel = hasData
      ? (customSub ? String(customSub) : (activeCount + "/" + totalCount + " " + unitLabel))
      : "STANDBY";
    const ariaPrefix = String(
      o.ariaPrefix || t.ariaPrefix || (t.mode === "chaser" ? "Library Coverage" : "Open-Access Full-Text Readiness")
    );
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 112 62" width="112" height="62" role="img" aria-label="${escapeSentinelXml(ariaPrefix + ": " + readout + " (" + subLabel + ")")}">`,
      `<rect x="0.6" y="0.6" width="110.8" height="60.8" rx="5.5" fill="${bg}" stroke="${stroke}" stroke-width="1"/>`,
      `<path d="M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none" stroke="${track}" stroke-width="6.2" stroke-linecap="butt"/>`,
      dashLen > 0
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
      if (!obj || typeof obj !== "object" || obj.archived || obj.enabled === false) continue;
      const rawName = String(obj.name || obj.title || "").trim();
      const rawText = String(obj.objective || obj.description || "").trim();
      const lenses = Array.isArray(obj.lensEntries) ? obj.lensEntries : [];

      // Strip parenthetical author-year citations such as "(Sweller 1988 + ...)"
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
      const rawShort = (cleanName || picked.slice(0, 3).join(" ")).trim();
      const shortLabel = rawShort.length > 34 ? (rawShort.slice(0, 33).trimEnd() + "…") : rawShort;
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

  function mergeActiveFrontierSeeds(objectiveSeeds, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const baseList = Array.isArray(objectiveSeeds) ? objectiveSeeds : [];
    const dismissedRaw = Array.isArray(o.dismissedIds) ? o.dismissedIds : [];
    const dismissedSet = new Set(dismissedRaw.map((id) => String(id || "").trim()).filter(Boolean));
    const overrides = o.overrides && typeof o.overrides === "object" ? o.overrides : {};
    const customList = Array.isArray(o.customSeeds) ? o.customSeeds : [];

    const visibleSeeds = [];
    let dismissedCount = 0;

    for (let i = 0; i < baseList.length; i++) {
      const sd = baseList[i];
      if (!sd || !sd.id) continue;
      const sid = String(sd.id).trim();
      if (dismissedSet.has(sid)) {
        dismissedCount++;
        continue;
      }
      const ov = overrides[sid] && typeof overrides[sid] === "object" ? overrides[sid] : null;
      const effLabel = String((ov && ov.label) || sd.label || sd.query || "").trim();
      const effQuery = String((ov && ov.query) || sd.query || effLabel).trim();
      if (!effQuery) continue;
      visibleSeeds.push({
        id: sid,
        label: effLabel || effQuery.slice(0, 34),
        query: effQuery,
        studyTag: String((ov && ov.studyTag !== undefined ? ov.studyTag : sd.studyTag) || "").trim(),
        color: String(sd.color || "").trim(),
        isCustom: false,
        isEdited: Boolean(ov),
      });
    }

    for (let j = 0; j < customList.length; j++) {
      const cs = customList[j];
      if (!cs || typeof cs !== "object") continue;
      const cid = String(cs.id || ("custom_seed_" + j)).trim();
      const cLabel = String(cs.label || cs.query || "").trim();
      const cQuery = String(cs.query || cs.label || "").trim();
      if (!cQuery) continue;
      visibleSeeds.push({
        id: cid,
        label: cLabel || cQuery.slice(0, 34),
        query: cQuery,
        studyTag: String(cs.studyTag || "").trim(),
        color: "",
        isCustom: true,
        isEdited: false,
      });
    }

    return {
      visibleSeeds,
      dismissedCount,
      totalObjectiveCount: baseList.length,
    };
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
    if (typeof raw !== "string" && typeof raw !== "number") return "";
    const rawStr = String(raw);
    if (/[\x00-\x1F\x7F]/.test(rawStr)) return "";
    const s = rawStr.trim();
    if (!/^https?:\/\/[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*(?::\d{1,5})?(?:\/[^\x00-\x20\x7F"'<>]*)?$/i.test(s)) {
      return "";
    }
    return s;
  }

  function cleanCandidateTrailingPunct(raw) {
    let s = stripUnbalancedTrailingParensAndPunct(raw);
    return s.replace(/[:]+$/, "").trim();
  }

  function stripOuterMarkdownEmphasis(raw) {
    let s = String(raw || "").trim();
    if (!s) return "";
    s = s.replace(/^[*_`]+|[*_`]+$/g, "").trim();
    return s;
  }

  function splitTitleAndVenueSentence(text) {
    const s = String(text || "").trim();
    if (!s) return { title: "", remainder: "" };
    const NON_TERMINAL_ABBR_RE =
      /(?:^|[\s(*_`])(?:[A-Z]|(?:[A-Z]\.)+[A-Z]|Ph\.D|Ed\.D|M\.D|J\.D|M\.F\.A|U\.S|U\.K|vs|v|cf|e\.g|i\.e|etc|ca|approx|al|No|Vol|pp|ed|eds|St|Dr|Prof|Mr|Mrs|Ms|Jr|Sr)[*_`]*$/i;
    const punctRe = /([.?!])[*_`'"]*\s+/g;
    let m;
    while ((m = punctRe.exec(s)) !== null) {
      if (m.index < 5) continue;
      const prefix = s.slice(0, m.index);
      if (m[1] === "." && NON_TERMINAL_ABBR_RE.test(prefix)) {
        continue;
      }
      const keepMark = m[1] === "?" || m[1] === "!";
      return {
        title: stripOuterMarkdownEmphasis((prefix + (keepMark ? m[1] : "")).trim()),
        remainder: s.slice(m.index + m[0].length).trim(),
      };
    }
    return {
      title: stripOuterMarkdownEmphasis(s.replace(/[.,;:\s]+$/, "")),
      remainder: "",
    };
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

  function healInlinePdfReferenceArtifacts(text) {
    let s = String(text || "").replace(/[\u200B-\u200D\uFEFF\u00AD]/g, "");
    if (!s) return "";
    // Heal broken PDF ligature spaces inside words ("arti fi cial" -> "artificial", "e ff ect" -> "effect", "o ffi cial" -> "official")
    for (let pass = 0; pass < 2; pass++) {
      s = s
        .replace(/\b([A-Za-z]{2,14})\s+(fi|fl|ff|ffi|ffl)\s+([a-z]{2,14})\b/g, "$1$2$3")
        .replace(/\b([AaEeOo])\s+(ff|ffi|ffl)\s+([a-z]{2,14})\b/g, "$1$2$3")
        .replace(/\b([Ee])\s+fi\s+(cien[a-z]*|cac[a-z]*)\b/g, "$1ffi$2")
        .replace(/\b(fi|fl)\s+(t|ts|tted|tting|ll|lled|ller|lm|lms|le|les|rst|nd|nds|ne|nal|nally|gure|gures|eld|elds|ve|x|xed|ow|ows|oor|ag|ags|at)\b/g, "$1$2");
    }
    // Heal space-broken DOI URLs produced by PDF line wraps / justification ("https:// d oi. o rg/ 1 0. 1 186/...", "10.2753/JOA 0091-3367370101", "https://doi.org/10.1177/146954051562 3282")
    s = s
      .replace(/https?:\s*\/\/\s*(?:d\s*x\s*\.\s*)?d\s*o\s*i\s*\.\s*o\s*r\s*g\s*\/\s*1\s*0\s*\.\s*(\d(?:[\d ]{2,10}\d|\d{2,8}))\s*\/\s*(?=[A-Za-z0-9])/gi, (_m, reg) => "https://doi.org/10." + String(reg).replace(/\s+/g, "") + "/")
      .replace(/((?:https?:\/\/(?:dx\.)?doi\.org\/|\bdoi\s*:\s*)?10\.\d{4,9}\/[A-Za-z0-9._-]{2,28})\s+(?!10\.\d{4,9}\/)(\d{3,}[A-Za-z0-9._;()/-]*)(?=[.,;)\s]|$)/gi, "$1$2");
    return s;
  }

  function healMultilineBibliographyPdfArtifacts(rawText) {
    let s = String(rawText || "")
      .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, "")
      .replace(/\r\n?/g, "\n");
    if (!s) return "";
    // 1. Heal lowercase word-wrap hyphenation & wrapped page-number ranges across line breaks
    s = s
      .replace(/([a-z])-[ \t]*\n[ \t]*([a-z])/g, "$1$2")
      .replace(/(\b\d{1,5}[ \t]*[-–—])[ \t]*\n[ \t]*(\d{1,5}\b)/g, "$1$2");
    // 2. Join URLs & DOIs (prefixed OR bare!) wrapped across line breaks BEFORE noise-line filtering
    for (let pass = 0; pass < 3; pass++) {
      const next = s
        .replace(/(https?:)[ \t]*\n[ \t]*(\/\/[^\s\n]+)/gi, "$1$2")
        .replace(/(https?:\/\/[^\s\n]*?[./\-_])[ \t]*\n[ \t]*(?!(?:https?:\/\/|doi\s*[:/]|10\.\d{4,9}\/|arxiv\s*[:/]))([A-Za-z0-9][^\s\n]*)/gi, "$1$2")
        .replace(/(\b10\.\d{4,9}\/(?:[^\s\n]*?[./\-_])?)[ \t]*\n[ \t]*(?!(?:https?:\/\/|doi\s*[:/]|10\.\d{4,9}\/|arxiv\s*[:/]))([A-Za-z0-9][^\s\n]*)/gi, "$1$2")
        .replace(/((?:https?:\/\/(?:dx\.)?doi\.org\/|\bdoi\s*:\s*)?10\.\d{4,9}\/[A-Za-z0-9._;()/-]{2,44})[ \t]*\n[ \t]*(?!(?:https?:\/\/|doi\s*[:/]|10\.\d{4,9}\/|arxiv\s*[:/]|page\b))([0-9A-Za-z][0-9A-Za-z._/-]{1,36}\.?)(?=[ \t]*(?:\n|$))/gi, "$1$2");
      if (next === s) break;
      s = next;
    }
    return healInlinePdfReferenceArtifacts(s);
  }

  const BIB_BACK_MATTER_HEADING_RE =
    /^(?:#{1,6}\s*)?(?:(?:\d{1,2}(?:\.\d{1,2})*|[IVXLCDM]{1,6}|[A-Z])[.)]\s+)?(?:(?:appendix|appendices)(?:\s+[A-Z0-9]{1,4})?|supplementary\s+(?:material|materials|information|data|online|appendix)|supplemental\s+(?:material|materials|information|data|online|appendix)|acknowledg(?:e)?ments?|author\s+contributions?|author\s+biograph(?:y|ies)|biograph(?:y|ies)|author\s+notes?|about\s+the\s+authors?|biographical\s+notes?|declaration\s+of\s+conflicting\s+interests|declarations?|competing\s+interests|conflict(?:s)?\s+of\s+interests?|funding(?:\s+(?:statement|information))?|orcid(?:\s+ids?)?|data\s+availability(?:\s+statement)?|open\s+practices(?:\s+statement)?|ethics\s+statement|generative\s+ai\s+statement|publisher['’]s\s+note|disclaimer(?:\s*\/\s*publisher['’]s\s+note)?)\s*[:.]?\s*$/i;
  const BIB_BACK_MATTER_INLINE_RE =
    /^(?:#{1,6}\s*)?(?:(?:appendix|appendices)\s+[A-Z0-9]{1,4}|supplementary\s+(?:material|materials|information|data|online)|supplemental\s+(?:material|materials|information|data|online)|acknowledg(?:e)?ments?|author\s+contributions?|author\s+biograph(?:y|ies)|about\s+the\s+authors?|biographical\s+notes?|declaration\s+of\s+conflicting\s+interests|competing\s+interests|conflict(?:s)?\s+of\s+interests?|funding(?:\s+(?:statement|information))?|data\s+availability(?:\s+statement)?|open\s+practices(?:\s+statement)?|ethics\s+statement|generative\s+ai\s+statement|publisher['’]s\s+note|disclaimer(?:\s*\/\s*publisher['’]s\s+note)?)\s*(?::|\s+[—–-]\s+|\s+Springer\s+Nature\s+remains\s+neutral\b)\s*\S/i;

  function isBibliographyBackMatterStopLine(trimmedLine) {
    const t = String(trimmedLine || "").replace(/[ \t]+/g, " ").trim();
    if (!t) return false;
    if (t.length <= 84 && BIB_BACK_MATTER_HEADING_RE.test(t)) return true;
    if (BIB_BACK_MATTER_INLINE_RE.test(t)) return true;
    return false;
  }

  function sanitizeSearchQueryText(rawQuery) {
    return String(rawQuery || "")
      .replace(/\(([A-Za-z]{1,8})\)([A-Za-z]{2,})/g, "$1$2")
      .replace(/[()[\]{}"“”]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function parseSelectedReferenceText(rawText) {
    const raw = String(rawText || "");
    if (!raw.trim()) {
      return {
        raw,
        cleaned: "",
        refNumber: "",
        citekey: "",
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

    // Repair PDF line-wrap hyphenation, wrapped DOIs, and ligature spaces without regex lookbehinds.
    let cleaned = healInlinePdfReferenceArtifacts(
      healMultilineBibliographyPdfArtifacts(raw)
        .replace(/[\r\n\t]+/g, " ")
        .replace(/\s+/g, " ")
        .trim()
    );

    // Strip leading bullet and/or citation index such as "[12]", "12.", "(12)", or "#3" (never 4-digit years like "(2023)").
    let refNumber = "";
    cleaned = cleaned.replace(/^[-•▪▸*]\s+(?=(?:\[\d{1,4}\]|\((?!1[5-9]\d{2}\)|20\d{2}\))\d{1,4}\)|#\d{1,4}[.)]?|(?!1[5-9]\d{2}[.)]|20\d{2}[.)])\d{1,4}[.)])\s+(?!https?:\/\/|doi\s*:))/i, "");
    const numLeadMatch = /^(?:\[(\d{1,4})\]|\((?!1[5-9]\d{2}\)|20\d{2}\))(\d{1,4})\)|#(\d{1,4})[.)]?|(?!1[5-9]\d{2}[.)]|20\d{2}[.)])(\d{1,4})[.)])\s+(?!https?:\/\/|doi\s*:)/i.exec(cleaned);
    if (numLeadMatch) {
      refNumber = String(numLeadMatch[1] || numLeadMatch[2] || numLeadMatch[3] || numLeadMatch[4] || "");
      cleaned = cleaned.slice(numLeadMatch[0].length).trim();
    } else {
      cleaned = cleaned.replace(/^[-•▪▸*]\s+/, "").trim();
    }
    cleaned = cleaned.replace(/^([*_]{1,2})(?=[A-Z\u00C0-\u00DE])/, "");

    // Detect standalone [[@citekey]] / [@citekey] / @citekey tokens
    let citekey = "";
    const standaloneCkMatch =
      /^(?:\[\[@([A-Za-z][A-Za-z0-9_:.#$%&\-+?~/]{1,79})(?:\|[^\]]*)?\]\]|\[?@([A-Za-z][A-Za-z0-9_:.#$%&\-+?~/]{1,79})\]?)$/.exec(
        cleaned
      );
    if (standaloneCkMatch) {
      citekey = cleanCandidateTrailingPunct(standaloneCkMatch[1] || standaloneCkMatch[2] || "");
    }

    let doi = "";
    const doiLabelMatch = /\bdoi\s*:\s*([^\s,;>\]"'`*]+)/i.exec(cleaned);
    if (doiLabelMatch) doi = normalizeDoi(cleanCandidateTrailingPunct(doiLabelMatch[1]));
    if (!doi) {
      const doiUrlMatch = /https?:\/\/(?:dx\.)?doi\.org\/([^\s,;>\]"'`*]+)/i.exec(cleaned);
      if (doiUrlMatch) doi = normalizeDoi(cleanCandidateTrailingPunct(doiUrlMatch[1]));
    }
    if (!doi) {
      const bareDoiMatch = /\b(10\.\d{4,9}\/[^\s,;>\]"'`*]+)/.exec(cleaned);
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
    const authorMatch =
      /^((?:(?:de|del|van|von|da|di|le|la|el|al)\s+)?[A-Z\u00C0-\u00D6\u00D8-\u00DE\u0100-\u017E][A-Za-z0-9\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u017F'\-]{1,32})\s*(?:,|&|\band\b|\bet\s+al\.?|\(|\.\s*(?:1[5-9]\d{2}|20\d{2})\b)/.exec(
        cleaned
      ) ||
      /^((?:(?:de|del|van|von|da|di|le|la|el|al|Del|Van|Von|De|La|Le)\s+)?[A-Z\u00C0-\u00D6\u00D8-\u00DE\u0100-\u017E][A-Za-z0-9\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u017F'\-]{1,32})\s+[A-Z]{1,4}(?:\s*(?:,|&|\band\b|\bet\s+al\.?|\())/.exec(
        cleaned
      );
    if (authorMatch && !/^(?:DOI|ISBN|PMID|HTTP|HTTPS|arXiv|Retrieved|Available|In|The|See)$/i.test(authorMatch[1])) {
      firstAuthor = authorMatch[1];
    } else if (citekey) {
      const ckAuth = /^([A-Za-z]{2,28}?)(?:_|(?=\d{2,4}))/.exec(citekey);
      if (ckAuth) firstAuthor = capitalizeFirstLetter(ckAuth[1]);
    }

    // Build sanitized bibliographic query stripped of URLs and explicit ID labels.
    let bibQuery = cleaned
      .replace(/https?:\/\/\S+/gi, " ")
      .replace(/\bdoi\s*:\s*\S+/gi, " ")
      .replace(/`?10\.\d{4,9}\/[^\s,;>\]"'`]+`?/gi, " ")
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
      titleQuery = stripOuterMarkdownEmphasis(quotedMatch[1].trim().replace(/[.,;:\s]+$/, ""));
    } else if (year) {
      const parenSearchRx = new RegExp("\\(\\s*" + year + "[a-z]?\\s*(?:[,;][^)]*)?\\)\\s*[.:,]?\\s+");
      const pm = parenSearchRx.exec(bibQuery);
      if (pm) {
        let afterParen = bibQuery.slice(pm.index + pm[0].length).trim();
        afterParen = afterParen
          .replace(/\s*[.,]\s+[Ii]n:?\s+(?:[A-Z\u00C0-\u00DE]\.\s*)*(?:(?:de|del|van|von|da|di|der|den|le|la|el|al)\s+)*[A-Z\u00C0-\u00DE\u0100-\u017E][^\n]{2,160}?\(\s*(?:[Ee]ds?\.?|[Tt]rans\.?|[Pp]p\.)[\s\S]*$/, "")
          .replace(/\s+\(pp\.\s*\d[\d–\-\s]*\)[\s\S]*$/i, "")
          .trim();
        const splitRes = splitTitleAndVenueSentence(afterParen);
        if (splitRes.title && splitRes.title.length >= 6) {
          titleQuery = splitRes.title.slice(0, 220).replace(/[.,;:\s]+$/, "");
        }
      }
    }
    if (!titleQuery) titleQuery = stripOuterMarkdownEmphasis(bibQuery);

    return {
      raw,
      cleaned,
      refNumber,
      citekey,
      doi,
      arxivId,
      pmid,
      isbn,
      year,
      firstAuthor,
      titleQuery,
      bibliographicQuery: bibQuery,
      hasIdentifier: Boolean(doi || arxivId || pmid || isbn || citekey),
    };
  }

  function parseBibliographyBlock(rawText, opts) {
    const o = opts || {};
    const rawMax = Number(o.maxEntries != null ? o.maxEntries : o.maxItems);
    const maxEntries = rawMax > 0 ? Math.min(250, Math.round(rawMax)) : 25;
    const libIdx = o.libraryItems ? indexLibraryItemsForLookup(o.libraryItems) : null;
    const raw = String(rawText || "");
    if (!raw.trim()) return [];

    // Normalize line breaks, heal wrapped DOIs/URLs & ligatures, and truncate at back-matter stop-markers
    const healedRaw = healMultilineBibliographyPdfArtifacts(raw).replace(
      /\s+(?:Author\s+Biograph(?:y|ies)|Biographical\s+Notes?|About\s+the\s+Authors?|Declaration\s+of\s+Conflicting\s+Interests|Funding(?:\s+Statement)?|Supplementary\s+Materials?|Supplemental\s+Materials?|Conflicts?\s+of\s+Interests?|Data\s+Availability(?:\s+Statement)?)\s*:\s+[A-Z][\s\S]*$/,
      ""
    );
    const healedSplitLines = healedRaw.split("\n");
    const keptPreLines = [];
    let seenNonEmptyPre = 0;
    for (let li = 0; li < healedSplitLines.length; li++) {
      const tLn = healedSplitLines[li].replace(/[ \t]+/g, " ").trim();
      if (seenNonEmptyPre >= 1 && tLn && isBibliographyBackMatterStopLine(tLn)) {
        break;
      }
      keptPreLines.push(healedSplitLines[li]);
      if (tLn && !/^(?:references|bibliography|works\s+cited|literature\s+cited)$/i.test(tLn)) {
        seenNonEmptyPre++;
      }
    }
    const precleaned = keptPreLines.join("\n");

    const NUMBERED_START_RE =
      /^(?:\[(?!1[5-9]\d{2}\]|20\d{2}\])\d{1,4}\]|\((?!1[5-9]\d{2}\)|20\d{2}\))\d{1,4}\)|#(?!1[5-9]\d{2}\b|20\d{2}\b)\d{1,4}[.)]?|(?!1[5-9]\d{2}[.)]|20\d{2}[.)])\d{1,4}[.)]|[-•▪▸*])\s+(?!https?:\/\/|doi\s*[:/]|10\.\d{4,9}\/)\S/i;
    const extractLeadingRefIndex = (ln) => {
      const m = /^(?:\[(\d{1,4})\]|\((\d{1,4})\)|#(\d{1,4})[.)]?|(\d{1,4})[.)])\s+/.exec(ln);
      if (!m) return null;
      const n = Number(m[1] || m[2] || m[3] || m[4]);
      return Number.isInteger(n) && n >= 1 ? n : null;
    };
    const AUTHOR_YEAR_START_RE =
      /^(?:(?:(?:de|van|von|del|da|di|le|la|el|al)\s+)?[A-Z\u00C0-\u00D6\u00D8-\u00DE\u0100-\u017E][A-Za-z0-9\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u017F'\-]{1,32}(?:\s+[A-Z\u00C0-\u00DE\u0100-\u017E][A-Za-z0-9\u00C0-\u017F'\-]{1,24})?(?:(?:,\s*(?:[A-Z\u00C0-\u00DE\u0100-\u017E]\.?|[A-Z\u00C0-\u00DE\u0100-\u017E][a-z\u00DF-\u017F]+)[^\n]{0,220}?(?:\(\s*(?:1[5-9]\d{2}|20\d{2}|n\.d\.|in\s+press)[a-z]?\b|[.,]\s*(?:1[5-9]\d{2}|20\d{2})[a-z]?[.,)\s]))|(?:\s+[A-Z]{1,4}(?:\s*(?:,|&|\band\b|\bet\s+al\.?)[^\n()]{0,180}?)?\s*\(\s*(?:1[5-9]\d{2}|20\d{2}|n\.d\.|in\s+press)[a-z]?\s*\)))|[A-Z\u00C0-\u00DE][A-Za-z0-9\u00C0-\u017F'’\-]{1,30}(?:\s+(?:and|&|of|for|the|on|in|[A-Z\u00C0-\u00DE][A-Za-z0-9\u00C0-\u017F'’.\-]{1,28})){0,5}\.?\s*\(\s*(?:1[5-9]\d{2}|20\d{2})[a-z]?\s*\)|[A-Z\u00C0-\u00DE][A-Za-z0-9\u00C0-\u017F'’\-]{1,30}(?:\s+(?:and|&|of|for|the|on|in|[A-Z\u00C0-\u00DE][A-Za-z0-9\u00C0-\u017F'’.\-]{1,28})){0,5}\.\s+(?:1[5-9]\d{2}|20\d{2})[a-z]?\.\s+[A-Z\u00C0-\u00DE“"'‘])/;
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
      if (/^(?:page\s+\d+(?:\s+of\s+\d+)?|\d{1,3}\s+of\s+\d{1,3})$/i.test(ln)) return true; // Page 17 / 3 of 3
      // Mixed-case journal running headers with page number + volume(issue), e.g. "594 Empirical Studies of the Arts 45(1)", "Dillion et al. 599", "Arts 2025, 14, 12 3 of 3"
      if (
        !/\(\s*(?:1[5-9]\d{2}|20\d{2})[a-z]?\s*\)/.test(ln) &&
        !HAS_ID_IN_TEXT_RE.test(ln) &&
        !/https?:\/\//i.test(ln) &&
        (/^\d{1,4}\s+[A-Z][A-Za-z\s&:,.'\-]{3,80}\s+\d{1,4}\s*\([\d–\-]+\)$/.test(ln) ||
          /^[A-Z][A-Za-z\s&:,.'\-]{3,80}\s+\d{1,4}\s*\([\d–\-]+\)\s+\d{1,4}$/.test(ln) ||
          /^[A-Z][A-Za-z\s&:,.'\-]{2,60}\s+(?:19|20)\d{2},\s*\d{1,4},\s*[A-Za-z]?\d{1,6}(?:\s+\d{1,3}\s+of\s+\d{1,3})?$/.test(ln) ||
          /^(?:\d{1,4}\s+)?[A-Z\u00C0-\u00DE][A-Za-z\u00C0-\u00FF'\-]{1,28}\s+et\s+al\.?(?:\s+\d{1,4})?$/.test(ln) ||
          /^(?:frontiers\s+in\s+[a-z\s]+|frontiersin\.org)$/i.test(ln))
      ) {
        return true;
      }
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

    const stripEmbeddedRunningHeaders = (txt) =>
      String(txt || "")
        .replace(/\s+\d{1,4}\s+[A-Z][A-Za-z\s&:,.'\-]{4,68}\s+\d{1,4}\(\d{1,3}\)(?=\s|$)/g, " ")
        .replace(/\s+[A-Z\u00C0-\u00DE][A-Za-z\u00C0-\u00FF'\-]{1,28}\s+et\s+al\.\s+\d{1,4}(?=\s+[A-Z\u00C0-\u00DE]|$)/g, " ")
        .replace(/\s+/g, " ")
        .trim();

    // Subdivide single lines or paragraphs where PDF fulltext concatenated multiple APA/Chicago/Springer references inline
    const subdivideInlineConcatenatedRefs = (rawChunk) => {
      let cleanBlock = stripEmbeddedRunningHeaders(rawChunk);
      if (!cleanBlock) return [];
      const leadingOrphanSlices = [];
      const leadUrlMatch = /^(https?:\/\/\S+|doi\s*:\s*10\.\d{4,9}\/\S+|10\.\d{4,9}\/\S+)\s+(?=[A-Z\u00C0-\u00DE][A-Za-z0-9\u00C0-\u017F'\-]{1,30}(?:,\s+[A-Z]|\s+[A-Z]{1,4}[\s,(]))/i.exec(cleanBlock);
      if (leadUrlMatch) {
        cleanBlock = cleanBlock.slice(leadUrlMatch[0].length).trim();
      }
      if (!cleanBlock || cleanBlock.length < 95) return cleanBlock ? leadingOrphanSlices.concat([cleanBlock]) : leadingOrphanSlices;
      const INLINE_NEW_REF_RE =
        /\s+(?=(?:(?:de|van|von|del|da|di|le|la|el|al)\s+)?[A-Z\u00C0-\u00D6\u00D8-\u00DE\u0100-\u017E][A-Za-z0-9\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u017F'\-]{1,30}(?:\s+[A-Z\u00C0-\u00DE\u0100-\u017E][A-Za-z0-9\u00C0-\u017F'\-]{1,24})?(?:,\s+(?:[A-Z\u00C0-\u00DE\u0100-\u017E]\.|[A-Z\u00C0-\u00DE\u0100-\u017E][a-z\u00DF-\u017F]+)[^()\n]{0,190}?|\s+[A-Z]{1,4}(?:,\s+[A-Z][^()\n]{0,150}?|\s+et\s+al\.?)?|\.)\s*\(\s*(?:1[5-9]\d{2}|20\d{2}|n\.d\.|in\s+press)[a-z]?(?:,\s*[A-Z][a-z]+(?:\s+\d{1,2})?)?\s*\)(?:\s*[.:,]|\s+[A-Z\u00C0-\u00DE“"'‘]))/g;
      const outSlices = [];
      let lastIdx = 0;
      let m;
      while ((m = INLINE_NEW_REF_RE.exec(cleanBlock)) !== null) {
        const splitPos = m.index;
        const leftSeg = cleanBlock.slice(lastIdx, splitPos).trim();
        if (leftSeg.length < 44) continue;
        // Left segment must already look like a complete reference (contains a (YYYY) or DOI/URL) and end with URL/DOI or terminal punctuation (not "In", "&", "and", "Ed.")
        const leftHasYearOrId =
          /\(\s*(?:1[5-9]\d{2}|20\d{2}|n\.d\.|in\s+press)[a-z]?(?:[,;][^)]*)?\)/.test(leftSeg) ||
          HAS_ID_IN_TEXT_RE.test(leftSeg) ||
          /https?:\/\/\S+$/i.test(leftSeg);
        if (!leftHasYearOrId) continue;
        const leftEndsWithUrlOrDoi = /(?:https?:\/\/\S+|10\.\d{4,9}\/\S+)$/i.test(leftSeg);
        const leftEndsWithSentence = /[.?!)\]]$/.test(leftSeg) && !/(?:\bIn|\bEds?\.?|\bTrans\.?|\bpp\.?|\bVol\.?|&|\band)$/i.test(leftSeg.replace(/[.?!)\]]+$/, "").trim());
        if (leftEndsWithUrlOrDoi || leftEndsWithSentence) {
          outSlices.push(leftSeg.replace(/\s+\d{1,3}\.$/, "").trim());
          lastIdx = splitPos + m[0].length;
        }
      }
      const tailSeg = cleanBlock.slice(lastIdx).trim();
      if (tailSeg) outSlices.push(tailSeg);
      return leadingOrphanSlices.concat(outSlices);
    };

    const rawLines = precleaned
      .split("\n")
      .map((ln) => ln.replace(/[ \t]+/g, " ").trim())
      .filter((ln) => !ln || !isPdfBibliographyNoiseLine(ln));

    const nonEmptyLines = rawLines.filter(Boolean);
    if (!nonEmptyLines.length) return [];

    const paragraphs = precleaned
      .split(/\n[ \t]*\n+/)
      .map((p) =>
        p
          .split("\n")
          .map((ln) => ln.replace(/[ \t]+/g, " ").trim())
          .filter((ln) => ln && !isPdfBibliographyNoiseLine(ln))
      )
      .filter((arr) => arr.length > 0);

    let chunks = [];

    // Strategy 1: Explicit numbered or bulleted bibliography entries ([1], 1., (1), - ) — require sequential or dense numbering so 2-3 wrapped numbers never collapse an 80-paragraph unnumbered bibliography!
    const numberedLines = nonEmptyLines.filter((ln) => NUMBERED_START_RE.test(ln));
    const numberedCount = numberedLines.length;
    let sequentialPairs = 0;
    let prevNum = null;
    for (let ni = 0; ni < numberedLines.length; ni++) {
      const nVal = extractLeadingRefIndex(numberedLines[ni]);
      if (nVal !== null) {
        if (prevNum !== null && nVal >= prevNum + 1 && nVal <= prevNum + 3) sequentialPairs++;
        prevNum = nVal;
      }
    }
    const firstLineIsNumbered = NUMBERED_START_RE.test(nonEmptyLines[0]);
    const isDenseOrSequentialNumbered =
      numberedCount >= 2 &&
      ((firstLineIsNumbered && (sequentialPairs >= 1 || /^[-•▪▸*]\s+/.test(nonEmptyLines[0]))) ||
        sequentialPairs >= 2 ||
        numberedCount >= Math.max(3, Math.ceil(paragraphs.length * 0.45)));

    if (isDenseOrSequentialNumbered) {
      let cur = [];
      for (let i = 0; i < rawLines.length; i++) {
        const ln = rawLines[i];
        if (!ln) {
          if (cur.length > 0 && paragraphs.length >= numberedCount) {
            chunks.push(cur.join(" "));
            cur = [];
          }
          continue;
        }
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
      // Strategy 3: Split on blank lines first, then subdivide multi-reference single-spaced APA/Chicago/Springer blocks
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
          const prevLooksComplete =
            PREV_LINE_COMPLETE_RE.test(prev) ||
            (/\(\s*(?:1[5-9]\d{2}|20\d{2})[a-z]?\s*\).*\.\s+\S/.test(curJoined) &&
              !/[,:;–—\-]$/.test(prev) &&
              !/\b(?:and|or|of|in|to|for|with|on|at|by|from|into|the|a|an|&|eds?)$/i.test(prev));
          const startsNewRef =
            NUMBERED_START_RE.test(ln) ||
            (BARE_ID_LINE_RE.test(ln) && HAS_ID_IN_TEXT_RE.test(curJoined)) ||
            (AUTHOR_YEAR_START_RE.test(ln) &&
              (curJoined.length >= 36 || BARE_ID_LINE_RE.test(curTrim)) &&
              prevLooksComplete);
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

    const subdividedChunks = [];
    for (let ci = 0; ci < chunks.length; ci++) {
      const sub = subdivideInlineConcatenatedRefs(chunks[ci]);
      for (let si = 0; si < sub.length; si++) {
        if (sub[si]) subdividedChunks.push(sub[si]);
      }
    }
    chunks = subdividedChunks;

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

  function extractPdfPageLinesForBibliography(items, pageWidth) {
    const raw = Array.isArray(items) ? items : [];
    const pw = Number(pageWidth) > 100 ? Number(pageWidth) : 612;
    const rawFrags = [];
    for (let i = 0; i < raw.length; i++) {
      const it = raw[i];
      if (!it || typeof it.str !== "string") continue;
      const str = it.str;
      if (!str.trim() && !it.hasEOL) continue;
      const tr = Array.isArray(it.transform) ? it.transform : [1, 0, 0, 10, 0, 0];
      const x = Number(tr[4]) || 0;
      const y = Number(tr[5]) || 0;
      const h = Math.max(5, Math.abs(Number(tr[3]) || Number(it.height) || 10));
      const w = Math.max(0, Number(it.width) || (str.length * h * 0.48));
      rawFrags.push({ x, endX: x + w, y, h, str, hasEOL: Boolean(it.hasEOL) });
    }
    if (!rawFrags.length) return "";

    const midX = pw * 0.5;

    // Pre-detect true 2-column geometry BEFORE line merging so narrow single-column justified pages (e.g. 432pt SAGE) never split across midX
    const contentFrags = rawFrags.filter((f) => Boolean(f.str && f.str.trim()));
    let likelyTwoCol = false;
    if (pw >= 465 && contentFrags.length >= 8) {
      let leftFrags = 0;
      let rightFrags = 0;
      let straddleFrags = 0;
      let tightMidJoins = 0;
      let rightRowStarts = 0;
      let independentOrWideRightStarts = 0;
      for (let i = 0; i < contentFrags.length; i++) {
        const f = contentFrags[i];
        if (f.x < midX - 16 && f.endX <= midX + 12) leftFrags++;
        else if (f.x >= midX - 16) rightFrags++;
        if (f.x < midX - 10 && f.endX > midX + 10) straddleFrags++;

        const prev = i > 0 ? contentFrags[i - 1] : null;
        const sameYAsPrev = prev && Math.abs(prev.y - f.y) <= Math.max(prev.h, f.h) * 0.48;
        if (sameYAsPrev && prev.x < midX - 10 && f.x >= midX - 10) {
          const crossGap = f.x - prev.endX;
          if (crossGap >= -2 && crossGap <= Math.max(prev.h, f.h) * 1.15) {
            tightMidJoins++;
          }
        }
        if (f.x >= midX - 16 && !(sameYAsPrev && prev.x >= midX - 16)) {
          rightRowStarts++;
          if (!sameYAsPrev || (f.x - prev.endX) >= 24) {
            independentOrWideRightStarts++;
          }
        }
      }
      const straddleRatio = (straddleFrags + tightMidJoins) / Math.max(1, contentFrags.length);
      if (
        leftFrags >= 5 &&
        rightFrags >= 5 &&
        straddleFrags <= Math.max(3, Math.floor(contentFrags.length * 0.06)) &&
        tightMidJoins <= 2 &&
        straddleRatio < 0.08 &&
        rightRowStarts >= 3 &&
        independentOrWideRightStarts >= Math.ceil(rightRowStarts * 0.5)
      ) {
        likelyTwoCol = true;
      }
    }

    const maxIntraLineGap = (curH) =>
      likelyTwoCol ? Math.max(curH * 3.4, 32) : Math.max(curH * 4.5, pw * 0.15, 36);

    const mergeFragsIntoLines = (frags) => {
      const merged = [];
      let cur = null;
      for (let i = 0; i < frags.length; i++) {
        const f = frags[i];
        if (!f.str.trim()) {
          if (f.hasEOL && cur) {
            if (cur.text.trim()) merged.push(cur);
            cur = null;
          }
          continue;
        }
        const crossesTwoColGutter =
          likelyTwoCol &&
          cur &&
          cur.x < midX - 16 &&
          cur.endX <= midX + 12 &&
          f.x >= midX - 16 &&
          (f.x - cur.endX) > Math.max(cur.h, f.h) * 1.2;
        const sameRow =
          cur &&
          !crossesTwoColGutter &&
          Math.abs(cur.y - f.y) <= Math.max(cur.h, f.h) * 0.48 &&
          f.x >= cur.endX - Math.max(cur.h, 8) &&
          (f.x - cur.endX) <= maxIntraLineGap(Math.max(cur.h, f.h));
        if (!sameRow) {
          if (cur && cur.text.trim()) merged.push(cur);
          cur = { x: f.x, endX: f.endX, y: f.y, h: f.h, text: f.str };
        } else {
          const gap = f.x - cur.endX;
          const needSpace =
            cur.text &&
            f.str &&
            !/\s$/.test(cur.text) &&
            !/^\s/.test(f.str) &&
            gap > Math.min(cur.h, f.h) * 0.045 &&
            !/[-–/]$/.test(cur.text);
          cur.text += (needSpace ? " " : "") + f.str;
          cur.endX = Math.max(cur.endX, f.endX);
          cur.h = Math.max(cur.h, f.h);
        }
        if (f.hasEOL && cur) {
          if (cur.text.trim()) merged.push(cur);
          cur = null;
        }
      }
      if (cur && cur.text.trim()) merged.push(cur);
      return merged;
    };

    let lines = mergeFragsIntoLines(rawFrags);
    if (!lines.length) return "";

    // Detect interleaved 2-column layout and partition into horizontal bands at spanning fullLines or mid-page References headings
    const leftLines = [];
    const rightLines = [];
    const fullLines = [];
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      if (ln.x < midX - 16 && ln.endX <= midX + 18) leftLines.push(ln);
      else if (ln.x >= midX - 16) rightLines.push(ln);
      else fullLines.push(ln);
    }
    let isTwoColumnPage = false;
    if (
      likelyTwoCol &&
      leftLines.length >= 5 &&
      rightLines.length >= 5 &&
      fullLines.length < Math.min(leftLines.length, rightLines.length)
    ) {
      let colSwitches = 0;
      let prevSide = 0;
      for (let i = 0; i < lines.length; i++) {
        const ln = lines[i];
        const side = ln.x < midX - 16 && ln.endX <= midX + 18 ? 1 : (ln.x >= midX - 16 ? 2 : 0);
        if (side && prevSide && side !== prevSide) colSwitches++;
        if (side) prevSide = side;
      }
      isTwoColumnPage = true;
      // Stream-ordered 2-col has colSwitches <= 2; interleaved/transition 2-col switches back and forth >= 3 times
      if (colSwitches >= 3) {
        const byYDesc = (a, b) => (b.y - a.y) || (a.x - b.x);
        const BIB_BAND_HEADING_RE =
          /^(?:#{1,6}\s*)?(?:(?:\d{1,2}(?:\.\d{1,2})*|[IVXLCDM]{1,6})[.)]?\s+)?(?:references(?:\s+and\s+notes|\s+cited)?|reference\s+list|bibliography|works\s+cited|literature\s+cited|cited\s+literature|sources\s+cited)\s*[:.]?\s*$/i;

        // Collect horizontal band split markers (descending by Y): spanning fullLines and mid-page References headings with a right-column band gap
        const dividers = [];
        for (let i = 0; i < fullLines.length; i++) {
          const fl = fullLines[i];
          dividers.push({ ySplit: fl.y, fullLine: fl });
        }
        for (let i = 0; i < leftLines.length; i++) {
          const ll = leftLines[i];
          const cleanTxt = ll.text.replace(/[ \t]+/g, " ").trim();
          if (cleanTxt.length <= 72 && BIB_BAND_HEADING_RE.test(cleanTxt)) {
            const ySplit = ll.y + ll.h * 0.6;
            const upperRightYs = rightLines.filter((r) => r.y > ySplit).map((r) => r.y);
            if (upperRightYs.length > 0) {
              const lowerRightYs = rightLines.filter((r) => r.y <= ySplit).map((r) => r.y);
              const minUpperRight = Math.min.apply(null, upperRightYs);
              const maxLowerRight = lowerRightYs.length > 0 ? Math.max.apply(null, lowerRightYs) : -Infinity;
              if (minUpperRight - maxLowerRight >= ll.h * 1.8) {
                dividers.push({ ySplit, fullLine: null });
              }
            }
          }
        }
        dividers.sort((a, b) => b.ySplit - a.ySplit);

        const colPoolLeft = leftLines.slice().sort(byYDesc);
        const colPoolRight = rightLines.slice().sort(byYDesc);
        const usedLeft = new Array(colPoolLeft.length).fill(false);
        const usedRight = new Array(colPoolRight.length).fill(false);
        const ordered = [];

        const flushBandAbove = (yFloor) => {
          for (let li = 0; li < colPoolLeft.length; li++) {
            if (!usedLeft[li] && colPoolLeft[li].y > yFloor) {
              ordered.push(colPoolLeft[li]);
              usedLeft[li] = true;
            }
          }
          for (let ri = 0; ri < colPoolRight.length; ri++) {
            if (!usedRight[ri] && colPoolRight[ri].y > yFloor) {
              ordered.push(colPoolRight[ri]);
              usedRight[ri] = true;
            }
          }
        };

        for (let di = 0; di < dividers.length; di++) {
          const dv = dividers[di];
          const yFloor = dv.fullLine ? dv.fullLine.y + dv.fullLine.h * 0.45 : dv.ySplit;
          flushBandAbove(yFloor);
          if (dv.fullLine) {
            ordered.push(dv.fullLine);
          }
        }
        flushBandAbove(-Infinity);
        lines = ordered;
      }
    }

    // Precompute typical single-line vertical leading so non-indented bibliographies with extra paragraph spacing (e.g. Frontiers 8pt leading / 12.2pt paragraph gap) emit clean blank lines
    const sampleSteps = [];
    for (let i = 1; i < lines.length; i++) {
      const a = lines[i - 1];
      const b = lines[i];
      const sA = isTwoColumnPage && a.x >= midX - 16 ? 2 : 1;
      const sB = isTwoColumnPage && b.x >= midX - 16 ? 2 : 1;
      if (sA === sB) {
        const dy = a.y - b.y;
        const maxH = Math.max(a.h, b.h);
        if (dy >= maxH * 0.55 && dy <= maxH * 2.2) sampleSteps.push(dy);
      }
    }
    sampleSteps.sort((u, v) => u - v);
    const baseLineStep =
      sampleSteps.length >= 6 ? sampleSteps[Math.floor(sampleSteps.length * 0.3)] : 0;

    // Emit text lines, inserting blank line on hanging-indent outdents, paragraph vertical gaps, or column breaks
    const out = [];
    let prevInCol = null;
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      const clean = ln.text.replace(/[ \t]+/g, " ").trim();
      if (!clean) continue;
      // Drop isolated article-DOI running header sitting > 24pt above top of right column (e.g. Frontiers "10.3389/fpsyg...")
      if (
        isTwoColumnPage &&
        ln.x >= pw * 0.7 &&
        /^10\.\d{4,9}\/\S+$/.test(clean) &&
        i + 1 < lines.length &&
        ln.y - lines[i + 1].y > ln.h * 2.4
      ) {
        continue;
      }
      const colSide = isTwoColumnPage && ln.x >= midX - 16 ? 2 : 1;
      if (prevInCol && prevInCol.colSide !== colSide) {
        out.push("");
      } else if (prevInCol && prevInCol.colSide === colSide) {
        const outdent = prevInCol.x - ln.x;
        const yStep = prevInCol.y - ln.y;
        if (outdent >= 6.5 && yStep > 0 && yStep < ln.h * 4.5) {
          out.push("");
        } else if (yStep > Math.max(prevInCol.h, ln.h) * 1.75) {
          out.push("");
        } else if (
          baseLineStep > 0 &&
          yStep >= baseLineStep * 1.35 &&
          yStep - baseLineStep >= 2.3
        ) {
          out.push("");
        }
      }
      out.push(clean);
      prevInCol = { x: ln.x, y: ln.y, h: ln.h, colSide };
    }
    return out.join("\n");
  }

  function locateBibliographySection(fullText) {
    const raw = String(fullText || "").replace(/\r\n?/g, "\n");
    if (!raw.trim()) {
      return { foundHeading: false, headingText: "", sectionText: "", bodyText: "", fallbackUsed: false };
    }
    const lines = raw.split("\n");
    const HEADING_RE =
      /^(?:#{1,6}\s*)?(?:(?:\d{1,2}(?:\.\d{1,2})*|[IVXLCDM]{1,6})[.)]?\s+)?(?:references(?:\s+and\s+notes|\s+cited)?|reference\s+list|bibliography|works\s+cited|literature\s+cited|cited\s+literature|sources\s+cited)\s*[:.]?\s*$/i;
    const TOC_LEADER_RE = /(?:\.{2,}|…|\s{4,})\d{1,4}\s*$/;
    const CITATION_SIGNAL_RE =
      /(?:\(\s*(?:1[5-9]\d{2}|20\d{2})[a-z]?\s*\)|,\s*(?:1[5-9]\d{2}|20\d{2})[a-z]?[.,;\s)]|\.\s+(?:1[5-9]\d{2}|20\d{2})\.\s+|10\.\d{4,9}\/\S+|^(?:\[\d{1,4}\]|\d{1,4}\.)\s+[A-Z]|\[\[@[A-Za-z0-9_:.#$%&\-+?~/]+\]\]|\[@[A-Za-z0-9_:.#$%&\-+?~/]+)/i;

    const candidates = [];
    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].replace(/[ \t]+/g, " ").trim();
      if (!trimmed || trimmed.length > 72) continue;
      if (TOC_LEADER_RE.test(trimmed)) continue;
      if (HEADING_RE.test(trimmed)) {
        let citeHits = 0;
        let inspected = 0;
        for (let j = i + 1; j < lines.length && inspected < 18; j++) {
          const probe = lines[j].trim();
          if (!probe) continue;
          inspected++;
          if (CITATION_SIGNAL_RE.test(probe)) citeHits++;
        }
        candidates.push({ idx: i, headingText: trimmed, citeHits });
      }
    }

    let chosen = null;
    for (let c = candidates.length - 1; c >= 0; c--) {
      if (candidates[c].citeHits >= 1) {
        chosen = candidates[c];
        break;
      }
    }
    if (!chosen && candidates.length > 0) {
      chosen = candidates[candidates.length - 1];
    }

    if (chosen) {
      const secLines = [];
      let nonEmptyCollected = 0;
      for (let i = chosen.idx + 1; i < lines.length; i++) {
        const t = lines[i].replace(/[ \t]+/g, " ").trim();
        if (nonEmptyCollected >= 1 && t && isBibliographyBackMatterStopLine(t)) {
          break;
        }
        secLines.push(lines[i]);
        if (t) nonEmptyCollected++;
      }
      const sectionText = secLines.join("\n").trim();
      if (sectionText) {
        const bodyText = lines.slice(0, chosen.idx).join("\n").trim();
        return {
          foundHeading: true,
          headingText: chosen.headingText,
          sectionText,
          bodyText,
          fallbackUsed: false,
        };
      }
    }

    // Fallback for standalone bibliography PDFs / notes without a dedicated References heading
    const tailStart = lines.length > 160 ? Math.floor(lines.length * 0.6) : 0;
    const tailText = lines.slice(tailStart).join("\n").trim();
    const probeParsed = parseBibliographyBlock(tailText, { maxEntries: 10 });
    const strongRefs = probeParsed.filter((e) => Boolean(e.doi || e.arxivId || (e.year && e.firstAuthor)));
    if (strongRefs.length >= 2) {
      return {
        foundHeading: false,
        headingText: "",
        sectionText: tailText,
        bodyText: lines.slice(0, tailStart).join("\n").trim(),
        fallbackUsed: true,
      };
    }

    return { foundHeading: false, headingText: "", sectionText: "", bodyText: raw, fallbackUsed: false };
  }

  function extractBibliographySectionFromText(fullText) {
    const loc = locateBibliographySection(fullText);
    return {
      foundHeading: loc.foundHeading,
      headingText: loc.headingText,
      sectionText: loc.sectionText,
      fallbackUsed: loc.fallbackUsed,
    };
  }

  function foldSurnameForMatch(raw) {
    let s = String(raw || "").trim();
    if (!s) return "";
    if (typeof s.normalize === "function") {
      s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    }
    return s
      .toLowerCase()
      .replace(/ß/g, "ss")
      .replace(/ø/g, "o")
      .replace(/æ/g, "ae")
      .replace(/œ/g, "oe")
      .replace(/[^\p{L}\p{N}\s-]+/gu, "")
      .trim();
  }

  function foldGermanUmlautEquiv(s) {
    return String(s || "")
      .replace(/ue/g, "u")
      .replace(/oe/g, "o")
      .replace(/ae/g, "a");
  }

  function surnameMatchesCreator(parsedAuthorFolded, creator) {
    if (!parsedAuthorFolded || !creator) return false;
    const pTokens = parsedAuthorFolded.split(/[\s-]+/).filter((t) => t.length >= 2);
    if (!pTokens.length) return false;
    const pPrimary = pTokens[pTokens.length - 1];
    const pUmlaut = foldGermanUmlautEquiv(pPrimary);

    const rawLast = typeof creator === "string"
      ? creator
      : String(creator.lastName || creator.name || "");
    const rawFull = typeof creator === "string"
      ? creator
      : [creator.firstName || "", creator.lastName || "", creator.name || ""].filter(Boolean).join(" ");

    const lastFolded = foldSurnameForMatch(rawLast);
    if (lastFolded === parsedAuthorFolded || lastFolded === pPrimary) return true;
    if (foldGermanUmlautEquiv(lastFolded) === pUmlaut && pUmlaut.length >= 3) return true;

    const fullTokens = foldSurnameForMatch(rawFull).split(/[\s-]+/).filter((t) => t.length >= 2);
    for (let i = 0; i < fullTokens.length; i++) {
      const ft = fullTokens[i];
      if (ft === pPrimary || (pUmlaut.length >= 3 && foldGermanUmlautEquiv(ft) === pUmlaut)) {
        return true;
      }
    }
    return false;
  }

  function buildEntryLibraryStatus(existingItem) {
    if (!existingItem || typeof existingItem !== "object") return null;
    const hasPdf = Boolean(
      existingItem.hasPdf ||
        (Array.isArray(existingItem.attachments) &&
          existingItem.attachments.some((a) =>
            /pdf/i.test(String((a && (a.contentType || a.filename)) || ""))
          ))
    );
    const notePath = String(existingItem.notePath || "");
    return {
      citekey: String(existingItem.citekey || ""),
      key: String(existingItem.key || ""),
      libraryScope: String(existingItem.libraryScope || "users/0"),
      hasPdf,
      hasLitNote: Boolean(existingItem.hasLitNote || notePath),
      notePath,
      readingTier: String(
        existingItem.readingTier ||
          (existingItem.suiteSignals && existingItem.suiteSignals.triageLabel) ||
          ""
      ),
    };
  }

  function countEntryInTextMentions(entry, bodyText, opts) {
    if (!entry || !bodyText) return 0;
    const text = String(bodyText);
    if (!text.trim()) return 0;
    const o = opts || {};
    const intervals = [];

    const addIntervalIfDisjoint = (start, end) => {
      for (let i = 0; i < intervals.length; i++) {
        const iv = intervals[i];
        if (start < iv[1] && end > iv[0]) return false;
      }
      intervals.push([start, end]);
      return true;
    };

    const escapeRx = (s) => String(s || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    // 1. Pandoc / BetterBibTeX / Wikilink @citekey occurrences
    const ck = String(
      entry.citekey || (entry.existingItem && entry.existingItem.citekey) || ""
    )
      .trim()
      .replace(/^@+/, "");
    if (ck.length >= 2) {
      const ckRx = new RegExp("(?:^|[\\s(\\[{;~]|\\[{2})@(" + escapeRx(ck) + ")(?![A-Za-z0-9_])", "gi");
      let m;
      while ((m = ckRx.exec(text)) !== null) {
        const atIdx = m.index + m[0].lastIndexOf("@");
        addIntervalIfDisjoint(atIdx, m.index + m[0].length);
      }
    }

    // 2. Numbered bracketed citations [12], [1, 12], [10-14] when entry has a bibliography refNumber
    const refNum = Number(entry.refNumber);
    if (o.allowNumberedBrackets && Number.isInteger(refNum) && refNum >= 1 && refNum <= 500) {
      const brRx = /\[(\d{1,3}(?:\s*[-–—,]\s*\d{1,3})*)\]/g;
      let bm;
      while ((bm = brRx.exec(text)) !== null) {
        const inner = bm[1];
        const parts = inner.split(",");
        let hit = false;
        for (let p = 0; p < parts.length; p++) {
          const seg = parts[p].trim();
          const rangeM = /^(\d{1,3})\s*[-–—]\s*(\d{1,3})$/.exec(seg);
          if (rangeM) {
            const a = Number(rangeM[1]);
            const b = Number(rangeM[2]);
            if (b >= a && b - a <= 30 && refNum >= a && refNum <= b) {
              hit = true;
              break;
            }
          } else if (Number(seg) === refNum) {
            hit = true;
            break;
          }
        }
        if (hit) {
          addIntervalIfDisjoint(bm.index, bm.index + bm[0].length);
        }
      }
    }

    // 3. FirstAuthorSurname + Year within a 45-character window (Unicode-safe, zero lookbehinds, without crossing ; ) ] or paragraph breaks)
    const rawAuthor = String(
      entry.firstAuthor ||
        (entry.existingItem && String(entry.existingItem.creators || "").split(/[,&]/)[0]) ||
        ""
    ).trim();
    const yr = String(entry.year || (entry.existingItem && entry.existingItem.year) || "").trim();
    if (rawAuthor.length >= 2 && /^(?:1[5-9]\d{2}|20\d{2})$/.test(yr)) {
      const authorRx = new RegExp(
        "(?:^|[^\\p{L}\\p{N}_])(" + escapeRx(rawAuthor) + ")(?![\\p{L}\\p{N}_])[^;\\n)\\]]{0,45}?\\b" + escapeRx(yr) + "[a-z]?\\b",
        "giu"
      );
      let am;
      while ((am = authorRx.exec(text)) !== null) {
        const startOffset = am.index + am[0].indexOf(am[1]);
        addIntervalIfDisjoint(startOffset, am.index + am[0].length);
      }
    }

    // 4. Explicit DOI mentions in body text
    const doi = normalizeDoi(entry.doi || (entry.existingItem && entry.existingItem.doi));
    if (doi) {
      const doiRx = new RegExp(escapeRx(doi) + "(?![A-Za-z0-9])", "gi");
      let dm;
      while ((dm = doiRx.exec(text)) !== null) {
        addIntervalIfDisjoint(dm.index, dm.index + dm[0].length);
      }
    }

    return intervals.length;
  }

  function harvestDocumentReferences(rawDocumentText, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const maxEntries = Number(o.maxEntries) > 0 ? Math.min(250, Math.round(Number(o.maxEntries))) : 250;
    const sourceKind = String(o.sourceKind || "").toLowerCase() === "markdown" ? "markdown" : "pdf";
    const libIdx = o.libraryItems ? indexLibraryItemsForLookup(o.libraryItems) : null;
    const normDoc = String(rawDocumentText || "").replace(/\r\n?/g, "\n");

    if (!normDoc.trim()) {
      return {
        ok: false,
        mode: "whole-document-scan",
        headingText: "",
        totalParsed: 0,
        ownedCount: 0,
        unownedCount: 0,
        citedInTextTotal: 0,
        entries: [],
        sectionText: "",
      };
    }

    // Extract optional YAML frontmatter (for .md notes) so frontmatter lines don't pollute prose/bibliography splitting
    let yamlText = "";
    let docWithoutYaml = normDoc;
    const yamlMatch = /^---\n([\s\S]*?)\n---\s*(?:\n|$)/.exec(normDoc);
    if (yamlMatch) {
      yamlText = yamlMatch[1];
      docWithoutYaml = normDoc.slice(yamlMatch[0].length);
    }

    const sec = locateBibliographySection(docWithoutYaml);
    let entries = [];
    let useBibSection = false;
    let bodyTextForCounts = "";

    if (sec.foundHeading && sec.sectionText) {
      const parsedSec = parseBibliographyBlock(sec.sectionText, {
        libraryItems: libIdx,
        maxEntries,
      });
      if (parsedSec.length > 0) {
        entries = parsedSec;
        useBibSection = true;
        bodyTextForCounts = sec.bodyText;
      }
    }

    const seenDois = new Set();
    const seenCitekeys = new Set();
    const seenArxiv = new Set();
    const seenAuthorYearTitle = new Set();

    const makeAuthorYearTitleKey = (e) => {
      const a = foldSurnameForMatch(e.firstAuthor || "");
      const y = String(e.year || "").trim();
      const t = normalizeTitleKey(e.titleQuery || e.cleaned || "").slice(0, 36);
      return a && y ? a + "|" + y + "|" + t : "";
    };

    const registerSeen = (e) => {
      const d = normalizeDoi(e.doi || (e.existingItem && e.existingItem.doi));
      if (d) seenDois.add(d);
      const ck = String(e.citekey || (e.existingItem && e.existingItem.citekey) || "")
        .trim()
        .replace(/^@+/, "")
        .toLowerCase();
      if (ck) seenCitekeys.add(ck);
      const ax = String(e.arxivId || "").replace(/v\d+$/i, "").toLowerCase();
      if (ax) seenArxiv.add(ax);
      const ayt = makeAuthorYearTitleKey(e);
      if (ayt) seenAuthorYearTitle.add(ayt);
    };

    for (let i = 0; i < entries.length; i++) {
      registerSeen(entries[i]);
    }

    // Fallback whole-document scan (or supplemental inline @citekey scan for Markdown notes)
    if (!useBibSection || sourceKind === "markdown") {
      const strippedCode = docWithoutYaml.replace(/```[\s\S]*?```/g, "\n");

      if (!useBibSection) {
        // 1. Identify candidate reference-like lines/paragraphs without swallowing ordinary prose sentences
        const NUM_REF_LINE_RE =
          /^(?:[-•*]\s+)?(?:\[\d{1,4}\]|\(\d{1,4}\)|\d{1,4}[.)])\s+[A-Z\u00C0-\u00DE].*(?:\b(?:1[5-9]\d{2}|20\d{2})\b|10\.\d{4,9}\/\S+|arXiv\s*[:/]\s*\d{4}\.\d{4,5}|\bISBN\b)/i;
        const APA_REF_START_RE =
          /^(?:[-•*]\s+)?[A-Z\u00C0-\u00D6\u00D8-\u00DE][A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF'\-]{1,32},\s+(?:[A-Z\u00C0-\u00DE]\.|[A-Z\u00C0-\u00DE][a-z\u00DF-\u00FF]+).*?(?:\(\s*(?:1[5-9]\d{2}|20\d{2})[a-z]?\b|,\s*(?:1[5-9]\d{2}|20\d{2})[a-z]?[.,)\s])/;
        const STANDALONE_ID_LINE_RE =
          /^(?:[-•*]\s+)?(?:doi\s*[:/]\s*10\.\d{4,9}\/\S+|https?:\/\/(?:dx\.)?doi\.org\/10\.\d{4,9}\/\S+|10\.\d{4,9}\/\S+|arXiv\s*[:/]\s*\d{4}\.\d{4,5}\S*|\[\[@[A-Za-z0-9_:.#$%&\-+?~/]+(?:\|[^\]]*)?\]\])$/i;

        const docLines = strippedCode.split("\n");
        const refCandidateLines = [];
        const proseLines = [];
        let inRefContinuation = false;

        for (let i = 0; i < docLines.length; i++) {
          const rawLn = docLines[i];
          const tr = rawLn.replace(/[ \t]+/g, " ").trim();
          if (!tr) {
            inRefContinuation = false;
            refCandidateLines.push("");
            proseLines.push("");
            continue;
          }
          if (/^#{1,6}\s+/.test(tr)) {
            inRefContinuation = false;
            proseLines.push(rawLn);
            continue;
          }
          const isNumRef = NUM_REF_LINE_RE.test(tr) && (/\..*\./.test(tr) || /(?:10\.\d{4,9}\/|arXiv|ISBN|\(\d{4})/i.test(tr));
          const isApaRef = APA_REF_START_RE.test(tr);
          const isBareId = STANDALONE_ID_LINE_RE.test(tr);
          if (isNumRef || isApaRef || isBareId) {
            refCandidateLines.push(tr.replace(/^[-•*]\s+(?=[A-Z\u00C0-\u00DE\[(\d])/, ""));
            inRefContinuation = !isBareId;
          } else if (
            inRefContinuation &&
            !/^[-•*>|]/.test(tr) &&
            (STANDALONE_ID_LINE_RE.test(tr) || (/^\s{2,}/.test(rawLn) && tr.length <= 140))
          ) {
            refCandidateLines.push(tr);
          } else {
            inRefContinuation = false;
            proseLines.push(rawLn);
          }
        }

        const candidateBlock = refCandidateLines.join("\n").trim();
        if (candidateBlock) {
          const blockParsed = parseBibliographyBlock(candidateBlock, {
            libraryItems: libIdx,
            maxEntries,
          });
          for (let i = 0; i < blockParsed.length && entries.length < maxEntries; i++) {
            const bp = blockParsed[i];
            const d = normalizeDoi(bp.doi);
            const ck = String(bp.citekey || (bp.existingItem && bp.existingItem.citekey) || "").toLowerCase();
            const ax = String(bp.arxivId || "").replace(/v\d+$/i, "").toLowerCase();
            const ayt = makeAuthorYearTitleKey(bp);
            if ((d && seenDois.has(d)) || (ck && seenCitekeys.has(ck)) || (ax && seenArxiv.has(ax)) || (ayt && seenAuthorYearTitle.has(ayt))) {
              continue;
            }
            entries.push(bp);
            registerSeen(bp);
          }
        }
        bodyTextForCounts = proseLines.join("\n").trim();
      }

      // 2. Scan YAML frontmatter + Markdown/prose text for @citekeys, [[@citekey]], bare DOIs, and arXiv IDs
      const inlineCitekeys = [];
      const pushCitekeyCandidate = (rawCk, fromExplicitSyntax) => {
        const cleanCk = cleanCandidateTrailingPunct(String(rawCk || "").trim().replace(/^@+/, ""));
        if (!cleanCk || cleanCk.length < 2) return;
        const lowCk = cleanCk.toLowerCase();
        if (/^(?:param|returns?|type|typedef|example|see|link|media|import|keyframes|supports|font-face|page|charset|layer|property|todo|note|warning)$/i.test(cleanCk)) {
          return;
        }
        const knownInLib = Boolean(libIdx && libIdx.byCitekey && libIdx.byCitekey.has(lowCk));
        const looksLikeScholarlyCk = /[A-Za-z].*\d{2,4}|\d{2,4}[a-z]?$/i.test(cleanCk);
        if (knownInLib || fromExplicitSyntax || looksLikeScholarlyCk) {
          inlineCitekeys.push(cleanCk);
        }
      };

      if (yamlText) {
        const yamlCkRe = /^\s*(?:citekey|citation[-_]?key)\s*:\s*["']?@?([A-Za-z][A-Za-z0-9_:.#$%&\-+?~/]{1,79})["']?\s*$/gim;
        let ym;
        while ((ym = yamlCkRe.exec(yamlText)) !== null) {
          pushCitekeyCandidate(ym[1], true);
        }
      }

      const scanTarget = useBibSection ? bodyTextForCounts : strippedCode;
      // Wikilink [[@citekey]] or [[@citekey|alias]]
      const wikiCkRe = /\[\[@([A-Za-z][A-Za-z0-9_:.#$%&\-+?~/]{1,79})(?:\|[^\]]*)?\]\]/g;
      let wm;
      while ((wm = wikiCkRe.exec(scanTarget)) !== null) {
        pushCitekeyCandidate(wm[1], true);
      }

      // Bracketed Pandoc citation blocks [@sweller1988; @ostrom1990, p. 14]
      const pandocBlockRe = /\[([^\]\n]*@[A-Za-z][A-Za-z0-9_:.#$%&\-+?~/]{1,79}[^\]\n]*)\]/g;
      let pm;
      while ((pm = pandocBlockRe.exec(scanTarget)) !== null) {
        const inner = pm[1];
        const innerAtRe = /(?:^|[\s;~-])@([A-Za-z][A-Za-z0-9_:.#$%&\-+?~/]{1,79})/g;
        let im;
        while ((im = innerAtRe.exec(inner)) !== null) {
          pushCitekeyCandidate(im[1], true);
        }
      }

      // Prose @citekey mentions (zero lookbehinds; excludes emails because preceded by start or whitespace/open-punct)
      const proseCkRe = /(?:^|[\s({;~])@([A-Za-z][A-Za-z0-9_:.#$%&\-+?~/]{1,79})/g;
      let prm;
      while ((prm = proseCkRe.exec(scanTarget)) !== null) {
        pushCitekeyCandidate(prm[1], false);
      }

      for (let i = 0; i < inlineCitekeys.length && entries.length < maxEntries; i++) {
        const ck = inlineCitekeys[i];
        const lowCk = ck.toLowerCase();
        if (seenCitekeys.has(lowCk)) continue;
        const existingItem = libIdx && libIdx.byCitekey ? (libIdx.byCitekey.get(lowCk) || null) : null;
        if (existingItem && existingItem.doi && seenDois.has(normalizeDoi(existingItem.doi))) {
          seenCitekeys.add(lowCk);
          continue;
        }
        const ckYearMatch = /(1[5-9]\d{2}|20\d{2})/.exec(ck);
        const ckAuthMatch = /^([A-Za-z]{2,32}?)(?:[-_]|(?=\d{2,4})|$)/.exec(ck);
        const ckSuffixMatch = /(?:1[5-9]\d{2}|20\d{2})[a-z]?[-_]?([A-Za-z][A-Za-z0-9_-]{2,40})$/.exec(ck);
        const firstAuthor = existingItem && existingItem.creators
          ? String(existingItem.creators).split(/[,&]/)[0].trim()
          : (ckAuthMatch ? capitalizeFirstLetter(ckAuthMatch[1]) : "");
        const year = (existingItem && existingItem.year) || (ckYearMatch ? ckYearMatch[1] : "");
        const suffixWords = ckSuffixMatch
          ? ckSuffixMatch[1].replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_]+/g, " ").trim()
          : "";
        const titleQuery = (existingItem && existingItem.title)
          || ([firstAuthor, year, suffixWords].filter(Boolean).join(" ").trim() || ("@" + ck));
        const doi = existingItem ? normalizeDoi(existingItem.doi) : "";
        const synthParsed = {
          raw: "@" + ck,
          cleaned: "@" + ck,
          refNumber: "",
          citekey: (existingItem && existingItem.citekey) || ck,
          doi,
          arxivId: "",
          pmid: "",
          isbn: "",
          year,
          firstAuthor,
          titleQuery,
          bibliographicQuery: existingItem && existingItem.title
            ? [firstAuthor, year ? "(" + year + ")" : "", existingItem.title].filter(Boolean).join(" ")
            : titleQuery,
          hasIdentifier: true,
        };
        const entryObj = Object.assign({}, synthParsed, {
          index: entries.length + 1,
          uid: "ref_" + (entries.length + 1),
          parsed: synthParsed,
          existingItem,
          harvestSource: "inline-citekey",
        });
        entries.push(entryObj);
        registerSeen(entryObj);
      }

      // Bare DOIs & arXiv IDs when running in whole-document fallback mode
      if (!useBibSection) {
        const combinedForIds = (yamlText ? yamlText + "\n" : "") + strippedCode;
        const bareDoiRe = /\b(10\.\d{4,9}\/(?:[^\s()\]>,"'`*]+|\([^\s()]+\))+)/g;
        let dm;
        while ((dm = bareDoiRe.exec(combinedForIds)) !== null && entries.length < maxEntries) {
          const d = normalizeDoi(cleanCandidateTrailingPunct(dm[1]));
          if (!d || seenDois.has(d)) continue;
          const parsed = parseSelectedReferenceText(d);
          const existingItem = libIdx ? matchCandidateInLibrary(parsed, libIdx) : null;
          if (existingItem && existingItem.citekey && seenCitekeys.has(existingItem.citekey.toLowerCase())) {
            seenDois.add(d);
            continue;
          }
          const entryObj = Object.assign({}, parsed, {
            index: entries.length + 1,
            uid: "ref_" + (entries.length + 1),
            titleQuery: (existingItem && existingItem.title) || parsed.titleQuery || d,
            parsed,
            existingItem,
            harvestSource: "inline-doi",
          });
          entries.push(entryObj);
          registerSeen(entryObj);
        }

        const bareArxivRe = /\barxiv\s*[:/]\s*(\d{4}\.\d{4,5}(?:v\d+)?)\b/gi;
        let axm;
        while ((axm = bareArxivRe.exec(combinedForIds)) !== null && entries.length < maxEntries) {
          const ax = cleanCandidateTrailingPunct(axm[1]);
          const axBase = ax.replace(/v\d+$/i, "").toLowerCase();
          if (!axBase || seenArxiv.has(axBase)) continue;
          const parsed = parseSelectedReferenceText("arXiv:" + ax);
          const existingItem = libIdx ? matchCandidateInLibrary(parsed, libIdx) : null;
          const entryObj = Object.assign({}, parsed, {
            index: entries.length + 1,
            uid: "ref_" + (entries.length + 1),
            titleQuery: (existingItem && existingItem.title) || ("arXiv:" + ax),
            parsed,
            existingItem,
            harvestSource: "inline-arxiv",
          });
          entries.push(entryObj);
          registerSeen(entryObj);
        }
      }
    }

    // Step B & C: Attach inTextCount and libraryStatus to every entry
    const numberedEntryCount = entries.filter((e) => Boolean(e.refNumber)).length;
    const allowNumberedBrackets = numberedEntryCount >= 2 || (numberedEntryCount === 1 && /^\s*\[\d+\]/.test(entries[0].raw || ""));
    let ownedCount = 0;
    let citedInTextTotal = 0;

    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      e.index = i + 1;
      e.uid = "ref_" + (i + 1);
      e.inTextCount = countEntryInTextMentions(e, bodyTextForCounts, { allowNumberedBrackets });
      citedInTextTotal += e.inTextCount;
      if (e.existingItem) {
        ownedCount += 1;
        e.libraryStatus = buildEntryLibraryStatus(e.existingItem);
        if (!e.citekey && e.libraryStatus.citekey) {
          e.citekey = e.libraryStatus.citekey;
        }
      } else {
        e.libraryStatus = null;
      }
    }

    return {
      ok: entries.length > 0,
      mode: useBibSection ? "bibliography-section" : "whole-document-scan",
      headingText: useBibSection ? sec.headingText : "",
      totalParsed: entries.length,
      ownedCount,
      unownedCount: Math.max(0, entries.length - ownedCount),
      citedInTextTotal,
      entries,
      sectionText: useBibSection ? sec.sectionText : "",
    };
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
      const q = sanitizeSearchQueryText(parsed.bibliographicQuery || parsed.titleQuery || "");
      if (q) crossrefUrl = "https://api.crossref.org/works?query.bibliographic=" + encodeURIComponent(q) + "&rows=5" + mailParam;
    }

    let openAlexUrl = "";
    if (parsed.doi) {
      openAlexUrl = "https://api.openalex.org/works/https://doi.org/" + encodeDoiPath(parsed.doi) + mailQuery;
    } else if (parsed.arxivId) {
      const bareArxiv = String(parsed.arxivId).replace(/v\d+$/i, "");
      openAlexUrl = "https://api.openalex.org/works?filter=doi:10.48550/arXiv." + encodeURIComponent(bareArxiv) + "&per_page=5" + mailParam;
    } else {
      const q = sanitizeSearchQueryText(parsed.titleQuery || parsed.bibliographicQuery || "");
      if (q) openAlexUrl = "https://api.openalex.org/works?search=" + encodeURIComponent(q) + "&per_page=5" + mailParam;
    }

    const arxivUrl = parsed.arxivId
      ? "https://export.arxiv.org/api/query?id_list=" + encodeURIComponent(parsed.arxivId)
      : "";

    return { crossrefUrl, openAlexUrl, arxivUrl };
  }

  function buildCitationChaserFallbackSearchUrls(parsedRef, opts) {
    const parsed = typeof parsedRef === "string"
      ? parseSelectedReferenceText(parsedRef)
      : (parsedRef || {});
    const mailto = opts && opts.mailto ? String(opts.mailto).trim() : "";
    const mailParam = mailto ? "&mailto=" + encodeURIComponent(mailto) : "";
    const cleanTitle = sanitizeSearchQueryText(parsed.titleQuery || parsed.bibliographicQuery || "");
    const cleanBib = sanitizeSearchQueryText(
      [parsed.titleQuery || parsed.bibliographicQuery || "", parsed.firstAuthor || "", parsed.year || ""]
        .filter(Boolean)
        .join(" ")
    );
    if (!cleanTitle && !cleanBib) {
      return {
        openAlexSearchUrl: "",
        crossrefSearchUrl: "",
        semanticScholarSearchUrl: "",
        europePmcSearchUrl: "",
      };
    }
    const qForTitle = cleanTitle || cleanBib;
    const authorParam = parsed.firstAuthor ? "&query.author=" + encodeURIComponent(parsed.firstAuthor) : "";
    return {
      openAlexSearchUrl:
        "https://api.openalex.org/works?search=" + encodeURIComponent(qForTitle) + "&per_page=5" + mailParam,
      crossrefSearchUrl:
        "https://api.crossref.org/works?query.bibliographic=" +
        encodeURIComponent(cleanBib || qForTitle) +
        authorParam +
        "&rows=5" +
        mailParam,
      semanticScholarSearchUrl:
        "https://api.semanticscholar.org/graph/v1/paper/search?query=" +
        encodeURIComponent(qForTitle) +
        "&limit=5&fields=title,abstract,year,venue,publicationVenue,authors,citationCount,externalIds,openAccessPdf,isOpenAccess,url",
      europePmcSearchUrl:
        "https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=" +
        encodeURIComponent(cleanBib || qForTitle) +
        "&resultType=core&pageSize=5&format=json",
    };
  }

  function buildChaserEnrichmentUrls(doi, opts) {
    const normDoi = normalizeDoi(doi);
    if (!normDoi) return { openAlexDoiUrl: "", europePmcUrl: "", semanticScholarUrl: "", openAireUrl: "", doiLandingUrl: "" };
    const mailto = opts && opts.mailto ? String(opts.mailto).trim() : "";
    const mailQuery = mailto ? "?mailto=" + encodeURIComponent(mailto) : "";
    return {
      openAlexDoiUrl: "https://api.openalex.org/works/https://doi.org/" + encodeDoiPath(normDoi) + mailQuery,
      europePmcUrl:
        "https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=" +
        encodeURIComponent('DOI:"' + normDoi + '"') +
        "&resultType=core&pageSize=1&format=json",
      semanticScholarUrl:
        "https://api.semanticscholar.org/graph/v1/paper/DOI:" +
        encodeDoiPath(normDoi) +
        "?fields=abstract,openAccessPdf,isOpenAccess,citationCount,publicationVenue,venue",
      openAireUrl:
        "https://api.openaire.eu/search/publications?format=json&doi=" + encodeURIComponent(normDoi),
      doiLandingUrl: "https://doi.org/" + encodeDoiPath(normDoi),
    };
  }

  function decodeHtmlEntitiesAndStripTags(str) {
    let s = String(str || "");
    if (!s) return "";
    // Decode named, hex, and decimal HTML character references BEFORE stripping tags so entity-encoded <script> / <img> tags are completely removed
    for (let pass = 0; pass < 2; pass++) {
      s = s
        .replace(/&nbsp;/gi, " ")
        .replace(/&mdash;/gi, "\u2014")
        .replace(/&ndash;/gi, "\u2013")
        .replace(/&rsquo;/gi, "\u2019")
        .replace(/&lsquo;/gi, "\u2018")
        .replace(/&ldquo;/gi, "\u201C")
        .replace(/&rdquo;/gi, "\u201D")
        .replace(/&hellip;/gi, "\u2026")
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/&lt;/gi, "<")
        .replace(/&gt;/gi, ">")
        .replace(/&#x([0-9a-f]{1,6});/gi, (_, hex) => {
          const n = parseInt(hex, 16);
          return n >= 32 && n <= 0x10ffff ? String.fromCodePoint(n) : " ";
        })
        .replace(/&#(\d{1,7});/g, (_, code) => {
          const n = parseInt(code, 10);
          return n >= 32 && n <= 0x10ffff ? String.fromCodePoint(n) : " ";
        })
        .replace(/&amp;/gi, "&");
    }
    return s
      .replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)>/gi, " ")
      .replace(/<[^>]*>/g, " ")
      .replace(/[<>]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function extractAbstractFromHtmlMeta(rawHtml) {
    const html = String(rawHtml || "");
    if (!html || html.length < 120) return "";
    const headScan = html.slice(0, 300000);
    const META_NAME_RE =
      /^(?:citation_abstract|dc\.description|dcterms\.abstract|prism\.teaser|og:description|twitter:description|description)$/i;
    const metaTagRe = /<meta\b[^>]{1,5200}>/gi;
    const attrNameRe = /(?:^|\s)(?:name|property)\s*=\s*(?:"([^"]{1,80})"|'([^']{1,80})')/i;
    const attrContentRe = /(?:^|\s)content\s*=\s*(?:"([^"]{80,4500})"|'([^']{80,4500})')/i;
    const candidates = [];
    let m;
    while ((m = metaTagRe.exec(headScan)) !== null) {
      const tag = m[0];
      const nmMatch = attrNameRe.exec(tag);
      if (!nmMatch) continue;
      const nm = (nmMatch[1] || nmMatch[2] || "").trim();
      if (!META_NAME_RE.test(nm)) continue;
      const ctMatch = attrContentRe.exec(tag);
      if (!ctMatch) continue;
      const rawContent = ctMatch[1] !== undefined ? ctMatch[1] : ctMatch[2];
      if (rawContent) candidates.push(decodeHtmlEntitiesAndStripTags(rawContent));
    }
    const jsonLdMatch = /"abstract"\s*:\s*"((?:[^"\\]|\\.){80,4500})"/i.exec(headScan);
    if (jsonLdMatch) {
      try {
        candidates.push(decodeHtmlEntitiesAndStripTags(JSON.parse('"' + jsonLdMatch[1] + '"')));
      } catch (_e) {}
    }
    const valid = candidates
      .map((c) => c.replace(/^(?:abstract|summary)\s*[:.\-–]?\s*/i, "").trim())
      .filter(
        (c) =>
          c.length >= 90 &&
          !/\b(?:cookie|javascript|cloudflare|access\s+denied|sign\s+in\s+to\s+view|subscribe\s+to)\b/i.test(c)
      );
    if (!valid.length) return "";
    valid.sort((a, b) => b.length - a.length);
    return valid[0];
  }

  function mergeChaserEnrichmentPayload(baseCand, apiJson, source) {
    if (!baseCand || typeof baseCand !== "object") return baseCand;
    const out = Object.assign({}, baseCand);
    if (source === "openaire" && typeof apiJson === "string") {
      const xmlStr = apiJson;
      if (!out.abstractText) {
        const descRe = /<description(?:\s[^>]*)?>([\s\S]{60,4500}?)<\/description>/gi;
        let dm;
        while ((dm = descRe.exec(xmlStr)) !== null) {
          const inner = dm[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1");
          const cleanAbs = decodeHtmlEntitiesAndStripTags(inner);
          if (cleanAbs.length >= 60) {
            out.abstractText = cleanAbs;
            break;
          }
        }
      }
      if (!out.oaPdfUrl && /classid=["']OPEN["']/i.test(xmlStr)) {
        const urlRe = /<url(?:\s[^>]*)?>([^<]{12,1000})<\/url>/gi;
        let um;
        while ((um = urlRe.exec(xmlStr)) !== null) {
          const u = safeHttpUrl(decodeHtmlEntitiesAndStripTags(um[1]));
          if (u && /\.pdf(?:$|\?)/i.test(u)) {
            out.oaPdfUrl = u;
            out.oaSource = "openaire";
            out.isOa = true;
            break;
          }
        }
      }
      return out;
    }
    if (!apiJson || typeof apiJson !== "object") return out;

    if (source === "europepmc") {
      const list = apiJson.resultList && Array.isArray(apiJson.resultList.result) ? apiJson.resultList.result : [];
      const rec = list[0];
      if (!rec || typeof rec !== "object") return out;
      if (!out.abstractText && typeof rec.abstractText === "string" && rec.abstractText.trim()) {
        out.abstractText = rec.abstractText.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      }
      if (!out.oaPdfUrl && rec.fullTextUrlList && Array.isArray(rec.fullTextUrlList.fullTextUrl)) {
        for (let i = 0; i < rec.fullTextUrlList.fullTextUrl.length; i++) {
          const uObj = rec.fullTextUrlList.fullTextUrl[i];
          if (!uObj) continue;
          const docStyle = String(uObj.documentStyle || "").toLowerCase();
          const avail = String(uObj.availabilityCode || "").toUpperCase();
          const u = safeHttpUrl(uObj.url);
          if (u && (docStyle === "pdf" || /\.pdf(?:$|\?)/i.test(u)) && (avail === "OA" || avail === "F" || rec.isOpenAccess === "Y")) {
            out.oaPdfUrl = u;
            out.oaSource = "europepmc";
            out.isOa = true;
            break;
          }
        }
      }
      if (typeof rec.citedByCount === "number" && rec.citedByCount > (Number(out.citedByCount) || 0)) {
        out.citedByCount = rec.citedByCount;
      }
      if (!out.publicationTitle && rec.journalInfo && rec.journalInfo.journal && rec.journalInfo.journal.title) {
        out.publicationTitle = String(rec.journalInfo.journal.title).trim();
      }
      const pubTypes = rec.pubTypeList && Array.isArray(rec.pubTypeList.pubType) ? rec.pubTypeList.pubType : [];
      const epmcRetracted = pubTypes.some((pt) => /retracted/i.test(String(pt || "")));
      const epmcJournal = Boolean(rec.pubType && /journal article|review/i.test(String(rec.pubType))) ||
        pubTypes.some((pt) => /journal article|review/i.test(String(pt || "")));
      const prEpmc = deriveWorkPeerReviewSignals({
        venue: out.publicationTitle,
        doi: out.doi,
        sourceType: out.sourceType || (epmcJournal ? "journal" : ""),
        rawWorkType: out.rawWorkType || "",
        isRetracted: Boolean(out.isRetracted || epmcRetracted),
        isPeerReviewed: Boolean(out.isPeerReviewed),
        fwci: out.fwci,
        title: out.title,
      });
      out.isRetracted = prEpmc.isRetracted;
      out.isPeerReviewed = prEpmc.isPeerReviewed;
      out.isPreprintOrRepo = prEpmc.isPreprintOrRepo;
      out.isJournalArticle = prEpmc.isJournalArticle;
      out.peerReviewStatus = prEpmc.peerReviewStatus;
      return out;
    }

    if (source === "semanticscholar") {
      if (!out.abstractText && typeof apiJson.abstract === "string" && apiJson.abstract.trim()) {
        out.abstractText = apiJson.abstract.replace(/\s+/g, " ").trim();
      }
      const s2Pdf = apiJson.openAccessPdf && safeHttpUrl(apiJson.openAccessPdf.url);
      if (!out.oaPdfUrl && s2Pdf) {
        out.oaPdfUrl = s2Pdf;
        out.oaSource = "semanticscholar";
        out.isOa = true;
      }
      if (apiJson.isOpenAccess) out.isOa = true;
      if (typeof apiJson.citationCount === "number" && apiJson.citationCount > (Number(out.citedByCount) || 0)) {
        out.citedByCount = apiJson.citationCount;
      }
      if (!out.publicationTitle) {
        const s2Venue = (apiJson.publicationVenue && apiJson.publicationVenue.name) || apiJson.venue || "";
        if (String(s2Venue).trim()) out.publicationTitle = String(s2Venue).trim();
      }
      const s2VenueType = String((apiJson.publicationVenue && apiJson.publicationVenue.type) || "").toLowerCase();
      const prS2 = deriveWorkPeerReviewSignals({
        venue: out.publicationTitle,
        doi: out.doi,
        sourceType: out.sourceType || (s2VenueType === "journal" || s2VenueType === "conference" ? s2VenueType : ""),
        rawWorkType: out.rawWorkType || "",
        isRetracted: Boolean(out.isRetracted),
        isPeerReviewed: Boolean(out.isPeerReviewed),
        fwci: out.fwci,
        title: out.title,
      });
      out.isRetracted = prS2.isRetracted;
      out.isPeerReviewed = prS2.isPeerReviewed;
      out.isPreprintOrRepo = prS2.isPreprintOrRepo;
      out.isJournalArticle = prS2.isJournalArticle;
      out.peerReviewStatus = prS2.peerReviewStatus;
      return out;
    }

    if (source === "openaire") {
      try {
        const rawRes =
          apiJson.response &&
          apiJson.response.results &&
          apiJson.response.results.result;
        const resArr = Array.isArray(rawRes)
          ? rawRes
          : rawRes && typeof rawRes === "object"
          ? [rawRes]
          : [];
        for (let ri = 0; ri < resArr.length; ri++) {
          const entity =
            resArr[ri] &&
            resArr[ri].metadata &&
            resArr[ri].metadata["oaf:entity"] &&
            resArr[ri].metadata["oaf:entity"]["oaf:result"];
          if (!entity || typeof entity !== "object") continue;
          const descRaw = entity.description;
          const descList = Array.isArray(descRaw) ? descRaw : descRaw ? [descRaw] : [];
          for (let di = 0; di < descList.length; di++) {
            const dVal = typeof descList[di] === "string" ? descList[di] : (descList[di] && descList[di].$);
            const cleanAbs = decodeHtmlEntitiesAndStripTags(dVal);
            if (!out.abstractText && cleanAbs.length >= 60) {
              out.abstractText = cleanAbs;
              break;
            }
          }
          if (!out.oaPdfUrl && entity.children && entity.children.instance) {
            const instList = Array.isArray(entity.children.instance)
              ? entity.children.instance
              : [entity.children.instance];
            for (let ii = 0; ii < instList.length && !out.oaPdfUrl; ii++) {
              const inst = instList[ii];
              if (!inst) continue;
              const ar = inst.accessright && (inst.accessright["@classid"] || inst.accessright.classid || "");
              const isOpenInst = /OPEN/i.test(String(ar || ""));
              const wr = inst.webresource;
              const wrList = Array.isArray(wr) ? wr : wr ? [wr] : [];
              for (let wi = 0; wi < wrList.length; wi++) {
                const u = safeHttpUrl(wrList[wi] && (wrList[wi].url && (wrList[wi].url.$ || wrList[wi].url)));
                if (u && isOpenInst && /\.pdf(?:$|\?)/i.test(u)) {
                  out.oaPdfUrl = u;
                  out.oaSource = "openaire";
                  out.isOa = true;
                  break;
                }
              }
            }
          }
          if (out.abstractText) break;
        }
      } catch (_oaireErr) {}
      return out;
    }

    return out;
  }

  const BOOK_REVIEW_NOISE_TITLE_RE =
    /^(?:kirjat|kirja-arvostelut|book\s+reviews?|reviews?|review\s+essay|books?\s+received|publications?\s+received|new\s+books?|recent\s+books?|short\s+reviews?|brief\s+notices?|comptes?\s+rendus?|rezension(?:en)?|recension(?:es|er|i)?|buchbesprechung(?:en)?|b[üu]cher|rese[ñn]as?|libri\s+ricevuti|notes?\s+and\s+reviews?)$/i;
  const EMBEDDED_REVIEW_BLURB_RE =
    /\b(?:reviewed\s+by|book\s+review)\b|\b\d{2,4}\s*pp\.?\b|\bpp\.\s*\d+|\$\d+(?:\.\d{2})?\b/i;

  function scoreCitationChaserCandidate(cand, parsedRef) {
    if (!cand || typeof cand !== "object") {
      return {
        accepted: false,
        score: 0,
        titleSim: 0,
        authorMatch: false,
        yearMatch: false,
        matchConfidence: "none",
        reason: "empty-candidate",
      };
    }
    if (!parsedRef) {
      return {
        accepted: true,
        score: 0.5,
        titleSim: 0,
        authorMatch: false,
        yearMatch: false,
        matchConfidence: "unverified-input",
        reason: "no-parsed-entry",
      };
    }
    const parsed = typeof parsedRef === "string"
      ? parseSelectedReferenceText(parsedRef)
      : parsedRef;

    const pDoi = normalizeDoi(parsed.doi);
    const cDoi = normalizeDoi(cand.doi);
    if (pDoi && cDoi && pDoi === cDoi) {
      return {
        accepted: true,
        score: 1.0,
        titleSim: 1.0,
        authorMatch: true,
        yearMatch: true,
        matchConfidence: "exact-doi",
        reason: "exact-doi",
      };
    }

    if (parsed.arxivId) {
      const bareAx = String(parsed.arxivId).replace(/v\d+$/i, "").toLowerCase();
      if (
        bareAx &&
        (cDoi === "10.48550/arxiv." + bareAx ||
          String(cand.url || "").toLowerCase().indexOf(bareAx) !== -1)
      ) {
        return {
          accepted: true,
          score: 0.98,
          titleSim: 1.0,
          authorMatch: true,
          yearMatch: true,
          matchConfidence: "exact-arxiv",
          reason: "exact-arxiv",
        };
      }
    }

    const candTitle = String(cand.title || "").trim();
    const qTitle = String(parsed.titleQuery || parsed.bibliographicQuery || parsed.cleaned || "").trim();
    if (!candTitle || !qTitle) {
      return {
        accepted: false,
        score: 0,
        titleSim: 0,
        authorMatch: false,
        yearMatch: false,
        matchConfidence: "rejected",
        reason: "missing-title",
      };
    }

    if (BOOK_REVIEW_NOISE_TITLE_RE.test(candTitle) && !BOOK_REVIEW_NOISE_TITLE_RE.test(qTitle)) {
      return {
        accepted: false,
        score: 0,
        titleSim: 0,
        authorMatch: false,
        yearMatch: false,
        matchConfidence: "rejected",
        reason: "book-review-noise",
      };
    }

    const qTokens = tokenizeTitle(qTitle);
    const cTokens = tokenizeTitle(candTitle);
    if (!qTokens.length || !cTokens.length) {
      return {
        accepted: false,
        score: 0,
        titleSim: 0,
        authorMatch: false,
        yearMatch: false,
        matchConfidence: "rejected",
        reason: "empty-title-tokens",
      };
    }

    const ta = new Set(qTokens);
    const tb = new Set(cTokens);
    let inter = 0;
    ta.forEach((tok) => {
      if (tb.has(tok)) inter += 1;
    });
    const union = ta.size + tb.size - inter;
    const jaccardFull = union > 0 ? inter / union : 0;
    const minSize = Math.min(ta.size, tb.size);
    const containment = minSize >= 3 ? inter / minSize : minSize === 2 ? (inter / minSize) * 0.85 : jaccardFull;

    // Subtitle-split tolerance when only one side includes a subtitle after ':', '?', or '—'
    const qMain = qTitle.split(/\s*[:?\u2014\u2013]\s*/)[0].trim();
    const cMain = candTitle.split(/\s*[:?\u2014\u2013]\s*/)[0].trim();
    const qMainTokens = tokenizeTitle(qMain);
    const cMainTokens = tokenizeTitle(cMain);
    const qHasSubtitle = ta.size > new Set(qMainTokens).size + 1;
    const cHasSubtitle = tb.size > new Set(cMainTokens).size + 1;
    let subtitleSim = 0;
    if (qHasSubtitle !== cHasSubtitle && qMainTokens.length >= 2 && cMainTokens.length >= 2) {
      subtitleSim = titleJaccardSimilarity(qMain, cMain) * 0.93;
    }

    let titleSim = Math.max(jaccardFull, subtitleSim, jaccardFull * 0.45 + containment * 0.55);
    if (tb.size === 1 && ta.size >= 2 && normalizeTitleKey(candTitle) !== normalizeTitleKey(qTitle)) {
      titleSim = Math.min(titleSim, jaccardFull);
    }

    // Author comparison (diacritic & umlaut folded)
    const pAuthor = foldSurnameForMatch(parsed.firstAuthor || "");
    const candCreators = Array.isArray(cand.creators) ? cand.creators : [];
    const hasCandCreators = candCreators.length > 0 || Boolean(String(cand.authorsLabel || "").trim());
    let firstAuthorMatch = false;
    let anyAuthorMatch = false;
    if (pAuthor && hasCandCreators) {
      if (candCreators.length > 0) {
        firstAuthorMatch = surnameMatchesCreator(pAuthor, candCreators[0]);
        anyAuthorMatch = firstAuthorMatch;
        for (let i = 1; i < candCreators.length && !anyAuthorMatch; i++) {
          if (surnameMatchesCreator(pAuthor, candCreators[i])) anyAuthorMatch = true;
        }
      } else if (cand.authorsLabel) {
        anyAuthorMatch = surnameMatchesCreator(pAuthor, String(cand.authorsLabel));
        firstAuthorMatch = anyAuthorMatch;
      }
    }
    const authorMismatch = Boolean(pAuthor.length >= 2 && hasCandCreators && !anyAuthorMatch);

    // Year proximity comparison
    const pYear = extractYearNum(parsed.year);
    const cYear = extractYearNum(cand.year);
    let yearDiff = -1;
    let yearScore = 0.5;
    let yearMatch = false;
    let yearPenalty = 0;
    if (pYear && cYear) {
      yearDiff = Math.abs(pYear - cYear);
      if (yearDiff === 0) {
        yearScore = 1.0;
        yearMatch = true;
      } else if (yearDiff === 1) {
        yearScore = 0.86;
        yearMatch = true;
      } else if (yearDiff === 2) {
        yearScore = 0.68;
        yearMatch = true;
      } else if (yearDiff === 3) {
        yearScore = 0.54;
        yearMatch = Boolean(anyAuthorMatch);
      } else {
        yearScore = 0;
        yearMatch = false;
        yearPenalty = Math.min(0.28, 0.12 + (yearDiff - 3) * 0.02);
      }
    }

    const hasReviewBlurb = EMBEDDED_REVIEW_BLURB_RE.test(candTitle) && !EMBEDDED_REVIEW_BLURB_RE.test(qTitle);
    if (hasReviewBlurb && !firstAuthorMatch) {
      return {
        accepted: false,
        score: 0,
        titleSim: Math.round(titleSim * 1000) / 1000,
        authorMatch: false,
        yearMatch,
        matchConfidence: "rejected",
        reason: "book-review-noise",
      };
    }

    if (titleSim < 0.28) {
      return {
        accepted: false,
        score: Math.round(titleSim * 400) / 1000,
        titleSim: Math.round(titleSim * 1000) / 1000,
        authorMatch: anyAuthorMatch,
        yearMatch,
        matchConfidence: "rejected",
        reason: "low-title-similarity",
      };
    }

    if (authorMismatch) {
      return {
        accepted: false,
        score: Math.round(titleSim * 350) / 1000,
        titleSim: Math.round(titleSim * 1000) / 1000,
        authorMatch: false,
        yearMatch,
        matchConfidence: "rejected",
        reason: "author-mismatch",
      };
    }

    let minTitleSim = 0.65;
    if (anyAuthorMatch && yearMatch) {
      minTitleSim = 0.42;
    } else if (anyAuthorMatch && (!pYear || !cYear)) {
      minTitleSim = 0.50;
    } else if (anyAuthorMatch && yearDiff > 3) {
      minTitleSim = 0.75;
    } else if ((!pAuthor || !hasCandCreators) && yearMatch) {
      minTitleSim = 0.60;
    }

    if (titleSim < minTitleSim) {
      return {
        accepted: false,
        score: Math.round(titleSim * 600) / 1000,
        titleSim: Math.round(titleSim * 1000) / 1000,
        authorMatch: anyAuthorMatch,
        yearMatch,
        matchConfidence: "rejected",
        reason: "below-similarity-threshold",
      };
    }

    const rawRefStr = String(parsed.cleaned || parsed.raw || "");
    const looksLikeBookQuery =
      Boolean(parsed.isbn) ||
      (/\b(?:University\s+Press|Press|Publishers?|Publishing)\b/i.test(rawRefStr) &&
        !/\b\d{1,4}\s*\(\d{1,3}\)\s*,\s*\d/.test(rawRefStr));

    let score =
      titleSim * 0.62 +
      (firstAuthorMatch ? 0.20 : anyAuthorMatch ? 0.14 : (!pAuthor ? 0.06 : 0.03)) +
      (pYear && cYear ? yearScore * 0.14 : 0.05);

    if (looksLikeBookQuery && cand.itemType === "book") score += 0.04;
    if (cDoi) score += 0.015;
    if (cand.oaPdfUrl) score += 0.01;
    if (cand.abstractText) score += 0.01;
    const isTruncatedDoiPrefix = Boolean(
      pDoi &&
      cDoi &&
      pDoi !== cDoi &&
      (cDoi.startsWith(pDoi) || pDoi.startsWith(cDoi)) &&
      titleSim >= 0.48
    );
    const isStrongTypoedDoiHeal = Boolean(
      pDoi &&
      cDoi &&
      pDoi !== cDoi &&
      titleSim >= 0.78 &&
      (firstAuthorMatch || anyAuthorMatch) &&
      yearMatch
    );
    if (isTruncatedDoiPrefix) score += 0.08;
    else if (pDoi && cDoi && pDoi !== cDoi && !isStrongTypoedDoiHeal) score -= 0.12;
    if (hasReviewBlurb) score -= 0.35;
    score -= yearPenalty;
    score = Math.max(0, Math.min(0.99, score));

    if (score < 0.45) {
      return {
        accepted: false,
        score: Math.round(score * 1000) / 1000,
        titleSim: Math.round(titleSim * 1000) / 1000,
        authorMatch: anyAuthorMatch,
        yearMatch,
        matchConfidence: "rejected",
        reason: "low-composite-score",
      };
    }

    const matchConfidence = score >= 0.80 ? "high" : score >= 0.62 ? "medium" : "low";
    return {
      accepted: true,
      score: Math.round(score * 1000) / 1000,
      titleSim: Math.round(titleSim * 1000) / 1000,
      authorMatch: anyAuthorMatch,
      yearMatch,
      matchConfidence,
      reason: "matched",
    };
  }

  function mapSingleChaserWork(w, src, opts) {
    if (!w || typeof w !== "object") return null;
    const o = opts || {};
    const libIdx = o.libraryItems ? indexLibraryItemsForLookup(o.libraryItems) : null;

    if (src === "semanticscholar") {
      const title = String(w.title || "").replace(/\s+/g, " ").trim();
      const extIds = w.externalIds && typeof w.externalIds === "object" ? w.externalIds : {};
      const doi = normalizeDoi(extIds.DOI || w.doi || "");
      if (!title && !doi) return null;
      const year = w.year ? String(w.year) : "";
      const venue = String((w.publicationVenue && w.publicationVenue.name) || w.venue || "").trim();
      const creators = (Array.isArray(w.authors) ? w.authors : [])
        .map((a) => (a && a.name ? splitDisplayNameToCreator(a.name) : null))
        .filter(Boolean);
      const authorNames = creators
        .map((c) => (c.lastName ? (c.firstName ? c.firstName + " " + c.lastName : c.lastName) : (c.name || "")))
        .filter(Boolean);
      const authorsLabel = authorNames.length > 3 ? authorNames.slice(0, 3).join(", ") + " et al." : authorNames.join(", ");
      const oaPdfUrl = (w.openAccessPdf && safeHttpUrl(w.openAccessPdf.url)) || "";
      const apaCheck = toApa7SentenceCase(title, { extraProperNouns: o.extraProperNouns });
      const s2VenueType = String((w.publicationVenue && w.publicationVenue.type) || "").toLowerCase();
      const s2Pr = deriveWorkPeerReviewSignals({
        venue,
        doi,
        sourceType: s2VenueType === "journal" || s2VenueType === "conference" ? s2VenueType : (venue ? "journal" : ""),
        title,
      });
      const cand = {
        title,
        proposedApaTitle: apaCheck.proposed || title,
        titleChanged: Boolean(apaCheck.changed),
        creators,
        authorsLabel,
        year,
        publicationTitle: venue,
        publisher: "",
        sourceType: s2VenueType || (venue ? "journal" : ""),
        rawWorkType: s2VenueType || "article",
        isJournalArticle: s2Pr.isJournalArticle,
        isConferencePaper: s2Pr.isConferencePaper,
        isPreprintOrRepo: s2Pr.isPreprintOrRepo,
        isPeerReviewed: s2Pr.isPeerReviewed,
        isRetracted: s2Pr.isRetracted,
        peerReviewStatus: s2Pr.peerReviewStatus,
        fwci: null,
        volume: "",
        issue: "",
        pages: "",
        doi,
        url: safeHttpUrl(w.url) || (doi ? "https://doi.org/" + doi : ""),
        oaPdfUrl,
        oaSource: oaPdfUrl ? "semanticscholar" : "",
        isOa: Boolean(w.isOpenAccess || oaPdfUrl),
        citedByCount: typeof w.citationCount === "number" ? w.citationCount : 0,
        abstractText: typeof w.abstract === "string" ? w.abstract.replace(/\s+/g, " ").trim() : "",
        itemType: s2VenueType === "conference" ? "conferencePaper" : "journalArticle",
        source: "semanticscholar",
      };
      cand.existingItem = libIdx ? matchCandidateInLibrary(cand, libIdx) : null;
      return cand;
    }

    if (src === "europepmc") {
      const title = String(w.title || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").replace(/\.$/, "").trim();
      const doi = normalizeDoi(w.doi || "");
      if (!title && !doi) return null;
      const year = w.pubYear ? String(w.pubYear) : "";
      const venue = String((w.journalInfo && w.journalInfo.journal && w.journalInfo.journal.title) || w.journalTitle || "").trim();
      const rawAuthStr = String(w.authorString || "").replace(/\.$/, "").trim();
      const creators = rawAuthStr
        ? rawAuthStr.split(",").map((s) => splitDisplayNameToCreator(s.trim())).filter(Boolean)
        : [];
      let oaPdfUrl = "";
      if (w.fullTextUrlList && Array.isArray(w.fullTextUrlList.fullTextUrl)) {
        for (let i = 0; i < w.fullTextUrlList.fullTextUrl.length; i++) {
          const uObj = w.fullTextUrlList.fullTextUrl[i];
          const u = uObj && safeHttpUrl(uObj.url);
          const docStyle = uObj && String(uObj.documentStyle || "").toLowerCase();
          if (u && (docStyle === "pdf" || /\.pdf(?:$|\?)/i.test(u)) && w.isOpenAccess === "Y") {
            oaPdfUrl = u;
            break;
          }
        }
      }
      const apaCheck = toApa7SentenceCase(title, { extraProperNouns: o.extraProperNouns });
      const epmcPr = deriveWorkPeerReviewSignals({
        venue,
        doi,
        sourceType: venue ? "journal" : "",
        title,
      });
      const cand = {
        title,
        proposedApaTitle: apaCheck.proposed || title,
        titleChanged: Boolean(apaCheck.changed),
        creators,
        authorsLabel: rawAuthStr,
        year,
        publicationTitle: venue,
        publisher: "",
        sourceType: venue ? "journal" : "",
        rawWorkType: String(w.pubType || "article"),
        isJournalArticle: epmcPr.isJournalArticle,
        isConferencePaper: epmcPr.isConferencePaper,
        isPreprintOrRepo: epmcPr.isPreprintOrRepo,
        isPeerReviewed: epmcPr.isPeerReviewed,
        isRetracted: epmcPr.isRetracted,
        peerReviewStatus: epmcPr.peerReviewStatus,
        fwci: null,
        volume: String((w.journalInfo && w.journalInfo.volume) || w.journalVolume || "").trim(),
        issue: String((w.journalInfo && w.journalInfo.issue) || w.issue || "").trim(),
        pages: String(w.pageInfo || "").trim(),
        doi,
        url: doi ? "https://doi.org/" + doi : "",
        oaPdfUrl,
        oaSource: oaPdfUrl ? "europepmc" : "",
        isOa: Boolean(w.isOpenAccess === "Y" || oaPdfUrl),
        citedByCount: typeof w.citedByCount === "number" ? w.citedByCount : 0,
        abstractText: typeof w.abstractText === "string" ? w.abstractText.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "",
        itemType: "journalArticle",
        source: "europepmc",
      };
      cand.existingItem = libIdx ? matchCandidateInLibrary(cand, libIdx) : null;
      return cand;
    }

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
      const rawCreatorPool = (Array.isArray(w.author) && w.author.length)
        ? w.author
        : (Array.isArray(w.editor) ? w.editor : []);
      const defaultCrType = (Array.isArray(w.author) && w.author.length) ? "author" : "editor";
      const creators = rawCreatorPool
        .map((a) => {
          if (!a || typeof a !== "object") return null;
          if (a.family || a.given) {
            return {
              creatorType: defaultCrType,
              firstName: String(a.given || "").trim(),
              lastName: String(a.family || "").trim(),
            };
          }
          if (a.name) return { creatorType: defaultCrType, name: String(a.name).trim() };
          return null;
        })
        .filter(Boolean);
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
      const crType = String(w.type || "").toLowerCase().trim();
      const crRetracted = Boolean(
        (Array.isArray(w["update-to"]) && w["update-to"].some((u) => /retract/i.test(String((u && u.type) || "")))) ||
        (Array.isArray(w["updated-by"]) && w["updated-by"].some((u) => /retract/i.test(String((u && u.type) || ""))))
      );
      const crSourceType =
        crType === "journal-article" ? "journal" : (crType === "proceedings-article" ? "conference" : "");
      const crPr = deriveWorkPeerReviewSignals({
        venue,
        doi,
        sourceType: crSourceType,
        rawWorkType: crType,
        isRetracted: crRetracted,
        title,
      });
      const cand = {
        title,
        proposedApaTitle: apaCheck.proposed || title,
        titleChanged: Boolean(apaCheck.changed),
        creators,
        authorsLabel,
        year,
        publicationTitle: venue,
        publisher: String(w.publisher || "").trim(),
        sourceType: crSourceType,
        rawWorkType: crType,
        isJournalArticle: crPr.isJournalArticle,
        isConferencePaper: crPr.isConferencePaper,
        isPreprintOrRepo: crPr.isPreprintOrRepo,
        isPeerReviewed: crPr.isPeerReviewed,
        isRetracted: crPr.isRetracted,
        peerReviewStatus: crPr.peerReviewStatus,
        fwci: null,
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
    const oaSourceType = String((primaryLoc && primaryLoc.source && primaryLoc.source.type) || "").toLowerCase().trim();
    const oaRawType = String(w.type || w.type_crossref || "").toLowerCase().trim();
    const oaPr = deriveWorkPeerReviewSignals({
      venue,
      doi,
      sourceType: oaSourceType,
      rawWorkType: oaRawType,
      locVersion: primaryLoc && primaryLoc.version,
      isPublished: primaryLoc && primaryLoc.is_published,
      isRetracted: Boolean(w.is_retracted || w.isRetracted),
      fwci: typeof w.fwci === "number" ? w.fwci : null,
      title,
    });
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
      sourceType: oaSourceType,
      rawWorkType: oaRawType,
      isJournalArticle: oaPr.isJournalArticle,
      isConferencePaper: oaPr.isConferencePaper,
      isPreprintOrRepo: oaPr.isPreprintOrRepo,
      isPeerReviewed: oaPr.isPeerReviewed,
      isRetracted: oaPr.isRetracted,
      peerReviewStatus: oaPr.peerReviewStatus,
      fwci: oaPr.fwci,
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
    const src =
      source === "openalex"
        ? "openalex"
        : source === "semanticscholar"
        ? "semanticscholar"
        : source === "europepmc"
        ? "europepmc"
        : "crossref";
    const o = opts || {};
    const parsedEntry = o.parsedEntry || o.parsed || null;
    const maxResults = Number(o.maxResults) > 0 ? Math.min(10, Math.round(Number(o.maxResults))) : 4;
    let rawItems = [];
    if (src === "crossref") {
      if (apiJson.message && Array.isArray(apiJson.message.items)) {
        rawItems = apiJson.message.items;
      } else if (apiJson.message && typeof apiJson.message === "object" && (apiJson.message.title || apiJson.message.DOI)) {
        rawItems = [apiJson.message];
      }
    } else if (src === "semanticscholar") {
      if (Array.isArray(apiJson.data)) rawItems = apiJson.data;
      else if (apiJson.title || apiJson.paperId) rawItems = [apiJson];
    } else if (src === "europepmc") {
      if (apiJson.resultList && Array.isArray(apiJson.resultList.result)) rawItems = apiJson.resultList.result;
    } else {
      if (Array.isArray(apiJson.results)) {
        rawItems = apiJson.results;
      } else if (apiJson.display_name || apiJson.title || apiJson.doi) {
        rawItems = [apiJson];
      }
    }
    const out = [];
    const seen = new Set();
    const scanCap = parsedEntry ? Math.min(15, rawItems.length) : rawItems.length;
    for (let i = 0; i < scanCap; i++) {
      if (!parsedEntry && out.length >= maxResults) break;
      const mapped = mapSingleChaserWork(rawItems[i], src, o);
      if (!mapped) continue;
      if (parsedEntry) {
        const evalRes = scoreCitationChaserCandidate(mapped, parsedEntry);
        if (!evalRes.accepted) continue;
        mapped.matchScore = evalRes.score;
        mapped.matchConfidence = evalRes.matchConfidence;
        mapped.titleSimilarity = evalRes.titleSim;
      }
      const key = mapped.doi
        ? "doi:" + mapped.doi
        : "ty:" + normalizeTitleKey(mapped.title) + "|" + (mapped.year || "");
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(mapped);
    }
    if (parsedEntry && out.length > 1) {
      out.sort(
        (a, b) =>
          (b.matchScore - a.matchScore) ||
          ((Number(b.citedByCount) || 0) - (Number(a.citedByCount) || 0))
      );
    }
    return out.slice(0, maxResults);
  }

  function parseCitationChaserCandidate(apiJson, source, opts) {
    const o = opts || {};
    const hasParsed = Boolean(o.parsedEntry || o.parsed);
    const list = parseCitationChaserCandidates(
      apiJson,
      source,
      Object.assign({}, o, { maxResults: hasParsed ? 5 : 1 })
    );
    return list.length ? list[0] : null;
  }

  function selectBestCitationChaserCandidate(candidates, parsedEntry) {
    const list = Array.isArray(candidates) ? candidates.filter((c) => c && typeof c === "object") : [];
    if (!list.length) return null;
    const parsed = typeof parsedEntry === "string"
      ? parseSelectedReferenceText(parsedEntry)
      : (parsedEntry || null);

    const accepted = [];
    for (let i = 0; i < list.length; i++) {
      const c = Object.assign({}, list[i]);
      if (parsed) {
        const evalRes = scoreCitationChaserCandidate(c, parsed);
        if (!evalRes.accepted) continue;
        c.matchScore = evalRes.score;
        c.matchConfidence = evalRes.matchConfidence;
        c.titleSimilarity = evalRes.titleSim;
      } else if (typeof c.matchScore !== "number") {
        c.matchScore = 0.5 + (c.doi ? 0.05 : 0) + (c.oaPdfUrl ? 0.03 : 0);
      }
      accepted.push(c);
    }
    if (!accepted.length) return null;

    accepted.sort(
      (a, b) =>
        ((b.matchScore || 0) - (a.matchScore || 0)) ||
        ((b.existingItem ? 1 : 0) - (a.existingItem ? 1 : 0)) ||
        ((b.doi ? 1 : 0) - (a.doi ? 1 : 0)) ||
        ((b.oaPdfUrl ? 1 : 0) - (a.oaPdfUrl ? 1 : 0)) ||
        ((Number(b.citedByCount) || 0) - (Number(a.citedByCount) || 0))
    );

    const best = accepted[0];
    for (let i = 1; i < accepted.length; i++) {
      const other = accepted[i];
      if (!other || other.source === best.source) continue;
      const bDoi = normalizeDoi(best.doi);
      const oDoi = normalizeDoi(other.doi);
      const sameDoi = Boolean(bDoi && oDoi && bDoi === oDoi);
      const conflictingDoi = Boolean(bDoi && oDoi && bDoi !== oDoi);
      const sameWorkByTitle =
        !conflictingDoi &&
        titleJaccardSimilarity(best.title, other.title) >= 0.78 &&
        (!best.year || !other.year || Math.abs(Number(best.year) - Number(other.year)) <= 1);
      if (sameDoi || sameWorkByTitle) {
        best.source = "crossref+openalex";
        if (!best.doi && other.doi) best.doi = normalizeDoi(other.doi);
        if (!best.url && other.url) best.url = other.url;
        if (!best.openAlexId && other.openAlexId) best.openAlexId = other.openAlexId;
        if (!best.openAlexUrl && other.openAlexUrl) best.openAlexUrl = other.openAlexUrl;
        if (!best.oaPdfUrl && other.oaPdfUrl) {
          best.oaPdfUrl = other.oaPdfUrl;
          best.oaSource = other.oaSource || other.source || "";
        }
        best.isOa = Boolean(best.isOa || other.isOa || best.oaPdfUrl);
        if ((!best.abstractText || (other.abstractText && other.abstractText.length > best.abstractText.length))) {
          best.abstractText = other.abstractText || best.abstractText || "";
        }
        if (!best.publicationTitle && other.publicationTitle) best.publicationTitle = other.publicationTitle;
        if (!best.publisher && other.publisher) best.publisher = other.publisher;
        if (!best.volume && other.volume) best.volume = other.volume;
        if (!best.issue && other.issue) best.issue = other.issue;
        if (!best.pages && other.pages) best.pages = other.pages;
        if ((!Array.isArray(best.creators) || !best.creators.length) && Array.isArray(other.creators) && other.creators.length) {
          best.creators = other.creators.slice();
          best.authorsLabel = other.authorsLabel || best.authorsLabel || "";
        }
        best.citedByCount = Math.max(Number(best.citedByCount) || 0, Number(other.citedByCount) || 0);
        if (!best.sourceType && other.sourceType) best.sourceType = other.sourceType;
        if (!best.rawWorkType && other.rawWorkType) best.rawWorkType = other.rawWorkType;
        if (best.fwci == null && other.fwci != null) best.fwci = other.fwci;
        const mergedPr = deriveWorkPeerReviewSignals({
          venue: best.publicationTitle,
          doi: best.doi,
          sourceType: best.sourceType,
          rawWorkType: best.rawWorkType,
          isRetracted: Boolean(best.isRetracted || other.isRetracted),
          isPreprintOrRepo: Boolean(best.isPreprintOrRepo && other.isPreprintOrRepo),
          isPeerReviewed: Boolean(best.isPeerReviewed || other.isPeerReviewed),
          fwci: best.fwci,
          title: best.title,
        });
        best.isRetracted = mergedPr.isRetracted;
        best.isPreprintOrRepo = mergedPr.isPreprintOrRepo;
        best.isJournalArticle = mergedPr.isJournalArticle;
        best.isConferencePaper = mergedPr.isConferencePaper;
        best.isPeerReviewed = mergedPr.isPeerReviewed;
        best.peerReviewStatus = mergedPr.peerReviewStatus;
        best.fwci = mergedPr.fwci;
        if (!best.existingItem && other.existingItem) best.existingItem = other.existingItem;
        break;
      }
    }

    if (!best.existingItem && parsed && parsed.existingItem) {
      best.existingItem = parsed.existingItem;
    }
    return best;
  }

  function parseBibliographyAuthorsPrefix(authorPrefix, fallbackFirstAuthor) {
    let seg = String(authorPrefix || "")
      .replace(/\s+/g, " ")
      .replace(/\(\s*eds?\.?\s*\)/gi, "")
      .replace(/,?\s*(?:&|\band\b)?\s*et\s+al\.?\s*$/i, "")
      .replace(/[,;:\s]+$/, "")
      .replace(/([^A-Z\u00C0-\u00DE])\.+$/, "$1")
      .trim();
    const creators = [];
    if (seg) {
      // Normalize ", &" / " & " / " and " into ";" to separate final author cleanly
      const normalized = seg
        .replace(/\s*,\s*(?:&|\band\b)\s+/gi, "; ")
        .replace(/\s+(?:&|\band\b)\s+/gi, "; ");
      const semiParts = normalized.split(/\s*;\s*/).filter(Boolean);
      const authorInitialPairRe =
        /([A-Z\u00C0-\u00DE][A-Za-z\u00C0-\u00FF'\-\s]{0,36}?),\s*((?:[A-Z\u00C0-\u00DE]\.\s*(?:-\s*[A-Z\u00C0-\u00DE]\.\s*)?)+|[A-Z\u00C0-\u00DE][a-z\u00DF-\u00FF]+(?:\s+[A-Z\u00C0-\u00DE]\.?)?)(?=$|,\s*[A-Z\u00C0-\u00DE][A-Za-z\u00C0-\u00FF'\-\s]{1,36}?,)/g;

      for (let i = 0; i < semiParts.length; i++) {
        const part = semiParts[i].trim();
        if (!part) continue;
        authorInitialPairRe.lastIndex = 0;
        let matchedAny = false;
        let m;
        while ((m = authorInitialPairRe.exec(part)) !== null) {
          matchedAny = true;
          creators.push({
            creatorType: "author",
            lastName: m[1].trim(),
            firstName: m[2].replace(/\s+/g, " ").trim(),
          });
        }
        if (!matchedAny) {
          const singleComma = /^([A-Z\u00C0-\u00DE][A-Za-z\u00C0-\u00FF'\-\s]{0,36}),\s*(.+)$/.exec(part);
          if (singleComma && singleComma[2].indexOf(",") === -1) {
            creators.push({
              creatorType: "author",
              lastName: singleComma[1].trim(),
              firstName: singleComma[2].trim(),
            });
          } else {
            const commaNames = part.split(/\s*,\s*/).filter(Boolean);
            for (let j = 0; j < commaNames.length; j++) {
              const nm = commaNames[j];
              const vanc = /^([A-Z\u00C0-\u00DE][a-z\u00DF-\u00FF'\-]+)\s+([A-Z]{1,4})$/.exec(nm);
              if (vanc) {
                creators.push({ creatorType: "author", lastName: vanc[1], firstName: vanc[2] });
              } else {
                const sp = splitDisplayNameToCreator(nm);
                if (sp) creators.push(sp);
              }
            }
          }
        }
      }
    }
    if (!creators.length && fallbackFirstAuthor) {
      creators.push({
        creatorType: "author",
        firstName: "",
        lastName: String(fallbackFirstAuthor).trim(),
      });
    }
    return creators;
  }

  function buildFallbackCandidateFromParsedEntry(entry, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const parsed = typeof entry === "string"
      ? parseSelectedReferenceText(entry)
      : (entry && typeof entry === "object"
        ? (entry.cleaned !== undefined ? entry : parseSelectedReferenceText(entry.raw || entry.title || ""))
        : parseSelectedReferenceText(""));

    const cleaned = String(parsed.cleaned || parsed.raw || "").trim();
    const doi = normalizeDoi(parsed.doi);
    const arxivId = normalizeArxivId(parsed.arxivId);
    const isbn = String(parsed.isbn || "").trim();
    const year = String(parsed.year || "").trim();

    let authorPrefix = "";
    let afterYearText = "";
    if (year) {
      const parenIdx = cleaned.search(new RegExp("\\(\\s*" + year + "[a-z]?\\s*(?:[,;][^)]*)?\\)"));
      if (parenIdx >= 0) {
        authorPrefix = cleaned.slice(0, parenIdx).trim();
        const afterParen = cleaned.slice(parenIdx).replace(/^\(\s*\d{4}[a-z]?\s*(?:[,;][^)]*)?\)\s*[.:,]?\s*/, "");
        afterYearText = afterParen.trim();
      } else {
        const bareYrMatch = new RegExp("^(.*?)\\b" + year + "[a-z]?[.,)]\\s+(.*)$").exec(cleaned);
        if (bareYrMatch) {
          authorPrefix = bareYrMatch[1].trim();
          afterYearText = bareYrMatch[2].trim();
        }
      }
    }

    const creators = parseBibliographyAuthorsPrefix(authorPrefix, parsed.firstAuthor);
    const authorNames = creators
      .map((c) => (c.lastName ? (c.firstName ? c.firstName + " " + c.lastName : c.lastName) : (c.name || "")))
      .filter(Boolean);
    const authorsLabel = authorNames.length > 3
      ? authorNames.slice(0, 3).join(", ") + " et al."
      : authorNames.join(", ");

    // Strip trailing URLs/DOIs/ISBNs before splitting title vs venue/publisher
    const strippedAfter = (afterYearText || String(parsed.titleQuery || cleaned))
      .replace(/https?:\/\/\S+/gi, " ")
      .replace(/\bdoi\s*:\s*\S+/gi, " ")
      .replace(/`?10\.\d{4,9}\/[^\s,;>\]"'`]+`?/gi, " ")
      .replace(/\bisbn(?:-1[03])?\s*[:#]?\s*[0-9X\-]+/gi, " ")
      .replace(/\barxiv\s*[:/]\s*\S+/gi, " ")
      .replace(/\bpmid\s*[:#]?\s*\d+/gi, " ")
      .replace(/\s+/g, " ")
      .trim();

    let rawTitle = "";
    let remainder = "";
    if (afterYearText) {
      const splitRes = splitTitleAndVenueSentence(strippedAfter);
      rawTitle = splitRes.title;
      remainder = splitRes.remainder;
    } else {
      rawTitle = stripOuterMarkdownEmphasis(
        String(parsed.titleQuery || strippedAfter || "Untitled reference").replace(/[.,;:\s]+$/, "")
      );
    }

    // Detect [Doctoral dissertation, University] bracket annotation on title
    let bracketNote = "";
    const bracketThesisMatch = /\[\s*((?:unpublished\s+)?(?:doctoral\s+dissertation|ph\.?d\.?\s+thesis|master'?s\s+thesis)[^\]]*)\]\s*$/i.exec(rawTitle);
    if (bracketThesisMatch) {
      bracketNote = bracketThesisMatch[1].trim();
      rawTitle = rawTitle.slice(0, bracketThesisMatch.index).replace(/[.,;:\s]+$/, "").trim();
    }

    remainder = remainder.replace(/[.,;:\s]+$/, "").trim();
    let itemType = "journalArticle";
    let publicationTitle = "";
    let publisher = "";
    let volume = "";
    let issue = "";
    let pages = "";

    const combinedVenue = (bracketNote ? bracketNote + ". " : "") + remainder;
    const isThesis = /\b(?:doctoral\s+dissertation|ph\.?d\.?\s+(?:thesis|dissertation)|master'?s\s+thesis|dissertation)\b/i.test(
      combinedVenue + " " + cleaned
    );

    if (arxivId) {
      itemType = "preprint";
      publicationTitle = "arXiv";
    } else if (isThesis) {
      itemType = "thesis";
      const uniMatch = /,\s*([^,\].]+?(?:University|Institute|College|School)[^,\].]*)/i.exec(bracketNote || remainder);
      publisher = uniMatch ? uniMatch[1].trim() : (remainder || "University");
    } else if (/^In\s+/i.test(remainder) && (/\bEds?\.?\b/i.test(remainder) || /\bpp?\.\s*\d+/i.test(remainder))) {
      itemType = "bookSection";
      const ppMatch = /\(\s*pp?\.\s*(\d{1,5}\s*[-–—]\s*\d{1,5}|\d{1,5})\s*\)/i.exec(remainder);
      if (ppMatch) pages = ppMatch[1].replace(/\s+/g, "");
      const afterEds = remainder.replace(/^In\s+.*?\(\s*Eds?\.?\s*\)\s*,?\s*/i, "");
      const bookAndPub = afterEds.replace(/\(\s*pp?\.\s*[^)]+\)\s*/i, "").split(/\.\s+/);
      publicationTitle = String(bookAndPub[0] || "").replace(/[.,;:\s]+$/, "").trim();
      publisher = String(bookAndPub.slice(1).join(". ") || "").replace(/[.,;:\s]+$/, "").trim();
    } else {
      const journalMatch =
        /^([^,]{3,140}?),\s*\*?(\d{1,4})\*?(?:\s*\(([^)]{1,16})\))?(?:,\s*([eE]?\d{1,6}(?:\s*[-–—]\s*[eE]?\d{1,6})?))?$/.exec(
          remainder
        );
      if (journalMatch && !isbn) {
        itemType = "journalArticle";
        publicationTitle = stripOuterMarkdownEmphasis(journalMatch[1]);
        volume = journalMatch[2].trim();
        issue = journalMatch[3] ? journalMatch[3].trim() : "";
        pages = journalMatch[4] ? journalMatch[4].replace(/\s+/g, "") : "";
      } else if (
        isbn ||
        (/\b(?:University\s+Press|Press|Publishers?|Publishing|Books|Verlag|Routledge|Springer|Wiley|Elsevier|Sage|Palgrave|Macmillan|Penguin|Norton|Oxford|Cambridge)\b/i.test(
          remainder
        ) &&
          !/\b\d{1,4}\s*\(\d{1,3}\)/.test(remainder))
      ) {
        itemType = "book";
        publisher = remainder.replace(/^[A-Za-z\s,]+:\s+/, "").trim() || remainder;
      } else if (/\b(?:Technical\s+Report|Working\s+Paper|Policy\s+Brief|Report\s+No)\b/i.test(remainder)) {
        itemType = "report";
        publisher = remainder;
      } else if (remainder) {
        publicationTitle = remainder;
      }
    }

    const apaCheck = toApa7SentenceCase(rawTitle, { extraProperNouns: o.extraProperNouns });
    const proposedApaTitle = apaCheck.proposed || rawTitle;
    const finalTitle = o.applyApa7Title ? proposedApaTitle : rawTitle;
    const url = doi
      ? safeHttpUrl("https://doi.org/" + encodeDoiPath(doi))
      : (arxivId ? safeHttpUrl("https://arxiv.org/abs/" + arxivId) : "");

    return {
      title: finalTitle || "Untitled work",
      proposedApaTitle: proposedApaTitle || finalTitle || "Untitled work",
      titleChanged: Boolean(apaCheck.changed),
      creators,
      authorsLabel,
      year,
      publicationTitle,
      publisher,
      volume,
      issue,
      pages,
      doi,
      arxivId,
      isbn,
      url,
      itemType,
      oaPdfUrl: arxivId ? safeHttpUrl("https://arxiv.org/pdf/" + arxivId + ".pdf") : "",
      oaSource: arxivId ? "arxiv" : "",
      isOa: Boolean(arxivId),
      citedByCount: 0,
      abstractText: "",
      existingItem: (entry && entry.existingItem) || null,
      isFallback: true,
      source: "parsed-bibliography",
    };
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
      (isFrontier ? "Imported-via: Library Sentinel Literature Discovery (" : "Chased-via: Library Sentinel (") +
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
    if (cand.isbn && (resolvedItemType === "book" || resolvedItemType === "bookSection")) {
      fields.ISBN = String(cand.isbn).trim();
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
        title: "Working Memory Capacity And Cognitive Load In Complex Problem Solving",
        creators: "Sato, M. & Lin, H.",
        year: "2025",
        doi: "10.1207/s15516709cog1202_4",
        citekey: "satoWorkingMemoryCapacity2025",
        hasPdf: true,
        attachments: [{ key: "ATT00001", parentKey: "SENT0001", filename: "fulltext.pdf", contentType: "application/pdf", title: "Working Memory Capacity And Cognitive Load In Complex Problem Solving", creators: "Sato, M. & Lin, H.", year: "2025", citekey: "satoWorkingMemoryCapacity2025" }],
        tags: ["Cognition", "Scaffolding"],
      },
      {
        id: "demo:SENT0002",
        key: "SENT0002",
        itemType: "preprint",
        title: "Retrieval practice and spaced consolidation in longitudinal classroom cohorts",
        creators: "Okafor, T.",
        year: "2024",
        doi: "",
        url: "https://arxiv.org/abs/2404.11820",
        extra: "arXiv:2404.11820",
        citekey: "okaforRetrievalPractice2024",
        hasPdf: true,
        attachments: [{ key: "ATT00002", parentKey: "SENT0002", filename: "2404.11820.pdf", contentType: "application/pdf", title: "Retrieval practice and spaced consolidation in longitudinal classroom cohorts", creators: "Okafor, T.", year: "2024", citekey: "okaforRetrievalPractice2024" }],
        tags: ["cognition", "preprint"],
      },
      {
        id: "demo:SENT0003",
        key: "SENT0003",
        itemType: "journalArticle",
        title: "Subgoal labeling and transfer performance in interactive simulations",
        creators: "Alvarez, C. & Chen, R.",
        year: "2023",
        doi: "10.1037/edu0000412",
        citekey: "alvarezSubgoalLabeling2023",
        hasPdf: true,
        attachments: [{ key: "ATT00003", parentKey: "SENT0003", filename: "Alvarez_2023_Subgoal_Labeling.pdf", contentType: "application/pdf", title: "Subgoal labeling and transfer performance in interactive simulations", creators: "Alvarez, C. & Chen, R.", year: "2023", citekey: "alvarezSubgoalLabeling2023" }],
        tags: ["cognition", "Simulations"],
      },
      {
        id: "demo:SENT0004",
        key: "SENT0004",
        itemType: "journalArticle",
        title: "Subgoal Labeling And Transfer Performance In Interactive Simulations",
        creators: "Alvarez, C. & Chen, R.",
        year: "2023",
        doi: "10.1037/edu0000412",
        citekey: "alvarezSubgoalLabeling2023b",
        hasPdf: false,
        attachments: [],
        tags: ["simulations"],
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

  // ── Pure-JS Scholarly Exporters (BibTeX, RIS, APA 7, Chaser Coverage Audit) ─

  function coerceExportableCandidate(rawItem, opts) {
    if (!rawItem || typeof rawItem !== "object") return null;
    const o = opts && typeof opts === "object" ? opts : {};
    let base = rawItem;
    let inheritedCk = String(
      rawItem.citekey || (rawItem.existingItem && rawItem.existingItem.citekey) || ""
    )
      .trim()
      .replace(/^@+/, "");

    if (rawItem.verifiedCandidate && typeof rawItem.verifiedCandidate === "object") {
      base = rawItem.verifiedCandidate;
      if (!inheritedCk && base.existingItem && base.existingItem.citekey) {
        inheritedCk = String(base.existingItem.citekey).trim().replace(/^@+/, "");
      }
    } else if (rawItem.cleaned !== undefined && !rawItem.title) {
      const fb = buildFallbackCandidateFromParsedEntry(rawItem, o);
      if (rawItem.existingItem && rawItem.existingItem.title) {
        fb.title = o.applyApa7Title
          ? (toApa7SentenceCase(rawItem.existingItem.title, { extraProperNouns: o.extraProperNouns }).proposed || rawItem.existingItem.title)
          : rawItem.existingItem.title;
        fb.proposedApaTitle =
          toApa7SentenceCase(rawItem.existingItem.title, { extraProperNouns: o.extraProperNouns }).proposed ||
          rawItem.existingItem.title;
        if (!fb.doi && rawItem.existingItem.doi) fb.doi = normalizeDoi(rawItem.existingItem.doi);
        if (!fb.year && rawItem.existingItem.year) fb.year = String(rawItem.existingItem.year);
        if (rawItem.existingItem.itemType) fb.itemType = String(rawItem.existingItem.itemType);
        if (Array.isArray(rawItem.existingItem.rawCreators) && rawItem.existingItem.rawCreators.length) {
          fb.creators = rawItem.existingItem.rawCreators.slice();
        }
      }
      base = fb;
    }

    let creators = [];
    if (Array.isArray(base.creators) && base.creators.length) {
      creators = base.creators.slice();
    } else if (Array.isArray(base.rawCreators) && base.rawCreators.length) {
      creators = base.rawCreators.slice();
    } else if (typeof base.creators === "string" && base.creators.trim()) {
      creators = parseBibliographyAuthorsPrefix(base.creators, "");
    } else if (typeof base.authorsLabel === "string" && base.authorsLabel.trim()) {
      creators = base.authorsLabel
        .replace(/\s+et\s+al\.?$/i, "")
        .split(/\s*,\s*/)
        .map((nm) => splitDisplayNameToCreator(nm))
        .filter(Boolean);
    }

    const rawTitle = String(base.title || base.proposedApaTitle || "Untitled work").replace(/\s+/g, " ").trim();
    const apaTitle = base.proposedApaTitle
      ? String(base.proposedApaTitle).replace(/\s+/g, " ").trim()
      : (toApa7SentenceCase(rawTitle, { extraProperNouns: o.extraProperNouns }).proposed || rawTitle);
    const doi = normalizeDoi(base.doi || base.DOI);
    const year = String(base.year || extractYearNum(base.publicationDate || base.date) || "").trim();
    const url = safeHttpUrl(base.oaPdfUrl) || safeHttpUrl(base.url) || (doi ? "https://doi.org/" + doi : "");

    return {
      citekey: inheritedCk || String(base.citekey || "").trim().replace(/^@+/, ""),
      itemType: String(base.itemType || "journalArticle").trim() || "journalArticle",
      title: o.applyApa7Title ? apaTitle : rawTitle,
      apaTitle,
      creators,
      year,
      publicationTitle: String(base.publicationTitle || base.venue || "").trim(),
      publisher: String(base.publisher || "").trim(),
      volume: String(base.volume || "").trim(),
      issue: String(base.issue || "").trim(),
      pages: String(base.pages || "").trim(),
      doi,
      isbn: String(base.isbn || base.ISBN || "").trim(),
      url,
      oaPdfUrl: safeHttpUrl(base.oaPdfUrl),
      abstractText: String(base.abstractText || base.abstractNote || "").replace(/\s+/g, " ").trim(),
    };
  }

  function buildCollisionSafeBibtexKey(cand, usedKeys) {
    let rawKey = String(cand.citekey || "").replace(/[^A-Za-z0-9_:-]/g, "");
    if (!rawKey) {
      const firstCreator = cand.creators && cand.creators[0];
      const surnameRaw = firstCreator
        ? (firstCreator.lastName || firstCreator.name || "anon")
        : "anon";
      const surname = foldSurnameForMatch(surnameRaw).replace(/[^a-z0-9]/g, "") || "anon";
      const yr = cand.year || "nd";
      const tTokens = tokenizeTitle(cand.title);
      const tWord = (tTokens[0] || "work").replace(/[^a-z0-9]/g, "").slice(0, 18) || "work";
      rawKey = surname + yr + tWord;
    }
    let key = rawKey;
    let suffixIdx = 0;
    while (usedKeys.has(key.toLowerCase())) {
      suffixIdx += 1;
      const alphaSuffix = suffixIdx <= 26 ? String.fromCharCode(96 + suffixIdx) : "_" + suffixIdx;
      key = rawKey + alphaSuffix;
    }
    usedKeys.add(key.toLowerCase());
    return key;
  }

  function escapeBibtexValue(val) {
    return String(val == null ? "" : val)
      .replace(/\\/g, "\\textbackslash{}")
      .replace(/([#$%&_{}])/g, "\\$1")
      .replace(/\s+/g, " ")
      .trim();
  }

  function formatCandidatesBibtex(items, opts) {
    const list = Array.isArray(items) ? items : [];
    const o = opts && typeof opts === "object" ? opts : {};
    const includeAbstracts = o.includeAbstracts !== false;
    const usedKeys = new Set();
    const blocks = [];

    for (let i = 0; i < list.length; i++) {
      const c = coerceExportableCandidate(list[i], o);
      if (!c) continue;
      const bibKey = buildCollisionSafeBibtexKey(c, usedKeys);
      let bibType = "article";
      if (c.itemType === "book") bibType = "book";
      else if (c.itemType === "bookSection") bibType = "incollection";
      else if (c.itemType === "conferencePaper") bibType = "inproceedings";
      else if (c.itemType === "thesis") bibType = "phdthesis";
      else if (c.itemType === "report") bibType = "techreport";
      else if (c.itemType === "preprint" && !c.publicationTitle) bibType = "misc";

      const authorStr = c.creators
        .map((cr) => {
          if (cr.lastName) {
            return cr.firstName ? cr.lastName + ", " + cr.firstName : cr.lastName;
          }
          return cr.name || "";
        })
        .filter(Boolean)
        .join(" and ");

      const fields = [];
      if (authorStr) fields.push("  author = {" + escapeBibtexValue(authorStr) + "}");
      fields.push("  title = {" + escapeBibtexValue(c.title) + "}");
      if (bibType === "incollection" || bibType === "inproceedings") {
        if (c.publicationTitle) fields.push("  booktitle = {" + escapeBibtexValue(c.publicationTitle) + "}");
        if (c.publisher) fields.push("  publisher = {" + escapeBibtexValue(c.publisher) + "}");
      } else if (bibType === "book") {
        if (c.publisher || c.publicationTitle) {
          fields.push("  publisher = {" + escapeBibtexValue(c.publisher || c.publicationTitle) + "}");
        }
      } else if (bibType === "phdthesis") {
        if (c.publisher || c.publicationTitle) {
          fields.push("  school = {" + escapeBibtexValue(c.publisher || c.publicationTitle) + "}");
        }
      } else if (bibType === "techreport") {
        if (c.publisher || c.publicationTitle) {
          fields.push("  institution = {" + escapeBibtexValue(c.publisher || c.publicationTitle) + "}");
        }
      } else if (c.publicationTitle) {
        fields.push("  journal = {" + escapeBibtexValue(c.publicationTitle) + "}");
      }
      if (c.year) fields.push("  year = {" + escapeBibtexValue(c.year) + "}");
      if (c.volume) fields.push("  volume = {" + escapeBibtexValue(c.volume) + "}");
      if (c.issue) fields.push("  number = {" + escapeBibtexValue(c.issue) + "}");
      if (c.pages) fields.push("  pages = {" + escapeBibtexValue(c.pages.replace(/\s*[-–—]+\s*/g, "--")) + "}");
      if (c.isbn) fields.push("  isbn = {" + escapeBibtexValue(c.isbn) + "}");
      if (c.doi) fields.push("  doi = {" + escapeBibtexValue(c.doi) + "}");
      if (c.url) fields.push("  url = {" + c.url + "}");
      if (includeAbstracts && c.abstractText) {
        fields.push("  abstract = {" + escapeBibtexValue(c.abstractText) + "}");
      }

      blocks.push("@" + bibType + "{" + bibKey + ",\n" + fields.join(",\n") + "\n}");
    }

    return blocks.length ? blocks.join("\n\n") + "\n" : "";
  }

  function formatCandidatesRis(items, opts) {
    const list = Array.isArray(items) ? items : [];
    const o = opts && typeof opts === "object" ? opts : {};
    const includeAbstracts = o.includeAbstracts !== false;
    const records = [];

    for (let i = 0; i < list.length; i++) {
      const c = coerceExportableCandidate(list[i], o);
      if (!c) continue;
      let ty = "JOUR";
      if (c.itemType === "book") ty = "BOOK";
      else if (c.itemType === "bookSection") ty = "CHAP";
      else if (c.itemType === "conferencePaper") ty = "CONF";
      else if (c.itemType === "thesis") ty = "THES";
      else if (c.itemType === "report") ty = "RPRT";
      else if (c.itemType === "webpage") ty = "ELEC";

      const lines = ["TY  - " + ty];
      if (c.citekey) lines.push("ID  - " + c.citekey);
      for (let a = 0; a < c.creators.length; a++) {
        const cr = c.creators[a];
        const au = cr.lastName
          ? (cr.firstName ? cr.lastName + ", " + cr.firstName : cr.lastName)
          : (cr.name || "");
        if (au) lines.push("AU  - " + au);
      }
      lines.push("TI  - " + c.title);
      if (c.year) lines.push("PY  - " + c.year);
      if (c.publicationTitle) {
        lines.push(((ty === "CHAP" || ty === "CONF") ? "T2  - " : "JO  - ") + c.publicationTitle);
      }
      if (c.publisher) lines.push("PB  - " + c.publisher);
      if (c.volume) lines.push("VL  - " + c.volume);
      if (c.issue) lines.push("IS  - " + c.issue);
      if (c.pages) {
        const pgParts = c.pages.split(/\s*[-–—]+\s*/);
        if (pgParts[0]) lines.push("SP  - " + pgParts[0]);
        if (pgParts[1]) lines.push("EP  - " + pgParts[1]);
      }
      if (c.isbn) lines.push("SN  - " + c.isbn);
      if (c.doi) lines.push("DO  - " + c.doi);
      if (c.url) lines.push("UR  - " + c.url);
      if (includeAbstracts && c.abstractText) lines.push("AB  - " + c.abstractText);
      lines.push("ER  - ");
      records.push(lines.join("\n"));
    }

    return records.length ? records.join("\n\n") + "\n" : "";
  }

  function formatGivenNameInitialsApa7(givenName) {
    const g = String(givenName || "").trim();
    if (!g) return "";
    const parts = g.split(/\s+/).filter(Boolean);
    const out = [];
    for (let i = 0; i < parts.length; i++) {
      const hyParts = parts[i].split("-");
      const hyInitials = [];
      for (let h = 0; h < hyParts.length; h++) {
        const tok = hyParts[h].replace(/\./g, "").trim();
        const m = /\p{L}/u.exec(tok);
        if (m) hyInitials.push(m[0].toUpperCase() + ".");
      }
      if (hyInitials.length) out.push(hyInitials.join("-"));
    }
    return out.join(" ");
  }

  function formatCreatorsApa7(creators) {
    const list = Array.isArray(creators) ? creators : [];
    const formatted = [];
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!c) continue;
      if (c.lastName) {
        const inits = formatGivenNameInitialsApa7(c.firstName);
        formatted.push(inits ? c.lastName + ", " + inits : c.lastName);
      } else if (c.name) {
        formatted.push(String(c.name).trim());
      }
    }
    if (!formatted.length) return "";
    if (formatted.length === 1) return formatted[0];
    if (formatted.length === 2) return formatted[0] + ", & " + formatted[1];
    if (formatted.length <= 20) {
      return formatted.slice(0, -1).join(", ") + ", & " + formatted[formatted.length - 1];
    }
    return formatted.slice(0, 19).join(", ") + ", ... " + formatted[formatted.length - 1];
  }

  function formatCandidatesApa7(items, opts) {
    const list = Array.isArray(items) ? items : [];
    const o = opts && typeof opts === "object" ? opts : {};
    const refs = [];

    for (let i = 0; i < list.length; i++) {
      const c = coerceExportableCandidate(list[i], o);
      if (!c) continue;
      const authorPart = formatCreatorsApa7(c.creators);
      const yearPart = "(" + (c.year || "n.d.") + ").";
      const titleClean = (o.preserveRawTitle ? c.title : c.apaTitle).replace(/[.]+$/, "");
      const titleTerminator = /[?!]$/.test(titleClean) ? "" : ".";
      const pagesEnDash = c.pages ? c.pages.replace(/\s*[-–—]+\s*/g, "–") : "";
      const segments = [];

      if (authorPart) {
        segments.push((/\.$/.test(authorPart) ? authorPart : authorPart + ".") + " " + yearPart);
      } else {
        segments.push(titleClean + titleTerminator + " " + yearPart);
      }

      if (c.itemType === "book" || c.itemType === "thesis" || c.itemType === "report") {
        if (authorPart) segments.push("*" + titleClean + "*" + titleTerminator);
        const pub = c.publisher || c.publicationTitle;
        if (pub) segments.push(pub.replace(/[.]+$/, "") + ".");
      } else if (c.itemType === "bookSection") {
        if (authorPart) segments.push(titleClean + titleTerminator);
        if (c.publicationTitle) {
          const pp = pagesEnDash ? " (pp. " + pagesEnDash + ")" : "";
          segments.push("In *" + c.publicationTitle.replace(/[.]+$/, "") + "*" + pp + ".");
        }
        if (c.publisher) segments.push(c.publisher.replace(/[.]+$/, "") + ".");
      } else {
        if (authorPart) segments.push(titleClean + titleTerminator);
        if (c.publicationTitle) {
          let venueSeg = "*" + c.publicationTitle.replace(/[.]+$/, "") + "*";
          if (c.volume) {
            venueSeg += ", *" + c.volume + "*" + (c.issue ? "(" + c.issue + ")" : "");
          }
          if (pagesEnDash) {
            venueSeg += ", " + pagesEnDash;
          }
          segments.push(venueSeg + ".");
        } else if (c.publisher) {
          segments.push(c.publisher.replace(/[.]+$/, "") + ".");
        }
      }

      if (c.doi) {
        segments.push("https://doi.org/" + c.doi);
      } else if (c.url) {
        segments.push(c.url);
      }

      refs.push(segments.join(" ").replace(/\s+/g, " ").trim());
    }

    if (o.preserveOrder !== true && refs.length > 1) {
      refs.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
    }
    return refs.length ? refs.join("\n\n") + "\n" : "";
  }

  function formatChaserAuditMD(queue, meta) {
    const list = Array.isArray(queue) ? queue : [];
    const m = meta && typeof meta === "object" ? meta : {};
    const sourceLabel = String(
      m.source || m.sourceTitle || m.fileName || "Document Bibliography"
    ).trim();
    const sourceCk = String(m.sourceCitekey || m.citekey || "").trim().replace(/^@+/, "");
    const stamp = String(m.date || new Date().toISOString().slice(0, 10));

    const owned = [];
    const verifiedNew = [];
    const unmatched = [];
    let missingPdfAmongOwned = 0;

    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e || typeof e !== "object") continue;
      const existing = e.existingItem || (e.verifiedCandidate && e.verifiedCandidate.existingItem) || null;
      const libStatus = e.libraryStatus || buildEntryLibraryStatus(existing);
      const isOwned = Boolean(existing || e.isImported || e.importedKey);
      if (isOwned) {
        if (libStatus && !libStatus.hasPdf) missingPdfAmongOwned += 1;
        owned.push({ entry: e, existing, libStatus });
      } else if (e.verifiedCandidate) {
        verifiedNew.push(e);
      } else {
        unmatched.push(e);
      }
    }

    const total = owned.length + verifiedNew.length + unmatched.length;
    const covPct = total > 0 ? Math.round((owned.length / total) * 100) : 0;
    const lines = [
      "# Bibliography Coverage & Harvester Report",
      "",
      "- **Source:** " + sourceLabel + (sourceCk ? " (`@" + sourceCk + "`)" : ""),
      "- **Date:** " + stamp,
      "- **Coverage:** " + owned.length + "/" + total + " (" + covPct + "%) in Zotero Library",
      "",
      "| Metric | Count |",
      "| :--- | ---: |",
      "| Total Harvested | " + total + " |",
      "| In Library ($0.00) | " + owned.length + " |",
      "| Missing PDFs Among Owned | " + missingPdfAmongOwned + " |",
      "| Verified New | " + verifiedNew.length + " |",
      "| Unmatched | " + unmatched.length + " |",
      "",
    ];

    if (!total) {
      lines.push("_No bibliography references harvested._");
      return lines.join("\n") + "\n";
    }

    if (verifiedNew.length > 0) {
      lines.push("## Verified New (" + verifiedNew.length + ")");
      lines.push("");
      for (let i = 0; i < verifiedNew.length; i++) {
        const e = verifiedNew[i];
        const vc = e.verifiedCandidate || {};
        const title = String(vc.proposedApaTitle || vc.title || e.titleQuery || "Untitled work").trim();
        const metaBadges = [];
        if (vc.authorsLabel || e.firstAuthor) metaBadges.push(vc.authorsLabel || e.firstAuthor);
        if (vc.year || e.year) metaBadges.push("(" + (vc.year || e.year) + ")");
        if (vc.publicationTitle || vc.publisher) metaBadges.push("*" + (vc.publicationTitle || vc.publisher) + "*");
        if (Number(e.inTextCount) > 0) metaBadges.push("Cited " + e.inTextCount + "× in text");
        metaBadges.push(vc.oaPdfUrl ? "[OA PDF](" + vc.oaPdfUrl + ")" : "No OA PDF");
        const doi = normalizeDoi(vc.doi || e.doi);
        if (doi) metaBadges.push("[DOI](https://doi.org/" + doi + ")");
        lines.push("- [ ] **" + title + "**" + (metaBadges.length ? " — " + metaBadges.join(" · ") : ""));
      }
      lines.push("");
    }

    if (owned.length > 0) {
      lines.push("## In Library ($0.00) (" + owned.length + ")");
      lines.push("");
      for (let i = 0; i < owned.length; i++) {
        const rec = owned[i];
        const e = rec.entry;
        const ex = rec.existing || {};
        const st = rec.libStatus;
        const vc = e.verifiedCandidate || null;
        const title = String(
          ex.title || (vc && (vc.proposedApaTitle || vc.title)) || e.titleQuery || e.cleaned || "Owned item"
        ).trim();
        const ck = String((st && st.citekey) || ex.citekey || e.citekey || "").replace(/^@+/, "");
        const badges = [];
        if (ck) badges.push("`@" + ck + "`");
        if (st) {
          badges.push(st.hasPdf ? "PDF attached" : "Missing PDF");
          if (st.hasLitNote) badges.push("Lit Note");
          if (st.readingTier) badges.push(st.readingTier);
        }
        if (Number(e.inTextCount) > 0) badges.push("Cited " + e.inTextCount + "× in text");
        const doi = normalizeDoi(ex.doi || (vc && vc.doi) || e.doi);
        if (doi) badges.push("[DOI](https://doi.org/" + doi + ")");
        lines.push("- [x] **" + title + "**" + (badges.length ? " — " + badges.join(" · ") : ""));
      }
      lines.push("");
    }

    if (unmatched.length > 0) {
      lines.push("## Unmatched (" + unmatched.length + ")");
      lines.push("");
      for (let i = 0; i < unmatched.length; i++) {
        const e = unmatched[i];
        const fb = buildFallbackCandidateFromParsedEntry(e);
        const badges = [];
        if (fb.authorsLabel) badges.push(fb.authorsLabel);
        if (fb.year) badges.push("(" + fb.year + ")");
        if (fb.publicationTitle || fb.publisher) badges.push(fb.publicationTitle || fb.publisher);
        if (Number(e.inTextCount) > 0) badges.push("Cited " + e.inTextCount + "× in text");
        if (fb.doi) badges.push("[DOI](https://doi.org/" + fb.doi + ")");
        else if (fb.isbn) badges.push("ISBN " + fb.isbn);
        lines.push("- [ ] **" + fb.title + "**" + (badges.length ? " — " + badges.join(" · ") : ""));
      }
      lines.push("");
    }

    return lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
  }

  // ── UV Skim — $0.00 Offline Fluorescent Letter-Only Abstract Inspection ──

  const UV_SKIM_STOPWORDS = new Set([
    "a", "an", "and", "are", "as", "at", "be", "been", "being", "between", "both", "but", "by",
    "can", "could", "did", "do", "does", "done", "during", "each", "either", "et", "al", "for",
    "from", "further", "had", "has", "have", "having", "how", "however", "if", "in", "into",
    "is", "it", "its", "may", "might", "more", "most", "much", "must", "new", "no", "nor", "not",
    "now", "of", "off", "on", "once", "only", "or", "other", "our", "out", "over", "own", "per",
    "same", "should", "so", "some", "such", "than", "that", "the", "their", "them", "then",
    "there", "these", "they", "this", "those", "through", "to", "too", "toward", "towards",
    "under", "until", "up", "upon", "use", "used", "uses", "using", "very", "via", "was", "we",
    "were", "what", "when", "where", "whether", "which", "while", "who", "whom", "why", "will",
    "with", "within", "without", "would", "paper", "papers", "article", "articles", "study",
    "studies", "research", "analysis", "approach", "approaches", "based", "among", "across",
  ]);

  const UV_IMRAD_HEADER_RE = /(?:^|([.!?]\s+))(Background and [Oo]bjectives?|Materials and [Mm]ethods|Patients and [Mm]ethods|Background|Objectives?|Purpose|Aims?|Methodology|Methods|Participants|Design|Setting|Measurements|Results|Findings|Discussion|Conclusions?|Limitations|Implications|Significance)(?::\s*|\s+(?=[A-Z0-9]))/g;

  const UV_METHODS_PATTERNS = [
    /\b[Nn]\s*=\s*\d[\d,]*(?:\.\d+)?\b/g,
    /\b\d+\s*\/\s*\d+\b/g,
    /\b(?:95|90|99)%\s*(?:CI|confidence intervals?)\b/gi,
    /\b[Pp]\s*[<=>≤≥]\s*0?\.\d+\b/g,
    /\b\d[\d,]*\s+(?:participants|patients|respondents|interviews|studies|trials|articles|records|cohorts|cases|subjects|clinicians|students)\b/gi,
    /\b(?:One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|Eleven|Twelve)\s+(?:studies|trials|cohorts|participants|cases)\b/g,
    /\b(?:meta-analys[ie]s|systematic reviews?|scoping reviews?|umbrella reviews?|randomized controlled trials?|randomised controlled trials?|RCTs?|prospective|retrospective|cross-sectional|longitudinal|cohort|case-control|double-blind|placebo-controlled|multicentre|multicenter|qualitative|quantitative|mixed-methods|mixed methods|phenomenolog\w*|ethnograph\w*|grounded theory|thematic analysis|content analysis|semi-structured interviews?|in-depth interviews?|focus groups?|case stud(?:y|ies)|sensitivity|specificity|pooled sensitivity|pooled specificity|odds ratios?|hazard ratios?|risk ratios?|effect sizes?|Cohen'?s d|Cronbach'?s alpha|HSROC|AUC|AUROC|QUADAS-2|PRISMA|CONSORT|STROBE|STARD(?:-AI)?|CLAIM|GRADE|RoB\s*2)\b/gi,
  ];

  function escapeUvRegex(str) {
    return String(str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function buildUvWordPattern(word) {
    const clean = String(word || "").trim();
    if (!clean) return "";
    const low = clean.toLowerCase();
    if (low.length <= 3) {
      return escapeUvRegex(clean);
    }
    if (low === "safety" || low === "safe") {
      return "safe(?:ty|r|st|ly)?";
    }
    if (low === "bias" || low === "biases" || low === "biased") {
      return "bias(?:es|ed|ing)?";
    }
    if (low.length >= 6) {
      if (/(?:ational|ition|ation|sion)$/.test(low)) {
        const stem = clean.replace(/(?:al|s|ed|ing)$/i, "");
        if (stem.length >= 5) return escapeUvRegex(stem) + "[A-Za-z]{0,6}";
      }
      if (/(?:ability|ibility|able|ible)$/.test(low)) {
        const stem = clean.replace(/(?:ability|ibility|able|ible)$/i, "");
        if (stem.length >= 5) return escapeUvRegex(stem) + "[A-Za-z]{0,8}";
      }
      if (/(?:ment|ness|ance|ence|ical|ity|ism|ist)$/.test(low)) {
        const stem = clean.replace(/(?:s|al|ly)$/i, "");
        if (stem.length >= 5) return escapeUvRegex(stem) + "[A-Za-z]{0,5}";
      }
    }
    if (low.length >= 4) {
      const singular = clean.replace(/(?:ies)$/i, "y").replace(/s$/i, "");
      if (singular.length >= 4 && !/ss$/i.test(clean)) {
        if (/y$/i.test(singular)) {
          return escapeUvRegex(singular.slice(0, -1)) + "(?:y|ies|ied)";
        }
        return escapeUvRegex(singular) + "(?:s|es|ed|ing|al|ly)?";
      }
    }
    return escapeUvRegex(clean);
  }

  function buildUvTermRegex(rawLabel) {
    const clean = String(rawLabel || "")
      .replace(/\s+/g, " ")
      .trim();
    if (!clean || clean.length < 2) return null;
    const words = clean.split(/\s+/).filter(Boolean);
    if (!words.length) return null;
    const wordPatterns = words.map(buildUvWordPattern).filter(Boolean);
    if (!wordPatterns.length) return null;
    const inner = wordPatterns.join("[\\s\\-–—]+");
    const startsWord = /^[A-Za-z0-9]/.test(clean);
    const endsWord = /[A-Za-z0-9]$/.test(clean);
    const prefix = startsWord ? "\\b" : "";
    const suffix = endsWord ? "\\b" : "";
    try {
      return new RegExp(prefix + inner + suffix, "gi");
    } catch (_err) {
      return null;
    }
  }

  function tokenizeUvCandidatePhrases(rawInput, maxTerms) {
    const limit = typeof maxTerms === "number" && maxTerms > 0 ? maxTerms : 8;
    const text = String(rawInput || "")
      .replace(/[""]/g, '"')
      .trim();
    if (!text) return [];
    const out = [];
    const seen = new Set();
    const pushTerm = (phrase) => {
      if (out.length >= limit) return;
      const cleaned = String(phrase || "")
        .replace(/^[^A-Za-z0-9+#]+|[^A-Za-z0-9+#%-]+$/g, "")
        .replace(/\s+/g, " ")
        .trim();
      if (!cleaned || cleaned.length < 2) return;
      const words = cleaned.split(/\s+/);
      const nonStop = words.filter((w) => !UV_SKIM_STOPWORDS.has(w.toLowerCase()) && w.length >= 2);
      if (!nonStop.length) return;
      if (words.length === 1 && words[0].length < 3 && !/^[A-Z0-9]{2,}$/.test(words[0])) return;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      out.push(cleaned);
    };

    // 1. Explicit quoted phrases
    let rest = text.replace(/"([^"]{2,60})"/g, (_m, inner) => {
      pushTerm(inner);
      return " , ";
    });

    // 2. Clause splits on commas, ampersands, bullets, slashes, pipes, boolean operators, or colons
    const clauses = rest
      .split(/\s*(?:[,;&|•·/]|—|–|\b(?:AND|OR|NOT)\b)\s*/i)
      .map((c) => c.trim())
      .filter(Boolean);

    for (let ci = 0; ci < clauses.length && out.length < limit; ci++) {
      const clause = clauses[ci].replace(/^[()[\]]+|[()[\]]+$/g, "").trim();
      if (!clause) continue;
      const words = clause.split(/\s+/).filter(Boolean);
      if (words.length <= 3) {
        pushTerm(clause);
      } else {
        // Longer title or natural-language query: keep hyphenated compounds & informative words
        for (let wi = 0; wi < words.length && out.length < limit; wi++) {
          const tok = words[wi].replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9-]+$/g, "");
          if (!tok) continue;
          if (!UV_SKIM_STOPWORDS.has(tok.toLowerCase()) && (tok.length >= 4 || /^[A-Z0-9]{2,}$/.test(tok))) {
            pushTerm(tok);
          }
        }
      }
    }
    return out;
  }

  function extractUvSkimTerms(ctx) {
    const c = ctx && typeof ctx === "object" ? ctx : {};
    const dismissedSet = new Set(
      Array.isArray(c.dismissedAutoIds)
        ? c.dismissedAutoIds.map((x) => String(x || "").toLowerCase())
        : c.dismissedAutoIds instanceof Set
        ? Array.from(c.dismissedAutoIds).map((x) => String(x || "").toLowerCase())
        : []
    );
    const mutedSet = new Set(
      Array.isArray(c.mutedTermIds)
        ? c.mutedTermIds.map((x) => String(x || "").toLowerCase())
        : c.mutedTermIds instanceof Set
        ? Array.from(c.mutedTermIds).map((x) => String(x || "").toLowerCase())
        : []
    );
    const editsObj =
      c.termEdits instanceof Map
        ? Object.fromEntries(c.termEdits.entries())
        : c.termEdits && typeof c.termEdits === "object"
        ? c.termEdits
        : {};

    const terms = [];
    const seenLabels = new Set();
    let dismissedCount = 0;

    const registerTerm = (rawLabel, channel, isCustom, baseIdPrefix) => {
      const baseClean = String(rawLabel || "").replace(/\s+/g, " ").trim();
      if (!baseClean) return;
      const baseId = (baseIdPrefix || channel) + ":" + baseClean.toLowerCase();
      if (!isCustom && dismissedSet.has(baseId)) {
        dismissedCount++;
        return;
      }
      const editedLabel =
        editsObj[baseId] !== undefined ? String(editsObj[baseId] || "").replace(/\s+/g, " ").trim() : baseClean;
      if (!editedLabel) return;
      const normKey = editedLabel.toLowerCase();
      if (seenLabels.has(normKey)) return;
      seenLabels.add(normKey);
      terms.push({
        id: baseId,
        label: editedLabel,
        originalLabel: baseClean,
        normalized: normKey,
        channel: channel === "study" ? "study" : "query",
        isCustom: Boolean(isCustom),
        isEdited: editedLabel !== baseClean,
        muted: mutedSet.has(baseId) || mutedSet.has(normKey),
      });
    };

    // 1. Custom user-entered skim terms (always priority 1 in query channel)
    const customList = Array.isArray(c.customTerms) ? c.customTerms : [];
    for (let i = 0; i < customList.length; i++) {
      const entry = customList[i];
      const lbl = typeof entry === "string" ? entry : (entry && entry.label) || "";
      const ch = (entry && entry.channel === "study") ? "study" : "query";
      registerTerm(lbl, ch, true, "custom");
    }

    // 2. Active query, Study Seed label, Snowball anchor title, and live local filter
    const querySources = [c.seedLabel, c.queryText, c.localFilter, c.snowballTitle].filter(Boolean);
    for (let qi = 0; qi < querySources.length; qi++) {
      const extracted = tokenizeUvCandidatePhrases(querySources[qi], 8);
      for (let ti = 0; ti < extracted.length; ti++) {
        if (terms.filter((t) => !t.isCustom && t.channel === "query").length >= 8) break;
        registerTerm(extracted[ti], "query", false, "query");
      }
    }

    // 3. Active Research Study objectives & keywords (UV Violet channel)
    const studyRawChunks = [];
    if (Array.isArray(c.studyKeywords)) {
      for (let ki = 0; ki < c.studyKeywords.length; ki++) {
        if (c.studyKeywords[ki]) studyRawChunks.push(String(c.studyKeywords[ki]));
      }
    } else if (typeof c.studyKeywords === "string" && c.studyKeywords.trim()) {
      studyRawChunks.push(c.studyKeywords);
    }
    if (Array.isArray(c.studyObjectives)) {
      for (let oi = 0; oi < c.studyObjectives.length; oi++) {
        const obj = c.studyObjectives[oi];
        if (!obj) continue;
        if (typeof obj === "string") {
          studyRawChunks.push(obj);
          continue;
        }
        if (obj.armed === false || obj.enabled === false) continue;
        if (Array.isArray(obj.keywords) && obj.keywords.length) {
          studyRawChunks.push(obj.keywords.join(", "));
        }
        if (obj.shortLabel || obj.label || obj.title || obj.name) {
          studyRawChunks.push(String(obj.shortLabel || obj.label || obj.title || obj.name));
        }
      }
    }
    for (let si = 0; si < studyRawChunks.length; si++) {
      const sTerms = tokenizeUvCandidatePhrases(studyRawChunks[si], 6);
      for (let ti = 0; ti < sTerms.length; ti++) {
        if (terms.filter((t) => t.channel === "study").length >= 6) break;
        registerTerm(sTerms[ti], "study", false, "study");
      }
    }

    return {
      terms,
      hasDismissedAutoTerms: dismissedCount > 0,
      dismissedCount,
    };
  }

  function segmentAbstractForUvSkim(abstractText, opts) {
    const text = String(abstractText || "");
    const o = opts && typeof opts === "object" ? opts : {};
    const uvEnabled = o.uvEnabled !== false;
    const channels = Object.assign({ query: true, study: true, methods: true }, o.channels || {});
    const terms = Array.isArray(o.terms) ? o.terms : [];

    const termCounts = {};
    const compiledTerms = [];
    for (let i = 0; i < terms.length; i++) {
      const t = terms[i];
      if (!t || !t.label) continue;
      termCounts[t.id] = 0;
      const rx = buildUvTermRegex(t.label);
      if (!rx) continue;
      compiledTerms.push({ term: t, rx });
    }

    if (!text) {
      return {
        uvEnabled,
        segments: [],
        termCounts,
        channelCounts: { query: 0, study: 0, methods: 0 },
        totalHits: 0,
      };
    }

    // Count per-term hits independently so muted chips & UV-OFF tray still display accurate counts
    for (let ci = 0; ci < compiledTerms.length; ci++) {
      const ct = compiledTerms[ci];
      ct.rx.lastIndex = 0;
      let m;
      let count = 0;
      while ((m = ct.rx.exec(text)) !== null) {
        count++;
        if (m[0].length === 0) ct.rx.lastIndex++;
      }
      termCounts[ct.term.id] = count;
    }

    // Collect candidate spans across active channels for non-overlapping segmentation
    const candidates = [];

    // 1. IMRaD inline structural headers (priority 0)
    UV_IMRAD_HEADER_RE.lastIndex = 0;
    let im;
    let imradMethodCount = 0;
    while ((im = UV_IMRAD_HEADER_RE.exec(text)) !== null) {
      const leadPunct = im[1] || "";
      const hdrWord = im[2] || "";
      const start = im.index + leadPunct.length;
      const end = start + hdrWord.length;
      imradMethodCount++;
      if (uvEnabled && channels.methods) {
        candidates.push({
          start,
          end,
          priority: 0,
          len: end - start,
          kind: "imrad",
          termId: "",
        });
      }
      if (im[0].length === 0) UV_IMRAD_HEADER_RE.lastIndex++;
    }

    // 2. Query & Study concept terms (multi-word phrases outrank single words via length)
    for (let ci = 0; ci < compiledTerms.length; ci++) {
      const ct = compiledTerms[ci];
      const t = ct.term;
      const ch = t.channel === "study" ? "study" : "query";
      if (!uvEnabled || t.muted || !channels[ch]) continue;
      ct.rx.lastIndex = 0;
      let m;
      while ((m = ct.rx.exec(text)) !== null) {
        const start = m.index;
        const end = start + m[0].length;
        if (end > start) {
          candidates.push({
            start,
            end,
            priority: ch === "query" ? 1 : 2,
            len: end - start,
            kind: ch,
            termId: t.id,
          });
        }
        if (m[0].length === 0) ct.rx.lastIndex++;
      }
    }

    // 3. Methods, N=, & statistical cues
    let rawMethodsHits = 0;
    for (let pi = 0; pi < UV_METHODS_PATTERNS.length; pi++) {
      const prx = new RegExp(UV_METHODS_PATTERNS[pi].source, UV_METHODS_PATTERNS[pi].flags);
      let mm;
      while ((mm = prx.exec(text)) !== null) {
        const start = mm.index;
        const end = start + mm[0].length;
        if (end > start) {
          rawMethodsHits++;
          if (uvEnabled && channels.methods) {
            candidates.push({
              start,
              end,
              priority: 3,
              len: end - start,
              kind: "methods",
              termId: "",
            });
          }
        }
        if (mm[0].length === 0) prx.lastIndex++;
      }
    }

    const queryChannelTotal = terms
      .filter((t) => t && t.channel !== "study" && !t.muted)
      .reduce((sum, t) => sum + (termCounts[t.id] || 0), 0);
    const studyChannelTotal = terms
      .filter((t) => t && t.channel === "study" && !t.muted)
      .reduce((sum, t) => sum + (termCounts[t.id] || 0), 0);
    const channelCounts = {
      query: queryChannelTotal,
      study: studyChannelTotal,
      methods: rawMethodsHits + imradMethodCount,
    };

    if (!uvEnabled || !candidates.length) {
      return {
        uvEnabled,
        segments: [{ text, kind: "plain" }],
        termCounts,
        channelCounts,
        totalHits: channelCounts.query + channelCounts.study + channelCounts.methods,
      };
    }

    // Resolve overlaps greedily: priority 0 (IMRaD) first, then longest phrase, then earlier start, then priority
    const ranked = candidates.slice().sort((a, b) => {
      if ((a.priority === 0) !== (b.priority === 0)) return a.priority === 0 ? -1 : 1;
      if (b.len !== a.len) return b.len - a.len;
      if (a.priority !== b.priority) return a.priority - b.priority;
      return a.start - b.start;
    });

    const accepted = [];
    for (let ri = 0; ri < ranked.length; ri++) {
      const cand = ranked[ri];
      let overlaps = false;
      for (let ai = 0; ai < accepted.length; ai++) {
        const ex = accepted[ai];
        if (cand.start < ex.end && cand.end > ex.start) {
          overlaps = true;
          break;
        }
      }
      if (!overlaps) accepted.push(cand);
    }
    accepted.sort((a, b) => a.start - b.start);

    const segments = [];
    let cursor = 0;
    for (let ai = 0; ai < accepted.length; ai++) {
      const sp = accepted[ai];
      if (sp.start > cursor) {
        segments.push({ text: text.slice(cursor, sp.start), kind: "plain" });
      }
      const seg = {
        text: text.slice(sp.start, sp.end),
        kind: sp.kind,
      };
      if (sp.termId) seg.termId = sp.termId;
      segments.push(seg);
      cursor = sp.end;
    }
    if (cursor < text.length) {
      segments.push({ text: text.slice(cursor), kind: "plain" });
    }

    return {
      uvEnabled: true,
      segments,
      termCounts,
      channelCounts,
      totalHits: accepted.length,
    };
  }

  // ── Deep-Search / Snowball / Harvester Session Persistence, Ledger, Follow-Up Queue & Reports ───

  const SENTINEL_SESSION_SCHEMA = "aporia-sentinel-session-v1";

  const FOLLOWUP_REASON_SPECS = [
    { id: "needs-pdf", label: "Needs PDF (Library Proxy)", shortLabel: "Needs PDF", icon: "🔒" },
    { id: "book-ill", label: "Book / ILL Lookup", shortLabel: "Book / ILL", icon: "📕" },
    { id: "verify-source", label: "Verify Citation", shortLabel: "Verify", icon: "🔎" },
    { id: "skim-later", label: "Skim Later", shortLabel: "Skim Later", icon: "⏳" },
  ];

  const SKIP_REASON_SPECS = [
    { id: "out-of-scope", label: "Out of Scope" },
    { id: "wrong-method", label: "Wrong Method / Sample" },
    { id: "superseded", label: "Duplicate / Superseded" },
    { id: "already-screened", label: "Already Screened" },
  ];

  function getFollowUpReasonSpec(reasonId) {
    const k = String(reasonId || "").trim().toLowerCase();
    for (let i = 0; i < FOLLOWUP_REASON_SPECS.length; i++) {
      if (FOLLOWUP_REASON_SPECS[i].id === k) return FOLLOWUP_REASON_SPECS[i];
    }
    return FOLLOWUP_REASON_SPECS[0];
  }

  function getSkipReasonSpec(reasonId) {
    const k = String(reasonId || "").trim().toLowerCase();
    for (let i = 0; i < SKIP_REASON_SPECS.length; i++) {
      if (SKIP_REASON_SPECS[i].id === k) return SKIP_REASON_SPECS[i];
    }
    return SKIP_REASON_SPECS[0];
  }

  function extractAllWorkTrackingKeys(rawItem) {
    if (!rawItem || typeof rawItem !== "object") return [];
    const cand = rawItem.verifiedCandidate && typeof rawItem.verifiedCandidate === "object"
      ? rawItem.verifiedCandidate
      : null;
    const ex = (cand && cand.existingItem) || rawItem.existingItem || null;
    const keys = [];
    const pushK = (k) => {
      if (k && keys.indexOf(k) === -1) keys.push(k);
    };
    const doi = normalizeDoi((cand && cand.doi) || rawItem.doi || (ex && ex.doi) || "");
    if (doi) pushK("doi:" + doi);
    const oaId = normalizeOpenAlexWorkId((cand && cand.openAlexId) || rawItem.openAlexId || "");
    if (oaId) pushK("oa:" + oaId.toUpperCase());
    const axRaw = String((cand && cand.arxivId) || rawItem.arxivId || "").replace(/v\d+$/i, "").trim().toLowerCase();
    if (axRaw) pushK("ax:" + axRaw);
    const ck = String(rawItem.citekey || (ex && ex.citekey) || "").replace(/^@+/, "").trim().toLowerCase();
    if (ck) pushK("ck:" + ck);
    const title = String(
      (cand && (cand.title || cand.proposedApaTitle)) ||
      rawItem.title ||
      rawItem.titleQuery ||
      (ex && ex.title) ||
      rawItem.cleaned ||
      ""
    ).trim();
    const yr = String((cand && cand.year) || rawItem.year || (ex && ex.year) || "").trim();
    const normT = normalizeTitleKey(title).slice(0, 76);
    if (normT && normT.length >= 6) {
      pushK("ty:" + normT + "|" + yr);
      if (yr) pushK("t:" + normT);
    }
    if (!keys.length && rawItem.uid) pushK("uid:" + String(rawItem.uid));
    if (!keys.length && rawItem.id) pushK("id:" + String(rawItem.id));
    return keys;
  }

  function computeWorkTrackingKey(rawItem) {
    const keys = extractAllWorkTrackingKeys(rawItem);
    return keys[0] || "";
  }

  function buildInstitutionalProxyUrl(targetUrl, proxyPrefix) {
    if (typeof targetUrl !== "string" || typeof proxyPrefix !== "string") return "";
    if (/[\x00-\x1F\x7F]/.test(targetUrl) || /[\x00-\x1F\x7F]/.test(proxyPrefix)) return "";
    const cleanTarget = safeHttpUrl(targetUrl);
    const rawPrefix = proxyPrefix.trim();
    if (!cleanTarget || !rawPrefix) return "";

    const staticWithoutPlaceholders = rawPrefix.replace(/\{(?:url|raw_url|doi)\}/g, "");
    if (/[(){}"'<>\\\s]/.test(staticWithoutPlaceholders)) return "";
    const probePrefixUrl = rawPrefix.replace(/\{(?:url|raw_url|doi)\}/g, "probe");
    if (!safeHttpUrl(probePrefixUrl)) return "";

    const pHostMatch = /^https?:\/\/([^/?#:]+)/i.exec(probePrefixUrl);
    const tHostMatch = /^https?:\/\/([^/?#:]+)/i.exec(cleanTarget);
    const proxyHost = pHostMatch ? pHostMatch[1].toLowerCase() : "";
    const targetHost = tHostMatch ? tHostMatch[1].toLowerCase() : "";
    if (proxyHost && targetHost && (targetHost === proxyHost || targetHost.endsWith("." + proxyHost))) {
      return cleanTarget;
    }
    const staticBase = rawPrefix.split("{")[0].replace(/\/+$/, "");
    if (staticBase.length > 10 && cleanTarget.toLowerCase().indexOf(staticBase.toLowerCase()) === 0) {
      return cleanTarget;
    }

    const doiMatch = /^https?:\/\/(?:dx\.)?doi\.org\/(.+)$/i.exec(cleanTarget);
    let bareDoi = "";
    if (doiMatch) {
      try {
        bareDoi = normalizeDoi(decodeURIComponent(doiMatch[1]));
      } catch (_e) {
        bareDoi = normalizeDoi(doiMatch[1]);
      }
    }
    if (rawPrefix.indexOf("{doi}") !== -1) {
      if (!bareDoi) return "";
      return safeHttpUrl(rawPrefix.replace(/\{doi\}/g, encodeURIComponent(bareDoi)));
    }
    if (rawPrefix.indexOf("{url}") !== -1) {
      return safeHttpUrl(rawPrefix.replace(/\{url\}/g, encodeURIComponent(cleanTarget)));
    }
    if (rawPrefix.indexOf("{raw_url}") !== -1) {
      return safeHttpUrl(rawPrefix.replace(/\{raw_url\}/g, cleanTarget));
    }
    if (/[=?&]$/.test(rawPrefix)) {
      return safeHttpUrl(rawPrefix + encodeURIComponent(cleanTarget));
    }
    return safeHttpUrl(rawPrefix.replace(/\/+$/, "") + "/login?url=" + encodeURIComponent(cleanTarget));
  }

  function extractNormalizedWorkFields(rawItem) {
    const src = rawItem && typeof rawItem === "object" ? rawItem : {};
    const cand = src.verifiedCandidate && typeof src.verifiedCandidate === "object" ? src.verifiedCandidate : null;
    const ex = (cand && cand.existingItem) || src.existingItem || null;
    const title = String(
      (cand && (cand.proposedApaTitle || cand.title)) ||
      src.proposedApaTitle ||
      src.title ||
      (ex && ex.title) ||
      src.titleQuery ||
      src.cleaned ||
      "Untitled reference"
    ).trim();
    const authorsLabel = String(
      (cand && (cand.authorsLabel || cand.authorsText)) ||
      src.authorsLabel ||
      src.authorsText ||
      (ex && ex.creators) ||
      src.firstAuthor ||
      ""
    ).trim();
    const firstAuthor = String(
      src.firstAuthor ||
      (authorsLabel ? authorsLabel.split(/[,&]/)[0].trim().split(/\s+/).pop() : "") ||
      ""
    ).trim();
    const year = String((cand && cand.year) || src.year || (ex && ex.year) || "").trim();
    const venue = String(
      (cand && (cand.publicationTitle || cand.venue || cand.publisher)) ||
      src.publicationTitle ||
      src.venue ||
      src.publisher ||
      (ex && (ex.publicationTitle || ex.venue || ex.publisher)) ||
      ""
    ).trim();
    const volume = String((cand && cand.volume) || src.volume || "").trim();
    const issue = String((cand && cand.issue) || src.issue || "").trim();
    const pages = String((cand && cand.pages) || src.pages || "").trim();
    const doi = normalizeDoi((cand && cand.doi) || src.doi || (ex && ex.doi) || "");
    const isbn = String((cand && cand.isbn) || src.isbn || "").trim();
    const arxivId = String((cand && cand.arxivId) || src.arxivId || "").trim();
    const openAlexId = normalizeOpenAlexWorkId((cand && cand.openAlexId) || src.openAlexId || "");
    const oaPdfUrl = safeHttpUrl((cand && cand.oaPdfUrl) || src.oaPdfUrl || "");
    const url = safeHttpUrl(
      oaPdfUrl ||
      (cand && (cand.oaLandingUrl || cand.url)) ||
      src.oaLandingUrl ||
      src.url ||
      (doi ? "https://doi.org/" + doi : "")
    );
    const itemType = String((cand && cand.itemType) || src.itemType || (ex && ex.itemType) || "journalArticle").trim();
    const citekey = String(src.citekey || (ex && ex.citekey) || "").replace(/^@+/, "").trim();
    const peerReviewStatus = String((cand && cand.peerReviewStatus) || src.peerReviewStatus || "").trim();
    return {
      trackingKey: computeWorkTrackingKey(src),
      allKeys: extractAllWorkTrackingKeys(src),
      title,
      authorsLabel,
      firstAuthor,
      year,
      venue,
      volume,
      issue,
      pages,
      doi,
      isbn,
      arxivId,
      openAlexId,
      oaPdfUrl,
      url,
      itemType,
      citekey,
      peerReviewStatus,
    };
  }

  function buildExternalRetrievalLinks(rawItem, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const f = extractNormalizedWorkFields(rawItem);
    const doiUrl = f.doi ? "https://doi.org/" + encodeDoiPath(f.doi) : "";
    const publisherUrl = doiUrl || f.url || "";
    const proxyUrl = publisherUrl ? buildInstitutionalProxyUrl(publisherUrl, o.proxyPrefix || "") : "";
    const scholarQuery = f.doi || [f.title, f.firstAuthor, f.year].filter(Boolean).join(" ").trim();
    const scholarUrl = scholarQuery
      ? "https://scholar.google.com/scholar?q=" + encodeURIComponent(scholarQuery)
      : "";
    const worldCatQuery = f.isbn || [f.title, f.firstAuthor, f.venue].filter(Boolean).join(" ").trim();
    const worldCatUrl = worldCatQuery
      ? "https://search.worldcat.org/search?q=" + encodeURIComponent(worldCatQuery)
      : "";
    const openAlexSearchQuery = sanitizeSearchQueryText(f.title);
    const volIssuePages = [
      f.volume ? ("Vol. " + f.volume + (f.issue ? "(" + f.issue + ")" : "")) : "",
      f.pages ? ("pp. " + f.pages) : "",
    ].filter(Boolean).join(", ");
    const illLines = [
      "Title: " + f.title,
      f.authorsLabel ? ("Author(s): " + f.authorsLabel) : "",
      f.year ? ("Year: " + f.year) : "",
      f.venue ? ("Journal / Book: " + f.venue) : "",
      volIssuePages ? ("Volume / Issue / Pages: " + volIssuePages) : "",
      f.doi ? ("DOI: https://doi.org/" + f.doi) : "",
      f.isbn ? ("ISBN: " + f.isbn) : "",
      rawItem && rawItem.memo ? ("Researcher Note: " + String(rawItem.memo).trim()) : "",
    ].filter(Boolean);
    return {
      doiUrl,
      publisherUrl,
      proxyUrl,
      scholarUrl,
      worldCatUrl,
      openAlexSearchQuery,
      illRequestText: illLines.join("\n"),
    };
  }

  function inferDefaultFollowUpReason(fields) {
    const f = fields || {};
    const lowType = String(f.itemType || "").toLowerCase();
    if (lowType === "book" || lowType === "booksection" || lowType === "book-chapter" || Boolean(f.isbn)) {
      return "book-ill";
    }
    if (!f.doi && !f.openAlexId && !f.arxivId) {
      return "verify-source";
    }
    if (!f.oaPdfUrl) {
      return "needs-pdf";
    }
    return "skim-later";
  }

  function findFollowUpQueueIndex(queue, rawItem) {
    const list = Array.isArray(queue) ? queue : [];
    if (!list.length || !rawItem) return -1;
    if (typeof rawItem === "string") {
      return list.findIndex((q) => q && (q.queueId === rawItem || q.trackingKey === rawItem));
    }
    const probeKeys = new Set(extractAllWorkTrackingKeys(rawItem));
    if (rawItem.queueId) probeKeys.add(String(rawItem.queueId));
    if (rawItem.trackingKey) probeKeys.add(String(rawItem.trackingKey));
    if (!probeKeys.size) return -1;
    for (let i = 0; i < list.length; i++) {
      const q = list[i];
      if (!q) continue;
      if (q.queueId && probeKeys.has(q.queueId)) return i;
      if (q.trackingKey && probeKeys.has(q.trackingKey)) return i;
      const qKeys = Array.isArray(q.allKeys) ? q.allKeys : extractAllWorkTrackingKeys(q);
      for (let k = 0; k < qKeys.length; k++) {
        if (probeKeys.has(qKeys[k])) return i;
      }
    }
    return -1;
  }

  function findFollowUpQueueEntry(queue, rawItem) {
    const idx = findFollowUpQueueIndex(queue, rawItem);
    return idx >= 0 ? queue[idx] : null;
  }

  function upsertFollowUpQueueItem(queue, rawItem, opts) {
    const list = Array.isArray(queue) ? queue.slice() : [];
    const o = opts && typeof opts === "object" ? opts : {};
    const f = extractNormalizedWorkFields(rawItem);
    if (!f.trackingKey && !f.title) return { queue: list, entry: null, added: false };
    const nowIso = o.nowISO || new Date().toISOString();
    const idx = findFollowUpQueueIndex(list, rawItem);
    const reason = o.reason ? getFollowUpReasonSpec(o.reason).id : inferDefaultFollowUpReason(f);
    if (idx >= 0) {
      const prev = list[idx];
      const updated = Object.assign({}, prev, {
        title: f.title || prev.title,
        authorsLabel: f.authorsLabel || prev.authorsLabel,
        firstAuthor: f.firstAuthor || prev.firstAuthor,
        year: f.year || prev.year,
        venue: f.venue || prev.venue,
        volume: f.volume || prev.volume,
        issue: f.issue || prev.issue,
        pages: f.pages || prev.pages,
        doi: f.doi || prev.doi,
        isbn: f.isbn || prev.isbn,
        arxivId: f.arxivId || prev.arxivId,
        openAlexId: f.openAlexId || prev.openAlexId,
        url: f.url || prev.url,
        oaPdfUrl: f.oaPdfUrl || prev.oaPdfUrl,
        itemType: f.itemType || prev.itemType,
        citekey: o.citekey || f.citekey || prev.citekey || "",
        itemKey: o.itemKey || prev.itemKey || "",
        vaultMdPath: o.vaultMdPath || prev.vaultMdPath || "",
        reason: o.reason ? reason : (prev.reason || reason),
        memo: o.memo !== undefined ? String(o.memo || "").trim().slice(0, 240) : (prev.memo || ""),
        resolved: o.resolved !== undefined ? Boolean(o.resolved) : Boolean(prev.resolved),
        allKeys: Array.from(new Set([].concat(prev.allKeys || [], f.allKeys || []))),
        updatedAtISO: nowIso,
      });
      list[idx] = updated;
      return { queue: list, entry: updated, added: false };
    }
    const queueId = f.trackingKey || ("fu_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6));
    const created = {
      queueId,
      trackingKey: f.trackingKey || queueId,
      allKeys: f.allKeys,
      title: f.title,
      authorsLabel: f.authorsLabel,
      firstAuthor: f.firstAuthor,
      year: f.year,
      venue: f.venue,
      volume: f.volume,
      issue: f.issue,
      pages: f.pages,
      doi: f.doi,
      isbn: f.isbn,
      arxivId: f.arxivId,
      openAlexId: f.openAlexId,
      url: f.url,
      oaPdfUrl: f.oaPdfUrl,
      itemType: f.itemType,
      citekey: String(o.citekey || f.citekey || "").replace(/^@+/, ""),
      itemKey: String(o.itemKey || ""),
      vaultMdPath: String(o.vaultMdPath || ""),
      reason,
      memo: String(o.memo || "").trim().slice(0, 240),
      sessionId: String(o.sessionId || ""),
      sessionName: String(o.sessionName || ""),
      autoQueuedFromImport: Boolean(o.autoQueuedFromImport),
      resolved: false,
      pdfNowInLibrary: false,
      addedAtISO: nowIso,
      updatedAtISO: nowIso,
    };
    list.unshift(created);
    return { queue: list.slice(0, 400), entry: created, added: true };
  }

  function removeFollowUpQueueItem(queue, rawItem) {
    const list = Array.isArray(queue) ? queue.slice() : [];
    const idx = findFollowUpQueueIndex(list, rawItem);
    if (idx < 0) return { queue: list, removed: null };
    const removed = list.splice(idx, 1)[0];
    return { queue: list, removed };
  }

  function reconcileFollowUpQueueWithLibrary(queue, libraryItems) {
    const list = Array.isArray(queue) ? queue : [];
    if (!list.length || !libraryItems) return list;
    const libIdx = indexLibraryItemsForLookup(libraryItems);
    return list.map((entry) => {
      if (!entry || typeof entry !== "object") return entry;
      const match = matchCandidateInLibrary(entry, libIdx);
      if (!match) {
        return entry.pdfNowInLibrary ? Object.assign({}, entry, { pdfNowInLibrary: false }) : entry;
      }
      const hasPdf = Boolean(
        match.hasPdf ||
        (Array.isArray(match.attachments) &&
          match.attachments.some((a) => /pdf/i.test(String((a && (a.contentType || a.filename)) || ""))))
      );
      const nextCitekey = entry.citekey || String(match.citekey || "").replace(/^@+/, "");
      const nextItemKey = entry.itemKey || String(match.key || "");
      const nextPdfNow = Boolean(hasPdf);
      if (
        nextCitekey === String(entry.citekey || "") &&
        nextItemKey === String(entry.itemKey || "") &&
        nextPdfNow === Boolean(entry.pdfNowInLibrary)
      ) {
        return entry;
      }
      return Object.assign({}, entry, {
        citekey: nextCitekey,
        itemKey: nextItemKey,
        pdfNowInLibrary: nextPdfNow,
      });
    });
  }

  function findSkippedWorkIndex(skippedList, rawItem) {
    const list = Array.isArray(skippedList) ? skippedList : [];
    if (!list.length || !rawItem) return -1;
    if (typeof rawItem === "string") {
      return list.findIndex((s) => s && (s.skipId === rawItem || s.trackingKey === rawItem));
    }
    const probeKeys = new Set(extractAllWorkTrackingKeys(rawItem));
    if (rawItem.skipId) probeKeys.add(String(rawItem.skipId));
    if (rawItem.trackingKey) probeKeys.add(String(rawItem.trackingKey));
    if (!probeKeys.size) return -1;
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (!s) continue;
      if (s.skipId && probeKeys.has(s.skipId)) return i;
      if (s.trackingKey && probeKeys.has(s.trackingKey)) return i;
      const sKeys = Array.isArray(s.allKeys) ? s.allKeys : extractAllWorkTrackingKeys(s);
      for (let k = 0; k < sKeys.length; k++) {
        if (probeKeys.has(sKeys[k])) return i;
      }
    }
    return -1;
  }

  function isWorkInSkippedList(skippedList, rawItem) {
    return findSkippedWorkIndex(skippedList, rawItem) >= 0;
  }

  function upsertSkippedWork(skippedList, rawItem, reasonId, opts) {
    const list = Array.isArray(skippedList) ? skippedList.slice() : [];
    const o = opts && typeof opts === "object" ? opts : {};
    const f = extractNormalizedWorkFields(rawItem);
    const reason = getSkipReasonSpec(reasonId).id;
    const nowIso = o.nowISO || new Date().toISOString();
    const idx = findSkippedWorkIndex(list, rawItem);
    if (idx >= 0) {
      list[idx] = Object.assign({}, list[idx], {
        reason,
        note: o.note !== undefined ? String(o.note || "").trim().slice(0, 160) : (list[idx].note || ""),
        updatedAtISO: nowIso,
      });
      return { skippedWorks: list, entry: list[idx] };
    }
    const skipId = f.trackingKey || ("skip_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6));
    const entry = {
      skipId,
      trackingKey: f.trackingKey || skipId,
      allKeys: f.allKeys,
      title: f.title,
      authorsLabel: f.authorsLabel,
      year: f.year,
      venue: f.venue,
      doi: f.doi,
      openAlexId: f.openAlexId,
      reason,
      note: String(o.note || "").trim().slice(0, 160),
      sessionId: String(o.sessionId || ""),
      excludedAtISO: nowIso,
    };
    list.unshift(entry);
    return { skippedWorks: list.slice(0, 600), entry };
  }

  function removeSkippedWork(skippedList, rawItem) {
    const list = Array.isArray(skippedList) ? skippedList.slice() : [];
    const idx = findSkippedWorkIndex(list, rawItem);
    if (idx < 0) return { skippedWorks: list, removed: null };
    const removed = list.splice(idx, 1)[0];
    return { skippedWorks: list, removed };
  }

  function sanitizeIsoDatePrefix(rawDate) {
    const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(rawDate || "").trim());
    return m ? m[1] : new Date().toISOString().slice(0, 10);
  }

  function safeMdInline(raw) {
    return String(raw == null ? "" : raw)
      .replace(/[\r\n\t]+/g, " ")
      .replace(/[\x00-\x1F\x7F]/g, "")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/`/g, "'")
      .trim();
  }

  function safeMdCodeSpan(raw) {
    return String(raw == null ? "" : raw)
      .replace(/[\r\n\t]+/g, " ")
      .replace(/[\x00-\x1F\x7F]/g, "")
      .replace(/[`<>]/g, "")
      .trim();
  }

  function safeMdTableCell(raw) {
    const s = safeMdInline(raw).replace(/\|/g, "\\|");
    return s || "—";
  }

  function createSentinelSessionLedger(opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const nowIso = o.nowISO || new Date().toISOString();
    const datePart = sanitizeIsoDatePrefix(nowIso);
    const rand = Math.random().toString(36).slice(2, 7);
    const defaultName = o.studyName
      ? (String(o.studyName).trim() + " — " + datePart)
      : ("Discovery Session — " + datePart);
    return {
      sessionId: o.sessionId || ("sess_" + Date.now().toString(36) + "_" + rand),
      name: String(o.name || defaultName).trim().slice(0, 110) || defaultName,
      studyName: String(o.studyName || "").trim(),
      studyId: String(o.studyId || "").trim(),
      createdAtISO: nowIso,
      updatedAtISO: nowIso,
      screenedKeys: [],
      ownedScreenedKeys: [],
      screenedCount: 0,
      ownedScreenedCount: 0,
      trail: [],
      imports: [],
    };
  }

  function sanitizeSentinelSessionLedger(rawLedger, opts) {
    if (!rawLedger || typeof rawLedger !== "object") return createSentinelSessionLedger(opts);
    const base = createSentinelSessionLedger(
      Object.assign({}, opts || {}, {
        sessionId: rawLedger.sessionId,
        name: rawLedger.name,
        studyName: rawLedger.studyName,
        studyId: rawLedger.studyId,
        nowISO: rawLedger.createdAtISO,
      })
    );
    base.updatedAtISO = String(rawLedger.updatedAtISO || base.createdAtISO);
    base.screenedKeys = Array.isArray(rawLedger.screenedKeys)
      ? rawLedger.screenedKeys.filter((k) => typeof k === "string" && k).slice(0, 2500)
      : [];
    base.ownedScreenedKeys = Array.isArray(rawLedger.ownedScreenedKeys)
      ? rawLedger.ownedScreenedKeys.filter((k) => typeof k === "string" && k).slice(0, 2500)
      : [];
    base.screenedCount = Math.max(base.screenedKeys.length, Number(rawLedger.screenedCount) || 0);
    base.ownedScreenedCount = Math.max(base.ownedScreenedKeys.length, Number(rawLedger.ownedScreenedCount) || 0);
    base.trail = Array.isArray(rawLedger.trail)
      ? rawLedger.trail.filter((x) => x && typeof x === "object").slice(0, 120)
      : [];
    base.imports = Array.isArray(rawLedger.imports)
      ? rawLedger.imports.filter((x) => x && typeof x === "object").slice(0, 400)
      : [];
    return base;
  }

  function recordSessionTrailEvent(rawLedger, event) {
    const ledger = sanitizeSentinelSessionLedger(rawLedger);
    const ev = event && typeof event === "object" ? event : {};
    const kind = String(ev.kind || "openalex-search").trim();
    const label = String(ev.label || ev.query || "").trim();
    if (!label) return ledger;
    const nowIso = ev.atISO || new Date().toISOString();
    const resultItems = Array.isArray(ev.items) ? ev.items : [];
    const seenSet = new Set(ledger.screenedKeys);
    const ownedSeenSet = new Set(ledger.ownedScreenedKeys);
    let ownedHits = 0;
    for (let i = 0; i < resultItems.length; i++) {
      const it = resultItems[i];
      if (!it) continue;
      const tk = computeWorkTrackingKey(it);
      if (tk && seenSet.size < 2500) seenSet.add(tk);
      if (it.existingItem || (it.verifiedCandidate && it.verifiedCandidate.existingItem) || it.libraryStatus) {
        ownedHits++;
        if (tk && ownedSeenSet.size < 2500) ownedSeenSet.add(tk);
      }
    }
    ledger.screenedKeys = Array.from(seenSet);
    ledger.ownedScreenedKeys = Array.from(ownedSeenSet);
    ledger.screenedCount = Math.max(ledger.screenedCount, ledger.screenedKeys.length);
    if (ownedSeenSet.size > 0) {
      ledger.ownedScreenedCount = Math.max(ledger.ownedScreenedCount, ledger.ownedScreenedKeys.length);
    } else if (ev.ownedCount != null) {
      ledger.ownedScreenedCount = Math.max(ledger.ownedScreenedCount, Number(ev.ownedCount) || 0);
    } else if (ownedHits > 0) {
      ledger.ownedScreenedCount = Math.max(ledger.ownedScreenedCount, ownedHits);
    }

    const sig = kind + "::" + label.toLowerCase() + "::" + String(ev.filtersLabel || "");
    const last = ledger.trail.length > 0 ? ledger.trail[ledger.trail.length - 1] : null;
    const entry = {
      id: "tr_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 5),
      sig,
      kind,
      label: label.slice(0, 180),
      query: String(ev.query || "").slice(0, 220),
      filtersLabel: String(ev.filtersLabel || "").slice(0, 120),
      resultCount: Number(ev.resultCount != null ? ev.resultCount : resultItems.length) || 0,
      totalAvailable: ev.totalAvailable != null ? Number(ev.totalAvailable) : null,
      ownedCount: Number(ev.ownedCount != null ? ev.ownedCount : ownedHits) || 0,
      pageCount: Number(ev.pageCount) || 0,
      atISO: nowIso,
    };
    if (last && last.sig === sig) {
      ledger.trail[ledger.trail.length - 1] = Object.assign({}, last, entry, { id: last.id });
    } else {
      ledger.trail.push(entry);
      if (ledger.trail.length > 120) ledger.trail = ledger.trail.slice(-120);
    }
    ledger.updatedAtISO = nowIso;
    return ledger;
  }

  function recordSessionImportEvent(rawLedger, rawWork, importMeta) {
    const ledger = sanitizeSentinelSessionLedger(rawLedger);
    const meta = importMeta && typeof importMeta === "object" ? importMeta : {};
    const f = extractNormalizedWorkFields(rawWork);
    const nowIso = meta.importedAtISO || new Date().toISOString();
    const itemKey = String(meta.itemKey || meta.key || "").trim();
    const vaultMdPath = String(meta.vaultMdPath || meta.mdPath || "").trim();
    const trackingKey = f.trackingKey || (itemKey ? "zkey:" + itemKey : (vaultMdPath ? "vmd:" + vaultMdPath : ""));
    if (!trackingKey && !f.title) return { ledger, entry: null };

    const rec = {
      trackingKey,
      uid: String(meta.uid || (rawWork && (rawWork.uid || rawWork.id)) || ""),
      itemKey,
      attachmentKey: String(meta.attachmentKey || ""),
      itemID: meta.itemID != null ? Number(meta.itemID) : null,
      attachmentID: meta.attachmentID != null ? Number(meta.attachmentID) : null,
      libraryScope: String(meta.libraryScope || "users/0"),
      vaultMdPath,
      vaultPdfPath: String(meta.vaultPdfPath || ""),
      localFolderPath: String(meta.localFolderPath || ""),
      citekey: String(meta.citekey || f.citekey || "").replace(/^@+/, ""),
      title: f.title,
      authorsLabel: f.authorsLabel,
      year: f.year,
      venue: f.venue,
      volume: f.volume,
      issue: f.issue,
      pages: f.pages,
      doi: f.doi,
      isbn: f.isbn,
      url: f.url,
      oaPdfUrl: f.oaPdfUrl,
      itemType: f.itemType,
      hasFullTextPdf: Boolean(meta.hasFullTextPdf || meta.attachedPdf),
      peerReviewStatus: f.peerReviewStatus,
      destId: String(meta.destId || ""),
      destLabel: String(meta.destLabel || "My Library"),
      tags: Array.isArray(meta.tags) ? meta.tags.slice(0, 20) : [],
      linkedCitingKey: String(meta.linkedCitingKey || ""),
      linkedCitingTitle: String(meta.linkedCitingTitle || ""),
      sourceTab: String(meta.sourceTab || "openalex"),
      importedAtISO: nowIso,
    };

    const existingIdx = ledger.imports.findIndex(
      (x) =>
        x &&
        ((trackingKey && x.trackingKey === trackingKey) ||
          (itemKey && x.itemKey && x.itemKey.toUpperCase() === itemKey.toUpperCase()) ||
          (vaultMdPath && x.vaultMdPath === vaultMdPath))
    );
    if (existingIdx >= 0) {
      const prev = ledger.imports[existingIdx];
      ledger.imports[existingIdx] = Object.assign({}, prev, rec, {
        itemKey: rec.itemKey || prev.itemKey || "",
        attachmentKey: rec.attachmentKey || prev.attachmentKey || "",
        itemID: rec.itemID != null ? rec.itemID : (prev.itemID != null ? prev.itemID : null),
        attachmentID: rec.attachmentID != null ? rec.attachmentID : (prev.attachmentID != null ? prev.attachmentID : null),
        vaultMdPath: rec.vaultMdPath || prev.vaultMdPath || "",
        vaultPdfPath: rec.vaultPdfPath || prev.vaultPdfPath || "",
        localFolderPath: rec.localFolderPath || prev.localFolderPath || "",
        citekey: rec.citekey || prev.citekey || "",
        hasFullTextPdf: Boolean(rec.hasFullTextPdf || prev.hasFullTextPdf),
      });
    } else {
      ledger.imports.push(rec);
    }
    ledger.updatedAtISO = nowIso;
    return { ledger, entry: existingIdx >= 0 ? ledger.imports[existingIdx] : rec };
  }

  function removeSessionImportEvent(rawLedger, matchSpec) {
    const ledger = sanitizeSentinelSessionLedger(rawLedger);
    const m = matchSpec && typeof matchSpec === "object" ? matchSpec : {};
    const wantKey = String(m.itemKey || m.key || "").trim().toUpperCase();
    const wantId = m.itemID != null ? Number(m.itemID) : null;
    const wantMd = String(m.vaultMdPath || m.mdPath || "").trim();
    const wantUid = String(m.uid || "").trim();
    const wantDoi = normalizeDoi(m.doi || m.DOI || (m.rawWork && (m.rawWork.doi || m.rawWork.DOI)) || "");
    const wantTk = m.rawWork ? computeWorkTrackingKey(m.rawWork) : String(m.trackingKey || "");

    let removed = null;
    ledger.imports = ledger.imports.filter((imp) => {
      if (!imp) return false;
      const impDoi = normalizeDoi(imp.doi || "");
      const hit =
        (wantKey && imp.itemKey && imp.itemKey.toUpperCase() === wantKey) ||
        (wantId && imp.itemID && Number(imp.itemID) === wantId) ||
        (wantMd && imp.vaultMdPath && imp.vaultMdPath === wantMd) ||
        (wantUid && imp.uid && imp.uid === wantUid) ||
        (wantDoi && (impDoi === wantDoi || imp.trackingKey === "doi:" + wantDoi)) ||
        (wantTk && imp.trackingKey && imp.trackingKey === wantTk);
      if (hit && !removed) removed = imp;
      return !hit;
    });
    if (removed) ledger.updatedAtISO = new Date().toISOString();
    return { ledger, removed };
  }

  function archiveAndStartNewSession(activeLedger, archivedList, nextOpts) {
    const cur = sanitizeSentinelSessionLedger(activeLedger);
    const archive = Array.isArray(archivedList)
      ? archivedList.filter((a) => a && typeof a === "object")
      : [];
    const curNameTrim = String(cur.name || "").trim();
    const autoStudyPrefix = cur.studyName ? (String(cur.studyName).trim() + " — ") : "";
    const hasCustomName = Boolean(
      curNameTrim &&
        !/^Discovery Session\s*[—–-]\s*\d{4}-\d{2}-\d{2}$/i.test(curNameTrim) &&
        !(
          autoStudyPrefix &&
          curNameTrim.indexOf(autoStudyPrefix) === 0 &&
          /^\d{4}-\d{2}-\d{2}$/.test(curNameTrim.slice(autoStudyPrefix.length).trim())
        )
    );
    const hasActivity = cur.trail.length > 0 || cur.imports.length > 0 || cur.screenedCount > 0 || hasCustomName;
    if (hasActivity) {
      const idx = archive.findIndex((a) => a && a.sessionId === cur.sessionId);
      if (idx >= 0) archive[idx] = cur;
      else archive.unshift(cur);
    }
    const fresh = createSentinelSessionLedger(nextOpts);
    return {
      activeLedger: fresh,
      archivedLedgers: archive.slice(0, 25),
    };
  }

  function formatFollowUpQueueMD(queue, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const all = Array.isArray(queue) ? queue.filter((q) => q && typeof q === "object") : [];
    const filtered = o.sessionId
      ? all.filter((q) => q && (!o.onlyCurrentSession || q.sessionId === o.sessionId))
      : all;
    const pending = filtered.filter((q) => q && !q.resolved);
    const resolved = filtered.filter((q) => q && q.resolved);
    const nowDate = sanitizeIsoDatePrefix(o.nowISO);
    const lines = [
      "---",
      'type: "literature-followup-queue"',
      'updated: "' + nowDate + '"',
      "pending_count: " + pending.length,
      "resolved_count: " + resolved.length,
      "tags:",
      "  - aporia-atelier",
      "  - followup-queue",
      "---",
      "",
      "# Literature Follow-Up & Manual Retrieval Queue",
      "",
      "> Generated by **Library Sentinel** (`$0.00` local verification) · **" +
        pending.length +
        " pending** · **" +
        resolved.length +
        " resolved**.",
      "",
    ];

    if (!filtered.length) {
      lines.push("_No items are currently queued for follow-up retrieval._", "");
      return lines.join("\n");
    }

    for (let ri = 0; ri < FOLLOWUP_REASON_SPECS.length; ri++) {
      const sp = FOLLOWUP_REASON_SPECS[ri];
      const bucket = pending.filter((q) => (q.reason || "needs-pdf") === sp.id);
      if (!bucket.length) continue;
      lines.push("## " + sp.icon + " " + sp.label + " (" + bucket.length + ")", "");
      for (let i = 0; i < bucket.length; i++) {
        const q = bucket[i];
        const links = buildExternalRetrievalLinks(q, { proxyPrefix: o.proxyPrefix || "" });
        const linkPills = [];
        if (links.proxyUrl) linkPills.push("[Library Proxy](" + links.proxyUrl + ")");
        if (links.publisherUrl) linkPills.push("[DOI / Publisher](" + links.publisherUrl + ")");
        if (links.scholarUrl) linkPills.push("[Google Scholar](" + links.scholarUrl + ")");
        if (links.worldCatUrl && (sp.id === "book-ill" || q.isbn)) linkPills.push("[WorldCat / ILL](" + links.worldCatUrl + ")");
        const cleanAuthor = safeMdInline(q.authorsLabel || q.firstAuthor);
        const cleanYear = safeMdInline(q.year);
        const cleanTitle = safeMdInline(q.title || "Untitled reference");
        const cleanVenue = safeMdInline(q.venue);
        const cleanCk = safeMdCodeSpan(q.citekey);
        const citePart = [
          cleanAuthor,
          cleanYear ? ("(" + cleanYear + ")") : "",
          "**" + cleanTitle + "**",
          cleanVenue ? ("_" + cleanVenue + "_") : "",
          cleanCk ? ("`@" + cleanCk + "`") : "",
          q.pdfNowInLibrary ? "**[PDF Now in Library]**" : "",
        ].filter(Boolean).join(" · ");
        lines.push("- [ ] " + citePart + (linkPills.length ? (" — " + linkPills.join(" · ")) : ""));
        if (q.memo) {
          const cleanMemo = safeMdInline(q.memo);
          if (cleanMemo) lines.push("  - _Note:_ " + cleanMemo);
        }
      }
      lines.push("");
    }

    if (resolved.length) {
      lines.push("## Resolved Items (" + resolved.length + ")", "");
      for (let i = 0; i < resolved.length; i++) {
        const q = resolved[i];
        const cleanTitle = safeMdInline(q.title || "Untitled reference");
        const cleanYear = safeMdInline(q.year);
        const cleanCk = safeMdCodeSpan(q.citekey);
        lines.push(
          "- [x] **" +
            cleanTitle +
            "**" +
            (cleanYear ? " (" + cleanYear + ")" : "") +
            (cleanCk ? " · `@" + cleanCk + "`" : "")
        );
      }
      lines.push("");
    }
    return lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
  }

  function formatSentinelSessionReportMD(rawLedger, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const ledger = sanitizeSentinelSessionLedger(rawLedger);
    const allFollowUp = Array.isArray(o.followUpQueue) ? o.followUpQueue : [];
    const sessionFollowUp = allFollowUp.filter(
      (q) => q && typeof q === "object" && (!q.sessionId || q.sessionId === ledger.sessionId || !o.onlySessionFollowUp)
    );
    const pendingFollowUp = sessionFollowUp.filter((q) => !q.resolved);
    const allSkipped = Array.isArray(o.skippedWorks) ? o.skippedWorks : [];
    const sessionSkipped = allSkipped.filter(
      (s) => s && typeof s === "object" && (!s.sessionId || s.sessionId === ledger.sessionId)
    );

    const imports = ledger.imports || [];
    const pdfImports = imports.filter((x) => x.hasFullTextPdf);
    const metaOnlyImports = imports.filter((x) => !x.hasFullTextPdf);
    const safeYamlStr = (s) =>
      '"' +
      String(s == null ? "" : s)
        .replace(/[\r\n\t]+/g, " ")
        .replace(/[\x00-\x1F\x7F]/g, "")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\\/g, "\\\\")
        .replace(/"/g, '\\"')
        .trim() +
      '"';
    const sessionDate = sanitizeIsoDatePrefix(ledger.updatedAtISO || ledger.createdAtISO);
    const cleanSessHeading = safeMdInline(ledger.name || "Discovery Session");
    const cleanStudyCtx = safeMdInline(ledger.studyName || o.studyName || "General Literature Discovery");
    const cleanStartedUtc = safeMdCodeSpan(String(ledger.createdAtISO || "").slice(0, 16).replace("T", " ")) || "--";
    const cleanUpdatedUtc = safeMdCodeSpan(String(ledger.updatedAtISO || "").slice(0, 16).replace("T", " ")) || "--";

    const lines = [
      "---",
      'type: "literature-discovery-session"',
      "session_id: " + safeYamlStr(ledger.sessionId),
      "session_name: " + safeYamlStr(ledger.name),
      "study: " + safeYamlStr(ledger.studyName || o.studyName || "Active Research Study"),
      'date: "' + sessionDate + '"',
      "queries_and_harvests: " + ledger.trail.length,
      "unique_works_screened: " + ledger.screenedCount,
      "imported_total: " + imports.length,
      "imported_with_pdf: " + pdfImports.length,
      "imported_metadata_only: " + metaOnlyImports.length,
      "followup_pending: " + pendingFollowUp.length,
      "excluded_count: " + sessionSkipped.length,
      "tags:",
      "  - aporia-atelier",
      "  - literature-session",
      "---",
      "",
      "# Literature Discovery Session — " + cleanSessHeading,
      "",
      "> **Study Context:** " +
        cleanStudyCtx +
        " · **Started:** `" +
        cleanStartedUtc +
        " UTC` · **Updated:** `" +
        cleanUpdatedUtc +
        " UTC`",
      "",
      "## 1. PRISMA / Methods Screening Tally",
      "",
      "| Screening Metric | Count | Notes |",
      "| --- | ---: | --- |",
      "| **Searches, Snowball Hops & File Harvests** | " + ledger.trail.length + " | OpenAlex queries, seed sweeps, citation hops & harvested bibliographies |",
      "| **Unique Candidate Works Screened** | " + ledger.screenedCount + " | Deduplicated across DOI, OpenAlex ID & normalized title |",
      "| **Already Owned in Library (`$0.00` Match)** | " + ledger.ownedScreenedCount + " | Flagged offline prior to import |",
      "| **Newly Imported (Full-Text PDF Attached)** | " + pdfImports.length + " | Ready for immediate close-reading & `L2` Taxonomy Triage |",
      "| **Newly Imported (Metadata-Only Stubs)** | " + metaOnlyImports.length + " | Citation imported; full-text PDF pending retrieval |",
      "| **Queued for Follow-Up / ILL / Library Proxy** | " + pendingFollowUp.length + " | Actionable retrieval checklist in Section 4 |",
      "| **Excluded / Skipped During Screening** | " + sessionSkipped.length + " | Recorded in Section 5 screening memory |",
      "",
    ];

    lines.push("## 2. Reproducible Search, Snowball & Harvest Trail", "");
    if (!ledger.trail.length) {
      lines.push("_No searches or bibliography harvests recorded yet in this session._", "");
    } else {
      lines.push("| # | Time (UTC) | Mode | Query / Source Anchor | Filters | Screened |", "| ---: | --- | --- | --- | --- | ---: |");
      for (let i = 0; i < ledger.trail.length; i++) {
        const t = ledger.trail[i];
        const modeLabel =
          t.kind === "cited-by"
            ? "Cited By (Forward)"
            : t.kind === "references"
            ? "References (Backward)"
            : t.kind === "study-seed"
            ? "Study Seed"
            : t.kind === "harvest-file"
            ? "Whole-File Harvest"
            : t.kind === "paste-chaser"
            ? "Bibliography Chaser"
            : "OpenAlex Search";
        const timeStr = safeMdCodeSpan(String(t.atISO || "").slice(11, 16)) || "--:--";
        const countStr =
          t.totalAvailable != null && t.totalAvailable > t.resultCount
            ? (t.resultCount + " / " + t.totalAvailable.toLocaleString())
            : String(t.resultCount || 0);
        lines.push(
          "| " +
            (i + 1) +
            " | `" +
            timeStr +
            "` | " +
            modeLabel +
            " | " +
            safeMdTableCell(t.label) +
            " | " +
            safeMdTableCell(t.filtersLabel || "Default") +
            " | " +
            countStr +
            " |"
        );
      }
      lines.push("");
    }

    lines.push("## 3. Newly Imported Literature Manifest (" + imports.length + ")", "");
    if (!imports.length) {
      lines.push("_No works imported yet during this session._", "");
    } else {
      const byDest = new Map();
      for (let i = 0; i < imports.length; i++) {
        const imp = imports[i];
        const dKey = imp.destLabel || "My Library";
        if (!byDest.has(dKey)) byDest.set(dKey, []);
        byDest.get(dKey).push(imp);
      }
      byDest.forEach((group, destName) => {
        const cleanDest = safeMdCodeSpan(destName) || "My Library";
        lines.push("### Destination: `" + cleanDest + "` (" + group.length + ")", "");
        for (let i = 0; i < group.length; i++) {
          const imp = group[i];
          const badges = [];
          const cleanCk = safeMdCodeSpan(imp.citekey);
          if (cleanCk) badges.push("`@" + cleanCk + "`");
          else if (imp.vaultMdPath) {
            const baseName = safeMdInline(imp.vaultMdPath.split("/").pop().replace(/\.md$/i, "")).replace(/[[\]|]/g, "");
            if (baseName) badges.push("[[" + baseName + "]]");
          }
          badges.push(imp.hasFullTextPdf ? "**PDF Ready**" : "_Metadata Only — Needs PDF_");
          if (imp.peerReviewStatus === "peer-reviewed") badges.push("Peer-Reviewed");
          else if (imp.peerReviewStatus === "preprint") badges.push("Preprint");
          const cleanImpDoi = normalizeDoi(imp.doi);
          if (cleanImpDoi) badges.push("[doi:" + cleanImpDoi + "](https://doi.org/" + encodeDoiPath(cleanImpDoi) + ")");
          if (imp.linkedCitingKey) {
            const cleanLinked = safeMdCodeSpan(imp.linkedCitingTitle || imp.linkedCitingKey);
            if (cleanLinked) badges.push("Linked to `" + cleanLinked + "`");
          }
          if (Array.isArray(imp.tags) && imp.tags.length) {
            const cleanTags = imp.tags.map((tg) => safeMdInline(tg)).filter(Boolean).join(" ");
            if (cleanTags) badges.push(cleanTags);
          }
          const cleanAuthor = safeMdInline(imp.authorsLabel) || "Unknown author";
          const cleanYear = safeMdInline(imp.year);
          const cleanTitle = safeMdInline(imp.title) || "Untitled reference";
          const cleanVenue = safeMdInline(imp.venue);
          const head = [
            cleanAuthor,
            cleanYear ? ("(" + cleanYear + ").") : "",
            "**" + cleanTitle + "**.",
            cleanVenue ? ("_" + cleanVenue + "_.") : "",
          ].filter(Boolean).join(" ");
          lines.push((i + 1) + ". " + head + " — " + badges.join(" · "));
        }
        lines.push("");
      });
    }

    lines.push("## 4. Follow-Up & ILL Retrieval Checklist (" + pendingFollowUp.length + " Pending)", "");
    if (!pendingFollowUp.length) {
      lines.push("_All session items have full-text PDFs or zero pending follow-ups._", "");
    } else {
      for (let ri = 0; ri < FOLLOWUP_REASON_SPECS.length; ri++) {
        const sp = FOLLOWUP_REASON_SPECS[ri];
        const bucket = pendingFollowUp.filter((q) => (q.reason || "needs-pdf") === sp.id);
        if (!bucket.length) continue;
        lines.push("### " + sp.icon + " " + sp.label + " (" + bucket.length + ")", "");
        for (let i = 0; i < bucket.length; i++) {
          const q = bucket[i];
          const links = buildExternalRetrievalLinks(q, { proxyPrefix: o.proxyPrefix || "" });
          const linkBits = [];
          if (links.proxyUrl) linkBits.push("[Library Proxy](" + links.proxyUrl + ")");
          if (links.publisherUrl) linkBits.push("[DOI / Publisher](" + links.publisherUrl + ")");
          if (links.scholarUrl) linkBits.push("[Google Scholar](" + links.scholarUrl + ")");
          if (links.worldCatUrl && (sp.id === "book-ill" || q.isbn)) linkBits.push("[WorldCat / ILL](" + links.worldCatUrl + ")");
          const cleanTitle = safeMdInline(q.title) || "Untitled reference";
          const cleanAuthors = safeMdInline(q.authorsLabel);
          const cleanYear = safeMdInline(q.year);
          const cleanVenue = safeMdInline(q.venue);
          const cleanCk = safeMdCodeSpan(q.citekey);
          lines.push(
            "- [ ] **" +
              cleanTitle +
              "**" +
              (cleanAuthors ? (" — " + cleanAuthors) : "") +
              (cleanYear ? (" (" + cleanYear + ")") : "") +
              (cleanVenue ? (" · _" + cleanVenue + "_") : "") +
              (cleanCk ? (" · `@" + cleanCk + "`") : "") +
              (q.pdfNowInLibrary ? " · **[PDF Now in Library]**" : "") +
              (linkBits.length ? (" — " + linkBits.join(" · ")) : "")
          );
          if (q.memo) {
            const cleanMemo = safeMdInline(q.memo);
            if (cleanMemo) lines.push("  - _Memo:_ " + cleanMemo);
          }
        }
        lines.push("");
      }
    }

    if (sessionSkipped.length) {
      lines.push("## 5. Excluded / Skipped Works Log (" + sessionSkipped.length + ")", "");
      lines.push("| Work | Year | Venue | Exclusion Reason |", "| --- | --- | --- | --- |");
      for (let i = 0; i < sessionSkipped.length; i++) {
        const s = sessionSkipped[i];
        const rSpec = getSkipReasonSpec(s.reason);
        lines.push(
          "| " +
            safeMdTableCell((s.authorsLabel ? s.authorsLabel + " — " : "") + s.title) +
            " | " +
            safeMdTableCell(s.year || "—") +
            " | " +
            safeMdTableCell(s.venue || "—") +
            " | " +
            safeMdTableCell(rSpec.label + (s.note ? " (" + s.note + ")" : "")) +
            " |"
        );
      }
      lines.push("");
    }

    return lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
  }

  function toPlainArrayFromSetOrArray(val, maxLen) {
    const cap = typeof maxLen === "number" && maxLen > 0 ? maxLen : 500;
    if (!val) return [];
    const arr = val instanceof Set ? Array.from(val) : Array.isArray(val) ? val : [];
    return arr.slice(0, cap);
  }

  function toEntriesFromMapOrObject(val, maxLen) {
    const cap = typeof maxLen === "number" && maxLen > 0 ? maxLen : 500;
    if (!val) return [];
    if (val instanceof Map) {
      return Array.from(val.entries()).slice(0, cap);
    }
    if (Array.isArray(val)) {
      return val.filter((pair) => Array.isArray(pair) && pair.length === 2).slice(0, cap);
    }
    if (typeof val === "object") {
      return Object.entries(val).slice(0, cap);
    }
    return [];
  }

  function sanitizeFiniteDays(rawDays, fallbackDays) {
    const fb = typeof fallbackDays === "number" ? fallbackDays : 1825;
    if (rawDays == null || rawDays === "") return fb;
    const n = Number(rawDays);
    return Number.isFinite(n) && n >= 0 ? n : fb;
  }

  function filterPlainObjectArray(arr, maxLen) {
    if (!Array.isArray(arr)) return [];
    const out = [];
    for (let i = 0; i < arr.length && out.length < maxLen; i++) {
      const item = arr[i];
      if (item && typeof item === "object" && !Array.isArray(item)) out.push(item);
    }
    return out;
  }

  function sanitizeFrontierHopSnapshot(hop, maxWorksPerHop) {
    if (!hop || typeof hop !== "object") return null;
    const cap = typeof maxWorksPerHop === "number" && maxWorksPerHop > 0 ? maxWorksPerHop : 75;
    const expCnt = hop.frontierCitesExpectedCount != null ? Number(hop.frontierCitesExpectedCount) : NaN;
    return {
      frontierSourceLabel: String(hop.frontierSourceLabel || ""),
      frontierAnchorItem: hop.frontierAnchorItem || null,
      frontierPaper: hop.frontierPaper || null,
      frontierQuery: String(hop.frontierQuery || ""),
      frontierStudyTag: String(hop.frontierStudyTag || ""),
      frontierDays: sanitizeFiniteDays(hop.frontierDays, 1825),
      frontierSort: String(hop.frontierSort || "relevance"),
      frontierPeerReviewedOnly: Boolean(hop.frontierPeerReviewedOnly),
      frontierOaOnly: Boolean(hop.frontierOaOnly),
      frontierCitesWorkId: String(hop.frontierCitesWorkId || ""),
      frontierCitesLabel: String(hop.frontierCitesLabel || ""),
      frontierCitesExpectedCount: Number.isFinite(expCnt) ? expCnt : null,
      frontierReferencedByWorkId: String(hop.frontierReferencedByWorkId || ""),
      frontierReferencedByLabel: String(hop.frontierReferencedByLabel || ""),
      frontierResults: filterPlainObjectArray(hop.frontierResults, cap),
      frontierPage: Number(hop.frontierPage) || 1,
      frontierTotalCount: Number(hop.frontierTotalCount) || 0,
      frontierHasMore: Boolean(hop.frontierHasMore),
      frontierExecutedMeta: hop.frontierExecutedMeta || null,
    };
  }

  function serializeSentinelWorkingSession(rawState, opts) {
    const s = rawState && typeof rawState === "object" ? rawState : {};
    const o = opts && typeof opts === "object" ? opts : {};
    const maxResults = typeof o.maxResults === "number" && o.maxResults > 0 ? o.maxResults : 150;
    const maxQueue = typeof o.maxQueue === "number" && o.maxQueue > 0 ? o.maxQueue : 300;
    const maxHops = typeof o.maxHops === "number" && o.maxHops > 0 ? o.maxHops : 12;

    const rawHistory = Array.isArray(s.frontierHistoryStack) ? s.frontierHistoryStack : [];
    const historyTail = rawHistory
      .slice(-maxHops)
      .map((h) => sanitizeFrontierHopSnapshot(h, 75))
      .filter(Boolean);

    const rawQueue = Array.isArray(s.chaserQueue) ? s.chaserQueue.slice(0, maxQueue) : [];
    const cleanQueue = rawQueue.map((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
      const copy = Object.assign({}, entry);
      if (copy.verifyStatus === "verifying") copy.verifyStatus = "";
      return copy;
    }).filter(Boolean);

    const expCnt = s.frontierCitesExpectedCount != null ? Number(s.frontierCitesExpectedCount) : NaN;
    const citingId = s.chaserCitingItemID != null ? Number(s.chaserCitingItemID) : NaN;
    const autoQueueFlag =
      s.autoQueueMissingPdfImports !== undefined ? s.autoQueueMissingPdfImports : s.autoQueueMissingPdf;

    return {
      schema: SENTINEL_SESSION_SCHEMA,
      savedAtISO: o.savedAtISO || new Date().toISOString(),
      activeTab: String(o.activeTab || s.tab || (s.discoveryMode === "chaser" ? "chaser" : "openalex")),
      discoveryMode: String(s.discoveryMode || (s.tab === "chaser" ? "chaser" : "frontier")),
      category: String(s.category || s.hygieneChannel || "apa"),
      hygieneScopeDestId: String(s.hygieneScopeDestId || s.scopeDestId || "all"),

      // Tab 1: OpenAlex & Snowballing + Multi-Hop Forward/Back Stack
      frontierQuery: String(s.frontierQuery || ""),
      frontierStudyTag: String(s.frontierStudyTag || ""),
      frontierDays: sanitizeFiniteDays(s.frontierDays, 1825),
      frontierSort: String(s.frontierSort || "relevance"),
      frontierPeerReviewedOnly: Boolean(s.frontierPeerReviewedOnly),
      frontierOaOnly: Boolean(s.frontierOaOnly),
      frontierHideOwned: Boolean(s.frontierHideOwned),
      frontierLens: String(s.frontierLens || "all"),
      frontierLocalFilter: String(s.frontierLocalFilter || ""),
      frontierActiveDrawer: String(s.frontierActiveDrawer !== undefined ? s.frontierActiveDrawer : "search"),
      frontierSnowballPaper: s.frontierSnowballPaper || s.frontierSelectedPaper || null,
      frontierSnowballCleared: Boolean(s.frontierSnowballCleared || s.frontierPaperCleared),
      frontierCitesWorkId: String(s.frontierCitesWorkId || ""),
      frontierCitesLabel: String(s.frontierCitesLabel || ""),
      frontierCitesExpectedCount: Number.isFinite(expCnt) ? expCnt : null,
      frontierReferencedByWorkId: String(s.frontierReferencedByWorkId || ""),
      frontierReferencedByLabel: String(s.frontierReferencedByLabel || ""),
      frontierResults: filterPlainObjectArray(s.frontierResults, maxResults),
      frontierPage: Number(s.frontierPage) || 1,
      frontierTotalCount: Number(s.frontierTotalCount) || 0,
      frontierHasMore: Boolean(s.frontierHasMore),
      frontierExecutedMeta: s.frontierExecutedMeta || null,
      frontierActiveSnapshot: s.frontierActiveSnapshot ? sanitizeFrontierHopSnapshot(s.frontierActiveSnapshot, maxResults) : null,
      frontierHistoryStack: historyTail,
      frontierDestId: String(s.frontierDestId || "inbox"),
      frontierApplyApa7: s.frontierApplyApa7 !== false,
      frontierAttachOaPdf: s.frontierAttachOaPdf !== false,
      frontierMd: String(s.frontierMd || ""),
      frontierShowRawMd: Boolean(s.frontierShowRawMd),
      frontierSelectedUids: toPlainArrayFromSetOrArray(s.frontierSelectedUids, maxResults),
      frontierExpandedAbstracts: toPlainArrayFromSetOrArray(s.frontierExpandedAbstracts, 60),
      frontierItemDestOverrides: toEntriesFromMapOrObject(s.frontierItemDestOverrides, maxResults),
      frontierItemTagOverrides: toEntriesFromMapOrObject(s.frontierItemTagOverrides, maxResults),

      // Tab 2: Citation & Bibliography Chaser
      chaserInput: String(s.chaserInput !== undefined ? s.chaserInput : (s.chaserText || "")),
      chaserQueue: cleanQueue,
      chaserSourceKind: String(s.chaserSourceKind || ""),
      chaserHarvestedSource: s.chaserHarvestedSource || null,
      chaserHarvestedLabel: String(
        s.chaserHarvestedLabel || (s.chaserHarvestedSource && s.chaserHarvestedSource.displayLabel) || ""
      ),
      chaserHarvestMeta: s.chaserHarvestMeta || null,
      chaserSelectedSource: s.chaserSelectedSource || s.chaserSelectedPaper || null,
      chaserSourceCleared: Boolean(s.chaserSourceCleared || s.chaserPaperCleared),
      chaserLocalFilePath: String(s.chaserLocalFilePath || ""),
      chaserCitedInTextTotal: Number(s.chaserCitedInTextTotal) || 0,
      chaserCitingItem: s.chaserCitingItem || null,
      chaserCitingItemID: Number.isFinite(citingId) ? citingId : null,
      chaserCitingItemKey: String(s.chaserCitingItemKey || (s.chaserCitingItem && s.chaserCitingItem.key) || ""),
      chaserCitingTitle: String(s.chaserCitingTitle || (s.chaserCitingItem && s.chaserCitingItem.title) || ""),
      chaserLinkDcRelation: Boolean(s.chaserLinkDcRelation),
      chaserAttachOaPdf: s.chaserAttachOaPdf !== false,
      chaserApplyApa7: s.chaserApplyApa7 !== false,
      chaserDestId: String(s.chaserDestId || s.frontierDestId || "inbox"),
      chaserSort: String(s.chaserSort || "order"),
      chaserLens: String(s.chaserLens || "all"),
      chaserHideOwned: Boolean(s.chaserHideOwned),
      chaserLocalFilter: String(s.chaserLocalFilter || ""),
      chaserActiveDrawer: String(s.chaserActiveDrawer !== undefined ? s.chaserActiveDrawer : "harvest"),
      chaserSelectedIds: toPlainArrayFromSetOrArray(s.chaserSelectedIds, maxQueue),
      chaserExpandedAbstracts: toPlainArrayFromSetOrArray(s.chaserExpandedAbstracts, 60),
      chaserItemDestOverrides: toEntriesFromMapOrObject(s.chaserItemDestOverrides, maxQueue),
      chaserItemTagOverrides: toEntriesFromMapOrObject(s.chaserItemTagOverrides, maxQueue),

      // Global Import Tags & UV Skim Custom Lens
      globalImportTags: Array.isArray(s.globalImportTags) ? s.globalImportTags.slice(0, 30) : [],
      uvSkimEnabled: s.uvSkimEnabled !== false,
      uvSkimChannels: Object.assign({ query: true, study: true, methods: true }, s.uvSkimChannels || {}),
      uvSkimCustomTerms: Array.isArray(s.uvSkimCustomTerms) ? s.uvSkimCustomTerms.slice(0, 25) : [],
      uvSkimMutedIds: toPlainArrayFromSetOrArray(s.uvSkimMutedIds, 100),
      uvSkimDismissedIds: toPlainArrayFromSetOrArray(s.uvSkimDismissedIds, 100),
      uvSkimTermEdits: toEntriesFromMapOrObject(s.uvSkimTermEdits, 100),

      // Namable Research Session Ledger, Follow-Up/ILL Queue, Screening Skip Memory & Proxy
      activeSessionLedger: sanitizeSentinelSessionLedger(s.activeSessionLedger),
      archivedSessionLedgers: filterPlainObjectArray(s.archivedSessionLedgers, 25).map((l) =>
        sanitizeSentinelSessionLedger(l)
      ),
      followUpQueue: filterPlainObjectArray(s.followUpQueue, 400),
      skippedWorks: filterPlainObjectArray(s.skippedWorks, 600),
      hideSkippedWorks: s.hideSkippedWorks !== false,
      autoQueueMissingPdfImports: autoQueueFlag !== false,
      institutionalProxyPrefix: String(s.institutionalProxyPrefix || "").trim(),
    };
  }

  function hydrateSentinelWorkingSession(payload) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
    const src =
      payload.working && typeof payload.working === "object" && !Array.isArray(payload.working)
        ? payload.working
        : payload;
    if (src.schema && src.schema !== SENTINEL_SESSION_SCHEMA) return null;
    const hasKnownSessionField =
      src.schema === SENTINEL_SESSION_SCHEMA ||
      Array.isArray(src.frontierResults) ||
      Array.isArray(src.chaserQueue) ||
      Array.isArray(src.frontierHistoryStack) ||
      (src.activeSessionLedger && typeof src.activeSessionLedger === "object") ||
      Array.isArray(src.archivedSessionLedgers) ||
      Array.isArray(src.followUpQueue) ||
      Array.isArray(src.skippedWorks) ||
      typeof src.frontierQuery === "string" ||
      typeof src.chaserInput === "string" ||
      typeof src.institutionalProxyPrefix === "string";
    if (!hasKnownSessionField) return null;

    const toSet = (v) => new Set(Array.isArray(v) ? v : []);
    const toMap = (v) => new Map(toEntriesFromMapOrObject(v, 500));
    const expCnt = src.frontierCitesExpectedCount != null ? Number(src.frontierCitesExpectedCount) : NaN;
    const citingId = src.chaserCitingItemID != null ? Number(src.chaserCitingItemID) : NaN;
    const autoQueueFlag =
      src.autoQueueMissingPdfImports !== undefined ? src.autoQueueMissingPdfImports : src.autoQueueMissingPdf;
    const cleanChaserQueue = filterPlainObjectArray(src.chaserQueue, 500).map((entry) =>
      entry.verifyStatus === "verifying" ? Object.assign({}, entry, { verifyStatus: "" }) : entry
    );

    return {
      savedAtISO: String(src.savedAtISO || ""),
      activeTab: String(src.activeTab || "openalex"),
      discoveryMode: String(src.discoveryMode || "frontier"),
      category: String(src.category || "apa"),
      hygieneScopeDestId: String(src.hygieneScopeDestId || "all"),

      frontierQuery: String(src.frontierQuery || ""),
      frontierStudyTag: String(src.frontierStudyTag || ""),
      frontierDays: sanitizeFiniteDays(src.frontierDays, 1825),
      frontierSort: String(src.frontierSort || "relevance"),
      frontierPeerReviewedOnly: Boolean(src.frontierPeerReviewedOnly),
      frontierOaOnly: Boolean(src.frontierOaOnly),
      frontierHideOwned: Boolean(src.frontierHideOwned),
      frontierLens: String(src.frontierLens || "all"),
      frontierLocalFilter: String(src.frontierLocalFilter || ""),
      frontierActiveDrawer: String(src.frontierActiveDrawer !== undefined ? src.frontierActiveDrawer : "search"),
      frontierSnowballPaper: src.frontierSnowballPaper || null,
      frontierSnowballCleared: Boolean(src.frontierSnowballCleared),
      frontierCitesWorkId: String(src.frontierCitesWorkId || ""),
      frontierCitesLabel: String(src.frontierCitesLabel || ""),
      frontierCitesExpectedCount: Number.isFinite(expCnt) ? expCnt : null,
      frontierReferencedByWorkId: String(src.frontierReferencedByWorkId || ""),
      frontierReferencedByLabel: String(src.frontierReferencedByLabel || ""),
      frontierResults: filterPlainObjectArray(src.frontierResults, 500),
      frontierPage: Number(src.frontierPage) || 1,
      frontierTotalCount: Number(src.frontierTotalCount) || 0,
      frontierHasMore: Boolean(src.frontierHasMore),
      frontierExecutedMeta: src.frontierExecutedMeta || null,
      frontierActiveSnapshot: src.frontierActiveSnapshot ? sanitizeFrontierHopSnapshot(src.frontierActiveSnapshot, 500) : null,
      frontierHistoryStack: filterPlainObjectArray(src.frontierHistoryStack, 50)
        .map((h) => sanitizeFrontierHopSnapshot(h, 75))
        .filter(Boolean),
      frontierDestId: String(src.frontierDestId || "inbox"),
      frontierApplyApa7: src.frontierApplyApa7 !== false,
      frontierAttachOaPdf: src.frontierAttachOaPdf !== false,
      frontierMd: String(src.frontierMd || ""),
      frontierShowRawMd: Boolean(src.frontierShowRawMd),
      frontierSelectedUids: toSet(src.frontierSelectedUids),
      frontierExpandedAbstracts: toSet(src.frontierExpandedAbstracts),
      frontierItemDestOverrides: toMap(src.frontierItemDestOverrides),
      frontierItemTagOverrides: toMap(src.frontierItemTagOverrides),
      frontierLoading: false,
      frontierLoadingMore: false,
      frontierBatchImporting: false,
      frontierError: "",

      chaserInput: String(src.chaserInput || ""),
      chaserText: String(src.chaserInput || ""),
      chaserQueue: cleanChaserQueue,
      chaserSourceKind: String(src.chaserSourceKind || ""),
      chaserHarvestedSource: src.chaserHarvestedSource || null,
      chaserHarvestedLabel: String(src.chaserHarvestedLabel || ""),
      chaserHarvestMeta: src.chaserHarvestMeta || null,
      chaserSelectedSource: src.chaserSelectedSource || null,
      chaserSelectedPaper: src.chaserSelectedSource || null,
      chaserSourceCleared: Boolean(src.chaserSourceCleared),
      chaserPaperCleared: Boolean(src.chaserSourceCleared),
      chaserLocalFilePath: String(src.chaserLocalFilePath || ""),
      chaserCitedInTextTotal: Number(src.chaserCitedInTextTotal) || 0,
      chaserCitingItem: src.chaserCitingItem || null,
      chaserCitingItemID: Number.isFinite(citingId) ? citingId : null,
      chaserCitingItemKey: String(src.chaserCitingItemKey || ""),
      chaserCitingTitle: String(src.chaserCitingTitle || ""),
      chaserLinkDcRelation: Boolean(src.chaserLinkDcRelation),
      chaserAttachOaPdf: src.chaserAttachOaPdf !== false,
      chaserApplyApa7: src.chaserApplyApa7 !== false,
      chaserDestId: String(src.chaserDestId || "inbox"),
      chaserSort: String(src.chaserSort || "order"),
      chaserLens: String(src.chaserLens || "all"),
      chaserHideOwned: Boolean(src.chaserHideOwned),
      chaserLocalFilter: String(src.chaserLocalFilter || ""),
      chaserActiveDrawer: String(src.chaserActiveDrawer !== undefined ? src.chaserActiveDrawer : "harvest"),
      chaserSelectedIds: toSet(src.chaserSelectedIds),
      chaserExpandedAbstracts: toSet(src.chaserExpandedAbstracts),
      chaserItemDestOverrides: toMap(src.chaserItemDestOverrides),
      chaserItemTagOverrides: toMap(src.chaserItemTagOverrides),
      chaserHarvesting: false,
      chaserBatchVerifying: false,
      chaserBatchImporting: false,
      chaserVerifyingId: "",
      chaserImportingId: "",
      chaserError: "",

      globalImportTags: Array.isArray(src.globalImportTags) ? src.globalImportTags : [],
      uvSkimEnabled: src.uvSkimEnabled !== false,
      uvSkimChannels: Object.assign({ query: true, study: true, methods: true }, src.uvSkimChannels || {}),
      uvSkimCustomTerms: Array.isArray(src.uvSkimCustomTerms) ? src.uvSkimCustomTerms : [],
      uvSkimMutedIds: toSet(src.uvSkimMutedIds),
      uvSkimDismissedIds: toSet(src.uvSkimDismissedIds),
      uvSkimTermEdits: toMap(src.uvSkimTermEdits),

      activeSessionLedger: sanitizeSentinelSessionLedger(src.activeSessionLedger),
      archivedSessionLedgers: filterPlainObjectArray(src.archivedSessionLedgers, 25).map((l) =>
        sanitizeSentinelSessionLedger(l)
      ),
      followUpQueue: filterPlainObjectArray(src.followUpQueue, 400),
      skippedWorks: filterPlainObjectArray(src.skippedWorks, 600),
      hideSkippedWorks: src.hideSkippedWorks !== false,
      autoQueueMissingPdfImports: autoQueueFlag !== false,
      institutionalProxyPrefix: String(src.institutionalProxyPrefix || "").trim(),
    };
  }

  function hasMeaningfulSentinelSession(rawState) {
    if (!rawState || typeof rawState !== "object") return false;
    const works = Array.isArray(rawState.frontierResults) ? rawState.frontierResults.length : 0;
    const hops = Array.isArray(rawState.frontierHistoryStack) ? rawState.frontierHistoryStack.length : 0;
    const refs = Array.isArray(rawState.chaserQueue) ? rawState.chaserQueue.length : 0;
    const query = String(rawState.frontierQuery || "").trim();
    const chInput = String(rawState.chaserInput || rawState.chaserText || "").trim();
    const customUv = Array.isArray(rawState.uvSkimCustomTerms) ? rawState.uvSkimCustomTerms.length : 0;
    const fuLen = Array.isArray(rawState.followUpQueue) ? rawState.followUpQueue.length : 0;
    const skipLen = Array.isArray(rawState.skippedWorks) ? rawState.skippedWorks.length : 0;
    const impLen =
      rawState.activeSessionLedger && Array.isArray(rawState.activeSessionLedger.imports)
        ? rawState.activeSessionLedger.imports.length
        : 0;
    return Boolean(works > 0 || hops > 0 || refs > 0 || query || chInput || customUv > 0 || fuLen > 0 || skipLen > 0 || impLen > 0);
  }

  function summarizeSentinelSessionLabel(rawState) {
    const s = rawState && typeof rawState === "object" ? rawState : {};
    const isChaser = s.activeTab === "chaser" || s.tab === "chaser" || s.discoveryMode === "chaser";
    const works = Array.isArray(s.frontierResults) ? s.frontierResults.length : 0;
    const hops = Array.isArray(s.frontierHistoryStack) ? s.frontierHistoryStack.length : 0;
    const refs = Array.isArray(s.chaserQueue) ? s.chaserQueue.length : 0;

    if (isChaser && (refs > 0 || s.chaserHarvestedLabel || s.chaserInput || s.chaserText)) {
      const srcName =
        String(
          s.chaserHarvestedLabel ||
            (s.chaserHarvestedSource && s.chaserHarvestedSource.displayLabel) ||
            s.chaserCitingTitle ||
            (s.chaserSourceKind === "sample" ? "Sample Bibliography" : "Pasted Bibliography")
        ).trim() || "Bibliography Session";
      const shortSrc = srcName.length > 42 ? srcName.slice(0, 41) + "…" : srcName;
      return shortSrc + " · " + refs + " ref" + (refs === 1 ? "" : "s");
    }

    const topic =
      String(
        (s.frontierCitesWorkId && ("Cited By: " + (s.frontierCitesLabel || s.frontierCitesWorkId))) ||
          (s.frontierReferencedByWorkId && ("References: " + (s.frontierReferencedByLabel || s.frontierReferencedByWorkId))) ||
          s.frontierStudyTag ||
          s.frontierQuery ||
          (refs > 0 ? (s.chaserHarvestedLabel || "Bibliography Session") : "Discovery Session")
      ).trim() || "Discovery Session";
    const shortTopic = topic.length > 40 ? topic.slice(0, 39) + "…" : topic;
    if (works === 0 && refs > 0) {
      return shortTopic + " · " + refs + " ref" + (refs === 1 ? "" : "s");
    }
    return (
      shortTopic +
      " · " +
      works +
      " work" +
      (works === 1 ? "" : "s") +
      (hops > 0 ? (" · " + hops + " hop" + (hops === 1 ? "" : "s")) : "")
    );
  }

  function pruneSentinelSessionSnapshots(snapshots, maxRolling) {
    const list = Array.isArray(snapshots) ? snapshots.filter((x) => x && typeof x === "object" && x.id) : [];
    const cap = typeof maxRolling === "number" && maxRolling > 0 ? maxRolling : 15;
    const pinned = [];
    const rolling = [];
    for (let i = 0; i < list.length; i++) {
      if (list[i].pinned) pinned.push(list[i]);
      else rolling.push(list[i]);
    }
    return pinned.concat(rolling.slice(0, cap));
  }

  function buildSentinelSessionSnapshot(rawState, customTitle, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const serialized = serializeSentinelWorkingSession(rawState, o);
    const title = String(customTitle || "").trim() || summarizeSentinelSessionLabel(serialized);
    const nowIso = o.createdAtISO || serialized.savedAtISO || new Date().toISOString();
    const rand = Math.random().toString(36).slice(2, 7);
    return {
      id: o.id || ("snap_" + Date.now().toString(36) + "_" + rand),
      title,
      createdAtISO: nowIso,
      pinned: Boolean(o.pinned),
      activeTab: serialized.activeTab,
      worksCount: serialized.frontierResults.length,
      hopsCount: serialized.frontierHistoryStack.length,
      refsCount: serialized.chaserQueue.length,
      session: serialized,
    };
  }

  // ── [B-3] Broken Linked-Attachment File Scanner & Dry-Run Path Prefix Relinker ──

  function extractLinkedPathDirAndFilename(rawLinkedPath, fallbackFilename) {
    const raw = String(rawLinkedPath || "").trim();
    if (!raw) {
      return {
        filename: String(fallbackFilename || "").trim(),
        normalizedDir: "",
        rawDir: "",
        separator: "/",
      };
    }
    const isWin =
      /^[A-Za-z]:\\/.test(raw) ||
      /^\\\\/.test(raw) ||
      (raw.indexOf("\\") !== -1 && raw.indexOf("/") === -1);
    const separator = isWin ? "\\" : "/";
    const slashPath = raw.replace(/\\+/g, "/");
    const lastSlash = slashPath.lastIndexOf("/");
    let filename = "";
    let normalizedDir = "";
    if (lastSlash >= 0) {
      filename = slashPath.slice(lastSlash + 1).trim();
      normalizedDir = lastSlash === 0 ? "/" : slashPath.slice(0, lastSlash);
      if (/^[A-Za-z]:$/.test(normalizedDir)) normalizedDir += "/";
    } else if (/^attachments:/i.test(slashPath)) {
      filename = slashPath.slice("attachments:".length).trim();
      normalizedDir = "attachments:";
    } else {
      filename = slashPath.trim();
      normalizedDir = "";
    }
    const lastNativeSep = Math.max(raw.lastIndexOf("\\"), raw.lastIndexOf("/"));
    const rawDir = lastNativeSep > 0
      ? raw.slice(0, lastNativeSep)
      : lastNativeSep === 0
      ? raw.slice(0, 1)
      : (/^attachments:/i.test(raw) ? "attachments:" : "");
    return {
      filename: filename || String(fallbackFilename || "").trim(),
      normalizedDir,
      rawDir,
      separator,
    };
  }

  function detectBrokenLinkedAttachments(items) {
    const list = Array.isArray(items) ? items : [];
    const out = [];
    const seen = new Set();

    const inspectAttachment = (att, parentItem) => {
      if (!att || typeof att !== "object") return;
      const linkedPath = String(att.linkedPath || att.filePath || att.path || "").trim();
      const explicitNonLinked = att.linkMode === 0 || att.linkMode === 1 || att.linkMode === 3;
      const isLinked =
        att.linkMode === 2 ||
        att.linkMode === "linked_file" ||
        att.isLinkedFile === true ||
        (Boolean(linkedPath) && !explicitNonLinked);
      const isMissing = att.fileExists === false || att.missingOnDisk === true;
      if (!isLinked || !isMissing) return;

      const p = parentItem && typeof parentItem === "object" ? parentItem : {};
      const parentKey = String(att.parentKey || att.parentItem || p.key || p.itemKey || "").trim();
      const parentTitle = String(att.parentTitle || p.title || att.title || "").trim();
      const parentCitekey = String(att.parentCitekey || p.citekey || p.citationKey || att.citekey || "")
        .trim()
        .replace(/^@+/, "");
      const attachmentKey = String(att.attachmentKey || (parentItem ? att.key : (att.key || "")) || "").trim();
      const attachmentId =
        att.attachmentId !== undefined && att.attachmentId !== null
          ? att.attachmentId
          : att.id !== undefined && att.id !== null
          ? att.id
          : null;
      const libraryScope = String(att.libraryScope || p.libraryScope || "users/0");
      const parsedPath = extractLinkedPathDirAndFilename(linkedPath, att.filename);
      const dedupId =
        libraryScope +
        "::" +
        (attachmentKey || (attachmentId !== null ? "id:" + String(attachmentId) : "") || linkedPath);
      if (dedupId && seen.has(dedupId)) return;
      if (dedupId) seen.add(dedupId);

      out.push({
        parentKey,
        parentTitle,
        parentCitekey,
        attachmentKey,
        attachmentId,
        linkedPath,
        filename: parsedPath.filename,
        normalizedDir: parsedPath.normalizedDir,
        libraryScope,
      });
    };

    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (!it || typeof it !== "object") continue;
      if (Array.isArray(it.attachments) && it.attachments.length > 0) {
        for (let j = 0; j < it.attachments.length; j++) {
          inspectAttachment(it.attachments[j], it);
        }
      }
      const isDirectAttachment =
        String(it.itemType || "") === "attachment" ||
        it.linkMode === 2 ||
        it.isLinkedFile === true ||
        (Boolean(it.linkedPath) && (it.fileExists === false || it.missingOnDisk === true) && !Array.isArray(it.attachments));
      if (isDirectAttachment) {
        inspectAttachment(it, null);
      }
    }
    return out;
  }

  function inferBrokenPathPrefixSuggestions(brokenEntries) {
    const rawList = Array.isArray(brokenEntries) ? brokenEntries : [];
    const entries =
      rawList.length > 0 &&
      rawList[0] &&
      typeof rawList[0] === "object" &&
      rawList[0].linkedPath === undefined &&
      Array.isArray(rawList[0].attachments)
        ? detectBrokenLinkedAttachments(rawList)
        : rawList;
    const buckets = new Map();

    for (let i = 0; i < entries.length; i++) {
      const ent = entries[i];
      if (!ent || typeof ent !== "object") continue;
      const lp = String(ent.linkedPath || ent.oldPath || "").trim();
      if (!lp) continue;
      const info = extractLinkedPathDirAndFilename(lp, ent.filename);
      if (!info.normalizedDir) continue;

      let bucketKey = "";
      let rootType = "posix";
      let dirSegments = [];
      if (/^attachments:/i.test(lp)) {
        rootType = "attachments";
        const after = lp.slice("attachments:".length).replace(/\\+/g, "/");
        const lastS = after.lastIndexOf("/");
        dirSegments = lastS > 0 ? after.slice(0, lastS).split("/").filter(Boolean) : [];
        bucketKey = "att:attachments:" + (dirSegments[0] ? dirSegments[0].toLowerCase() : "");
      } else if (/^\\\\/.test(lp)) {
        rootType = "unc";
        const parts = info.normalizedDir.replace(/^\/+/, "").split("/").filter(Boolean);
        dirSegments = parts;
        bucketKey = "unc:" + (parts[0] || "").toLowerCase() + "/" + (parts[1] || "").toLowerCase();
      } else if (/^[A-Za-z]:[\\/]/.test(lp)) {
        rootType = "win";
        const parts = info.normalizedDir.split("/").filter(Boolean);
        dirSegments = parts;
        const drive = (parts[0] || "").toLowerCase();
        const s1 = (parts[1] || "").toLowerCase();
        const s2 = (parts[2] || "").toLowerCase();
        bucketKey = s1 === "users" && s2 ? ("win:" + drive + "/users/" + s2) : ("win:" + drive + "/" + s1);
      } else if (info.normalizedDir.indexOf("/") === 0) {
        rootType = "posix";
        const parts = info.normalizedDir.split("/").filter(Boolean);
        dirSegments = parts;
        const top = (parts[0] || "");
        const second = (parts[1] || "");
        const multiTenantTop = /^(?:home|Users|mnt|media|Volumes|var|srv|run)$/i.test(top);
        bucketKey = multiTenantTop && second ? ("posix:/" + top + "/" + second) : ("posix:/" + top);
      } else {
        rootType = "rel";
        dirSegments = info.normalizedDir.split("/").filter(Boolean);
        bucketKey = "rel:" + (dirSegments[0] || "");
      }

      if (!buckets.has(bucketKey)) {
        buckets.set(bucketKey, {
          rootType,
          separator: info.separator,
          commonSegments: dirSegments.slice(),
          entries: [],
        });
      } else {
        const b = buckets.get(bucketKey);
        const nextCommon = [];
        const maxLen = Math.min(b.commonSegments.length, dirSegments.length);
        for (let k = 0; k < maxLen; k++) {
          const same =
            rootType === "win" || rootType === "unc"
              ? b.commonSegments[k].toLowerCase() === dirSegments[k].toLowerCase()
              : b.commonSegments[k] === dirSegments[k];
          if (!same) break;
          nextCommon.push(b.commonSegments[k]);
        }
        b.commonSegments = nextCommon;
      }
      buckets.get(bucketKey).entries.push(ent);
    }

    const suggestions = [];
    buckets.forEach((b) => {
      if (!b.entries.length) return;
      let prefix = "";
      let normalizedPrefix = "";
      if (b.rootType === "attachments") {
        const sub = b.commonSegments.join("/");
        prefix = "attachments:" + (sub ? sub + "/" : "");
        normalizedPrefix = prefix;
      } else if (b.rootType === "unc") {
        if (b.commonSegments.length < 2) return;
        prefix = "\\\\" + b.commonSegments.join("\\") + "\\";
        normalizedPrefix = "//" + b.commonSegments.join("/") + "/";
      } else if (b.rootType === "win") {
        if (!b.commonSegments.length) return;
        prefix = b.commonSegments.join(b.separator) + b.separator;
        normalizedPrefix = b.commonSegments.join("/") + "/";
      } else if (b.rootType === "posix") {
        if (!b.commonSegments.length) return;
        prefix = "/" + b.commonSegments.join("/") + "/";
        normalizedPrefix = prefix;
      } else {
        if (!b.commonSegments.length) return;
        prefix = b.commonSegments.join(b.separator) + b.separator;
        normalizedPrefix = b.commonSegments.join("/") + "/";
      }
      suggestions.push({
        prefix,
        findPrefix: prefix,
        normalizedPrefix,
        separator: b.separator,
        isWindows: b.rootType === "win" || b.rootType === "unc",
        count: b.entries.length,
        samplePaths: b.entries.slice(0, 3).map((e) => String(e.linkedPath || "")),
        attachmentKeys: b.entries.map((e) => String(e.attachmentKey || "")).filter(Boolean),
      });
    });

    suggestions.sort((a, c) => (c.count - a.count) || a.prefix.localeCompare(c.prefix));
    return suggestions;
  }

  function hasPathTraversalSegment(rawPath) {
    const s = String(rawPath || "");
    if (!s || /[\x00-\x1F\x7F]/.test(s)) return true;
    const norm = s.replace(/^attachments:/i, "").replace(/\\/g, "/");
    const segs = norm.split("/");
    for (let i = 0; i < segs.length; i++) {
      if (segs[i] === "..") return true;
    }
    return false;
  }

  function previewLinkedAttachmentPathRelink(brokenEntries, findPrefix, replacePrefix) {
    const list = Array.isArray(brokenEntries) ? brokenEntries.filter((e) => e && typeof e === "object") : [];
    const findRaw = String(findPrefix == null ? "" : findPrefix).trim();
    const repRaw = String(replacePrefix == null ? "" : replacePrefix).trim();
    const invalidInputs =
      !findRaw ||
      !repRaw ||
      hasPathTraversalSegment(findRaw) ||
      hasPathTraversalSegment(repRaw);

    const findSlash = findRaw.replace(/\\/g, "/").replace(/\/+$/, "");
    const bareRootRejected = !invalidInputs && findSlash === "";

    const targetIsPosix = repRaw.indexOf("/") === 0;
    const targetIsWin = /^[A-Za-z]:\\/.test(repRaw) || /^\\\\/.test(repRaw);
    const targetIsWinForward = !targetIsWin && /^[A-Za-z]:\//.test(repRaw);
    const isCaseInsensitiveSource = /^[A-Za-z]:/.test(findSlash) || /^\/\//.test(findSlash);

    const previews = [];
    let matchedCount = 0;

    for (let i = 0; i < list.length; i++) {
      const ent = list[i];
      const oldPath = String(ent.linkedPath || ent.oldPath || ent.path || "").trim();
      const attachmentKey = String(ent.attachmentKey || ent.key || "");
      const attachmentId =
        ent.attachmentId !== undefined && ent.attachmentId !== null
          ? ent.attachmentId
          : ent.id !== undefined && ent.id !== null
          ? ent.id
          : null;

      if (invalidInputs || bareRootRejected || !oldPath) {
        previews.push({
          attachmentKey,
          attachmentId,
          oldPath,
          newPath: oldPath,
          changed: false,
        });
        continue;
      }

      const oldSlash = oldPath.replace(/\\/g, "/");
      let prefixMatches = false;
      let remainder = "";

      if (/^attachments:/i.test(findSlash)) {
        const matchHead =
          oldSlash.slice(0, findSlash.length).toLowerCase() === findSlash.toLowerCase() &&
          (findSlash.toLowerCase() === "attachments:" ||
            oldSlash.length === findSlash.length ||
            oldSlash.charAt(findSlash.length) === "/");
        if (matchHead) {
          prefixMatches = true;
          remainder = oldSlash.slice(findSlash.length).replace(/^\/+/, "");
        }
      } else {
        const headOld = oldSlash.slice(0, findSlash.length);
        const headEq = isCaseInsensitiveSource
          ? headOld.toLowerCase() === findSlash.toLowerCase()
          : headOld === findSlash;
        const atBoundary =
          oldSlash.length === findSlash.length || oldSlash.charAt(findSlash.length) === "/";
        if (headEq && atBoundary) {
          prefixMatches = true;
          remainder = oldSlash.slice(findSlash.length).replace(/^\/+/, "");
        }
      }

      if (!prefixMatches) {
        previews.push({
          attachmentKey,
          attachmentId,
          oldPath,
          newPath: oldPath,
          changed: false,
        });
        continue;
      }

      let repBase = repRaw;
      if (!/^attachments:$/i.test(repBase)) {
        repBase = repBase.replace(/[\\/]+$/, "");
      }
      let nextPath = "";
      if (targetIsPosix) {
        const baseClean = repBase || "/";
        nextPath = remainder
          ? ((baseClean === "/" ? "" : baseClean) + "/" + remainder)
          : baseClean;
        nextPath = nextPath.replace(/\\/g, "/").replace(/\/{2,}/g, "/");
      } else if (targetIsWin) {
        const isUnc = /^\\\\/.test(repRaw);
        const body = (remainder ? (repBase + "\\" + remainder) : repBase)
          .replace(/^\\+/, "")
          .replace(/\//g, "\\")
          .replace(/\\{2,}/g, "\\");
        nextPath = (isUnc ? "\\\\" : "") + body;
      } else if (targetIsWinForward) {
        nextPath = (remainder ? (repBase + "/" + remainder) : repBase)
          .replace(/\\/g, "/")
          .replace(/\/{2,}/g, "/");
      } else if (/^attachments:/i.test(repRaw)) {
        const cleanAttBase = repRaw.replace(/\\/g, "/").replace(/\/+$/, "");
        const joiner = /^attachments:$/i.test(cleanAttBase) ? "" : "/";
        nextPath = remainder ? (cleanAttBase + joiner + remainder.replace(/\\/g, "/")) : cleanAttBase;
      } else {
        const sep = oldPath.indexOf("\\") !== -1 && oldPath.indexOf("/") === -1 ? "\\" : "/";
        nextPath = remainder ? (repBase + sep + remainder.replace(/[\\/]/g, sep)) : repBase;
      }

      if (!nextPath || hasPathTraversalSegment(nextPath)) {
        previews.push({
          attachmentKey,
          attachmentId,
          oldPath,
          newPath: oldPath,
          changed: false,
        });
        continue;
      }

      const changed = nextPath !== oldPath;
      if (changed) matchedCount++;
      previews.push({
        attachmentKey,
        attachmentId,
        oldPath,
        newPath: nextPath,
        changed,
      });
    }

    return {
      totalBroken: list.length,
      matchedCount,
      previews,
    };
  }

  // ── [B-4] Scanned / Image-Only PDF Hygiene Detector ────────────────────────

  function isLikelyScannedImageOnlyPdf(meta) {
    if (!meta || typeof meta !== "object") return false;
    const hasExplicitFalseLayer = meta.hasTextLayer === false;
    const hasExplicitTrueLayer = meta.hasTextLayer === true;
    const hasCharProbe =
      meta.extractedCharCount !== null &&
      meta.extractedCharCount !== undefined &&
      meta.extractedCharCount !== "" &&
      Number.isFinite(Number(meta.extractedCharCount));
    const charCount = hasCharProbe ? Math.max(0, Number(meta.extractedCharCount)) : null;
    const hasPageProbe =
      meta.pageCount !== null &&
      meta.pageCount !== undefined &&
      meta.pageCount !== "" &&
      Number.isFinite(Number(meta.pageCount));
    const pageCount = hasPageProbe ? Math.max(0, Math.floor(Number(meta.pageCount))) : 0;
    const hasSizeProbe =
      meta.fileSizeBytes !== null &&
      meta.fileSizeBytes !== undefined &&
      meta.fileSizeBytes !== "" &&
      Number.isFinite(Number(meta.fileSizeBytes));
    const fileSizeBytes = hasSizeProbe ? Math.max(0, Number(meta.fileSizeBytes)) : 0;

    // Never false-flag unprobed items
    if (!hasCharProbe && !hasExplicitFalseLayer) return false;
    if (hasExplicitTrueLayer && (!hasCharProbe || (pageCount >= 2 && charCount >= 45))) {
      return false;
    }

    const qualifiesSizeOrPages = pageCount >= 2 || (fileSizeBytes > 100000 && hasExplicitFalseLayer);
    if (!qualifiesSizeOrPages) return false;

    if (hasCharProbe) {
      return charCount < 45;
    }
    return hasExplicitFalseLayer;
  }

  function detectScannedImageOnlyPdfs(items) {
    const list = Array.isArray(items) ? items : [];
    const out = [];
    const seen = new Set();

    const pushScannedRecord = (src, parentItem) => {
      if (!src || typeof src !== "object") return;
      const p = parentItem && typeof parentItem === "object" ? parentItem : null;
      const contentType = String(src.contentType || "").toLowerCase();
      const filename = String(src.filename || "").trim();
      if (p) {
        const isNonPdfAttachment =
          (contentType && contentType.indexOf("pdf") === -1) ||
          (!contentType && filename && !/\.pdf$/i.test(filename) && src.hasPdf !== true);
        if (isNonPdfAttachment && src.ocrNeeded !== true && src.hasTextLayer !== false) return;
      }

      const mergedMeta = {
        pageCount: src.pageCount !== undefined ? src.pageCount : (p ? p.pageCount : undefined),
        extractedCharCount:
          src.extractedCharCount !== undefined ? src.extractedCharCount : (p ? p.extractedCharCount : undefined),
        hasTextLayer: src.hasTextLayer !== undefined ? src.hasTextLayer : (p ? p.hasTextLayer : undefined),
        fileSizeBytes: src.fileSizeBytes !== undefined ? src.fileSizeBytes : (p ? p.fileSizeBytes : undefined),
      };
      const hasPageOrSize =
        (mergedMeta.pageCount !== undefined && mergedMeta.pageCount !== null && mergedMeta.pageCount !== "") ||
        (mergedMeta.fileSizeBytes !== undefined && mergedMeta.fileSizeBytes !== null && mergedMeta.fileSizeBytes !== "");
      const explicitOcrFlag = src.ocrNeeded === true || Boolean(!p && src.isScannedPdf === true);
      const bareNoTextTelemetry = mergedMeta.hasTextLayer === false && !hasPageOrSize && mergedMeta.extractedCharCount == null;
      const flagged =
        (explicitOcrFlag && mergedMeta.hasTextLayer !== true) ||
        bareNoTextTelemetry ||
        isLikelyScannedImageOnlyPdf(mergedMeta);
      if (!flagged) return;

      const parentKey = p
        ? String(src.parentKey || p.key || p.itemKey || "").trim()
        : String(src.parentKey || src.key || src.itemKey || "").trim();
      const attachmentKey = p
        ? String(src.attachmentKey || src.key || "").trim()
        : String(src.attachmentKey || "").trim();
      const attachmentId = p
        ? (src.attachmentId != null ? src.attachmentId : (src.id != null ? src.id : null))
        : (src.attachmentId != null ? src.attachmentId : null);
      const libraryScope = String(src.libraryScope || (p && p.libraryScope) || "users/0");
      const dedupKey =
        libraryScope +
        "::" +
        (attachmentKey || (attachmentId != null ? "att:" + attachmentId : "") || parentKey || String(src.id || filename));
      if (dedupKey && seen.has(dedupKey)) return;
      if (dedupKey) seen.add(dedupKey);

      out.push({
        id: String((p && (p.id || p.key)) || src.id || src.key || ""),
        key: String((p && (p.key || p.itemKey)) || src.key || src.itemKey || ""),
        parentKey,
        attachmentKey,
        attachmentId,
        libraryScope,
        citekey: String((p && (p.citekey || p.citationKey)) || src.citekey || "").trim().replace(/^@+/, ""),
        title: String((p && p.title) || src.title || filename || "").trim(),
        creators: String((p && typeof p.creators === "string" ? p.creators : src.creators) || "").trim(),
        year: String((p && p.year) || src.year || "").trim(),
        filename,
        linkedPath: String(src.linkedPath || src.filePath || "").trim(),
        pageCount:
          mergedMeta.pageCount != null && mergedMeta.pageCount !== "" && Number.isFinite(Number(mergedMeta.pageCount))
            ? Math.max(0, Math.floor(Number(mergedMeta.pageCount)))
            : null,
        extractedCharCount:
          mergedMeta.extractedCharCount != null &&
          mergedMeta.extractedCharCount !== "" &&
          Number.isFinite(Number(mergedMeta.extractedCharCount))
            ? Math.max(0, Number(mergedMeta.extractedCharCount))
            : null,
        hasTextLayer: mergedMeta.hasTextLayer === false ? false : (mergedMeta.hasTextLayer === true ? true : null),
        fileSizeBytes:
          mergedMeta.fileSizeBytes != null &&
          mergedMeta.fileSizeBytes !== "" &&
          Number.isFinite(Number(mergedMeta.fileSizeBytes))
            ? Math.max(0, Number(mergedMeta.fileSizeBytes))
            : null,
        ocrNeeded: true,
      });
    };

    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (!it || typeof it !== "object") continue;
      const beforeCount = out.length;
      if (Array.isArray(it.attachments) && it.attachments.length > 0) {
        for (let j = 0; j < it.attachments.length; j++) {
          pushScannedRecord(it.attachments[j], it);
        }
      }
      if (out.length === beforeCount) {
        pushScannedRecord(it, null);
      }
    }
    return out;
  }

  // ── [B-6] Fuzzy Tag Consolidation & Publisher Auto-Tag Audit ───────────────

  const INVARIANT_SINGULAR_TAG_WORDS = new Set([
    "ethics", "physics", "mathematics", "statistics", "economics", "linguistics", "politics",
    "pediatrics", "geriatrics", "genetics", "genomics", "proteomics", "metabolomics",
    "informatics", "bioinformatics", "robotics", "acoustics", "optics", "kinetics",
    "dynamics", "thermodynamics", "cybernetics", "semiotics", "hermeneutics", "metaphysics",
    "epistemology", "analytics", "semantics", "pragmatics", "phonetics", "logistics",
    "news", "series", "species", "means", "data", "media", "corpus", "status", "consensus",
    "bias", "atlas", "canvas", "focus", "locus", "apparatus", "nexus", "praxis", "axis",
  ]);

  const IRREGULAR_PLURAL_TAG_MAP = new Map([
    ["analyses", "analysis"],
    ["theses", "thesis"],
    ["hypotheses", "hypothesis"],
    ["syntheses", "synthesis"],
    ["parentheses", "parenthesis"],
    ["crises", "crisis"],
    ["matrices", "matrix"],
    ["indices", "index"],
    ["appendices", "appendix"],
  ]);

  function foldSingleTagWordSingular(rawWord) {
    let w = String(rawWord || "").toLowerCase().trim();
    if (!w) return "";
    if (typeof w.normalize === "function") {
      w = w.normalize("NFC");
    }
    if (w.length < 4 || /\d/.test(w)) return w;
    if (INVARIANT_SINGULAR_TAG_WORDS.has(w)) return w;
    if (IRREGULAR_PLURAL_TAG_MAP.has(w)) return IRREGULAR_PLURAL_TAG_MAP.get(w);
    if (w.length >= 5 && /[^aeiou]ies$/.test(w)) {
      return w.slice(0, -3) + "y";
    }
    if (w.length >= 5 && /(?:ches|shes|xes|zes|sses)$/.test(w)) {
      return w.slice(0, -2);
    }
    if (w.length >= 4 && w.slice(-1) === "s" && !/(?:ss|us|is|as|os)$/.test(w)) {
      return w.slice(0, -1);
    }
    return w;
  }

  function computeFuzzyTagFoldSpec(rawTagStr) {
    const trimmed = String(rawTagStr || "").trim();
    if (!trimmed) return null;
    const hasHash = trimmed.charAt(0) === "#";
    const body = trimmed.replace(/^#+/, "").trim();
    if (!body) return null;

    // Preserve hierarchical "/" path levels and ALL digits so #tier/1 vs #tier/2 and #ai1 vs #ai2 never merge
    const rawPathLevels = body.split("/");
    const foldedLevels = [];
    const slugLevels = [];
    let multiTokenLevelCount = 0;

    for (let li = 0; li < rawPathLevels.length; li++) {
      const seg = rawPathLevels[li].trim();
      if (!seg) return null;
      const rawTokens = seg
        .split(/[\s\-_.:,+&]+/)
        .map((t) => t.replace(/[^\p{L}\p{N}]/gu, ""))
        .filter(Boolean);
      if (!rawTokens.length) return null;
      if (rawTokens.length > 1) multiTokenLevelCount++;
      const singTokens = rawTokens.map(foldSingleTagWordSingular).filter(Boolean);
      if (!singTokens.length) return null;
      foldedLevels.push(singTokens.join(""));
      slugLevels.push(singTokens.join("-"));
    }

    const foldedKey = foldedLevels.join("/");
    const compactAlphaNum = foldedKey.replace(/\//g, "");
    // Guard short tokens (< 5 chars) and pure numbers
    if (compactAlphaNum.length < 5) return null;
    if (!/\p{L}/u.test(compactAlphaNum)) return null;
    if (/^\d+$/.test(compactAlphaNum)) return null;

    return {
      foldedKey,
      kebabSlug: slugLevels.join("/"),
      hasHash,
      hasExplicitWordBoundaries: multiTokenLevelCount > 0 || /[\s\-_]/.test(body),
      lowerBody: body.toLowerCase(),
    };
  }

  function detectFuzzyTagClusters(items, opts) {
    const list = Array.isArray(items) ? items : [];
    const o = opts && typeof opts === "object" ? opts : {};
    const includeCaseOnly = o.includeCaseOnly === true;
    const buckets = new Map();

    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (!it || typeof it !== "object") continue;
      const itemKey = String(it.key || it.id || "");
      const rawTags = Array.isArray(it.tags)
        ? it.tags
        : (Array.isArray(it.rawTags) ? it.rawTags : []);
      for (let t = 0; t < rawTags.length; t++) {
        const entry = rawTags[t];
        const tagStr = String(typeof entry === "string" ? entry : (entry && entry.tag) || "").trim();
        if (!tagStr) continue;
        const spec = computeFuzzyTagFoldSpec(tagStr);
        if (!spec) continue;

        if (!buckets.has(spec.foldedKey)) {
          buckets.set(spec.foldedKey, {
            counts: new Map(),
            specs: new Map(),
            lowerSet: new Set(),
            itemKeys: new Set(),
            hashCount: 0,
            bareCount: 0,
          });
        }
        const b = buckets.get(spec.foldedKey);
        b.counts.set(tagStr, (b.counts.get(tagStr) || 0) + 1);
        b.specs.set(tagStr, spec);
        b.lowerSet.add(tagStr.toLowerCase());
        if (spec.hasHash) b.hashCount++;
        else b.bareCount++;
        if (itemKey) b.itemKeys.add(itemKey);
      }
    }

    const clusters = [];
    buckets.forEach((b, foldedKey) => {
      if (b.counts.size < 2) return;
      const isCaseOnly = b.lowerSet.size < 2;
      if (isCaseOnly && !includeCaseOnly) return;

      const variants = [];
      b.counts.forEach((count, tag) => variants.push({ tag, count }));
      variants.sort((a, c) => (c.count - a.count) || a.tag.localeCompare(c.tag));

      // Pick best kebab-case singular slug from multi-token variants (falling back to top variant's slug)
      let bestKebabSlug = "";
      for (let i = 0; i < variants.length; i++) {
        const sp = b.specs.get(variants[i].tag);
        if (sp && sp.hasExplicitWordBoundaries) {
          bestKebabSlug = sp.kebabSlug;
          break;
        }
      }
      if (!bestKebabSlug) {
        const firstSpec = b.specs.get(variants[0].tag);
        bestKebabSlug = firstSpec ? firstSpec.kebabSlug : variants[0].tag.replace(/^#+/, "").toLowerCase();
      }

      const useHashPrefix = o.preferHashPrefix === true || b.hashCount > 0;
      const canonicalTag = (useHashPrefix ? "#" : "") + bestKebabSlug;
      const suggestedTag = "#" + bestKebabSlug;
      const totalUses = variants.reduce((acc, v) => acc + v.count, 0);

      clusters.push({
        canonicalKey: foldedKey,
        lowerKey: foldedKey,
        clusterKind: isCaseOnly ? "case" : "fuzzy",
        canonicalTag,
        suggestedTag,
        variants,
        totalUses,
        itemKeys: Array.from(b.itemKeys),
      });
    });

    clusters.sort((a, c) => (c.totalUses - a.totalUses) || a.canonicalKey.localeCompare(c.canonicalKey));
    return clusters;
  }

  const APORIA_PROTECTED_WORKFLOW_TAG_RE = /^#?(?:prisma\/|tier\/|stance\/|tnt-|tpt-|slot-\d)/i;

  function addProtectedTagCandidates(targetSet, source) {
    if (!source || !targetSet) return;
    const addOne = (val) => {
      const s = String(val || "").trim();
      if (!s) return;
      targetSet.add(s.toLowerCase());
      targetSet.add(s.replace(/^#+/, "").toLowerCase());
    };
    if (source instanceof Set) {
      source.forEach((v) => addOne(typeof v === "string" ? v : v && v.tag));
    } else if (source instanceof Map) {
      source.forEach((v, k) => {
        if (typeof k === "string" && k.trim() && !/^\d+$/.test(k.trim())) addOne(k);
        if (v && typeof v === "object" && (v.name || v.tag)) addOne(v.name || v.tag);
        else if (typeof v === "string" && !/^#[0-9a-f]{3,8}$/i.test(v)) addOne(v);
      });
    } else if (Array.isArray(source)) {
      for (let i = 0; i < source.length; i++) {
        const el = source[i];
        if (typeof el === "string") addOne(el);
        else if (el && typeof el === "object") addOne(el.tag || el.name || "");
      }
    } else if (typeof source === "object") {
      const keys = Object.keys(source);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const v = source[k];
        if (k && !/^\d+$/.test(k) && v) addOne(k);
        if (v && typeof v === "object" && (v.name || v.tag)) addOne(v.name || v.tag);
      }
    }
  }

  function isProtectedAutoTag(tagName, protectedLowerSet, entryMeta) {
    const clean = String(tagName || "").trim();
    if (!clean) return false;
    if (APORIA_PROTECTED_WORKFLOW_TAG_RE.test(clean)) return true;
    if (entryMeta && typeof entryMeta === "object") {
      if (Boolean(entryMeta.color) || Boolean(entryMeta.pinned) || entryMeta.position !== undefined) {
        return true;
      }
    }
    if (protectedLowerSet && protectedLowerSet.size > 0) {
      const low = clean.toLowerCase();
      if (protectedLowerSet.has(low) || protectedLowerSet.has(low.replace(/^#+/, ""))) {
        return true;
      }
    }
    return false;
  }

  function detectPublisherAutoTags(items, opts) {
    const list = Array.isArray(items) ? items : [];
    const o = opts && typeof opts === "object" ? opts : {};
    const protectedLower = new Set();
    addProtectedTagCandidates(protectedLower, o.coloredTags);
    addProtectedTagCandidates(protectedLower, o.pinnedTags);
    addProtectedTagCandidates(protectedLower, o.protectedTags);
    addProtectedTagCandidates(protectedLower, o.tagColors);
    const buckets = new Map();

    const recordTag = (tagName, isAuto, itemKey, entryMeta) => {
      const clean = String(tagName || "").trim();
      if (!clean) return;
      if (isProtectedAutoTag(clean, protectedLower, entryMeta)) {
        protectedLower.add(clean.toLowerCase());
        protectedLower.add(clean.replace(/^#+/, "").toLowerCase());
        return;
      }
      if (!buckets.has(clean)) {
        buckets.set(clean, {
          autoItemKeys: new Set(),
          manualItemKeys: new Set(),
          autoOccurrences: 0,
        });
      }
      const b = buckets.get(clean);
      if (isAuto) {
        b.autoOccurrences++;
        b.autoItemKeys.add(itemKey || ("anon_" + b.autoOccurrences));
      } else if (itemKey) {
        b.manualItemKeys.add(itemKey);
      }
    };

    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (!it || typeof it !== "object") continue;
      const itemKey = String(it.key || it.id || ("item_" + i));
      const seenOnItem = new Set();
      addProtectedTagCandidates(protectedLower, it.coloredTags);
      addProtectedTagCandidates(protectedLower, it.pinnedTags);
      addProtectedTagCandidates(protectedLower, it.tagColors);

      const tagTypesLookup = new Map();
      if (it.tagTypes instanceof Map) {
        it.tagTypes.forEach((tp, tg) => tagTypesLookup.set(String(tg || "").trim(), Number(tp)));
      } else if (Array.isArray(it.tagTypes)) {
        for (let k = 0; k < it.tagTypes.length; k++) {
          const entry = it.tagTypes[k];
          if (entry && typeof entry === "object" && entry.tag) {
            if (entry.color || entry.pinned || entry.position !== undefined) {
              addProtectedTagCandidates(protectedLower, [entry.tag]);
            }
            tagTypesLookup.set(String(entry.tag).trim(), Number(entry.type));
          }
        }
      } else if (it.tagTypes && typeof it.tagTypes === "object") {
        const tKeys = Object.keys(it.tagTypes);
        for (let k = 0; k < tKeys.length; k++) {
          tagTypesLookup.set(tKeys[k].trim(), Number(it.tagTypes[tKeys[k]]));
        }
      }

      if (Array.isArray(it.rawTags)) {
        for (let r = 0; r < it.rawTags.length; r++) {
          const rt = it.rawTags[r];
          if (!rt || typeof rt !== "object") continue;
          const tg = String(rt.tag || "").trim();
          if (!tg) continue;
          seenOnItem.add(tg);
          recordTag(tg, Number(rt.type) === 1, itemKey, rt);
        }
      }

      if (Array.isArray(it.tags)) {
        for (let t = 0; t < it.tags.length; t++) {
          const entry = it.tags[t];
          if (entry && typeof entry === "object") {
            const tg = String(entry.tag || "").trim();
            if (!tg) continue;
            if (entry.color || entry.pinned || entry.position !== undefined) {
              addProtectedTagCandidates(protectedLower, [tg]);
            }
            if (seenOnItem.has(tg)) continue;
            seenOnItem.add(tg);
            const tp = entry.type !== undefined ? Number(entry.type) : tagTypesLookup.get(tg);
            recordTag(tg, tp === 1, itemKey, entry);
          } else if (typeof entry === "string" && tagTypesLookup.size > 0) {
            const tg = entry.trim();
            if (!tg || seenOnItem.has(tg)) continue;
            seenOnItem.add(tg);
            if (tagTypesLookup.has(tg)) {
              recordTag(tg, tagTypesLookup.get(tg) === 1, itemKey, null);
            }
          }
        }
      }

      if (tagTypesLookup.size > 0) {
        tagTypesLookup.forEach((tp, tg) => {
          if (tg && !seenOnItem.has(tg)) {
            seenOnItem.add(tg);
            recordTag(tg, tp === 1, itemKey, null);
          }
        });
      }
    }

    const out = [];
    buckets.forEach((b, tag) => {
      if (b.autoItemKeys.size === 0) return;
      if (isProtectedAutoTag(tag, protectedLower, null)) return;
      out.push({
        tag,
        lowerKey: tag.toLowerCase(),
        type: 1,
        count: b.autoItemKeys.size,
        itemCount: b.autoItemKeys.size,
        totalOccurrences: b.autoOccurrences,
        alsoManualCount: b.manualItemKeys.size,
        itemKeys: Array.from(b.autoItemKeys).filter((k) => k.indexOf("anon_") !== 0),
      });
    });

    out.sort((a, c) => (c.itemCount - a.itemCount) || a.tag.localeCompare(c.tag));
    return out;
  }

  // ── [B-2] "What's Missing From My Collection?" Co-Citation Frequency Ranker ──

  function normalizeCoCitationReferenceEntry(rawRef, opts) {
    if (!rawRef) return null;
    const o = opts && typeof opts === "object" ? opts : {};
    let ref = rawRef;
    if (typeof rawRef === "string") {
      const parsedStr = parseSelectedReferenceText(rawRef);
      if (!parsedStr || (!parsedStr.doi && !parsedStr.titleQuery && !parsedStr.cleaned)) return null;
      ref = Object.assign({}, buildFallbackCandidateFromParsedEntry(parsedStr, o), {
        firstAuthor: parsedStr.firstAuthor || "",
      });
    } else if (typeof rawRef === "object") {
      if (rawRef.verifiedCandidate && typeof rawRef.verifiedCandidate === "object") {
        ref = Object.assign({}, rawRef, rawRef.verifiedCandidate);
      } else if (rawRef.cleaned !== undefined && !rawRef.title && !rawRef.display_name) {
        const fb = buildFallbackCandidateFromParsedEntry(rawRef, o);
        ref = Object.assign({}, fb, {
          doi: fb.doi || rawRef.doi || "",
          firstAuthor: rawRef.firstAuthor || (fb.creators && fb.creators[0] && fb.creators[0].lastName) || "",
          year: fb.year || rawRef.year || "",
          existingItem: rawRef.existingItem || fb.existingItem || null,
        });
      }
    } else {
      return null;
    }

    const doi = normalizeDoi(ref.doi || ref.DOI || "");
    const openAlexId = normalizeOpenAlexWorkId(ref.openAlexId || ref.id || "");
    const rawTitle = String(ref.title || ref.display_name || ref.proposedApaTitle || ref.titleQuery || "")
      .replace(/\s+/g, " ")
      .trim();
    const yearNum = extractYearNum(ref.year || ref.publication_year || ref.publicationDate || ref.date || "");
    const year = yearNum ? String(yearNum) : "";

    let creators = [];
    if (Array.isArray(ref.creators) && ref.creators.length) {
      creators = ref.creators.slice();
    } else if (Array.isArray(ref.authorships) && ref.authorships.length) {
      creators = ref.authorships
        .map((a) => splitDisplayNameToCreator(a && a.author && a.author.display_name))
        .filter(Boolean);
    }

    let authorsLabel = String(ref.authorsLabel || ref.authors || "").trim();
    if (!authorsLabel && creators.length) {
      const names = creators
        .map((c) => (c.lastName ? (c.firstName ? c.firstName + " " + c.lastName : c.lastName) : (c.name || "")))
        .filter(Boolean);
      authorsLabel = names.length > 3 ? names.slice(0, 3).join(", ") + " et al." : names.join(", ");
    }

    let firstAuthor = String(ref.firstAuthor || "").trim();
    if (!firstAuthor && creators.length) {
      firstAuthor = String(creators[0].lastName || creators[0].name || "").trim();
    }
    if (!firstAuthor && authorsLabel) {
      const lead = authorsLabel.replace(/\s+et\s+al\.?$/i, "").split(/\s*(?:&|\band\b|;)\s*/i)[0].trim();
      if (lead.indexOf(",") !== -1) {
        const commaSegs = lead.split(",");
        firstAuthor = commaSegs[0].trim().split(/\s+/).pop() || "";
      } else {
        firstAuthor = lead.split(/\s+/).pop() || "";
      }
    }

    const primarySource = ref.primary_location && ref.primary_location.source ? ref.primary_location.source : null;
    const venue = String(
      ref.venue ||
      ref.publicationTitle ||
      (primarySource && primarySource.display_name) ||
      ref.publisher ||
      ""
    ).trim();

    const citedByCount = Math.max(
      0,
      Number(ref.citedByCount != null ? ref.citedByCount : ref.cited_by_count) || 0
    );
    const bestOa = ref.best_oa_location || null;
    const oaPdfUrl =
      safeHttpUrl(ref.oaPdfUrl) ||
      safeHttpUrl(bestOa && bestOa.pdf_url) ||
      safeHttpUrl(ref.open_access && isLikelyDirectPdfUrl(ref.open_access.oa_url) ? ref.open_access.oa_url : "") ||
      "";
    const abstractText = typeof ref.abstractText === "string"
      ? ref.abstractText.trim()
      : reconstructOpenAlexAbstract(ref.abstract_inverted_index);
    const rawType = String(ref.type || ref.rawWorkType || ref.itemType || "article").trim();
    const itemType = SCHOLARLY_ITEM_TYPES.has(rawType)
      ? rawType
      : mapOpenAlexTypeToZotero(rawType, Boolean(venue));

    const normTitle = normalizeTitleKey(rawTitle);
    const normAuthor = normalizeTitleKey(firstAuthor).split(" ")[0] || "";
    if (!doi && !openAlexId && normTitle.length < 6) return null;
    const tayKey = normTitle.length >= 6 ? (normTitle + "|" + normAuthor + "|" + year) : "";

    const apaRes = rawTitle ? toApa7SentenceCase(rawTitle, { extraProperNouns: o.extraProperNouns }) : { proposed: "" };
    return {
      openAlexId,
      doi,
      title: rawTitle || doi || openAlexId,
      proposedApaTitle: apaRes.proposed || rawTitle || doi || openAlexId,
      creators,
      authorsLabel,
      firstAuthor,
      year,
      venue,
      publicationTitle: venue,
      citedByCount,
      oaPdfUrl,
      isOa: Boolean(oaPdfUrl),
      abstractText,
      type: rawType,
      itemType,
      tayKey,
      existingItem: ref.existingItem || null,
    };
  }

  function rankMissingCoCitedWorks(ownedSourcesWithRefs, libraryIndexOrItems, opts) {
    const sources = Array.isArray(ownedSourcesWithRefs)
      ? ownedSourcesWithRefs.filter((s) => s && typeof s === "object")
      : [];
    const o = opts && typeof opts === "object" ? opts : {};
    const maxResults =
      Number(o.limit != null ? o.limit : o.maxResults) > 0
        ? Math.min(1000, Math.round(Number(o.limit != null ? o.limit : o.maxResults)))
        : 100;
    const minCoCited = Number(o.minCoCitedCount) >= 1 ? Math.floor(Number(o.minCoCitedCount)) : 1;
    const totalCohortSize = Math.max(sources.length, Number(o.totalCohortSize) || 0);
    if (!sources.length) return [];

    const hasLibArg = libraryIndexOrItems !== undefined && libraryIndexOrItems !== null;
    const libIdx = hasLibArg ? indexLibraryItemsForLookup(libraryIndexOrItems) : null;

    const clusters = [];
    const byDoi = new Map();
    const byOaId = new Map();
    const byTay = new Map();

    for (let si = 0; si < sources.length; si++) {
      const src = sources[si];
      const refs = Array.isArray(src.references) ? src.references : [];
      if (!refs.length) continue;

      const srcKey = String(src.sourceKey || src.key || src.itemKey || "").trim();
      const srcCitekey = String(src.sourceCitekey || src.citekey || "").trim().replace(/^@+/, "");
      const srcTitle = String(src.sourceTitle || src.title || "").trim();
      const srcYear = String(src.sourceYear || src.year || "").trim();
      const srcIdent = srcKey || (srcCitekey ? "ck:" + srcCitekey.toLowerCase() : "") || ("src_" + si);
      const citingRecord = {
        ident: srcIdent,
        key: srcKey,
        citekey: srcCitekey,
        title: srcTitle,
        year: srcYear,
      };

      const mergeWorkMetadataInto = (w, donor) => {
        if (!w || !donor) return;
        const isPlaceholderTitle = (t, obj) =>
          !t || t === obj.doi || t === obj.openAlexId || /^doi\s+/i.test(t) || t === "Untitled work";
        if (!w.doi && donor.doi) w.doi = donor.doi;
        if (!w.openAlexId && donor.openAlexId) w.openAlexId = donor.openAlexId;
        if (
          donor.title &&
          !isPlaceholderTitle(donor.title, donor) &&
          (isPlaceholderTitle(w.title, w) || donor.title.length > String(w.title || "").length)
        ) {
          w.title = donor.title;
          w.proposedApaTitle = donor.proposedApaTitle || donor.title;
        } else if (!w.title && donor.title) {
          w.title = donor.title;
          w.proposedApaTitle = donor.proposedApaTitle || donor.title;
        }
        if (!w.authorsLabel && donor.authorsLabel) w.authorsLabel = donor.authorsLabel;
        if (!w.firstAuthor && donor.firstAuthor) w.firstAuthor = donor.firstAuthor;
        if ((!w.creators || !w.creators.length) && donor.creators && donor.creators.length) {
          w.creators = donor.creators;
        }
        if (!w.year && donor.year) w.year = donor.year;
        if (!w.venue && donor.venue) {
          w.venue = donor.venue;
          w.publicationTitle = donor.venue;
        }
        if (!w.oaPdfUrl && donor.oaPdfUrl) {
          w.oaPdfUrl = donor.oaPdfUrl;
          w.isOa = true;
        }
        if (!w.abstractText && donor.abstractText) w.abstractText = donor.abstractText;
        if (!w.tayKey && donor.tayKey) w.tayKey = donor.tayKey;
        if (donor.citedByCount > w.citedByCount) w.citedByCount = donor.citedByCount;
      };

      const resolveActiveClusterIdx = (idx) => {
        let cur = idx;
        let guard = 0;
        while (cur >= 0 && clusters[cur] && typeof clusters[cur].mergedInto === "number" && guard < 32) {
          cur = clusters[cur].mergedInto;
          guard++;
        }
        return cur;
      };

      for (let ri = 0; ri < refs.length; ri++) {
        const norm = normalizeCoCitationReferenceEntry(refs[ri], o);
        if (!norm) continue;

        const alreadyOwned = libIdx
          ? Boolean(matchCandidateInLibrary(norm, libIdx))
          : Boolean(norm.existingItem);
        if (alreadyOwned) continue;

        const oaKey = norm.openAlexId ? norm.openAlexId.toUpperCase() : "";
        const candidateIdxs = [];
        if (norm.doi && byDoi.has(norm.doi)) candidateIdxs.push(resolveActiveClusterIdx(byDoi.get(norm.doi)));
        if (oaKey && byOaId.has(oaKey)) candidateIdxs.push(resolveActiveClusterIdx(byOaId.get(oaKey)));
        if (norm.tayKey && byTay.has(norm.tayKey)) candidateIdxs.push(resolveActiveClusterIdx(byTay.get(norm.tayKey)));
        const uniqueMatched = Array.from(new Set(candidateIdxs.filter((idx) => idx >= 0))).sort((a, b) => a - b);

        let clusterIdx = -1;
        if (uniqueMatched.length === 0) {
          clusterIdx = clusters.length;
          clusters.push({
            work: norm,
            seenSources: new Set([srcIdent]),
            citingSources: [citingRecord],
            mergedInto: null,
          });
        } else {
          clusterIdx = uniqueMatched[0];
          const primary = clusters[clusterIdx];
          for (let mi = 1; mi < uniqueMatched.length; mi++) {
            const secIdx = uniqueMatched[mi];
            const sec = clusters[secIdx];
            if (!sec || sec === primary) continue;
            mergeWorkMetadataInto(primary.work, sec.work);
            for (let ci = 0; ci < sec.citingSources.length; ci++) {
              const cRec = sec.citingSources[ci];
              const cId = cRec.ident || cRec.key || (cRec.citekey ? "ck:" + cRec.citekey.toLowerCase() : "");
              if (cId && !primary.seenSources.has(cId)) {
                primary.seenSources.add(cId);
                primary.citingSources.push(cRec);
              }
            }
            sec.mergedInto = clusterIdx;
            byDoi.forEach((v, k) => { if (resolveActiveClusterIdx(v) === secIdx || v === secIdx) byDoi.set(k, clusterIdx); });
            byOaId.forEach((v, k) => { if (resolveActiveClusterIdx(v) === secIdx || v === secIdx) byOaId.set(k, clusterIdx); });
            byTay.forEach((v, k) => { if (resolveActiveClusterIdx(v) === secIdx || v === secIdx) byTay.set(k, clusterIdx); });
          }

          mergeWorkMetadataInto(primary.work, norm);
          if (!primary.seenSources.has(srcIdent)) {
            primary.seenSources.add(srcIdent);
            primary.citingSources.push(citingRecord);
          }
        }

        if (norm.doi) byDoi.set(norm.doi, clusterIdx);
        if (oaKey) byOaId.set(oaKey, clusterIdx);
        if (norm.tayKey) byTay.set(norm.tayKey, clusterIdx);
      }
    }

    const ranked = [];
    for (let i = 0; i < clusters.length; i++) {
      const cl = clusters[i];
      if (!cl || typeof cl.mergedInto === "number") continue;
      const coCitedCount = cl.citingSources.length;
      if (coCitedCount < minCoCited) continue;
      const w = cl.work;
      const trackingKey = computeWorkTrackingKey(w);
      const uid = w.openAlexId || w.doi || trackingKey || ("cocite_" + (i + 1));
      const coCitedRatio = totalCohortSize > 0 ? coCitedCount / totalCohortSize : 0;
      const cleanCitingSources = cl.citingSources.map((s) => ({
        key: s.key,
        citekey: s.citekey,
        title: s.title,
        year: s.year,
      }));
      const citingCohortCitekeys = Array.from(
        new Set(cleanCitingSources.map((s) => s.citekey).filter(Boolean))
      );
      const safeUrl =
        (w.doi ? safeHttpUrl("https://doi.org/" + encodeDoiPath(w.doi)) : "") ||
        (w.openAlexId ? safeHttpUrl("https://openalex.org/" + w.openAlexId) : "") ||
        safeHttpUrl(w.oaPdfUrl) ||
        "";
      ranked.push({
        uid,
        trackingKey,
        openAlexId: w.openAlexId,
        doi: w.doi,
        title: w.title,
        proposedApaTitle: w.proposedApaTitle,
        creators: w.creators,
        authorsLabel: w.authorsLabel,
        firstAuthor: w.firstAuthor,
        year: w.year,
        venue: w.venue,
        publicationTitle: w.venue,
        citedByCount: w.citedByCount,
        oaPdfUrl: w.oaPdfUrl,
        isOa: w.isOa,
        abstractText: w.abstractText,
        type: w.type,
        itemType: w.itemType,
        url: safeUrl,
        existingItem: null,
        coCitedCount,
        citingSources: cleanCitingSources,
        citingCohortCitekeys,
        totalCohortSize,
        coCitedRatio,
        coCitedLabel: "Cited by " + coCitedCount + " of " + totalCohortSize + " papers",
      });
    }

    ranked.sort((a, b) => {
      if (b.coCitedCount !== a.coCitedCount) return b.coCitedCount - a.coCitedCount;
      if (b.citedByCount !== a.citedByCount) return b.citedByCount - a.citedByCount;
      const ya = Number(a.year) || 0;
      const yb = Number(b.year) || 0;
      if (yb !== ya) return yb - ya;
      return String(a.title || "").localeCompare(String(b.title || ""));
    });

    return ranked.slice(0, maxResults);
  }

  // ── [B-5] .ris / .nbib (PubMed MEDLINE) / .bib (BibTeX) Pre-Import Screening Parser ──

  function detectBibExportFormat(rawText, filenameHint) {
    const text = String(rawText == null ? "" : rawText).replace(/^\uFEFF/, "");
    const sample = text.slice(0, 16384);
    const fn = String(filenameHint == null ? "" : filenameHint).trim().toLowerCase();

    if (sample.trim()) {
      const hasRisStart = /(?:^|\r?\n)[ \t]*TY[ \t]{1,3}-[ \t]*[A-Z0-9]{2,10}\b/.test(sample);
      const hasRisEnd = /(?:^|\r?\n)[ \t]*ER[ \t]{1,3}-/.test(sample);
      if (hasRisStart && (hasRisEnd || /(?:^|\r?\n)[ \t]*(?:TI|T1|AU|A1|PY|Y1|DO|JO)[ \t]{1,3}-/.test(sample))) {
        return "ris";
      }

      const hasPmidTag = /(?:^|\r?\n)[ \t]*PMID-[ \t]*\d{3,12}\b/.test(sample);
      const hasMedlineHeader =
        /(?:^|\r?\n)[ \t]*(?:FAU|OWN|STAT|JT)[ \t]*-[ \t]+\S/.test(sample) &&
        /(?:^|\r?\n)[ \t]*(?:TI|DP|AB|AID|PG)[ \t]*-[ \t]+\S/.test(sample);
      if (hasPmidTag || hasMedlineHeader) {
        return "nbib";
      }

      if (/(?:^|\r?\n)[ \t]*@[A-Za-z]{3,20}[ \t]*[{(][ \t]*[^,\s})]+[ \t]*,/.test(sample)) {
        return "bibtex";
      }
      if (/(?:^|\r?\n)[ \t]*@(?:string|preamble|comment)[ \t]*[{(]/i.test(sample)) {
        return "bibtex";
      }
    }

    if (/\.ris$/i.test(fn)) return "ris";
    if (/\.(?:nbib|medline)$/i.test(fn)) return "nbib";
    if (/\.(?:bib|bibtex)$/i.test(fn)) return "bibtex";
    return "";
  }

  const LATEX_COMBINING_ACCENT_MAP = {
    '"': "\u0308",
    "'": "\u0301",
    "`": "\u0300",
    "^": "\u0302",
    "~": "\u0303",
    "=": "\u0304",
    ".": "\u0307",
    u: "\u0306",
    v: "\u030C",
    H: "\u030B",
    c: "\u0327",
    k: "\u0328",
  };

  function decodeBibtexLatexText(rawStr, opts) {
    let s = String(rawStr == null ? "" : rawStr);
    if (!s) return "";
    const preserveDashes = Boolean(opts && opts.preserveDashes);

    // Mask $...$ inline math spans so math braces/commands stay untouched
    const mathSpans = [];
    s = s.replace(/\$(?:[^$\n]|\\\$){1,240}\$/g, (m) => {
      const idx = mathSpans.length;
      mathSpans.push(m);
      return "\uE022" + idx + "\uE023";
    });

    // Special standalone LaTeX ligatures & Nordic/German glyphs before brace stripping
    s = s
      .replace(/\{\\ss\}|\\ss\{\}|\\ss(?![A-Za-z])/g, "ß")
      .replace(/\{\\AA\}|\\AA\{\}|\\AA(?![A-Za-z])/g, "Å")
      .replace(/\{\\aa\}|\\aa\{\}|\\aa(?![A-Za-z])/g, "å")
      .replace(/\{\\AE\}|\\AE\{\}|\\AE(?![A-Za-z])/g, "Æ")
      .replace(/\{\\ae\}|\\ae\{\}|\\ae(?![A-Za-z])/g, "æ")
      .replace(/\{\\OE\}|\\OE\{\}|\\OE(?![A-Za-z])/g, "Œ")
      .replace(/\{\\oe\}|\\oe\{\}|\\oe(?![A-Za-z])/g, "œ")
      .replace(/\{\\O\}|\\O\{\}|\\O(?![A-Za-z])/g, "Ø")
      .replace(/\{\\o\}|\\o\{\}|\\o(?![A-Za-z])/g, "ø")
      .replace(/\{\\L\}|\\L\{\}|\\L(?![A-Za-z])/g, "Ł")
      .replace(/\{\\l\}|\\l\{\}|\\l(?![A-Za-z])/g, "ł")
      .replace(/\\textendash(?:\{\}|\b)/g, "–")
      .replace(/\\textemdash(?:\{\}|\b)/g, "—")
      .replace(/\\textquoteleft(?:\{\}|\b)/g, "‘")
      .replace(/\\textquoteright(?:\{\}|\b)/g, "’")
      .replace(/\\textquotedblleft(?:\{\}|\b)/g, "“")
      .replace(/\\textquotedblright(?:\{\}|\b)/g, "”");

    // Normalize dotless \i and \j inside accent expressions (e.g. {\'{\i}} or {\'\i})
    s = s.replace(/\\([ij])(?![A-Za-z])/g, "$1");

    // Accent macros: {\"o}, {\"{o}}, \"{o}, \"o, {\c{c}}, \v{s}, {\v s}
    const applyAccent = (_m, cmd, ch) => {
      const comb = LATEX_COMBINING_ACCENT_MAP[cmd];
      if (!comb) return ch;
      const composed = ch + comb;
      return typeof composed.normalize === "function" ? composed.normalize("NFC") : composed;
    };
    s = s
      .replace(/\{\\(["'`^~=.])\{?([A-Za-z])\}?\}/g, applyAccent)
      .replace(/\\(["'`^~=.])\{([A-Za-z])\}/g, applyAccent)
      .replace(/\\(["'`^~=.])([A-Za-z])/g, applyAccent)
      .replace(/\{\\([uvHck])(?:\{([A-Za-z])\}|\s+([A-Za-z]))\}/g, (_m, cmd, c1, c2) =>
        applyAccent(_m, cmd, c1 || c2)
      )
      .replace(/\\([uvHck])\{([A-Za-z])\}/g, applyAccent)
      .replace(/\\([uvHck])\s+([A-Za-z])/g, applyAccent);

    // Common escaped punctuation & formatting wrappers
    s = s
      .replace(/\\([&%_$#])/g, "$1")
      .replace(/\\(?:emph|textit|textbf|textrm|textsc|texttt|mathrm)\b/g, "")
      .replace(/``/g, "“")
      .replace(/''/g, "”")
      .replace(/~/g, " ");

    if (!preserveDashes) {
      s = s.replace(/---/g, "—").replace(/--/g, "–");
    }

    // Strip remaining protective curly braces
    s = s.replace(/[{}]/g, "");

    if (mathSpans.length > 0) {
      s = s.replace(/\uE022(\d+)\uE023/g, (_m, idx) => mathSpans[Number(idx)] || "");
    }
    return s.replace(/\s+/g, " ").trim();
  }

  function decodeBibtexRawUriField(rawStr) {
    return String(rawStr == null ? "" : rawStr)
      .replace(/^[{\s"]+|[}\s"]+$/g, "")
      .replace(/\\([&%_$#])/g, "$1")
      .replace(/[{}]/g, "")
      .trim();
  }

  function parseStructuredCreatorString(rawAuthor, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    let s = String(rawAuthor || "").replace(/\s+/g, " ").trim();
    if (!s) return null;
    s = s.replace(/^[,;]+|[,;]+$/g, "").trim();
    if (!s) return null;

    if (s.indexOf(",") !== -1) {
      const parts = s.split(",").map((p) => p.trim()).filter(Boolean);
      if (parts.length === 1) {
        return { creatorType: "author", firstName: "", lastName: parts[0] };
      }
      if (parts.length >= 3 && /^(?:Jr\.?|Sr\.?|II|III|IV)$/i.test(parts[1])) {
        return {
          creatorType: "author",
          firstName: parts.slice(2).join(" ") + ", " + parts[1],
          lastName: parts[0],
        };
      }
      return {
        creatorType: "author",
        firstName: parts.slice(1).join(" "),
        lastName: parts[0],
      };
    }

    if (o.medlineAbbrev === true) {
      const medMatch = /^(.+?)\s+([A-Z]{1,5})$/.exec(s);
      if (medMatch) {
        return {
          creatorType: "author",
          firstName: medMatch[2],
          lastName: medMatch[1].trim(),
        };
      }
    }

    const words = s.split(" ");
    if (words.length === 1) {
      return { creatorType: "author", firstName: "", lastName: words[0] };
    }
    let surnameStart = words.length - 1;
    while (
      surnameStart > 1 &&
      /^(?:van|von|de|del|della|da|di|do|dos|du|la|le|der|den|ten|ter|al|el)$/i.test(words[surnameStart - 1])
    ) {
      surnameStart--;
    }
    return {
      creatorType: "author",
      firstName: words.slice(0, surnameStart).join(" "),
      lastName: words.slice(surnameStart).join(" "),
    };
  }

  function splitBibtexAuthorsList(rawAuthorField) {
    const src = String(rawAuthorField || "").trim();
    if (!src) return [];
    const chunks = [];
    let depth = 0;
    let lastStart = 0;
    const len = src.length;

    for (let i = 0; i < len; i++) {
      const ch = src.charAt(i);
      if (ch === "\\") {
        i++;
        continue;
      }
      if (ch === "{") depth++;
      else if (ch === "}" && depth > 0) depth--;
      else if (depth === 0 && (ch === " " || ch === "\t" || ch === "\n" || ch === "\r")) {
        const slice = src.slice(i);
        const andMatch = /^\s+and\s+/i.exec(slice);
        if (andMatch) {
          const seg = src.slice(lastStart, i).trim();
          if (seg) chunks.push(seg);
          i += andMatch[0].length - 1;
          lastStart = i + 1;
        }
      }
    }
    const tail = src.slice(lastStart).trim();
    if (tail) chunks.push(tail);

    const creators = [];
    for (let i = 0; i < chunks.length; i++) {
      const rawChunk = chunks[i];
      const isBracedInstitutional =
        rawChunk.charAt(0) === "{" &&
        rawChunk.charAt(rawChunk.length - 1) === "}" &&
        rawChunk.indexOf(",") === -1;
      const cleaned = decodeBibtexLatexText(rawChunk);
      if (!cleaned || /^others$/i.test(cleaned)) continue;
      if (isBracedInstitutional) {
        creators.push({ creatorType: "author", firstName: "", lastName: cleaned });
      } else {
        const cr = parseStructuredCreatorString(cleaned);
        if (cr) creators.push(cr);
      }
    }
    return creators;
  }

  function cleanStructuredIsbn(rawIsbn) {
    const s = String(rawIsbn || "").trim();
    if (!s) return "";
    const firstPart = s.split(/[;,(\s]+/)[0] || s;
    const compact = firstPart.replace(/[-\s]/g, "").toUpperCase();
    if (/^(?:\d{9}[\dX]|\d{13})$/.test(compact)) return compact;
    return "";
  }

  function finalizeStructuredBibCandidate(rec, idx, format, libIdx, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const rawTitle = String(rec.title || "").replace(/\s+/g, " ").trim();
    const doi = normalizeDoi(rec.doi || "");
    const pmid = String(rec.pmid || "").replace(/\D+/g, "");
    const pmcidRaw = String(rec.pmcid || "").trim().toUpperCase();
    const pmcid = /^PMC\d+$/.test(pmcidRaw) ? pmcidRaw : (/^\d+$/.test(pmcidRaw) && rec.hasPmcTag ? ("PMC" + pmcidRaw) : "");
    const isbn = cleanStructuredIsbn(rec.isbn);
    const arxivId = normalizeArxivId(rec.arxivId);
    if (!rawTitle && !doi && !pmid && !arxivId) return null;

    const title = rawTitle || (doi ? ("DOI " + doi) : (pmid ? ("PMID " + pmid) : "Untitled work"));
    const apaRes = toApa7SentenceCase(title, { extraProperNouns: o.extraProperNouns });
    const proposedApaTitle = apaRes.proposed || title;

    const creators = Array.isArray(rec.creators)
      ? rec.creators.map((c) => ({
          creatorType: c.creatorType || "author",
          firstName: String(c.firstName || "").trim(),
          lastName: String(c.lastName || c.name || "").trim(),
        })).filter((c) => Boolean(c.lastName || c.firstName))
      : [];

    const displayNames = creators
      .map((c) => (c.firstName ? (c.firstName + " " + c.lastName).trim() : c.lastName))
      .filter(Boolean);
    const authorsLabel = displayNames.length > 3
      ? displayNames.slice(0, 3).join(", ") + " et al."
      : displayNames.join(", ");
    const firstAuthor = creators.length ? (creators[0].lastName || creators[0].firstName) : "";

    const yearNum = extractYearNum(rec.year || "");
    const year = yearNum ? String(yearNum) : "";
    const venue = String(rec.venue || "").replace(/\s+/g, " ").trim();
    const publisher = String(rec.publisher || "").replace(/\s+/g, " ").trim();
    const volume = String(rec.volume || "").trim();
    const issue = String(rec.issue || "").trim();
    const pages = String(rec.pages || "").replace(/\s*[-–—]+\s*/g, "–").trim();
    const abstractText = String(rec.abstractText || "").replace(/\s+/g, " ").trim();
    const itemType = String(rec.itemType || "journalArticle").trim() || "journalArticle";

    let oaPdfUrl = safeHttpUrl(rec.oaPdfUrl || "");
    let url = safeHttpUrl(rec.url || "");
    if (!oaPdfUrl && url && isLikelyDirectPdfUrl(url)) {
      oaPdfUrl = url;
    }
    if (!oaPdfUrl && arxivId) {
      oaPdfUrl = safeHttpUrl("https://arxiv.org/pdf/" + arxivId + ".pdf");
    }
    const cleanPmid = /^\d{1,12}$/.test(String(pmid || "").trim()) ? String(pmid).trim() : "";
    const cleanPmcid = /^PMC\d{1,12}$/i.test(String(pmcid || "").trim()) ? String(pmcid).trim().toUpperCase() : "";
    if (!url) {
      if (doi) url = safeHttpUrl("https://doi.org/" + encodeDoiPath(doi));
      else if (cleanPmid) url = safeHttpUrl("https://pubmed.ncbi.nlm.nih.gov/" + cleanPmid + "/");
      else if (cleanPmcid) url = safeHttpUrl("https://www.ncbi.nlm.nih.gov/pmc/articles/" + cleanPmcid + "/");
      else if (arxivId) url = safeHttpUrl("https://arxiv.org/abs/" + arxivId);
      else if (oaPdfUrl) url = oaPdfUrl;
    }

    const rawTags = Array.isArray(rec.tags) ? rec.tags : [];
    const tags = [];
    const seenTags = new Set();
    for (let ti = 0; ti < rawTags.length && tags.length < 25; ti++) {
      const tg = String(rawTags[ti] || "").replace(/\s+/g, " ").trim();
      if (!tg) continue;
      const low = tg.toLowerCase();
      if (seenTags.has(low)) continue;
      seenTags.add(low);
      tags.push(tg);
    }

    const prSig = deriveWorkPeerReviewSignals({
      venue: venue || publisher,
      doi,
      sourceType:
        itemType === "journalArticle"
          ? "journal"
          : itemType === "conferencePaper"
          ? "conference"
          : itemType === "preprint"
          ? "repository"
          : "",
      rawWorkType:
        itemType === "journalArticle"
          ? "journal-article"
          : itemType === "conferencePaper"
          ? "proceedings-article"
          : itemType === "preprint"
          ? "preprint"
          : itemType,
      title,
    });

    const citekey = String(rec.citekey || "").trim().replace(/^@+/, "");
    const uid =
      (citekey ? (format + "_" + citekey) : "") ||
      (doi ? (format + "_" + doi) : "") ||
      (pmid ? (format + "_pmid_" + pmid) : "") ||
      (format + "_" + (idx + 1) + "_" + normalizeTitleKey(title).slice(0, 20));

    const candidate = {
      uid,
      citekey,
      title,
      proposedApaTitle,
      titleChanged: Boolean(apaRes.changed),
      creators,
      authorsLabel,
      firstAuthor,
      year,
      venue: venue || publisher,
      publicationTitle: venue || publisher,
      publisher,
      volume,
      issue,
      pages,
      doi,
      pmid,
      pmcid,
      arxivId,
      isbn,
      url,
      oaPdfUrl,
      isOa: Boolean(oaPdfUrl || pmcid),
      abstractText,
      tags,
      itemType,
      isRetracted: prSig.isRetracted,
      isPreprintOrRepo: prSig.isPreprintOrRepo,
      isJournalArticle: prSig.isJournalArticle,
      isConferencePaper: prSig.isConferencePaper,
      isPeerReviewed: prSig.isPeerReviewed,
      peerReviewStatus: prSig.peerReviewStatus,
      citedByCount: 0,
      source: format,
      existingItem: null,
    };
    if (libIdx) {
      candidate.existingItem = matchCandidateInLibrary(candidate, libIdx);
    }
    return candidate;
  }

  function mapRisTypeToZotero(rawTy, hasVenue) {
    const t = String(rawTy || "").trim().toUpperCase();
    if (t === "JOUR" || t === "JFULL" || t === "ABST") return "journalArticle";
    if (t === "BOOK" || t === "EDBOOK") return "book";
    if (t === "CHAP" || t === "SECT") return "bookSection";
    if (t === "CONF" || t === "CPAPER") return "conferencePaper";
    if (t === "THES") return "thesis";
    if (t === "RPRT" || t === "GOVDOC" || t === "STAND") return "report";
    if (t === "ELEC" || t === "WEB" || t === "BLOG") return "webpage";
    if (t === "MGZN") return "magazineArticle";
    if (t === "NEWS") return "newspaperArticle";
    if (t === "UNPB" || t === "INPR" || t === "MANSCPT") return "preprint";
    return hasVenue ? "journalArticle" : "document";
  }

  function parseRisRecords(rawText, maxEntries) {
    const lines = String(rawText || "").replace(/\r\n?/g, "\n").split("\n");
    const records = [];
    let cur = null;
    let lastTag = "";
    let truncated = false;

    const flushCur = () => {
      if (!cur) return;
      if (Object.keys(cur).length > 0 && (cur.TI || cur.T1 || cur.BT || cur.CT || cur.DO || cur.AU || cur.A1)) {
        if (records.length < maxEntries) {
          records.push(cur);
        } else {
          truncated = true;
        }
      }
      cur = null;
      lastTag = "";
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const tagMatch = /^[ \t]*([A-Z0-9]{2})[ \t]{1,3}-[ \t]?(.*)$/.exec(line);
      if (tagMatch) {
        const tag = tagMatch[1];
        const val = tagMatch[2].trim();
        if (tag === "TY") {
          flushCur();
          if (truncated) break;
          cur = { TY: val };
          lastTag = "TY";
          continue;
        }
        if (tag === "ER") {
          flushCur();
          if (truncated) break;
          continue;
        }
        if (!cur) cur = {};
        if (tag === "AU" || tag === "A1" || tag === "A2" || tag === "ED" || tag === "KW" || tag === "UR" || tag === "L1") {
          if (!Array.isArray(cur[tag])) cur[tag] = [];
          if (val) cur[tag].push(val);
        } else if (cur[tag] && (tag === "AB" || tag === "N2" || tag === "N1")) {
          cur[tag] += " " + val;
        } else if (!cur[tag] && val) {
          cur[tag] = val;
        }
        lastTag = tag;
      } else if (cur && lastTag && line.trim()) {
        const cont = line.trim();
        if (Array.isArray(cur[lastTag]) && cur[lastTag].length > 0) {
          cur[lastTag][cur[lastTag].length - 1] += " " + cont;
        } else if (typeof cur[lastTag] === "string") {
          cur[lastTag] += " " + cont;
        }
      }
    }
    flushCur();

    const mapped = [];
    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      const authorRaw = (r.AU && r.AU.length ? r.AU : (r.A1 && r.A1.length ? r.A1 : (r.A2 || r.ED || [])));
      const creators = authorRaw.map((nm) => parseStructuredCreatorString(nm)).filter(Boolean);
      const venue = r.JO || r.JF || r.T2 || r.BT || r.J2 || "";
      const itemType = mapRisTypeToZotero(r.TY, Boolean(venue));
      const title = r.TI || r.T1 || r.CT || (itemType === "book" ? r.BT : "") || "";
      const year = r.PY || r.Y1 || r.DA || "";
      const sp = String(r.SP || "").trim();
      const ep = String(r.EP || "").trim();
      const pages = sp && ep && ep !== sp ? (sp + "-" + ep) : (sp || ep);
      let doi = normalizeDoi(r.DO || "");
      const urls = [].concat(r.L1 || [], r.UR || []);
      let oaPdfUrl = "";
      let url = "";
      for (let u = 0; u < urls.length; u++) {
        const cleanU = safeHttpUrl(urls[u]);
        if (!cleanU) continue;
        if (!url) url = cleanU;
        if (!oaPdfUrl && (isLikelyDirectPdfUrl(cleanU) || (r.L1 && r.L1.indexOf(urls[u]) !== -1 && /\.pdf/i.test(cleanU)))) {
          oaPdfUrl = cleanU;
        }
        if (!doi && /doi\.org\/10\./i.test(cleanU)) {
          doi = normalizeDoi(cleanU);
        }
      }
      if (!oaPdfUrl && r.L1 && r.L1.length) {
        const l1Http = safeHttpUrl(r.L1[0]);
        if (l1Http) oaPdfUrl = l1Http;
      }
      const kws = [];
      if (Array.isArray(r.KW)) {
        for (let k = 0; k < r.KW.length; k++) {
          const splitKw = String(r.KW[k] || "").split(/[;\n]+/);
          for (let sk = 0; sk < splitKw.length; sk++) {
            if (splitKw[sk].trim()) kws.push(splitKw[sk].trim());
          }
        }
      }
      let pmid = "";
      const anStr = String(r.AN || r.M1 || "");
      if (/^\d{5,10}$/.test(anStr.trim()) && /pubmed|medline/i.test(String(r.DB || ""))) {
        pmid = anStr.trim();
      } else {
        const pmidM = /\bPMID\s*[:#]?\s*(\d{5,10})\b/i.exec(String(r.N1 || "") + " " + anStr);
        if (pmidM) pmid = pmidM[1];
      }

      mapped.push({
        citekey: String(r.ID || "").trim(),
        title,
        creators,
        year,
        venue,
        publisher: r.PB || "",
        volume: r.VL || "",
        issue: r.IS || "",
        pages,
        doi,
        pmid,
        isbn: (itemType === "book" || itemType === "bookSection") ? (r.SN || "") : cleanStructuredIsbn(r.SN || ""),
        url,
        oaPdfUrl,
        abstractText: r.AB || r.N2 || "",
        tags: kws,
        itemType,
      });
    }
    return { records: mapped, truncated };
  }

  function parseNbibRecords(rawText, maxEntries) {
    const lines = String(rawText || "").replace(/\r\n?/g, "\n").split("\n");
    const records = [];
    let cur = null;
    let lastTag = "";
    let truncated = false;

    const flushCur = () => {
      if (!cur) return;
      if (cur.PMID || cur.TI || cur.BTI || (cur.AID && cur.AID.length)) {
        if (records.length < maxEntries) {
          records.push(cur);
        } else {
          truncated = true;
        }
      }
      cur = null;
      lastTag = "";
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line.trim()) {
        if (cur) {
          flushCur();
          if (truncated) break;
        }
        continue;
      }
      const fieldMatch = /^([A-Z]{2,4})[ \t]*-[ \t]?(.*)$/.exec(line);
      if (fieldMatch) {
        const tag = fieldMatch[1];
        const val = fieldMatch[2].trim();
        if (tag === "PMID" && cur && (cur.PMID || cur.TI || cur.BTI)) {
          flushCur();
          if (truncated) break;
        }
        if (!cur) cur = {};
        if (
          tag === "FAU" ||
          tag === "AU" ||
          tag === "AID" ||
          tag === "LID" ||
          tag === "MH" ||
          tag === "OT" ||
          tag === "PT" ||
          tag === "IS"
        ) {
          if (!Array.isArray(cur[tag])) cur[tag] = [];
          if (val) cur[tag].push(val);
        } else if (cur[tag] && (tag === "TI" || tag === "AB" || tag === "BTI")) {
          cur[tag] += " " + val;
        } else if (!cur[tag]) {
          cur[tag] = val;
        }
        lastTag = tag;
      } else if (cur && lastTag && /^[ \t]{2,}/.test(line)) {
        const cont = line.trim();
        if (Array.isArray(cur[lastTag]) && cur[lastTag].length > 0) {
          cur[lastTag][cur[lastTag].length - 1] += " " + cont;
        } else if (typeof cur[lastTag] === "string") {
          cur[lastTag] += " " + cont;
        }
      }
    }
    flushCur();

    const mapped = [];
    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      const creators =
        Array.isArray(r.FAU) && r.FAU.length > 0
          ? r.FAU.map((nm) => parseStructuredCreatorString(nm, { medlineAbbrev: false })).filter(Boolean)
          : Array.isArray(r.AU) && r.AU.length > 0
          ? r.AU.map((nm) => parseStructuredCreatorString(nm, { medlineAbbrev: true })).filter(Boolean)
          : [];

      let doi = "";
      let pmcid = String(r.PMC || "").trim().toUpperCase();
      const idPool = [].concat(r.AID || [], r.LID || []);
      for (let k = 0; k < idPool.length; k++) {
        const aid = String(idPool[k] || "").trim();
        if (/\[doi\]/i.test(aid) && !doi) {
          doi = normalizeDoi(aid.replace(/\s*\[doi\].*$/i, ""));
        } else if (/^PMC\d+/i.test(aid) && !pmcid) {
          const pm = /^(PMC\d+)/i.exec(aid);
          if (pm) pmcid = pm[1].toUpperCase();
        }
      }
      if (!doi && r.SO) {
        const soDoi = /\b(10\.\d{4,9}\/[^\s.;]+)\b/.exec(String(r.SO));
        if (soDoi) doi = normalizeDoi(soDoi[1]);
      }

      const ptJoined = Array.isArray(r.PT) ? r.PT.join(" ") : "";
      let itemType = "journalArticle";
      if (/\bpreprint\b/i.test(ptJoined)) itemType = "preprint";
      else if (r.BTI && !r.JT && !r.TA) itemType = "book";

      let title = String(r.TI || r.BTI || "").trim();
      if (title.slice(-1) === "." && !/(?:[A-Z]\.){2,}$/.test(title)) {
        title = title.slice(0, -1).trim();
      }

      const tags = [];
      const kwSources = [].concat(r.OT || [], r.MH || []);
      for (let k = 0; k < kwSources.length; k++) {
        const cleanKw = String(kwSources[k] || "")
          .replace(/^\*+/, "")
          .split("/")[0]
          .replace(/\*+/g, "")
          .trim();
        if (cleanKw) tags.push(cleanKw);
      }

      mapped.push({
        title,
        creators,
        year: r.DP || r.DA || "",
        venue: r.JT || r.TA || r.BTI || "",
        publisher: r.PB || "",
        volume: r.VI || "",
        issue: r.IP || "",
        pages: r.PG || "",
        doi,
        pmid: r.PMID || "",
        pmcid,
        hasPmcTag: Boolean(r.PMC),
        isbn: cleanStructuredIsbn(r.ISBN || ""),
        abstractText: r.AB || "",
        tags,
        itemType,
      });
    }
    return { records: mapped, truncated };
  }

  function mapBibtexTypeToZotero(rawType, fields) {
    const t = String(rawType || "").toLowerCase();
    const f = fields || {};
    if (t === "article") return "journalArticle";
    if (t === "inproceedings" || t === "conference" || t === "proceedings") return "conferencePaper";
    if (t === "book" || t === "mvbook" || t === "collection") return "book";
    if (t === "incollection" || t === "inbook" || t === "suppbook") return "bookSection";
    if (t === "phdthesis" || t === "mastersthesis" || t === "thesis") return "thesis";
    if (t === "techreport" || t === "report") return "report";
    if (t === "online" || t === "electronic" || t === "www" || t === "webpage") return "webpage";
    if (t === "unpublished") return "preprint";
    if (t === "misc") {
      if (/arxiv/i.test(String(f.archiveprefix || f.eprinttype || f.journal || f.howpublished || "")) || f.eprint) {
        return "preprint";
      }
      if (f.journal || f.journaltitle) return "journalArticle";
      if (f.url && !f.publisher) return "webpage";
      return "document";
    }
    return (f.journal || f.journaltitle) ? "journalArticle" : "document";
  }

  function parseBibtexFieldsLinear(body, stringMacros) {
    const fields = {};
    const len = body.length;
    let pos = 0;

    const skipWsAndCommas = () => {
      while (pos < len) {
        const c = body.charAt(pos);
        if (c === " " || c === "\t" || c === "\n" || c === "\r" || c === ",") {
          pos++;
        } else if (c === "%") {
          while (pos < len && body.charAt(pos) !== "\n") pos++;
        } else {
          break;
        }
      }
    };

    while (pos < len) {
      skipWsAndCommas();
      if (pos >= len) break;

      const nameStart = pos;
      while (pos < len && /[A-Za-z0-9_:-]/.test(body.charAt(pos))) pos++;
      const fieldName = body.slice(nameStart, pos).toLowerCase();
      if (!fieldName) {
        pos++;
        continue;
      }

      while (pos < len && /\s/.test(body.charAt(pos))) pos++;
      if (pos >= len || body.charAt(pos) !== "=") {
        while (pos < len && body.charAt(pos) !== ",") pos++;
        continue;
      }
      pos++; // skip '='

      const parts = [];
      while (pos < len) {
        while (pos < len && /\s/.test(body.charAt(pos))) pos++;
        if (pos >= len) break;
        const ch = body.charAt(pos);
        if (ch === "{") {
          let depth = 1;
          pos++;
          const valStart = pos;
          while (pos < len && depth > 0) {
            const cur = body.charAt(pos);
            if (cur === "\\") {
              pos += 2;
              continue;
            }
            if (cur === "{") depth++;
            else if (cur === "}") depth--;
            pos++;
          }
          parts.push(body.slice(valStart, depth === 0 ? pos - 1 : pos));
        } else if (ch === '"') {
          let braceDepth = 0;
          pos++;
          const valStart = pos;
          while (pos < len) {
            const cur = body.charAt(pos);
            if (cur === "\\") {
              pos += 2;
              continue;
            }
            if (cur === "{") braceDepth++;
            else if (cur === "}" && braceDepth > 0) braceDepth--;
            else if (cur === '"' && braceDepth === 0) {
              pos++;
              break;
            }
            pos++;
          }
          parts.push(body.slice(valStart, body.charAt(pos - 1) === '"' ? pos - 1 : pos));
        } else {
          const tokStart = pos;
          while (pos < len && !/[\s,#})]/.test(body.charAt(pos))) pos++;
          const bareTok = body.slice(tokStart, pos).trim();
          if (bareTok) {
            const lowTok = bareTok.toLowerCase();
            if (stringMacros && stringMacros.has(lowTok)) {
              parts.push(stringMacros.get(lowTok));
            } else {
              parts.push(bareTok);
            }
          } else {
            break;
          }
        }

        while (pos < len && /\s/.test(body.charAt(pos))) pos++;
        if (pos < len && body.charAt(pos) === "#") {
          pos++;
          continue;
        }
        break;
      }

      if (!Object.prototype.hasOwnProperty.call(fields, fieldName)) {
        fields[fieldName] = parts.join("");
      }
      while (pos < len && body.charAt(pos) !== ",") {
        if (body.charAt(pos) === "{") {
          let d = 1;
          pos++;
          while (pos < len && d > 0) {
            if (body.charAt(pos) === "\\") {
              pos += 2;
              continue;
            }
            if (body.charAt(pos) === "{") d++;
            else if (body.charAt(pos) === "}") d--;
            pos++;
          }
        } else {
          pos++;
        }
      }
    }
    return fields;
  }

  function parseBibtexRecords(rawText, maxEntries) {
    // Strip full-line % comments cleanly without ReDoS
    const text = String(rawText || "")
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .filter((ln) => !/^[ \t]*%/.test(ln))
      .join("\n");
    const len = text.length;
    const stringMacros = new Map([
      ["jan", "January"], ["feb", "February"], ["mar", "March"], ["apr", "April"],
      ["may", "May"], ["jun", "June"], ["jul", "July"], ["aug", "August"],
      ["sep", "September"], ["oct", "October"], ["nov", "November"], ["dec", "December"],
    ]);
    const records = [];
    let truncated = false;
    let i = 0;

    while (i < len) {
      const atIdx = text.indexOf("@", i);
      if (atIdx === -1) break;
      let p = atIdx + 1;
      while (p < len && /[A-Za-z]/.test(text.charAt(p))) p++;
      const entryType = text.slice(atIdx + 1, p).toLowerCase();
      while (p < len && /\s/.test(text.charAt(p))) p++;
      if (!entryType || p >= len || (text.charAt(p) !== "{" && text.charAt(p) !== "(")) {
        i = atIdx + 1;
        continue;
      }

      const openCh = text.charAt(p);
      const closeCh = openCh === "{" ? "}" : ")";
      p++;
      const contentStart = p;
      let depth = 1;
      let inQuotes = false;
      while (p < len && depth > 0) {
        const ch = text.charAt(p);
        if (ch === "\\") {
          p += 2;
          continue;
        }
        if (ch === '"' && depth === 1) {
          inQuotes = !inQuotes;
        } else if (!inQuotes) {
          if (ch === openCh || ch === "{") depth++;
          else if (ch === closeCh || ch === "}") depth--;
        }
        p++;
      }
      const entryContent = text.slice(contentStart, depth === 0 ? p - 1 : p);
      i = p;

      if (entryType === "comment" || entryType === "preamble") {
        continue;
      }
      if (entryType === "string") {
        const strFields = parseBibtexFieldsLinear(entryContent, stringMacros);
        const mKeys = Object.keys(strFields);
        for (let mk = 0; mk < mKeys.length; mk++) {
          stringMacros.set(mKeys[mk], strFields[mKeys[mk]]);
        }
        continue;
      }

      if (records.length >= maxEntries) {
        truncated = true;
        break;
      }

      const commaIdx = entryContent.indexOf(",");
      if (commaIdx === -1) continue;
      const citekey = entryContent.slice(0, commaIdx).trim();
      const fieldsBody = entryContent.slice(commaIdx + 1);
      const f = parseBibtexFieldsLinear(fieldsBody, stringMacros);

      const creators = splitBibtexAuthorsList(f.author || f.editor || "");
      const title = decodeBibtexLatexText(f.title || "");
      const venue = decodeBibtexLatexText(
        f.journal || f.journaltitle || f.booktitle || ""
      );
      const publisher = decodeBibtexLatexText(
        f.publisher || f.school || f.institution || f.organization || ""
      );
      const doiRaw = decodeBibtexRawUriField(f.doi || "");
      let doi = normalizeDoi(doiRaw);
      const urlRaw = decodeBibtexRawUriField(f.url || "");
      if (!doi && /doi\.org\/10\./i.test(urlRaw)) {
        doi = normalizeDoi(urlRaw);
      }
      const pdfRaw = decodeBibtexRawUriField(f.pdf || f.file_url || "");
      let arxivId = "";
      if (/arxiv/i.test(String(f.archiveprefix || f.eprinttype || "")) && f.eprint) {
        arxivId = normalizeArxivId(decodeBibtexRawUriField(f.eprint));
      } else if (f.eprint) {
        arxivId = normalizeArxivId(decodeBibtexRawUriField(f.eprint));
      }
      let pmid = decodeBibtexRawUriField(f.pmid || "");
      if (!pmid && /pubmed/i.test(String(f.eprinttype || "")) && f.eprint) {
        pmid = decodeBibtexRawUriField(f.eprint);
      }
      const pmcid = decodeBibtexRawUriField(f.pmcid || f.pmc || "");
      const pages = decodeBibtexLatexText(f.pages || "");
      const abstractText = decodeBibtexLatexText(f.abstract || "");
      const kwRaw = decodeBibtexLatexText(f.keywords || f.keyword || "");
      const tags = kwRaw ? kwRaw.split(/[;,]+/).map((x) => x.trim()).filter(Boolean) : [];
      const itemType = mapBibtexTypeToZotero(entryType, f);

      records.push({
        citekey,
        title,
        creators,
        year: decodeBibtexLatexText(f.year || f.date || ""),
        venue,
        publisher,
        volume: decodeBibtexLatexText(f.volume || ""),
        issue: decodeBibtexLatexText(f.number || f.issue || ""),
        pages,
        doi,
        pmid,
        pmcid,
        arxivId,
        isbn: decodeBibtexRawUriField(f.isbn || ""),
        url: urlRaw,
        oaPdfUrl: pdfRaw,
        abstractText,
        tags,
        itemType,
      });
    }
    return { records, truncated };
  }

  function parseStructuredBibExport(rawText, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const text = String(rawText == null ? "" : rawText).replace(/^\uFEFF/, "");
    const rawMax = Number(o.maxEntries);
    const maxEntries =
      Number.isFinite(rawMax) && rawMax > 0 ? Math.min(5000, Math.floor(rawMax)) : 500;
    const hint = String(o.formatHint || o.format || "").trim().toLowerCase();
    const detected =
      hint === "ris" || hint === "nbib" || hint === "bibtex"
        ? hint
        : hint === "bib"
        ? "bibtex"
        : hint === "medline"
        ? "nbib"
        : detectBibExportFormat(text, o.filename || o.filenameHint || "");

    const libIdx = o.libraryItems ? indexLibraryItemsForLookup(o.libraryItems) : null;
    let parsedRes = { records: [], truncated: false };
    if (text.trim() && detected) {
      if (detected === "ris") parsedRes = parseRisRecords(text, maxEntries);
      else if (detected === "nbib") parsedRes = parseNbibRecords(text, maxEntries);
      else if (detected === "bibtex") parsedRes = parseBibtexRecords(text, maxEntries);
    }

    const candidates = [];
    let ownedCount = 0;
    for (let i = 0; i < parsedRes.records.length && candidates.length < maxEntries; i++) {
      const cand = finalizeStructuredBibCandidate(parsedRes.records[i], candidates.length, detected, libIdx, o);
      if (!cand) continue;
      if (cand.existingItem) ownedCount++;
      candidates.push(cand);
    }

    Object.defineProperties(candidates, {
      ok: { value: candidates.length > 0, enumerable: false },
      format: { value: detected, enumerable: false },
      entries: { value: candidates, enumerable: false },
      items: { value: candidates, enumerable: false },
      candidates: { value: candidates, enumerable: false },
      records: { value: candidates, enumerable: false },
      totalParsed: { value: candidates.length, enumerable: false },
      ownedCount: { value: ownedCount, enumerable: false },
      unownedCount: { value: candidates.length - ownedCount, enumerable: false },
      truncated: { value: Boolean(parsedRes.truncated), enumerable: false },
    });
    return candidates;
  }

  // ── [B-1] PRISMA 2020 Official Flow Diagram Metrics & Pure SVG Renderer ────

  const PRISMA_DB_TRAIL_KINDS = new Set([
    "openalex-search",
    "study-seed",
    "ris-bib-import",
    "database-search",
    "ris-import",
    "bib-import",
    "nbib-import",
  ]);

  const PRISMA_CITATION_TRAIL_KINDS = new Set([
    "cited-by",
    "references",
    "harvest-file",
    "paste-chaser",
    "co-citation",
    "snowball",
  ]);

  function selectPrismaSessionLedgers(opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const looksLikeDirectLedger =
      o.activeLedger === undefined &&
      (Array.isArray(o.trail) || Array.isArray(o.imports) || typeof o.screenedCount === "number");
    const rawActive = looksLikeDirectLedger ? o : o.activeLedger;
    const hasActive = Boolean(rawActive && typeof rawActive === "object");
    const active = hasActive ? sanitizeSentinelSessionLedger(rawActive) : createSentinelSessionLedger();
    const studyName = String(o.studyName || active.studyName || "").trim();
    const studyLow = studyName.toLowerCase();

    const rawArchived = Array.isArray(o.archivedLedgers) ? o.archivedLedgers : [];
    const matchingArchived = [];
    if (o.includeArchivedForStudy) {
      const seenIds = new Set();
      if (hasActive && active.sessionId) seenIds.add(active.sessionId);
      for (let i = 0; i < rawArchived.length; i++) {
        if (!rawArchived[i] || typeof rawArchived[i] !== "object") continue;
        const arch = sanitizeSentinelSessionLedger(rawArchived[i]);
        if (arch.sessionId && seenIds.has(arch.sessionId)) continue;
        if (studyLow && o.includeArchivedForStudy !== "all") {
          if (String(arch.studyName || "").trim().toLowerCase() !== studyLow) continue;
        }
        if (arch.sessionId) seenIds.add(arch.sessionId);
        matchingArchived.push(arch);
      }
    }

    let ledgers = [];
    if (
      hasActive &&
      studyLow &&
      active.studyName &&
      active.studyName.trim().toLowerCase() !== studyLow &&
      matchingArchived.length > 0
    ) {
      ledgers = matchingArchived;
    } else if (hasActive) {
      ledgers = [active].concat(matchingArchived);
    } else if (matchingArchived.length > 0) {
      ledgers = matchingArchived;
    } else {
      ledgers = [active];
    }

    return { ledgers, primaryLedger: ledgers[0] || active, studyName };
  }

  function computePrisma2020FlowMetrics(opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const safeNonNegInt = (val) => {
      const n = Number(val);
      return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
    };
    const sel = selectPrismaSessionLedgers(o);
    const ledgers = sel.ledgers;
    const studyName = sel.studyName;
    const studyLow = String(studyName || "").trim().toLowerCase();
    const matchedSessionIds = new Set();
    for (let li = 0; li < ledgers.length; li++) {
      const sid = String((ledgers[li] && ledgers[li].sessionId) || "").trim();
      if (sid) matchedSessionIds.add(sid);
    }

    const belongsToScopedStudy = (item) => {
      if (!item || typeof item !== "object") return false;
      const itemStudy = String(item.studyName || "").trim().toLowerCase();
      if (studyLow && itemStudy && itemStudy !== studyLow) return false;
      const itemSid = String(item.sessionId || "").trim();
      if (itemSid && matchedSessionIds.size > 0 && !matchedSessionIds.has(itemSid)) return false;
      return true;
    };

    let databaseRecordsIdentified = 0;
    let citationSearchingIdentified = 0;
    let queriesAndHarvests = 0;
    const unionScreenedKeys = new Set();
    const unionOwnedKeys = new Set();
    let unkeyedScreenedExcess = 0;
    let unkeyedOwnedExcess = 0;
    const importsByKey = new Map();
    const importsList = [];
    const sessionNames = [];

    for (let li = 0; li < ledgers.length; li++) {
      const l = ledgers[li];
      if (!l) continue;
      if (l.name) sessionNames.push(l.name);

      const trail = Array.isArray(l.trail) ? l.trail : [];
      queriesAndHarvests += trail.length;
      for (let ti = 0; ti < trail.length; ti++) {
        const ev = trail[ti];
        if (!ev || typeof ev !== "object") continue;
        const cnt = safeNonNegInt(ev.resultCount);
        const kind = String(ev.kind || "openalex-search").trim().toLowerCase();
        if (PRISMA_CITATION_TRAIL_KINDS.has(kind)) {
          citationSearchingIdentified += cnt;
        } else if (PRISMA_DB_TRAIL_KINDS.has(kind) || kind) {
          databaseRecordsIdentified += cnt;
        }
      }

      const sk = Array.isArray(l.screenedKeys) ? l.screenedKeys : [];
      for (let k = 0; k < sk.length; k++) {
        if (sk[k]) unionScreenedKeys.add(sk[k]);
      }
      const lScreened = safeNonNegInt(l.screenedCount);
      if (lScreened > sk.length) {
        unkeyedScreenedExcess += lScreened - sk.length;
      }

      const ok = Array.isArray(l.ownedScreenedKeys) ? l.ownedScreenedKeys : [];
      for (let k = 0; k < ok.length; k++) {
        if (ok[k]) unionOwnedKeys.add(ok[k]);
      }
      const lOwned = safeNonNegInt(l.ownedScreenedCount);
      if (lOwned > ok.length) {
        unkeyedOwnedExcess += lOwned - ok.length;
      }

      const imps = Array.isArray(l.imports) ? l.imports : [];
      for (let ii = 0; ii < imps.length; ii++) {
        const imp = imps[ii];
        if (!imp || typeof imp !== "object") continue;
        const ik =
          String(imp.trackingKey || "").trim() ||
          (imp.itemKey ? "zkey:" + String(imp.itemKey).trim().toUpperCase() : "") ||
          (imp.vaultMdPath ? "vmd:" + String(imp.vaultMdPath).trim() : "") ||
          ("imp_" + li + "_" + ii);
        if (!importsByKey.has(ik)) {
          const copy = Object.assign({}, imp);
          importsByKey.set(ik, importsList.length);
          importsList.push(copy);
        } else {
          const prevIdx = importsByKey.get(ik);
          if (imp.hasFullTextPdf && !importsList[prevIdx].hasFullTextPdf) {
            importsList[prevIdx].hasFullTextPdf = true;
          }
        }
      }
    }

    const screenedCount = unionScreenedKeys.size + unkeyedScreenedExcess;
    const alreadyOwnedScreened = unionOwnedKeys.size + unkeyedOwnedExcess;
    const hygieneDuplicateCount = safeNonNegInt(o.hygieneDuplicateCount);
    const duplicatesRemoved = hygieneDuplicateCount + alreadyOwnedScreened;
    const recordsMarkedIneligibleAuto = safeNonNegInt(o.recordsMarkedIneligibleAuto);
    const totalRecordsIdentified = databaseRecordsIdentified + citationSearchingIdentified;

    // Screening & Exclusions
    const recordsScreened = screenedCount;
    const validSkipped = Array.isArray(o.skippedWorks)
      ? o.skippedWorks.filter((s) => belongsToScopedStudy(s))
      : [];
    const reasonCountMap = new Map();
    for (let i = 0; i < SKIP_REASON_SPECS.length; i++) {
      reasonCountMap.set(SKIP_REASON_SPECS[i].id, 0);
    }
    for (let i = 0; i < validSkipped.length; i++) {
      const sp = getSkipReasonSpec(validSkipped[i].reason);
      reasonCountMap.set(sp.id, (reasonCountMap.get(sp.id) || 0) + 1);
    }
    const exclusionReasons = [];
    const exclusionCountsById = {};
    for (let i = 0; i < SKIP_REASON_SPECS.length; i++) {
      const sp = SKIP_REASON_SPECS[i];
      const cnt = reasonCountMap.get(sp.id) || 0;
      exclusionCountsById[sp.id] = cnt;
      if (cnt > 0) {
        exclusionReasons.push({
          id: sp.id,
          label: sp.label,
          count: cnt,
        });
      }
    }
    const matrixCounts = o.matrixPrismaCounts && typeof o.matrixPrismaCounts === "object" ? o.matrixPrismaCounts : null;
    const recordsExcluded = Array.isArray(o.skippedWorks)
      ? validSkipped.length
      : safeNonNegInt(matrixCounts && matrixCounts.excluded);

    // Retrieval (Imports + Follow-Up Queue)
    const importAllKeys = new Set();
    const importPdfKeys = new Set();
    let pdfImportsCount = 0;
    for (let i = 0; i < importsList.length; i++) {
      const imp = importsList[i];
      const tk = String(imp.trackingKey || computeWorkTrackingKey(imp) || "").trim();
      const zk = imp.itemKey ? ("zkey:" + String(imp.itemKey).trim().toUpperCase()) : "";
      if (tk) importAllKeys.add(tk);
      if (zk) importAllKeys.add(zk);
      if (imp.hasFullTextPdf) {
        pdfImportsCount++;
        if (tk) importPdfKeys.add(tk);
        if (zk) importPdfKeys.add(zk);
      }
    }
    const metadataOnlyImportsCount = importsList.length - pdfImportsCount;

    const validFollowUps = Array.isArray(o.followUpQueue)
      ? o.followUpQueue.filter((q) => belongsToScopedStudy(q))
      : [];
    let followUpPendingCount = 0;
    let followUpResolvedCount = 0;
    let extraPdfFollowUpsSought = 0;
    let reportsNotRetrieved = 0;
    let resolvedPdfFollowUps = 0;

    for (let i = 0; i < validFollowUps.length; i++) {
      const q = validFollowUps[i];
      if (q.resolved) followUpResolvedCount++;
      else followUpPendingCount++;

      const rId = String(q.reason || "needs-pdf").trim().toLowerCase();
      const needsPdfRetrieval = rId === "needs-pdf" || rId === "book-ill";
      if (!needsPdfRetrieval) continue;

      const qTk = String(q.trackingKey || computeWorkTrackingKey(q) || "").trim();
      const qZk = q.itemKey ? ("zkey:" + String(q.itemKey).trim().toUpperCase()) : "";
      const alreadyInImports = Boolean((qTk && importAllKeys.has(qTk)) || (qZk && importAllKeys.has(qZk)));
      const alreadyPdfInImports = Boolean((qTk && importPdfKeys.has(qTk)) || (qZk && importPdfKeys.has(qZk)));

      if (!alreadyInImports) {
        extraPdfFollowUpsSought++;
      }
      if (!q.resolved && !q.pdfNowInLibrary) {
        reportsNotRetrieved++;
      }
      if ((Boolean(q.pdfNowInLibrary) || Boolean(q.resolved)) && !alreadyPdfInImports) {
        resolvedPdfFollowUps++;
      }
    }

    const reportsSoughtForRetrieval = importsList.length + extraPdfFollowUpsSought;
    const reportsRetrievedFullText = pdfImportsCount + resolvedPdfFollowUps;

    // Included
    const matrixIncluded = matrixCounts ? safeNonNegInt(matrixCounts.included) : 0;
    const studiesIncludedInReview = matrixIncluded > 0 ? matrixIncluded : importsList.length;
    const reportsOfIncludedStudies = pdfImportsCount;

    return {
      studyName,
      sessionName: (sel.primaryLedger && sel.primaryLedger.name) || "Discovery Session",
      sessionCount: ledgers.length,
      sessionNames,
      queriesAndHarvests,
      databaseRecordsIdentified,
      citationSearchingIdentified,
      totalRecordsIdentified,
      hygieneDuplicateCount,
      alreadyOwnedScreened,
      duplicatesRemoved,
      recordsMarkedIneligibleAuto,
      recordsScreened,
      recordsExcluded,
      exclusionReasons,
      exclusionCountsById,
      reportsSoughtForRetrieval,
      reportsNotRetrieved,
      reportsRetrievedFullText,
      followUpPendingCount,
      followUpResolvedCount,
      studiesIncludedInReview,
      reportsOfIncludedStudies,
      pdfImportsCount,
      metadataOnlyImportsCount,
      totalImportsCount: importsList.length,
    };
  }

  function renderPrisma2020FlowDiagramSVG(metricsOrOpts, theme) {
    const isPrecomputed = Boolean(
      metricsOrOpts &&
        typeof metricsOrOpts === "object" &&
        typeof metricsOrOpts.databaseRecordsIdentified === "number" &&
        typeof metricsOrOpts.studiesIncludedInReview === "number"
    );
    const m = isPrecomputed ? metricsOrOpts : computePrisma2020FlowMetrics(metricsOrOpts);
    const rawTheme = String(theme || "dark").trim().toLowerCase();
    const isPaper = rawTheme === "paper" || rawTheme === "print";
    const isLight = rawTheme === "light";

    const pal = isPaper
      ? {
          canvasBg: "#ffffff",
          canvasBorder: "#334155",
          boxBg: "#ffffff",
          sideBoxBg: "#ffffff",
          boxStroke: "#334155",
          railBg: "#f8fafc",
          railStroke: "#334155",
          railText: "#0f172a",
          ink: "#0f172a",
          muted: "#334155",
          accent: "#0f172a",
          includedStroke: "#0f172a",
          connector: "#334155",
        }
      : isLight
      ? {
          canvasBg: "#f8fafc",
          canvasBorder: "#cbd5e1",
          boxBg: "#ffffff",
          sideBoxBg: "#f1f5f9",
          boxStroke: "#94a3b8",
          railBg: "#e2e8f0",
          railStroke: "#94a3b8",
          railText: "#0f172a",
          ink: "#0f172a",
          muted: "#475569",
          accent: "#0284c7",
          includedStroke: "#059669",
          connector: "#475569",
        }
      : {
          canvasBg: "#0b111e",
          canvasBorder: "#1e293b",
          boxBg: "#111827",
          sideBoxBg: "#0f172a",
          boxStroke: "#334155",
          railBg: "#172554",
          railStroke: "#38bdf8",
          railText: "#e0f2fe",
          ink: "#f1f5f9",
          muted: "#94a3b8",
          accent: "#38bdf8",
          includedStroke: "#34d399",
          connector: "#64748b",
        };

    const fmtN = (val) => escapeSentinelXml(Number(val || 0).toLocaleString("en-US"));
    const fontSans = "system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
    const fontMono = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    const subtitleRaw = String(m.studyName || m.sessionName || "Systematic Literature Flow").trim().slice(0, 68);

    const arrowDown = (x, y1, y2) => {
      const tipY = y2;
      const baseY = y2 - 7;
      return [
        `<line x1="${x}" y1="${y1}" x2="${x}" y2="${baseY}" stroke="${pal.connector}" stroke-width="1.5"/>`,
        `<polygon points="${x},${tipY} ${x - 4.5},${baseY} ${x + 4.5},${baseY}" fill="${pal.connector}"/>`,
      ].join("");
    };

    const arrowRight = (x1, x2, y) => {
      const tipX = x2;
      const baseX = x2 - 7;
      return [
        `<line x1="${x1}" y1="${y}" x2="${baseX}" y2="${y}" stroke="${pal.connector}" stroke-width="1.5"/>`,
        `<polygon points="${tipX},${y} ${baseX},${y - 4.5} ${baseX},${y + 4.5}" fill="${pal.connector}"/>`,
      ].join("");
    };

    const stageRail = (label, y, h) => {
      const cx = 36;
      const cy = y + Math.round(h / 2);
      return [
        `<rect x="18" y="${y}" width="36" height="${h}" rx="5" fill="${pal.railBg}" stroke="${pal.railStroke}" stroke-width="1.15"/>`,
        `<text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="central" transform="rotate(-90 ${cx} ${cy})" font-family="${fontMono}" font-size="9.5" font-weight="700" letter-spacing="1.1" fill="${pal.railText}">${escapeSentinelXml(label)}</text>`,
      ].join("");
    };

    const reasons = Array.isArray(m.exclusionReasons) ? m.exclusionReasons.slice(0, 4) : [];
    const reasonLines = [];
    if (reasons.length === 0) {
      reasonLines.push(
        `<text x="518" y="274" font-family="${fontSans}" font-size="11" fill="${pal.muted}">No screening exclusions recorded</text>`
      );
    } else {
      for (let i = 0; i < reasons.length; i++) {
        const r = reasons[i];
        const ry = 266 + i * 18;
        const cleanLbl = String((r && r.label) || "Excluded").slice(0, 34);
        reasonLines.push(
          `<text x="518" y="${ry}" font-family="${fontSans}" font-size="10.8" fill="${pal.muted}">${escapeSentinelXml(cleanLbl)}</text>`,
          `<text x="844" y="${ry}" text-anchor="end" font-family="${fontMono}" font-size="10.8" font-weight="600" font-variant-numeric="tabular-nums" fill="${pal.ink}">n = ${fmtN(r && r.count)}</text>`
        );
      }
    }

    const parts = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 880 620" width="880" height="620" role="img" aria-label="PRISMA 2020 Flow Diagram">`,
      `<title>${escapeSentinelXml("PRISMA 2020 Flow Diagram - " + subtitleRaw)}</title>`,
      `<rect x="0.75" y="0.75" width="878.5" height="618.5" rx="8" fill="${pal.canvasBg}" stroke="${pal.canvasBorder}" stroke-width="1.25"/>`,

      // Header band
      `<text x="20" y="32" font-family="${fontSans}" font-size="14.5" font-weight="700" fill="${pal.ink}">PRISMA 2020 Literature Identification &amp; Screening Flow</text>`,
      `<text x="860" y="32" text-anchor="end" font-family="${fontMono}" font-size="10.5" font-weight="600" fill="${pal.muted}">${escapeSentinelXml(subtitleRaw)}</text>`,
      `<line x1="18" y1="45" x2="862" y2="45" stroke="${pal.canvasBorder}" stroke-width="1"/>`,

      // Stage Rails (4-stage vertical flow)
      stageRail("IDENTIFICATION", 60, 128),
      stageRail("SCREENING", 214, 128),
      stageRail("RETRIEVAL", 368, 114),
      stageRail("INCLUDED", 508, 94),

      // Stage 1: Identification (Main Box + Right Removed Box)
      `<rect x="72" y="60" width="376" height="128" rx="6" fill="${pal.boxBg}" stroke="${pal.boxStroke}" stroke-width="1.25"/>`,
      `<text x="88" y="84" font-family="${fontSans}" font-size="12" font-weight="700" fill="${pal.ink}">Records identified from:</text>`,
      `<text x="88" y="108" font-family="${fontSans}" font-size="11.2" fill="${pal.muted}">Databases, study seeds &amp; structured imports</text>`,
      `<text x="432" y="108" text-anchor="end" font-family="${fontMono}" font-size="11.2" font-weight="700" font-variant-numeric="tabular-nums" fill="${pal.ink}">n = ${fmtN(m.databaseRecordsIdentified)}</text>`,
      `<text x="88" y="131" font-family="${fontSans}" font-size="11.2" fill="${pal.muted}">Citation snowballing &amp; bibliography harvests</text>`,
      `<text x="432" y="131" text-anchor="end" font-family="${fontMono}" font-size="11.2" font-weight="700" font-variant-numeric="tabular-nums" fill="${pal.ink}">n = ${fmtN(m.citationSearchingIdentified)}</text>`,
      `<line x1="88" y1="147" x2="432" y2="147" stroke="${pal.canvasBorder}" stroke-width="1"/>`,
      `<text x="88" y="168" font-family="${fontSans}" font-size="11.2" font-weight="600" fill="${pal.ink}">Total candidate records identified</text>`,
      `<text x="432" y="168" text-anchor="end" font-family="${fontMono}" font-size="11.5" font-weight="700" font-variant-numeric="tabular-nums" fill="${pal.accent}">n = ${fmtN(m.totalRecordsIdentified)}</text>`,

      arrowRight(448, 502, 124),
      `<rect x="502" y="60" width="358" height="128" rx="6" fill="${pal.sideBoxBg}" stroke="${pal.boxStroke}" stroke-width="1.25"/>`,
      `<text x="518" y="84" font-family="${fontSans}" font-size="12" font-weight="700" fill="${pal.ink}">Records removed before screening:</text>`,
      `<text x="518" y="110" font-family="${fontSans}" font-size="11.2" fill="${pal.muted}">Duplicates &amp; already-owned library matches</text>`,
      `<text x="844" y="110" text-anchor="end" font-family="${fontMono}" font-size="11.2" font-weight="700" font-variant-numeric="tabular-nums" fill="${pal.ink}">n = ${fmtN(m.duplicatesRemoved)}</text>`,
      `<text x="518" y="135" font-family="${fontSans}" font-size="11.2" fill="${pal.muted}">Records marked ineligible by automation</text>`,
      `<text x="844" y="135" text-anchor="end" font-family="${fontMono}" font-size="11.2" font-weight="700" font-variant-numeric="tabular-nums" fill="${pal.ink}">n = ${fmtN(m.recordsMarkedIneligibleAuto)}</text>`,
      `<text x="518" y="166" font-family="${fontMono}" font-size="10" font-variant-numeric="tabular-nums" fill="${pal.muted}">Hygiene dupes: ${fmtN(m.hygieneDuplicateCount)} | Owned ($0.00): ${fmtN(m.alreadyOwnedScreened)}</text>`,

      // Stage 1 -> Stage 2 Arrow
      arrowDown(260, 188, 214),

      // Stage 2: Screening (Main Box + Right Excluded Box)
      `<rect x="72" y="214" width="376" height="128" rx="6" fill="${pal.boxBg}" stroke="${pal.boxStroke}" stroke-width="1.25"/>`,
      `<text x="88" y="242" font-family="${fontSans}" font-size="12" font-weight="700" fill="${pal.ink}">Unique records screened</text>`,
      `<text x="432" y="242" text-anchor="end" font-family="${fontMono}" font-size="12.5" font-weight="700" font-variant-numeric="tabular-nums" fill="${pal.accent}">n = ${fmtN(m.recordsScreened)}</text>`,
      `<text x="88" y="270" font-family="${fontSans}" font-size="11" fill="${pal.muted}">Deduplicated across DOI, OpenAlex ID &amp; title</text>`,
      `<text x="88" y="294" font-family="${fontMono}" font-size="10.2" font-variant-numeric="tabular-nums" fill="${pal.muted}">Search &amp; harvest trail events: ${fmtN(m.queriesAndHarvests)}</text>`,

      arrowRight(448, 502, 278),
      `<rect x="502" y="214" width="358" height="128" rx="6" fill="${pal.sideBoxBg}" stroke="${pal.boxStroke}" stroke-width="1.25"/>`,
      `<text x="518" y="240" font-family="${fontSans}" font-size="12" font-weight="700" fill="${pal.ink}">Records excluded during screening</text>`,
      `<text x="844" y="240" text-anchor="end" font-family="${fontMono}" font-size="12" font-weight="700" font-variant-numeric="tabular-nums" fill="${pal.ink}">n = ${fmtN(m.recordsExcluded)}</text>`,
      reasonLines.join(""),

      // Stage 2 -> Stage 3 Arrow
      arrowDown(260, 342, 368),

      // Stage 3: Retrieval (Main Box + Right Not Retrieved Box)
      `<rect x="72" y="368" width="376" height="114" rx="6" fill="${pal.boxBg}" stroke="${pal.boxStroke}" stroke-width="1.25"/>`,
      `<text x="88" y="395" font-family="${fontSans}" font-size="12" font-weight="700" fill="${pal.ink}">Reports sought for full-text retrieval</text>`,
      `<text x="432" y="395" text-anchor="end" font-family="${fontMono}" font-size="12" font-weight="700" font-variant-numeric="tabular-nums" fill="${pal.ink}">n = ${fmtN(m.reportsSoughtForRetrieval)}</text>`,
      `<line x1="88" y1="414" x2="432" y2="414" stroke="${pal.canvasBorder}" stroke-width="1"/>`,
      `<text x="88" y="438" font-family="${fontSans}" font-size="11.4" font-weight="600" fill="${pal.ink}">Full-text reports retrieved &amp; assessed</text>`,
      `<text x="432" y="438" text-anchor="end" font-family="${fontMono}" font-size="12" font-weight="700" font-variant-numeric="tabular-nums" fill="${pal.accent}">n = ${fmtN(m.reportsRetrievedFullText)}</text>`,
      `<text x="88" y="462" font-family="${fontMono}" font-size="10" font-variant-numeric="tabular-nums" fill="${pal.muted}">Imported PDFs: ${fmtN(m.pdfImportsCount)} | Metadata stubs: ${fmtN(m.metadataOnlyImportsCount)}</text>`,

      arrowRight(448, 502, 425),
      `<rect x="502" y="368" width="358" height="114" rx="6" fill="${pal.sideBoxBg}" stroke="${pal.boxStroke}" stroke-width="1.25"/>`,
      `<text x="518" y="395" font-family="${fontSans}" font-size="12" font-weight="700" fill="${pal.ink}">Reports not retrieved</text>`,
      `<text x="844" y="395" text-anchor="end" font-family="${fontMono}" font-size="12" font-weight="700" font-variant-numeric="tabular-nums" fill="${pal.ink}">n = ${fmtN(m.reportsNotRetrieved)}</text>`,
      `<text x="518" y="424" font-family="${fontSans}" font-size="11" fill="${pal.muted}">Pending institutional library proxy or ILL lookup</text>`,
      `<text x="518" y="452" font-family="${fontMono}" font-size="10.2" font-variant-numeric="tabular-nums" fill="${pal.muted}">Follow-Up Queue: ${fmtN(m.followUpPendingCount)} pending | ${fmtN(m.followUpResolvedCount)} resolved</text>`,

      // Stage 3 -> Stage 4 Arrow
      arrowDown(260, 482, 508),

      // Stage 4: Included
      `<rect x="72" y="508" width="376" height="94" rx="6" fill="${pal.boxBg}" stroke="${pal.includedStroke}" stroke-width="1.6"/>`,
      `<text x="88" y="538" font-family="${fontSans}" font-size="12.2" font-weight="700" fill="${pal.ink}">Studies included in synthesis / review</text>`,
      `<text x="432" y="538" text-anchor="end" font-family="${fontMono}" font-size="13" font-weight="700" font-variant-numeric="tabular-nums" fill="${pal.includedStroke}">n = ${fmtN(m.studiesIncludedInReview)}</text>`,
      `<text x="88" y="566" font-family="${fontSans}" font-size="11.2" fill="${pal.muted}">Full-text reports of included studies</text>`,
      `<text x="432" y="566" text-anchor="end" font-family="${fontMono}" font-size="11.5" font-weight="700" font-variant-numeric="tabular-nums" fill="${pal.ink}">n = ${fmtN(m.reportsOfIncludedStudies)}</text>`,
      `<text x="88" y="588" font-family="${fontMono}" font-size="9.8" fill="${pal.muted}">PRISMA 2020 Compliant · Aporia Atelier Library Sentinel</text>`,

      `</svg>`,
    ];

    return parts.join("");
  }

  // ── [I-1] Study Chronicle L0 PRISMA Metrics Summarizer ─────────────────────

  function summarizeSentinelChronicleL0Metrics(opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const hyg = o.hygieneSummary && typeof o.hygieneSummary === "object" ? o.hygieneSummary : null;
    const hygieneDuplicateCount =
      o.hygieneDuplicateCount != null
        ? Math.max(0, Math.floor(Number(o.hygieneDuplicateCount) || 0))
        : hyg
        ? Math.max(0, Math.floor(Number(hyg.duplicateGroupCount != null ? hyg.duplicateGroupCount : hyg.duplicateCount) || 0))
        : 0;
    const hygieneScore =
      hyg && typeof hyg.healthScore === "number" && Number.isFinite(hyg.healthScore)
        ? Math.max(0, Math.min(100, Math.round(hyg.healthScore)))
        : hyg && typeof hyg.hygieneScore === "number" && Number.isFinite(hyg.hygieneScore)
        ? Math.max(0, Math.min(100, Math.round(hyg.hygieneScore)))
        : null;

    const includeArchived =
      o.includeArchivedForStudy !== undefined
        ? o.includeArchivedForStudy
        : Boolean(o.studyName && String(o.studyName).trim());

    const prisma = computePrisma2020FlowMetrics({
      activeLedger: o.activeLedger,
      archivedLedgers: o.archivedLedgers,
      includeArchivedForStudy: includeArchived,
      studyName: o.studyName,
      hygieneDuplicateCount,
      followUpQueue: o.followUpQueue,
      skippedWorks: o.skippedWorks,
      matrixPrismaCounts: o.matrixPrismaCounts,
    });

    const sessionName = String(prisma.sessionName || "Discovery Session").trim() || "Discovery Session";
    const queriesAndHarvests = prisma.queriesAndHarvests;
    const uniqueWorksScreened = prisma.recordsScreened;
    const ownedScreenedCount = prisma.alreadyOwnedScreened;
    const importedTotal = prisma.totalImportsCount;
    const importedWithPdf = prisma.pdfImportsCount;
    const importedMetadataOnly = prisma.metadataOnlyImportsCount;
    const excludedSkippedCount = prisma.recordsExcluded;
    const followUpPendingCount = prisma.followUpPendingCount;
    const followUpResolvedCount = prisma.followUpResolvedCount;

    const hasDiscoveryActivity = Boolean(
      queriesAndHarvests > 0 ||
      uniqueWorksScreened > 0 ||
      importedTotal > 0 ||
      excludedSkippedCount > 0 ||
      followUpPendingCount > 0 ||
      followUpResolvedCount > 0
    );

    const headlineSegments = [];
    if (hasDiscoveryActivity) {
      headlineSegments.push(queriesAndHarvests + " search/harvest event" + (queriesAndHarvests === 1 ? "" : "s"));
      headlineSegments.push(
        uniqueWorksScreened +
          " screened" +
          (ownedScreenedCount > 0 ? " (" + ownedScreenedCount + " already owned)" : "")
      );
      headlineSegments.push(
        importedTotal +
          " imported (" +
          importedWithPdf +
          " PDF, " +
          importedMetadataOnly +
          " metadata-only)"
      );
      if (excludedSkippedCount > 0) {
        headlineSegments.push(excludedSkippedCount + " excluded");
      }
      if (followUpPendingCount > 0 || followUpResolvedCount > 0) {
        headlineSegments.push(followUpPendingCount + " follow-up pending");
      }
    } else if (hyg && hyg.totalItems != null) {
      headlineSegments.push(Number(hyg.totalItems || 0) + " library items scanned");
    } else {
      headlineSegments.push("0 discovery screening events recorded");
    }
    if (hygieneScore !== null) {
      headlineSegments.push("Hygiene " + hygieneScore + "/100");
    }
    const prismaHeadline = headlineSegments.join(" · ");

    return {
      sessionName,
      studyName: prisma.studyName,
      sessionCount: prisma.sessionCount,
      queriesAndHarvests,
      uniqueWorksScreened,
      ownedScreenedCount,
      importedTotal,
      importedWithPdf,
      importedMetadataOnly,
      excludedSkippedCount,
      exclusionReasons: prisma.exclusionReasons,
      followUpPendingCount,
      followUpResolvedCount,
      hygieneDuplicateCount,
      hygieneScore,
      hasDiscoveryActivity,
      prismaHeadline,
      prisma,
    };
  }

  // ── [I-9] Cross-Host (Obsidian ⇄ Zotero :23119) Idempotent Union Sync Merger ─

  function parseSyncIsoTimestampMs(rawIso) {
    if (!rawIso) return 0;
    const ms = Date.parse(String(rawIso).trim());
    return Number.isFinite(ms) && ms > 0 ? ms : 0;
  }

  function sanitizeUvChannelColorEntry(rawVal) {
    if (!rawVal) return null;
    if (typeof rawVal === "string") {
      const s = rawVal.trim();
      if (/^#[0-9A-Fa-f]{3,8}$/.test(s) || /^[A-Za-z0-9_-]{2,32}$/.test(s)) {
        return s;
      }
      return null;
    }
    if (typeof rawVal === "object" && !Array.isArray(rawVal)) {
      const d = String(rawVal.darkHex || "").trim();
      const l = String(rawVal.lightHex || "").trim();
      if (/^#[0-9A-Fa-f]{3,8}$/.test(d) && /^#[0-9A-Fa-f]{3,8}$/.test(l)) {
        return { darkHex: d.toLowerCase(), lightHex: l.toLowerCase() };
      }
    }
    return null;
  }

  function sanitizeUvChannelColorsMap(rawObj) {
    if (!rawObj || typeof rawObj !== "object" || Array.isArray(rawObj)) return {};
    const out = {};
    const allowedChannels = ["query", "study", "methods", "imrad"];
    for (let i = 0; i < allowedChannels.length; i++) {
      const ch = allowedChannels[i];
      const clean = sanitizeUvChannelColorEntry(rawObj[ch]);
      if (clean !== null) out[ch] = clean;
    }
    return out;
  }

  function sanitizeUvDimStrengthValue(rawDim) {
    if (rawDim === null || rawDim === undefined || rawDim === "") return "";
    if (typeof rawDim === "number" && Number.isFinite(rawDim)) {
      return Math.max(0, Math.min(100, rawDim));
    }
    const s = String(rawDim).trim().toLowerCase();
    if (/^[a-z0-9_-]{2,24}$/.test(s)) return s;
    return "";
  }

  function mergeCrossHostSentinelSyncPayload(localPayload, remotePayload) {
    const loc = localPayload && typeof localPayload === "object" ? localPayload : {};
    const rem = remotePayload && typeof remotePayload === "object" ? remotePayload : {};

    // 1. Merge followUpQueue by trackingKey, preferring newer updatedAtISO while preserving resolved/pdfNowInLibrary/memo/citekey/itemKey
    const fuCombined = []
      .concat(Array.isArray(loc.followUpQueue) ? loc.followUpQueue : [])
      .concat(Array.isArray(rem.followUpQueue) ? rem.followUpQueue : []);
    const fuEntries = [];
    const fuKeyToIdx = new Map();

    for (let i = 0; i < fuCombined.length; i++) {
      const raw = fuCombined[i];
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
      const primaryTk = String(raw.trackingKey || computeWorkTrackingKey(raw) || raw.queueId || "").trim();
      const allKeys = Array.from(
        new Set(
          [primaryTk]
            .concat(Array.isArray(raw.allKeys) ? raw.allKeys : [])
            .concat(extractAllWorkTrackingKeys(raw))
            .map((k) => String(k || "").trim())
            .filter(Boolean)
        )
      );
      if (!primaryTk && !raw.title) continue;

      let matchIdx = -1;
      for (let k = 0; k < allKeys.length; k++) {
        if (fuKeyToIdx.has(allKeys[k])) {
          matchIdx = fuKeyToIdx.get(allKeys[k]);
          break;
        }
      }

      if (matchIdx < 0) {
        const idx = fuEntries.length;
        const resolvedTk = primaryTk || String(raw.queueId || ("fu_sync_" + (idx + 1)));
        const cleanEntry = Object.assign({}, raw, {
          queueId: String(raw.queueId || resolvedTk),
          trackingKey: resolvedTk,
          allKeys,
          title: String(raw.title || ""),
          authorsLabel: String(raw.authorsLabel || ""),
          firstAuthor: String(raw.firstAuthor || ""),
          year: String(raw.year || ""),
          venue: String(raw.venue || ""),
          doi: normalizeDoi(raw.doi || ""),
          openAlexId: normalizeOpenAlexWorkId(raw.openAlexId || ""),
          isbn: String(raw.isbn || ""),
          url: safeHttpUrl(raw.url) || "",
          oaPdfUrl: safeHttpUrl(raw.oaPdfUrl) || "",
          citekey: String(raw.citekey || "").replace(/^@+/, "").trim(),
          itemKey: String(raw.itemKey || "").trim(),
          vaultMdPath: String(raw.vaultMdPath || "").trim(),
          reason: getFollowUpReasonSpec(raw.reason).id,
          memo: String(raw.memo || "").trim().slice(0, 240),
          resolved: Boolean(raw.resolved),
          pdfNowInLibrary: Boolean(raw.pdfNowInLibrary),
          addedAtISO: String(raw.addedAtISO || raw.updatedAtISO || ""),
          updatedAtISO: String(raw.updatedAtISO || raw.addedAtISO || ""),
        });
        fuEntries.push(cleanEntry);
        for (let k = 0; k < allKeys.length; k++) fuKeyToIdx.set(allKeys[k], idx);
      } else {
        const prev = fuEntries[matchIdx];
        const prevMs = parseSyncIsoTimestampMs(prev.updatedAtISO || prev.addedAtISO);
        const rawMs = parseSyncIsoTimestampMs(raw.updatedAtISO || raw.addedAtISO);
        const fuSig = (obj) =>
          [
            String(obj.title || ""),
            String(obj.memo || ""),
            String(obj.authorsLabel || ""),
            String(obj.firstAuthor || ""),
            String(obj.year || ""),
            String(obj.venue || ""),
            String(obj.citekey || "").replace(/^@+/, "").trim(),
            String(obj.itemKey || "").trim(),
            String(obj.vaultMdPath || "").trim(),
            safeHttpUrl(obj.url) || "",
            safeHttpUrl(obj.oaPdfUrl) || "",
            getFollowUpReasonSpec(obj.reason).id,
          ].join("\u0001");
        const rawIsNewer = rawMs !== prevMs ? rawMs > prevMs : fuSig(raw) > fuSig(prev);
        const newer = rawIsNewer ? raw : prev;
        const older = rawIsNewer ? prev : raw;

        const unionKeys = Array.from(new Set([].concat(prev.allKeys || [], allKeys))).sort();
        const preferredTk =
          unionKeys.find((k) => k.indexOf("doi:") === 0) ||
          unionKeys.find((k) => k.indexOf("oa:") === 0) ||
          String(newer.trackingKey || older.trackingKey || primaryTk);

        const prevAddMs = parseSyncIsoTimestampMs(prev.addedAtISO);
        const rawAddMs = parseSyncIsoTimestampMs(raw.addedAtISO);
        const earliestAddedISO =
          prevAddMs > 0 && rawAddMs > 0
            ? (prevAddMs < rawAddMs
              ? prev.addedAtISO
              : prevAddMs > rawAddMs
              ? raw.addedAtISO
              : String(prev.addedAtISO) <= String(raw.addedAtISO)
              ? prev.addedAtISO
              : raw.addedAtISO)
            : String(newer.addedAtISO || older.addedAtISO || "");

        const baseFu = {};
        const extraFuKeys = Array.from(new Set([].concat(Object.keys(older), Object.keys(newer)))).sort();
        for (let ek = 0; ek < extraFuKeys.length; ek++) {
          const fk = extraFuKeys[ek];
          baseFu[fk] = newer[fk] !== undefined ? newer[fk] : older[fk];
        }
        const mergedFu = Object.assign(baseFu, {
          queueId: String(newer.queueId || older.queueId || preferredTk),
          trackingKey: preferredTk,
          allKeys: unionKeys,
          title: String(newer.title || older.title || ""),
          authorsLabel: String(newer.authorsLabel || older.authorsLabel || ""),
          firstAuthor: String(newer.firstAuthor || older.firstAuthor || ""),
          year: String(newer.year || older.year || ""),
          venue: String(newer.venue || older.venue || ""),
          doi: normalizeDoi(newer.doi || older.doi || ""),
          openAlexId: normalizeOpenAlexWorkId(newer.openAlexId || older.openAlexId || ""),
          isbn: String(newer.isbn || older.isbn || ""),
          url: safeHttpUrl(newer.url) || safeHttpUrl(older.url) || "",
          oaPdfUrl: safeHttpUrl(newer.oaPdfUrl) || safeHttpUrl(older.oaPdfUrl) || "",
          citekey: String(newer.citekey || older.citekey || "").replace(/^@+/, "").trim(),
          itemKey: String(newer.itemKey || older.itemKey || "").trim(),
          vaultMdPath: String(newer.vaultMdPath || older.vaultMdPath || "").trim(),
          reason: getFollowUpReasonSpec(newer.reason || older.reason).id,
          memo: (String(newer.memo || "").trim() || String(older.memo || "").trim()).slice(0, 240),
          resolved: Boolean(prev.resolved || raw.resolved),
          pdfNowInLibrary: Boolean(prev.pdfNowInLibrary || raw.pdfNowInLibrary),
          addedAtISO: earliestAddedISO,
          updatedAtISO: String(
            newer.updatedAtISO || newer.addedAtISO || older.updatedAtISO || older.addedAtISO || ""
          ),
        });
        fuEntries[matchIdx] = mergedFu;
        for (let k = 0; k < unionKeys.length; k++) fuKeyToIdx.set(unionKeys[k], matchIdx);
      }
    }

    const canonicalSortKeys = (obj) => {
      const sorted = {};
      const ks = Object.keys(obj).sort();
      for (let ki = 0; ki < ks.length; ki++) {
        sorted[ks[ki]] = obj[ks[ki]];
      }
      return sorted;
    };

    fuEntries.sort((a, b) => {
      const ma = parseSyncIsoTimestampMs(a.updatedAtISO || a.addedAtISO);
      const mb = parseSyncIsoTimestampMs(b.updatedAtISO || b.addedAtISO);
      if (mb !== ma) return mb - ma;
      return String(a.trackingKey || "").localeCompare(String(b.trackingKey || ""));
    });
    const mergedFollowUpQueue = fuEntries.slice(0, 400).map(canonicalSortKeys);

    // 2. Merge skippedWorks by trackingKey, capped cleanly at 500
    const skCombined = []
      .concat(Array.isArray(loc.skippedWorks) ? loc.skippedWorks : [])
      .concat(Array.isArray(rem.skippedWorks) ? rem.skippedWorks : []);
    const skEntries = [];
    const skKeyToIdx = new Map();

    for (let i = 0; i < skCombined.length; i++) {
      const raw = skCombined[i];
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
      const primaryTk = String(raw.trackingKey || computeWorkTrackingKey(raw) || raw.skipId || "").trim();
      const allKeys = Array.from(
        new Set(
          [primaryTk]
            .concat(Array.isArray(raw.allKeys) ? raw.allKeys : [])
            .concat(extractAllWorkTrackingKeys(raw))
            .map((k) => String(k || "").trim())
            .filter(Boolean)
        )
      ).sort();
      if (!primaryTk && !raw.title) continue;

      let matchIdx = -1;
      for (let k = 0; k < allKeys.length; k++) {
        if (skKeyToIdx.has(allKeys[k])) {
          matchIdx = skKeyToIdx.get(allKeys[k]);
          break;
        }
      }

      if (matchIdx < 0) {
        const idx = skEntries.length;
        const resolvedSkTk = primaryTk || String(raw.skipId || ("skip_sync_" + (idx + 1)));
        const cleanSk = Object.assign({}, raw, {
          skipId: String(raw.skipId || resolvedSkTk),
          trackingKey: resolvedSkTk,
          allKeys,
          title: String(raw.title || ""),
          authorsLabel: String(raw.authorsLabel || ""),
          year: String(raw.year || ""),
          venue: String(raw.venue || ""),
          doi: normalizeDoi(raw.doi || ""),
          openAlexId: normalizeOpenAlexWorkId(raw.openAlexId || ""),
          reason: getSkipReasonSpec(raw.reason).id,
          note: String(raw.note || "").trim().slice(0, 160),
          excludedAtISO: String(raw.excludedAtISO || raw.updatedAtISO || ""),
          updatedAtISO: String(raw.updatedAtISO || raw.excludedAtISO || ""),
        });
        skEntries.push(cleanSk);
        for (let k = 0; k < allKeys.length; k++) skKeyToIdx.set(allKeys[k], idx);
      } else {
        const prev = skEntries[matchIdx];
        const prevMs = parseSyncIsoTimestampMs(prev.updatedAtISO || prev.excludedAtISO);
        const rawMs = parseSyncIsoTimestampMs(raw.updatedAtISO || raw.excludedAtISO);
        const skSig = (obj) =>
          [
            String(obj.title || ""),
            String(obj.note || "").trim().slice(0, 160),
            String(obj.authorsLabel || ""),
            String(obj.year || ""),
            String(obj.venue || ""),
            getSkipReasonSpec(obj.reason).id,
          ].join("\u0001");
        const rawIsNewer = rawMs !== prevMs ? rawMs > prevMs : skSig(raw) > skSig(prev);
        const newer = rawIsNewer ? raw : prev;
        const older = rawIsNewer ? prev : raw;
        const unionKeys = Array.from(new Set([].concat(prev.allKeys || [], allKeys))).sort();
        const preferredTk =
          unionKeys.find((k) => k.indexOf("doi:") === 0) ||
          unionKeys.find((k) => k.indexOf("oa:") === 0) ||
          String(newer.trackingKey || older.trackingKey || primaryTk);

        const prevExMs = parseSyncIsoTimestampMs(prev.excludedAtISO);
        const rawExMs = parseSyncIsoTimestampMs(raw.excludedAtISO);
        const earliestExcludedISO =
          prevExMs > 0 && rawExMs > 0
            ? (prevExMs < rawExMs
              ? prev.excludedAtISO
              : prevExMs > rawExMs
              ? raw.excludedAtISO
              : String(prev.excludedAtISO) <= String(raw.excludedAtISO)
              ? prev.excludedAtISO
              : raw.excludedAtISO)
            : String(older.excludedAtISO || newer.excludedAtISO || "");

        const baseSk = {};
        const extraSkKeys = Array.from(new Set([].concat(Object.keys(older), Object.keys(newer)))).sort();
        for (let ek = 0; ek < extraSkKeys.length; ek++) {
          const fk = extraSkKeys[ek];
          baseSk[fk] = newer[fk] !== undefined ? newer[fk] : older[fk];
        }
        const mergedSk = Object.assign(baseSk, {
          skipId: String(newer.skipId || older.skipId || preferredTk),
          trackingKey: preferredTk,
          allKeys: unionKeys,
          title: String(newer.title || older.title || ""),
          authorsLabel: String(newer.authorsLabel || older.authorsLabel || ""),
          year: String(newer.year || older.year || ""),
          venue: String(newer.venue || older.venue || ""),
          doi: normalizeDoi(newer.doi || older.doi || ""),
          openAlexId: normalizeOpenAlexWorkId(newer.openAlexId || older.openAlexId || ""),
          reason: getSkipReasonSpec(newer.reason || older.reason).id,
          note: (String(newer.note || "").trim() || String(older.note || "").trim()).slice(0, 160),
          excludedAtISO: earliestExcludedISO,
          updatedAtISO: String(
            newer.updatedAtISO || newer.excludedAtISO || older.updatedAtISO || older.excludedAtISO || ""
          ),
        });
        skEntries[matchIdx] = mergedSk;
        for (let k = 0; k < unionKeys.length; k++) skKeyToIdx.set(unionKeys[k], matchIdx);
      }
    }

    skEntries.sort((a, b) => {
      const ma = parseSyncIsoTimestampMs(a.updatedAtISO || a.excludedAtISO);
      const mb = parseSyncIsoTimestampMs(b.updatedAtISO || b.excludedAtISO);
      if (mb !== ma) return mb - ma;
      return String(a.trackingKey || "").localeCompare(String(b.trackingKey || ""));
    });
    const mergedSkippedWorks = skEntries.slice(0, 500).map(canonicalSortKeys);

    // 3. Merge institutionalProxyPrefix (strict https://-only, strip user:pass@ & secret query params)
    const SENSITIVE_PROXY_PARAM_RE = /^(?:token|access_token|refresh_token|apikey|api_key|secret|password|passwd|pwd|jwt|bearer|auth|authorization|key|sid|session|sessionid|cookie)$/i;
    const sanitizeSyncProxyPrefix = (pfx) => {
      let s = String(pfx || "").trim();
      if (!s || /[\x00-\x1F\x7F\s"'<>\\]/.test(s)) return "";
      if (!/^https:\/\//i.test(s)) return "";
      // Strip embedded user:pass@ credentials before host
      s = s.replace(/^(https:\/\/)[^/?#@]+@/i, "$1");
      const qIdx = s.indexOf("?");
      if (qIdx >= 0) {
        const base = s.slice(0, qIdx);
        const rawQuery = s.slice(qIdx + 1);
        const keptParams = [];
        const parts = rawQuery.split("&");
        for (let pi = 0; pi < parts.length; pi++) {
          const part = parts[pi];
          if (!part) continue;
          const eq = part.indexOf("=");
          const pName = (eq >= 0 ? part.slice(0, eq) : part).trim();
          const pVal = eq >= 0 ? part.slice(eq + 1) : "";
          if (SENSITIVE_PROXY_PARAM_RE.test(pName)) continue;
          if (/^(?:sk-[A-Za-z0-9_-]{12,}|AIza[0-9A-Za-z_-]{20,}|ghp_[0-9A-Za-z]{20,})/.test(pVal)) continue;
          keptParams.push(part);
        }
        s = keptParams.length > 0 ? (base + "?" + keptParams.join("&")) : base;
      }
      return buildInstitutionalProxyUrl("https://doi.org/10.1000/probe", s) ? s : "";
    };
    const locProxy = sanitizeSyncProxyPrefix(loc.institutionalProxyPrefix);
    const remProxy = sanitizeSyncProxyPrefix(rem.institutionalProxyPrefix);
    const locGenMs = parseSyncIsoTimestampMs(loc.proxyUpdatedAtISO || loc.savedAtISO || loc.updatedAtISO || loc.uvUpdatedAtISO);
    const remGenMs = parseSyncIsoTimestampMs(rem.proxyUpdatedAtISO || rem.savedAtISO || rem.updatedAtISO || rem.uvUpdatedAtISO);
    let institutionalProxyPrefix = "";
    if (locProxy && remProxy) {
      if (remGenMs !== locGenMs) {
        institutionalProxyPrefix = remGenMs > locGenMs ? remProxy : locProxy;
      } else {
        institutionalProxyPrefix = remProxy > locProxy ? remProxy : locProxy;
      }
    } else {
      institutionalProxyPrefix = locProxy || remProxy || "";
    }

    // 4. Merge UV Lens palette (newer uvUpdatedAtISO wins; deterministic tie-break on equal timestamps)
    const locUvObj = loc.uvLens && typeof loc.uvLens === "object" ? loc.uvLens : {};
    const remUvObj = rem.uvLens && typeof rem.uvLens === "object" ? rem.uvLens : {};
    const locUvIso = String(loc.uvUpdatedAtISO || locUvObj.updatedAtISO || "");
    const remUvIso = String(rem.uvUpdatedAtISO || remUvObj.updatedAtISO || "");
    const locUvMs = parseSyncIsoTimestampMs(locUvIso);
    const remUvMs = parseSyncIsoTimestampMs(remUvIso);

    const locColors = sanitizeUvChannelColorsMap(loc.uvChannelColors || loc.channelColors || locUvObj.channelColors);
    const remColors = sanitizeUvChannelColorsMap(rem.uvChannelColors || rem.channelColors || remUvObj.channelColors);
    const mergedColorsRaw = {};
    const allColorChs = Array.from(new Set([].concat(Object.keys(locColors), Object.keys(remColors)))).sort();
    for (let ci = 0; ci < allColorChs.length; ci++) {
      const ch = allColorChs[ci];
      const lv = locColors[ch] || "";
      const rv = remColors[ch] || "";
      if (lv && rv) {
        mergedColorsRaw[ch] = remUvMs !== locUvMs ? (remUvMs > locUvMs ? rv : lv) : (rv > lv ? rv : lv);
      } else {
        mergedColorsRaw[ch] = lv || rv;
      }
    }
    const uvChannelColors = sanitizeUvChannelColorsMap(mergedColorsRaw);

    const locDim = sanitizeUvDimStrengthValue(
      loc.uvDimStrength !== undefined
        ? loc.uvDimStrength
        : loc.dimStrength !== undefined
        ? loc.dimStrength
        : locUvObj.dimStrength
    );
    const remDim = sanitizeUvDimStrengthValue(
      rem.uvDimStrength !== undefined
        ? rem.uvDimStrength
        : rem.dimStrength !== undefined
        ? rem.dimStrength
        : remUvObj.dimStrength
    );
    let uvDimStrength = "balanced";
    if (locDim && remDim) {
      uvDimStrength = remUvMs !== locUvMs ? (remUvMs > locUvMs ? remDim : locDim) : (remDim > locDim ? remDim : locDim);
    } else {
      uvDimStrength = locDim || remDim || "balanced";
    }
    const uvUpdatedAtISO =
      remUvMs !== locUvMs
        ? (remUvMs > locUvMs ? (remUvIso || locUvIso) : (locUvIso || remUvIso))
        : (remUvIso > locUvIso ? remUvIso : (locUvIso || remUvIso));

    const extractTermsArr = (p, pUv) => {
      if (Array.isArray(p.uvCustomTerms)) return p.uvCustomTerms;
      if (Array.isArray(p.uvSkimCustomTerms)) return p.uvSkimCustomTerms;
      if (Array.isArray(p.customTerms)) return p.customTerms;
      if (Array.isArray(pUv.customTerms)) return pUv.customTerms;
      return [];
    };
    const normalizeUvTermEntry = (item) => {
      if (item === null || item === undefined) return null;
      const rawCh = item && typeof item === "object" ? String(item.channel || "").trim().toLowerCase() : "";
      const channel = rawCh === "study" || rawCh === "methods" || rawCh === "imrad" ? rawCh : "";
      const lbl = String(typeof item === "string" ? item : (item && item.label) || "")
        .replace(/[\r\n\t]+/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 120);
      if (!lbl) return null;
      return { low: lbl.toLowerCase(), label: lbl, channel };
    };
    const normLocTerms = extractTermsArr(loc, locUvObj).map(normalizeUvTermEntry).filter(Boolean);
    const normRemTerms = extractTermsArr(rem, remUvObj).map(normalizeUvTermEntry).filter(Boolean);

    let orderedTermStreams = [];
    if (remUvMs !== locUvMs) {
      orderedTermStreams = remUvMs > locUvMs ? [normRemTerms, normLocTerms] : [normLocTerms, normRemTerms];
    } else {
      // Equal timestamps: if one set is a strict superset (re-merge idempotency), keep superset order; otherwise sort deterministically by lowercase key!
      const locSet = new Set(normLocTerms.map((t) => t.low));
      const remSet = new Set(normRemTerms.map((t) => t.low));
      const locSuperset = normRemTerms.every((t) => locSet.has(t.low)) && locSet.size > remSet.size;
      const remSuperset = normLocTerms.every((t) => remSet.has(t.low)) && remSet.size > locSet.size;
      if (locSuperset) {
        orderedTermStreams = [normLocTerms, normRemTerms];
      } else if (remSuperset) {
        orderedTermStreams = [normRemTerms, normLocTerms];
      } else {
        const combinedSorted = [].concat(normLocTerms, normRemTerms).sort((a, b) => {
          if (a.low !== b.low) return a.low.localeCompare(b.low);
          if (Boolean(b.channel) !== Boolean(a.channel)) return b.channel ? 1 : -1;
          if (a.channel !== b.channel) return b.channel.localeCompare(a.channel);
          return b.label.localeCompare(a.label);
        });
        orderedTermStreams = [combinedSorted];
      }
    }

    const termMap = new Map();
    for (let si = 0; si < orderedTermStreams.length; si++) {
      const stream = orderedTermStreams[si];
      for (let ti = 0; ti < stream.length; ti++) {
        const entry = stream[ti];
        if (!termMap.has(entry.low)) {
          if (termMap.size < 40) termMap.set(entry.low, { label: entry.label, channel: entry.channel });
        } else {
          const existing = termMap.get(entry.low);
          if (!existing.channel && entry.channel) existing.channel = entry.channel;
        }
      }
    }
    const uvCustomTerms = [];
    termMap.forEach((v) => {
      uvCustomTerms.push(v.channel ? { label: v.label, channel: v.channel } : v.label);
    });

    return {
      followUpQueue: mergedFollowUpQueue,
      skippedWorks: mergedSkippedWorks,
      institutionalProxyPrefix,
      uvChannelColors,
      uvDimStrength,
      uvCustomTerms,
      uvUpdatedAtISO,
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
    isAllCapsAcronym,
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
    extractOpenAlexResponseMeta,
    parseOpenAlexPageMeta: extractOpenAlexResponseMeta,
    buildOpenAlexResolveWorkUrl,
    indexLibraryItemsForLookup,
    matchCandidateInLibrary,
    deriveWorkPeerReviewSignals,
    normalizeFrontierResults,
    summarizeFrontierTelemetry,
    filterFrontierResultsByLens,
    renderFrontierTelemetryGaugeSVG,
    extractFrontierSeedsFromObjectives,
    mergeActiveFrontierSeeds,
    formatFrontierDigestMD,
    formatHygieneReportMD,
    parseSelectedReferenceText,
    parseBibliographyBlock,
    extractPdfPageLinesForBibliography,
    extractBibliographySectionFromText,
    harvestDocumentReferences,
    sanitizeSearchQueryText,
    buildCitationChaserLookupUrls,
    buildCitationChaserFallbackSearchUrls,
    buildChaserEnrichmentUrls,
    extractAbstractFromHtmlMeta,
    mergeChaserEnrichmentPayload,
    scoreCitationChaserCandidate,
    parseCitationChaserCandidate,
    parseCitationChaserCandidates,
    selectBestCitationChaserCandidate,
    buildFallbackCandidateFromParsedEntry,
    buildUnpaywallLookupUrl,
    extractUnpaywallPdfUrl,
    planZoteroImportItem,
    formatCandidatesBibtex,
    formatCandidatesRis,
    formatCandidatesApa7,
    formatChaserAuditMD,
    detectTagCaseCollisions,
    detectFuzzyTagClusters,
    detectPublisherAutoTags,
    lintAttachmentFilenames,
    detectBrokenLinkedAttachments,
    inferBrokenPathPrefixSuggestions,
    previewLinkedAttachmentPathRelink,
    isLikelyScannedImageOnlyPdf,
    detectScannedImageOnlyPdfs,
    buildSampleHygieneItems,
    buildSampleHygieneAudit,
    foldDestinationSearchText,
    buildImportDestinationsCatalog,
    resolveImportDestination,
    filterImportDestinations,
    formatDestinationButtonParts,
    buildUvTermRegex,
    extractUvSkimTerms,
    segmentAbstractForUvSkim,
    SENTINEL_SESSION_SCHEMA,
    FOLLOWUP_REASON_SPECS,
    SKIP_REASON_SPECS,
    getFollowUpReasonSpec,
    getSkipReasonSpec,
    extractAllWorkTrackingKeys,
    computeWorkTrackingKey,
    buildInstitutionalProxyUrl,
    extractNormalizedWorkFields,
    buildExternalRetrievalLinks,
    inferDefaultFollowUpReason,
    findFollowUpQueueIndex,
    findFollowUpQueueEntry,
    upsertFollowUpQueueItem,
    removeFollowUpQueueItem,
    reconcileFollowUpQueueWithLibrary,
    findSkippedWorkIndex,
    isWorkInSkippedList,
    upsertSkippedWork,
    removeSkippedWork,
    createSentinelSessionLedger,
    sanitizeSentinelSessionLedger,
    recordSessionTrailEvent,
    recordSessionImportEvent,
    removeSessionImportEvent,
    archiveAndStartNewSession,
    formatFollowUpQueueMD,
    formatSentinelSessionReportMD,
    serializeSentinelWorkingSession,
    hydrateSentinelWorkingSession,
    hasMeaningfulSentinelSession,
    summarizeSentinelSessionLabel,
    pruneSentinelSessionSnapshots,
    buildSentinelSessionSnapshot,
    rankMissingCoCitedWorks,
    detectBibExportFormat,
    parseStructuredBibExport,
    computePrisma2020FlowMetrics,
    renderPrisma2020FlowDiagramSVG,
    summarizeSentinelChronicleL0Metrics,
    mergeCrossHostSentinelSyncPayload,
  };
});
