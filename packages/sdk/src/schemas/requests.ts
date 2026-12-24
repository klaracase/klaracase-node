import * as z from "zod/mini";
import {
  BRANCHES,
  CITATION_DIRECTIONS,
  CITED_STATUTES,
  DECISION_SECTIONS,
  DOCUMENT_TYPES,
  FACET_FIELDS,
  MAX_CITED_STATUTES,
  SEARCH_MODES,
  SEARCH_SORTS,
} from "../enums.js";
import { described, isoDate, open } from "./common.js";

/** Court jurisdiction (Gerichtsbarkeit), not the legal subject area. */
export const branchSchema = described(
  z.enum(BRANCHES),
  'Court jurisdiction (Gerichtsbarkeit), not the legal subject area. "patent" covers the Bundespatentgericht and the EPO Boards of Appeal; BGH patent decisions sit under "ordentlich".',
);
/** Retrieval mode of a search. */
export const searchModeSchema = described(z.enum(SEARCH_MODES), "Retrieval mode. Default hybrid.");
/** Result ordering of a decision search. */
export const searchSortSchema = described(
  z.enum(SEARCH_SORTS),
  'Result ordering: "relevance" (default) or "most_cited".',
);
/** Document type of a decision. */
export const documentTypeSchema = described(
  z.enum(DOCUMENT_TYPES),
  "Restrict to one document type.",
);
/** A statute the `cited_statutes` filter accepts. */
export const citedStatuteSchema = z.enum(CITED_STATUTES);
/** Direction of the citation graph. */
export const citationDirectionSchema = z.enum(CITATION_DIRECTIONS);
/** A named section of a decision text. */
export const decisionSectionSchema = open(DECISION_SECTIONS, "Return only this section.");
/** A facet field. */
export const facetFieldSchema = open(FACET_FIELDS, "The facet field to count.");

const query = described(
  z.string().check(z.minLength(2), z.maxLength(500)),
  "Search query in German legal-concept phrasing, 2 to 500 characters.",
);
const court = described(
  z.string().check(z.maxLength(100)),
  "Court name as list_facets gives it, for example BGH.",
);
const citedNorm = described(
  z.string().check(z.maxLength(120)),
  "Decisions that cite this norm, for example § 906 BGB.",
);
const citedStatutes = described(
  z.readonly(z.array(citedStatuteSchema).check(z.maxLength(MAX_CITED_STATUTES))),
  `Decisions that cite any section of these statutes. At most ${MAX_CITED_STATUTES}.`,
);
const bridge = described(
  z.boolean(),
  "Let the server add legal-register terms to the query. Default true.",
);

const searchFiltersShape = {
  court: z.optional(court),
  branch: z.optional(branchSchema),
  spruchkoerper: z.optional(
    described(
      z.string().check(z.maxLength(120)),
      'Chamber or senate filter (Spruchkörper), e.g. "VIII. Zivilsenat" or "2. Senat".',
    ),
  ),
  area: z.optional(
    described(
      z.string().check(z.maxLength(120)),
      'Legal subject area filter (Rechtsgebiet), e.g. "Mietrecht" or "Arbeitsrecht".',
    ),
  ),
  sort: z.optional(searchSortSchema),
  document_type: z.optional(documentTypeSchema),
  cited_norm: z.optional(citedNorm),
  cited_statutes: z.optional(citedStatutes),
  date_from: z.optional(isoDate("Earliest decision date, YYYY-MM-DD.")),
  date_to: z.optional(isoDate("Latest decision date, YYYY-MM-DD.")),
  mode: z.optional(searchModeSchema),
  limit: z.optional(
    described(z.int().check(z.gte(1), z.lte(20)), "Maximum results. Default and cap: 20."),
  ),
  page: z.optional(described(z.int().check(z.gte(1), z.lte(10)), "Page number, 1 to 10.")),
  bridge: z.optional(bridge),
} as const;

/** Filters of `GET /decisions/search`. */
export const decisionSearchFiltersSchema = z.looseObject(searchFiltersShape);

/** Input of `decisions.search`. */
export const searchDecisionsInputSchema = z.looseObject({
  query,
  ...searchFiltersShape,
});

/** Filters of `GET /search`. */
export const crossTypeSearchFiltersSchema = z.looseObject({
  jurisdiction: z.optional(
    open(["DE", "EU", "XI"] as const, "Narrows the laws section only (DE, EU or XI)."),
  ),
  court: z.optional(court),
  branch: z.optional(branchSchema),
  date_from: z.optional(isoDate("Earliest decision date, YYYY-MM-DD.")),
  date_to: z.optional(isoDate("Latest decision date, YYYY-MM-DD.")),
  mode: z.optional(searchModeSchema),
  document_type: z.optional(documentTypeSchema),
  cited_norm: z.optional(citedNorm),
  cited_statutes: z.optional(citedStatutes),
  limit: z.optional(
    described(z.int().check(z.gte(1), z.lte(10)), "Results per section. Default 5, at most 10."),
  ),
  bridge: z.optional(bridge),
  types: z.optional(
    described(
      z.readonly(z.array(z.enum(["laws", "decisions", "guidance"]))),
      "Sections to search. Default all three.",
    ),
  ),
});

