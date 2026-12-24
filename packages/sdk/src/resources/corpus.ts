import { encodePathSegment } from "../encoding.js";
import type { FACET_FIELDS } from "../enums.js";
import type { Transport } from "../http.js";
import type { ApiEnvelope, Branch, Count, Open, RequestOptions, WithMeta } from "../types.js";

/** Arguments of `GET /corpus/coverage`. */
export interface CorpusCoverageOptions {
  /** Scope the report to one Gerichtsbarkeit slug. `"patent"` covers the Bundespatentgericht and the EPO Boards of Appeal. */
  branch?: Branch | undefined;
  /** Cap on the per-court rows, 1 to 100. Default 20. */
  top?: number | undefined;
  /**
   * Optional: return indexed filter values for one facetable field instead of coverage totals
   * (e.g. `"court_name"`, `"cited_norms"`). `"cited_norms"` requires `facet_norm`.
   */
  facet_field?: FacetField | undefined;
  /** Optional artifact scope when `facet_field` is set: `"decision"` or `"law"`. */
  facet_type?: "decision" | "law" | undefined;
  /** Required when `facet_field` is `"cited_norms"`: norm family to list (max 120 characters), e.g. `"§ 543 BGB"`. */
  facet_norm?: string | undefined;
  /**
   * Optional case-insensitive prefix filter for `facet_field` (max 120 characters). Trailing spaces
   * are preserved and significant (e.g. `"AG "`).
   */
  facet_prefix?: string | undefined;
}

/** Share of a branch by instance level. */
export interface InstanceMix {
  federal: Count;
  appellate: Count;
  first_instance_and_regional: Count;
  other: Count;
  note: string;
}

/** One court with its count and date span. */
export interface CourtRow {
  court: string;
  count: Count;
  earliest: string;
  latest: string;
}

/** A court row of the coverage report. */
export interface CoverageCourt extends CourtRow {
  branch: Open<Branch>;
  court_founding_year: number | null;
  court_founding_basis: Open<"court_floor">;
  has_dates_below_floor: boolean;
}

/** A branch row of the coverage report. */
export interface CoverageBranch {
  branch: Open<Branch>;
  count: Count;
  earliest: string;
  latest: string;
  court_founding_year: number | null;
  court_founding_basis: Open<"branch_wide_weakest_court_floor">;
  has_dates_below_floor: boolean;
  instance_mix: InstanceMix;
  top_courts: CourtRow[];
}

/** A date range for which the corpus is known to be complete or not. */
export interface CoverageRange {
  bucket: string;
  court: string;
  label: string;
  from: string;
  until: string | null;
  /** @deprecated Always empty since API 0.125.0. */
  sources: string[];
  exhaustive: boolean;
  ocr: boolean;
  /** @deprecated Always empty since API 0.125.0. */
  note: string;
  holdings_earliest: string | null;
}

/** Body of `GET /corpus/coverage`. */
export interface CorpusCoverageResponse extends ApiEnvelope {
  total_decisions: Count;
  branches: CoverageBranch[];
  courts: CoverageCourt[];
  courts_returned: number;
  courts_total: number;
  corpus_floors: string;
  coverage_ranges: {
    note: string;
    scope: Open<"all">;
    verified_at: string;
    ranges: CoverageRange[];
  };
  as_of: string;
  filter_coverage_caveats: string;
  law_coverage: { note: string; eu: string[]; international: string[] };
}

/** The facet fields the API serves. */
export type FacetField = Open<(typeof FACET_FIELDS)[number]>;

/** Arguments of `GET /corpus/facets/{field}`. */
export interface CorpusFacetsOptions {
  type?: "decision" | "law" | undefined;
  /** Required for the field `cited_norms`: the norm whose family to list. */
  norm?: string | undefined;
  /** Case-insensitive prefix filter on the facet value. */
  prefix?: string | undefined;
}

/** Body of `GET /corpus/facets/{field}`. */
export interface CorpusFacetsResponse extends ApiEnvelope {
  field: FacetField;
  applies_to: Open<"DECISION" | "LAW" | "ADMIN_GUIDANCE">;
  values: Record<string, Count>;
  total_values: number;
  truncated: boolean;
  value_limit: number;
  count_basis: Open<"indexed_passages">;
  as_of: string;
  /** The canonical norm, echoed back. Present for the field `cited_norms`. */
  norm?: string | undefined;
}

/** Corpus overview: what the index covers. Free of credits. Reach it as `client.corpus`. */
export class Corpus {
  /** @internal */
  constructor(private readonly transport: Transport) {}

  /** Report what the corpus covers. Free. */
  coverage(
    options?: Omit<CorpusCoverageOptions, "facet_field"> & { facet_field?: undefined },
    request?: RequestOptions,
  ): Promise<WithMeta<CorpusCoverageResponse>>;
  /** Inspect indexed filter values for one facet field via the folded coverage endpoint. Free. */
  coverage(
    options: CorpusCoverageOptions & { facet_field: FacetField },
    request?: RequestOptions,
  ): Promise<WithMeta<CorpusFacetsResponse>>;
  /** Report what the corpus covers, or inspect indexed filter values when `facet_field` is set. Free. */
  coverage(
    options?: CorpusCoverageOptions,
    request?: RequestOptions,
  ): Promise<WithMeta<CorpusCoverageResponse | CorpusFacetsResponse>>;
  coverage(
    options: CorpusCoverageOptions = {},
    request?: RequestOptions,
  ): Promise<WithMeta<CorpusCoverageResponse | CorpusFacetsResponse>> {
    return this.transport.request(
      { method: "GET", path: "/corpus/coverage", query: options },
      request,
    );
  }

  /** Count the values of one facet field. Free. */
  facets(
    field: FacetField,
    options: CorpusFacetsOptions = {},
    request?: RequestOptions,
  ): Promise<WithMeta<CorpusFacetsResponse>> {
    return this.transport.request(
      { method: "GET", path: `/corpus/facets/${encodePathSegment(field)}`, query: options },
      request,
    );
  }
}
