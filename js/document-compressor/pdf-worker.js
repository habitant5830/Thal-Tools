import { configure, optimize } from "../vendor/qpdf/index.min.js";

configure({
  wasmUrl: new URL("../vendor/qpdf/qpdf.wasm", import.meta.url).href,
});

self.addEventListener("message", async (event) => {
  try {
    const input = new Uint8Array(event.data);
    const result = await optimize(input, {
      objectStreams: "generate",
      compressStreams: true,
      recompressFlate: true,
      removeUnreferenced: true,
      linearize: false,
    });

    self.postMessage(
      {
        bytes: result.bytes,
        warnings: result.warnings || [],
      },
      [result.bytes.buffer],
    );
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : String(error),
    });
  }
});
