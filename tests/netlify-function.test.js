import test from "node:test";
import assert from "node:assert/strict";
import generate from "../netlify/functions/generate.mjs";

function setEnvironment(values) {
  const previous = Object.fromEntries(
    Object.keys(values).map((key) => [key, process.env[key]])
  );
  Object.entries(values).forEach(([key, value]) => {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  });
  return () => Object.entries(previous).forEach(([key, value]) => {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  });
}

function makeRequest(body, headers = {}) {
  return new Request("http://localhost:8888/api/generate", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "http://localhost:8888",
      ...headers
    },
    body
  });
}

const requestBody = JSON.stringify({
  contents: [{ parts: [{ text: "Suggest a quotation." }] }],
  generationConfig: { maxOutputTokens: 99999 }
});

test("rejects requests from origins that are not configured", async () => {
  const restore = setEnvironment({
    ALLOWED_ORIGINS: "https://quoteme.example",
    GEMINI_API_KEY: "test-key",
    URL: ""
  });
  try {
    const response = await generate(makeRequest(requestBody));
    assert.equal(response.status, 403);
  } finally {
    restore();
  }
});

test("rejects oversized payloads before forwarding to Gemini", async () => {
  const restore = setEnvironment({
    ALLOWED_ORIGINS: "http://localhost:8888",
    GEMINI_API_KEY: "test-key",
    URL: ""
  });
  try {
    const oversized = `${requestBody}${" ".repeat(5001)}`;
    const response = await generate(makeRequest(oversized));
    assert.equal(response.status, 413);
  } finally {
    restore();
  }
});

test("keeps the Gemini key server-side and caps output tokens", async () => {
  const restore = setEnvironment({
    ALLOWED_ORIGINS: "http://localhost:8888",
    GEMINI_API_KEY: "server-test-key",
    URL: ""
  });
  const originalFetch = globalThis.fetch;
  let upstreamUrl = "";
  let upstreamOptions;
  globalThis.fetch = async (url, options) => {
    upstreamUrl = url;
    upstreamOptions = options;
    return new Response(JSON.stringify({ candidates: [] }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };
  try {
    const response = await generate(makeRequest(requestBody));
    const forwarded = JSON.parse(upstreamOptions.body);
    assert.equal(response.status, 200);
    assert.match(upstreamUrl, /gemini-3\.5-flash-lite:generateContent$/);
    assert.equal(upstreamOptions.headers["x-goog-api-key"], "server-test-key");
    assert.equal(forwarded.generationConfig.maxOutputTokens, 2048);
    assert.equal((await response.json()).candidates.length, 0);
  } finally {
    globalThis.fetch = originalFetch;
    restore();
  }
});

test("returns a JSON diagnostic when Gemini sends an empty error body", async () => {
  const restore = setEnvironment({
    ALLOWED_ORIGINS: "http://localhost:8888",
    GEMINI_API_KEY: "server-test-key",
    URL: ""
  });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(null, { status: 400 });
  try {
    const response = await generate(makeRequest(requestBody));
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), {
      error: "Gemini returned an empty error response",
      upstreamStatus: 400
    });
  } finally {
    globalThis.fetch = originalFetch;
    restore();
  }
});

test("maps missing server keys to an explicit configuration error", async () => {
  const restore = setEnvironment({
    ALLOWED_ORIGINS: "http://localhost:8888",
    GEMINI_API_KEY: undefined,
    URL: ""
  });
  try {
    const response = await generate(makeRequest(requestBody));
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), { error: "Server key not configured" });
  } finally {
    restore();
  }
});
