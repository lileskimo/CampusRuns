import { api } from "./api";
import { catalogue } from "./catalogue";
import { existsSync } from "node:fs";
import { readOffline, serveOffline } from "./hosted";
import { createServer } from "node:http";
if (process.argv.includes("--production") || process.env.RENDER === "true") {
  serveOffline("offline");
} else {
  const mode = process.env.CATALOGUE ?? "auto";
  const bundled =
    mode === "offline" ||
    (mode === "auto" &&
      !existsSync("catalogue.local.json") &&
      existsSync("offline/offline.json"));
  const data = bundled ? readOffline("offline") : catalogue(mode);
  const app = api(
    data,
    undefined,
    bundled ? "offline/menu-images" : ".catalogue",
  );
  const server = createServer(app);
  const port = Number(process.env.PORT || 5173);
  const { createServer: createViteServer } = await import("vite");
  const vite = await createViteServer({
    server: {
      middlewareMode: true,
      hmr: { server },
      fs: {
        deny: [
          ".env",
          ".env.*",
          "**/.git/**",
          "**/.catalogue/**",
          "**/.render-private/**",
          "**/offline/**",
          "**/catalogue.local.json*",
          "**/server/**",
          "**/scripts/**",
          "**/tests/**",
        ],
      },
    },
  });
  app.use(vite.middlewares);
  server.listen(port, "127.0.0.1", () =>
    console.log(
      "Campus Runs · http://127.0.0.1:" + port,
      data.restaurants[0].source,
    ),
  );
}
