const WAKE_PATTERNS = [
  { name: 'clanker', regex: /^hey[\\s,]+clanker\\b[\\s,.:;-]*/i },
  // Speech-to-text can hear the spoken brand name as “Bit Coin” or “Bitcoin”.
  // Match aliases only at the beginning of an utterance, not in ordinary sentences.
  {
    name: 'bitchord',
    regex: /^(?:hey[\\s,]+)?(?:bit[\\s-]*chord|bitch[\\s-]+chord|bit[\\s-]*coin|bit[\\s-]*cord|bitch[\\s-]+cord|bit[\\s-]*core|bit[\\s-]*chored)\\b[\\s,.:;-]*/i,
  },
];

export function stripWakePhrase(transcript) {
  const clean = String(transcript || '').trim().replace(/[.!?]+$/g, '');
  for (const wake of WAKE_PATTERNS) {
    const match = clean.match(wake.regex);
    if (match) return { wake: wake.name, command: clean.slice(match[0].length).trim() };
  }
  return null;
}

export function parseVoiceCommand(text) {
  const raw = String(text || '').trim().replace(/[.!?]+$/g, '');
  const value = raw.toLowerCase().replace(/\\s+/g, ' ');
  if (!value) return { action: 'empty' };
  let m;
  if (/^(?:create|start) (?:a )?party$/.test(value)) return { action: 'party-create' };
  if (/^(?:end|stop) (?:the )?party$/.test(value)) return { action: 'party-end' };
  if (/^(?:party )?status$/.test(value)) return { action: 'party-status' };
  if ((m = value.match(/^(?:add|put) (.+) (?:to the )?queue next$/))) return { action: 'queuenext', query: raw.slice(m.index + m[0].indexOf(m[1])).replace(/\\s+(?:to the )?queue next$/i, '').trim() };
  if ((m = value.match(/^(?:play|put on|start playing)\\s+(.+)$/))) return { action: 'play', query: raw.slice(m.index + m[0].indexOf(m[1])).trim() };
  if ((m = value.match(/^(?:search for|search)\\s+(.+)$/))) return { action: 'search', query: raw.slice(m.index + m[0].indexOf(m[1])).trim() };
  if (/^(pause|pause the music)$/.test(value)) return { action: 'pause' };
  if (/^(resume|continue|unpause|keep playing)$/.test(value)) return { action: 'resume' };
  if (/^(skip|skip this|skip this song|next|next song)$/.test(value)) return { action: 'skip' };
  if (/^(previous|go back|previous song)$/.test(value)) return { action: 'previous' };
  if (/^(stop|stop music)$/.test(value)) return { action: 'stop' };
  if (/^(replay|restart|restart this song|play it again)$/.test(value)) return { action: 'replay' };
  if (/^(shuffle|shuffle the queue)$/.test(value)) return { action: 'shuffle' };
  if (/^(what'?s playing|what is playing|now playing|current song)$/.test(value)) return { action: 'nowplaying' };
  if (/^(show )?(the )?queue|what'?s next|what is next$/.test(value)) return { action: 'queue' };
  if (/^(clear|clear queue|clear the queue)$/.test(value)) return { action: 'clear' };
  if ((m = value.match(/^seek(?: to)?\\s+([\\d:]+)$/))) return { action: 'seek', time: m[1] };
  if ((m = value.match(/^loop\\s+(off|none|track|song|queue|all)$/))) return { action: 'loop', mode: m[1] };
  return { action: 'unknown' };
}
