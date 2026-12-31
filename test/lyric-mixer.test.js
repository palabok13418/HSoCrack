import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LyricMixerService,
  parseLyricTime,
  parseSyllableTtml,
  formatSyncedLyricPages,
  formatLiveLyricLines,
} from '../src/services/lyric-mixer.js';

const sampleTtml = `<?xml version="1.0"?>
<tt xmlns="http://www.w3.org/ns/ttml">
  <body><div>
    <p begin="00:00:01.000" end="00:00:02.000">
      <span begin="00:00:01.000" end="00:00:01.250">Hel</span>
      <span begin="00:00:01.250" end="00:00:01.500">lo </span>
      <span begin="00:00:01.500" end="00:00:01.700">world </span>
      <span begin="00:00:01.700" end="00:00:01.850">again </span>
      <span begin="00:00:01.850" end="00:00:02.000">now</span>
    </p>
  </div></body>
</tt>`;

test('parses TTML clock, short-clock, seconds, and milliseconds', () => {
  assert.equal(parseLyricTime('00:00:02.500'), 2500);
  assert.equal(parseLyricTime('01:02.250'), 62250);
  assert.equal(parseLyricTime('1.25s'), 1250);
  assert.equal(parseLyricTime('250ms'), 250);
  assert.equal(parseLyricTime('unknown'), null);
});

test('extracts real timed spans from TTML without fabricating line-level timing', () => {
  const tokens = parseSyllableTtml(sampleTtml);
  assert.equal(tokens.length, 5);
  assert.deepEqual(tokens.map((token) => token.text), ['Hel', 'lo', 'world', 'again', 'now']);
  assert.equal(tokens[0].startMs, 1000);
  assert.equal(tokens[4].endMs, 2000);
  assert.equal(tokens[0].lineIndex, 0);
});

test('formats provider-timed spans as timestamped lyric lines', () => {
  const tokens = parseSyllableTtml(sampleTtml);
  assert.deepEqual(formatSyncedLyricPages({ tokens }), [
    '[00:01] Hello world again now',
  ]);
  assert.deepEqual(formatSyncedLyricPages({ tokens: [] }), []);
});

test('groups provider-timed spans into live lyric lines', () => {
  const lines = formatLiveLyricLines({ tokens: parseSyllableTtml(sampleTtml) });
  assert.deepEqual(lines, [{
    lineIndex: 0,
    startMs: 1000,
    endMs: 2000,
    text: 'Hello world again now',
  }]);
  assert.deepEqual(formatLiveLyricLines({ tokens: [] }), []);
});

test('preserves spaces between adjacent TTML word spans', () => {
  const words = ['And', "it's", 'in', 'my', 'hands', 'to', 'show', 'you', 'all', 'my', 'work'];
  const spans = words.map((word, index) => {
    const start = 1000 + index * 250;
    return '<span begin="' + start + 'ms" end="' + (start + 200) + 'ms">' + word + '</span>';
  }).join(' ');
  const ttml = '<tt><body><div><p begin="1s" end="4s">' + spans + '</p></div></body></tt>';
  const tokens = parseSyllableTtml(ttml);
  assert.equal(tokens.length, words.length);
  assert.equal(formatLiveLyricLines({ tokens })[0].text, "And it's in my hands to show you all my work");
});

test('infers spaces from gaps between word-timed spans when providers omit separators', () => {
  const words = ['And', "it's", 'in', 'my', 'hands', 'to', 'show', 'you', 'all', 'my', 'work'];
  const spans = words.map((word, index) => {
    const start = 1000 + index * 300;
    return '<span begin="' + start + 'ms" end="' + (start + 180) + 'ms">' + word + '</span>';
  }).join('');
  const ttml = '<tt><body><div><p begin="1s" end="5s">' + spans + '</p></div></body></tt>';
  const tokens = parseSyllableTtml(ttml);
  assert.equal(formatLiveLyricLines({ tokens })[0].text, "And it's in my hands to show you all my work");
});

test('falls back to Unison rich-sync and preserves its contributor attribution', async () => {
  const calls = [];
  const fetchImpl = async (input) => {
    const url = String(input);
    calls.push(url);
    let body = '{}';
    if (url.includes('lrc.red/search.json')) body = JSON.stringify({ hits: [] });
    else if (url.includes('itunes.apple.com/search')) body = JSON.stringify({ results: [] });
    else if (url.includes('lyrics-api.binimum.org/?')) body = JSON.stringify({ results: [] });
    else if (url.includes('api.betterlyrics.org/getLyrics')) body = JSON.stringify({});
    else if (url.includes('/v2/lyrics/get')) body = JSON.stringify({});
    else if (new URL(url).hostname === 'unison.betterlyrics.org' && new URL(url).pathname === '/lyrics' && new URL(url).searchParams.has('song')) {
      body = JSON.stringify({
        success: true,
        data: {
          videoId: 'Ugr4KKK_SqY',
          format: 'ttml',
          syncType: 'richsync',
          lyrics: sampleTtml,
          submitter: { displayName: 'Lyric Contributor', keyId: 'a'.repeat(64) },
        },
      });
    } else throw new Error('Unexpected test URL: ' + url);
    return { ok: true, status: 200, text: async () => body };
  };

  const mixer = new LyricMixerService({ fetchImpl, timeoutMs: 100 });
  const result = await mixer.fetchTrack({
    id: 'unison-track',
    title: 'Test Song',
    artist: 'Test Artist',
    duration: 180,
  });
  assert.equal(result.provider, 'Unison');
  assert.equal(result.attribution.videoId, 'Ugr4KKK_SqY');
  assert.equal(result.attribution.submitter.displayName, 'Lyric Contributor');
  assert.ok(calls.some((url) => new URL(url).hostname === 'unison.betterlyrics.org' && new URL(url).pathname === '/lyrics' && new URL(url).searchParams.get('song') === 'Test Song'));
});

