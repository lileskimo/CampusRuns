// Opt-in, local catalogue reader. OAuth credentials live only in this process.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createInterface } from "node:readline/promises";
import { readFile } from "node:fs/promises";
import { login } from "./swiggy-auth";
import { discovery } from "./discover";
import { run } from "./selection";
import type { Tool } from "@modelcontextprotocol/sdk/types.js";

const origin = "https://mcp.swiggy.com/food";
const names = [
  "search_restaurants",
  "get_restaurant_menu",
  "search_menu",
] as const;
type Name = (typeof names)[number];
const client = new Client({ name: "local-menu-reader", version: "1.0" });
const location = { latitude: 26.2758, longitude: 73.005 };
const schemas = new Map<Name, Tool["inputSchema"]>();
const fields = {
  search_restaurants: ["query", "offset"],
  get_restaurant_menu: ["restaurantId", "page", "pageSize"],
  search_menu: ["query", "restaurantIdOfAddedItem", "offset"],
};
let step = "Swiggy sign-in";
async function call(name: Name, args: Record<string, unknown>) {
  step = name;
  const schema = schemas.get(name);
  const input = { ...args, ...location };
  if (
    !schema ||
    Object.keys(args).some((k) => !fields[name].includes(k)) ||
    Object.keys(input).some(
      (k) => !Object.hasOwn(schema.properties ?? {}, k),
    ) ||
    schema.required?.some((k) => !Object.hasOwn(input, k))
  ) {
    console.log("Unsupported input for this server. No call made.");
    throw Error();
  }
  const r = await client.callTool({ name, arguments: input });
  const result = r.structuredContent as Record<string, unknown> | undefined;
  const text = Array.isArray(r.content)
    ? r.content
        .filter((c) => c.type === "text")
        .map((c) => c.text)
        .join("\n")
    : "";
  const prices =
    text.match(/(?:₹|INR\s*|Rs\.\s*)\s*[\d,]+(?:\.\d{1,2})?/gi) ?? [];
  if (r.isError || !result || result.success === false || result.error) {
    console.log("Unusable response", {
      toolError: !!r.isError,
      structured: !!result,
      success: result?.success === true,
    });
    throw Error();
  }
  const data = result.data ?? result;
  console.log(
    name,
    "succeeded",
    Object.keys(data).join(", "),
    "currency labels",
    prices.length,
  );
  return { data, text };
}
export type Reader = {
  call: typeof call;
  schemas: typeof schemas;
  origin: string;
  location: typeof location;
};
function report(err: unknown) {
  const code = (err as { code?: number })?.code;
  console.error(
    "Could not complete " +
      step +
      (typeof code === "number" ? " (" + code + ")" : "") +
      ". No new snapshot.",
  );
}
async function main() {
  let choices = process.env.CATALOGUE_CHOICES;
  if (process.argv.includes("--refresh")) {
    step =
      "load saved choices. Use npm run catalogue:login to create a snapshot";
    const previous = JSON.parse(await readFile("catalogue.local.json", "utf8"));
    if (
      previous.origin !== origin ||
      !Array.isArray(previous.choices) ||
      previous.choices.length < 2 ||
      !previous.choices.every((c: { query?: string }) => c.query)
    )
      throw Error();
    choices = JSON.stringify(previous.choices);
  }
  step = "Swiggy sign-in";
  const token = process.argv.includes("--login")
    ? await login()
    : process.env.SWIGGY_TOKEN;
  step = "connect";
  await client.connect(
    new StreamableHTTPClientTransport(new URL(origin), {
      requestInit: {
        redirect: "error",
        headers: token ? { Authorization: "Bearer " + token } : {},
      },
    }),
  );
  step = "tools/list";
  let cursor: string | undefined;
  do {
    const result = await client.listTools({ cursor });
    for (const t of result.tools) {
      const name = names.find((n) => n === t.name);
      if (name) schemas.set(name, t.inputSchema);
    }
    cursor = result.nextCursor;
  } while (cursor);
  for (const name of names) {
    const schema = schemas.get(name);
    console.log(
      name,
      schema
        ? Object.keys(schema.properties ?? {}).join(", ") +
            " (required: " +
            (schema.required ?? []).join(", ") +
            ")"
        : "not advertised",
    );
  }
  const reader: Reader = { call, schemas, location, origin };
  const prompt = process.stdin.isTTY
    ? createInterface({ input: process.stdin, output: process.stdout })
    : null;
  const cache = new Map<string, Awaited<ReturnType<typeof call>>>();
  async function cached(name: Name, args: Record<string, unknown>) {
    const key = JSON.stringify([name, args]);
    if (!cache.has(key)) cache.set(key, await call(name, args));
    return cache.get(key)!;
  }
  const explore = discovery({ ...reader, call: cached });
  let command = process.argv.includes("--expand")
    ? "expand"
    : choices
      ? "save " + choices
      : "search pizza";
  const timeout = setTimeout(
    () => {
      prompt?.close();
      process.exit(1);
    },
    30 * 60 * 1000,
  );
  try {
    do {
      try {
        step = "menu selection";
        const [task, id, ...words] = command.split(/\s+/);
        if (task === "expand") await explore.expand();
        else if (task === "find")
          await explore.search([id, ...words].join(" "));
        else if (task === "read") await explore.dishes(id, words.join(" "));
        else if (await run({ ...reader, call: cached }, command)) return;
      } catch (err) {
        report(err);
        if (!prompt) throw err;
      }
      if (!prompt) throw Error();
      command = (
        await prompt.question(
          "Catalogue (find, read, search, menu, dishes, save, exit) > ",
        )
      ).trim();
    } while (command !== "exit");
  } finally {
    clearTimeout(timeout);
    prompt?.close();
  }
}
try {
  await main();
} catch (err) {
  report(err);
  process.exitCode = 1;
} finally {
  await client.close();
  // Close any remaining server-sent events after the reader has finished.
  process.exit(process.exitCode ?? 0);
}
