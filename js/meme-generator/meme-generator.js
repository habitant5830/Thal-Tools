const imageInput = document.getElementById("imageInput");
const clearButton = document.getElementById("clearButton");
const imageGallery = document.getElementById("imageGallery");
const imageCount = document.getElementById("imageCount");

const memeMode = document.getElementById("memeMode");
const memeLayout = document.getElementById("memeLayout");
const layoutControls = document.getElementById("layoutControls");
const imageTransformControls = document.getElementById(
  "imageTransformControls",
);
const imageFit = document.getElementById("imageFit");
const imageScale = document.getElementById("imageScale");
const imageScaleValue = document.getElementById("imageScaleValue");
const rotateLeftButton = document.getElementById("rotateLeftButton");
const rotateRightButton = document.getElementById("rotateRightButton");
const moveImageLeftButton = document.getElementById("moveImageLeftButton");
const moveImageRightButton = document.getElementById("moveImageRightButton");

const captionScope = document.getElementById("captionScope");

const topCaptionPosition = document.getElementById("topCaptionPosition");
const bottomCaptionPosition = document.getElementById("bottomCaptionPosition");

const topCaptionOffset = document.getElementById("topCaptionOffset");
const bottomCaptionOffset = document.getElementById("bottomCaptionOffset");

const topCaptionCustom = document.getElementById("topCaptionCustom");
const bottomCaptionCustom = document.getElementById("bottomCaptionCustom");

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

const compositionCaptions = {
  top: {
    text: "",
    position: "top",
    offset: 15,
  },
  bottom: {
    text: "",
    position: "bottom",
    offset: 85,
  },
};

function getActiveCaptions() {
  if (captionScope.value === "selected" && images[selectedIndex]) {
    return images[selectedIndex].captions;
  }

  return compositionCaptions;
}

function syncCaptionControls() {
  const captions = getActiveCaptions();

  topText.value = captions.top.text;
  bottomText.value = captions.bottom.text;

  topCaptionPosition.value = captions.top.position;
  bottomCaptionPosition.value = captions.bottom.position;

  topCaptionOffset.value = captions.top.offset;
  bottomCaptionOffset.value = captions.bottom.offset;

  topCaptionCustom.hidden = captions.top.position !== "custom";
  bottomCaptionCustom.hidden = captions.bottom.position !== "custom";
}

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

  imageTransformControls.hidden = !hasImages;

  if (hasImages && images[selectedIndex]) {
    const item = images[selectedIndex];

    imageFit.value = item.fit;
    imageScale.value = item.scale;
    imageScaleValue.textContent = `${Math.round(item.scale * 100)}%`;
  }

  removeImageButton.disabled = !hasImages;
  rotateLeftButton.disabled = !hasImages;
  rotateRightButton.disabled = !hasImages;
  moveImageLeftButton.disabled = !hasImages || selectedIndex <= 0;

  moveImageRightButton.disabled =
    !hasImages || selectedIndex >= images.length - 1;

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
        fit: "crop",
        scale: 1,
        rotation: 0,
        offsetX: 0,
        offsetY: 0,
        captions: {
          top: {
            text: "",
            position: "top",
            offset: 15,
          },
          bottom: {
            text: "",
            position: "bottom",
            offset: 85,
          },
        },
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
      syncCaptionControls();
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

  selectedIndex = images.length
    ? Math.min(selectedIndex, images.length - 1)
    : -1;

  renderGallery();
  updateControls();
  renderMeme();

  updateStatus(`${removedImage.file.name} removed.`);
}

function moveSelectedImage(direction) {
  const newIndex = selectedIndex + direction;

  if (newIndex < 0 || newIndex >= images.length) {
    return;
  }

  const [item] = images.splice(selectedIndex, 1);
  images.splice(newIndex, 0, item);

  selectedIndex = newIndex;

  renderGallery();
  updateControls();
  renderMeme();
}

