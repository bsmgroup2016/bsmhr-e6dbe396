export function isModuleLoadError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading chunk .* failed/i.test(message);
}

/** Retry only an unavailable same-origin built module, never a business request. */
export async function loadClientModule<T>(load: () => Promise<T>, retry: (url: string) => Promise<T>, origin: string): Promise<T> {
  try { return await load(); }
  catch (error) {
    if (!isModuleLoadError(error)) throw error;
    const message = error instanceof Error ? error.message : String(error);
    const match = message.match(/https?:\/\/[^\s"'<>]+/);
    if (!match?.[0]) throw error;
    const url = new URL(match[0]);
    if (url.origin !== origin || !url.pathname.startsWith("/assets/") || !url.pathname.endsWith(".js")) throw error;
    url.searchParams.set("module-retry", "1");
    return retry(url.href);
  }
}