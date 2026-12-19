import express from "express";
import { randomUUID } from "node:crypto";
import { Run, Problem, check } from "./run";
import { catalogue } from "./catalogue";

export function api(data = catalogue(), createRun = () => new Run(data)) {
  const app = express();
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
    res.locals.run = run;
    res.locals.student = run.student(req.query.student);
    if (req.method !== "GET")
      check(
        req.body?.generation === run.generation,
        "Demo reset. Please review your cart.",
      );
    next();
  });
  app.get("/api/state", (_, res) =>
    res.json(res.locals.run.state(res.locals.student)),
  );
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
    res.json(run.state(student));
  });
  app.post("/api/orders", ({ body }, res) => {
    const { run, student } = res.locals;
    const order = run.submit(student, body);
    res.json({ ...run.state(student), orderId: order.id });
  });
  app.post("/api/demo-order", ({ body }, res) => {
    const { run, student } = res.locals;
    run.demoOrder(body.slotId, body.count);
    res.json(run.state(student));
  });
  app.post("/api/clock", ({ body }, res) => {
    const { run, student } = res.locals;
    run.advance(body.target);
    res.json(run.state(student));
  });
  app.post("/api/reset", (_, res) => {
    const fresh = createRun();
    Object.assign(res.locals.run, fresh);
    res.json(fresh.state("A"));
  });
  app.use("/api", ((err, req, res, next) => {
    res.status(err instanceof Problem ? 409 : 400).json({
      error: err instanceof Problem ? err.message : "Check your request.",
    });
  }) as express.ErrorRequestHandler);
  return app;
}
