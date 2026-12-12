const imageInput = document.getElementById("imageInput");
const clearButton = document.getElementById("clearButton");
const imageGallery = document.getElementById("imageGallery");
const imageCount = document.getElementById("imageCount");

const memeMode = document.getElementById("memeMode");
const memeLayout = document.getElementById("memeLayout");
const layoutControls = document.getElementById("layoutControls");

const topText = document.getElementById("topText");
const bottomText = document.getElementById("bottomText");
const fontSize = document.getElementById("fontSize");
const fontSizeValue = document.getElementById("fontSizeValue");
const textColor = document.getElementById("textColor");
const outlineColor = document.getElementById("outlineColor");

const removeImageButton = document.getElementById("removeImageButton");
const resetTextButton = document.getElementById("resetTextButton");

const canvas = document.getElementById("memeCanvas");
const ctx = canvas.getContext("2d");

const canvasPlaceholder = document.getElementById("canvasPlaceholder");
const exportFormat = document.getElementById("exportFormat");
const downloadButton = document.getElementById("downloadButton");
const memeStatus = document.getElementById("memeStatus");

const WIDTH = 1200;
const HEIGHT = 1200;
const PANEL_GAP = 8;

let images = [];
let selectedIndex = 0;

canvas.width = WIDTH;
canvas.height = HEIGHT;

function updateStatus(message) {
  memeStatus.textContent = message;
}

