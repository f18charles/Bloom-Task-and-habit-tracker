const WELCOME_COOKIE_NAME = "bloom_has_viewed_welcome";
const WELCOME_STORAGE_KEY = "bloom-has-viewed-welcome";
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

export function hasViewedWelcome(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const cookieMatch = document.cookie
      .split(";")
      .some((part) => part.trim().startsWith(`${WELCOME_COOKIE_NAME}=1`));
    if (cookieMatch) return true;
  } catch {
    // Ignore cookie access errors
  }
  try {
    return localStorage.getItem(WELCOME_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function markWelcomeViewed(): void {
  if (typeof window === "undefined") return;
  try {
    const isHttps = window.location.protocol === "https:";
    const sameSiteAttr = isHttps ? "SameSite=None; Secure" : "SameSite=Lax";
    document.cookie = `${WELCOME_COOKIE_NAME}=1; path=/; max-age=${ONE_YEAR_SECONDS}; ${sameSiteAttr}`;
  } catch {
    // Ignore cookie write errors
  }
  try {
    localStorage.setItem(WELCOME_STORAGE_KEY, "1");
  } catch {
    // Ignore storage write errors
  }
}
