async function readImageMetadata(file) {
  if (file.type === "image/jpeg") {
    return readJpegMetadata(file);
  }

  if (file.type === "image/png") {
    return readPngMetadata(file);
  }

  if (file.type === "image/webp") {
    return readWebpMetadata(file);
  }

  return [];
}

async function readJpegMetadata(file) {
  const buffer = await file.arrayBuffer();
  const view = new DataView(buffer);

  const metadata = [];

  // Check the JPEG file signature.
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) {
    return metadata;
  }

  let offset = 2;

  // Walk through JPEG segments until the image data begins.
  while (offset + 4 <= view.byteLength) {
    if (view.getUint8(offset) !== 0xff) break;

    const marker = view.getUint8(offset + 1);
    const segmentLength = view.getUint16(offset + 2);

    if (segmentLength < 2) break;

    const segmentStart = offset + 4;
    const segmentEnd = offset + 2 + segmentLength;

    if (segmentEnd > view.byteLength) break;

    // APP1 can contain EXIF metadata.

    if (marker === 0xe1) {
      const identifier = new TextDecoder().decode(
        new Uint8Array(
          view.buffer,
          view.byteOffset + segmentStart,
          Math.min(35, segmentEnd - segmentStart),
        ),
      );

      if (identifier.startsWith("Exif\u0000\u0000")) {
        const tiffOffset = segmentStart + 6;

        metadata.push(...readExifData(view, tiffOffset, segmentEnd));
      }

      const xmpIdentifier = "http://ns.adobe.com/xap/1.0/\u0000";

      if (identifier.startsWith(xmpIdentifier)) {
        const xmpOffset = segmentStart + xmpIdentifier.length;

        const xmp = new TextDecoder().decode(
          new Uint8Array(
            view.buffer,
            view.byteOffset + xmpOffset,
            segmentEnd - xmpOffset,
          ),
        );

        metadata.push(...readXmpData(xmp));
      }
    }

    if (marker === 0xed) {
      metadata.push(...readIptcData(view, segmentStart, segmentEnd));
    }

    // Stop when JPEG image data begins.
    if (marker === 0xda) break;

    offset = segmentEnd;
  }

  return metadata;
}

