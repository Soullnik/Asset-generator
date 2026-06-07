#!/usr/bin/env node
import path from "node:path";
import { loadConfig } from "./config.js";
import { loadEnv } from "./env.js";
import { generateItem } from "./generation/generateItem.js";
import { validateGeneratedItem, validateProject } from "./generation/validators.js";

/**
 * Runs the command-line interface.
 */
const main = async () => {
  const [command, ...rawArgs] = process.argv.slice(2);
  const args = parseArgs(rawArgs);

  await loadEnv();

  const config = await loadConfig();

  if (command === "generate") {
    const result = await generateItem(config, {
      itemId: args["item-id"],
      slotId: args.slot,
      providerId: args.provider ?? "mock",
      itemPrompt: args.prompt ?? "",
      styleNotes: args.style ?? ""
    });

    console.log(`Generated ${result.manifest.parts.length} part(s)`);
    console.log(path.relative(process.cwd(), result.outputDir));
    return;
  }

  if (command === "validate") {
    const projectResult = await validateProject(config);
    let isValid = projectResult.ok;

    printValidationResult("Project", projectResult);

    if (args["item-id"]) {
      const itemResult = await validateGeneratedItem(config, args["item-id"]);
      isValid = isValid && itemResult.ok;
      printValidationResult(`Item ${args["item-id"]}`, itemResult);
    }

    process.exitCode = isValid ? 0 : 1;
    return;
  }

  printHelp();
  process.exitCode = 1;
};

/**
 * Parses simple --key value command arguments.
 */
const parseArgs = (rawArgs) => {
  const args = {};

  for (let index = 0; index < rawArgs.length; index += 1) {
    const current = rawArgs[index];

    if (!current.startsWith("--")) continue;

    const key = current.slice(2);
    const nextValue = rawArgs[index + 1];

    if (!nextValue || nextValue.startsWith("--")) {
      args[key] = true;
      continue;
    }

    args[key] = nextValue;
    index += 1;
  }

  return args;
};

/**
 * Prints validation errors and warnings in a readable format.
 */
const printValidationResult = (label, result) => {
  console.log(`${label}: ${result.ok ? "ok" : "failed"}`);

  for (const warning of result.warnings) {
    console.log(`  warning: ${warning}`);
  }

  for (const error of result.errors) {
    console.log(`  error: ${error}`);
  }
};

/**
 * Prints available CLI commands.
 */
const printHelp = () => {
  console.log(`Usage:
  npm run generate -- --slot boots --item-id iron_boots_01 --provider mock --prompt "iron boots" --style "dark fantasy"
  npm run validate
  npm run validate -- --item-id iron_boots_01`);
};

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
