/**
 * @module @lipoe/browser-qpdf
 *
 * Browser-compatible WASM module exposing qpdf's library API for reading
 * and replacing PDF image streams, and for page facts and image paints.
 *
 * Usage:
 * ```typescript
 * import { createQpdfImageStreams } from '@lipoe/browser-qpdf';
 *
 * const qpdf = await createQpdfImageStreams();
 * const result = qpdf.loadPdf(pdfBytes);
 * if (result.ok) {
 *     const images = result.value.getImages();
 *     // ...
 *     result.value.close();
 * }
 * ```
 *
 * Memory ownership: The caller is responsible for calling `close()` on
 * the PdfDocument to release WASM memory. Failure to do so will leak memory.
 */
import { disposed, fromException, fromRawError, invalidInput, isRawError, } from './errors.js';
// Public error contract
export { ERROR_CODES } from './errors.js';
// --- Calling the raw wrapper (error mapping: see errors.ts) ---
/**
 * Call a raw wrapper method and convert its result: error objects and
 * exceptions become error results, anything else is passed to `convert`.
 */
function callRaw(call, convert, fallbackMessage, context = 'document') {
    try {
        const result = call();
        if (isRawError(result))
            return fromRawError(result, fallbackMessage, context);
        return { ok: true, value: convert(result) };
    }
    catch (err) {
        return fromException(err, fallbackMessage);
    }
}
/**
 * Exception boundary of the public API: every public operation runs inside
 * guarded(), so no operation ever throws (mirrors guarded() in wrapper.cpp).
 */
function guarded(operation) {
    try {
        return operation();
    }
    catch (err) {
        return fromException(err, 'Unexpected error');
    }
}
/** Release all WASM memory of a wrapper, including the Embind object itself. */
function destroy(wrapper) {
    wrapper.close();
    wrapper.delete();
}
/** Copy a typed_memory_view into a new Uint8Array so the data outlives the WASM buffer. */
const copyBytes = (value) => new Uint8Array(value);
// --- Input validation ---
/** Maximum input PDF size: 256 MB */
const MAX_PDF_SIZE = 256 * 1024 * 1024;
/**
 * Largest integer the C++ wrapper accepts (32-bit `int`). Larger values would
 * wrap around in Embind and address a different object or be ignored.
 */
