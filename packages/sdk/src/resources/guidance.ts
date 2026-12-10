import { encodePathSegment } from "../encoding.js";
import type { Transport } from "../http.js";
import type { ApiEnvelope, Open, RequestOptions, WithMeta } from "../types.js";

/** Arguments of `GET /guidance/{reference}`. */
export interface GuidanceGetOptions {
  /** Optional anchor inside a set the reference names whole, e.g. "R 4.5" or "Abschn. 3.1". */
  section?: string | undefined;
  /** Maximum characters of text to return (default 40000, minimum 500). */
  max_chars?: number | undefined;
}

/** One section anchor of a guidance set. */
export interface GuidanceSection {
  anchor: string;
  title: string | null;
}

/** Body of `GET /guidance/{reference}`. */
export interface GuidanceResponse extends ApiEnvelope {
  id: string;
  artifact_type: Open<"ADMIN_GUIDANCE">;
  requested_reference: string;
  fundstelle: string | null;
  title: string | null;
  abbreviation: string | null;
  issuer: string | null;
  guidance_kind: Open<"directive" | "letter"> | null;
  issued_at: string | null;
  reference_number: string | null;
  gazette_cite: string | null;
  subject_area: string | null;
  subject_area_label: string | null;
  valid_from: string | null;
  valid_until?: string | null | undefined;
  lifecycle: Open<"current" | "superseded"> | null;
  lifecycle_basis: Open<"source_stated" | "none_recorded"> | null;
  supersedes: string | null;
  superseded_by: string | null;
  source_url: string | null;
  corpus_url: string | null;
  attribution: string | null;
  scope: Open<"letter" | "section" | "contents">;
  section: GuidanceSection | null;
  sections?: GuidanceSection[] | null | undefined;
  text: string | null;
  text_length: number;
  truncated: boolean;
  text_excerpt?: string | null | undefined;
  text_returned_chars?: number | null | undefined;
  truncated_reason?: string | null | undefined;
  cited_norms?: string[] | null | undefined;
  version: {
    id: string;
    source_fetched_at: string | null;
    text_held_from: string | null;
    text_held_until: string | null;
  };
  links: {
    self_url: string;
  };
}

/** Read German administrative guidance texts. Reach it as `client.guidance`. */
export class Guidance {
  /** @internal */
  constructor(private readonly transport: Transport) {}

  /** Read one administrative guidance text by citation. Costs 1 credit (set index is free). */
  get(
    reference: string,
    options: GuidanceGetOptions = {},
    request?: RequestOptions,
  ): Promise<WithMeta<GuidanceResponse>> {
    return this.transport.request(
      { method: "GET", path: `/guidance/${encodePathSegment(reference)}`, query: options },
      request,
    );
  }
}
