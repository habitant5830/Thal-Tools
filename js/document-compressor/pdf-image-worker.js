import { createQpdfImageStreams } from "../vendor/qpdf-image/index.js";

const MAX_IMAGE_PIXELS = 30000000;

let qpdfPromise;

function getQpdf() {
  if (!qpdfPromise) {
    qpdfPromise = createQpdfImageStreams({
      locateFile: () =>
        new URL("../vendor/qpdf-image/qpdf-image-stream.wasm", import.meta.url)
          .href,
    });
  }

  return qpdfPromise;
}

function isEligibleImage(info) {
  return (
    info.encoding?.kind === "jpeg" &&
    info.colorSpaceInfo?.family === "DeviceRGB" &&
    info.bitsPerComponent === 8 &&
    info.decode === null &&
    !info.masks.isStencilMask &&
    !info.masks.softMask &&
    !info.masks.mask &&
    info.masks.softMaskOf.length === 0 &&
    info.masks.maskOf.length === 0 &&
    info.width > 0 &&
    info.height > 0 &&
    info.width * info.height <= MAX_IMAGE_PIXELS &&
    info.filters?.length === 1 &&
    info.filters[0] === "DCTDecode" &&
    !info.masks.softMaskInData
  );
}

async function encodeJpeg(data, quality) {
  const bitmap = await createImageBitmap(
    new Blob([data], { type: "image/jpeg" }),
  );

  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d");

    if (!context) {
      throw new Error("Could not create an image processing context.");
    }

    context.drawImage(bitmap, 0, 0);

    const blob = await canvas.convertToBlob({
      type: "image/jpeg",
      quality,
    });

    if (blob.type !== "image/jpeg") {
      throw new Error("Browser JPEG encoding is unavailable.");
    }

    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    bitmap.close();
  }
}

async function optimizePdfImages(input, quality) {
  const qpdf = await getQpdf();
  const loaded = qpdf.loadPdf(input);

  if (!loaded.ok) {
    throw new Error(loaded.error);
  }

  const doc = loaded.value;

  try {
    const imageResult = doc.getImages({ recursive: true });

    if (!imageResult.ok) {
      throw new Error(imageResult.error);
    }

    const totalImages = imageResult.value.length;

    let optimized = 0;
    let skipped = 0;
    let savedBytes = 0;

    for (const info of imageResult.value) {
      if (!isEligibleImage(info)) {
        skipped++;
        continue;
      }

      const original = doc.readImage(info.objId, info.generation);

      if (!original.ok || original.value.encoding.kind !== "jpeg") {
        skipped++;
        continue;
      }

      const compressed = await encodeJpeg(original.value.data, quality);

      if (compressed.length >= original.value.data.length) {
        skipped++;
        continue;
      }

      const replacement = doc.replaceImageStream(
        info.objId,
        info.generation,
        compressed,
        {
          width: info.width,
          height: info.height,
          bitsPerComponent: 8,
          colorSpace: "DeviceRGB",
          filter: "DCTDecode",
        },
      );

      if (!replacement.ok) {
        skipped++;
        continue;
      }

      optimized++;
      savedBytes += original.value.data.length - compressed.length;
    }

    if (optimized === 0) {
      return {
        bytes: input,
        totalImages,
        optimized,
        skipped,
        savedBytes: 0,
      };
    }

    const output = doc.writePdf();

    if (!output.ok) {
      throw new Error(output.error);
    }

    return {
      bytes: output.value,
      totalImages,
      optimized,
      skipped,
      savedBytes,
    };
  } finally {
    doc.close();
  }
}

self.addEventListener("message", async (event) => {
  try {
    const { buffer, quality = 0.82 } = event.data;
    const input = new Uint8Array(buffer);

    const result = await optimizePdfImages(input, quality);
    self.postMessage(
      {
        bytes: result.bytes,
        totalImages: result.totalImages,
        optimized: result.optimized,
        skipped: result.skipped,
        savedBytes: result.savedBytes,
      },
      [result.bytes.buffer],
    );
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : String(error),
    });
  }
});
