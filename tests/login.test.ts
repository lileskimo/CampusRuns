import { createHash } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { login } from "../scripts/swiggy-auth";

const issuer = "https://mcp.swiggy.com/auth";
const metadata = {
  issuer,
  authorization_endpoint: issuer + "/authorize",
  token_endpoint: issuer + "/token",
  registration_endpoint: issuer + "/register",
  response_types_supported: ["code"],
  code_challenge_methods_supported: ["S256"],
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("rejects a changed token destination before registering", async () => {
  const remote = vi.fn(async () =>
    Response.json({
      ...metadata,
      token_endpoint: "https://example.invalid/token",
    }),
  );
  vi.stubGlobal("fetch", remote);
  await expect(login(5197)).rejects.toThrow();
  expect(remote).toHaveBeenCalledTimes(1);
});

it("requires both browser cookie and state, then exchanges the code using the original PKCE verifier", async () => {
  const localFetch = globalThis.fetch;
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  const exchanges: URLSearchParams[] = [];
  vi.stubGlobal("fetch", async (url: URL | string, init?: RequestInit) => {
    switch (String(url)) {
      case "https://mcp.swiggy.com/.well-known/oauth-authorization-server":
        return Response.json(metadata);
      case metadata.registration_endpoint:
        return Response.json({
          ...JSON.parse(String(init?.body)),
          client_id: "test-reader",
        });
      case metadata.token_endpoint:
        exchanges.push(new URLSearchParams(String(init?.body)));
        return Response.json({
          access_token: "test-token",
          token_type: "Bearer",
        });
      default:
        throw Error("Unexpected request");
    }
  });
  const base = "http://localhost:5197";
  const result = login(5197);
  await vi.waitFor(() =>
    expect(log).toHaveBeenCalledWith(expect.stringContaining(base + "/login")),
  );
  const redirect = await localFetch(base + "/login", { redirect: "manual" });
  const auth = new URL(redirect.headers.get("location")!);
  expect(auth.origin + auth.pathname).toBe(metadata.authorization_endpoint);
  expect(auth.searchParams.get("scope")).toBe("mcp:tools");
  expect(auth.searchParams.get("redirect_uri")).toBe(base + "/callback");
  const cookie = redirect.headers.get("set-cookie")!.split(";")[0];
  const callback = base + "/callback?code=test-code&state=";
  const valid = callback + auth.searchParams.get("state");
  expect((await localFetch(valid)).status).toBe(400);
  expect(
    (await localFetch(callback + "invalid", { headers: { cookie } })).status,
  ).toBe(400);
  expect(exchanges).toHaveLength(0);
  const done = await localFetch(valid, { headers: { cookie } });
  expect(await result).toBe("test-token");
  expect(exchanges).toHaveLength(1);
  expect(exchanges[0].get("code")).toBe("test-code");
  const verifier = exchanges[0].get("code_verifier")!;
  expect(createHash("sha256").update(verifier).digest("base64url")).toBe(
    auth.searchParams.get("code_challenge"),
  );
  const output = (await done.text()) + JSON.stringify(log.mock.calls);
  for (const secret of ["test-token", "test-code", verifier, cookie])
    expect(output).not.toContain(secret);
});
