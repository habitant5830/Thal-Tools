const imageInput = document.getElementById("imageInput");
const clearButton = document.getElementById("clearButton");
const imageDetails = document.getElementById("imageDetails");
const imagePreview = document.getElementById("imagePreview");
const imageInformation = document.getElementById("imageInformation");
const metadataInformation = document.getElementById("metadataInformation");
const cleanButton = document.getElementById("cleanButton");
const statusMessage = document.getElementById("statusMessage");
const downloadLink = document.getElementById("downloadLink");
const cleaningReport = document.getElementById("cleaningReport");
const reportMetadataCount = document.getElementById("reportMetadataCount");
const reportOriginalSize = document.getElementById("reportOriginalSize");
const reportCleanedSize = document.getElementById("reportCleanedSize");
const reportMetadata = document.getElementById("reportMetadata");
const locationWarning = document.getElementById("locationWarning");
const locationWarningToggle = document.getElementById("locationWarningToggle");
const locationWarningDetails = document.getElementById(
  "locationWarningDetails",
);
const selectedFileName = document.getElementById("selectedFileName");

let selectedFile = null;
let previewUrl = null;
let cleanedUrl = null;
let loadedImage = null;
let detectedMetadata = [];
let metadataInspectionFailed = false;

function revokeImageUrls() {
  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = null;
  }

  if (cleanedUrl) {
    URL.revokeObjectURL(cleanedUrl);
    cleanedUrl = null;
  }
}

function addInformation(container, label, value) {
  const term = document.createElement("dt");
  const description = document.createElement("dd");

  term.textContent = label;
  description.textContent = value;

  container.append(term, description);
}

function resetTool(preserveFileInput = false) {
  revokeImageUrls();

  selectedFile = null;
  loadedImage = null;

  locationWarning.hidden = true;
  locationWarningDetails.hidden = true;
  locationWarningToggle.setAttribute("aria-expanded", "false");

  if (!preserveFileInput) {
    imageInput.value = "";
  }
  imagePreview.removeAttribute("src");
  imagePreview.hidden = true;

  selectedFileName.textContent = "No image selected";

  cleaningReport.hidden = true;
  reportMetadataCount.textContent = "";
  reportOriginalSize.textContent = "";
  reportCleanedSize.textContent = "";
  reportMetadata.replaceChildren();

  detectedMetadata = [];
  metadataInspectionFailed = false;

  imageDetails.hidden = true;
  imageInformation.replaceChildren();
  metadataInformation.replaceChildren();

  cleanButton.disabled = true;
  clearButton.disabled = true;

  downloadLink.hidden = true;
  downloadLink.removeAttribute("href");

  statusMessage.textContent = "";
}

imageInput.addEventListener("change", () => {
  const file = imageInput.files[0];

  resetTool(true);

  if (!file) return;

  const supportedTypes = ["image/jpeg", "image/png", "image/webp"];

  if (!supportedTypes.includes(file.type)) {
    statusMessage.textContent = "Please select a JPEG, PNG or WebP image.";

    return;
  }

  selectedFile = file;
  selectedFileName.textContent = file.name;
  previewUrl = URL.createObjectURL(file);

  const currentPreviewUrl = previewUrl;
  const image = new Image();

  image.onload = () => {
    if (previewUrl !== currentPreviewUrl) return;

    const width = image.naturalWidth;
    const height = image.naturalHeight;

    const maxDimension = 12000;
    const maxPixels = 40000000;

    if (
      width > maxDimension ||
      height > maxDimension ||
      width * height > maxPixels
    ) {
      statusMessage.textContent = "This image is too large to process safely.";

      revokeImageUrls();
      selectedFile = null;
      return;
    }

    loadedImage = image;

    imagePreview.src = currentPreviewUrl;
    imagePreview.hidden = false;

    imageInformation.replaceChildren();

    const formats = {
      "image/jpeg": "JPEG",
      "image/png": "PNG",
      "image/webp": "WebP",
    };

    addInformation(imageInformation, "Filename", file.name);
    addInformation(imageInformation, "Format", formats[file.type]);
    addInformation(
      imageInformation,
      "Dimensions",
      `${width} × ${height} pixels`,
    );
    addInformation(
      imageInformation,
      "File size",
      `${(file.size / 1024 / 1024).toFixed(2)} MB`,
    );

    imageDetails.hidden = false;
    clearButton.disabled = false;
    cleanButton.disabled = true;

    statusMessage.textContent = "Reading image metadata...";

    readImageMetadata(file)
      .then((metadata) => {
        if (previewUrl !== currentPreviewUrl) return;

        metadataInformation.replaceChildren();
        detectedMetadata = metadata;

        const hasLocationMetadata = metadata.some((item) =>
          /^(GPS —|IPTC — (City|State or province|Country)|XMP — (GPS|City|State|Country|Location))/i.test(
            item.label,
          ),
        );

        locationWarning.hidden = !hasLocationMetadata;
        locationWarningDetails.hidden = true;
        locationWarningToggle.setAttribute("aria-expanded", "false");

        if (metadata.length === 0) {
          addInformation(
            metadataInformation,
            "Result",
            "No supported metadata fields detected.",
          );
        } else {
          for (const item of metadata) {
            addInformation(metadataInformation, item.label, item.value);
          }
        }

        statusMessage.textContent = "Image loaded and inspected.";
        cleanButton.disabled = false;
      })
      .catch(() => {
        if (previewUrl !== currentPreviewUrl) return;

        detectedMetadata = [];
        metadataInspectionFailed = true;

        metadataInformation.replaceChildren();

        addInformation(
          metadataInformation,
          "Result",
          "Metadata inspection failed.",
        );

        statusMessage.textContent =
          "Image loaded, but metadata inspection failed.";

        cleanButton.disabled = false;
      });
  };

  image.onerror = () => {
    if (previewUrl !== currentPreviewUrl) return;

    statusMessage.textContent = "Could not read this image.";
    resetTool();
  };

  image.src = currentPreviewUrl;
});

