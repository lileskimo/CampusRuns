import express, { type Response } from "express";
import { gzipSync } from "node:zlib";
import { randomUUID } from "node:crypto";
import type { Assumptions } from "../shared/types";
import { Run, Problem, check } from "./run";
import { existsSync } from "node:fs";
import { fixtures, localPhoto } from "./catalogue";

// The slot list repeats the same catalogue many times. Compress changed
// snapshots for browsers and omit the body on unchanged polling requests.
function sendState(
  res: Response,
  state: ReturnType<Run["state"]> & { orderId?: string },
) {
  res.vary("Accept-Encoding");
  if (!res.req.get("Accept-Encoding") || !res.req.acceptsEncodings("gzip"))
    return res.json(state);
  return res
    .type("json")
    .set("Content-Encoding", "gzip")
    .send(gzipSync(JSON.stringify(state), { level: 3 }));
}

// Playwright runs its own isolated server with a fixed recording date.
const serverTime =
  process.env.NODE_ENV === "test" && process.env.CAMPUS_TEST_NOW
    ? () => Date.parse(process.env.CAMPUS_TEST_NOW!)
    : Date.now;

export function api(
  data = fixtures,
  createRun = (walkthrough = false, assumptions?: Assumptions) =>
    new Run(data, serverTime, walkthrough, assumptions),
  imageRoot = ".catalogue",
) {
  const app = express();
  const photos = new Set(
    data.items.map((i) => localPhoto(i.photo, imageRoot)).filter(Boolean),
  );
  const attribution =
    data.restaurants.some((r) => r.swiggyRestaurantId || r.imported) &&
    existsSync(imageRoot + "/swiggy-square.jpg");
  app.get("/catalogue-photos/:name", (req, res) => {
    const name = req.params.name;
    res
      .set("X-Content-Type-Options", "nosniff")
      .set("Cross-Origin-Resource-Policy", "same-origin");
    if (name === "swiggy-square.jpg" && attribution)
      return res.sendFile(name, { root: imageRoot });
    if (!photos.has("/catalogue-photos/" + name)) return res.sendStatus(404);
    res.sendFile(name, {
      root: imageRoot + "/photos",
      maxAge: "1d",
      immutable: true,
    });
  });
  const sessions = new Map<string, Run>();
  app.disable("x-powered-by");
  app.use("/api", express.json({ limit: "32kb" }), (req, res, next) => {
    res.set("Cache-Control", "no-store");
    const sid = req.headers.cookie?.match(/(?:^|; *)campus=([a-f0-9-]+)/)?.[1];
    let run = sid && sessions.get(sid);
    if (!run) {
      const id = randomUUID();
      run = createRun();
      sessions.set(id, run);
      res.cookie("campus", id, { httpOnly: true, sameSite: "strict" });
    }
    run.syncTime();
    res.locals.run = run;
    res.locals.student = run.student(req.query.student);
    if (req.method !== "GET")
      check(
        req.body?.generation === run.generation,
        "Demo reset. Please review your cart.",
      );
    next();
  });
  app.get("/api/state", (req, res) => {
    const { run, student } = res.locals;
    if (
      req.get("X-Campus-Version") ===
      [run.generation, student, run.revision].join("/")
    )
      return res.sendStatus(204);
    return sendState(res, run.state(student));
  });
  app.get("/api/slots", (_, res) =>
    res.json(res.locals.run.state(res.locals.student).slots),
  );
  app.get("/api/slots/:id", ({ params }, res) => {
    const { student, run } = res.locals;
    res.json(run.summary(student, run.slot(params.id)));
  });
  app.get("/api/slots/:id/:part", ({ params }, res) => {
    const { student, run } = res.locals;
    check(["menu", "trips"].includes(params.part), "Unknown view.");
    res.json(run.summary(student, run.slot(params.id))[params.part]);
  });
  app.get("/api/orders", (_, res) =>
    res.json(res.locals.run.state(res.locals.student).orders),
  );
  app.get("/api/quotes/:draft", ({ params }, res) =>
    res.json(res.locals.run.preview(res.locals.student, params.draft)),
  );
  app.put("/api/cart", ({ body }, res) => {
    const { run, student } = res.locals;
    run.edit(student, body.draft, body.version, body.cart);
    sendState(res, run.state(student));
  });
  app.post("/api/orders", ({ body }, res) => {
    const { run, student } = res.locals;
    const order = run.submit(student, body);
    sendState(res, { ...run.state(student), orderId: order.id });
  });
  app.post("/api/demo-order", ({ body }, res) => {
    const { run, student } = res.locals;
    run.demoOrder(body.slotId, body.pooledSubtotalPaise);
    sendState(res, run.state(student));
  });
  app.post("/api/confidence", ({ body }, res) => {
    const { run, student } = res.locals;
    run.setScenario(body.slotId, body.scenario);
    sendState(res, run.state(student));
  });
  app.post("/api/clock", ({ body }, res) => {
    const { run, student } = res.locals;
    run.advance(body.target);
    sendState(res, run.state(student));
  });
  app.post("/api/reset", (req, res) => {
    let assumptions: Assumptions | undefined;
    if (req.body.assumptions) {
      const {
        distanceKm,
        bagsPerRider,
        foodRate,
        payoutPaise,
        exceptionPaise,
      } = req.body.assumptions;
      check(
        Number.isFinite(distanceKm) &&
          distanceKm >= 0 &&
          Number.isSafeInteger(bagsPerRider) &&
          bagsPerRider > 0 &&
          Number.isFinite(foodRate) &&
          foodRate >= 0 &&
          foodRate <= 1 &&
          Number.isSafeInteger(payoutPaise) &&
          payoutPaise >= 0 &&
          Number.isSafeInteger(exceptionPaise) &&
          exceptionPaise >= 0,
        "Check the illustrative route and cost assumptions.",
      );
      assumptions = {
        distanceKm,
        bagsPerRider,
        foodRate,
        payoutPaise,
        exceptionPaise,
      };
    }
    const fresh = createRun(req.body.walkthrough === true, assumptions);
    Object.assign(res.locals.run, fresh);
    sendState(res, fresh.state("A"));
  });
  app.use("/api", ((err, req, res, next) => {
    res.status(err instanceof Problem ? 409 : 400).json({
      error: err instanceof Problem ? err.message : "Check your request.",
    });
  }) as express.ErrorRequestHandler);
  return app;
}
