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
- A ready-to-use OpenAI Images provider for mask-based generation.
- A generic HTTP provider for Replicate, ComfyUI, or an internal image service.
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

## Start generating with OpenAI

The recommended default provider is `openai-image`. It uses OpenAI Images in
mask-edit mode and is ready to run with only an API key.

Create `.env` from `.env.example` and set:

```bash
OPENAI_API_KEY=your-openai-api-key
```

Then generate from CLI:

```bash
npm run generate -- --slot boots --item-id iron_boots_01 --provider openai-image --prompt "dark fantasy iron boots with worn edges" --style "same outline thickness as character art, soft top-left light, transparent background"
```

Or run the UI:

```bash
npm start
```

Open `http://localhost:5173`, select `OpenAI GPT Image (mask edit)`, and run a
generation.

### Why OpenAI is the default

For this pipeline the important features are mask editing, transparent PNG
output, strong prompt following, and a stable API. `openai-image` uses
`gpt-image-1` by default because it is the most practical baseline for quick
production tests. If your account has access to a newer/better image model, set:

```bash
OPENAI_IMAGE_MODEL=gpt-image-1.5
```

Optional overrides:

```bash
OPENAI_IMAGE_QUALITY=high
OPENAI_IMAGE_SIZE=auto
OPENAI_IMAGE_ENDPOINT=https://api.openai.com/v1/images/edits
```

The provider automatically converts each body-part mask into the OpenAI edit
format: the body-part silhouette becomes the editable transparent area, and the
rest of the canvas stays protected/transparent.

## Generic HTTP provider

Use `http-image` only when you want to call your own wrapper service or another
image model directly. Configure:

```bash
IMAGE_PROVIDER_ENDPOINT=https://your-image-api.example/generate
IMAGE_PROVIDER_API_KEY=...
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
5. Set `OPENAI_API_KEY` and generate with `openai-image`.
6. Review generated files in `generated/items/<item-id>`.
7. Move accepted production assets into your game's asset pipeline.
8. Use `http-image` later only if you need a custom wrapper or another model.
