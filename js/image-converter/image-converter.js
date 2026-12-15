const imageInput = document.getElementById("imageInput");
const clearButton = document.getElementById("clearButton");
const selectedFileName = document.getElementById("selectedFileName");

const converterOptions = document.getElementById("converterOptions");
const outputFormat = document.getElementById("outputFormat");
const quality = document.getElementById("quality");
const qualityValue = document.getElementById("qualityValue");
const qualityDescription = document.getElementById("qualityDescription");

const imageList = document.getElementById("imageList");
const convertButton = document.getElementById("convertButton");
const statusMessage = document.getElementById("statusMessage");

const conversionResults = document.getElementById("conversionResults");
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

function getFileExtension(filename) {
  return filename.split(".").pop().toLowerCase();
}

function getOutputFilename(filename, mimeType) {
  const extension = supportedFormats[mimeType];
  const name = filename.replace(/\.[^/.]+$/, "");

  const originalExtension = getFileExtension(filename);

  const originalFormat = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
  }[originalExtension];

  const suffix = originalFormat === mimeType ? "-converted" : "";

  return `${name}${suffix}.${extension}`;
}

function revokeResults() {
  selectedImages.forEach((image) => {
    if (image.previewUrl) {
      URL.revokeObjectURL(image.previewUrl);
    }

    if (image.convertedUrl) {
      URL.revokeObjectURL(image.convertedUrl);
    }
  });
}

function updateQualityControl() {
  const isPng = outputFormat.value === "image/png";

  quality.disabled = isPng;

  qualityDescription.textContent = isPng
    ? "PNG is lossless. Quality adjustment does not apply."
    : "Adjust the output image quality.";

  qualityValue.textContent = `${quality.value}%`;
}

function updateControls() {
  const hasImages = selectedImages.length > 0;

  converterOptions.hidden = !hasImages;
  clearButton.disabled = !hasImages;
  convertButton.disabled = !hasImages;

  selectedFileName.textContent = hasImages
    ? `${selectedImages.length} image${selectedImages.length === 1 ? "" : "s"} selected`
    : "No images selected";
}

function createImagePreview(imageUrl, altText) {
  const img = document.createElement("img");

  img.src = imageUrl;
  img.alt = altText;
  img.loading = "lazy";

  return img;
}

function createImageList() {
  imageList.replaceChildren();

  selectedImages.forEach((image) => {
    const item = document.createElement("div");
    item.className = "converter-image-item";

    const preview = createImagePreview(
      image.previewUrl,
      `Preview of ${image.file.name}`,
    );

    const details = document.createElement("div");

    const filename = document.createElement("strong");
    filename.textContent = image.file.name;

    const size = document.createElement("p");
    size.textContent = formatFileSize(image.file.size);

    details.append(filename, size);
    item.append(preview, details);

    imageList.append(item);
  });
}

function createResultCard(image) {
  const card = document.createElement("article");
  card.className = "conversion-card";

  const heading = document.createElement("h3");
  heading.textContent = image.outputName;

  const previewContainer = document.createElement("div");
  previewContainer.className = "conversion-previews";

  const originalSection = document.createElement("div");
  const originalHeading = document.createElement("h4");
  originalHeading.textContent = "Original";

  const originalPreview = createImagePreview(
    image.previewUrl,
    "Original image",
  );

  const originalSize = document.createElement("p");
  originalSize.textContent = formatFileSize(image.file.size);

  originalSection.append(originalHeading, originalPreview, originalSize);

  const convertedSection = document.createElement("div");
  const convertedHeading = document.createElement("h4");
  convertedHeading.textContent = "Converted";

  const convertedPreview = createImagePreview(
    image.convertedUrl,
    "Converted image",
  );

  const convertedSize = document.createElement("p");
  convertedSize.textContent = formatFileSize(image.convertedBlob.size);

  convertedSection.append(convertedHeading, convertedPreview, convertedSize);

  previewContainer.append(originalSection, convertedSection);

  const difference = document.createElement("p");
  const sizeDifference = image.file.size - image.convertedBlob.size;

  if (sizeDifference > 0) {
    difference.textContent = `Reduced by ${formatFileSize(sizeDifference)} (${((sizeDifference / image.file.size) * 100).toFixed(1)}%)`;
  } else if (sizeDifference < 0) {
    difference.textContent = `Increased by ${formatFileSize(Math.abs(sizeDifference))}`;
  } else {
    difference.textContent = "File size unchanged";
  }

  const downloadButton = document.createElement("a");
  downloadButton.href = image.convertedUrl;
  downloadButton.download = image.outputName;
  downloadButton.textContent = "Download image";

  card.append(heading, previewContainer, difference, downloadButton);

  return card;
}