function getImagesForRendering() {
  if (memeMode.value === "individual") {
    const selectedImage = images[selectedIndex];

    return selectedImage ? [selectedImage] : [];
  }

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

function drawImage(image, rect, item) {
  const gap = PANEL_GAP / 2;

  const x = rect.x + gap;
  const y = rect.y + gap;
  const width = rect.width - PANEL_GAP;
  const height = rect.height - PANEL_GAP;

  const sourceWidth = image.naturalWidth;
  const sourceHeight = image.naturalHeight;

  const scaleX = width / sourceWidth;
  const scaleY = height / sourceHeight;

  const baseScale =
    item.fit === "fit" ? Math.min(scaleX, scaleY) : Math.max(scaleX, scaleY);

  const scale = baseScale * item.scale;

  const drawWidth = sourceWidth * scale;
  const drawHeight = sourceHeight * scale;

  const centerX = x + width / 2 + item.offsetX;
  const centerY = y + height / 2 + item.offsetY;

  ctx.save();

  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();

  ctx.translate(centerX, centerY);
  ctx.rotate((item.rotation * Math.PI) / 180);

  ctx.drawImage(image, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);

  ctx.restore();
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

function drawCaption(text, settings, rect) {
  if (!text.trim()) {
    return;
  }

  const size = Number(fontSize.value);
  const lineHeight = size * 1.2;
  const margin = rect.height * 0.05;
  const maxWidth = rect.width * 0.9;

  const lines = wrapText(text, maxWidth, size);
  const blockHeight = (lines.length - 1) * lineHeight;

  let centerY;

  switch (settings.position) {
    case "top":
      centerY = rect.y + margin + size / 2 + blockHeight / 2;
      break;

    case "center":
      centerY = rect.y + rect.height / 2;
      break;

    case "bottom":
      centerY = rect.y + rect.height - margin - size / 2 - blockHeight / 2;
      break;

    case "custom":
      centerY = rect.y + rect.height * (settings.offset / 100);
      break;

    default:
      centerY = rect.y + rect.height / 2;
  }

  const firstY = centerY - blockHeight / 2;

  ctx.save();

  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.width, rect.height);
  ctx.clip();

  ctx.font = `bold ${size}px Impact, Haettenschweiler, "Arial Narrow Bold", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(5, size * 0.12);

  ctx.strokeStyle = outlineColor.value;
  ctx.fillStyle = textColor.value;

  lines.forEach((line, index) => {
    const y = firstY + index * lineHeight;
    const x = rect.x + rect.width / 2;

    ctx.strokeText(line, x, y, maxWidth);
    ctx.fillText(line, x, y, maxWidth);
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
    drawImage(item.image, rectangles[index], item);
  });

  if (captionScope.value === "composition") {
    const canvasRect = {
      x: 0,
      y: 0,
      width: WIDTH,
      height: HEIGHT,
    };

    drawCaption(
      compositionCaptions.top.text,
      compositionCaptions.top,
      canvasRect,
    );
    drawCaption(
      compositionCaptions.bottom.text,
      compositionCaptions.bottom,
      canvasRect,
    );
  } else {
    selectedImages.forEach((item, index) => {
      const originalIndex = images.indexOf(item);
      const captions = item.captions;

      drawCaption(captions.top.text, captions.top, rectangles[index]);
      drawCaption(captions.bottom.text, captions.bottom, rectangles[index]);
    });
  }

  updateControls();
}

function resetCaptions() {
  const captions = getActiveCaptions();

  captions.top.text = "";
  captions.top.position = "top";
  captions.top.offset = 15;

  captions.bottom.text = "";
  captions.bottom.position = "bottom";
  captions.bottom.offset = 85;

  fontSize.value = 64;
  fontSizeValue.textContent = "64 px";

  textColor.value = "#ffffff";
  outlineColor.value = "#000000";

  syncCaptionControls();
  renderMeme();

  updateStatus("Captions reset.");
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

topText.addEventListener("input", () => {
  getActiveCaptions().top.text = topText.value;
  renderMeme();
});

bottomText.addEventListener("input", () => {
  getActiveCaptions().bottom.text = bottomText.value;
  renderMeme();
});

fontSize.addEventListener("input", () => {
  fontSizeValue.textContent = `${fontSize.value} px`;
  renderMeme();
});

textColor.addEventListener("input", renderMeme);
outlineColor.addEventListener("input", renderMeme);

removeImageButton.addEventListener("click", removeSelectedImage);

resetTextButton.addEventListener("click", resetCaptions);

downloadButton.addEventListener("click", downloadMeme);

imageFit.addEventListener("change", () => {
  if (!images[selectedIndex]) return;

  images[selectedIndex].fit = imageFit.value;
  renderMeme();
});

imageScale.addEventListener("input", () => {
  if (!images[selectedIndex]) return;

  const scale = Number(imageScale.value);

  images[selectedIndex].scale = scale;
  imageScaleValue.textContent = `${Math.round(scale * 100)}%`;

  renderMeme();
});
imageFit.addEventListener("change", () => {
  if (!images[selectedIndex]) return;

  images[selectedIndex].fit = imageFit.value;
  renderMeme();
});

imageScale.addEventListener("input", () => {
  if (!images[selectedIndex]) return;

  const scale = Number(imageScale.value);

  images[selectedIndex].scale = scale;
  imageScaleValue.textContent = `${Math.round(scale * 100)}%`;

  renderMeme();
});
imageFit.addEventListener("change", () => {
  if (!images[selectedIndex]) return;

  images[selectedIndex].fit = imageFit.value;
  renderMeme();
});

imageScale.addEventListener("input", () => {
  if (!images[selectedIndex]) return;

  const scale = Number(imageScale.value);

  images[selectedIndex].scale = scale;
  imageScaleValue.textContent = `${Math.round(scale * 100)}%`;

  renderMeme();
});

rotateLeftButton.addEventListener("click", () => {
  if (!images[selectedIndex]) return;

  images[selectedIndex].rotation =
    (images[selectedIndex].rotation - 90 + 360) % 360;

  renderMeme();
});

rotateRightButton.addEventListener("click", () => {
  if (!images[selectedIndex]) return;

  images[selectedIndex].rotation = (images[selectedIndex].rotation + 90) % 360;

  renderMeme();
});

moveImageLeftButton.addEventListener("click", () => {
  moveSelectedImage(-1);
});

moveImageRightButton.addEventListener("click", () => {
  moveSelectedImage(1);
});

captionScope.addEventListener("change", () => {
  syncCaptionControls();
  renderMeme();
});

topCaptionPosition.addEventListener("change", () => {
  const captions = getActiveCaptions();
  captions.top.position = topCaptionPosition.value;

  topCaptionCustom.hidden = captions.top.position !== "custom";
  renderMeme();
});

bottomCaptionPosition.addEventListener("change", () => {
  const captions = getActiveCaptions();
  captions.bottom.position = bottomCaptionPosition.value;

  bottomCaptionCustom.hidden = captions.bottom.position !== "custom";
  renderMeme();
});

topCaptionOffset.addEventListener("input", () => {
  getActiveCaptions().top.offset = Number(topCaptionOffset.value);
  renderMeme();
});

bottomCaptionOffset.addEventListener("input", () => {
  getActiveCaptions().bottom.offset = Number(bottomCaptionOffset.value);
  renderMeme();
});

// Initial state

renderGallery();
updateControls();