/** Input of `search` (laws and decisions together). */
export const crossTypeSearchInputSchema = z.looseObject({
  query,
  ...crossTypeSearchFiltersSchema.shape,
});

const decisionId = described(
  z.string().check(z.minLength(1)),
  "A decision UUID, an Aktenzeichen, an ECLI, or an official reporter citation (BVerfGE, corroborated BGHZ/BGHSt/BSGE/BAGE/BFHE/BVerwGE/BVerfGK).",
);
const decisionDisambiguation = {
  court: z.optional(described(z.string(), "Court short form, to disambiguate an Aktenzeichen.")),
  date: z.optional(isoDate("Decision date, to disambiguate an Aktenzeichen.")),
} as const;

const decisionGetShape = {
  max_chars: z.optional(
    described(z.int().check(z.gte(500)), "Maximum characters of text. Minimum 500, default 40000."),
  ),
  rn_from: z.optional(described(z.int().check(z.gte(1)), "First Randnummer to return.")),
  rn_to: z.optional(described(z.int().check(z.gte(1)), "Last Randnummer to return, inclusive.")),
  section: z.optional(decisionSectionSchema),
  ...decisionDisambiguation,
  passages_for: z.optional(
    described(
      z.readonly(
        z
          .array(z.string().check(z.minLength(5), z.maxLength(500)))
          .check(z.minLength(1), z.maxLength(5)),
      ),
      "Optional 1 to 5 claim strings (5 to 500 characters each). Returns local verbatim passage matches with Randnummer and section anchors inside this decision.",
    ),
  ),
} as const;

/** Options of `GET /decisions/{id}`. */
export const decisionGetOptionsSchema = z.looseObject(decisionGetShape);

/** Input of `decisions.get`. */
export const getDecisionInputSchema = z.looseObject({ id: decisionId, ...decisionGetShape });

const citationOptionsShape = {
  direction: z.optional(
    described(citationDirectionSchema, "Which citations to follow. Default both."),
  ),
  depth: z.optional(
    described(
      z.union([z.literal(1), z.literal(2)]),
      "1 (default): direct neighbours. 2: neighbours of neighbours, a bounded sample.",
    ),
  ),
  ...decisionDisambiguation,
  page: z.optional(described(z.int().check(z.gte(1), z.lte(20)), "Page 1 to 20. Depth 1 only.")),
} as const;

/** Options of `GET /decisions/{id}/citations`. */
export const decisionCitationsOptionsSchema = z.looseObject(citationOptionsShape);

/** Input of `decisions.citations`. */
export const getCitationGraphInputSchema = z.looseObject({
  id: decisionId,
  ...citationOptionsShape,
});

const jurisdictionDeEu = open(
  ["DE", "EU"] as const,
  "Only used when the abbreviation is ambiguous.",
);

const asOfDate = z.optional(isoDate("Norm text as held on that day, YYYY-MM-DD."));

/** Options of `GET /norms/{reference}`. */
export const normGetOptionsSchema = z.looseObject({
  jurisdiction: z.optional(jurisdictionDeEu),
  as_of: asOfDate,
});

/** Input of `norms.get`. */
export const getNormInputSchema = z.looseObject({
  reference: described(
    z.string().check(z.minLength(1), z.maxLength(120)),
    "The norm as cited, for example § 535 BGB, Art. 6 DSGVO or § 4 GlüStV 2021.",
  ),
  jurisdiction: z.optional(jurisdictionDeEu),
  as_of: asOfDate,
});

/** Body of `POST /datapackages`. */
export const datapackageCreateParamsSchema = z.looseObject({
  ids: described(
    z.readonly(z.array(z.string()).check(z.minLength(1), z.maxLength(10))),
    "1 to 10 decision ids (UUID or Aktenzeichen). The size budget drops ids from the end.",
  ),
  include_citations: z.optional(
    described(z.boolean(), "Include each decision's outgoing citation edges. Default true."),
  ),
  full_text: z.optional(
    described(z.boolean(), "Serve whole judgments instead of excerpts. Default false."),
  ),
  max_chars: z.optional(
    described(
      z.int().check(z.gte(500), z.lte(200000)),
      "Per-decision text cap when full_text is true. Default 60000.",
    ),
  ),
});

