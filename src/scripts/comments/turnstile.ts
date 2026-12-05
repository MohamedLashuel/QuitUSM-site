/** Loads Cloudflare Turnstile on demand (only once), for rendering widgets explicitly. */

export type Turnstile = {
  render(container: HTMLElement, options: { sitekey: string }): string;
  getResponse(widgetId: string): string | undefined;
  reset(widgetId: string): void;
};

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

let loading: Promise<Turnstile> | null = null;

const injectScript = (): Promise<Turnstile> =>
  new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    script.addEventListener("load", () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("Turnstile missing"))));
    script.addEventListener("error", () => reject(new Error("Turnstile failed to load")));
    document.head.append(script);
  });

export const loadTurnstile = (): Promise<Turnstile> => {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= injectScript().catch((error) => {
    loading = null; // let a later form try again
    throw error;
  });
  return loading;
};
