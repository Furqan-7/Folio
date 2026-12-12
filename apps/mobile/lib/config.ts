import Constants from "expo-constants";

const extra = (Constants.expoConfig?.extra ?? {}) as { apiUrl?: string; webUrl?: string; eas?: { projectId?: string } };

export const API_URL = (extra.apiUrl ?? "http://localhost:4000").replace(/\/+$/, "");
export const WEB_URL = (extra.webUrl ?? "http://localhost:3000").replace(/\/+$/, "");
export const EAS_PROJECT_ID = extra.eas?.projectId ?? null;

/**
 * File URLs come from the API as the web sees them. In development they point at the web server on
 * localhost, which a phone can't reach, so they go to the API's own file route instead.
 */
export function fileUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = url.match(/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\/api\/files\/(.+)$/);
  return m ? `${API_URL}/files/${m[1]}` : url;
}