const referenceDate = z.optional(
  isoDate("Document date, YYYY-MM-DD. Applied to statute citations that name no date."),
);
const issueSeal = z.optional(
  described(
    z.boolean(),
    "Set true to also issue an append-only, zero-PII verify.klaracase.de verification seal at 0 extra credits. Default false.",
  ),
);
const projectId = z.optional(
  described(z.string(), "Optional workspace project UUID to link this resource to."),
);

/** Input of the citation check tool: a text and optional date, seal and project options. */
export const checkCitationsInputSchema = z.looseObject({
  text: described(
    z.string().check(z.minLength(50), z.maxLength(20000)),
    "The German legal text to check, 50 to 20,000 characters.",
  ),
  reference_date: referenceDate,
  issue_seal: issueSeal,
  project_id: projectId,
});

/** Body of `POST /citation-checks`: exactly one of `text` and `document_id`. */
export const citationCheckCreateParamsSchema = z.union([
  z.looseObject({
    text: z.string(),
    document_id: z.optional(z.never()),
    reference_date: referenceDate,
    issue_seal: issueSeal,
    project_id: projectId,
  }),
  z.looseObject({
    document_id: z.string(),
    text: z.optional(z.never()),
    reference_date: referenceDate,
    issue_seal: issueSeal,
    project_id: projectId,
  }),
]);

/** Input of `citationChecks.get`. */
export const getCitationCheckInputSchema = z.looseObject({
  run_id: described(z.string(), "The id of a citation check run."),
});

/** Input of `citationCheckDocuments.get`. */
export const getDocumentInputSchema = z.looseObject({
  document_id: described(z.string(), "The id of an uploaded document."),
});

const coverageShape = {
  branch: z.optional(branchSchema),
  top: z.optional(
    described(z.int().check(z.gte(1), z.lte(100)), "Cap on the per-court rows. Default 20."),
  ),
  facet_field: z.optional(
    open(
      FACET_FIELDS,
      'Optional: return indexed filter values for one field instead of coverage totals (e.g. "court_name", "cited_norms"). "cited_norms" requires facet_norm.',
    ),
  ),
  facet_type: z.optional(
    described(
      z.enum(["decision", "law"]),
      'Optional artifact scope when facet_field is set: "decision" or "law".',
    ),
  ),
  facet_norm: z.optional(
    described(
      z.string().check(z.maxLength(120)),
      'Required when facet_field is "cited_norms": norm family to list, e.g. "§ 543 BGB".',
    ),
  ),
  facet_prefix: z.optional(
    described(
      z.string().check(z.maxLength(120)),
      'Optional case-insensitive prefix filter for facet_field (trailing space counts, e.g. "AG ").',
    ),
  ),
} as const;

const requireFacetNormForCitedNorms = z.refine<{
  facet_field?: string | undefined;
  facet_norm?: string | undefined;
}>(
  (value) =>
    value.facet_field !== "cited_norms" ||
    (typeof value.facet_norm === "string" && value.facet_norm.trim() !== ""),
  'facet_norm is required when facet_field is "cited_norms".',
);

/** Options of `GET /corpus/coverage`. */
export const corpusCoverageOptionsSchema = z
  .looseObject(coverageShape)
  .check(requireFacetNormForCitedNorms);

/** Input of `corpus.coverage` and the `corpusCoverage` tool. */
export const corpusCoverageInputSchema = z
  .looseObject(coverageShape)
  .check(requireFacetNormForCitedNorms);

const facetsShape = {
  type: z.optional(
    described(z.enum(["decision", "law"]), "Restrict the counts to one artifact type."),
  ),
  norm: z.optional(
    described(z.string(), "Required for the field cited_norms: the norm whose family to list."),
  ),
  prefix: z.optional(described(z.string(), "Case-insensitive prefix filter on the value.")),
} as const;

/** Options of `GET /corpus/facets/{field}`. */
export const corpusFacetsOptionsSchema = z.looseObject(facetsShape);

/** Input of `corpus.facets`. */
export const listFacetsInputSchema = z.looseObject({ field: facetFieldSchema, ...facetsShape });

const guidanceGetShape = {
  section: z.optional(
    described(
      z.string(),
      "Optional anchor inside a set the reference names whole, e.g. R 4.5 or Abschn. 3.1.",
    ),
  ),
  max_chars: z.optional(
    described(z.int().check(z.gte(500)), "Maximum characters of text. Minimum 500, default 40000."),
  ),
} as const;

/** Options of `GET /guidance/{reference}`. */
export const guidanceGetOptionsSchema = z.looseObject(guidanceGetShape);

/** Input of `guidance.get`. */
export const getGuidanceInputSchema = z.looseObject({
  reference: described(
    z.string().check(z.minLength(1)),
    "One guidance citation, e.g. R 4.5 EStR, a gazette cite (BStBl) or guidance UUID.",
  ),
  ...guidanceGetShape,
});

