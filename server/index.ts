import { api } from "./api";
import { catalogue } from "./catalogue";
import { createServer } from "node:http";
if (process.argv.includes("--production") || process.env.RENDER === "true") {
  const { serveOffline } = await import("./hosted");
  serveOffline("offline");
} else {
  const data = catalogue(process.env.CATALOGUE ?? "auto");
  const app = api(data);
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