function updateControls() {
  const hasImages = images.length > 0;

  clearButton.disabled = !hasImages;
  removeImageButton.disabled = !hasImages;
  downloadButton.disabled = !hasImages;

  imageCount.textContent = hasImages
    ? `${images.length} image${images.length === 1 ? "" : "s"} selected`
    : "No images selected";

  canvas.hidden = !hasImages;
  canvasPlaceholder.hidden = hasImages;

  layoutControls.hidden = !hasImages || memeMode.value !== "combined";

  removeImageButton.disabled = !hasImages;

  if (!hasImages) {
    updateStatus("");
  }
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
      resolve({
        file,
        image,
        url,
      });
    };

    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Could not load ${file.name}`));
    };

    image.src = url;
  });
}

async function addImages(files) {
  const selectedFiles = Array.from(files).filter((file) =>
    file.type.startsWith("image/"),
  );

  if (!selectedFiles.length) {
    updateStatus("Please select valid image files.");
    return;
  }

  let added = 0;
  let failed = 0;

  updateStatus("Loading images...");

  for (const file of selectedFiles) {
    try {
      const loadedImage = await loadImage(file);
      images.push(loadedImage);
      added++;
    } catch {
      failed++;
    }
  }

  if (images.length && added > 0) {
    selectedIndex = images.length - added;
  }

  renderGallery();
  updateControls();
  renderMeme();

  if (failed) {
    updateStatus(
      `${added} image(s) added. ${failed} image(s) could not be loaded.`,
    );
  } else {
    updateStatus(`${added} image(s) added successfully.`);
  }

  imageInput.value = "";
}

function renderGallery() {
  imageGallery.replaceChildren();

  images.forEach((item, index) => {
    const wrapper = document.createElement("div");
    wrapper.className = "meme-gallery-item";
    wrapper.classList.toggle("selected", index === selectedIndex);

    const selectButton = document.createElement("button");
    selectButton.type = "button";
    selectButton.className = "meme-gallery-select";
    selectButton.setAttribute("aria-pressed", String(index === selectedIndex));
    selectButton.setAttribute("aria-label", `Select ${item.file.name}`);

    const thumbnail = document.createElement("img");
    thumbnail.src = item.url;
    thumbnail.alt = "";

    const filename = document.createElement("span");
    filename.textContent = item.file.name;

    selectButton.append(thumbnail, filename);

    selectButton.addEventListener("click", () => {
      selectedIndex = index;
      renderGallery();
      updateControls();
      renderMeme();
    });

    wrapper.appendChild(selectButton);
    imageGallery.appendChild(wrapper);
  });

  const addButton = document.createElement("button");
  addButton.type = "button";
  addButton.className = "meme-gallery-add";
  addButton.setAttribute("aria-label", "Add images");
  addButton.innerHTML = `
    <span class="meme-gallery-add-icon" aria-hidden="true">+</span>
    <span>Add image</span>
  `;

  addButton.addEventListener("click", () => {
    imageInput.click();
  });

  imageGallery.appendChild(addButton);
}

function removeSelectedImage() {
  if (selectedIndex < 0 || selectedIndex >= images.length) {
    updateStatus("Select an image to remove.");
    return;
  }

  const removedImage = images[selectedIndex];

  URL.revokeObjectURL(removedImage.url);
  images.splice(selectedIndex, 1);

  if (images.length === 0) {
    selectedIndex = -1;
  } else {
    selectedIndex = Math.min(selectedIndex, images.length - 1);
  }

  renderGallery();
  updateControls();
  renderMeme();

  updateStatus(`${removedImage.file.name} removed.`);
}

function getImagesForRendering() {
  return images;
}

function getPanelRects(count) {
  if (count <= 0) {
    return [];
  }

  if (count === 1) {
    return [
      {
        x: 0,
        y: 0,
        width: WIDTH,
        height: HEIGHT,
      },
    ];
  }

  const layout = memeLayout.value;

  if (layout === "columns") {
    const width = WIDTH / count;

    return Array.from({ length: count }, (_, index) => ({
      x: index * width,
      y: 0,
      width,
      height: HEIGHT,
    }));
  }

  if (layout === "rows") {
    const height = HEIGHT / count;

    return Array.from({ length: count }, (_, index) => ({
      x: 0,
      y: index * height,
      width: WIDTH,
      height,
    }));
  }

  if (layout === "auto" && count === 2) {
    return [
      {
        x: 0,
        y: 0,
        width: WIDTH / 2,
        height: HEIGHT,
      },
      {
        x: WIDTH / 2,
        y: 0,
        width: WIDTH / 2,
        height: HEIGHT,
      },
    ];
  }

  if (layout === "auto" && count === 3) {
    return [
      {
        x: 0,
        y: 0,
        width: WIDTH / 2,
        height: HEIGHT / 2,
      },
      {
        x: WIDTH / 2,
        y: 0,
        width: WIDTH / 2,
        height: HEIGHT / 2,
      },
      {
        x: 0,
        y: HEIGHT / 2,
        width: WIDTH,
        height: HEIGHT / 2,
      },
    ];
  }

  const columns = layout === "grid" ? Math.ceil(Math.sqrt(count)) : 2;

  const rows = Math.ceil(count / columns);

  const width = WIDTH / columns;
  const height = HEIGHT / rows;

  return Array.from({ length: count }, (_, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);

    return {
      x: column * width,
      y: row * height,
      width,
      height,
    };
  });
}

function drawImageCover(image, rect) {
  const sourceWidth = image.naturalWidth;
  const sourceHeight = image.naturalHeight;

  const sourceRatio = sourceWidth / sourceHeight;
  const targetRatio = rect.width / rect.height;

  let cropWidth = sourceWidth;
  let cropHeight = sourceHeight;

  if (sourceRatio > targetRatio) {
    cropWidth = sourceHeight * targetRatio;
  } else {
    cropHeight = sourceWidth / targetRatio;
  }

  const sourceX = (sourceWidth - cropWidth) / 2;
  const sourceY = (sourceHeight - cropHeight) / 2;

  const gap = PANEL_GAP / 2;

  ctx.drawImage(
    image,
    sourceX,
    sourceY,
    cropWidth,
    cropHeight,
    rect.x + gap,
    rect.y + gap,
    rect.width - PANEL_GAP,
    rect.height - PANEL_GAP,
  );
}

function wrapText(text, maxWidth, size) {
  ctx.font = `bold ${size}px Impact, Haettenschweiler, "Arial Narrow Bold", sans-serif`;

  const words = text.split(/\s+/);
  const lines = [];
  let line = "";

  for (const word of words) {
    const testLine = line ? `${line} ${word}` : word;

    if (line && ctx.measureText(testLine).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = testLine;
    }
  }

  if (line) {
    lines.push(line);
  }

  return lines;
}

function drawCaption(text, position) {
  if (!text.trim()) {
    return;
  }

  const size = Number(fontSize.value);
  const lineHeight = size * 1.2;
  const maxWidth = WIDTH - 100;

  const lines = wrapText(text, maxWidth, size);

  ctx.save();

  ctx.font = `bold ${size}px Impact, Haettenschweiler, "Arial Narrow Bold", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(5, size * 0.12);

  ctx.strokeStyle = outlineColor.value;
  ctx.fillStyle = textColor.value;

  const firstY =
    position === "top"
      ? 65 + size / 2
      : HEIGHT - 65 - (lines.length - 1) * lineHeight - size / 2;

  lines.forEach((line, index) => {
    const y = firstY + index * lineHeight;

    ctx.strokeText(line, WIDTH / 2, y, maxWidth);
    ctx.fillText(line, WIDTH / 2, y, maxWidth);
  });

  ctx.restore();
}