const connectionKindSchema = open(
  ["cites", "follows", "departs_from", "same_line", "applies_norm", "cites_norm"] as const,
  "Connection kind.",
);

const connectionReasonCodeSchema = open(
  [
    "leading_decision",
    "confirms_line",
    "narrows",
    "extends",
    "opposite_view",
    "legal_basis",
  ] as const,
  "Why the connection matters.",
);

const researchRoomConnectionSchema = z.looseObject({
  from: described(z.string(), "One of the sources, as passed."),
  to: described(z.string(), "Another of the sources, as passed."),
  kind: connectionKindSchema,
  reason_code: z.optional(connectionReasonCodeSchema),
});

const researchRoomGroupSchema = z.looseObject({
  id: described(z.string(), 'A short slug, such as "line-1".'),
  lead: z.optional(described(z.string(), "Optional: the leading member, one of members.")),
  members: described(z.readonly(z.array(z.string())), "Sources of the room, as passed."),
});

const researchRoomCreateShape = {
  question: described(
    z.string().check(z.minLength(3), z.maxLength(500)),
    "The user's question the room answers, in their words (3-500 characters).",
  ),
  sources: z.optional(
    described(
      z.readonly(z.array(z.string()).check(z.maxLength(40))),
      "1-40 sources of the room, decisions, norms and guidance texts. At least one decision.",
    ),
  ),
  name: z.optional(
    described(z.nullable(z.string()), "Optional title the user typed for the room."),
  ),
  connections: z.optional(
    described(
      z.readonly(z.array(researchRoomConnectionSchema).check(z.maxLength(120))),
      "At most 120 connections you found meaningful.",
    ),
  ),
  order: z.optional(
    described(z.enum(["time", "court", "group"]), "Optional: how the room orders its sources."),
  ),
  groups: z.optional(
    described(
      z.readonly(z.array(researchRoomGroupSchema).check(z.maxLength(12))),
      "Optional, at most 12: lines of case law.",
    ),
  ),
  curate: z.optional(
    described(
      z.enum(["passed", "auto"]),
      '"passed" (default): you pass the connections. "auto": klaracase selects the sources.',
    ),
  ),
  confirmed: z.optional(
    described(
      z.boolean(),
      "false (default): a preview that stores and charges nothing. true: store the room.",
    ),
  ),
  project_id: projectId,
} as const;

/** Body of `POST /research-rooms`. */
export const researchRoomCreateParamsSchema = z.looseObject(researchRoomCreateShape);

/** Input of `researchRooms.create`. */
export const createResearchRoomInputSchema = z.looseObject(researchRoomCreateShape);

const tatbestandAsOf = z.optional(
  isoDate(
    "Optional YYYY-MM-DD date (not in the future): return entries valid on that date instead of today.",
  ),
);

const tatbestandTbnr = described(
  z.string().check(z.regex(/^\d{6}$/)),
  '6-digit Tatbestandsnummer (TBNR), e.g. "141712".',
);

const tatbestandSearchShape = {
  tbnr: z.optional(
    described(
      z.string().check(z.regex(/^\d{6}$/)),
      'Optional 6-digit Tatbestandsnummer (TBNR), e.g. "141712". Required when query is omitted.',
    ),
  ),
  query: z.optional(
    described(
      z.string().check(z.minLength(2), z.maxLength(200)),
      'Optional German keyword or norm search (2 to 200 chars), e.g. "Rotlicht" or "§ 23 StVO". Required when tbnr is omitted.',
    ),
  ),
  as_of: tatbestandAsOf,
  limit: z.optional(
    described(
      z.int().check(z.gte(1), z.lte(25)),
      "Maximum entries to return (1 to 25, default 10).",
    ),
  ),
} as const;

const requireTbnrOrQuery = z.refine<{ tbnr?: string | undefined; query?: string | undefined }>(
  (value) => value.tbnr !== undefined || value.query !== undefined,
  "Provide either tbnr or query.",
);

/** Arguments of `GET /reference-values/tatbestandskatalog`. */
export const tatbestandSearchParamsSchema = z
  .looseObject(tatbestandSearchShape)
  .check(requireTbnrOrQuery);

/** Input of `referenceValues.searchTatbestandskatalog` and the `lookupTatbestand` tool. */
export const lookupTatbestandInputSchema = z
  .looseObject(tatbestandSearchShape)
  .check(requireTbnrOrQuery);

/** Options of `GET /reference-values/tatbestandskatalog/{tbnr}`. */
export const tatbestandGetOptionsSchema = z.looseObject({
  as_of: tatbestandAsOf,
});

/** Input of `referenceValues.getTatbestandskatalog`. */
export const getTatbestandInputSchema = z.looseObject({
  tbnr: tatbestandTbnr,
  as_of: tatbestandAsOf,
});