test('parses namespaced TTML paragraph and span elements', () => {
  const namespaced = `<tt:tt xmlns:tt="http://www.w3.org/ns/ttml"><tt:body><tt:div>
    <tt:p begin="00:00:01.000" end="00:00:02.000">
      <tt:span begin="00:00:01.000" end="00:00:01.250">Hel</tt:span>
      <tt:span begin="00:00:01.250" end="00:00:01.500">lo </tt:span>
      <tt:span begin="00:00:01.500" end="00:00:01.700">world </tt:span>
      <tt:span begin="00:00:01.700" end="00:00:01.850">again </tt:span>
      <tt:span begin="00:00:01.850" end="00:00:02.000">now</tt:span>
    </tt:p>
  </tt:div></tt:body></tt:tt>`;
  assert.deepEqual(formatSyncedLyricPages({ tokens: parseSyllableTtml(namespaced) }), [
    '[00:01] Hello world again now',
  ]);
});

test('does not convert line-only TTML into invented syllable timing', () => {
  const lineOnly = '<tt><body><div><p begin="1s" end="4s">Hello there</p></div></body></tt>';
  assert.deepEqual(parseSyllableTtml(lineOnly), []);
});

test('falls through lrc.red and PaxSenix to BiniLyrics rich-sync TTML', async () => {
  const calls = [];
  const fetchImpl = async (input) => {
    const url = String(input);
    calls.push(url);
    let body = '{}';
    if (url.includes('lrc.red/search.json')) body = JSON.stringify({ hits: [] });
    else if (url.includes('itunes.apple.com/search')) body = JSON.stringify({ results: [] });
    else if (url.includes('lyrics-api.binimum.org/?')) {
      body = JSON.stringify({
        results: [{
          title: 'Test Song',
          artist: 'Test Artist',
          timing_type: 'word',
          duration: 180,
          lyricsUrl: 'https://lyrics-api.binimum.org/sample.ttml',
        }],
      });
    } else if (url.endsWith('/sample.ttml')) body = sampleTtml;
    else throw new Error('Unexpected test URL: ' + url);
    return { ok: true, status: 200, text: async () => body };
  };

  const mixer = new LyricMixerService({ fetchImpl, timeoutMs: 100 });
  const result = await mixer.fetchTrack({
    id: 'test-track',
    title: 'Test Song',
    artist: 'Test Artist',
    duration: 180,
  });
  assert.equal(result.provider, 'BiniLyrics');
  assert.equal(result.tokens.length, 5);
  assert.ok(calls.some((url) => url.includes('lrc.red/search.json')));
  assert.ok(calls.some((url) => url.includes('itunes.apple.com/search')));
  assert.ok(calls.some((url) => url.endsWith('/sample.ttml')));
});

test('fetches Apple Music TTML from AMLL, Zarz, and PaxSenix without member authorization', async () => {
  const providers = [
    {
      name: 'AMLL TTML DB',
      host: 'api.amll.dev',
      pathname: '/v1/lyrics/get',
      response: { status: 200, data: { lyrics: sampleTtml } },
    },
    {
      name: 'Zarz',
      host: 'api.zarz.moe',
      pathname: '/apple-music/lyrics',
      response: { ttmlContent: sampleTtml },
    },
    {
      name: 'PaxSenix',
      host: 'lyrics.paxsenix.org',
      pathname: '/apple-music/lyrics',
      response: sampleTtml,
    },
  ];

  for (const provider of providers) {
    const calls = [];
    const fetchImpl = async (input) => {
      const url = new URL(String(input));
      calls.push(url);
      if (provider.name !== 'AMLL TTML DB') assert.equal(url.searchParams.get('id'), '1234567890');
      if (provider.name === 'AMLL TTML DB') {
        assert.equal(url.searchParams.get('appleMusicId'), '1234567890');
      }
      return {
        ok: true,
        status: 200,
        text: async () => typeof provider.response === 'string'
          ? provider.response
          : JSON.stringify(provider.response),
      };
    };
    const mixer = new LyricMixerService({ fetchImpl, timeoutMs: 100 });
    const result = await mixer.fetchTrack({
      appleMusicId: '1234567890',
      title: 'Test Song',
      artist: 'Test Artist',
      duration: 180,
    }, { providerOrder: [provider.name] });

    assert.equal(result.provider, provider.name);
    assert.equal(result.timingFormat, 'ttml');
    assert.equal(result.tokens.length, 5);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].hostname, provider.host);
    assert.equal(calls[0].pathname, provider.pathname);
  }
});

