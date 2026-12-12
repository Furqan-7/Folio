import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { API_URL } from "./config";

// The web preview (expo start --web) has no secure store; it keeps the token in localStorage.
const vault =
  Platform.OS === "web"
    ? {
        getItemAsync: async (k: string) => globalThis.localStorage?.getItem(k) ?? null,
        setItemAsync: async (k: string, v: string) => globalThis.localStorage?.setItem(k, v),
        deleteItemAsync: async (k: string) => globalThis.localStorage?.removeItem(k),
      }
    : SecureStore;

const TOKEN_KEY = "folio.session";
let token: string | null = null;
let loaded = false;

export async function loadToken() {
  if (!loaded) {
    token = await vault.getItemAsync(TOKEN_KEY).catch(() => null);
    loaded = true;
  }
  return token;
}

export async function setToken(next: string | null) {
  token = next;
  loaded = true;
  if (next) await vault.setItemAsync(TOKEN_KEY, next);
  else await vault.deleteItemAsync(TOKEN_KEY).catch(() => undefined);
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

/** Calls the Folio API with the session token. Throws ApiError with the API's own message. */
export async function api<T>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  await loadToken();
  const method = init.method ?? (init.body === undefined ? "GET" : "POST");
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      signal: init.signal,
      headers: {
        accept: "application/json",
        "x-folio-client": "mobile",
        ...(init.body !== undefined ? { "content-type": "application/json" } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError("You're offline, or Folio can't be reached. Check your connection.", 0);
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string; fields?: Record<string, string> };
  if (!res.ok) throw new ApiError(data.error ?? "Something went wrong. Try again.", res.status, data.fields);
  return data as T;
}
