/**
 * Tool definitions and a dispatcher for LLM agents. Import them from `@klaracase/sdk/tools`.
 *
 * This entry has no runtime dependency. The input schemas are plain JSON Schema, generated from
 * the zod schemas of `@klaracase/sdk/schemas` at build time. Use them with any framework that
 * takes JSON Schema tools: Anthropic, OpenAI, MCP hosts, your own loop.
 *
 * ```ts
 * import { callTool, tools } from "@klaracase/sdk/tools";
 *
 * const definitions = tools.map((tool) => ({
 *   name: tool.name,
 *   description: tool.description,
 *   input_schema: tool.inputSchema,
 * }));
 * const result = await callTool(client, "searchDecisions", { query: "Untreue" });
 * ```
 */
import checkCitationsInputJson from "../../schemas/checkCitationsInput.json";
import createResearchRoomInputJson from "../../schemas/createResearchRoomInput.json";
import getDecisionInputJson from "../../schemas/getDecisionInput.json";
import getGuidanceInputJson from "../../schemas/getGuidanceInput.json";
import getNormInputJson from "../../schemas/getNormInput.json";
import lookupTatbestandInputJson from "../../schemas/lookupTatbestandInput.json";
import searchDecisionsInputJson from "../../schemas/searchDecisionsInput.json";
import type { Klaracase } from "../client.js";
import { KlaracaseError } from "../errors.js";
import type {
  CheckCitationsInput,
  CreateResearchRoomInput,
  GetDecisionInput,
  GetGuidanceInput,
  GetNormInput,
  LookupTatbestandInput,
  SearchDecisionsInput,
} from "../inputs.js";
import type { RequestOptions } from "../types.js";

/** A JSON Schema document. */
export type JsonSchema = Record<string, unknown>;

/** The names of the tools. */
export type ToolName =
  | "searchDecisions"
  | "getDecision"
  | "getNorm"
  | "getGuidance"
  | "lookupTatbestand"
  | "createResearchRoom"
  | "checkCitations";

/** One tool, in a shape that maps onto every agent framework. */
export interface ToolDefinition {
  readonly name: ToolName;
  readonly description: string;
  /** JSON Schema of the arguments. */
  readonly inputSchema: JsonSchema;
}

/** The arguments each tool takes, by tool name. */
export interface ToolArguments {
  searchDecisions: SearchDecisionsInput;
  getDecision: GetDecisionInput;
  getNorm: GetNormInput;
  getGuidance: GetGuidanceInput;
  lookupTatbestand: LookupTatbestandInput;
  createResearchRoom: CreateResearchRoomInput;
  checkCitations: CheckCitationsInput;
}

/**
 * The tools. Each description tells the model what the tool is for, what it costs and what a
 * result does and does not prove. `not_found` is absence of evidence in the corpus, never a claim
 * that a citation is invented.
 */
