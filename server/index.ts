import { api } from "./api";
import express from "express";
import { createServer } from "node:http";
const app = api();
const server = createServer(app);
const port = Number(process.env.PORT || 5173);
if (process.argv.includes("--production")) app.use(express.static("dist"));
else {
  const { createServer } = await import("vite");
  const vite = await createServer({
    server: {
      middlewareMode: true,
      hmr: { server },
      fs: {
        deny: [
          ".env",
          ".env.*",
          "**/.git/**",
          "**/catalogue.local.json*",
          "**/server/**",
          "**/scripts/**",
          "**/tests/**",
        ],
      },
    },
  });
  app.use(vite.middlewares);
}
server.listen(port, "127.0.0.1", () =>
  console.log("Campus Runs · http://127.0.0.1:" + port),
);
