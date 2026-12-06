const jsonInput = document.getElementById("jsonInput");
const jsonOutput = document.getElementById("jsonOutput");
const indentSize = document.getElementById("indentSize");

const pasteButton = document.getElementById("pasteButton");
const formatButton = document.getElementById("formatButton");
const minifyButton = document.getElementById("minifyButton");
const clearButton = document.getElementById("clearButton");
const copyButton = document.getElementById("copyButton");
const downloadButton = document.getElementById("downloadButton");
const swapButton = document.getElementById("swapButton");

const jsonFilename = document.getElementById("jsonFilename");
const jsonStatus = document.getElementById("jsonStatus");

function formatJSON(source, indentation) {
  const parsed = JSON.parse(source);
  return JSON.stringify(parsed, null, indentation);
}

formatButton.addEventListener("click", () => {
  const source = jsonInput.value.trim();

  if (!source) {
    jsonStatus.textContent = "Please enter some JSON first.";
    return;
  }

  try {
    jsonOutput.value = formatJSON(source, Number(indentSize.value));

    copyButton.disabled = false;
    downloadButton.disabled = false;
    swapButton.disabled = false;

    jsonStatus.textContent = "JSON formatted successfully.";
  } catch (error) {
    jsonOutput.value = "";

    copyButton.disabled = true;
    downloadButton.disabled = true;
    swapButton.disabled = true;

    jsonStatus.textContent = `Invalid JSON: ${error.message}`;
  }
});

minifyButton.addEventListener("click", () => {
  const source = jsonInput.value.trim();

  if (!source) {
    jsonStatus.textContent = "Please enter some JSON first.";
    return;
  }

  try {
    jsonOutput.value = formatJSON(source, 0);

    copyButton.disabled = false;
    downloadButton.disabled = false;
    swapButton.disabled = false;

    jsonStatus.textContent = "JSON minified successfully.";
  } catch (error) {
    jsonOutput.value = "";

    copyButton.disabled = true;
    downloadButton.disabled = true;
    swapButton.disabled = true;

    jsonStatus.textContent = `Invalid JSON: ${error.message}`;
  }
});

clearButton.addEventListener("click", () => {
  jsonInput.value = "";
  jsonOutput.value = "";
  jsonStatus.textContent = "";

  copyButton.disabled = true;
  downloadButton.disabled = true;
  swapButton.disabled = true;
});

pasteButton.addEventListener("click", async () => {
  try {
    jsonInput.value = await navigator.clipboard.readText();
    jsonStatus.textContent = "Text pasted successfully.";
    jsonInput.focus();
  } catch {
    jsonStatus.textContent =
      "Unable to access clipboard. Please paste manually.";
  }
});

copyButton.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(jsonOutput.value);
    jsonStatus.textContent = "JSON copied successfully.";
  } catch {
    jsonStatus.textContent = "Unable to copy. Please copy the output manually.";
  }
});

swapButton.addEventListener("click", () => {
  if (!jsonOutput.value) return;

  jsonInput.value = jsonOutput.value;
  jsonOutput.value = "";

  copyButton.disabled = true;
  downloadButton.disabled = true;
  swapButton.disabled = true;

  jsonStatus.textContent = "Output moved to input.";
  jsonInput.focus();
});

downloadButton.addEventListener("click", () => {
  if (!jsonOutput.value) return;

  const blob = new Blob([jsonOutput.value], {
    type: "application/json;charset=utf-8",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;

  const filename = jsonFilename.value.trim() || "formatted.json";

  link.download = filename.toLowerCase().endsWith(".json")
    ? filename
    : `${filename}.json`;

  link.click();

  URL.revokeObjectURL(url);
});
