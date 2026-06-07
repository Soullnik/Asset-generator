import { readFile } from "node:fs/promises";
import path from "node:path";
import { buildOpenAIEditImages } from "./openaiMask.js";

const DEFAULT_TIMEOUT_MS = 120000;
const OPENAI_DEFAULT_ENDPOINT = "https://api.openai.com/v1/images/edits";
const OPENAI_DEFAULT_MODEL = "gpt-image-1";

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

  if (providerConfig.type === "openai") {
    return createOpenAIProvider(providerConfig);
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
 * Returns a ready-to-use OpenAI Images adapter for mask-based asset generation.
 */
const createOpenAIProvider = (providerConfig) => ({
  generatePart: async (request) => {
    const apiKey = readEnv(providerConfig.apiKeyEnv);

    if (!apiKey) {
      throw new Error(`Missing ${providerConfig.apiKeyEnv} environment variable`);
    }

    const endpoint = readEnv(providerConfig.endpointEnv) || providerConfig.endpoint || OPENAI_DEFAULT_ENDPOINT;
    const model = readEnv(providerConfig.modelEnv) || providerConfig.model || OPENAI_DEFAULT_MODEL;
    const quality = readEnv(providerConfig.qualityEnv) || providerConfig.quality || "high";
    const size = readEnv(providerConfig.sizeEnv) || providerConfig.size || "auto";
    const { source, mask } = await buildOpenAIEditImages(request.maskPath);
    const form = new FormData();

    form.append("model", model);
    form.append("prompt", buildOpenAIPrompt(request));
    form.append("quality", quality);
    form.append("size", size);
    form.append("output_format", "png");
    form.append("background", "transparent");
    form.append("image", new Blob([source], { type: "image/png" }), `${request.bodyPart}-source.png`);
    form.append("mask", new Blob([mask], { type: "image/png" }), `${request.bodyPart}-mask.png`);

    const response = await postWithTimeout(endpoint, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`
      },
      body: form
    }, providerConfig.timeoutMs);

    if (!response.ok) {
      const message = await response.text();
      throw new Error(`OpenAI image request failed (${response.status}): ${message}`);
    }

    const payload = await response.json();
    const base64Image = findBase64Image(payload);

    if (!base64Image) {
      throw new Error("OpenAI response did not contain data[0].b64_json");
    }

    return {
      buffer: Buffer.from(base64Image, "base64"),
      contentType: "image/png",
      extension: "png"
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

    const response = await postWithTimeout(endpoint, {
      method: "POST",
      headers: buildHeaders(providerConfig),
      body: JSON.stringify(await buildRequestBody(request))
    }, providerConfig.timeoutMs);

    if (!response.ok) {
      const message = await response.text();
      throw new Error(`Provider request failed (${response.status}): ${message}`);
    }

    return await parseProviderResponse(response);
  }
});

/**
 * Runs fetch with an abort timeout.
 */
const postWithTimeout = async (endpoint, options, timeoutMs = DEFAULT_TIMEOUT_MS) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(endpoint, {
      ...options,
      signal: controller.signal
    });
  } finally {
    clearTimeout(timeout);
  }
};

/**
 * Adds strict production constraints around the slot prompt.
 */
const buildOpenAIPrompt = ({ prompt }) => {
  return [
    prompt,
    "Production requirements:",
    "- Generate only the equipment overlay, not the body part.",
    "- Keep everything outside the editable body-part silhouette fully transparent.",
    "- Preserve the supplied canvas, framing, and pivot alignment.",
    "- Use clean game-ready 2D asset rendering with transparent PNG output.",
    "- Avoid text, watermarks, backgrounds, shadows outside the item, or extra props."
  ].join("\n");
};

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
 * Reads an environment variable only when configured.
 */
const readEnv = (envName) => {
  return envName ? process.env[envName] : "";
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
