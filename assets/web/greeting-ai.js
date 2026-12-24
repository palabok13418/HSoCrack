const MODEL_ID = 'HuggingFaceTB/SmolLM2-135M-Instruct';
const MODEL_DTYPE = 'q4f16';
const TRANSFORMERS_VERSION = '4.3.2';
const TRANSFORMERS_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@' + TRANSFORMERS_VERSION;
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
  if (/\b(?:good\s+(?:morning|afternoon|evening|night)|weather|forecast|temperature|stockton|news|headline|breaking|current events|degrees fahrenheit)\b/i.test(text)) {
    return '';
  }
  const normalizedName = String(name || '').trim().toLocaleLowerCase();
  if (normalizedName && text.toLocaleLowerCase().includes(normalizedName)) return '';

  return /[.!?]$/.test(text) ? text : text + '.';
}

function localGreetingPrompt(salutation, name) {
  return [
    {
      role: 'system',
      content: [
        'You write short, natural greeting continuations for a personal dashboard.',
        'Write exactly one friendly, relaxed English sentence of 4 to 14 words.',
        'It must naturally continue the greeting already shown.',
        'Do not repeat the greeting, the person’s name, or the time of day.',
        'Do not mention weather, temperature, location, news, headlines, events, or factual updates.',
        'Do not use emojis, markdown, quotation marks, or an introduction.',
        'Return only the one sentence.',
      ].join(' '),
    },
    {
      role: 'user',
      content: 'The greeting already displayed is: "' + salutation + '" Addressed to ' + name + '. Write a fresh, warm continuation.',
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
      env.backends.onnx.wasm.wasmPaths = TRANSFORMERS_URL + '/dist/';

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

export async function generateLocalGreeting(name, salutation) {
  const cleanName = String(name || 'Member').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 48) || 'Member';
  const baseGreeting = String(salutation || '').trim();
  if (!baseGreeting) return null;

  const generator = await getGreetingPipeline();
  if (!generator) return null;

  const result = await generator(localGreetingPrompt(baseGreeting, cleanName), {
    max_new_tokens: 28,
    do_sample: true,
    temperature: 0.85,
    top_p: 0.92,
    repetition_penalty: 1.12,
  });
  const continuation = sanitizeGreetingContinuation(getGeneratedText(result), cleanName);
  return continuation ? baseGreeting + ' ' + continuation : null;
}
