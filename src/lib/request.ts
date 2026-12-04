import { accessToken, careApiUrl } from "@/lib/runtime";

type QueryValue = string | number | boolean | null | undefined;
export type QueryParams = Record<string, QueryValue | QueryValue[]>;

export interface Paginated<T> {
  count: number;
  results: T[];
}

export class HttpError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, body: unknown) {
    super(`Request failed with status ${status}`);
    this.name = "HttpError";
    this.status = status;
    this.body = body;
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  query?: QueryParams;
  body?: unknown;
  signal?: AbortSignal;
}

/** Builds `/a/{b}/c` style paths with each segment URI-encoded. */
export function path(
  strings: TemplateStringsArray,
  ...params: (string | number)[]
): string {
  return strings.reduce(
    (acc, part, i) =>
      acc + part + (i < params.length ? encodeURIComponent(params[i]) : ""),
    "",
  );
}

export function buildUrl(pathname: string, query?: QueryParams): string {
  const url = new URL(pathname, careApiUrl());
  for (const [key, value] of Object.entries(query ?? {})) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item !== undefined && item !== null) {
        url.searchParams.append(key, String(item));
      }
    }
  }
  return url.toString();
}

async function readBody(response: Response): Promise<unknown> {
  if (response.status === 204) return null;
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** Calls the CARE API as the signed-in user. */
export async function request<T>(
  pathname: string,
  { method = "GET", query, body, signal }: RequestOptions = {},
): Promise<T> {
  const headers = new Headers({ Accept: "application/json" });
  const token = accessToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (body !== undefined) headers.set("Content-Type", "application/json");

  const response = await fetch(buildUrl(pathname, query), {
    method,
    headers,
    signal,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await readBody(response);
  if (!response.ok) throw new HttpError(response.status, data);
  return data as T;
}
