import { Hono } from "hono";
import { detectAdmin } from "./auth";
import type { AppEnv } from "./env";
import { comments } from "./routes/comments";

/** Runs only for /api/* (see run_worker_first in wrangler.jsonc); everything else is static assets. */
export const app = new Hono<AppEnv>().basePath("/api");

app.use(detectAdmin);
app.route("/comments", comments);
app.notFound((c) => c.json({ error: "Not found." }, 404));
app.onError((error, c) => {
  console.error(error);
  return c.json({ error: "Something went wrong. Please try again later." }, 500);
});

export default app;