export const tools: readonly ToolDefinition[] = [
  {
    name: "searchDecisions",
    description:
      "Search German court decisions. Phrase the query as German legal concepts. Costs 1 credit per distinct search and month. Returns results with Aktenzeichen, court, date and snippets.",
    inputSchema: searchDecisionsInputJson,
  },
  {
    name: "getDecision",
    description:
      "Read one decision by UUID, Aktenzeichen or ECLI, in full or as one section or Randnummer window. Costs 2 credits per decision and credit period.",
    inputSchema: getDecisionInputJson,
  },
  {
    name: "getNorm",
    description:
      "Read the current text of one German federal, EU or interstate treaty (Staatsvertrag) norm by its citation, for example § 535 BGB, Art. 6 DSGVO or § 4 GlüStV 2021. Free within the daily statute allowance.",
    inputSchema: getNormInputJson,
  },
  {
    name: "getGuidance",
    description:
      "Read one German administrative guidance text (Verwaltungsanweisung) by citation, such as a BMF letter or a Richtlinie section (e.g. R 4.5 EStR). Costs 1 credit per letter or section per credit period. A set without a section returns its contents free.",
    inputSchema: getGuidanceInputJson,
  },
  {
    name: "lookupTatbestand",
    description:
      "Look up German traffic offence codes (Tatbestandsnummer, TBNR), Regelsatz fines in EUR, FAER points, driving bans, probation categories and cited norms in the KBA Bundeseinheitlicher Tatbestandskatalog (BT-KAT-OWI). Provide tbnr or query. Free (0 credits).",
    inputSchema: lookupTatbestandInputJson,
  },
  {
    name: "createResearchRoom",
    description:
      "Create a research room: a stored map of decisions, norms and guidance on one question. Call first with confirmed=false (or omitted) for a free preview; call again with confirmed=true only after the user confirms. Storing a room uses included plan allowance or 10 credits.",
    inputSchema: createResearchRoomInputJson,
  },
  {
    name: "checkCitations",
    description:
      "Check every court-decision and statute citation in a German legal text against the corpus. One verdict per citation, with offsets into the text. not_found means not found in the corpus, not invented. Costs max(5, ceil(characters / 10000)) credits (5 credits up to 50,000 characters).",
    inputSchema: checkCitationsInputJson,
  },
];

/** The parts of the client that the tools call. A test double can stand in for it. */
export interface ToolClient {
  decisions: Pick<Klaracase["decisions"], "search" | "get">;
  norms: Pick<Klaracase["norms"], "get">;
  citationChecks: Pick<Klaracase["citationChecks"], "create">;
  guidance?: Pick<Klaracase["guidance"], "get">;
  referenceValues?: Pick<Klaracase["referenceValues"], "searchTatbestandskatalog">;
  researchRooms?: Pick<Klaracase["researchRooms"], "create">;
}

/** A credit allowance for a series of calls. `callTool` lowers `credits` as calls cost credits. */
export interface ToolBudget {
  /** Credits left. Mutated by `callTool`, so one object can cap a whole agent run. */
  credits: number;
}

/** Options of {@link callTool}. */
export interface CallToolOptions extends RequestOptions {
  /**
   * Cap on the characters of text a result carries. Default 4000. It sets the default and the cap
   * of `max_chars` for `getDecision`, and cuts the text of `getNorm`. The API minimum for
   * `max_chars` is 500, so a value below 500 acts as 500.
   */
  maxChars?: number | undefined;
  /** Stop the agent from spending more than this. A call that would not fit is not sent. */
  budget?: ToolBudget | undefined;
}

/** What `callTool` returns when a call fails in a way the model can read and act on. */
export interface ToolError {
  error: {
    code: string;
    detail: string;
    retry_after_seconds: number | null;
  };
}

/** The slim result of `checkCitations`. */
export interface SlimCitationCheck {
  id: string;
  status: string;
  verdict_counts: Record<string, number>;
  unique_citations: unknown[];
  findings: Array<{
    id: string;
    canonical: string | null;
    verdict: string;
    raw_text: string;
    start_offset: number;
    end_offset: number;
  }>;
}

const DEFAULT_MAX_CHARS = 4000;
const API_MIN_MAX_CHARS = 500;

/**
 * Run one tool call and return a result that is safe to hand to a model.
 *
 * - `getDecision` gets `max_chars` 4000 unless the call or `maxChars` says otherwise, and never
 *   more than `maxChars`.
 * - `getNorm` cuts the norm text to `maxChars` characters and sets `text_truncated` when it did.
 * - `checkCitations` returns a slim object: `id`, `status`, `verdict_counts`, `unique_citations`
 *   and, for each finding, `id`, `canonical`, `verdict`, `raw_text` and the two offsets. Read
 *   `status` before you trust the verdicts.
 * - A failure that comes from the API or the network returns `{ error: { code, detail,
 *   retry_after_seconds } }` instead of throwing, so the model can read it. Bad arguments and an
 *   unknown tool name return the same shape. Other errors, such as an abort, are thrown.
 *   `insufficient_credits` and `token_limit_reached` (both HTTP 402) are never retried: the model
 *   gets the code once and `retry_after_seconds` is `null`. An agent must stop, report the `detail`
 *   to its user, and never open a URL named in it (`top_up_url`, `settings_url`).
 * - With a `budget`, a call whose price does not fit is not sent and returns the error
 *   `budget_exceeded`. The cost of each answer is taken off `budget.credits`.
 *
 * @param client A `Klaracase` client, or anything with the methods the tools call.
 * @param name The tool name.
 * @param args The arguments, as the model produced them.
 */
