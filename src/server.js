import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileExists, loadConfig, resolveProjectPath } from "./config.js";
import { loadEnv } from "./env.js";
import { generateItem } from "./generation/generateItem.js";
import { validateGeneratedItem, validateProject } from "./generation/validators.js";

const PORT = Number(process.env.PORT ?? 5173);
const PUBLIC_DIR = resolveProjectPath("public");
const GENERATED_DIR = resolveProjectPath("generated");

/**
 * Starts the local asset generation web app.
 */
const main = async () => {
  await loadEnv();

  const server = createServer(handleRequest);

  server.listen(PORT, () => {
    console.log(`Asset generator running at http://localhost:${PORT}`);
  });
};

/**
 * Routes API and static asset requests.
 */
const handleRequest = async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host}`);

    if (request.method === "GET" && url.pathname === "/api/config") {
      return await sendJson(response, await loadConfig());
    }

    if (request.method === "POST" && url.pathname === "/api/generate") {
      return await handleGenerate(request, response);
    }

    if (request.method === "POST" && url.pathname === "/api/validate") {
      return await handleValidate(request, response);
    }

    if (request.method === "GET" && url.pathname.startsWith("/generated/")) {
      return await serveStatic(response, GENERATED_DIR, url.pathname.replace("/generated/", ""));
    }

    if (request.method === "GET") {
      const staticPath = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
      return await serveStatic(response, PUBLIC_DIR, staticPath);
    }

    return sendJson(response, { error: "Not found" }, 404);
  } catch (error) {
    return sendJson(response, { error: error.message }, 500);
  }
};

/**
 * Runs one generation request from the web UI.
 */
const handleGenerate = async (request, response) => {
  const config = await loadConfig();
  const body = await readJsonBody(request);
  const result = await generateItem(config, {
    itemId: body.itemId,
    slotId: body.slotId,
    providerId: body.providerId,
    itemPrompt: body.itemPrompt,
    styleNotes: body.styleNotes
  });

  return sendJson(response, {
    ...result.manifest,
    parts: result.manifest.parts.map((part) => ({
      ...part,
      url: `/generated/items/${result.manifest.itemId}/${part.fileName}`
    }))
  });
};

/**
 * Runs project and optional item validation from the web UI.
 */
const handleValidate = async (request, response) => {
  const config = await loadConfig();
  const body = await readJsonBody(request);
  const project = await validateProject(config);
  const item = body.itemId ? await validateGeneratedItem(config, body.itemId) : null;

  return sendJson(response, { project, item });
};

/**
 * Reads and parses a JSON request body.
 */
const readJsonBody = async (request) => {
  const chunks = [];

  for await (const chunk of request) {
    chunks.push(chunk);
  }

  if (!chunks.length) return {};

  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
};

/**
 * Serves a file inside an allowed static directory.
 */
const serveStatic = async (response, rootDir, requestedPath) => {
  const filePath = path.resolve(rootDir, requestedPath);

  if (!isInside(rootDir, filePath) || !(await fileExists(filePath))) {
    return sendJson(response, { error: "Not found" }, 404);
  }

  response.writeHead(200, {
    "content-type": contentTypeFor(filePath)
  });
  response.end(await readFile(filePath));
};

/**
 * Checks that a requested file stays inside its static root.
 */
const isInside = (rootDir, filePath) => {
  const relativePath = path.relative(rootDir, filePath);
  return relativePath === "" || (!relativePath.startsWith("..") && !path.isAbsolute(relativePath));
};

/**
 * Sends a JSON response.
 */
const sendJson = async (response, payload, statusCode = 200) => {
  response.writeHead(statusCode, {
    "content-type": "application/json"
  });
  response.end(`${JSON.stringify(payload, null, 2)}\n`);
};

/**
 * Returns a basic content type for known static file extensions.
 */
const contentTypeFor = (filePath) => {
  const extension = path.extname(filePath);

  if (extension === ".css") return "text/css";
  if (extension === ".js") return "text/javascript";
  if (extension === ".svg") return "image/svg+xml";
  if (extension === ".png") return "image/png";
  if (extension === ".jpg" || extension === ".jpeg") return "image/jpeg";
  if (extension === ".webp") return "image/webp";
  return "text/html";
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
