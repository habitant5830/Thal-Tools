const fileInput = document.getElementById("fileInput");
const fileList = document.getElementById("fileList");
const fileCount = document.getElementById("fileCount");
const clearButton = document.getElementById("clearButton");
const compressButton = document.getElementById("compressButton");
const downloadAllButton = document.getElementById("downloadAllButton");
const compressionLevel = document.getElementById("compressionLevel");
const compressionDescription = document.getElementById(
  "compressionDescription",
);
const outputHandling = document.getElementById("outputHandling");
const compressorStatus = document.getElementById("compressorStatus");
const uploadArea = document.getElementById("uploadArea");
const chooseFilesButton = document.getElementById("chooseFilesButton");
const resultsPlaceholder = document.getElementById("resultsPlaceholder");
const resultsList = document.getElementById("resultsList");
const pdfImageOptimization = document.getElementById("pdfImageOptimization");
const pdfImageQuality = document.getElementById("pdfImageQuality");

const supportedFormats = {
  pdf: "PDF",
  zip: "ZIP Archive",
  docx: "Word Document",
  pptx: "PowerPoint Presentation",
  xlsx: "Excel Spreadsheet",
  odt: "OpenDocument Text",
  ods: "OpenDocument Spreadsheet",
  odp: "OpenDocument Presentation",
  epub: "EPUB Ebook",
};

const compressionLevels = {
  light: 1,
  balanced: 6,
  strong: 9,
};

const compressionDescriptions = {
  light: "Light compression for ZIP-based documents.",
  balanced: "Balanced compression for ZIP-based documents.",
  strong: "Maximum compression for ZIP-based documents.",
};

const MAX_INPUT_SIZE = 100 * 1024 * 1024;
const MAX_EXPANDED_SIZE = 250 * 1024 * 1024;
const MAX_ARCHIVE_ENTRIES = 3000;

let selectedFiles = [];
let results = [];
let isProcessing = false;
let pdfWorker = null;
let pdfImageWorker = null;

