import { encodePathSegment } from "../encoding.js";
import type { Transport } from "../http.js";
import type { ApiEnvelope, Open, RequestOptions, WithMeta } from "../types.js";

/** Arguments of `GET /norms/{reference}`. */
export interface NormGetOptions {
  /** `DE` or `EU`. Read only when the abbreviation is ambiguous. */
  jurisdiction?: Open<"DE" | "EU"> | undefined;
  /** Optional YYYY-MM-DD date to read the norm text as held on that day. */
  as_of?: string | undefined;
}

/** Treaty work metadata inside a `NormTreaty` block. */
export interface NormTreatyWork {
  key: string;
  title: string;
  abbreviation: string;
}

/** Publishing or amending treaty instrument metadata. */
export interface NormTreatyInstrument {
  title: string;
  signed_on: string | null;
  signed_note: string | null;
  gazette_reference: string | null;
  gazette_note: string | null;
}

/** Latest amending treaty reflected in a treaty edition. */
export interface NormTreatyStand {
  instrument: string;
  in_force_from: string | null;
}

/** An amending treaty associated with a treaty edition. */
export interface NormTreatyRelatedInstrument {
  title: string;
  signed?: string | null | undefined;
  in_force_from?: string | null | undefined;
  note?: string | null | undefined;
}

/** Participating Land ratification, approval law and gazette citation for a treaty edition. */
export interface NormTreatyLand {
  state_code: string;
  in_force_from: string | null;
  approval: string | null;
  gazette_reference: string | null;
  notice: string | null;
  status: Open<"official" | "lead" | "not_found"> | null;
}

/** Edition metadata for an interstate treaty (Staatsvertrag). */
export interface NormTreatyEdition {
  key: string;
  label: string;
  official_title: string;
  instrument: NormTreatyInstrument;
  in_force_from: string;
  in_force_until: string | null;
  lifecycle: Open<"current" | "superseded" | "repealed">;
  stand: NormTreatyStand | null;
  related_instruments: NormTreatyRelatedInstrument[];
  lands: NormTreatyLand[];
}

/** Effective date slice of a served treaty provision version. */
export interface NormTreatyVersion {
  from: string;
  until: string | null;
}

/** Another edition of the same interstate treaty work. */
export interface NormTreatyOtherEdition {
  edition: string;
  label: string;
  in_force_from: string;
  in_force_until: string | null;
  lifecycle: Open<"current" | "superseded" | "repealed">;
  holds_provision: boolean;
}

/** Reference Land portal copy from which an interstate treaty text was read. */
export interface NormTreatyServedCopy {
  state_code: string | null;
  pinned_as: Open<"reference_land" | "provision_exception">;
  source_url: string | null;
  retrieved_at: string | null;
  valid_from: string | null;
  valid_to: string | null;
}

/**
 * Interstate treaty (Staatsvertrag) disclosure block on `GET /norms/{reference}`. Present only
 * when the served norm belongs to an interstate treaty; absent on federal and EU norms.
 */
export interface NormTreaty {
  key: string;
  version_key: string;
  work: NormTreatyWork;
  edition: NormTreatyEdition;
  edition_selected_by: Open<"citation" | "date" | "only_edition_holding_provision">;
  date_used: string;
  version: NormTreatyVersion;
  other_editions: NormTreatyOtherEdition[];
  served_copy: NormTreatyServedCopy;
  reading: Open<"unofficial_consolidated_reading">;
  reading_notice: string;
  implementing_laws_note: string | null;
  wording_uncertain: boolean;
  wording_note: string | null;
  provision_note: string | null;
}

/** Body of `GET /norms/{reference}`. */
export interface NormResponse extends ApiEnvelope {
  reference: string;
  requested_reference: string;
  corpus_url?: string | undefined;
  law: {
    id: string;
    abbreviation: string;
    source_abbreviation: string | null;
    official_name: string | null;
    law_level: Open<"BUND" | "EU" | "LAND"> | null;
    jurisdiction: Open<"DE" | "EU"> | null;
    source_url: string | null;
    upstream_status: Open<"confirmed" | "unchecked"> | null;
    upstream_last_seen_at: string | null;
    upstream_missing_since: string | null;
  };
  norm: {
    number: string;
    title: string | null;
    lifecycle: Open<"current" | "repealed" | "unconfirmed" | "superseded"> | null;
    text: string;
    absatz_identifiers: string[];
    chars: number;
  };
  requested_qualifiers: { type: string; value: string; checked: boolean; present: boolean }[];
  version: {
    id: string;
    last_amendment_date: string | null;
    last_amendment_date_basis: Open<"source_stand" | "treaty_version"> | null;
    source_fetched_at: string | null;
    source_last_seen_at: string | null;
    as_of?: string | null | undefined;
    text_held_from?: string | null | undefined;
    text_held_until?: string | null | undefined;
  };
  neighbours: { previous: string | null; next: string | null };
  links: {
    decisions_citing: { tool: string; arguments: { cited_norm: string } };
    decisions_citing_url: string;
    self_url: string;
  };
  /** Present only when the served norm belongs to an interstate treaty (Staatsvertrag). */
  treaty?: NormTreaty | undefined;
  statutes?:
    | {
        remaining: number;
        cap: number;
        resets_at: string;
        scope: Open<"user">;
      }
    | undefined;
}

/** Read the text of statute and interstate treaty norms. Reach it as `client.norms`. */
export class Norms {
  /** @internal */
  constructor(private readonly transport: Transport) {}

  /**
   * Read the current text of one federal, EU or interstate treaty (Staatsvertrag) norm, for
   * example `§ 535 BGB`, `Art. 6 DSGVO` or `§ 4 GlüStV 2021`. Free within the daily statute
   * allowance.
   */
  get(
    reference: string,
    options: NormGetOptions = {},
    request?: RequestOptions,
  ): Promise<WithMeta<NormResponse>> {
    return this.transport.request(
      { method: "GET", path: `/norms/${encodePathSegment(reference)}`, query: options },
      request,
    );
  }
}