const MAX_INT32 = 2 ** 31 - 1;
/** A non-negative integer that the C++ wrapper can represent. */
function isWrapperInteger(value) {
    return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_INT32;
}
function validatePdfInput(data) {
    if (!(data instanceof Uint8Array))
        return invalidInput('Input must be a Uint8Array');
    if (data.byteLength > MAX_PDF_SIZE)
        return invalidInput('Data exceeds 256 MB limit');
    return undefined;
}
function validateObjectRef(objId, generation) {
    if (!isWrapperInteger(objId))
        return invalidInput('Invalid object ID');
    if (!isWrapperInteger(generation))
        return invalidInput('Invalid generation number');
    return undefined;
}
function validatePageIndex(index) {
    if (!isWrapperInteger(index))
        return invalidInput('Invalid page index');
    return undefined;
}
/** EncodedImage from the raw result: the data view is copied, the encoding facts pass through. */
function toEncodedImage(value) {
    const raw = value;
    return { data: copyBytes(raw.data), encoding: raw.encoding };
}
function validatePassword(password) {
    if (typeof password !== 'string')
        return invalidInput('Password must be a string');
    return undefined;
}
function validateWriteOptions(options) {
    if (!isOptionalObject(options))
        return invalidInput('Invalid options: must be an object');
    if (options === undefined)
        return undefined;
    if (options.preserveEncryption !== undefined && typeof options.preserveEncryption !== 'boolean')
        return invalidInput('Invalid option: preserveEncryption must be a boolean');
    return undefined;
}
/** An options/metadata argument must be omitted or a plain object. */
function isOptionalObject(value) {
    return value === undefined || (value !== null && typeof value === 'object');
}
function validateGetImagesOptions(options) {
    if (!isOptionalObject(options))
        return invalidInput('Invalid options: must be an object');
    if (options?.recursive !== undefined && typeof options.recursive !== 'boolean')
        return invalidInput('Invalid option: recursive must be a boolean');
    return undefined;
}
const INTEGER_METADATA_FIELDS = ['width', 'height', 'bitsPerComponent'];
const NAME_METADATA_FIELDS = ['colorSpace', 'filter'];
function validateMetadata(metadata) {
    if (!isOptionalObject(metadata))
        return invalidInput('Invalid metadata: must be an object');
    if (!metadata)
        return undefined;
    for (const field of INTEGER_METADATA_FIELDS) {
        const value = metadata[field];
        if (value === undefined)
            continue;
        if (typeof value !== 'number' || !Number.isInteger(value))
            return invalidInput(`Invalid metadata: ${field} must be an integer`);
        if (value < 0)
            return invalidInput(`Invalid metadata: ${field} must not be negative`);
        // 0 is the wire format for "keep original" and never a valid value
        if (value === 0)
            return invalidInput(`Invalid metadata: ${field} must not be 0 (omit it to keep the original)`);
        if (!isWrapperInteger(value))
            return invalidInput(`Invalid metadata: ${field} must not exceed ${MAX_INT32}`);
    }
    for (const field of NAME_METADATA_FIELDS) {
        const value = metadata[field];
        if (value === undefined)
            continue;
        if (typeof value !== 'string')
            return invalidInput(`Invalid metadata: ${field} must be a string`);
        // '' is the wire format for "keep original" and never a valid name
        if (toWrapperName(value) === '')
            return invalidInput(`Invalid metadata: ${field} must not be empty (omit it to keep the original)`);
    }
    return undefined;
}
/**
 * PDF name as the C++ wrapper expects it: without leading slash (the wrapper
 * adds it). Accepts names with or without slash.
 */
function toWrapperName(name) {
    return name.startsWith('/') ? name.slice(1) : name;
}
/**
 * Create and initialize the qpdf WASM image streams API.
 *
 * This async factory function loads the WASM module, awaits initialization,
 * and returns a ready-to-use API object. If WASM loading fails (e.g. network
 * error fetching the .wasm file), the returned promise rejects with a
 * descriptive Error.
 *
 * @param options - Optional configuration for WASM loading.
 * @returns A promise that resolves to the QpdfImageStreams API object.
 *
 * @example
 * ```typescript
 * const qpdf = await createQpdfImageStreams({
 *     locateFile: (name) => `/assets/wasm/${name}`
 * });
 * ```
 */
