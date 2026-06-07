import { readFile } from "node:fs/promises";
import { PNG } from "pngjs";

const CHANNELS = 4;
const ALPHA_THRESHOLD = 16;
const LUMA_THRESHOLD = 127;

/**
 * Builds OpenAI edit inputs from a production body-part mask.
 */
export const buildOpenAIEditImages = async (maskPath) => {
  const maskBuffer = await readFile(maskPath);
  const bodyMask = PNG.sync.read(maskBuffer);
  const source = createTransparentPng(bodyMask.width, bodyMask.height);
  const editMask = createEditMask(bodyMask);

  return {
    source: PNG.sync.write(source),
    mask: PNG.sync.write(editMask)
  };
};

/**
 * Creates a blank transparent source canvas matching the body mask size.
 */
const createTransparentPng = (width, height) => {
  return new PNG({
    width,
    height,
    colorType: 6
  });
};

/**
 * Creates an OpenAI mask where transparent pixels mark the editable silhouette.
 */
const createEditMask = (bodyMask) => {
  const editMask = new PNG({
    width: bodyMask.width,
    height: bodyMask.height,
    colorType: 6
  });
  const useAlpha = hasMeaningfulAlpha(bodyMask);

  for (let index = 0; index < bodyMask.data.length; index += CHANNELS) {
    const isInside = useAlpha ? bodyMask.data[index + 3] > ALPHA_THRESHOLD : isBright(bodyMask, index);
    const outputAlpha = isInside ? 0 : 255;

    editMask.data[index] = 255;
    editMask.data[index + 1] = 255;
    editMask.data[index + 2] = 255;
    editMask.data[index + 3] = outputAlpha;
  }

  return editMask;
};

/**
 * Detects whether a mask uses alpha for the silhouette or only luminance.
 */
const hasMeaningfulAlpha = (png) => {
  let minAlpha = 255;
  let maxAlpha = 0;

  for (let index = 3; index < png.data.length; index += CHANNELS) {
    const alpha = png.data[index];
    minAlpha = Math.min(minAlpha, alpha);
    maxAlpha = Math.max(maxAlpha, alpha);
  }

  return maxAlpha - minAlpha > ALPHA_THRESHOLD;
};

/**
 * Treats bright opaque mask pixels as the body-part silhouette.
 */
const isBright = (png, index) => {
  const red = png.data[index];
  const green = png.data[index + 1];
  const blue = png.data[index + 2];
  const luma = red * 0.2126 + green * 0.7152 + blue * 0.0722;

  return luma > LUMA_THRESHOLD;
};
