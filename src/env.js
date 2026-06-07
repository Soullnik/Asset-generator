import { readFile } from "node:fs/promises";
import { fileExists, resolveProjectPath } from "./config.js";

/**
 * Loads local .env variables without overriding the shell environment.
 */
export const loadEnv = async () => {
  const envPath = resolveProjectPath(".env");

  if (!(await fileExists(envPath))) return;

  const lines = (await readFile(envPath, "utf8")).split(/\r?\n/);

  for (const line of lines) {
    const trimmedLine = line.trim();

    if (!trimmedLine || trimmedLine.startsWith("#")) continue;

    const separatorIndex = trimmedLine.indexOf("=");

    if (separatorIndex === -1) continue;

    const key = trimmedLine.slice(0, separatorIndex).trim();
    const value = stripQuotes(trimmedLine.slice(separatorIndex + 1).trim());

    if (!key || process.env[key] !== undefined) continue;

    process.env[key] = value;
  }
};

/**
 * Removes matching single or double quotes from env values.
 */
const stripQuotes = (value) => {
  const first = value[0];
  const last = value[value.length - 1];

  if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
    return value.slice(1, -1);
  }

  return value;
};
