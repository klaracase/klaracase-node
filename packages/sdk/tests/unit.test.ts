import { afterEach, describe, expect, it, vi } from "vitest";
import { buildQuery, encodePathSegment } from "../src/encoding.js";
import {
  ConfigurationError,
  Klaracase,
  RateLimitError,
  TimeoutError,
  TransportError,
  VERSION,
  ValidationError,
  resetDeprecationWarnings,
} from "../src/index.js";
import { MockServer, parseMultipart } from "./helpers/mock-server.js";
import corpusCoverageExample from "./fixtures/examples/corpus.coverage.json";
import guidanceExample from "./fixtures/examples/guidance.show.json";
import normTreatyExample from "./fixtures/examples/norms.show.treaty.json";
import tatbestandSearchExample from "./fixtures/examples/reference-values.tatbestandskatalog.json";
import tatbestandShowExample from "./fixtures/examples/reference-values.tatbestandskatalog.show.json";
import researchRoomsExample from "./fixtures/examples/research-rooms.store.json";

const searchBody = JSON.stringify({
  results: [],
  credits: { metered: true, cost: 1, credits_remaining: 9 },
});
const jsonHeaders = { "content-type": "application/json", "x-klaracase-api-release": "0.95.0" };

async function withMock<T>(
  script: ConstructorParameters<typeof MockServer>[0],
  run: (mock: MockServer) => Promise<T>,
): Promise<T> {
  const mock = new MockServer(script);
  await mock.start();
  try {
    return await run(mock);
  } finally {
    await mock.stop();
  }
}

afterEach(() => {
  resetDeprecationWarnings();
  vi.restoreAllMocks();
});

describe("encoding", () => {
  it("encodes every byte outside the unreserved set", () => {
    expect(encodePathSegment("VIII ZR 271/17")).toBe("VIII%20ZR%20271%2F17");
    expect(encodePathSegment("§ 535 BGB")).toBe("%C2%A7%20535%20BGB");
    expect(encodePathSegment("a!b*c'd(e)f~g")).toBe("a%21b%2Ac%27d%28e%29f~g");
  });

  it("sends arrays as name[]=, drops null and keeps false and zero", () => {
    expect(
      buildQuery({
        q: "a b",
        list: ["x", "y"],
        none: null,
        unset: undefined,
        flag: false,
        n: 0,
        empty: [],
      }),
    ).toBe("q=a%20b&list[]=x&list[]=y&flag=false&n=0");
  });
});

describe("construction", () => {
  it("rejects an invalid base URL and a bad timeout", () => {
    expect(() => new Klaracase({ token: "t", baseUrl: "not a url" })).toThrow(ConfigurationError);
    expect(() => new Klaracase({ token: "t", baseUrl: "ftp://example.org" })).toThrow(
      ConfigurationError,
    );
    expect(() => new Klaracase({ token: "t", timeout: 0 })).toThrow(ConfigurationError);
  });

  it("sends the version in the user agent", async () => {
    await withMock([{ status: 200, headers: jsonHeaders, bodyText: searchBody }], async (mock) => {
      const client = new Klaracase({ token: "t", baseUrl: `${mock.baseUrl}/api/v1` });
      await client.decisions.search("x");
      const agent = String(mock.requests[0]?.headers["user-agent"]);
      expect(agent).toMatch(new RegExp(`^klaracase-node/${VERSION} (node|bun|deno|vercel-edge)/`));
    });
  });
});

describe("injectable fetch", () => {
  it("uses the fetch option and puts meta on the body without making it enumerable", async () => {
    const fetchMock = vi.fn(
      async () => new Response(searchBody, { status: 200, headers: jsonHeaders }),
    );
    const client = new Klaracase({ token: "t", fetch: fetchMock as unknown as typeof fetch });
    const result = await client.decisions.search("Untreue");
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(result.meta.status).toBe(200);
    expect(result.meta.api_release).toBe("0.95.0");
    expect(Object.keys(result)).not.toContain("meta");
    expect(JSON.stringify(result)).toBe(searchBody);
  });
});

describe("credits.api_budget (API release 0.96.0)", () => {
  const withBudget = {
    results: [],
    credits: {
      metered: true,
      cost: 1,
      credits_remaining: 0,
      api_budget: { cents: 4991, rate_cents_per_credit: 9, credits_at_rate: 554 },
    },
  };

  async function creditsOf(body: unknown) {
    const fetchMock = async () =>
      new Response(JSON.stringify(body), { status: 200, headers: jsonHeaders });
    const client = new Klaracase({ token: "t", fetch: fetchMock as unknown as typeof fetch });
    return (await client.decisions.search("Untreue")).credits;
  }

  it("reads the three integers of the budget", async () => {
    const credits = await creditsOf(withBudget);
    expect(credits.api_budget).toEqual({
      cents: 4991,
      rate_cents_per_credit: 9,
      credits_at_rate: 554,
    });
    expect(credits.credits_remaining).toBe(0);
  });

  it("leaves the key absent, not null, when the body has none", async () => {
    const credits = await creditsOf(JSON.parse(searchBody));
    expect(credits.api_budget).toBeUndefined();
    expect("api_budget" in credits).toBe(false);
  });

  it("keeps a key of the budget that a later release adds", async () => {
    const later = {
      ...withBudget,
      credits: {
        ...withBudget.credits,
        api_budget: { ...withBudget.credits.api_budget, on_hold: true },
      },
    };
    const credits = await creditsOf(later);
    expect((credits.api_budget as unknown as Record<string, unknown>)["on_hold"]).toBe(true);
  });
});

