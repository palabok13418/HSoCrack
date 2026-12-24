const MODEL_ID = 'HuggingFaceTB/SmolLM2-135M-Instruct';
const MODEL_DTYPE = 'q4f16';
const TRANSFORMERS_VERSION = '4.3.2';
const TRANSFORMERS_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@' + TRANSFORMERS_VERSION;
const ONNX_RUNTIME_WEB_VERSION = '1.31.0-dev.20260914-8d85527a0';
const ONNX_RUNTIME_WASM_URL = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@' + ONNX_RUNTIME_WEB_VERSION + '/dist/';
let pipelinePromise = null;
let adapterPromise = null;

export function sanitizeGreetingContinuation(value, name = '') {
  let text = String(value || '')
    .replace(/<\|[^>]*\|>/g, ' ')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/^\s*(?:assistant\s*:\s*)?/i, '')
    .replace(/[“”"]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!text) return '';
  const firstSentence = text.match(/^.*?(?:[.!?](?=\s|$)|$)/u)?.[0] || text;
  text = firstSentence.trim().replace(/^[,;:—–-]+\s*/, '');
  if (!text || text.length > 132) return '';

  const words = text.split(/\s+/).filter(Boolean);
  if (words.length < 4 || words.length > 18) return '';
  if (/[<>{}\[\]|\\]/.test(text)) return '';
  if (/\b(?:good\s+(?:morning|afternoon|evening|night)|stockton|news|headline|breaking|local update|community event|current events)\b/i.test(text) || /\b\d{1,3}\s*°?\s*(?:F|fahrenheit)\b/i.test(text)) {
    return '';
  }
  const normalizedName = String(name || '').trim().toLocaleLowerCase();
  if (normalizedName && text.toLocaleLowerCase().includes(normalizedName)) return '';

  return /[.!?]$/.test(text) ? text : text + '.';
}

function localGreetingPrompt(salutation, name, weather) {
  const condition = String(weather?.condition || '').trim().slice(0, 40);
  const temperature = Number.isFinite(Number(weather?.temperatureF))
    ? Math.round(Number(weather.temperatureF)) + '°F'
    : '';
  const feelsLike = Number.isFinite(Number(weather?.apparentTemperatureF))
    ? Math.round(Number(weather.apparentTemperatureF)) + '°F'
    : '';
  const facts = [
    condition ? 'condition: ' + condition : '',
    temperature ? 'temperature: ' + temperature : '',
    feelsLike ? 'feels like: ' + feelsLike : '',
  ].filter(Boolean).join('; ');

  return [
    {
      role: 'system',
      content: [
        'You write short, natural greeting continuations for a personal dashboard.',
        'Write exactly one friendly, relaxed English sentence of 5 to 15 words.',
        'It must naturally continue the greeting already shown.',
        'Use the supplied weather facts only if they fit naturally.',
        'You may make a gentle reference to the supplied conditions, but do not repeat numeric temperatures or the city name.',
        'Never invent or change weather conditions. Do not mention news, headlines, events, or unrelated facts.',
        'Do not repeat the greeting, the person’s name, or the time of day.',
        'Do not use emojis, markdown, quotation marks, or an introduction.',
        'Return only the one sentence.',
      ].join(' '),
    },
    {
      role: 'user',
      content: 'The greeting already displayed is: "' + salutation + '". Current local weather facts: ' +
        (facts || 'not available') + '. Write a warm continuation addressed to ' + name + '.',
    },
  ];
}

async function getWebGpuAdapter() {
  if (!adapterPromise) {
    adapterPromise = (async () => {
      if (typeof navigator === 'undefined' || !navigator.gpu) return null;
      return navigator.gpu.requestAdapter();
    })().catch(() => null);
  }
  return adapterPromise;
}

async function getGreetingPipeline() {
  if (!pipelinePromise) {
    pipelinePromise = (async () => {
      const adapter = await getWebGpuAdapter();
      if (!adapter) return null;

      const { pipeline, env } = await import(TRANSFORMERS_URL);
      env.useBrowserCache = true;
      env.allowRemoteModels = true;
      // Transformers.js 4.3.2 bundles this exact ONNX Runtime Web build.
      // Its default WASM URL points at a missing file in the Transformers package.
      env.backends.onnx.wasm.wasmPaths = ONNX_RUNTIME_WASM_URL;

      return pipeline('text-generation', MODEL_ID, {
        dtype: MODEL_DTYPE,
        device: 'webgpu',
      });
    })().catch((error) => {
      pipelinePromise = null;
      throw error;
    });
  }
  return pipelinePromise;
}

function getGeneratedText(result) {
  const generated = result?.[0]?.generated_text;
  if (Array.isArray(generated)) {
    return generated.at(-1)?.content || '';
  }
  return typeof generated === 'string' ? generated : '';
}

export async function generateLocalGreeting(name, salutation, weather = null) {
  const cleanName = String(name || 'Member').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 48) || 'Member';
  const baseGreeting = String(salutation || '').trim();
  if (!baseGreeting) return null;

  const generator = await getGreetingPipeline();
  if (!generator) return null;

  const result = await generator(localGreetingPrompt(baseGreeting, cleanName, weather), {
    max_new_tokens: 28,
    do_sample: true,
    temperature: 0.85,
    top_p: 0.92,
    repetition_penalty: 1.12,
  });
  const continuation = sanitizeGreetingContinuation(getGeneratedText(result), cleanName);
  return continuation ? baseGreeting + ' ' + continuation : null;
}
