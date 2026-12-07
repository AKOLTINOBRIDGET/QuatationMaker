const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const ENDPOINT =
  `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
const MAX_REQUEST_CHARS = 5000;
const MAX_OUTPUT_TOKENS = 2048;
const UPSTREAM_TIMEOUT_MS = 14000;

function jsonResponse(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
  });
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function allowedOrigins() {
  const configured = (process.env.ALLOWED_ORIGINS || "").split(",");
  return [...configured, process.env.URL || ""]
    .map((value) => {
      try {
        return new URL(value.trim()).origin;
      } catch {
        return "";
      }
    })
    .filter(Boolean);
}

function hasAllowedOrigin(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return false;
  try {
    return allowedOrigins().includes(new URL(origin).origin);
  } catch {
    return false;
  }
}

function isValidPayload(body) {
  const content = body?.contents?.[0];
  return Array.isArray(body?.contents) && body.contents.length === 1 &&
    Array.isArray(content?.parts) && content.parts.length === 1 &&
    typeof content.parts[0]?.text === "string" && content.parts[0].text.trim() &&
    (body.generationConfig === undefined || isObject(body.generationConfig));
}

async function readPayload(request) {
  const text = await request.text();
  if (text.length > MAX_REQUEST_CHARS) return { error: "Request too large", status: 413 };
  try {
    return { body: JSON.parse(text) };
  } catch {
    return { error: "Invalid JSON", status: 400 };
  }
}

async function callGemini(body, apiKey) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  const generationConfig = isObject(body.generationConfig) ? body.generationConfig : {};
  try {
    return await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: body.contents,
        generationConfig: { ...generationConfig, maxOutputTokens: MAX_OUTPUT_TOKENS }
      }),
      signal: controller.signal
    });
  } finally {
    clearTimeout(timeout);
  }
}

export default async function generate(request) {
  if (request.method !== "POST") {
    return new Response("Method not allowed", {
      status: 405,
      headers: { Allow: "POST" }
    });
  }
  if (!hasAllowedOrigin(request)) return jsonResponse({ error: "Origin not allowed" }, 403);
  const contentType = request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    return jsonResponse({ error: "Expected application/json" }, 415);
  }
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return jsonResponse({ error: "Server key not configured" }, 500);
  const parsed = await readPayload(request);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
  if (!isObject(parsed.body) || !isValidPayload(parsed.body)) {
    return jsonResponse({ error: "Invalid request" }, 400);
  }

  try {
    const upstream = await callGemini(parsed.body, apiKey);
    const responseBody = await upstream.text();
    if (!upstream.ok && !responseBody.trim()) {
      return jsonResponse({
        error: "Gemini returned an empty error response",
        upstreamStatus: upstream.status
      }, upstream.status);
    }
    return new Response(responseBody, {
      status: upstream.status,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
    });
  } catch (error) {
    const isTimeout = error.name === "AbortError";
    return jsonResponse(
      { error: isTimeout ? "Gemini request timed out" : "Gemini request failed" },
      isTimeout ? 504 : 502
    );
  }
}

export const config = { path: "/api/generate" };
