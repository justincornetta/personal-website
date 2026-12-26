// Speech to text on the server itself, with NVIDIA's Parakeet model through
// sherpa-onnx. The recording never leaves this machine, and is only ever held
// in memory.
import { createRequire } from "node:module";
import { join } from "node:path";

// folder: has the model in it (see setup.sh), and sherpa-onnx-node.
// Returns a function from a WAV file (16 bit, mono) to what was said.
export async function open(folder) {
  const { OfflineRecognizer } = createRequire(join(folder, "x.js"))("sherpa-onnx-node"), m = (f) => join(folder, "model", f);
  const ears = await OfflineRecognizer.createAsync({
    featConfig: { sampleRate: 16000, featureDim: 80 },
    modelConfig: { transducer: { encoder: m("encoder.int8.onnx"), decoder: m("decoder.int8.onnx"), joiner: m("joiner.int8.onnx") }, tokens: m("tokens.txt"), numThreads: 2, provider: "cpu", modelType: "nemo_transducer", debug: 0 },
  });
  return async (wav) => {
    const n = (wav.length - 44) >> 1, samples = new Float32Array(Math.max(0, n));
    for (let i = 0; i < n; i++) samples[i] = wav.readInt16LE(44 + i * 2) / 32768;
    const s = ears.createStream();
    s.acceptWaveform({ sampleRate: wav.readUInt32LE(24), samples });
    await ears.decodeAsync(s);
    return ears.getResult(s).text.trim();
  };
}
