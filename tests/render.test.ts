import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { criticalImpactParameter } from "../lib/physics/constants";
import {
  type CpuFrame,
  FATE_CAPTURED,
  FATE_DISK,
  FATE_ESCAPED,
  encodePNG,
  encodePPM,
  renderFrame,
  toneMap,
} from "../lib/render/cpu";

function countFates(frame: CpuFrame): { escaped: number; captured: number; disk: number } {
  let escaped = 0;
  let captured = 0;
  let disk = 0;
  for (let k = 0; k < frame.fates.length; k++) {
    const f = frame.fates[k];
    if (f === FATE_ESCAPED) escaped++;
    else if (f === FATE_CAPTURED) captured++;
    else if (f === FATE_DISK) disk++;
  }
  return { escaped, captured, disk };
}

describe("cpu reference renderer", () => {
  it(
    "face-on shadow radius matches the critical impact parameter within 3%",
    () => {
      const M = 1;
      const D = 500;
      const width = 256;
      const height = 256;
      const fovY = 0.0333;

      const frame = renderFrame({
        cameraPos: [0, 0, D],
        fovY,
        width,
        height,
        M,
        showDisk: false,
        maxSteps: 60000,
      });

      const { captured, escaped } = countFates(frame);
      expect(captured).toBeGreaterThan(0);
      expect(escaped).toBeGreaterThan(0);

      // Measure the shadow radius from the captured-pixel area so boundary
      // quantization averages out instead of biasing a single scanline.
      const rMeasured = Math.sqrt(captured / Math.PI);

      // Apparent angular radius of the shadow for a distant observer,
      // asin-corrected: theta = asin(bcrit / D). The pinhole camera maps an
      // angle theta off-axis to (height/2) * tan(theta) / tan(fovY/2) pixels.
      const theta = Math.asin(criticalImpactParameter(M) / D);
      const rExpected = (height / 2) * (Math.tan(theta) / Math.tan(fovY / 2));

      expect(Math.abs(rMeasured - rExpected) / rExpected).toBeLessThan(0.03);
    },
    300_000,
  );

  it(
    "inclined disk render shows all three fates and Doppler asymmetry",
    () => {
      const M = 1;
      const elevation = (15 * Math.PI) / 180;
      const D = 60;
      const width = 256;
      const height = 256;

      const frame = renderFrame({
        cameraPos: [D * Math.cos(elevation), 0, D * Math.sin(elevation)],
        fovY: 0.7,
        width,
        height,
        M,
        showDisk: true,
      });

      const { captured, escaped, disk } = countFates(frame);
      expect(captured).toBeGreaterThan(300);
      expect(disk).toBeGreaterThan(2000);
      expect(escaped).toBeGreaterThan(10000);

      // With the camera on +x and the disk orbiting counter-clockwise as seen
      // from +z, material on the -y side moves toward the camera. Image right
      // is +y for this camera, so the left half must be Doppler-brightened.
      let leftSum = 0;
      let leftCount = 0;
      let rightSum = 0;
      let rightCount = 0;
      for (let j = 0; j < height; j++) {
        for (let i = 0; i < width; i++) {
          if (frame.fates[j * width + i] !== FATE_DISK) continue;
          const k = (j * width + i) * 3;
          const lum =
            0.2126 * (frame.rgb[k] ?? 0) +
            0.7152 * (frame.rgb[k + 1] ?? 0) +
            0.0722 * (frame.rgb[k + 2] ?? 0);
          if (i < width / 2) {
            leftSum += lum;
            leftCount++;
          } else {
            rightSum += lum;
            rightCount++;
          }
        }
      }
      expect(leftCount).toBeGreaterThan(100);
      expect(rightCount).toBeGreaterThan(100);
      const leftMean = leftSum / leftCount;
      const rightMean = rightSum / rightCount;
      expect(leftMean).toBeGreaterThan(rightMean * 1.15);

      // The asymmetry must also survive tone mapping at the default exposure:
      // a linear-space ratio is worthless to a viewer if 1 - exp(-x) crushes
      // both wings to the same white. These bounds pin the shipped look —
      // visibly brighter approaching side, no clipping, warm blackbody color.
      const mapped = toneMap(frame, 1);
      const left = { n: 0, r: 0, g: 0, b: 0 };
      const right = { n: 0, r: 0, g: 0, b: 0 };
      let maxChannel = 0;
      for (let j = 0; j < height; j++) {
        for (let i = 0; i < width; i++) {
          if (frame.fates[j * width + i] !== FATE_DISK) continue;
          const k = (j * width + i) * 3;
          const side = i < width / 2 ? left : right;
          side.n++;
          side.r += mapped[k] ?? 0;
          side.g += mapped[k + 1] ?? 0;
          side.b += mapped[k + 2] ?? 0;
          maxChannel = Math.max(
            maxChannel,
            mapped[k] ?? 0,
            mapped[k + 1] ?? 0,
            mapped[k + 2] ?? 0,
          );
        }
      }
      const tonemappedLuma = (s: { n: number; r: number; g: number; b: number }) =>
        (0.2126 * s.r + 0.7152 * s.g + 0.0722 * s.b) / s.n;
      const leftLuma = tonemappedLuma(left);
      const rightLuma = tonemappedLuma(right);
      // Approaching side visibly brighter on screen, not just in linear space.
      expect(leftLuma).toBeGreaterThan(rightLuma * 1.15);
      // Bright wing clearly visible but below tone-map saturation.
      expect(leftLuma).toBeGreaterThan(80);
      expect(maxChannel).toBeLessThan(245);
      // Blackbody warmth: the receding (redshifted) side reads amber, with
      // the red channel comfortably above blue.
      expect(right.r / right.n).toBeGreaterThan((right.b / right.n) * 1.25);

      // Drop a demo frame where the integration pass can eyeball it; a
      // read-only filesystem must not fail the physics assertions above.
      try {
        const png = join(tmpdir(), "event-horizon-cpu-demo.png");
        const ppm = join(tmpdir(), "event-horizon-cpu-demo.ppm");
        writeFileSync(png, encodePNG(frame));
        writeFileSync(ppm, encodePPM(frame));
        console.info(`cpu demo frame written to ${png} and ${ppm}`);
      } catch {
        // Best-effort artifact only.
      }
    },
    300_000,
  );

  // Regenerates the committed hero reference frame. Opt-in via environment
  // variable so a normal test run never writes into the repository:
  //   EH_WRITE_REFERENCE=1 npx vitest run tests/render.test.ts
  it.runIf(process.env["EH_WRITE_REFERENCE"] === "1")(
    "writes frames/reference.png at the canonical hero view",
    () => {
      const elevation = 0.14;
      const D = 40;
      const frame = renderFrame({
        cameraPos: [D * Math.cos(elevation), 0, D * Math.sin(elevation)],
        fovY: Math.PI / 3,
        width: 512,
        height: 512,
        M: 1,
        showDisk: true,
      });
      writeFileSync(
        fileURLToPath(new URL("../frames/reference.png", import.meta.url)),
        encodePNG(frame),
      );
    },
    900_000,
  );

  it("encodePPM emits a valid P6 header and full pixel payload", () => {
    const frame: CpuFrame = {
      width: 4,
      height: 3,
      rgb: new Float32Array(4 * 3 * 3).map((_, k) => (k % 7) / 7),
      fates: new Uint8Array(4 * 3),
    };
    const bytes = encodePPM(frame);
    const header = "P6\n4 3\n255\n";
    expect(bytes.length).toBe(header.length + 4 * 3 * 3);
    for (let i = 0; i < header.length; i++) {
      expect(bytes[i]).toBe(header.charCodeAt(i));
    }
    const expected = toneMap(frame);
    for (let k = 0; k < expected.length; k++) {
      expect(bytes[header.length + k]).toBe(expected[k]);
    }
  });

  it("encodePNG emits a structurally valid PNG whose pixels round-trip", () => {
    const width = 5;
    const height = 4;
    const frame: CpuFrame = {
      width,
      height,
      rgb: new Float32Array(width * height * 3).map((_, k) => ((k * 37) % 11) / 11),
      fates: new Uint8Array(width * height),
    };
    const bytes = encodePNG(frame);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

    const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    for (let i = 0; i < signature.length; i++) {
      expect(bytes[i]).toBe(signature[i]);
    }

    // Walk the chunk list.
    const chunks: Array<{ type: string; offset: number; length: number }> = [];
    let o = 8;
    while (o < bytes.length) {
      const length = view.getUint32(o);
      const type = String.fromCharCode(
        bytes[o + 4] ?? 0,
        bytes[o + 5] ?? 0,
        bytes[o + 6] ?? 0,
        bytes[o + 7] ?? 0,
      );
      chunks.push({ type, offset: o + 8, length });
      o += 12 + length;
    }
    expect(o).toBe(bytes.length);
    expect(chunks.map((c) => c.type)).toEqual(["IHDR", "IDAT", "IEND"]);

    const ihdr = chunks[0];
    expect(ihdr).toBeDefined();
    if (ihdr === undefined) return;
    expect(view.getUint32(ihdr.offset)).toBe(width);
    expect(view.getUint32(ihdr.offset + 4)).toBe(height);
    expect(bytes[ihdr.offset + 8]).toBe(8); // bit depth
    expect(bytes[ihdr.offset + 9]).toBe(2); // truecolor RGB

    // Un-store the deflate blocks and check the scanlines byte-for-byte.
    const idat = chunks[1];
    expect(idat).toBeDefined();
    if (idat === undefined) return;
    let z = idat.offset;
    expect(bytes[z]).toBe(0x78);
    z += 2;
    const inflated: number[] = [];
    for (;;) {
      const final = bytes[z] ?? 0;
      expect(final === 0 || final === 1).toBe(true);
      const len = (bytes[z + 1] ?? 0) | ((bytes[z + 2] ?? 0) << 8);
      const nlen = (bytes[z + 3] ?? 0) | ((bytes[z + 4] ?? 0) << 8);
      expect(len ^ nlen).toBe(0xffff);
      z += 5;
      for (let i = 0; i < len; i++) inflated.push(bytes[z + i] ?? 0);
      z += len;
      if (final === 1) break;
    }

    const px = toneMap(frame);
    const stride = width * 3;
    expect(inflated.length).toBe(height * (1 + stride));
    for (let j = 0; j < height; j++) {
      expect(inflated[j * (1 + stride)]).toBe(0); // filter byte
      for (let i = 0; i < stride; i++) {
        expect(inflated[j * (1 + stride) + 1 + i]).toBe(px[j * stride + i]);
      }
    }
  });
});
