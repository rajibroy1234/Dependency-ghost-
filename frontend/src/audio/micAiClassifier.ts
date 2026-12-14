import '@tensorflow/tfjs-backend-cpu';
import * as tf from '@tensorflow/tfjs-core';
import * as tflite from '@tensorflow/tfjs-tflite';

export type YamnetClass = { className: string; score: number };

let modelPromise: Promise<tflite.TFLiteModel> | undefined;
let labelsPromise: Promise<string[]> | undefined;

function asset(path: string): string {
  return `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`;
}

function parseCsvRow(line: string): string[] {
  const values: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"' && line[i + 1] === '"' && quoted) { cell += '"'; i += 1; }
    else if (char === '"') quoted = !quoted;
    else if (char === ',' && !quoted) { values.push(cell); cell = ''; }
    else cell += char;
  }
  values.push(cell);
  return values;
}

async function loadLabels(): Promise<string[]> {
  if (!labelsPromise) {
    labelsPromise = fetch(asset('models/yamnet/yamnet_class_map.csv'))
      .then((response) => { if (!response.ok) throw new Error('YAMNet class map could not be loaded'); return response.text(); })
      .then((csv) => csv.split(/\r?\n/).slice(1).filter(Boolean).map((line) => parseCsvRow(line)[2] || 'Unknown'));
  }
  return labelsPromise;
}

export function loadYamnet(): Promise<tflite.TFLiteModel> {
  if (!modelPromise) {
    tflite.setWasmPath(asset('tfjs/'));
    modelPromise = (async () => {
      await tf.setBackend('cpu');
      await tf.ready();
      return tflite.loadTFLiteModel(asset('models/yamnet/yamnet.tflite'), { numThreads: 1 });
    })();
  }
  return modelPromise;
}

export async function classifyYamnet(waveform16k: Float32Array): Promise<YamnetClass[]> {
  const [model, labels] = await Promise.all([loadYamnet(), loadLabels()]);
  const input = tf.tensor1d(waveform16k, 'float32');
  let output: tf.Tensor | tf.Tensor[] | tf.NamedTensorMap;
  try {
    output = model.predict(input);
  } finally {
    input.dispose();
  }

  const scoreTensor = (Array.isArray(output)
    ? output[0]
    : ('dataId' in output ? output : Object.values(output)[0])) as tf.Tensor;
  if (!scoreTensor || typeof scoreTensor.data !== 'function') throw new Error('YAMNet did not return a score tensor');
  try {
    const scores = await scoreTensor.data();
    const shape = Array.from(scoreTensor.shape);
    const classCount = Math.min(labels.length, shape[shape.length - 1] || labels.length);
    const frames = Math.max(1, Math.floor(scores.length / classCount));
    const means = Array.from({ length: classCount }, (_, classIndex) => {
      let sum = 0;
      for (let frame = 0; frame < frames; frame += 1) sum += scores[frame * classCount + classIndex] || 0;
      return sum / frames;
    });
    return means.map((score, index) => ({ className: labels[index] || `Class ${index}`, score }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);
  } finally {
    scoreTensor.dispose();
    if (Array.isArray(output)) output.slice(1).forEach((tensor) => (tensor as tf.Tensor).dispose());
    else if (!('dataId' in output)) Object.values(output).slice(1).forEach((tensor) => (tensor as tf.Tensor).dispose());
  }
}