function readExifData(view, tiffOffset, segmentEnd) {
  const metadata = [];

  if (tiffOffset + 8 > segmentEnd) return metadata;

  const byteOrder = view.getUint16(tiffOffset);

  let littleEndian;

  if (byteOrder === 0x4949) {
    littleEndian = true;
  } else if (byteOrder === 0x4d4d) {
    littleEndian = false;
  } else {
    return metadata;
  }

  // TIFF files must contain the value 42 here.
  if (view.getUint16(tiffOffset + 2, littleEndian) !== 42) {
    return metadata;
  }

  const firstIfdOffset = view.getUint32(tiffOffset + 4, littleEndian);

  const visited = new Set();

  const tags = {
    0x010f: "Camera manufacturer",
    0x0110: "Camera model",
    0x0112: "Orientation",
    0x0131: "Software",
    0x0132: "Date modified",
    0x013b: "Artist",
    0x8298: "Copyright",
    0x8769: "EXIF information",
    0x9000: "EXIF version",
    0x9003: "Date taken",
    0x9004: "Date digitized",
    0x9101: "Components configuration",
    0x9201: "Shutter speed",
    0x9202: "Aperture",
    0x9204: "Exposure compensation",
    0x9207: "Metering mode",
    0x9209: "Flash",
    0x920a: "Focal length",
    0xa002: "Image width",
    0xa003: "Image height",
    0xa405: "Focal length in 35mm film",
    0xa432: "Lens specifications",
    0xa434: "Lens model",
    0x8827: "ISO speed",

    0x0100: "Image width",
    0x0101: "Image height",
    0x0102: "Bits per sample",
    0x0103: "Compression",
    0x0106: "Photometric interpretation",
    0x0111: "Strip offsets",
    0x0115: "Samples per pixel",
    0x0116: "Rows per strip",
    0x0117: "Strip byte counts",
    0x011a: "X resolution",
    0x011b: "Y resolution",
    0x0128: "Resolution unit",
    0x013d: "Predictor",
    0x0211: "YCbCr coefficients",
    0x0213: "YCbCr positioning",
    0x829a: "Exposure time",
    0x829d: "F-number",
    0x8822: "Exposure program",
    0x8824: "Spectral sensitivity",
    0x8828: "Photographic sensitivity",
    0x8830: "Sensitivity type",
    0x8832: "Recommended exposure index",
    0x8833: "ISO speed latitude yyy",
    0x8834: "ISO speed latitude zzz",
    0x9203: "Brightness",
    0x9205: "Maximum aperture",
    0x9206: "Subject distance",
    0x9208: "Light source",
    0x9214: "Subject area",
    0x927c: "Maker notes",
    0x9286: "User comment",
    0x9290: "Subsecond time",
    0x9291: "Subsecond time original",
    0x9292: "Subsecond time digitized",
    0xa001: "Color space",
    0xa20e: "Focal plane X resolution",
    0xa20f: "Focal plane Y resolution",
    0xa210: "Focal plane resolution unit",
    0xa217: "Sensing method",
    0xa300: "File source",
    0xa301: "Scene type",
    0xa401: "Custom rendered",
    0xa402: "Exposure mode",
    0xa403: "White balance",
    0xa404: "Digital zoom ratio",
    0xa406: "Scene capture type",
    0xa407: "Gain control",
    0xa408: "Contrast",
    0xa409: "Saturation",
    0xa40a: "Sharpness",
    0xa40b: "Device settings description",
    0xa40c: "Subject distance range",
    0xa420: "Image unique ID",
  };

  function readValue(entryOffset, type, count) {
    const typeSizes = {
      1: 1,
      2: 1,
      3: 2,
      4: 4,
      5: 8,
      7: 1,
      9: 4,
      10: 8,
    };

    const size = typeSizes[type];

    if (!size || !Number.isInteger(count) || count < 1 || count > 10000) {
      return null;
    }

    const byteLength = size * count;

    let valueOffset;

    if (byteLength <= 4) {
      valueOffset = entryOffset + 8;
    } else {
      valueOffset = tiffOffset + view.getUint32(entryOffset + 8, littleEndian);
    }

    if (valueOffset < tiffOffset || valueOffset + byteLength > segmentEnd) {
      return null;
    }

    if (type === 2) {
      const bytes = new Uint8Array(
        view.buffer,
        view.byteOffset + valueOffset,
        byteLength,
      );

      return new TextDecoder().decode(bytes).replace(/\0+$/, "").trim();
    }

    if (type === 7) {
      return `[Binary data: ${byteLength} bytes]`;
    }

    const values = [];

    for (let index = 0; index < count; index++) {
      const position = valueOffset + index * size;

      if (type === 1) {
        values.push(view.getUint8(position));
      } else if (type === 3) {
        values.push(view.getUint16(position, littleEndian));
      } else if (type === 4) {
        values.push(view.getUint32(position, littleEndian));
      } else if (type === 9) {
        values.push(view.getInt32(position, littleEndian));
      } else if (type === 5 || type === 10) {
        const numerator =
          type === 5
            ? view.getUint32(position, littleEndian)
            : view.getInt32(position, littleEndian);

        const denominator =
          type === 5
            ? view.getUint32(position + 4, littleEndian)
            : view.getInt32(position + 4, littleEndian);

        values.push(denominator === 0 ? null : numerator / denominator);
      }
    }

    return count === 1 ? values[0] : values;
  }

  const gpsValues = {};

  function readIfd(relativeOffset, isGps = false) {
    if (
      !Number.isInteger(relativeOffset) ||
      relativeOffset < 8 ||
      visited.has(relativeOffset)
    ) {
      return;
    }

    const ifdOffset = tiffOffset + relativeOffset;

    if (ifdOffset + 2 > segmentEnd) {
      return;
    }

    visited.add(relativeOffset);

    const entryCount = view.getUint16(ifdOffset, littleEndian);

    if (entryCount > 1000 || ifdOffset + 2 + entryCount * 12 + 4 > segmentEnd) {
      return;
    }

    let exifIfdOffset = null;
    let gpsIfdOffset = null;

    for (let index = 0; index < entryCount; index++) {
      const entryOffset = ifdOffset + 2 + index * 12;

      const tag = view.getUint16(entryOffset, littleEndian);
      const type = view.getUint16(entryOffset + 2, littleEndian);
      const count = view.getUint32(entryOffset + 4, littleEndian);

      if (tag === 0x8769) {
        exifIfdOffset = readValue(entryOffset, type, count);
        continue;
      }

      if (tag === 0x8825) {
        gpsIfdOffset = readValue(entryOffset, type, count);
        continue;
      }

      if (isGps) {
        gpsValues[tag] = readValue(entryOffset, type, count);
        continue;
      }

      const label = tags[tag];

      if (!label) continue;

      const value = readValue(entryOffset, type, count);

      if (value === null || value === "") continue;

      metadata.push({
        label,
        value: Array.isArray(value) ? value.join(", ") : String(value),
      });
    }

    if (Number.isInteger(exifIfdOffset) && exifIfdOffset > 0) {
      readIfd(exifIfdOffset);
    }
    if (!isGps && Number.isInteger(gpsIfdOffset) && gpsIfdOffset > 0) {
      readIfd(gpsIfdOffset, true);
    }
  }

  readIfd(firstIfdOffset);

  function formatGpsCoordinate(values, reference, maxDegrees) {
    if (
      !Array.isArray(values) ||
      values.length < 3 ||
      !["N", "S", "E", "W"].includes(reference)
    ) {
      return null;
    }

    const [degrees, minutes, seconds] = values;

    if (
      ![degrees, minutes, seconds].every(
        (value) => Number.isFinite(value) && value >= 0,
      ) ||
      degrees > maxDegrees ||
      minutes >= 60 ||
      seconds >= 60 ||
      (degrees === maxDegrees && (minutes > 0 || seconds > 0))
    ) {
      return null;
    }

    let decimal = degrees + minutes / 60 + seconds / 3600;

    if (reference === "S" || reference === "W") {
      decimal *= -1;
    }

    return decimal.toFixed(6);
  }

  const latitude = formatGpsCoordinate(gpsValues[2], gpsValues[1], 90);

  const longitude = formatGpsCoordinate(gpsValues[4], gpsValues[3], 180);
  if (latitude !== null) {
    metadata.push({
      label: "GPS — Latitude",
      value: latitude,
    });
  }

  if (longitude !== null) {
    metadata.push({
      label: "GPS — Longitude",
      value: longitude,
    });
  }

  if (Number.isFinite(gpsValues[6]) && [0, 1].includes(gpsValues[5])) {
    const altitude = gpsValues[5] === 1 ? -gpsValues[6] : gpsValues[6];

    metadata.push({
      label: "GPS — Altitude",
      value: `${altitude} metres`,
    });
  }

  if (gpsValues[29]) {
    metadata.push({
      label: "GPS — Date",
      value: String(gpsValues[29]),
    });
  }

  return metadata;
}

