# Asset Generator

Local production tool for generating 2D equipment overlays that fit predefined
character body-part masks.

The app is designed for a game pipeline where a character is split into fixed
parts such as `torso`, `L_foot`, `R_foot`, `L_shoulder`, etc. Each equipment
item is generated as a set of overlays for the body parts required by its slot.

## What this gives you

- A clear asset-generation flow for artists and tech art.
- Configurable body parts, equipment slots, prompt templates, and providers.
- A local web UI for running generations.
- A CLI for batch/scripted generation.
- A mock provider for testing the pipeline without API keys.
- A generic HTTP provider for connecting OpenAI, Replicate, ComfyUI, or any
  internal image-generation service.
- Generated `manifest.json` files with prompts and output metadata.

## Repository structure

```txt
asset-generator.config.json   # body parts, slots, prompts, providers
assets/body-parts/            # production masks, one PNG per body part
generated/items/              # generated items, ignored by git by default
public/                       # local web app
src/                          # server, CLI, generation pipeline
```

## Add body-part masks

Put your masks in `assets/body-parts` with these names:

```txt
face.png
hair.png
neck.png
L_shoulder.png
R_shoulder.png
torso.png
R_forearm.png
L_forearm.png
L_palm.png
L_fingers.png
L_upperleg.png
R_upperleg.png
L_foot.png
R_foot.png
```

Each mask should use the same canvas, pivot, and silhouette as the in-game body
part. The generation provider receives this mask as base64 in every request.

## Run the web app

```bash
npm start
```

Open:

```txt
http://localhost:5173
```

The UI lets you choose:

- item id;
- equipment slot;
- generation provider;
- item prompt;
- style notes.

## Generate from CLI

Mock provider:

```bash
npm run generate -- --slot boots --item-id iron_boots_01 --provider mock --prompt "iron boots" --style "dark fantasy, clean outline"
```

Validate config and masks:

```bash
npm run validate
```

Validate a generated item:

```bash
npm run validate -- --item-id iron_boots_01
```

## Connect an image generation API

Copy `.env.example` to `.env` in your local environment or export the variables:

```bash
export IMAGE_PROVIDER_ENDPOINT="https://your-image-api.example/generate"
export IMAGE_PROVIDER_API_KEY="..."
```

Then run:

```bash
npm run generate -- --slot armor --item-id steel_armor_01 --provider http-image --prompt "ornate steel armor" --style "same line weight, transparent background"
```

The HTTP provider sends a `POST` request like this:

```json
{
  "itemId": "steel_armor_01",
  "slotId": "armor",
  "bodyPart": "torso",
  "prompt": "Create a production-ready 2D game armor overlay...",
  "styleNotes": "same line weight, transparent background",
  "mask": {
    "fileName": "torso.png",
    "contentType": "image/png",
    "base64": "..."
  }
}
```

The provider may return:

- raw `image/*` binary;
- JSON with `imageBase64`, `image_base64`, `b64_json`, `data[0].b64_json`, or
  `images[0].base64`;
- JSON with an image URL in `imageUrl`, `image_url`, `url`, `data[0].url`, or
  `output`.

## Add or edit equipment slots

Edit `asset-generator.config.json`:

```json
{
  "slots": {
    "boots": {
      "label": "Boots",
      "parts": ["L_foot", "R_foot"],
      "promptTemplate": "Create a production-ready 2D game boot overlay for {{bodyPart}}..."
    }
  }
}
```

Available prompt tokens:

- `{{bodyPart}}`
- `{{itemPrompt}}`
- `{{styleNotes}}`

## Production workflow

1. Add final character masks to `assets/body-parts`.
2. Configure slots and prompt templates in `asset-generator.config.json`.
3. Run `npm run validate` to catch missing masks or invalid slot mappings.
4. Generate with `mock` to verify the pipeline.
5. Configure `http-image` for your real image-generation API.
6. Generate item variants from the web UI or CLI.
7. Review generated files in `generated/items/<item-id>`.
8. Keep accepted production assets in your game's asset pipeline.