describe("request options", () => {
  it("passes an abort signal through and does not retry it", async () => {
    await withMock(
      [{ status: 200, headers: jsonHeaders, bodyText: searchBody, delaySeconds: 5 }],
      async (mock) => {
        const client = new Klaracase({
          token: "t",
          baseUrl: `${mock.baseUrl}/api/v1`,
          sleep: async () => undefined,
        });
        const controller = new AbortController();
        const pending = client.decisions.search("x", {}, { signal: controller.signal });
        setTimeout(() => controller.abort(new Error("stop")), 50);
        await expect(pending).rejects.toThrow("stop");
        expect(mock.requests).toHaveLength(1);
      },
    );
  });

  it("lets a request override maxRetries and timeout", async () => {
    const problem = JSON.stringify({
      type: "t",
      title: "x",
      status: 503,
      detail: "d",
      code: "backend_unavailable",
    });
    await withMock([{ status: 503, headers: jsonHeaders, bodyText: problem }], async (mock) => {
      const client = new Klaracase({
        token: "t",
        baseUrl: `${mock.baseUrl}/api/v1`,
        sleep: async () => undefined,
      });
      await expect(client.decisions.search("x", {}, { maxRetries: 0 })).rejects.toMatchObject({
        status: 503,
      });
      expect(mock.requests).toHaveLength(1);
    });
    await withMock([{ status: 200, bodyText: searchBody, delaySeconds: 3 }], async (mock) => {
      const client = new Klaracase({
        token: "t",
        baseUrl: `${mock.baseUrl}/api/v1`,
        maxRetries: 0,
      });
      const failure = await client.decisions
        .search("x", {}, { timeout: 0.1 })
        .catch((e: unknown) => e);
      expect(failure).toBeInstanceOf(TimeoutError);
      expect(failure).toBeInstanceOf(TransportError);
    });
  });
});

describe("upload", () => {
  it("accepts a Blob and a File and keeps the file name and type", async () => {
    const receipt = JSON.stringify({
      id: "d",
      status: "uploaded",
      credits: { metered: true, cost: 0, credits_remaining: 1 },
    });
    await withMock(
      [
        { status: 202, headers: jsonHeaders, bodyText: receipt },
        { status: 202, headers: jsonHeaders, bodyText: receipt },
      ],
      async (mock) => {
        const client = new Klaracase({ token: "t", baseUrl: `${mock.baseUrl}/api/v1` });
        const blob = new Blob(["hello"], { type: "text/plain" });
        const first = await client.citationCheckDocuments.upload({
          file: blob,
          filename: "a.txt",
          contentType: "text/plain",
        });
        expect(first.meta.status).toBe(202);
        await client.citationCheckDocuments.upload({
          file: new File(["# hi"], "ignored.md"),
          filename: "b.md",
          contentType: "text/markdown",
        });
        // Bun appends ";charset=utf-8" to text parts. The media type is what matters here.
        const parts = mock.requests.map((r) =>
          parseMultipart(String(r.headers["content-type"]), r.body).map((part) => ({
            ...part,
            content_type: part.content_type?.split(";")[0]?.trim() ?? null,
          })),
        );
        expect(parts[0]).toEqual([{ name: "file", filename: "a.txt", content_type: "text/plain" }]);
        expect(parts[1]).toEqual([
          { name: "file", filename: "b.md", content_type: "text/markdown" },
        ]);
      },
    );
  });
});