function readXmpData(xml) {
  const metadata = [];

  try {
    const document = new DOMParser().parseFromString(xml, "application/xml");

    if (document.querySelector("parsererror")) {
      return metadata;
    }

    const fields = {
      title: "Title",
      description: "Description",
      creator: "Creator",
      rights: "Copyright",
      CreateDate: "Creation date",
      ModifyDate: "Modification date",
      MetadataDate: "Metadata date",
      Rating: "Rating",
      Software: "Editing software",
      GPSLatitude: "GPS latitude",
      GPSLongitude: "GPS longitude",
      GPSAltitude: "GPS altitude",
      City: "City",
      State: "State",
      Country: "Country",
      Location: "Location",
      LocationShown: "Location shown",
    };

    for (const [field, label] of Object.entries(fields)) {
      const elements = document.getElementsByTagNameNS("*", field);

      for (const element of elements) {
        const value = element.textContent.trim();

        if (!value) continue;

        metadata.push({
          label: `XMP — ${label}`,
          value,
        });
      }
    }
  } catch {
    return metadata;
  }

  return metadata;
}

async function readPngMetadata(file) {
  const buffer = await file.arrayBuffer();
  const view = new DataView(buffer);
  const metadata = [];

  // Verify the PNG signature.
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];

  if (view.byteLength < 8) return metadata;

  for (let i = 0; i < signature.length; i++) {
    if (view.getUint8(i) !== signature[i]) {
      return metadata;
    }
  }

  let offset = 8;

  while (offset + 12 <= view.byteLength) {
    const length = view.getUint32(offset);
    const type = new TextDecoder().decode(
      new Uint8Array(buffer, offset + 4, 4),
    );

    const dataOffset = offset + 8;
    const chunkEnd = dataOffset + length + 4;

    if (chunkEnd > view.byteLength) break;

    if (type === "eXIf") {
      metadata.push(...readExifData(view, dataOffset, dataOffset + length));
    }

    if (type === "tEXt") {
      const bytes = new Uint8Array(buffer, dataOffset, length);

      const separator = bytes.indexOf(0);

      if (separator !== -1) {
        const keyword = new TextDecoder().decode(bytes.slice(0, separator));

        const value = new TextDecoder().decode(bytes.slice(separator + 1));

        if (value.trim()) {
          metadata.push({
            label: `PNG — ${keyword}`,
            value: value.trim(),
          });
        }
      }
    }

    if (type === "zTXt") {
      const bytes = new Uint8Array(buffer, dataOffset, length);

      const separator = bytes.indexOf(0);

      if (separator !== -1 && bytes[separator + 1] === 0) {
        const keyword = new TextDecoder().decode(bytes.slice(0, separator));

        const value = await decompressPngText(bytes.slice(separator + 2));

        if (value?.trim()) {
          metadata.push({
            label: `PNG — ${keyword}`,
            value: value.trim(),
          });
        }
      }
    }

    if (type === "iTXt") {
      const bytes = new Uint8Array(buffer, dataOffset, length);

      const separator = bytes.indexOf(0);

      if (separator !== -1) {
        const keyword = new TextDecoder().decode(bytes.slice(0, separator));

        let position = separator + 1;

        const compressionFlag = bytes[position++];
        position++; // Compression method.

        const languageEnd = bytes.indexOf(0, position);

        if (languageEnd === -1) {
          offset = chunkEnd;
          continue;
        }

        position = languageEnd + 1;

        const translatedEnd = bytes.indexOf(0, position);

        if (translatedEnd === -1) {
          offset = chunkEnd;
          continue;
        }

        position = translatedEnd + 1;

        let value = bytes.slice(position);

        let text = null;

        if (compressionFlag === 0) {
          text = new TextDecoder().decode(value);
        } else if (compressionFlag === 1) {
          text = await decompressPngText(value);
        }

        if (text?.trim()) {
          if (keyword === "XML:com.adobe.xmp") {
            metadata.push(...readXmpData(text));
          } else {
            metadata.push({
              label: `PNG — ${keyword}`,
              value: text.trim(),
            });
          }
        }
      }
    }

    if (type === "IEND") break;

    offset = chunkEnd;
  }

  return metadata;
}

