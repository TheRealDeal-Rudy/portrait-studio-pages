import { ImageSegmenter } from "./assets/mediapipe/vision_bundle.mjs";

// MediaPipe Tasks Vision 0.10.21 and Google's float16 SelfieSegmenter v1.
// The portable WASM build also works on devices without SIMD instructions.
const asset = name => new URL("./assets/mediapipe/" + name, import.meta.url).href;
let loading;

function getSegmenter() {
  if (!loading) {
    loading = ImageSegmenter.createFromOptions({
      wasmLoaderPath: asset("vision_wasm_nosimd_internal.js"),
      wasmBinaryPath: asset("vision_wasm_nosimd_internal.wasm")
    }, {
      baseOptions: { modelAssetPath: asset("selfie_segmenter.tflite"), delegate: "CPU" },
      runningMode: "IMAGE",
      outputConfidenceMasks: true,
      outputCategoryMask: false
    }).catch(() => {
      loading = undefined;
      throw new Error("Couldn’t start background removal. Try again or choose a photo with transparency.");
    });
  }
  return loading;
}

export async function removePortraitBackground(canvas) {
  const segmenter = await getSegmenter();
  segmenter.segment(canvas, result => {
    // This model has one confidence channel, the probability of a person.
    const mask = result.confidenceMasks[0];
    const scores = mask.getAsFloat32Array();
    const matte = document.createElement("canvas");
    matte.width = mask.width;
    matte.height = mask.height;
    const matteCtx = matte.getContext("2d");
    const pixels = matteCtx.createImageData(matte.width, matte.height);
    let foreground = 0;
    for (let i = 0; i < scores.length; i++) {
      if (scores[i] > .5) foreground++;
      const alpha = Math.max(0, Math.min(1, (scores[i] - .10) / .80));
      pixels.data[i * 4 + 3] = 255 * alpha * alpha * (3 - 2 * alpha);
    }
    if (foreground < scores.length * .003) {
      throw new Error("Couldn’t find a person. Try a clearer portrait or a transparent PNG.");
    }
    matteCtx.putImageData(pixels, 0, 0);
    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(matte, 0, 0, canvas.width, canvas.height);
    ctx.restore();
  });
}