describe("deprecation hook", () => {
  const deprecated = {
    ...jsonHeaders,
    deprecation: "@1767225600",
    sunset: "Sat, 01 Aug 2026 00:00:00 GMT",
  };

  it("logs one console.warn line per process by default", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await withMock(
      [
        { status: 200, headers: deprecated, bodyText: searchBody },
        { status: 200, headers: deprecated, bodyText: searchBody },
      ],
      async (mock) => {
        const client = new Klaracase({ token: "t", baseUrl: `${mock.baseUrl}/api/v1` });
        await client.decisions.search("x");
        await client.decisions.search("x");
        expect(warn).toHaveBeenCalledTimes(1);
      },
    );
  });

  it("warns again after resetDeprecationWarnings", async () => {
    const calls: unknown[] = [];
    await withMock(
      [
        { status: 200, headers: deprecated, bodyText: searchBody },
        { status: 200, headers: deprecated, bodyText: searchBody },
      ],
      async (mock) => {
        const client = new Klaracase({
          token: "t",
          baseUrl: `${mock.baseUrl}/api/v1`,
          onDeprecation: (info) => calls.push(info),
        });
        await client.decisions.search("x");
        resetDeprecationWarnings();
        await client.decisions.search("x");
        expect(calls).toHaveLength(2);
      },
    );
  });

  it("does not break a served request when the hook throws", async () => {
    await withMock([{ status: 200, headers: deprecated, bodyText: searchBody }], async (mock) => {
      const client = new Klaracase({
        token: "t",
        baseUrl: `${mock.baseUrl}/api/v1`,
        onDeprecation: () => {
          throw new Error("boom");
        },
      });
      await expect(client.decisions.search("x")).resolves.toBeDefined();
    });
  });
});

describe("rate limit error", () => {
  it("falls back to the Retry-After header for its typed field", async () => {
    await withMock(
      [{ status: 429, headers: { "retry-after": "120" }, bodyText: "slow down" }],
      async (mock) => {
        const client = new Klaracase({ token: "t", baseUrl: `${mock.baseUrl}/api/v1` });
        const failure = await client.decisions.search("x").catch((e: unknown) => e);
        expect(failure).toBeInstanceOf(RateLimitError);
        expect((failure as RateLimitError).retry_after_seconds).toBe(120);
        expect(mock.requests).toHaveLength(1);
      },
    );
  });
});