function optimizePdf(input) {
  return new Promise((resolve, reject) => {
    if (!pdfWorker) {
      pdfWorker = new Worker("/js/document-compressor/pdf-worker.js", {
        type: "module",
      });
    }

    const worker = pdfWorker;

    function cleanup() {
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
    }

    function onMessage(event) {
      cleanup();

      if (event.data.error) {
        reject(new Error(event.data.error));
        return;
      }

      resolve(event.data);
    }

    function onError(event) {
      cleanup();
      worker.terminate();
      pdfWorker = null;

      reject(new Error(event.message || "PDF processing failed."));
    }

    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError, { once: true });

    try {
      worker.postMessage(input, [input]);
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
}

function optimizePdfImages(input, quality) {
  return new Promise((resolve, reject) => {
    if (!pdfImageWorker) {
      pdfImageWorker = new Worker(
        "/js/document-compressor/pdf-image-worker.js",
        { type: "module" },
      );
    }

    const worker = pdfImageWorker;

    function cleanup() {
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
    }

    function onMessage(event) {
      cleanup();

      if (event.data.error) {
        reject(new Error(event.data.error));
        return;
      }

      resolve(event.data);
    }

    function onError(event) {
      cleanup();
      worker.terminate();
      pdfImageWorker = null;

      reject(new Error(event.message || "PDF image optimization failed."));
    }

    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError, { once: true });

    try {
      worker.postMessage({ buffer: input, quality }, [input]);
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
}

function getFileExtension(filename) {
  const lastDot = filename.lastIndexOf(".");
  return lastDot === -1 ? "" : filename.slice(lastDot + 1).toLowerCase();
}

function getFileFormat(file) {
  return supportedFormats[getFileExtension(file.name)] || null;
}

function formatFileSize(bytes) {
  if (bytes === 0) return "0 Bytes";

  const units = ["Bytes", "KB", "MB", "GB"];
  const index = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1,
  );

  return `${(bytes / Math.pow(1024, index)).toFixed(index === 0 ? 0 : 2)} ${units[index]}`;
}

function clearResults() {
  results.forEach((result) => {
    if (result.url) {
      URL.revokeObjectURL(result.url);
    }
  });

  results = [];
  resultsList.replaceChildren();
  resultsList.hidden = true;
  resultsPlaceholder.hidden = false;
  downloadAllButton.disabled = true;
}

function updateInterface() {
  fileList.replaceChildren();

  if (selectedFiles.length === 0) {
    const emptyMessage = document.createElement("p");
    emptyMessage.className = "compressor-empty-list";
    emptyMessage.textContent = "Your selected documents will appear here.";
    fileList.appendChild(emptyMessage);
  }

  selectedFiles.forEach((file, index) => {
    const item = document.createElement("div");
    item.className = "compressor-file-item";

    const details = document.createElement("div");
    details.className = "compressor-file-details";

    const name = document.createElement("strong");
    name.className = "compressor-file-name";
    name.textContent = file.name;

    const metadata = document.createElement("p");
    metadata.className = "compressor-file-metadata";
    metadata.textContent = `${getFileFormat(file)} · ${formatFileSize(file.size)}`;

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "compressor-remove-button";
    removeButton.textContent = "Remove";
    removeButton.disabled = isProcessing;
    removeButton.setAttribute("aria-label", `Remove ${file.name}`);

    removeButton.addEventListener("click", () => removeFile(index));

    details.append(name, metadata);
    item.append(details, removeButton);
    fileList.appendChild(item);
  });

  const count = selectedFiles.length;

  fileCount.textContent =
    count === 0
      ? "No files selected"
      : `${count} ${count === 1 ? "file" : "files"} selected`;

  fileInput.disabled = isProcessing;
  chooseFilesButton.disabled = isProcessing;
  clearButton.disabled = count === 0 || isProcessing;
  compressButton.disabled = count === 0 || isProcessing;
}

function addFiles(files) {
  let added = 0;
  let rejected = 0;

  for (const file of files) {
    if (!getFileFormat(file)) {
      rejected++;
      continue;
    }

    const duplicate = selectedFiles.some(
      (existing) =>
        existing.name === file.name &&
        existing.size === file.size &&
        existing.lastModified === file.lastModified,
    );

    if (duplicate) continue;

    selectedFiles.push(file);
    added++;
  }

  if (added > 0) {
    clearResults();
  }

  updateInterface();

  if (added && rejected) {
    compressorStatus.textContent = `${added} supported files added. ${rejected} unsupported files skipped.`;
  } else if (added) {
    compressorStatus.textContent = `${added} ${added === 1 ? "file" : "files"} added.`;
  } else if (rejected) {
    compressorStatus.textContent =
      "Unsupported file format. Please select a supported document.";
  } else {
    compressorStatus.textContent = "These files are already selected.";
  }
}

function removeFile(index) {
  if (isProcessing) return;

  selectedFiles.splice(index, 1);
  clearResults();
  updateInterface();

  compressorStatus.textContent = "File removed.";
}

function clearFiles() {
  if (isProcessing) return;

  selectedFiles = [];
  fileInput.value = "";

  clearResults();
  updateInterface();

  compressorStatus.textContent = "All selected files cleared.";
}

function unzipArchive(data) {
  return new Promise((resolve, reject) => {
    let entryCount = 0;
    let expandedSize = 0;
    let limitExceeded = false;

    try {
      fflate.unzip(
        data,
        {
          filter(file) {
            entryCount++;

            if (entryCount > MAX_ARCHIVE_ENTRIES) {
              limitExceeded = true;
              return false;
            }

            const size = Number(file.originalSize ?? file.size ?? 0);

            expandedSize += size;

            if (expandedSize > MAX_EXPANDED_SIZE) {
              limitExceeded = true;
              return false;
            }

            return true;
          },
        },
        (error, files) => {
          if (error) {
            reject(error);
            return;
          }

          if (limitExceeded) {
            reject(new Error("Archive exceeds the processing safety limits."));
            return;
          }

          if (!files || Object.keys(files).length === 0) {
            reject(new Error("The archive contains no readable files."));
            return;
          }

          resolve(files);
        },
      );
    } catch (error) {
      reject(error);
    }
  });
}

function zipArchive(files, level) {
  return new Promise((resolve, reject) => {
    try {
      fflate.zip(files, { level }, (error, data) => {
        if (error) {
          reject(error);
          return;
        }

        resolve(data);
      });
    } catch (error) {
      reject(error);
    }
  });
}

function isAlreadyCompressed(filename) {
  return /\.(png|jpe?g|gif|webp|avif|mp3|mp4|mkv|pdf|zip|gz|bz2|xz|7z|rar|woff2?)$/i.test(
    filename,
  );
}

function prepareArchiveEntries(entries, extension, level) {
  const names = Object.keys(entries);

  const signaturePaths = names.filter((name) =>
    /(^|\/)_xmlsignatures\/|(^|\/)documentsignatures\.xml$/i.test(name),
  );

  if (signaturePaths.length > 0) {
    throw new Error(
      "This document contains digital signatures. Recompression could invalidate them.",
    );
  }

  const isOdf = ["odt", "ods", "odp"].includes(extension);

  const isEpub = extension === "epub";
  const hasMimetype = names.includes("mimetype");

  if ((isOdf || isEpub) && !hasMimetype) {
    throw new Error("The document is missing its required mimetype entry.");
  }

  const orderedNames = hasMimetype
    ? ["mimetype", ...names.filter((name) => name !== "mimetype")]
    : names;

  const prepared = Object.create(null);

  for (const name of orderedNames) {
    const data = entries[name];

    let entryLevel = level;

    if (name === "mimetype" && (isOdf || isEpub)) {
      entryLevel = 0;
    } else if (isAlreadyCompressed(name)) {
      entryLevel = 0;
    }

    prepared[name] = [data, { level: entryLevel }];
  }

  return prepared;
}

function getOutputMimeType(extension) {
  const types = {
    zip: "application/zip",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    odt: "application/vnd.oasis.opendocument.text",
    ods: "application/vnd.oasis.opendocument.spreadsheet",
    odp: "application/vnd.oasis.opendocument.presentation",
    epub: "application/epub+zip",
    pdf: "application/pdf",
  };

  return types[extension] || "application/octet-stream";
}

function getOutputName(filename, extension, compressed) {
  if (!compressed) return filename;

  const baseName = filename.slice(0, -(extension.length + 1));
  return `${baseName}-compressed.${extension}`;
}

async function compressPdfFile(file) {
  if (file.size > MAX_INPUT_SIZE) {
    throw new Error("File exceeds the 100 MB input limit.");
  }

  let input = await file.arrayBuffer();
  let imageStats = null;

  if (pdfImageOptimization.checked) {
    imageStats = await optimizePdfImages(input, Number(pdfImageQuality.value));

    input = imageStats.bytes.slice().buffer;
  }

  const optimized = await optimizePdf(input);
  const bytes = optimized.bytes;

  if (!(bytes instanceof Uint8Array) || bytes.length === 0) {
    throw new Error("QPDF returned an invalid PDF.");
  }

  const reduced = bytes.length < file.size;
  const keepOriginal = !reduced && outputHandling.value === "original";

  const outputBlob = keepOriginal
    ? file
    : new Blob([bytes], { type: "application/pdf" });

  const savedBytes = keepOriginal ? 0 : file.size - outputBlob.size;

  return {
    file,
    blob: outputBlob,
    outputName: getOutputName(file.name, "pdf", !keepOriginal),
    originalSize: file.size,
    outputSize: outputBlob.size,
    savedBytes,
    percentage: keepOriginal ? 0 : Math.max(0, (savedBytes / file.size) * 100),
    unchanged: keepOriginal,
    warnings: optimized.warnings || [],
    imageStats: keepOriginal ? null : imageStats,
    error: null,
    url: null,
  };
}

async function compressFile(file) {
  const extension = getFileExtension(file.name);

  if (extension === "pdf") {
    return compressPdfFile(file);
  }

  if (
    !["zip", "docx", "pptx", "xlsx", "odt", "ods", "odp", "epub"].includes(
      extension,
    )
  ) {
    throw new Error("This format is not supported by the current engine.");
  }

  if (file.size > MAX_INPUT_SIZE) {
    throw new Error("File exceeds the 100 MB input limit.");
  }
  if (!window.fflate) {
    throw new Error("Archive compression library could not be loaded.");
  }
  const input = new Uint8Array(await file.arrayBuffer());

  const entries = await unzipArchive(input);

  const preparedEntries = prepareArchiveEntries(
    entries,
    extension,
    compressionLevels[compressionLevel.value],
  );

  const compressed = await zipArchive(
    preparedEntries,
    compressionLevels[compressionLevel.value],
  );

  const reduced = compressed.length < file.size;
  const keepOriginal = !reduced && outputHandling.value === "original";

  const outputBlob = keepOriginal
    ? file
    : new Blob([compressed], {
        type: getOutputMimeType(extension),
      });

  const savedBytes = keepOriginal ? 0 : file.size - compressed.length;

  return {
    file,
    blob: outputBlob,
    outputName: getOutputName(file.name, extension, !keepOriginal),
    originalSize: file.size,
    outputSize: outputBlob.size,
    savedBytes,
    percentage: keepOriginal ? 0 : Math.max(0, (savedBytes / file.size) * 100),
    unchanged: keepOriginal,
    error: null,
    url: null,
  };
}

function renderResults() {
  resultsList.replaceChildren();
  resultsPlaceholder.hidden = results.length > 0;
  resultsList.hidden = results.length === 0;

  results.forEach((result) => {
    const item = document.createElement("div");
    item.className = "compressor-result-item";

    const name = document.createElement("strong");
    name.className = "compressor-file-name";
    name.textContent = result.file.name;

    const details = document.createElement("p");
    details.className = "compressor-file-metadata";

    const status = document.createElement("p");
    status.className = "compressor-result-status";

    if (result.error) {
      details.textContent = formatFileSize(result.originalSize);
      status.textContent = result.error;
    } else {
      details.textContent = `${formatFileSize(result.originalSize)} → ${formatFileSize(result.outputSize)}`;

      if (result.unchanged) {
        status.textContent = "No reduction. Original file retained.";
      } else if (result.outputSize < result.originalSize) {
        status.textContent = `${result.percentage.toFixed(1)}% smaller`;
      } else if (result.outputSize > result.originalSize) {
        const increase =
          ((result.outputSize - result.originalSize) / result.originalSize) *
          100;

        status.textContent = `${increase.toFixed(1)}% larger`;
      } else {
        status.textContent = "No change in file size.";
      }

      if (result.warnings?.length) {
        status.textContent += ` Warning: ${result.warnings.join(" ")}`;
      }
    }

    if (result.imageStats) {
      const { totalImages, optimized, skipped, savedBytes } = result.imageStats;

      status.textContent +=
        ` Images found: ${totalImages}.` +
        ` Optimized: ${optimized}.` +
        ` Skipped: ${skipped}.` +
        ` Image data saved: ${formatFileSize(savedBytes)}.`;
    }

    item.append(name, details, status);

    if (result.blob) {
      result.url ||= URL.createObjectURL(result.blob);

      const download = document.createElement("a");
      download.href = result.url;
      download.download = result.outputName;
      download.className = "compressor-download";
      download.textContent = result.unchanged
        ? "Download original"
        : "Download compressed file";

      item.appendChild(download);
    }

    resultsList.appendChild(item);
  });

  downloadAllButton.disabled = !results.some((result) => result.blob);
}

async function downloadAll() {
  const downloadable = results.filter((result) => result.blob);

  if (downloadable.length === 0) return;

  compressorStatus.textContent = "Preparing download archive...";

  const bundle = Object.create(null);
  const usedNames = new Set();

  for (const result of downloadable) {
    let name = result.outputName;
    let counter = 1;

    while (usedNames.has(name)) {
      const extension = getFileExtension(result.outputName);
      const base = result.outputName.slice(0, -(extension.length + 1));

      name = `${base}-${counter++}.${extension}`;
    }

    usedNames.add(name);

    bundle[name] = new Uint8Array(await result.blob.arrayBuffer());
  }

  try {
    const archive = await zipArchive(bundle, 0);
    const blob = new Blob([archive], { type: "application/zip" });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.download = "compressed-documents.zip";
    link.click();

    URL.revokeObjectURL(url);
    compressorStatus.textContent = "Download archive prepared.";
  } catch (error) {
    compressorStatus.textContent = `Could not prepare download archive: ${error.message}`;
  }
}

async function compressFiles() {
  if (isProcessing || selectedFiles.length === 0) return;

  isProcessing = true;
  clearResults();
  updateInterface();

  for (let index = 0; index < selectedFiles.length; index++) {
    const file = selectedFiles[index];

    compressorStatus.textContent = `Processing ${index + 1} of ${selectedFiles.length}: ${file.name}`;

    try {
      const result = await compressFile(file);
      results.push(result);
    } catch (error) {
      results.push({
        file,
        originalSize: file.size,
        error: error.message || "Compression failed.",
        blob: null,
        url: null,
      });
    }

    renderResults();
  }

  isProcessing = false;
  updateInterface();

  const successful = results.filter((result) => result.blob).length;

  compressorStatus.textContent = `Finished processing ${selectedFiles.length} files. ${successful} successful.`;
}

fileInput.addEventListener("change", () => {
  addFiles(fileInput.files);
  fileInput.value = "";
});

chooseFilesButton.addEventListener("click", () => {
  fileInput.click();
});

clearButton.addEventListener("click", clearFiles);
compressButton.addEventListener("click", compressFiles);
downloadAllButton.addEventListener("click", downloadAll);

compressionLevel.addEventListener("change", () => {
  compressionDescription.textContent =
    compressionDescriptions[compressionLevel.value];
});

uploadArea.addEventListener("dragover", (event) => {
  event.preventDefault();
  uploadArea.classList.add("is-dragging");
});

uploadArea.addEventListener("dragleave", (event) => {
  if (!uploadArea.contains(event.relatedTarget)) {
    uploadArea.classList.remove("is-dragging");
  }
});

uploadArea.addEventListener("drop", (event) => {
  event.preventDefault();
  uploadArea.classList.remove("is-dragging");

  if (event.dataTransfer?.files) {
    addFiles(event.dataTransfer.files);
  }
});

pdfImageOptimization.addEventListener("change", () => {
  pdfImageQuality.disabled = !pdfImageOptimization.checked;
});

updateInterface();
