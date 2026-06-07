const elements = {
  itemId: document.querySelector("#itemId"),
  slotId: document.querySelector("#slotId"),
  providerId: document.querySelector("#providerId"),
  itemPrompt: document.querySelector("#itemPrompt"),
  styleNotes: document.querySelector("#styleNotes"),
  generateButton: document.querySelector("#generateButton"),
  validateButton: document.querySelector("#validateButton"),
  status: document.querySelector("#status"),
  gallery: document.querySelector("#gallery")
};

let config = null;

/**
 * Loads config and wires UI event handlers.
 */
const init = async () => {
  config = await fetchJson("/api/config");
  populateSelect(elements.slotId, config.slots);
  populateSelect(elements.providerId, config.providers);
  setStatus(config);

  elements.generateButton.addEventListener("click", handleGenerate);
  elements.validateButton.addEventListener("click", handleValidate);
};

/**
 * Generates one item from the current form state.
 */
const handleGenerate = async () => {
  setBusy(true);
  elements.gallery.innerHTML = "";

  try {
    const result = await fetchJson("/api/generate", {
      method: "POST",
      body: JSON.stringify(getFormPayload())
    });

    setStatus(result);
    renderGallery(result.parts);
  } catch (error) {
    setStatus({ error: error.message });
  } finally {
    setBusy(false);
  }
};

/**
 * Validates project masks and the current generated item.
 */
const handleValidate = async () => {
  setBusy(true);

  try {
    const result = await fetchJson("/api/validate", {
      method: "POST",
      body: JSON.stringify({ itemId: elements.itemId.value.trim() })
    });

    setStatus(result);
  } catch (error) {
    setStatus({ error: error.message });
  } finally {
    setBusy(false);
  }
};

/**
 * Returns the current generation request payload.
 */
const getFormPayload = () => ({
  itemId: elements.itemId.value.trim(),
  slotId: elements.slotId.value,
  providerId: elements.providerId.value,
  itemPrompt: elements.itemPrompt.value.trim(),
  styleNotes: elements.styleNotes.value.trim()
});

/**
 * Populates a select element from config entries.
 */
const populateSelect = (select, entries) => {
  select.innerHTML = Object.entries(entries)
    .map(([value, entry]) => `<option value="${value}">${entry.label ?? value}</option>`)
    .join("");
};

/**
 * Renders generated body part previews.
 */
const renderGallery = (parts) => {
  elements.gallery.innerHTML = parts
    .map((part) => {
      return `
        <article class="card">
          <img src="${part.url}" alt="${part.bodyPart}" />
          <strong>${part.bodyPart}</strong>
        </article>
      `;
    })
    .join("");
};

/**
 * Sends a JSON request and parses the JSON response.
 */
const fetchJson = async (url, options = {}) => {
  const response = await fetch(url, {
    headers: { "content-type": "application/json" },
    ...options
  });
  const payload = await response.json();

  if (!response.ok) {
    throw new Error(payload.error ?? "Request failed");
  }

  return payload;
};

/**
 * Toggles loading state for form actions.
 */
const setBusy = (isBusy) => {
  elements.generateButton.disabled = isBusy;
  elements.validateButton.disabled = isBusy;
};

/**
 * Displays structured output for operators.
 */
const setStatus = (payload) => {
  elements.status.textContent = JSON.stringify(payload, null, 2);
};

init().catch((error) => {
  setStatus({ error: error.message });
});
