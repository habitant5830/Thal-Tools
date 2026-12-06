const imageInput = document.getElementById("imageInput");
const imagePreview = document.getElementById("imagePreview");
const statusMessage = document.getElementById("statusMessage");
const downloadLink = document.getElementById("downloadLink");

let previewUrl = null;
let cleanedUrl = null;

imageInput.addEventListener("change", () => {
  const file = imageInput.files[0];

  if (!file) return;

  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = null;
  }

  if (cleanedUrl) {
    URL.revokeObjectURL(cleanedUrl);
    cleanedUrl = null;
  }

  imagePreview.hidden = true;
  downloadLink.hidden = true;

  const supportedTypes = ["image/jpeg", "image/png", "image/webp"];

  if (!supportedTypes.includes(file.type)) {
    statusMessage.textContent = "Please select a JPEG, PNG or WebP image.";

    imageInput.value = "";
    return;
  }

  previewUrl = URL.createObjectURL(file);

  const currentPreviewUrl = previewUrl;

  imagePreview.src = previewUrl;
  imagePreview.hidden = false;

  statusMessage.textContent = `Selected: ${file.name}`;

  const image = new Image();

  image.onload = () => {
    if (previewUrl !== currentPreviewUrl) return;

    const maxDimension = 12000;
    const maxPixels = 40000000;

    const width = image.naturalWidth;
    const height = image.naturalHeight;

    if (
      width > maxDimension ||
      height > maxDimension ||
      width * height > maxPixels
    ) {
      statusMessage.textContent = "This image is too large to process safely.";

      imagePreview.hidden = true;
      return;
    }

    const fileSize = (file.size / 1024 / 1024).toFixed(2);

    statusMessage.textContent = `${file.name} · ${width} × ${height} · ${fileSize} MB`;

    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;

    const context = canvas.getContext("2d");

    if (!context) {
      statusMessage.textContent = "Could not process this image.";
      return;
    }

    context.drawImage(image, 0, 0);

    canvas.toBlob((blob) => {
      if (previewUrl !== currentPreviewUrl) return;

      if (!blob) {
        statusMessage.textContent = "Could not process this image.";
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
        return;
      }

      cleanedUrl = URL.createObjectURL(blob);

      const cleanedFileSize = (blob.size / 1024 / 1024).toFixed(2);
      const originalName = file.name.replace(/\.[^.]+$/, "");

      downloadLink.href = cleanedUrl;
      downloadLink.download = `cleaned-${originalName}.${extension}`;
      downloadLink.hidden = false;

      statusMessage.textContent = `Image cleaned · Original: ${fileSize} MB · Cleaned: ${cleanedFileSize} MB`;
    }, file.type);
  };

  image.onerror = () => {
    if (previewUrl !== currentPreviewUrl) return;

    statusMessage.textContent = "Could not read this image.";
  };

  image.src = previewUrl;
});
