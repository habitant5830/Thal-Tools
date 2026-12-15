const imageInput = document.getElementById("imageInput");
const clearButton = document.getElementById("clearButton");
const compressorOptions = document.getElementById("compressorOptions");
const qualityInput = document.getElementById("quality");
const qualityValue = document.getElementById("qualityValue");
const qualityDescription = document.getElementById("qualityDescription");
const qualityPresets = document.querySelectorAll("[data-quality]");
const imageList = document.getElementById("imageList");
const compressButton = document.getElementById("compressButton");
const selectedFileName = document.getElementById("selectedFileName");
const statusMessage = document.getElementById("statusMessage");
const compressionResults = document.getElementById("compressionResults");
const resultsList = document.getElementById("resultsList");

const supportedFormats = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

let selectedImages = [];
let conversionId = 0;

function formatFileSize(bytes) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getCompressedFilename(filename) {
  const lastDot = filename.lastIndexOf(".");

  if (lastDot === -1) {
    return `${filename}-compressed`;
  }

  return filename.slice(0, lastDot) + "-compressed" + filename.slice(lastDot);
}

function revokeImageUrls() {
  selectedImages.forEach((image) => {
    URL.revokeObjectURL(image.previewUrl);

    if (image.resultUrl) {
      URL.revokeObjectURL(image.resultUrl);
    }
  });
}

function updateControls() {
  const hasImages = selectedImages.length > 0;

  compressorOptions.hidden = !hasImages;
  clearButton.disabled = !hasImages;
  compressButton.disabled = !hasImages;

  selectedFileName.textContent = hasImages
    ? `${selectedImages.length} image${selectedImages.length === 1 ? "" : "s"} selected`
    : "No images selected";
}

function createImageList() {
  imageList.replaceChildren();

  selectedImages.forEach((image) => {
    const item = document.createElement("div");
    item.className = "converter-image-item";

    const name = document.createElement("strong");
    name.textContent = image.file.name;

    const size = document.createElement("p");
    size.textContent = `Original size: ${formatFileSize(image.file.size)}`;

    item.append(name, size);
    imageList.appendChild(item);
  });
}

function updateQualityPresets(value) {
  qualityPresets.forEach((button) => {
    button.classList.toggle(
      "active",
      Number(button.dataset.quality) === Number(value),
    );
  });
}

function updateQualityDescription() {
  if (!qualityDescription) return;

  qualityDescription.textContent =
    "Low preserves more detail. High prioritizes smaller files. PNG uses color reduction below 100%.";
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Image encoding failed."));
          return;
        }

        if (blob.type !== type) {
          reject(new Error(`Your browser cannot encode ${type}.`));
          return;
        }

        resolve(blob);
      },
      type,
      quality,
    );
  });
}

async function compressPng(file, quality) {
  if (!window.UPNG) {
    throw new Error("The PNG compression library did not load.");
  }

  const buffer = await file.arrayBuffer();
  const decoded = UPNG.decode(buffer);

  if (decoded.depth > 8) {
    throw new Error(
      "16-bit PNG images are not supported by this compression mode.",
    );
  }

  if (decoded.tabs && decoded.tabs.acTL) {
    throw new Error("Animated PNG images are not supported yet.");
  }

  const frames = UPNG.toRGBA8(decoded);

  if (!frames.length) {
    throw new Error("Could not read PNG image data.");
  }

  let colorCount;

  if (quality === 100) {
    // Lossless PNG encoding.
    colorCount = 0;
  } else {
    // Lower quality means fewer colors and stronger compression.
    // Range: approximately 4 to 256 colors.
    colorCount = Math.round(4 * Math.pow(64, (quality - 10) / 90));
  }

  const encoded = UPNG.encode(
    [frames[0]],
    decoded.width,
    decoded.height,
    colorCount,
  );

  return new Blob([encoded], {
    type: "image/png",
  });
}

