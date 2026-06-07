import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { getItemOutputDir, getMaskPath } from "../config.js";
import { buildPartPrompt } from "./prompt.js";
import { createProvider } from "./providers.js";

/**
 * Generates all configured body part overlays for one item.
 */
export const generateItem = async (config, options) => {
  const {
    itemId,
    slotId,
    providerId = "mock",
    itemPrompt = "",
    styleNotes = ""
  } = options;
  const slotConfig = config.slots[slotId];
  const providerConfig = config.providers[providerId];

  if (!itemId) {
    throw new Error("Missing itemId");
  }

  if (!slotConfig) {
    throw new Error(`Unknown slot: ${slotId}`);
  }

  if (!providerConfig) {
    throw new Error(`Unknown provider: ${providerId}`);
  }

  const outputDir = getItemOutputDir(config, itemId);
  const provider = createProvider(providerConfig);
  const parts = [];

  await mkdir(outputDir, { recursive: true });

  for (const bodyPart of slotConfig.parts) {
    const prompt = buildPartPrompt({
      slotConfig,
      bodyPart,
      itemPrompt,
      styleNotes
    });
    const generated = await provider.generatePart({
      itemId,
      slotId,
      bodyPart,
      prompt,
      styleNotes,
      maskPath: getMaskPath(config, bodyPart)
    });
    const fileName = `${bodyPart}.${generated.extension}`;
    const filePath = path.join(outputDir, fileName);

    await writeFile(filePath, generated.buffer);

    parts.push({
      bodyPart,
      fileName,
      contentType: generated.contentType,
      prompt
    });
  }

  const manifest = {
    itemId,
    slotId,
    providerId,
    generatedAt: new Date().toISOString(),
    itemPrompt,
    styleNotes,
    parts
  };

  await writeFile(
    path.join(outputDir, "manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`
  );

  return {
    outputDir,
    manifest
  };
};
