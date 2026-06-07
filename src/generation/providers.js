import { readFile } from "node:fs/promises";
import path from "node:path";

const DEFAULT_TIMEOUT_MS = 120000;

/**
 * Creates a provider adapter from the configured provider type.
 */
export const createProvider = (providerConfig) => {
  if (providerConfig.type === "mock") {
    return createMockProvider();
  }

  if (providerConfig.type === "http") {
    return createHttpProvider(providerConfig);
  }

  throw new Error(`Unsupported provider type: ${providerConfig.type}`);
};

/**
 * Returns a safe placeholder generator for testing the pipeline without API keys.
 */
const createMockProvider = () => ({
  generatePart: async ({ bodyPart, itemId, slotId }) => {
    const svg = [
      '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">',
      '<rect width="512" height="512" fill="none"/>',
      '<path d="M96 144 C160 96 352 96 416 144 L400 368 C320 416 192 416 112 368 Z" fill="#334155" fill-opacity="0.9"/>',
      '<path d="M112 176 C184 132 328 132 400 176" fill="none" stroke="#f8fafc" stroke-width="12" stroke-linecap="round"/>',
      `<text x="256" y="252" dominant-baseline="middle" text-anchor="middle" font-family="Arial" font-size="28" fill="#f8fafc">${escapeSvg(itemId)}</text>`,
      `<text x="256" y="292" dominant-baseline="middle" text-anchor="middle" font-family="Arial" font-size="24" fill="#cbd5e1">${escapeSvg(slotId)} / ${escapeSvg(bodyPart)}</text>`,
      "</svg>"
    ].join("");

    return {
      buffer: Buffer.from(svg),
      contentType: "image/svg+xml",
      extension: "svg"
    };
  }
});

/**
 * Returns a generic HTTP image-generation adapter.
 */
const createHttpProvider = (providerConfig) => ({
  generatePart: async (request) => {
    const endpoint = process.env[providerConfig.endpointEnv];

    if (!endpoint) {
      throw new Error(`Missing ${providerConfig.endpointEnv} environment variable`);
    }

    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      providerConfig.timeoutMs ?? DEFAULT_TIMEOUT_MS
    );

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: buildHeaders(providerConfig),
        body: JSON.stringify(await buildRequestBody(request)),
        signal: controller.signal
      });

      if (!response.ok) {
        const message = await response.text();
        throw new Error(`Provider request failed (${response.status}): ${message}`);
      }

      return await parseProviderResponse(response);
    } finally {
      clearTimeout(timeout);
    }
  }
});

/**
 * Builds authorization and JSON headers for HTTP providers.
 */
const buildHeaders = (providerConfig) => {
  const headers = {
    "content-type": "application/json"
  };
  const apiKey = providerConfig.apiKeyEnv ? process.env[providerConfig.apiKeyEnv] : "";

  if (apiKey) {
    headers.authorization = `Bearer ${apiKey}`;
  }

  return headers;
};

/**
 * Builds the provider request body including mask data when available.
 */
const buildRequestBody = async ({ maskPath, ...request }) => {
  const mask = await readMask(maskPath);

  return {
    ...request,
    mask
  };
};

/**
 * Reads a PNG mask and encodes it for provider APIs.
 */
const readMask = async (maskPath) => {
  const buffer = await readFile(maskPath);

  return {
    fileName: path.basename(maskPath),
    contentType: "image/png",
    base64: buffer.toString("base64")
  };
};

/**
 * Parses image binaries, base64 JSON fields, or image URLs from provider responses.
 */
const parseProviderResponse = async (response) => {
  const contentType = response.headers.get("content-type") ?? "";

  if (contentType.startsWith("image/")) {
    return {
      buffer: Buffer.from(await response.arrayBuffer()),
      contentType,
      extension: extensionFromContentType(contentType)
    };
  }

  const payload = await response.json();
  const base64Image = findBase64Image(payload);

  if (base64Image) {
    return {
      buffer: Buffer.from(base64Image, "base64"),
      contentType: "image/png",
      extension: "png"
    };
  }

  const imageUrl = findImageUrl(payload);

  if (imageUrl) {
    return await downloadImage(imageUrl);
  }

  throw new Error("Provider response did not contain an image");
};

/**
 * Finds common base64 image fields across popular image APIs.
 */
const findBase64Image = (payload) => {
  return (
    payload.imageBase64 ??
    payload.image_base64 ??
    payload.b64_json ??
    payload.data?.[0]?.b64_json ??
    payload.images?.[0]?.base64
  );
};

/**
 * Finds common image URL fields across popular image APIs.
 */
const findImageUrl = (payload) => {
  const output = Array.isArray(payload.output) ? payload.output[0] : payload.output;

  return (
    payload.imageUrl ??
    payload.image_url ??
    payload.url ??
    payload.data?.[0]?.url ??
    output
  );
};

/**
 * Downloads generated image data from a URL returned by a provider.
 */
const downloadImage = async (imageUrl) => {
  const response = await fetch(imageUrl);

  if (!response.ok) {
    throw new Error(`Failed to download provider image (${response.status})`);
  }

  const contentType = response.headers.get("content-type") ?? "image/png";

  return {
    buffer: Buffer.from(await response.arrayBuffer()),
    contentType,
    extension: extensionFromContentType(contentType)
  };
};

/**
 * Maps an image content type to a file extension.
 */
const extensionFromContentType = (contentType) => {
  if (contentType.includes("jpeg")) return "jpg";
  if (contentType.includes("svg")) return "svg";
  if (contentType.includes("webp")) return "webp";
  return "png";
};

/**
 * Escapes user-controlled text for SVG placeholders.
 */
const escapeSvg = (value) => {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
};
