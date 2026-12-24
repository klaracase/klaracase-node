import type { DatapackageCreateParams } from "./resources/datapackages.js";
import type { CorpusCoverageOptions, CorpusFacetsOptions, FacetField } from "./resources/corpus.js";
import type {
  DecisionCitationsOptions,
  DecisionGetOptions,
  DecisionSearchFilters,
} from "./resources/decisions.js";
import type { GuidanceGetOptions } from "./resources/guidance.js";
import type { NormGetOptions } from "./resources/norms.js";
import type { TatbestandGetOptions, TatbestandSearchParams } from "./resources/reference-values.js";
import type { ResearchRoomCreateParams } from "./resources/research-rooms.js";
import type { CrossTypeSearchFilters } from "./resources/search.js";

/**
 * Whole inputs of the operations, with the path or body argument in the same object as the
 * options. The `@klaracase/sdk/schemas` schemas validate these shapes, and the `@klaracase/sdk/tools`
 * tools take them as arguments.
 */

/** Input of `decisions.search`: the query and its filters. */
export interface SearchDecisionsInput extends DecisionSearchFilters {
  query: string;
}

/** Input of `search`: the query and its filters. */
export interface CrossTypeSearchInput extends CrossTypeSearchFilters {
  query: string;
}

/** Input of `decisions.get`: the id and the slice options. */
export interface GetDecisionInput extends DecisionGetOptions {
  /**
   * A decision UUID, an Aktenzeichen, an ECLI, or an official reporter citation (`BVerfGE`, and
   * corroborated `BGHZ`, `BGHSt`, `BSGE`, `BAGE`, `BFHE`, `BVerwGE`, `BVerfGK`).
   */
  id: string;
}

/** Input of `decisions.citations`: the id and the options. */
export interface GetCitationGraphInput extends DecisionCitationsOptions {
  /** A decision UUID, an Aktenzeichen or an ECLI. */
  id: string;
}

/** Input of `norms.get`: the reference and the options. */
export interface GetNormInput extends NormGetOptions {
  /** The norm as cited, for example `§ 535 BGB` or `Art. 6 DSGVO`. */
  reference: string;
}

/** Input of `guidance.get`: the reference and the options. */
export interface GetGuidanceInput extends GuidanceGetOptions {
  /** The guidance citation or id. */
  reference: string;
}

/** Input of `datapackages.create`. */
export type AssembleDatapackageInput = DatapackageCreateParams;

/** Input of `researchRooms.create`. */
export type CreateResearchRoomInput = ResearchRoomCreateParams;

/** Input of the citation check tool: a text and optional date, seal and project options. */
export interface CheckCitationsInput {
  /** The German legal text to check. */
  text: string;
  /** Document date, `YYYY-MM-DD`. */
  reference_date?: string | undefined;
  /** Set `true` to also issue an append-only, zero-PII `verify.klaracase.de` verification seal at 0 extra credits. Default `false`. */
  issue_seal?: boolean | undefined;
  /** Optional workspace project UUID to link this citation check run to. */
  project_id?: string | undefined;
}

/** Input of `citationChecks.get`. */
export interface GetCitationCheckInput {
  run_id: string;
}

/** Input of `citationCheckDocuments.get`. */
export interface GetDocumentInput {
  document_id: string;
}

/** Input of `corpus.coverage`. */
export type CorpusCoverageInput = CorpusCoverageOptions;

/** Input of `corpus.facets`: the field and the options. */
export interface ListFacetsInput extends CorpusFacetsOptions {
  field: FacetField;
}

/** Input of `referenceValues.searchTatbestandskatalog` and the `lookupTatbestand` tool. */
export type LookupTatbestandInput = TatbestandSearchParams;

/** Input of `referenceValues.getTatbestandskatalog`: the 6-digit TBNR and options. */
export interface GetTatbestandInput extends TatbestandGetOptions {
  /** 6-digit Tatbestandsnummer (TBNR), e.g. `"137618"`. */
  tbnr: string;
}
