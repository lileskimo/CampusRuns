import express from "express";
import { existsSync, readFileSync } from "node:fs";
import type { Catalogue } from "../shared/types";
import { api } from "./api";
import { localPhoto } from "./catalogue";

export function readOffline(root: string): Catalogue {
  const data: Catalogue = JSON.parse(
    readFileSync(root + "/offline.json", "utf8"),
  );
  const images = root + "/menu-images";
  if (
    data.restaurants.length < 2 ||
    !existsSync(images + "/swiggy-square.jpg") ||
    data.restaurants.some(
      (r) =>
        !r.imported ||
        data.items.filter((i) => i.restaurantId === r.id).length < 3,
    ) ||
    data.items.some((i) => !localPhoto(i.photo, images))
  )
    throw Error("Incomplete offline catalogue");
  return data;
}

export function serveOffline(root: string) {
  const data = readOffline(root);
  const app = api(data, undefined, root + "/menu-images");
  app.get("/healthz", (_, res) => res.sendStatus(200));
  app.use(express.static("dist"));
  const port = Number(process.env.PORT || 5173);
  app.listen(
    port,
    process.env.RENDER === "true" ? "0.0.0.0" : "127.0.0.1",
    () =>
      console.log(
        "Offline Campus Runs listening on",
        port,
        data.restaurants.length,
        "restaurants,",
        data.items.length,
        "dishes",
      ),
  );
}
