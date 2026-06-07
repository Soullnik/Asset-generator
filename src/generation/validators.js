import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileExists, getItemOutputDir, getMaskPath } from "../config.js";

/**
 * Validates project masks and config shape before generation.
 */
export const validateProject = async (config) => {
  const errors = [];
  const warnings = [];

  for (const bodyPart of config.bodyParts) {
    const maskPath = getMaskPath(config, bodyPart);

    if (!(await fileExists(maskPath))) {
      warnings.push(`Missing mask for ${bodyPart}: ${path.relative(process.cwd(), maskPath)}`);
    }
  }

  for (const [slotId, slot] of Object.entries(config.slots)) {
    for (const bodyPart of slot.parts) {
      if (!config.bodyParts.includes(bodyPart)) {
        errors.push(`Slot ${slotId} references unknown body part: ${bodyPart}`);
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings
  };
};

/**
 * Validates that a generated item contains all required output files.
 */
export const validateGeneratedItem = async (config, itemId) => {
  const errors = [];
  const warnings = [];
  const itemDir = getItemOutputDir(config, itemId);
  const manifestPath = path.join(itemDir, "manifest.json");

  if (!(await fileExists(manifestPath))) {
    return {
      ok: false,
      errors: [`Missing manifest: ${path.relative(process.cwd(), manifestPath)}`],
      warnings
    };
  }

  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  const files = await readdir(itemDir);

  for (const part of manifest.parts) {
    if (!files.includes(part.fileName)) {
      errors.push(`Missing generated file for ${part.bodyPart}: ${part.fileName}`);
    }
  }

  if (!config.slots[manifest.slotId]) {
    warnings.push(`Manifest references slot not present in config: ${manifest.slotId}`);
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    manifest
  };
};
