import type { Env } from "./env";

/** The element the article layout renders only on pages with comments enabled. */
const COMMENTS_MARKER = 'id="comments"';

/** Whether the built site has a page at this path with comments enabled. */
export const articleAcceptsComments = async (env: Env, origin: string, article: string): Promise<boolean> => {
  const response = await env.ASSETS.fetch(new Request(new URL(article, origin)));
  return response.ok && (await response.text()).includes(COMMENTS_MARKER);
};
