const WAKE_PATTERN = /^hey[\\s,]+bit\\b[\\s,.:;-]*/i;

export function stripWakePhrase(transcript) {
  const clean = String(transcript || '').trim().replace(/[.!?]+$/g, '');
  const match = clean.match(WAKE_PATTERN);
  return match ? { wake: 'hey-bit', command: clean.slice(match[0].length).trim() } : null;
}

export function parseVoiceCommand(text) {
  const raw = String(text || '').trim().replace(/[.!?]+$/g, '');
  const value = raw.toLowerCase().replace(/\\s+/g, ' ');
  if (!value) return { action: 'empty' };

  let match;
  if (/^(?:end|stop) everything$/.test(value)) return { action: 'end-everything' };
  if (/^(?:start|create)(?: a)? party$/.test(value)) return { action: 'party-create' };
  if (/^end(?: the)? party$/.test(value)) return { action: 'party-end' };
  if (/^transfer ownership$/.test(value)) return { action: 'transfer-ownership' };
  if (/^(?:save|save it|save until tomorrow)$/.test(value)) return { action: 'save' };
  if (/^(?:status|bot status)$/.test(value)) return { action: 'status' };
  if ((match = value.match(/^(?:play|put on|start playing)\\s+(.+)$/))) {
    const query = raw.slice(raw.toLowerCase().indexOf(match[1])).trim();
    return { action: 'play', query };
  }
  if (/^(pause|pause the music)$/.test(value)) return { action: 'pause' };
  if (/^(resume|continue|unpause|keep playing)$/.test(value)) return { action: 'resume' };
  if (/^(previous|go back|previous song)$/.test(value)) return { action: 'previous' };
  if (/^(stop|stop music)$/.test(value)) return { action: 'stop' };
  if (/^(shuffle|shuffle the queue)$/.test(value)) return { action: 'shuffle' };
  if ((match = value.match(/^seek(?: to)?\\s+([\\d:]+)$/))) return { action: 'seek', time: match[1] };
  if ((match = value.match(/^loop(?: mode)?\\s+(off|none|track|song|queue|all)$/))) return { action: 'loop', mode: match[1] };
  if (value === 'loop') return { action: 'loop', mode: 'track' };
  return { action: 'unknown' };
}
