const inputText = document.getElementById("inputText");
const outputText = document.getElementById("outputText");

const inputLabel = document.getElementById("inputLabel");
const outputLabel = document.getElementById("outputLabel");

const inputCount = document.getElementById("inputCount");
const outputCount = document.getElementById("outputCount");

const directionLabel = document.getElementById("directionLabel");

const swapButton = document.getElementById("swapButton");
const convertButton = document.getElementById("convertButton");
const copyButton = document.getElementById("copyButton");
const downloadButton = document.getElementById("downloadButton");
const clearButton = document.getElementById("clearButton");

const converterStatus = document.getElementById("converterStatus");

// Current conversion direction
let conversionMode = "html-to-markdown";

// Initialize Turndown
const turndownService = new TurndownService({
  headingStyle: "atx",
  codeBlockStyle: "fenced",
  bulletListMarker: "-",
  emDelimiter: "*",
});

// Enable GitHub Flavored Markdown (including tables)
turndownService.use(turndownPluginGfm.gfm);

function protectCodePlaceholders(html) {
  const placeholders = [
    "luks-uuid",
    "root-uuid",
    "package",
    "package1",
    "package2",
    "package-name",
    "term",
    "sink-id",
    "source-id",
    "bt-sink-id",
    "device-mac",
  ];

  const pattern = new RegExp(`<(/?)(${placeholders.join("|")})>`, "gi");

  return html.replace(pattern, (match, closing, name) => {
    // Remove closing placeholder tags.
    if (closing) {
      return "";
    }

    // Preserve opening placeholder tags as literal text.
    return `&lt;${name}&gt;`;
  });
}

// Configure Marked
marked.setOptions({
  gfm: true,
  breaks: false,
});

// Update status message
function updateStatus(message) {
  converterStatus.textContent = message;
}

// Get current conversion direction
function getConversionResult(content) {
  if (conversionMode === "html-to-markdown") {
    return turndownService.turndown(protectCodePlaceholders(content));
  }

  const html = marked.parse(content);

  // Sanitize generated HTML
  return DOMPurify.sanitize(html, {
    USE_PROFILES: {
      html: true,
    },
  });
}

// Update character counters and buttons
function updateControls() {
  const input = inputText.value;
  const output = outputText.value;

  inputCount.textContent = `${input.length.toLocaleString()} characters`;

  outputCount.textContent = `${output.length.toLocaleString()} characters`;

  const hasInput = input.trim().length > 0;
  const hasOutput = output.length > 0;

  copyButton.disabled = !hasOutput;
  downloadButton.disabled = !hasOutput;
  clearButton.disabled = !hasInput && !hasOutput;
  convertButton.disabled = !hasInput;
}

// Update editor labels
function updateDirection() {
  if (conversionMode === "html-to-markdown") {
    directionLabel.textContent = "HTML to Markdown";

    inputLabel.textContent = "HTML Input";
    outputLabel.textContent = "Markdown Output";

    inputText.placeholder = "Paste your HTML code here...";
    outputText.placeholder = "Your Markdown will appear here...";
  } else {
    directionLabel.textContent = "Markdown to HTML";

    inputLabel.textContent = "Markdown Input";
    outputLabel.textContent = "HTML Output";

    inputText.placeholder = "Paste your Markdown here...";
    outputText.placeholder = "Your HTML will appear here...";
  }
}

// Convert content
function convertContent(showMessage = true) {
  const content = inputText.value;

  if (!content.trim()) {
    outputText.value = "";
    updateControls();

    if (showMessage) {
      updateStatus("Please enter some content to convert.");
    }

    return;
  }

  try {
    outputText.value = getConversionResult(content);

    updateControls();

    if (showMessage) {
      updateStatus("Conversion completed successfully.");
    }
  } catch (error) {
    outputText.value = "";
    updateControls();

    updateStatus("Conversion failed. Please check your input.");
    console.error("Conversion error:", error);
  }
}

// Swap conversion direction
function swapDirection() {
  // Save the current input and output
  const previousInput = inputText.value;
  const previousOutput = outputText.value;

  // Switch conversion direction
  conversionMode =
    conversionMode === "html-to-markdown"
      ? "markdown-to-html"
      : "html-to-markdown";

  // Move the previous output into the input.
  // If there was no output, keep the previous input instead.
  inputText.value = previousOutput || previousInput;

  // Clear the output before converting again
  outputText.value = "";

  // Update labels and placeholders
  updateDirection();

  // Convert using the new direction
  convertContent(false);

  // Update button states and character counts
  updateControls();

  updateStatus("Conversion direction switched.", "success");
}

// Copy converted output
async function copyOutput() {
  const content = outputText.value;

  if (!content) {
    return;
  }

  try {
    await navigator.clipboard.writeText(content);
    updateStatus("Output copied to clipboard.");
  } catch {
    // Fallback for browsers without Clipboard API access
    outputText.focus();
    outputText.select();

    const copied = document.execCommand("copy");

    updateStatus(
      copied
        ? "Output copied to clipboard."
        : "Could not copy output. Please copy it manually.",
    );

    inputText.focus();
  }
}

// Download converted output
function downloadOutput() {
  const content = outputText.value;

  if (!content) {
    return;
  }

  const isHtml = conversionMode === "markdown-to-html";

  const extension = isHtml ? "html" : "md";
  const mimeType = isHtml ? "text/html" : "text/markdown";

  const blob = new Blob([content], {
    type: `${mimeType};charset=utf-8`,
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `thal-converted.${extension}`;

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);

  updateStatus(`File downloaded as .${extension}.`);
}

// Clear editors
function clearContent() {
  inputText.value = "";
  outputText.value = "";

  updateControls();
  updateStatus("Content cleared.");

  inputText.focus();
}

// Event listeners
inputText.addEventListener("input", () => {
  convertContent(false);
  updateControls();

  updateStatus(
    inputText.value.trim() ? "Content converted automatically." : "",
  );
});

convertButton.addEventListener("click", () => {
  convertContent(true);
});

swapButton.addEventListener("click", swapDirection);

copyButton.addEventListener("click", copyOutput);

downloadButton.addEventListener("click", downloadOutput);

clearButton.addEventListener("click", clearContent);

// Initial setup
updateDirection();
updateControls();