test('compares shared and unique lyric words and derives beat-aware phrase cues', async () => {
  const mixer = new LyricMixerService();
  const tokens = (words, lineIndex, startMs) => words.flatMap((word, index) => {
    const split = Math.max(1, Math.ceil(word.length / 2));
    const start = startMs + index * 1000;
    return [
      { text: word.slice(0, split), startMs: start, endMs: start + 450, lineIndex, endsWord: false },
      { text: word.slice(split) + ' ', startMs: start + 450, endMs: start + 1000, lineIndex, endsWord: true },
    ];
  });
  mixer.fetchTrack = async (track) => track.id === 'out'
    ? { provider: 'lrc.red', tokens: tokens(['hello', 'world', 'goodbye'], 7, 160000) }
    : { provider: 'Unison', tokens: tokens(['hello', 'world', 'sunrise'], 2, 1000) };

  const result = await mixer.analyzePair(
    { id: 'out', duration: 180 },
    { id: 'in', duration: 200 },
    {
      outgoing: { downbeats: [160, 164, 168, 172] },
      incoming: { downbeats: [0.5, 2.5, 4.5] },
    },
  );

  assert.equal(result.style, 'call-and-response');
  assert.equal(result.sharedWordCount, 2);
  assert.equal(result.outgoingUniqueWordCount, 1);
  assert.equal(result.incomingUniqueWordCount, 1);
  assert.equal(result.sharedSequenceLength, 2);
  assert.equal(result.outgoingSafeStart, 164);
  assert.equal(result.incomingCue, 0.5);
  assert.equal(result.outgoingProvider, 'lrc.red');
  assert.equal(result.incomingProvider, 'Unison');
});


test('uses the selected LRCLIB provider and converts synced LRC lines into timed lyric rows', async () => {
  const calls = [];
  const fetchImpl = async (input) => {
    const url = new URL(String(input));
    calls.push(url.toString());
    if (url.hostname === 'lrclib.net' && url.pathname === '/api/get') {
      return {
        ok: true,
        status: 200,
        headers: { get: () => null },
        text: async () => JSON.stringify({
          id: 123,
          trackName: 'Test Song',
          artistName: 'Test Artist',
          albumName: 'Test Album',
          duration: 180,
          syncedLyrics: '[00:01.000]First line\n[00:03.250]Second line\n[00:05.500]Third line',
          plainLyrics: 'First line\nSecond line\nThird line',
        }),
      };
    }
    throw new Error('Unexpected lyrics provider request: ' + url.toString());
  };

  const mixer = new LyricMixerService({ fetchImpl, timeoutMs: 100 });
  const result = await mixer.fetchTrack({
    id: 'lrclib-test-track',
    title: 'Test Song',
    artist: 'Test Artist',
    album: 'Test Album',
    duration: 180,
  }, {
    providerOrder: ['LRCLIB (LYRICSFILE FORMAT)', 'lrc.red'],
  });

  assert.equal(result.provider, 'LRCLIB (LYRICSFILE FORMAT)');
  assert.equal(result.timingFormat, 'line-synced');
  assert.deepEqual(formatLiveLyricLines(result).map((line) => line.text), [
    'First line', 'Second line', 'Third line',
  ]);
  assert.deepEqual(formatLiveLyricLines(result).map((line) => line.startMs), [
    1000, 3250, 5500,
  ]);
  assert.equal(calls.length, 1);
  assert.equal(new URL(calls[0]).hostname, 'lrclib.net');
});

test('skips unavailable or unsupported lyric providers in the saved priority order', async () => {
  const calls = [];
  const fetchImpl = async (input) => {
    const url = new URL(String(input));
    calls.push(url.hostname + url.pathname);
    if (url.hostname === 'lrclib.net' && url.pathname === '/api/get') {
      return {
        ok: true,
        status: 200,
        headers: { get: () => null },
        text: async () => JSON.stringify({
          trackName: 'Test Song',
          artistName: 'Test Artist',
          duration: 180,
          syncedLyrics: '[00:01.000]First line\n[00:03.000]Second line\n[00:05.000]Third line',
        }),
      };
    }
    throw new Error('Unexpected provider call: ' + url.toString());
  };

  const mixer = new LyricMixerService({ fetchImpl, timeoutMs: 100 });
  const result = await mixer.fetchTrack({
    id: 'lrclib-priority-track',
    title: 'Test Song',
    artist: 'Test Artist',
    duration: 180,
  }, {
    providerOrder: ['Apple Music', 'Spotify', 'LRCLIB (LYRICSFILE)'],
  });

  assert.equal(result.provider, 'LRCLIB (LYRICSFILE)');
  assert.deepEqual(calls, ['lrclib.net/api/get']);
});