export async function createQpdfImageStreams(options) {
    try {
        // Dynamically import the Emscripten-generated glue code.
        // Both index.js and qpdf-image-stream.js reside in dist/ after build.
        const { default: createQpdfModule } = await import('./qpdf-image-stream.js');
        const moduleOptions = {};
        if (options?.locateFile) {
            moduleOptions.locateFile = options.locateFile;
        }
        const wasmModule = await createQpdfModule(moduleOptions);
        /**
         * Creates a PdfDocument implementation wrapping a raw WASM wrapper instance.
         * The returned object provides lifecycle-guarded access to all PDF operations.
         */
        function createPdfDocument(wrapper) {
            let closed = false;
            /**
             * Run an operation on the open document. After close() the C++
             * object is freed, so every operation is rejected here.
             */
            function withDocument(operation) {
                return closed ? disposed() : guarded(operation);
            }
            return {
                getImages(options) {
                    return withDocument(() => {
                        const invalid = validateGetImagesOptions(options);
                        if (invalid)
                            return invalid;
                        const recursive = options?.recursive ?? false;
                        return callRaw(() => wrapper.getImages(recursive), (value) => value, 'Failed to get images');
                    });
                },
                getImageStreamData(objId, generation) {
                    return withDocument(() => validateObjectRef(objId, generation) ??
                        callRaw(() => wrapper.getImageStreamData(objId, generation), copyBytes, 'Failed to get stream data'));
                },
                getRawImageStreamData(objId, generation) {
                    return withDocument(() => validateObjectRef(objId, generation) ??
                        callRaw(() => wrapper.getRawImageStreamData(objId, generation), copyBytes, 'Failed to get raw stream data'));
                },
                readImage(objId, generation) {
                    return withDocument(() => validateObjectRef(objId, generation) ??
                        callRaw(() => wrapper.readImage(objId, generation), toEncodedImage, 'Failed to read image'));
                },
                getPageCount() {
                    return withDocument(() => callRaw(() => wrapper.getPageCount(), (value) => value, 'Failed to get page count'));
                },
                getPageInfo(index) {
                    return withDocument(() => validatePageIndex(index) ??
                        callRaw(() => wrapper.getPageInfo(index), (value) => value, 'Failed to get page info'));
                },
                getImagePaints(pageIndex) {
                    return withDocument(() => validatePageIndex(pageIndex) ??
                        callRaw(() => wrapper.getImagePaints(pageIndex), (value) => value, 'Failed to get image paints'));
                },
                replaceImageStream(objId, generation, data, metadata) {
                    return withDocument(() => {
                        if (!(data instanceof Uint8Array))
                            return invalidInput('Data must be a Uint8Array');
                        const invalid = validateObjectRef(objId, generation) ?? validateMetadata(metadata);
                        if (invalid)
                            return invalid;
                        // Wire format for the C++ wrapper: 0 / '' mean "keep original".
                        // Validation guarantees that provided values are never 0 / ''.
                        const wasmMetadata = {
                            width: metadata?.width ?? 0,
                            height: metadata?.height ?? 0,
                            bitsPerComponent: metadata?.bitsPerComponent ?? 0,
                            colorSpace: metadata?.colorSpace ? toWrapperName(metadata.colorSpace) : '',
                            filter: metadata?.filter ? toWrapperName(metadata.filter) : '',
                        };
                        return callRaw(() => wrapper.replaceImageStream(objId, generation, data, wasmMetadata), () => undefined, 'Failed to replace stream');
                    });
                },
                isEncrypted() {
                    return withDocument(() => callRaw(() => wrapper.isEncrypted(), (value) => value === true, 'Failed to determine encryption'));
                },
                writePdf(options) {
                    return withDocument(() => {
                        const invalid = validateWriteOptions(options);
                        if (invalid)
                            return invalid;
                        const preserveEncryption = options?.preserveEncryption ?? true;
                        return callRaw(() => wrapper.writePdf(preserveEncryption), copyBytes, 'Failed to write PDF');
                    });
                },
                close() {
                    if (closed)
                        return; // no-op on subsequent calls
                    closed = true;
                    try {
                        destroy(wrapper);
                    }
                    catch {
                        // close() never throws; the document is unusable either way
                    }
                },
            };
        }
        /** Load a PDF into a fresh wrapper instance (one per document). */
        function load(data, context, loadInto) {
            const invalid = validatePdfInput(data);
            if (invalid)
                return invalid;
            return callRaw(() => {
                const wrapper = new wasmModule.QpdfWasmWrapper();
                try {
                    const result = loadInto(wrapper);
                    // Only an explicit success opens a document; anything else is an error
                    if (result?.success === true)
                        return wrapper;
                    destroy(wrapper);
                    return isRawError(result) ? result : { success: false, kind: 'unknown' };
                }
                catch (err) {
                    destroy(wrapper);
                    throw err;
                }
            }, (wrapper) => createPdfDocument(wrapper), 'Failed to load PDF', context);
        }
        return {
            loadPdf(data) {
                return guarded(() => load(data, 'loadPdf', (wrapper) => wrapper.loadPdf(data)));
            },
            loadPdfWithPassword(data, password) {
                return guarded(() => validatePassword(password) ??
                    load(data, 'loadPdfWithPassword', (wrapper) => wrapper.loadPdfWithPassword(data, password)));
            },
        };
    }
    catch (err) {
        throw new Error(`Failed to initialize WASM module: ${err instanceof Error ? err.message : String(err)}`);
    }
}
