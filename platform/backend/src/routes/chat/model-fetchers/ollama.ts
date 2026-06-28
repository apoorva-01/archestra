import config from "@/config";
import { makeBearerFetcher, mapKeylessModel } from "./bearer-fetcher";
import type { ModelInfo } from "./types";

const fetchOllamaModelsRaw = makeBearerFetcher<{
  id: string;
  created?: number;
}>({
  provider: "ollama",
  configKey: "ollama",
  errorLabel: "Ollama models",
  placeholderToken: true,
  mapModel: mapKeylessModel,
});

export async function fetchOllamaModels(
  apiKey: string,
  baseUrlOverride?: string | null,
  extraHeaders?: Record<string, string> | null,
): Promise<ModelInfo[]> {
  try {
    return await fetchOllamaModelsRaw(apiKey, baseUrlOverride, extraHeaders);
  } catch (error) {
    // When Archestra runs in Docker, a localhost Ollama URL points at the container,
    // not the host, so the connection is refused. Point the user at host.docker.internal.
    const baseUrl = baseUrlOverride || config.llm.ollama.baseUrl;
    if (isConnectionError(error) && isLocalhostUrl(baseUrl)) {
      throw new Error(
        `Could not connect to Ollama at ${baseUrl}. If Archestra is running in Docker, ` +
          "localhost refers to the container itself — set the Ollama base URL to " +
          "http://host.docker.internal:11434 to reach Ollama running on your host.",
        { cause: error },
      );
    }
    throw error;
  }
}

const CONNECTION_ERROR_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEDOUT",
  "ENOTFOUND",
  "EAI_AGAIN",
  "EHOSTUNREACH",
]);

const LOCALHOST_HOSTNAMES = new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "::1",
]);

// fetch() rejects with a TypeError whose `cause` (or aggregated `errors`) carries the
// underlying system error code; HTTP-status failures have no code, so they are ignored.
function isConnectionError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  const code = (error as { code?: string }).code;
  if (code && CONNECTION_ERROR_CODES.has(code)) {
    return true;
  }
  const aggregated = (error as { errors?: unknown[] }).errors;
  if (Array.isArray(aggregated) && aggregated.some(isConnectionError)) {
    return true;
  }
  return isConnectionError((error as { cause?: unknown }).cause);
}

function isLocalhostUrl(rawUrl: string): boolean {
  try {
    return LOCALHOST_HOSTNAMES.has(
      new URL(rawUrl).hostname.replace(/^\[|\]$/g, ""),
    );
  } catch {
    return false;
  }
}
