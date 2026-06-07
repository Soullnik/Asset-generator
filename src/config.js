import { access, readFile } from "node:fs/promises";
import path from "node:path";

const CONFIG_FILE = "asset-generator.config.json";
const PROJECT_ROOT = process.cwd();

/**
 * Resolves a project-relative path from the repository root.
 */
export const resolveProjectPath = (...segments) => path.resolve(PROJECT_ROOT, ...segments);

/**
 * Checks whether a file exists without throwing to callers.
 */
export const fileExists = async (filePath) => {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
};

/**
 * Loads and parses the asset generator configuration.
 */
export const loadConfig = async () => {
  const configPath = resolveProjectPath(CONFIG_FILE);
  const rawConfig = await readFile(configPath, "utf8");
  return JSON.parse(rawConfig);
};

/**
 * Resolves the configured mask path for a body part.
 */
export const getMaskPath = (config, bodyPart) => {
  return resolveProjectPath(config.paths.maskDir, `${bodyPart}.png`);
};

/**
 * Resolves the output directory for a generated item.
 */
export const getItemOutputDir = (config, itemId) => {
  return resolveProjectPath(config.paths.outputDir, itemId);
};