describe("API release 0.122.0 operations and parameters", () => {
  it("guidance.get percent-encodes reference and passes query params", async () => {
    await withMock(
      [{ status: 200, headers: jsonHeaders, bodyText: JSON.stringify(guidanceExample) }],
      async (mock) => {
        const client = new Klaracase({ token: "t", baseUrl: `${mock.baseUrl}/api/v1` });
        const res = await client.guidance.get("R 4.5 EStR", { section: "R 4.5", max_chars: 1000 });
        expect(res.id).toBe(guidanceExample.id);
        expect(res.meta.status).toBe(200);
        expect(mock.requests).toHaveLength(1);
        const req = mock.requests[0]!;
        expect(req.method).toBe("GET");
        const url = new URL(req.target, mock.baseUrl);
        expect(url.pathname).toBe("/api/v1/guidance/R%204.5%20EStR");
        expect(url.searchParams.get("section")).toBe("R 4.5");
        expect(url.searchParams.get("max_chars")).toBe("1000");
      },
    );
  });

  it("guidance.get percent-encodes slashes in BMF file numbers as one path segment", async () => {
    await withMock(
      [{ status: 200, headers: jsonHeaders, bodyText: JSON.stringify(guidanceExample) }],
      async (mock) => {
        const client = new Klaracase({ token: "t", baseUrl: `${mock.baseUrl}/api/v1` });
        await client.guidance.get("IV C 1 - S 1980-1/16/10010:001");
        expect(mock.requests).toHaveLength(1);
        expect(mock.requests[0]!.target).toBe(
          "/api/v1/guidance/IV%20C%201%20-%20S%201980-1%2F16%2F10010%3A001",
        );
      },
    );
  });

  it("researchRooms.create accepts stored room response shape", async () => {
    const storedRoom = {
      status: "building",
      room_id: "01a1af08-3e92-7003-a911-da35965dec99",
      room_url: "https://klaracase.de/research-rooms/01a1af08-3e92-7003-a911-da35965dec99",
      created: true,
      question: "Wann darf der Vermieter wegen Eigenbedarfs kündigen?",
      name: "Eigenbedarf",
      paid_with: "nothing",
      allowance: { included: 5, used: 1, left: 4, period: "month", next_room_credits: 10 },
      next_step: "klaracase is building the room now.",
      api_version: "0.122.0",
      changelog_url: "https://klaracase.de/docs/mcp/changelog",
      credits: { metered: true, cost: 0, credits_remaining: 100 },
    };
    await withMock(
      [{ status: 200, headers: jsonHeaders, bodyText: JSON.stringify(storedRoom) }],
      async (mock) => {
        const client = new Klaracase({ token: "t", baseUrl: `${mock.baseUrl}/api/v1` });
        const res = await client.researchRooms.create({
          question: "Wann darf der Vermieter wegen Eigenbedarfs kündigen?",
          confirmed: true,
        });
        expect(res.status).toBe("building");
        expect(res.room_id).toBe(storedRoom.room_id);
        expect(res.paid_with).toBe("nothing");
        expect(res.created).toBe(true);
      },
    );
  });

  it("statute_cap 429 is not retried even with a short retry_after_seconds", async () => {
    await withMock(
      [
        {
          status: 429,
          headers: { "content-type": "application/problem+json", "retry-after": "1" },
          bodyText: JSON.stringify({
            type: "https://klaracase.de/docs/api/errors#statute_cap",
            title: "Daily statute allowance reached",
            status: 429,
            detail: "The daily statute allowance is used up.",
            code: "statute_cap",
            scope: "user",
            cap: 60,
            resets_at: "2026-12-11T00:00:00+01:00",
            retry_after_seconds: 1,
          }),
        },
      ],
      async (mock) => {
        const client = new Klaracase({
          token: "t",
          baseUrl: `${mock.baseUrl}/api/v1`,
          maxRetries: 3,
        });
        await expect(client.norms.get("§ 535 BGB")).rejects.toMatchObject({
          status: 429,
          code: "statute_cap",
          cap: 60,
          resets_at: "2026-12-11T00:00:00+01:00",
          retryAfterSeconds: 1,
          retryable: false,
        });
        expect(mock.requests).toHaveLength(1);
      },
    );
  });

  it("researchRooms.create sends POST to /research-rooms with body", async () => {
    await withMock(
      [{ status: 200, headers: jsonHeaders, bodyText: JSON.stringify(researchRoomsExample) }],
      async (mock) => {
        const client = new Klaracase({ token: "t", baseUrl: `${mock.baseUrl}/api/v1` });
        const res = await client.researchRooms.create({
          question: "Wann darf der Vermieter wegen Eigenbedarfs kündigen?",
          sources: ["1 StR 185/01", "§ 573 BGB"],
          name: "Eigenbedarf",
          connections: [{ from: "1 StR 185/01", to: "§ 573 BGB", kind: "cites_norm" }],
          order: "time",
          curate: "passed",
          confirmed: false,
        });
        expect(res.status).toBe("preview");
        expect(res.counts?.sources_passed).toBe(3);
        expect(mock.requests).toHaveLength(1);
        const req = mock.requests[0]!;
        expect(req.method).toBe("POST");
        const url = new URL(req.target, mock.baseUrl);
        expect(url.pathname).toBe("/api/v1/research-rooms");
        const body = JSON.parse(req.body.toString("utf8")) as Record<string, unknown>;
        expect(body["question"]).toBe("Wann darf der Vermieter wegen Eigenbedarfs kündigen?");
        expect(body["confirmed"]).toBe(false);
      },
    );
  });

  it("search serializes types as repeated array query parameters", async () => {
    const searchResult = {
      sections: {
        laws: [],
        decisions: [],
        guidance: [
          {
            id: guidanceExample.id,
            title: guidanceExample.title,
            snippet: "test",
            snippets: [],
            chunk_title: null,
            rn_range: null,
            fundstelle: "R 4.5 EStR",
            confidence: "high",
            artifact_type: "ADMIN_GUIDANCE",
          },
        ],
      },
      section_totals: {
        laws: {
          total_available: { value: 0, is_floor: false },
          total_available_basis: "b",
          candidate_pool: 0,
          pool_exhaustive: true,
          truncated: false,
        },
        decisions: {
          total_available: { value: 0, is_floor: false },
          total_available_basis: "b",
          candidate_pool: 0,
          pool_exhaustive: true,
          truncated: false,
        },
        guidance: {
          total_available: { value: 1, is_floor: false },
          total_available_basis: "b",
          candidate_pool: 1,
          pool_exhaustive: true,
          truncated: false,
        },
      },
      limit: 5,
      total_available: { value: 1, is_floor: false },
      total_available_basis: "b",
      pool_exhaustive: true,
      truncated: false,
      mode: "hybrid",
      query_expansion: { status: "abstained", applied: false, reason: null, note: null },
      frequently_cited_by_results: [],
      norms_cited_by_decision_results: [],
      api_version: "0.122.0",
      changelog_url: "https://klaracase.de/docs/mcp/changelog",
      credits: { metered: true, cost: 1, credits_remaining: 10 },
    };
    await withMock(
      [{ status: 200, headers: jsonHeaders, bodyText: JSON.stringify(searchResult) }],
      async (mock) => {
        const client = new Klaracase({ token: "t", baseUrl: `${mock.baseUrl}/api/v1` });
        const res = await client.search("EStR", { types: ["laws", "guidance"] });
        expect(res.sections.guidance).toHaveLength(1);
        expect(mock.requests).toHaveLength(1);
        const req = mock.requests[0]!;
        const url = new URL(req.target, mock.baseUrl);
        expect(url.searchParams.getAll("types[]")).toEqual(["laws", "guidance"]);
      },
    );
  });

  it("norms.get passes as_of query parameter", async () => {
    await withMock([{ status: 200, headers: jsonHeaders, bodyText: searchBody }], async (mock) => {
      const client = new Klaracase({ token: "t", baseUrl: `${mock.baseUrl}/api/v1` });
      await client.norms.get("§ 535 BGB", { jurisdiction: "DE", as_of: "2020-01-01" });
      expect(mock.requests).toHaveLength(1);
      const req = mock.requests[0]!;
      const url = new URL(req.target, mock.baseUrl);
      expect(url.pathname).toBe("/api/v1/norms/%C2%A7%20535%20BGB");
      expect(url.searchParams.get("jurisdiction")).toBe("DE");
      expect(url.searchParams.get("as_of")).toBe("2020-01-01");
    });
  });

  it("corpus.facets supports guidance facet fields", async () => {
    await withMock(
      [
        { status: 200, headers: jsonHeaders, bodyText: searchBody },
        { status: 200, headers: jsonHeaders, bodyText: searchBody },
        { status: 200, headers: jsonHeaders, bodyText: searchBody },
      ],
      async (mock) => {
        const client = new Klaracase({ token: "t", baseUrl: `${mock.baseUrl}/api/v1` });
        await client.corpus.facets("issuer");
        await client.corpus.facets("guidance_kind");
        await client.corpus.facets("subject_area");
        expect(mock.requests).toHaveLength(3);
        expect(new URL(mock.requests[0]!.target, mock.baseUrl).pathname).toBe(
          "/api/v1/corpus/facets/issuer",
        );
        expect(new URL(mock.requests[1]!.target, mock.baseUrl).pathname).toBe(
          "/api/v1/corpus/facets/guidance_kind",
        );
        expect(new URL(mock.requests[2]!.target, mock.baseUrl).pathname).toBe(
          "/api/v1/corpus/facets/subject_area",
        );
      },
    );
  });
});