function renderMeme() {
  const selectedImages = getImagesForRendering();

  if (!selectedImages.length) {
    updateControls();
    return;
  }

  ctx.clearRect(0, 0, WIDTH, HEIGHT);

  ctx.fillStyle = "#111111";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const rectangles = getPanelRects(selectedImages.length);

  selectedImages.forEach((item, index) => {
    drawImageCover(item.image, rectangles[index]);
  });

  drawCaption(topText.value, "top");
  drawCaption(bottomText.value, "bottom");

  updateControls();
}

function resetCaptions() {
  topText.value = "";
  bottomText.value = "";
  fontSize.value = 64;
  fontSizeValue.textContent = "64 px";

  textColor.value = "#ffffff";
  outlineColor.value = "#000000";

  renderMeme();
  updateStatus("Captions reset.");
}

function removeSelectedImage() {
  if (!images.length || memeMode.value !== "individual") {
    return;
  }

  const removed = images.splice(selectedIndex, 1)[0];

  URL.revokeObjectURL(removed.url);

  selectedIndex = Math.min(selectedIndex, Math.max(0, images.length - 1));

  renderGallery();
  updateControls();
  renderMeme();

  updateStatus("Image removed.");
}

function clearImages() {
  images.forEach((item) => {
    URL.revokeObjectURL(item.url);
  });

  images = [];
  selectedIndex = 0;

  renderGallery();
  updateControls();
  renderMeme();

  updateStatus("All images cleared.");
}

function createFilename() {
  let name = "thal-meme";

  if (memeMode.value === "individual" && images[selectedIndex]) {
    name = images[selectedIndex].file.name.replace(/\.[^.]+$/, "");
  }

  name = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  return `${name || "thal-meme"}.${exportFormat.value === "image/png" ? "png" : "jpg"}`;
}

function downloadMeme() {
  if (!images.length) {
    return;
  }

  const format = exportFormat.value;

  try {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          updateStatus("Could not generate the image.");
          return;
        }

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = createFilename();

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(() => {
          URL.revokeObjectURL(url);
        }, 1000);

        updateStatus("Meme downloaded successfully.");
      },
      format,
      format === "image/jpeg" ? 0.95 : undefined,
    );
  } catch {
    updateStatus("Export failed. Please try another image format.");
  }
}

// Event listeners

imageInput.addEventListener("change", (event) => {
  addImages(event.target.files);
});

clearButton.addEventListener("click", clearImages);

removeImageButton.addEventListener("click", removeSelectedImage);

memeMode.addEventListener("change", () => {
  updateControls();
  renderMeme();

  updateStatus(
    memeMode.value === "individual"
      ? "Individual meme mode selected."
      : "Combined meme mode selected.",
  );
});

memeLayout.addEventListener("change", renderMeme);

topText.addEventListener("input", renderMeme);
bottomText.addEventListener("input", renderMeme);

fontSize.addEventListener("input", () => {
  fontSizeValue.textContent = `${fontSize.value} px`;
  renderMeme();
});

textColor.addEventListener("input", renderMeme);
outlineColor.addEventListener("input", renderMeme);

removeImageButton.addEventListener("click", removeSelectedImage);

resetTextButton.addEventListener("click", resetCaptions);

downloadButton.addEventListener("click", downloadMeme);

// Initial state

renderGallery();
updateControls();