export async function callTool(
  client: ToolClient,
  name: string,
  args: unknown,
  options: CallToolOptions = {},
): Promise<unknown> {
  const resolved = normalizeToolName(name);
  const tool = tools.find((candidate) => candidate.name === resolved);
  if (tool === undefined) {
    return toolError("unknown_tool", `There is no tool named "${name}".`);
  }
  const problem = checkArguments(tool, args);
  if (problem !== null) return toolError("invalid_arguments", problem);
  const input = args as Record<string, unknown>;

  const { maxChars: maxCharsOption, budget, ...request } = options;
  const maxChars = Math.max(API_MIN_MAX_CHARS, maxCharsOption ?? DEFAULT_MAX_CHARS);

  const price = estimatePrice(tool.name, input);
  if (budget !== undefined && price > budget.credits) {
    return toolError(
      "budget_exceeded",
      `This call can cost up to ${price} credits, and the budget has ${budget.credits} left. Nothing was sent.`,
    );
  }

  try {
    const answer = await dispatch(client, tool.name, input, maxChars, request);
    const cost = (answer.body as { credits?: { cost?: unknown } }).credits?.cost;
    if (budget !== undefined && typeof cost === "number") budget.credits -= cost;
    return answer.result;
  } catch (error) {
    if (KlaracaseError.is(error)) {
      return toolError(error.code ?? "unknown", error.detail, error.retryAfterSeconds);
    }
    throw error;
  }
}

async function dispatch(
  client: ToolClient,
  name: ToolName,
  input: Record<string, unknown>,
  maxChars: number,
  request: RequestOptions,
): Promise<{ body: object; result: unknown }> {
  switch (name) {
    case "searchDecisions": {
      const { query, ...filters } = input as unknown as SearchDecisionsInput;
      const body = await client.decisions.search(query, filters, request);
      return { body, result: body };
    }
    case "getDecision": {
      const { id, ...slice } = input as unknown as GetDecisionInput;
      const wanted = slice.max_chars ?? maxChars;
      const max_chars = Math.max(API_MIN_MAX_CHARS, Math.min(wanted, maxChars));
      const body = await client.decisions.get(id, { ...slice, max_chars }, request);
      return { body, result: body };
    }
    case "getNorm": {
      const { reference, ...rest } = input as unknown as GetNormInput;
      const body = await client.norms.get(reference, rest, request);
      const characters = Array.from(body.norm.text);
      if (characters.length <= maxChars) return { body, result: body };
      const norm = {
        ...body.norm,
        text: characters.slice(0, maxChars).join(""),
        text_truncated: true,
      };
      return { body, result: { ...body, norm } };
    }
    case "getGuidance": {
      if (client.guidance === undefined) {
        throw new Error("client.guidance is not configured on this ToolClient.");
      }
      const { reference, ...rest } = input as unknown as GetGuidanceInput;
      const wanted = rest.max_chars ?? maxChars;
      const max_chars = Math.max(API_MIN_MAX_CHARS, Math.min(wanted, maxChars));
      const body = await client.guidance.get(reference, { ...rest, max_chars }, request);
      return { body, result: body };
    }
    case "lookupTatbestand": {
      if (client.referenceValues === undefined) {
        throw new Error("client.referenceValues is not configured on this ToolClient.");
      }
      const params = input as unknown as LookupTatbestandInput;
      const body = await client.referenceValues.searchTatbestandskatalog(params, request);
      return { body, result: body };
    }
    case "createResearchRoom": {
      if (client.researchRooms === undefined) {
        throw new Error("client.researchRooms is not configured on this ToolClient.");
      }
      const params = input as unknown as CreateResearchRoomInput;
      const body = await client.researchRooms.create(params, request);
      return { body, result: body };
    }
    case "checkCitations": {
      const { text, reference_date } = input as unknown as CheckCitationsInput;
      const body = await client.citationChecks.create(
        reference_date === undefined ? { text } : { text, reference_date },
        request,
      );
      const slim: SlimCitationCheck = {
        id: body.id,
        status: body.status,
        verdict_counts: body.verdict_counts,
        unique_citations: body.unique_citations,
        findings: body.findings.map((finding) => ({
          id: finding.id,
          canonical: finding.canonical,
          verdict: finding.verdict,
          raw_text: finding.raw_text,
          start_offset: finding.start_offset,
          end_offset: finding.end_offset,
        })),
      };
      return { body, result: slim };
    }
  }
}

