import type { Context, MiddlewareHandler } from "hono";
import { getCookie } from "hono/cookie";
import { createRemoteJWKSet, jwtVerify } from "jose";
import type { AppEnv, Env } from "./env";

const teamDomain = (team: string): string => `https://${team}.cloudflareaccess.com`;

// One key set per team, cached across requests (jose refreshes it when the keys rotate)
const keySets = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

const keySet = (team: string) => {
  if (!keySets.has(team)) keySets.set(team, createRemoteJWKSet(new URL(`${teamDomain(team)}/cdn-cgi/access/certs`)));
  return keySets.get(team)!;
};

/** Verifies a Cloudflare Access JWT's signature, issuer, audience and expiry. */
export const verifyAccessToken = async (env: Env, token: string): Promise<boolean> => {
  try {
    await jwtVerify(token, keySet(env.ACCESS_TEAM), { issuer: teamDomain(env.ACCESS_TEAM), audience: env.ACCESS_AUD });
    return true;
  } catch {
    return false;
  }
};

const isLocalDevAdmin = (c: Context<AppEnv>): boolean =>
  c.env.DEV_ADMIN === "true" && ["localhost", "127.0.0.1"].includes(new URL(c.req.url).hostname);

/** The Access JWT: the header Access adds on protected paths, or the cookie it sets at login. */
const accessToken = (c: Context<AppEnv>): string | undefined =>
  c.req.header("Cf-Access-Jwt-Assertion") ?? getCookie(c, "CF_Authorization");

const isAdmin = async (c: Context<AppEnv>): Promise<boolean> => {
  if (isLocalDevAdmin(c)) return true;
  const token = accessToken(c);
  return token ? verifyAccessToken(c.env, token) : false;
};

/** Sets the `admin` variable for every request. */
export const detectAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.set("admin", await isAdmin(c));
  await next();
};

/** Rejects requests from anyone who isn't an admin. */
export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!c.get("admin")) return c.json({ error: "Not authorized." }, 403);
  await next();
};

/** Rejects state-changing requests sent from other sites (CSRF): browsers always send Origin on POST. */
export const sameOrigin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.req.method !== "GET" && c.req.header("Origin") !== new URL(c.req.url).origin) {
    return c.json({ error: "Cross-origin request rejected." }, 403);
  }
  await next();
};
