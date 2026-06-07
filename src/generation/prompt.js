const TOKEN_PATTERN = /\{\{(\w+)\}\}/g;

/**
 * Fills prompt template tokens with generation context.
 */
export const renderPrompt = (template, values) => {
  return template.replace(TOKEN_PATTERN, (_, key) => values[key] ?? "");
};

/**
 * Builds the final prompt for one generated body part.
 */
export const buildPartPrompt = ({ slotConfig, bodyPart, itemPrompt, styleNotes }) => {
  return renderPrompt(slotConfig.promptTemplate, {
    bodyPart,
    itemPrompt,
    styleNotes
  });
};
