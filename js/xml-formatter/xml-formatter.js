const xmlInput = document.getElementById("xmlInput");
const xmlOutput = document.getElementById("xmlOutput");
const indentSize = document.getElementById("indentSize");
const formatButton = document.getElementById("formatButton");
const clearButton = document.getElementById("clearButton");
const copyButton = document.getElementById("copyButton");
const xmlStatus = document.getElementById("xmlStatus");
const pasteButton = document.getElementById("pasteButton");
const minifyButton = document.getElementById("minifyButton");
const downloadButton = document.getElementById("downloadButton");
const swapButton = document.getElementById("swapButton");
const xmlFilename = document.getElementById("xmlFilename");

function formatXML(source, indentation) {
  const parser = new DOMParser();
  const document = parser.parseFromString(source, "application/xml");

  if (document.getElementsByTagName("parsererror").length > 0) {
    throw new Error("Invalid XML. Please check your markup.");
  }

  const serializer = new XMLSerializer();
  const indent = " ".repeat(indentation);

  function escapeAttribute(value) {
    return value
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/\r/g, "&#13;")
      .replace(/\n/g, "&#10;")
      .replace(/\t/g, "&#9;");
  }

  function getAttributes(node) {
    return Array.from(node.attributes)
      .map(
        (attribute) =>
          `${attribute.name}="${escapeAttribute(attribute.value)}"`,
      )
      .join(" ");
  }

  function serializeCompact(node) {
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return serializer.serializeToString(node);
    }

    const children = Array.from(node.childNodes);

    const hasText = children.some(
      (child) =>
        child.nodeType === Node.CDATA_SECTION_NODE ||
        (child.nodeType === Node.TEXT_NODE && child.textContent.trim() !== ""),
    );

    const compactChildren = (
      hasText
        ? children
        : children.filter(
            (child) =>
              child.nodeType !== Node.TEXT_NODE ||
              child.textContent.trim() !== "",
          )
    )
      .map(serializeCompact)
      .join("");

    const attributes = getAttributes(node);
    const opening = attributes
      ? `<${node.nodeName} ${attributes}>`
      : `<${node.nodeName}>`;

    return compactChildren
      ? `${opening}${compactChildren}</${node.nodeName}>`
      : opening.replace(/>$/, "/>");
  }

  function formatNode(node, depth = 0) {
    const prefix = indent.repeat(depth);

    if (node.nodeType !== Node.ELEMENT_NODE) {
      return prefix + serializer.serializeToString(node);
    }

    const children = Array.from(node.childNodes);

    const hasText = children.some(
      (child) =>
        child.nodeType === Node.CDATA_SECTION_NODE ||
        (child.nodeType === Node.TEXT_NODE && child.textContent.trim() !== ""),
    );

    if (hasText) {
      return prefix + serializeCompact(node);
    }

    const visibleChildren = children.filter(
      (child) =>
        child.nodeType !== Node.TEXT_NODE || child.textContent.trim() !== "",
    );

    const attributes = getAttributes(node);
    const opening = attributes
      ? `<${node.nodeName} ${attributes}>`
      : `<${node.nodeName}>`;

    if (visibleChildren.length === 0) {
      return prefix + serializeCompact(node);
    }

    return [
      prefix + opening,
      ...visibleChildren.map((child) => formatNode(child, depth + 1)),
      `${prefix}</${node.nodeName}>`,
    ].join("\n");
  }

  const formattedXML =
    indentation === 0
      ? Array.from(document.childNodes)
          .map((node) => serializeCompact(node))
          .join("")
      : Array.from(document.childNodes)
          .map((node) => formatNode(node))
          .join("\n");

  const declaration = source.match(/^\uFEFF?\s*(<\?xml\b[^?]*\?>)/i);

  return declaration ? `${declaration[1]}\n${formattedXML}` : formattedXML;
}

pasteButton.addEventListener("click", async () => {
  try {
    xmlInput.value = await navigator.clipboard.readText();
    xmlStatus.textContent = "Text pasted successfully.";
    xmlInput.focus();
  } catch {
    xmlStatus.textContent =
      "Unable to access clipboard. Please paste manually.";
  }
});

formatButton.addEventListener("click", () => {
  const source = xmlInput.value.trim();

  if (!source) {
    xmlStatus.textContent = "Please enter some XML first.";
    return;
  }

  try {
    xmlOutput.value = formatXML(source, Number(indentSize.value));
    copyButton.disabled = false;
    swapButton.disabled = false;
    downloadButton.disabled = false;
    xmlStatus.textContent = "XML formatted successfully.";
  } catch (error) {
    xmlOutput.value = "";
    copyButton.disabled = true;
    downloadButton.disabled = true;
    swapButton.disabled = true;
    xmlStatus.textContent = error.message;
  }
});

minifyButton.addEventListener("click", () => {
  const source = xmlInput.value.trim();

  if (!source) {
    xmlStatus.textContent = "Please enter some XML first.";
    return;
  }

  try {
    xmlOutput.value = formatXML(source, 0);
    copyButton.disabled = false;
    downloadButton.disabled = false;
    swapButton.disabled = false;
    xmlStatus.textContent = "XML minified successfully.";
  } catch (error) {
    xmlOutput.value = "";
    copyButton.disabled = true;
    downloadButton.disabled = true;
    swapButton.disabled = true;
    xmlStatus.textContent = error.message;
  }
});

clearButton.addEventListener("click", () => {
  xmlInput.value = "";
  xmlOutput.value = "";
  xmlStatus.textContent = "";
  copyButton.disabled = true;
  downloadButton.disabled = true;
  swapButton.disabled = true;
});

copyButton.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(xmlOutput.value);
    xmlStatus.textContent = "Formatted XML copied.";
  } catch {
    xmlStatus.textContent = "Unable to copy. Please copy the output manually.";
  }
});

downloadButton.addEventListener("click", () => {
  if (!xmlOutput.value) return;

  const blob = new Blob([xmlOutput.value], {
    type: "application/xml;charset=utf-8",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  const filename = xmlFilename.value.trim() || "formatted.xml";
  link.download = filename.toLowerCase().endsWith(".xml")
    ? filename
    : `${filename}.xml`;
  link.click();

  URL.revokeObjectURL(url);
});

swapButton.addEventListener("click", () => {
  if (!xmlOutput.value) return;

  xmlInput.value = xmlOutput.value;
  xmlOutput.value = "";

  copyButton.disabled = true;
  downloadButton.disabled = true;
  swapButton.disabled = true;

  xmlStatus.textContent = "Output moved to input.";
  xmlInput.focus();
});