clearButton.addEventListener("click", resetTool);

cleanButton.addEventListener("click", () => {
  if (!selectedFile || !loadedImage || !previewUrl) return;

  cleanButton.disabled = true;
  downloadLink.hidden = true;

  if (cleanedUrl) {
    URL.revokeObjectURL(cleanedUrl);
    cleanedUrl = null;
  }

  statusMessage.textContent = "Cleaning image...";

  const currentPreviewUrl = previewUrl;
  const file = selectedFile;

  const canvas = document.createElement("canvas");
  canvas.width = loadedImage.naturalWidth;
  canvas.height = loadedImage.naturalHeight;

  const context = canvas.getContext("2d");

  if (!context) {
    statusMessage.textContent = "Could not process this image.";
    cleanButton.disabled = false;
    return;
  }

  context.drawImage(loadedImage, 0, 0);

  canvas.toBlob((blob) => {
    if (previewUrl !== currentPreviewUrl) return;

    if (!blob) {
      statusMessage.textContent = "Could not process this image.";
      cleanButton.disabled = false;
      return;
    }

    const extensions = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
    };

    const extension = extensions[blob.type];

    if (!extension) {
      statusMessage.textContent =
        "Your browser could not export this image in a supported format.";

      cleanButton.disabled = false;
      return;
    }

    cleanedUrl = URL.createObjectURL(blob);

    const originalSize = (file.size / 1024 / 1024).toFixed(2);
    const cleanedSize = (blob.size / 1024 / 1024).toFixed(2);
    const originalName = file.name.replace(/\.[^.]+$/, "");

    downloadLink.href = cleanedUrl;
    downloadLink.download = `${originalName}-cleaned.${extension}`;
    downloadLink.hidden = false;

    reportMetadataCount.textContent = metadataInspectionFailed
      ? "Unavailable"
      : detectedMetadata.length;

    reportOriginalSize.textContent = `${originalSize} MB`;

    reportCleanedSize.textContent = `${cleanedSize} MB`;

    reportMetadata.replaceChildren();

    if (metadataInspectionFailed) {
      addInformation(
        reportMetadata,
        "Result",
        "Inspection failed. Metadata could not be assessed.",
      );
    } else if (detectedMetadata.length === 0) {
      addInformation(
        reportMetadata,
        "Result",
        "No supported metadata fields were detected.",
      );
    } else {
      for (const item of detectedMetadata) {
        addInformation(reportMetadata, item.label, item.value);
      }
    }

    cleaningReport.hidden = false;

    statusMessage.textContent = `Image cleaned · Original: ${originalSize} MB · Cleaned: ${cleanedSize} MB`;

    cleanButton.disabled = false;
  }, file.type);
});

locationWarningToggle.addEventListener("click", () => {
  const isExpanded =
    locationWarningToggle.getAttribute("aria-expanded") === "true";

  locationWarningToggle.setAttribute("aria-expanded", String(!isExpanded));

  locationWarningDetails.hidden = isExpanded;
});