/** Credits a call can cost at most. A repeat in the same credit period costs 0, so this is an upper bound. */
function estimatePrice(name: ToolName, input: Record<string, unknown>): number {
  if (name === "getNorm" || name === "lookupTatbestand") return 0;
  if (name === "getGuidance") return 1;
  if (name === "getDecision") return 2;
  if (name === "createResearchRoom") {
    return input["confirmed"] === true ? 10 : 0;
  }
  if (name === "checkCitations") {
    const text = typeof input["text"] === "string" ? input["text"] : "";
    return Math.max(5, Math.ceil(Array.from(text).length / 10000));
  }
  return 1;
}

function normalizeToolName(name: string): ToolName | string {
  const map: Record<string, ToolName> = {
    search_decisions: "searchDecisions",
    get_decision: "getDecision",
    get_norm: "getNorm",
    check_citations: "checkCitations",
    get_guidance: "getGuidance",
    lookup_tatbestand: "lookupTatbestand",
    create_research_room: "createResearchRoom",
  };
  return map[name] ?? (name as ToolName);
}

/** Check the arguments against the `required` and `properties` of the tool's schema. */
function checkArguments(tool: ToolDefinition, args: unknown): string | null {
  if (typeof args !== "object" || args === null || Array.isArray(args)) {
    return "The arguments must be a JSON object.";
  }
  const input = args as Record<string, unknown>;
  const required = (tool.inputSchema["required"] ?? []) as string[];
  for (const key of required) {
    if (input[key] === undefined || input[key] === null)
      return `The argument "${key}" is required.`;
  }
  if (
    tool.name === "lookupTatbestand" &&
    (input["tbnr"] === undefined || input["tbnr"] === null) &&
    (input["query"] === undefined || input["query"] === null)
  ) {
    return 'Provide either "tbnr" or "query".';
  }
  const properties = (tool.inputSchema["properties"] ?? {}) as Record<string, { type?: string }>;
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined || value === null) continue;
    const declared = properties[key]?.type;
    if (declared === "string" && typeof value !== "string")
      return `The argument "${key}" must be a string.`;
    if (declared === "integer" && !Number.isInteger(value))
      return `The argument "${key}" must be a whole number.`;
    if (declared === "boolean" && typeof value !== "boolean")
      return `The argument "${key}" must be true or false.`;
    if (declared === "array" && !Array.isArray(value))
      return `The argument "${key}" must be a list.`;
  }
  return null;
}

function toolError(
  code: string,
  detail: string,
  retryAfterSeconds: number | null = null,
): ToolError {
  return { error: { code, detail, retry_after_seconds: retryAfterSeconds } };
}