async function readWebpMetadata(file) {
  const buffer = await file.arrayBuffer();
  const view = new DataView(buffer);
  const metadata = [];

  if (view.byteLength < 12) return metadata;

  const decoder = new TextDecoder();

  const riff = decoder.decode(new Uint8Array(buffer, 0, 4));

  const webp = decoder.decode(new Uint8Array(buffer, 8, 4));

  if (riff !== "RIFF" || webp !== "WEBP") {
    return metadata;
  }

  const riffSize = view.getUint32(4, true) + 8;

  if (riffSize > view.byteLength || riffSize < 12) {
    return metadata;
  }

  let offset = 12;

  while (offset + 8 <= riffSize) {
    const type = decoder.decode(new Uint8Array(buffer, offset, 4));

    const length = view.getUint32(offset + 4, true);
    const dataOffset = offset + 8;
    const chunkEnd = dataOffset + length;

    if (chunkEnd > riffSize) break;

    if (type === "EXIF" && length > 0) {
      let tiffOffset = dataOffset;

      // Some WebP files include the EXIF identifier.
      if (
        length >= 6 &&
        decoder.decode(new Uint8Array(buffer, dataOffset, 6)) ===
          "Exif\u0000\u0000"
      ) {
        tiffOffset += 6;
      }

      if (tiffOffset < chunkEnd) {
        metadata.push(...readExifData(view, tiffOffset, chunkEnd));
      }
    }

    if (type === "XMP " && length > 0) {
      const xmp = decoder.decode(new Uint8Array(buffer, dataOffset, length));

      metadata.push(...readXmpData(xmp));
    }

    // RIFF chunks are padded to an even byte boundary.
    offset = chunkEnd + (length % 2);
  }

  return metadata;
}

