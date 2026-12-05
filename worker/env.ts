/** Bindings, vars and secrets the Worker receives (see wrangler.jsonc). */
export type Env = {
  DB: D1Database;
  ASSETS: Fetcher;
  COMMENT_LIMITER: RateLimit;
  NOTIFY: SendEmail;
  ACCESS_TEAM: string;
  ACCESS_AUD: string;
  TURNSTILE_SECRET: string;
  NOTIFY_FROM?: string;
  NOTIFY_TO?: string;
  /** "true" makes every localhost request an admin, for `wrangler dev` (Access can't run locally) */
  DEV_ADMIN?: string;
};

export type AppEnv = { Bindings: Env; Variables: { admin: boolean } };