describe("API release 0.123.0 to 0.125.0 operations and changes", () => {
  it("referenceValues.searchTatbestandskatalog sends query parameters and parses entries", async () => {
    await withMock(
      [{ status: 200, headers: jsonHeaders, bodyText: JSON.stringify(tatbestandSearchExample) }],
      async (mock) => {
        const client = new Klaracase({ token: "t", baseUrl: `${mock.baseUrl}/api/v1` });
        const res = await client.referenceValues.searchTatbestandskatalog({
          query: "Rotlicht",
          as_of: "2026-12-16",
          limit: 10,
        });
        expect(res.entries).toHaveLength(1);
        expect(res.entries[0]?.tbnr).toBe("137618");
        expect(res.entries[0]?.regelsatz_eur).toBe(200);
        expect(res.source.edition).toBe("15.1 Auflage");
        expect(res.filters_applied.query).toBe("Rotlicht");
        expect(res.credits.cost).toBe(0);
        expect(mock.requests).toHaveLength(1);
        const req = mock.requests[0]!;
        expect(req.method).toBe("GET");
        const url = new URL(req.target, mock.baseUrl);
        expect(url.pathname).toBe("/api/v1/reference-values/tatbestandskatalog");
        expect(url.searchParams.get("query")).toBe("Rotlicht");
        expect(url.searchParams.get("as_of")).toBe("2026-12-16");
        expect(url.searchParams.get("limit")).toBe("10");
      },
    );
  });

  it("referenceValues.getTatbestandskatalog percent-encodes tbnr and passes as_of", async () => {
    await withMock(
      [{ status: 200, headers: jsonHeaders, bodyText: JSON.stringify(tatbestandShowExample) }],
      async (mock) => {
        const client = new Klaracase({ token: "t", baseUrl: `${mock.baseUrl}/api/v1` });
        const res = await client.referenceValues.getTatbestandskatalog("137618", {
          as_of: "2026-12-16",
        });
        expect(res.entry.tbnr).toBe("137618");
        expect(res.entry.driving_ban).toBe("1 Monat");
        expect(res.source.catalogue).toBe("Bundeseinheitlicher Tatbestandskatalog (BT-KAT-OWI)");
        expect(mock.requests).toHaveLength(1);
        const req = mock.requests[0]!;
        expect(req.method).toBe("GET");
        const url = new URL(req.target, mock.baseUrl);
        expect(url.pathname).toBe("/api/v1/reference-values/tatbestandskatalog/137618");
        expect(url.searchParams.get("as_of")).toBe("2026-12-16");
      },
    );
  });

  it("referenceValues.getTatbestandskatalog percent-encodes reserved characters in tbnr", async () => {
    await withMock(
      [{ status: 200, headers: jsonHeaders, bodyText: JSON.stringify(tatbestandShowExample) }],
      async (mock) => {
        const client = new Klaracase({ token: "t", baseUrl: `${mock.baseUrl}/api/v1` });
        await client.referenceValues.getTatbestandskatalog("137/618");
        expect(mock.requests[0]!.target).toBe(
          "/api/v1/reference-values/tatbestandskatalog/137%2F618",
        );
      },
    );
  });

  it("norms.get parses interstate treaty disclosure block", async () => {
    await withMock(
      [{ status: 200, headers: jsonHeaders, bodyText: JSON.stringify(normTreatyExample) }],
      async (mock) => {
        const client = new Klaracase({ token: "t", baseUrl: `${mock.baseUrl}/api/v1` });
        const res = await client.norms.get("§ 4 GlüStV 2021");
        expect(res.reference).toBe("§ 4 GlüStV 2021");
        expect(res.law.law_level).toBe("LAND");
        expect(res.law.source_abbreviation).toBe("GlüStV");
        expect(res.version.last_amendment_date_basis).toBe("treaty_version");
        expect(res.treaty?.key).toBe("glustv/2021/§4");
        expect(res.treaty?.work.abbreviation).toBe("GlüStV");
        expect(res.treaty?.edition.lands).toHaveLength(16);
        expect(res.treaty?.served_copy.state_code).toBe("SH");
        expect(res.treaty?.reading).toBe("unofficial_consolidated_reading");
        expect(res.statutes?.cap).toBe(300);
        const url = new URL(mock.requests[0]!.target, mock.baseUrl);
        expect(url.pathname).toBe("/api/v1/norms/%C2%A7%204%20Gl%C3%BCStV%202021");
      },
    );
  });

  it("norms.get does not retry 422 edition_not_in_force", async () => {
    await withMock(
      [
        {
          status: 422,
          headers: { "content-type": "application/problem+json" },
          bodyText: JSON.stringify({
            type: "https://klaracase.de/docs/api/errors#edition_not_in_force",
            title: "Unprocessable Content",
            status: 422,
            detail: "GlüStV 2021 was not in force on 2015-01-01.",
            code: "edition_not_in_force",
            requested_reference: "§ 4 GlüStV 2021",
          }),
        },
      ],
      async (mock) => {
        const client = new Klaracase({
          token: "t",
          baseUrl: `${mock.baseUrl}/api/v1`,
          maxRetries: 2,
        });
        const failure = await client.norms
          .get("§ 4 GlüStV 2021", { as_of: "2015-01-01" })
          .catch((e: unknown) => e);
        expect(failure).toBeInstanceOf(ValidationError);
        expect(failure).toMatchObject({
          status: 422,
          code: "edition_not_in_force",
          retryable: false,
        });
        expect(mock.requests).toHaveLength(1);
      },
    );
  });

  it("decisions.search serializes all six new traffic cited_statutes", async () => {
    await withMock([{ status: 200, headers: jsonHeaders, bodyText: searchBody }], async (mock) => {
      const client = new Klaracase({ token: "t", baseUrl: `${mock.baseUrl}/api/v1` });
      await client.decisions.search("Rotlicht", {
        cited_statutes: ["FeV", "StVZO", "FZV", "PflVG", "BKatV", "KfzPflVV"],
      });
      const url = new URL(mock.requests[0]!.target, mock.baseUrl);
      expect(url.searchParams.getAll("cited_statutes[]")).toEqual([
        "FeV",
        "StVZO",
        "FZV",
        "PflVG",
        "BKatV",
        "KfzPflVV",
      ]);
    });
  });

  it("corpus.coverage preserves deprecated empty sources and note strings", async () => {
    await withMock(
      [{ status: 200, headers: jsonHeaders, bodyText: JSON.stringify(corpusCoverageExample) }],
      async (mock) => {
        const client = new Klaracase({ token: "t", baseUrl: `${mock.baseUrl}/api/v1` });
        const res = await client.corpus.coverage({ branch: "patent" });
        const range = res.coverage_ranges.ranges[0];
        expect(range?.sources).toEqual([]);
        expect(range?.note).toBe("");
        const url = new URL(mock.requests[0]!.target, mock.baseUrl);
        expect(url.searchParams.get("branch")).toBe("patent");
      },
    );
  });
});