async function compressWithCanvas(file, quality) {
  let bitmap;
  let canvas;

  try {
    bitmap = await createImageBitmap(file);

    canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;

    const context = canvas.getContext("2d");

    if (!context) {
      throw new Error("Canvas is not supported.");
    }

    if (file.type === "image/jpeg") {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
    }

    context.drawImage(bitmap, 0, 0);

    return await canvasToBlob(canvas, file.type, quality / 100);
  } finally {
    bitmap?.close();

    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}

async function compressImage(image, quality) {
  if (image.file.type === "image/png") {
    return compressPng(image.file, quality);
  }

  return compressWithCanvas(image.file, quality);
}

function createResultCard(image) {
  const card = document.createElement("article");
  card.className = "conversion-card";

  const heading = document.createElement("h3");
  heading.textContent = image.outputName;

  const previews = document.createElement("div");
  previews.className = "conversion-previews";

  const originalSection = document.createElement("div");

  const originalHeading = document.createElement("h4");
  originalHeading.textContent = "Original";

  const originalPreview = document.createElement("img");
  originalPreview.src = image.previewUrl;
  originalPreview.alt = `Original ${image.file.name}`;

  const originalSize = document.createElement("p");
  originalSize.textContent = formatFileSize(image.file.size);

  originalSection.append(originalHeading, originalPreview, originalSize);

  const resultSection = document.createElement("div");

  const resultHeading = document.createElement("h4");
  resultHeading.textContent = image.wasCompressed
    ? "Compressed"
    : "Original retained";

  const resultPreview = document.createElement("img");
  resultPreview.src = image.resultUrl;
  resultPreview.alt = `Final image ${image.outputName}`;

  const resultSize = document.createElement("p");
  resultSize.textContent = formatFileSize(image.resultBlob.size);

  resultSection.append(resultHeading, resultPreview, resultSize);

  previews.append(originalSection, resultSection);

  const comparison = document.createElement("p");

  if (image.wasCompressed) {
    const difference = image.file.size - image.resultBlob.size;
    const percentage = (difference / image.file.size) * 100;

    comparison.textContent = `Saved ${formatFileSize(difference)} (${percentage.toFixed(1)}%).`;
  } else if (image.candidateSize > image.file.size) {
    const noteHeading = document.createElement("strong");
    noteHeading.textContent = "No size reduction";

    const noteText = document.createTextNode(
      "The optimized version was larger than the original, so we've kept your original image to avoid increasing its file size.",
    );

    comparison.append(noteHeading, document.createElement("br"), noteText);
  } else {
    comparison.textContent = "No size reduction achieved. Original retained.";
  }

  const download = document.createElement("a");
  download.href = image.resultUrl;
  download.download = image.outputName;
  download.textContent = image.wasCompressed
    ? "Download compressed image"
    : "Download original image";

  card.append(heading, previews, comparison, download);

  return card;
}

imageInput.addEventListener("change", () => {
  conversionId++;
  revokeImageUrls();

  selectedImages = [];
  resultsList.replaceChildren();

  compressionResults.hidden = true;
  statusMessage.textContent = "";

  const files = Array.from(imageInput.files);
  const rejectedFiles = [];

  files.forEach((file) => {
    if (!Object.prototype.hasOwnProperty.call(supportedFormats, file.type)) {
      rejectedFiles.push(file.name);
      return;
    }

    selectedImages.push({
      file,
      previewUrl: URL.createObjectURL(file),
      resultUrl: null,
      resultBlob: null,
      candidateSize: 0,
      outputName: file.name,
      wasCompressed: false,
    });
  });

  createImageList();
  updateControls();

  if (rejectedFiles.length > 0) {
    statusMessage.textContent = `${rejectedFiles.length} unsupported file(s) were skipped.`;
  }
});

qualityInput.addEventListener("input", () => {
  qualityValue.textContent = `${qualityInput.value}%`;
  updateQualityPresets(qualityInput.value);
});

qualityPresets.forEach((button) => {
  button.addEventListener("click", () => {
    qualityInput.value = button.dataset.quality;
    qualityValue.textContent = `${qualityInput.value}%`;

    updateQualityPresets(qualityInput.value);
  });
});

compressButton.addEventListener("click", async () => {
  if (selectedImages.length === 0) return;

  const currentId = ++conversionId;
  const quality = Number(qualityInput.value);

  compressButton.disabled = true;
  clearButton.disabled = true;

  compressionResults.hidden = true;
  resultsList.replaceChildren();

  selectedImages.forEach((image) => {
    if (image.resultUrl) {
      URL.revokeObjectURL(image.resultUrl);
    }

    image.resultUrl = null;
    image.resultBlob = null;
  });

  let reduced = 0;
  let unchanged = 0;
  let failed = 0;

  const failedFiles = [];

  statusMessage.textContent = "Compressing images...";

  for (const image of selectedImages) {
    if (currentId !== conversionId) return;

    try {
      const candidate = await compressImage(image, quality);

      if (currentId !== conversionId) return;

      image.candidateSize = candidate.size;
      image.wasCompressed = candidate.size < image.file.size;

      image.resultBlob = image.wasCompressed ? candidate : image.file;

      image.outputName = image.wasCompressed
        ? getCompressedFilename(image.file.name)
        : image.file.name;

      image.resultUrl = URL.createObjectURL(image.resultBlob);

      resultsList.appendChild(createResultCard(image));

      if (image.wasCompressed) {
        reduced++;
      } else {
        unchanged++;
      }
    } catch (error) {
      console.error(`Failed to compress ${image.file.name}:`, error);

      failed++;
      failedFiles.push(image.file.name);
    }
  }

  if (currentId !== conversionId) return;

  compressionResults.hidden = reduced + unchanged === 0;

  statusMessage.textContent = `${reduced} image(s) reduced, ${unchanged} original(s) retained, ${failed} failed.`;

  if (failedFiles.length > 0) {
    statusMessage.textContent += ` Failed: ${failedFiles.join(", ")}.`;
  }

  compressButton.disabled = false;
  clearButton.disabled = false;
});

clearButton.addEventListener("click", () => {
  conversionId++;
  revokeImageUrls();

  selectedImages = [];
  imageInput.value = "";

  imageList.replaceChildren();
  resultsList.replaceChildren();

  compressionResults.hidden = true;
  statusMessage.textContent = "";

  updateControls();
});

qualityValue.textContent = `${qualityInput.value}%`;
updateQualityPresets(qualityInput.value);
updateQualityDescription();
updateControls();