async function convertImage(image, mimeType, qualityValue) {
  const bitmap = await createImageBitmap(image.file);

  try {
    const canvas = document.createElement("canvas");

    canvas.width = bitmap.width;
    canvas.height = bitmap.height;

    const context = canvas.getContext("2d");

    if (!context) {
      throw new Error("Unable to create image canvas.");
    }

    if (mimeType === "image/jpeg") {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
    }

    context.drawImage(bitmap, 0, 0);

    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) {
            resolve(result);
          } else {
            reject(new Error("Image conversion failed."));
          }
        },
        mimeType,
        qualityValue,
      );
    });

    if (blob.type !== mimeType) {
      throw new Error("This output format is not supported by your browser.");
    }

    return blob;
  } finally {
    bitmap.close();
  }
}

imageInput.addEventListener("change", () => {
  conversionId++;
  revokeResults();

  selectedImages = [];
  imageList.replaceChildren();
  resultsList.replaceChildren();
  conversionResults.hidden = true;
  statusMessage.textContent = "";

  const files = Array.from(imageInput.files);

  const validFiles = files.filter((file) => {
    return Object.hasOwn(supportedFormats, file.type);
  });

  const rejectedCount = files.length - validFiles.length;

  selectedImages = validFiles.map((file) => ({
    file,
    previewUrl: URL.createObjectURL(file),
    convertedUrl: null,
    convertedBlob: null,
    outputName: null,
  }));

  createImageList();
  updateControls();
  updateQualityControl();

  if (rejectedCount > 0) {
    statusMessage.textContent = `${rejectedCount} unsupported file${rejectedCount === 1 ? "" : "s"} ignored. Choose JPEG, PNG or WebP images.`;
  }
});

outputFormat.addEventListener("change", () => {
  updateQualityControl();
});

quality.addEventListener("input", () => {
  qualityValue.textContent = `${quality.value}%`;
});

convertButton.addEventListener("click", async () => {
  const currentConversion = ++conversionId;

  const mimeType = outputFormat.value;
  const qualitySetting = Number(quality.value) / 100;

  convertButton.disabled = true;
  clearButton.disabled = true;

  conversionResults.hidden = true;
  resultsList.replaceChildren();

  selectedImages.forEach((image) => {
    if (image.convertedUrl) {
      URL.revokeObjectURL(image.convertedUrl);
    }

    image.convertedUrl = null;
    image.convertedBlob = null;
    image.outputName = null;
  });

  let successful = 0;
  let failed = 0;

  for (const image of selectedImages) {
    if (currentConversion !== conversionId) {
      return;
    }

    statusMessage.textContent = `Converting ${successful + failed + 1} of ${selectedImages.length} images...`;

    try {
      const blob = await convertImage(image, mimeType, qualitySetting);

      if (currentConversion !== conversionId) {
        return;
      }

      image.convertedBlob = blob;
      image.outputName = getOutputFilename(image.file.name, mimeType);
      image.convertedUrl = URL.createObjectURL(blob);

      resultsList.append(createResultCard(image));
      successful++;
    } catch (error) {
      console.error(`Failed to convert ${image.file.name}:`, error);
      failed++;
    }
  }

  if (currentConversion !== conversionId) {
    return;
  }

  conversionResults.hidden = successful === 0;

  statusMessage.textContent = `Conversion complete: ${successful} successful, ${failed} failed.`;

  convertButton.disabled = false;
  clearButton.disabled = false;
});

clearButton.addEventListener("click", () => {
  conversionId++;

  revokeResults();

  selectedImages = [];

  imageInput.value = "";
  imageList.replaceChildren();
  resultsList.replaceChildren();

  conversionResults.hidden = true;
  statusMessage.textContent = "";

  updateControls();
});

updateControls();
updateQualityControl();