async function decompressPngText(bytes) {
  if (typeof DecompressionStream === "undefined") {
    return null;
  }

  try {
    const stream = new Blob([bytes])
      .stream()
      .pipeThrough(new DecompressionStream("deflate"));

    const buffer = await new Response(stream).arrayBuffer();

    return new TextDecoder().decode(buffer);
  } catch {
    return null;
  }
}

function readIptcData(view, start, end) {
  const metadata = [];

  const decoder = new TextDecoder();

  const identifier = "Photoshop 3.0";

  if (
    end - start < identifier.length + 1 ||
    decoder.decode(
      new Uint8Array(view.buffer, view.byteOffset + start, identifier.length),
    ) !== identifier
  ) {
    return metadata;
  }

  let offset = start + identifier.length + 1;

  const fields = {
    5: "Object name",
    25: "Keywords",
    40: "Special instructions",
    55: "Date created",
    80: "Creator",
    85: "Creator job title",
    90: "City",
    95: "State or province",
    101: "Country",
    105: "Headline",
    110: "Source",
    115: "Copyright",
    116: "Caption",
    120: "Description",
  };

  while (offset + 7 <= end) {
    if (
      view.getUint8(offset) !== 0x38 ||
      view.getUint8(offset + 1) !== 0x42 ||
      view.getUint8(offset + 2) !== 0x49 ||
      view.getUint8(offset + 3) !== 0x4d
    ) {
      break;
    }

    offset += 4;

    const resourceId = view.getUint16(offset);
    offset += 2;

    const nameLength = view.getUint8(offset);
    offset += 1 + nameLength;

    if (nameLength % 2 === 0) {
      offset++;
    }

    if (offset + 4 > end) break;

    const resourceLength = view.getUint32(offset);
    offset += 4;

    if (offset + resourceLength > end) break;

    if (resourceId === 0x0404) {
      const resourceEnd = offset + resourceLength;
      let position = offset;

      while (position + 5 <= resourceEnd) {
        if (view.getUint8(position) !== 0x1c) break;

        const record = view.getUint8(position + 1);
        const dataset = view.getUint8(position + 2);
        const length = view.getUint16(position + 3);

        position += 5;

        if (length & 0x8000) {
          break;
        }

        if (position + length > resourceEnd) break;

        const value = decoder
          .decode(
            new Uint8Array(view.buffer, view.byteOffset + position, length),
          )
          .trim();

        if (record === 2 && fields[dataset] && value) {
          metadata.push({
            label: `IPTC — ${fields[dataset]}`,
            value,
          });
        }

        position += length;
      }
    }

    offset += resourceLength;

    if (resourceLength % 2 !== 0) {
      offset++;
    }
  }

  return metadata;
}
