import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import {
  registerClient,
  startAuthorization,
  exchangeAuthorization,
} from "@modelcontextprotocol/sdk/client/auth.js";
import { OAuthMetadataSchema } from "@modelcontextprotocol/sdk/shared/auth.js";

const issuer = "https://mcp.swiggy.com/auth";
const scope = "mcp:tools";

// Only the browser visits the consent page. The callback and token stay out of
// the application, its logs, local storage and the catalogue snapshot.
export async function login(port = 5187) {
  const host = "localhost:" + port;
  const redirectUrl = "http://" + host + "/callback";
  const fetchFn = async (url: string | URL | Request, init?: RequestInit) => {
    const response = await fetch(url, {
      ...init,
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
    console.log("OAuth endpoint returned HTTP", response.status);
    return response;
  };
  console.log("Checking authorization metadata");
  const metadata = OAuthMetadataSchema.parse(
    await (
      await fetchFn(
        "https://mcp.swiggy.com/.well-known/oauth-authorization-server",
      )
    ).json(),
  );
  if (
    metadata.issuer !== issuer ||
    metadata.authorization_endpoint !== issuer + "/authorize" ||
    metadata.registration_endpoint !== issuer + "/register" ||
    metadata.token_endpoint !== issuer + "/token" ||
    !metadata.code_challenge_methods_supported?.includes("S256")
  )
    throw Error();

  console.log("Registering local menu reader");
  const clientInformation = await registerClient(issuer, {
    metadata,
    scope,
    fetchFn,
    clientMetadata: {
      client_name: "Local Menu Reader",
      redirect_uris: [redirectUrl],
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code"],
      response_types: ["code"],
    },
  });
  const state = randomBytes(32).toString("base64url");
  const session = randomBytes(32).toString("base64url");
  const { authorizationUrl, codeVerifier } = await startAuthorization(issuer, {
    metadata,
    clientInformation,
    redirectUrl,
    state,
    scope,
  });
  return new Promise<string>((resolve, reject) => {
    let consumed = false;
    const server = createServer(async (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Referrer-Policy", "no-referrer");
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; frame-ancestors 'none'",
      );
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      if (req.headers.host !== host || req.method !== "GET" || consumed) {
        res.writeHead(403).end("Invalid request.");
        return;
      }
      let url: URL;
      try {
        url = new URL(req.url ?? "/", redirectUrl);
      } catch {
        res.writeHead(400).end("Invalid request.");
        return;
      }
      if (url.pathname === "/login") {
        res.setHeader(
          "Set-Cookie",
          "menuSession=" +
            session +
            "; HttpOnly; SameSite=Lax; Path=/callback; Max-Age=900",
        );
        res.writeHead(302, { Location: authorizationUrl.href }).end();
        return;
      }
      if (
        url.pathname !== "/callback" ||
        url.searchParams.get("state") !== state ||
        !req.headers.cookie?.split(/;\s*/).includes("menuSession=" + session)
      ) {
        res
          .writeHead(400)
          .end("Return to the local sign-in link in the same browser.");
        return;
      }
      consumed = true;
      clearTimeout(timeout);
      // Remove the one-use code from the browser address bar after returning.
      const nonce = randomBytes(18).toString("base64");
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; script-src 'nonce-" +
          nonce +
          "'; frame-ancestors 'none'",
      );
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      const finish = (message: string) =>
        res.end(
          `<!doctype html><title>Local Menu Reader</title><script nonce="${nonce}">history.replaceState(null,"","/done")</script><p>${message}</p>`,
        );
      res.setHeader(
        "Set-Cookie",
        "menuSession=; HttpOnly; SameSite=Lax; Path=/callback; Max-Age=0",
      );
      try {
        const authorizationCode = url.searchParams.get("code");
        if (!authorizationCode || url.searchParams.has("error")) throw Error();
        console.log("Completing sign-in");
        const tokens = await exchangeAuthorization(issuer, {
          metadata,
          clientInformation,
          codeVerifier,
          authorizationCode,
          redirectUri: redirectUrl,
          fetchFn,
        });
        finish(
          "Signed in. You can close this tab. Check the local importer for the menu results.",
        );
        resolve(tokens.access_token);
      } catch {
        finish(
          "Sign-in was declined or failed. Close this tab and restart the local importer.",
        );
        reject(Error());
      } finally {
        server.close();
      }
    });
    const timeout = setTimeout(() => {
      server.close();
      console.error("Sign-in expired. Run npm run catalogue:login again.");
      reject(Error());
    }, 900000);
    server.on("error", () => {
      clearTimeout(timeout);
      console.error("Could not listen on local port " + port + ".");
      reject(Error());
    });
    server.listen(port, "127.0.0.1", () =>
      console.log(
        "Open http://" + host + "/login on this computer within 15 minutes.",
      ),
    );
  });
}