describe("API release 0.126.0 parameters and responses", () => {
  it("decisions.search sends spruchkoerper, area, sort and parses sort + procedural_outcomes", async () => {
    const body = {
      results: [
        {
          id: "0193b0c4-5f1e-7a2b-9c3d-4e5f6a7b8c9d",
          aktenzeichen: "5 U 12/20",
          court: "OLG Hamm",
          date: "2020-05-10",
          document_type: "Urteil",
          title: "OLG Hamm 5 U 12/20",
          snippet: "…",
          snippets: [],
          chunk_title: null,
          rn_range: null,
          fundstelle: null,
          fortgeltung_checked: false,
          fortgeltung_note: "not checked",
          procedural_outcomes: [
            {
              state: "rechtsmittel_entschieden",
              pointer_de: "Rechtsmittel entschieden – siehe BGH, VIII ZR 100/20",
              rechtsmittel_outcome: "aufgehoben",
              outcome_source: "tenor_pattern",
              outcome_evidence: "Das Urteil wird aufgehoben.",
              decided_by: {
                artifact_id: "0193b0c4-0000-7000-8000-000000000001",
                court: "BGH",
                date: "2021-04-14",
                aktenzeichen: "VIII ZR 100/20",
              },
            },
          ],
          procedural_outcome_note: "Procedural fact only.",
          confidence: "high",
        },
      ],
      payload_truncated: false,
      total_available: { value: 1, is_floor: false },
      total_available_basis: "matching_indexed_passages_lexical_arm",
      candidate_pool: 1,
      pool_exhaustive: true,
      truncated: false,
      page: 1,
      limit: 20,
      sort: "most_cited",
      mode: "hybrid",
      frequently_cited_by_results: [],
      query_expansion: { status: "abstained", applied: false, reason: null, note: null },
      api_version: "0.126.0",
      changelog_url: "https://klaracase.de/docs/mcp/changelog",
      credits: { metered: true, cost: 1, credits_remaining: 10 },
    };
    await withMock(
      [{ status: 200, headers: jsonHeaders, bodyText: JSON.stringify(body) }],
      async (mock) => {
        const client = new Klaracase({ token: "t", baseUrl: `${mock.baseUrl}/api/v1` });
        const res = await client.decisions.search("Eigenbedarfskündigung", {
          spruchkoerper: "VIII. Zivilsenat",
          area: "Mietrecht",
          sort: "most_cited",
        });
        expect(res.sort).toBe("most_cited");
        expect(res.results[0]?.procedural_outcomes?.[0]?.rechtsmittel_outcome).toBe("aufgehoben");
        expect(res.results[0]?.procedural_outcome_note).toBe("Procedural fact only.");
        const url = new URL(mock.requests[0]!.target, mock.baseUrl);
        expect(url.searchParams.get("spruchkoerper")).toBe("VIII. Zivilsenat");
        expect(url.searchParams.get("area")).toBe("Mietrecht");
        expect(url.searchParams.get("sort")).toBe("most_cited");
      },
    );
  });

  it("decisions.get sends passages_for[] and parses passages_for response and official reporter id", async () => {
    const body = {
      id: "0193b0c4-5f1e-7a2b-9c3d-4e5f6a7b8c9d",
      aktenzeichen: "1 BvR 400/51",
      court: "BVerfG",
      date: "1958-01-15",
      jurisdiction: "DE",
      metadata: { document_type: "Urteil", ecli: null, file_numbers: ["1 BvR 400/51"] },
      fortgeltung_checked: false,
      fortgeltung_note: "not checked",
      text_length: 42000,
      rn_source: "printed",
      rn_source_note: null,
      available_sections: ["Leitsatz", "Gründe"],
      available_range: { rn_from: 1, rn_to: 80, rn_source: "printed" },
      available_range_scope: "decision",
      has_rn_anchors: true,
      passages_for: [
        {
          claim: "Ausstrahlungswirkung der Grundrechte",
          matches: [
            {
              rn_start: 25,
              rn_end: 25,
              section: "Gründe",
              excerpt: "Die Grundrechte sind in erster Linie Abwehrrechte...",
              matched_terms: ["ausstrahlungswirkung", "grundrechte"],
              match_strength: "strong",
            },
          ],
        },
      ],
      passages_for_note: "Passages are located locally by deterministic lexical matching.",
      api_version: "0.126.0",
      changelog_url: "https://klaracase.de/docs/mcp/changelog",
      credits: { metered: true, cost: 2, credits_remaining: 10 },
    };
    await withMock(
      [{ status: 200, headers: jsonHeaders, bodyText: JSON.stringify(body) }],
      async (mock) => {
        const client = new Klaracase({ token: "t", baseUrl: `${mock.baseUrl}/api/v1` });
        const res = await client.decisions.get("BVerfGE 7, 198", {
          passages_for: [
            "Ausstrahlungswirkung der Grundrechte",
            "Meinungsfreiheit als objektive Wertordnung",
          ],
        });
        expect(res.passages_for?.[0]?.matches[0]?.match_strength).toBe("strong");
        expect(res.passages_for_note).toContain("lexical matching");
        const req = mock.requests[0]!;
        const url = new URL(req.target, mock.baseUrl);
        expect(url.pathname).toBe("/api/v1/decisions/BVerfGE%207%2C%20198");
        expect(url.searchParams.getAll("passages_for[]")).toEqual([
          "Ausstrahlungswirkung der Grundrechte",
          "Meinungsfreiheit als objektive Wertordnung",
        ]);
      },
    );
  });

  it("corpus.coverage sends folded facet parameters and preserves trailing space in facet_prefix", async () => {
    const facetsBody = {
      field: "court_name",
      applies_to: "DECISION",
      values: { "AG Berlin-Mitte": { value: 120, is_floor: false } },
      total_values: 1,
      truncated: false,
      value_limit: 500,
      count_basis: "indexed_passages",
      as_of: "2026-12-24T09:00:00+00:00",
      api_version: "0.126.0",
      changelog_url: "https://klaracase.de/docs/mcp/changelog",
      credits: { metered: true, cost: 0, credits_remaining: 18 },
    };
    await withMock(
      [{ status: 200, headers: jsonHeaders, bodyText: JSON.stringify(facetsBody) }],
      async (mock) => {
        const client = new Klaracase({ token: "t", baseUrl: `${mock.baseUrl}/api/v1` });
        const res = await client.corpus.coverage({
          facet_field: "court_name",
          facet_type: "decision",
          facet_prefix: "AG ",
        });
        expect(res.field).toBe("court_name");
        expect(res.values["AG Berlin-Mitte"]?.value).toBe(120);
        expect(mock.requests[0]!.target).toContain("facet_prefix=AG%20");
        const url = new URL(mock.requests[0]!.target, mock.baseUrl);
        expect(url.searchParams.get("facet_field")).toBe("court_name");
        expect(url.searchParams.get("facet_type")).toBe("decision");
        expect(url.searchParams.get("facet_prefix")).toBe("AG ");
      },
    );
  });

  it("citationChecks.create sends issue_seal and project_id and parses verification_seal", async () => {
    const seal = {
      seal_id: "0193b0c9-1a2b-7c3d-8e4f-5a6b7c8d9e0f",
      verify_url: "https://verify.klaracase.de/s/0193b0c9-1a2b-7c3d-8e4f-5a6b7c8d9e0f",
      mode: "citation_check",
      mode_label: "klaracase Citation Check",
      document_sha256: "a".repeat(64),
      corpus_snapshot_date: "2026-12-24",
      issued_at: "2026-12-24T12:00:00+00:00",
      total_citations: 1,
      verified_count: 1,
      not_found_count: 0,
      flagged_count: 0,
      scope_disclosure: "Citation check attestation (zero-PII SHA-256 verification seal).",
    };
    const responseBody = {
      id: "0193b0c5-1a2b-7c3d-8e4f-5a6b7c8d9e0f",
      status: "complete",
      source: "api_v1",
      progress: { citations_total: 1, citations_checked: 1, unique_citations_total: 1 },
      verdict_counts: { verified_corpus: 1 },
      partial: false,
      unverified_count: 0,
      reason_counts: [],
      unique_citations: [],
      extraction: {
        detected: 1,
        dropped: 0,
        dropped_unreadable: 0,
        dropped_truncation: 0,
        dropped_trailing_noun: 0,
        dropped_stacked_subdivision: 0,
        dropped_refused_collision: 0,
        dropped_by_token: [],
        dropped_unreadable_texts: [],
        refused_contract_collision: [],
        not_verifiable: 0,
        not_verifiable_by_type: [],
        possible_citations_unparsed: 0,
        possible_citations_unparsed_texts: [],
      },
      notes: [],
      findings_unavailable_reason: null,
      findings_purged_at: null,
      findings: [],
      submitted_at: "2026-12-24T12:00:00+00:00",
      completed_at: "2026-12-24T12:00:00+00:00",
      created_at: "2026-12-24T12:00:00+00:00",
      payload_truncated: false,
      verification_seal: seal,
      api_version: "0.126.0",
      changelog_url: "https://klaracase.de/docs/mcp/changelog",
      credits: { metered: true, cost: 5, credits_remaining: 18 },
    };
    const projectId = "0193b0c5-1a2b-7c3d-8e4f-5a6b7c8d9e0f";
    await withMock(
      [{ status: 200, headers: jsonHeaders, bodyText: JSON.stringify(responseBody) }],
      async (mock) => {
        const client = new Klaracase({ token: "t", baseUrl: `${mock.baseUrl}/api/v1` });
        const res = await client.citationChecks.create({
          text: "Der BGH hat mit Urteil vom 15.11.2001 – 1 StR 185/01 zu § 266 StGB entschieden.",
          issue_seal: true,
          project_id: projectId,
        });
        expect(res.verification_seal).toEqual(seal);
        const sent = JSON.parse(mock.requests[0]!.body.toString("utf8")) as Record<string, unknown>;
        expect(sent["issue_seal"]).toBe(true);
        expect(sent["project_id"]).toBe(projectId);
      },
    );
  });

  it("researchRooms.create sends project_id in JSON body", async () => {
    const projectId = "0193b0c5-1a2b-7c3d-8e4f-5a6b7c8d9e0f";
    await withMock(
      [{ status: 200, headers: jsonHeaders, bodyText: JSON.stringify(researchRoomsExample) }],
      async (mock) => {
        const client = new Klaracase({ token: "t", baseUrl: `${mock.baseUrl}/api/v1` });
        await client.researchRooms.create({
          question: "Wann darf der Vermieter wegen Eigenbedarfs kündigen?",
          sources: ["1 StR 185/01", "§ 573 BGB"],
          project_id: projectId,
          confirmed: false,
        });
        const sent = JSON.parse(mock.requests[0]!.body.toString("utf8")) as Record<string, unknown>;
        expect(sent["project_id"]).toBe(projectId);
      },
    );
  });
});
