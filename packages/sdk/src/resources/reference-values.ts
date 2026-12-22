import { encodePathSegment } from "../encoding.js";
import type { Transport } from "../http.js";
import type { ApiEnvelope, RequestOptions, WithMeta } from "../types.js";

/** Arguments of `GET /reference-values/tatbestandskatalog`. Provide `tbnr`, `query`, or both. */
export interface TatbestandSearchParams {
  /** Optional 6-digit Tatbestandsnummer (TBNR), e.g. `"141712"`. Required when `query` is omitted. */
  tbnr?: string | undefined;
  /** Optional German keyword or norm search (2 to 200 characters), e.g. `"Rotlicht"` or `"§ 23 StVO"`. Required when `tbnr` is omitted. */
  query?: string | undefined;
  /** Optional `YYYY-MM-DD` date (not in the future): return entries valid on that date instead of today. */
  as_of?: string | undefined;
  /** Optional maximum entries to return (1 to 25, default 10). */
  limit?: number | undefined;
}

/** Arguments of `GET /reference-values/tatbestandskatalog/{tbnr}`. */
export interface TatbestandGetOptions {
  /** Optional `YYYY-MM-DD` date (not in the future): return the entry valid on that date instead of today. */
  as_of?: string | undefined;
}

/** One entry from the KBA Bundeseinheitlicher Tatbestandskatalog (BT-KAT-OWI). */
export interface TatbestandEntry {
  tbnr: string;
  text: string;
  regelsatz_eur: number | null;
  unit: string | null;
  points: string | null;
  driving_ban: string | null;
  probation_category: string | null;
  norms: string | null;
  bkat: string | null;
  table: string | null;
  qualifier: string | null;
  valid_from: string | null;
  valid_to: string | null;
  attribution: string;
  source_url: string;
}

/** Attribution and edition metadata for the KBA Tatbestandskatalog. */
export interface TatbestandSource {
  name: string;
  catalogue: string;
  edition: string | null;
  as_of: string | null;
  attribution: string;
  url: string;
}

/** Filters applied by the server to a Tatbestandskatalog search. */
export interface TatbestandFiltersApplied {
  tbnr?: string | undefined;
  query?: string | undefined;
  as_of?: string | undefined;
  limit?: number | undefined;
}

/** Body of `GET /reference-values/tatbestandskatalog`. */
export interface TatbestandSearchResponse extends ApiEnvelope {
  entries: TatbestandEntry[];
  total_returned: number;
  has_more: boolean;
  as_of: string;
  filters_applied: TatbestandFiltersApplied;
  source: TatbestandSource;
}

/** Body of `GET /reference-values/tatbestandskatalog/{tbnr}`. */
export interface TatbestandResponse extends ApiEnvelope {
  entry: TatbestandEntry;
  as_of: string;
  source: TatbestandSource;
}

/**
 * Read structured legal reference tables, such as the KBA Tatbestandskatalog (BT-KAT-OWI).
 * Free of credits. Reach it as `client.referenceValues`.
 */
export class ReferenceValues {
  /** @internal */
  constructor(private readonly transport: Transport) {}

  /**
   * Search the KBA Bundeseinheitlicher Tatbestandskatalog (BT-KAT-OWI) by 6-digit TBNR or German
   * keyword or norm query. Free (0 credits).
   */
  searchTatbestandskatalog(
    params: TatbestandSearchParams,
    request?: RequestOptions,
  ): Promise<WithMeta<TatbestandSearchResponse>> {
    return this.transport.request(
      { method: "GET", path: "/reference-values/tatbestandskatalog", query: params },
      request,
    );
  }

  /**
   * Read one entry from the KBA Bundeseinheitlicher Tatbestandskatalog (BT-KAT-OWI) by its 6-digit
   * Tatbestandsnummer (TBNR). Free (0 credits).
   */
  getTatbestandskatalog(
    tbnr: string,
    options: TatbestandGetOptions = {},
    request?: RequestOptions,
  ): Promise<WithMeta<TatbestandResponse>> {
    return this.transport.request(
      {
        method: "GET",
        path: `/reference-values/tatbestandskatalog/${encodePathSegment(tbnr)}`,
        query: options,
      },
      request,
    );
  }
}
