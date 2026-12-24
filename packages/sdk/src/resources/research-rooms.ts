import type { Transport } from "../http.js";
import type { ApiEnvelope, Open, RequestOptions, WithMeta } from "../types.js";

/** A connection between two sources in a research room. */
export interface ResearchRoomConnection {
  from: string;
  to: string;
  kind: Open<"cites" | "follows" | "departs_from" | "same_line" | "applies_norm" | "cites_norm">;
  reason_code?:
    | Open<
        | "leading_decision"
        | "confirms_line"
        | "narrows"
        | "extends"
        | "opposite_view"
        | "legal_basis"
      >
    | undefined;
}

/** A group of case law in a research room. */
export interface ResearchRoomGroup {
  id: string;
  lead?: string | undefined;
  members: readonly string[];
}

/** Body of `POST /research-rooms`. */
export interface ResearchRoomCreateParams {
  /** The question the room answers (3-500 characters). */
  question: string;
  /** 1-40 sources (decisions, norms, guidance). At least one decision. */
  sources?: readonly string[] | undefined;
  /** Optional title the user typed for the room. */
  name?: string | null | undefined;
  /** At most 120 connections between sources. */
  connections?: readonly ResearchRoomConnection[] | undefined;
  /** How the room orders its sources. */
  order?: "time" | "court" | "group" | undefined;
  /** At most 12 groups of sources. */
  groups?: readonly ResearchRoomGroup[] | undefined;
  /** "passed" (default) or "auto" where offered. */
  curate?: "passed" | "auto" | undefined;
  /** false (default) for a free preview; true to store and charge. */
  confirmed?: boolean | undefined;
  /** Optional workspace project UUID to link this room to. */
  project_id?: string | undefined;
}

/** Source and connection counts of a research room. */
export interface ResearchRoomCounts {
  sources_passed?: number | undefined;
  decisions?: number | undefined;
  norms?: number | undefined;
  guidance?: number | undefined;
  sources_dropped?: number | undefined;
  connections_passed?: number | undefined;
  connections_kept?: number | undefined;
  connections_dropped?: number | undefined;
}

/** A dropped connection with the count and reason. */
export interface ResearchRoomDroppedConnection {
  reason: string;
  count: number;
}

/** Plan room allowance info. */
export interface ResearchRoomAllowance {
  included?: number | undefined;
  used?: number | undefined;
  left?: number | undefined;
  period?: string | undefined;
  next_room_credits?: number | undefined;
  price_after?: number | undefined;
}

/** Price and plan coverage info for a research room. */
export interface ResearchRoomPrice {
  credits: number;
  covered_by_plan: boolean;
  already_held: boolean;
  sources_included: boolean;
  allowance?: ResearchRoomAllowance | undefined;
  says: string;
}

/** Body of `POST /research-rooms` (both preview and stored). */
export interface ResearchRoomResponse extends ApiEnvelope {
  status: Open<"preview" | "ready" | "building" | "declined" | "failed">;
  organization?: { name: string } | null | undefined;
  question?: string | undefined;
  name?: string | null | undefined;
  counts?: ResearchRoomCounts | undefined;
  dropped_connections?: ResearchRoomDroppedConnection[] | undefined;
  unknown_sources?: string[] | undefined;
  not_room_sources?: string[] | undefined;
  price?: ResearchRoomPrice | undefined;
  next_step?: string | null | undefined;
  room_id?: string | undefined;
  room_url?: string | null | undefined;
  created?: boolean | undefined;
  paid_with?: Open<"plan_allowance" | "credits" | "already_held" | "nothing"> | null | undefined;
  allowance?: ResearchRoomAllowance | null | undefined;
  failure?: string | null | undefined;
}

/** Create and preview research rooms. Reach it as `client.researchRooms`. */
export class ResearchRooms {
  /** @internal */
  constructor(private readonly transport: Transport) {}

  /** Create a research room or request a preview. Preview is free; storing uses plan allowance or 10 credits. */
  create(
    params: ResearchRoomCreateParams,
    request?: RequestOptions,
  ): Promise<WithMeta<ResearchRoomResponse>> {
    return this.transport.request(
      { method: "POST", path: "/research-rooms", json: params },
      request,
    );
  }
}
