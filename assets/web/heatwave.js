export const STOCKTON_TIME_ZONE = 'America/Los_Angeles';

export const STOCKTON_PALETTES = {
  midnight: ['#0F1626', '#1B2945', '#2E4566', '#5A7491', '#B9CDE0'],
  morning: ['#243440', '#526D7A', '#9BB1B8', '#E6CDB5', '#F7B984'],
  midday: ['#0F2F4F', '#1F6396', '#4E9CD1', '#A8D4EC', '#F5EFE1'],
  afternoon: ['#2D3530', '#526952', '#8C9A63', '#D4B46A', '#F5DCB0'],
  sunset: ['#1E1633', '#6E2448', '#C94C4C', '#F28C38', '#FFD480'],
  night: ['#0E1729', '#1D3557', '#466185', '#B0724E', '#F2B866'],
};

const BASE_SETTINGS = {
  tilt: 1,
  spacing: 0.95,
  spread: 1.55,
  stretch: 1.07,
  sharpness: 1.05,
  heat: 1,
  fill: 0.29,
  haze: 0.25,
  shimmer: 1.05,
  speed: 1.5,
  grain: 0.39,
};

const PHASES = [
  { name: 'midnight', start: 0 },
  { name: 'morning', start: 7 * 60 },
  { name: 'midday', start: 11 * 60 + 30 },
  { name: 'afternoon', start: 14 * 60 + 30 },
  { name: 'sunset', start: 16 * 60 + 45 },
  { name: 'night', start: 19 * 60 + 30 },
];

export function getStocktonAppearanceAt(minuteOfDay) {
  const minute = ((Math.floor(Number(minuteOfDay) || 0) % 1440) + 1440) % 1440;
  let phase = PHASES[0];
  for (const candidate of PHASES) {
    if (minute >= candidate.start) phase = candidate;
    else break;
  }

  const settings = { ...BASE_SETTINGS };
  if (phase.name === 'morning') {
    settings.haze = 0.5;
    settings.sharpness = 0.85;
  } else if (phase.name === 'sunset') {
    settings.heat = 1.3;
  } else if (phase.name === 'night' || phase.name === 'midnight') {
    settings.speed = 0.7;
    settings.grain = 0.25;
  }

  return {
    name: phase.name,
    colors: [...STOCKTON_PALETTES[phase.name]],
    settings,
  };
}

export function getStocktonMinuteOfDay(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: STOCKTON_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const hour = Number(parts.find((part) => part.type === 'hour')?.value || 0);
  const minute = Number(parts.find((part) => part.type === 'minute')?.value || 0);
  return hour * 60 + minute;
}

const MAX_COLORS = 5;
const INTRO_SECONDS = 3.4;
const MAX_RENDER_DIM = 2400;
const VERTEX_SHADER = [
  '#version 300 es',
  'void main() {',
  '  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));',
  '  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);',
  '}',
].join(String.fromCharCode(10));

const FRAGMENT_SHADER = [
  '#version 300 es',
  'precision highp float;',
  'uniform vec2 uRes;',
  'uniform float uTime;',
  'uniform vec3 uColors[5];',
  'uniform float uColorCount;',
  'uniform vec2 uOrigin;',
  'uniform float uScale;',
  'uniform float uAngle;',
  'uniform float uSpacing;',
  'uniform float uSpread;',
  'uniform float uStretch;',
  'uniform float uSharpness;',
  'uniform float uHeat;',
  'uniform float uFill;',
  'uniform float uHaze;',
  'uniform float uGrain;',
  'uniform float uSeed;',
  'uniform float uShimmer;',
  'uniform float uFlow;',
  'uniform vec2 uIntro;',
  'out vec4 outColor;',
  'uint hashu(uint x) {',
  '  x ^= x >> 16u; x *= 0x7feb352du;',
  '  x ^= x >> 15u; x *= 0x846ca68bu;',
  '  x ^= x >> 16u; return x;',
  '}',
  'float hash12(vec2 p) {',
  '  ivec2 c = ivec2(floor(p));',
  '  uint h = hashu(uint(c.x) * 0x9e3779b9u ^ hashu(uint(c.y) + 0x7f4a7c15u));',
  '  return float(h) / 4294967295.0;',
  '}',
  'float speckle(vec2 p) {',
  '  ivec2 c = ivec2(floor(p));',
  '  uint h = hashu(uint(c.x) * 0x9e3779b9u ^ hashu(uint(c.y) + 0x7f4a7c15u + uint(uSeed) * 0x632be5abu));',
  '  return float(h) / 4294967295.0;',
  '}',
  'float noise(vec2 p) {',
  '  vec2 i = floor(p);',
  '  vec2 f = fract(p);',
  '  f = f * f * (3.0 - 2.0 * f);',
  '  float a = hash12(i);',
  '  float b = hash12(i + vec2(1.0, 0.0));',
  '  float c = hash12(i + vec2(0.0, 1.0));',
  '  float d = hash12(i + vec2(1.0, 1.0));',
  '  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);',
  '}',
  'vec4 ramp(float v) {',
  '  float x = clamp(v, 0.0, 1.0) * uColorCount;',
  '  vec3 c = vec3(0.0);',
  '  float keep = 1.0;',
  '  for (int i = 0; i < 5; i++) {',
  '    if (float(i) >= uColorCount) break;',
  '    float w = smoothstep(float(i), float(i) + 1.0, x);',
  '    c = mix(c, uColors[i], w);',
  '    keep *= 1.0 - w;',
  '  }',
  '  return vec4(c, 1.0 - keep);',
  '}',
  'float feather(float x, float w) {',
  '  if (w <= 0.0) return 1.0;',
  '  float t = clamp(min(x, 1.0 - x) / w, 0.0, 1.0);',
  '  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);',
  '}',
  'void main() {',
  '  vec2 R = max(uRes, vec2(1.0));',
  '  vec2 uv = gl_FragCoord.xy / R;',
  '  vec2 P = (uv - uOrigin) * vec2(R.x / R.y, 1.0) * uScale;',
  '  if (uShimmer > 0.0) {',
  '    vec2 drift = vec2(0.0, -uFlow);',
  '    float n1 = noise(P * vec2(6.0, 4.0) + drift) + 0.5 * noise(P * vec2(13.0, 9.0) + drift * 1.7 + 17.0);',
  '    float n2 = noise(P * vec2(5.0, 7.0) + drift * 1.3 + 31.0);',
  '    P += uShimmer * vec2(0.02 * (n1 - 0.75), 0.01 * (n2 - 0.5));',
  '  }',
  '  float ca = cos(uAngle);',
  '  float sa = sin(uAngle);',
  '  P = vec2(ca * P.x - sa * P.y, sa * P.x + ca * P.y);',
  '  vec2 Q = P * vec2(uStretch, 1.0);',
  '  float r = length(Q);',
  '  float th = atan(Q.x, Q.y);',
  '  float rise = pow(max(r, 1e-4), 0.65) * 6.5;',
  '  float f = fract(rise / uSpacing - uTime * 0.15);',
  '  float sp = f < 0.6 ? 0.5 * f / 0.6 : 0.5 + 0.5 * (f - 0.6) / 0.4;',
  '  float ang = exp(-pow(abs(th) / (0.68 * uSpread), 2.4));',
  '  float wave = pow(sin(3.14159265 * sp), (1.6 + 2.6 * (1.0 - ang)) * uSharpness);',
  '  float amp = 0.55 + 0.10 * smoothstep(0.14, 0.28, r)',
  '                   + 0.10 * smoothstep(0.28, 0.43, r)',
  '                   + 0.13 * smoothstep(0.43, 0.63, r)',
  '                   + 0.12 * smoothstep(0.63, 0.85, r);',
  '  amp *= smoothstep(0.02, 0.12, r);',
  '  float floorv = uFill * smoothstep(0.45, 0.85, r);',
  '  float v = amp * ang * mix(wave, 1.0, floorv);',
  '  v += uHaze * exp(-pow(th / uSpread, 2.0)) * smoothstep(0.03, 0.3, r);',
  '  v *= uHeat;',
  '  v *= 1.0 - smoothstep(uIntro.x - 1.1, uIntro.x, rise);',
  '  v += uIntro.y * exp(-pow((rise - uIntro.x + 0.45) / 0.4, 2.0)) * ang * smoothstep(0.02, 0.12, r) * mix(0.3, 1.0, wave) * 0.5;',
  '  vec4 ink = ramp(v);',
  '  ink *= feather(uv.x, 0.0) * feather(uv.y, 0.0);',
  '  float speck = (speckle(gl_FragCoord.xy) - 0.5) * uGrain + (hash12(gl_FragCoord.xy) - 0.5) / 255.0;',
  '  outColor = vec4(clamp(ink.rgb + speck * ink.a, 0.0, ink.a), ink.a);',
  '}',
].join(String.fromCharCode(10));

function hexToRgb(hex) {
  const raw = String(hex).replace('#', '');
  return [
    parseInt(raw.slice(0, 2), 16) / 255,
    parseInt(raw.slice(2, 4), 16) / 255,
    parseInt(raw.slice(4, 6), 16) / 255,
  ];
}

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Could not create a Heatwave shader.');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) || 'Unknown shader error';
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

function createProgram(gl) {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  const program = gl.createProgram();
  if (!program) throw new Error('Could not create the Heatwave program.');
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program) || 'Unknown program link error';
    gl.deleteProgram(program);
    throw new Error(message);
  }
  const names = [
    'uRes', 'uTime', 'uColors', 'uColorCount', 'uOrigin', 'uScale',
    'uAngle', 'uSpacing', 'uSpread', 'uStretch', 'uSharpness',
    'uHeat', 'uFill', 'uHaze', 'uGrain', 'uSeed', 'uShimmer',
    'uFlow', 'uIntro',
  ];
  const uniforms = Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(program, name)]));
  return { program, uniforms };
}

function initializeHeatwave(canvas) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'default',
  });
  if (!gl) {
    document.body.classList.add('heatwave-fallback');
    return;
  }

  let scene;
  try {
    scene = createProgram(gl);
  } catch (error) {
    console.error('[web] Heatwave could not initialize:', error);
    document.body.classList.add('heatwave-fallback');
    return;
  }

  const vao = gl.createVertexArray();
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const initial = getStocktonAppearanceAt(getStocktonMinuteOfDay());
  let currentColors = initial.colors.map(hexToRgb);
  let currentSettings = { ...initial.settings };
  let fromColors = currentColors.map((color) => [...color]);
  let fromSettings = { ...currentSettings };
  let targetAppearance = initial;
  let transitionStarted = 0;
  let startedAt = 0;
  let lastFrame = 0;
  let elapsed = 0;
  let flow = 0;
  let frameNumber = 0;
  let raf = 0;
  let alive = true;
  let visible = !document.hidden;
  let width = 1;
  let height = 1;

  const colorData = new Float32Array(MAX_COLORS * 3);
  const introData = new Float32Array(2);
  const zeroWaves = new Float32Array(6);
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  const locateUniform = (name) => scene.uniforms[name];

  function beginTransition(next) {
    if (next.name === targetAppearance.name) return;
    fromColors = currentColors.map((color) => [...color]);
    fromSettings = { ...currentSettings };
    targetAppearance = next;
    transitionStarted = performance.now();
    if (reduceMotion) {
      currentColors = next.colors.map(hexToRgb);
      currentSettings = { ...next.settings };
      transitionStarted = 0;
      render(performance.now());
    }
  }

  function updateTimePalette() {
    beginTransition(getStocktonAppearanceAt(getStocktonMinuteOfDay()));
  }

  function syncTransition(now) {
    if (!transitionStarted) return;
    const progress = clamp((now - transitionStarted) / 12000, 0, 1);
    const eased = progress * progress * (3 - 2 * progress);
    const targetColors = targetAppearance.colors.map(hexToRgb);
    currentColors = fromColors.map((color, index) =>
      color.map((channel, channelIndex) =>
        channel + (targetColors[index][channelIndex] - channel) * eased));
    const keys = Object.keys(targetAppearance.settings);
    currentSettings = Object.fromEntries(keys.map((key) => [
      key,
      fromSettings[key] + (targetAppearance.settings[key] - fromSettings[key]) * eased,
    ]));
    if (progress >= 1) {
      currentColors = targetColors;
      currentSettings = { ...targetAppearance.settings };
      transitionStarted = 0;
    }
  }

  function resize() {
    width = Math.max(1, window.innerWidth || canvas.getBoundingClientRect().width);
    height = Math.max(1, window.innerHeight || canvas.getBoundingClientRect().height);
    const base = Math.min(window.devicePixelRatio || 1, 2);
    const longest = Math.max(width, height) * base;
    const ratio = longest > MAX_RENDER_DIM ? (base * MAX_RENDER_DIM) / longest : base;
    const pixelWidth = Math.max(1, Math.round(width * ratio));
    const pixelHeight = Math.max(1, Math.round(height * ratio));
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    render(performance.now());
  }

  function render(now) {
    if (!alive || gl.isContextLost()) return;
    syncTransition(now);
    const dt = lastFrame ? Math.min(0.05, (now - lastFrame) / 1000) : 0;
    lastFrame = now;
    if (!reduceMotion) {
      elapsed += dt * currentSettings.speed;
      flow += dt * (0.7 + Math.abs(currentSettings.speed) * 0.3);
      frameNumber = (frameNumber + 1) % 4096;
    }

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(scene.program);
    gl.bindVertexArray(vao);

    for (let index = 0; index < MAX_COLORS; index += 1) {
      const color = currentColors[index] || [0, 0, 0];
      colorData.set(color, index * 3);
    }

    const u = scene.uniforms;
    gl.uniform2f(locateUniform('uRes'), canvas.width, canvas.height);
    gl.uniform1f(locateUniform('uTime'), elapsed);
    gl.uniform3fv(locateUniform('uColors'), colorData);
    gl.uniform1f(locateUniform('uColorCount'), MAX_COLORS);
    gl.uniform2f(locateUniform('uOrigin'), 0.5, 0.0);
    gl.uniform1f(locateUniform('uScale'), 1);
    gl.uniform1f(locateUniform('uAngle'), (currentSettings.tilt * Math.PI) / 180);
    gl.uniform1f(locateUniform('uSpacing'), currentSettings.spacing);
    gl.uniform1f(locateUniform('uSpread'), currentSettings.spread);
    gl.uniform1f(locateUniform('uStretch'), 0.68 / currentSettings.stretch);
    gl.uniform1f(locateUniform('uSharpness'), currentSettings.sharpness);
    gl.uniform1f(locateUniform('uHeat'), currentSettings.heat);
    gl.uniform1f(locateUniform('uFill'), currentSettings.fill);
    gl.uniform1f(locateUniform('uHaze'), currentSettings.haze * 0.1);
    gl.uniform1f(locateUniform('uGrain'), currentSettings.grain);
    gl.uniform1f(locateUniform('uSeed'), frameNumber);
    gl.uniform1f(locateUniform('uShimmer'), currentSettings.shimmer);
    gl.uniform1f(locateUniform('uFlow'), flow);

    const introProgress = reduceMotion ? 1 : clamp((now - startedAt) / (INTRO_SECONDS * 1000), 0, 1);
    const introEase = 1 - (1 - introProgress) * (1 - introProgress);
    introData[0] = introProgress >= 1 ? 1000 : -0.6 + introEase * 10.6;
    introData[1] = introProgress >= 1 ? 0 : 1 - introEase;
    gl.uniform2fv(locateUniform('uIntro'), introData);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);

    const stillTransitioning = transitionStarted !== 0;
    const stillIntroducing = introProgress < 1;
    if (!reduceMotion || stillTransitioning || stillIntroducing) wake();
    else lastFrame = 0;
  }

  function frame(now) {
    raf = 0;
    if (!alive || !visible || document.hidden || gl.isContextLost()) return;
    render(now);
  }

  function wake() {
    if (!raf && alive && visible && !document.hidden) raf = requestAnimationFrame(frame);
  }

  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
  if (observer) observer.observe(canvas);
  window.addEventListener('resize', resize, { passive: true });

  const onVisibility = () => {
    visible = !document.hidden;
    lastFrame = 0;
    if (visible) wake();
    else {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };
  const onContextLost = (event) => {
    event.preventDefault();
    alive = false;
    cancelAnimationFrame(raf);
    raf = 0;
  };

  document.addEventListener('visibilitychange', onVisibility);
  canvas.addEventListener('webglcontextlost', onContextLost);
  const paletteTimer = window.setInterval(() => {
    const before = targetAppearance.name;
    updateTimePalette();
    if (targetAppearance.name !== before) wake();
  }, 15000);

  startedAt = performance.now();
  resize();
  if (!reduceMotion) wake();

  window.addEventListener('pagehide', () => {
    alive = false;
    cancelAnimationFrame(raf);
    window.clearInterval(paletteTimer);
    observer?.disconnect();
    window.removeEventListener('resize', resize);
    document.removeEventListener('visibilitychange', onVisibility);
    canvas.removeEventListener('webglcontextlost', onContextLost);
    if (!gl.isContextLost()) {
      gl.deleteVertexArray(vao);
      gl.deleteProgram(scene.program);
    }
  }, { once: true });
}

function stocktonGreeting(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: STOCKTON_TIME_ZONE,
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const hour = Number(parts.find((part) => part.type === 'hour')?.value || 0);
  if (hour >= 5 && hour < 12) return 'Good Morning';
  if (hour >= 12 && hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

function initializeDashboardControls() {
  const greeting = document.getElementById('dashboard-greeting');
  const updateGreeting = () => {
    if (greeting) greeting.textContent = stocktonGreeting() + ', ' + greeting.dataset.name;
  };
  updateGreeting();
  const greetingTimer = window.setInterval(updateGreeting, 60000);

  const account = document.getElementById('dashboard-account');
  const trigger = document.getElementById('dashboard-account-trigger');
  const details = document.getElementById('dashboard-account-details');
  const topbar = document.getElementById('dashboard-topbar');
  const displacement = document.getElementById('liquid-displacement');
  const turbulence = document.getElementById('liquid-turbulence');
  let rippleFrame = 0;
  let glareFrame = 0;
  let rippleStartedAt = 0;

  const glassSurfaces = [topbar, details].filter(Boolean).map((element) => ({
    element,
    targetX: 50,
    targetY: 40,
    currentX: 50,
    currentY: 40,
  }));

  const renderGlare = () => {
    glareFrame = 0;
    let moving = false;
    for (const surface of glassSurfaces) {
      surface.currentX += (surface.targetX - surface.currentX) * 0.16;
      surface.currentY += (surface.targetY - surface.currentY) * 0.16;
      surface.element.style.setProperty('--mouse-x', surface.currentX.toFixed(2) + '%');
      surface.element.style.setProperty('--mouse-y', surface.currentY.toFixed(2) + '%');
      if (Math.abs(surface.targetX - surface.currentX) > 0.08 ||
          Math.abs(surface.targetY - surface.currentY) > 0.08) moving = true;
    }
    if (moving) glareFrame = window.requestAnimationFrame(renderGlare);
  };

  const requestGlareFrame = () => {
    if (!glareFrame) glareFrame = window.requestAnimationFrame(renderGlare);
  };

  const bindCursorGlare = (surface) => {
    if (!surface) return;
    const state = glassSurfaces.find((item) => item.element === surface);
    if (!state) return;
    surface.addEventListener('pointermove', (event) => {
      const rect = surface.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      state.targetX = Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100));
      state.targetY = Math.max(0, Math.min(100, ((event.clientY - rect.top) / rect.height) * 100));
      requestGlareFrame();
    }, { passive: true });
    surface.addEventListener('pointerleave', () => {
      state.targetX = 50;
      state.targetY = 40;
      requestGlareFrame();
    }, { passive: true });
  };

  bindCursorGlare(topbar);
  bindCursorGlare(details);

  const stopRipple = () => {
    if (rippleFrame) window.cancelAnimationFrame(rippleFrame);
    rippleFrame = 0;
    rippleStartedAt = 0;
    account?.classList.remove('is-rippling');
    if (displacement) displacement.setAttribute('scale', '0');
  };

  const startRipple = () => {
    if (!account || !details || !displacement || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    stopRipple();
    account.classList.add('is-rippling');
    rippleStartedAt = performance.now();
    displacement.setAttribute('scale', '22');
    const animateRipple = (now) => {
      const elapsed = now - rippleStartedAt;
      const progress = Math.min(1, elapsed / 760);
      const decay = Math.exp(-progress * 4.2);
      const oscillation = 0.58 + 0.42 * Math.cos(progress * Math.PI * 8);
      displacement.setAttribute('scale', String(Math.max(0, 22 * decay * oscillation)));
      if (turbulence) {
        const frequency = 0.018 + 0.006 * decay;
        turbulence.setAttribute('baseFrequency', frequency.toFixed(4) + ' ' + (frequency * 1.32).toFixed(4));
      }
      if (progress < 1) rippleFrame = window.requestAnimationFrame(animateRipple);
      else stopRipple();
    };
    rippleFrame = window.requestAnimationFrame(animateRipple);
  };

  if (!account || !trigger || !details) {
    window.addEventListener('pagehide', () => {
      window.clearInterval(greetingTimer);
      if (glareFrame) window.cancelAnimationFrame(glareFrame);
      stopRipple();
    }, { once: true });
    return;
  }

  const setOpen = (open) => {
    account.classList.toggle('is-open', open);
    account.dataset.open = String(open);
    trigger.setAttribute('aria-expanded', String(open));
    trigger.setAttribute('aria-label', open ? 'Close Discord account menu' : 'Open Discord account menu');
    details.setAttribute('aria-hidden', String(!open));
    if (open) startRipple();
    else stopRipple();
  };

  const onTrigger = (event) => {
    event.stopPropagation();
    setOpen(account.dataset.open !== 'true');
  };
  const onOutside = (event) => {
    if (!account.contains(event.target)) setOpen(false);
  };
  const onKey = (event) => {
    if (event.key === 'Escape' && account.dataset.open === 'true') {
      setOpen(false);
      trigger.focus();
    }
  };

  trigger.addEventListener('click', onTrigger);
  document.addEventListener('pointerdown', onOutside);
  document.addEventListener('keydown', onKey);
  window.addEventListener('pagehide', () => {
    window.clearInterval(greetingTimer);
    if (glareFrame) window.cancelAnimationFrame(glareFrame);
    stopRipple();
    trigger.removeEventListener('click', onTrigger);
    document.removeEventListener('pointerdown', onOutside);
    document.removeEventListener('keydown', onKey);
  }, { once: true });
}

if (typeof document !== 'undefined') {
  initializeDashboardControls();
  const canvas = document.getElementById('heatwave-canvas');
  if (canvas) initializeHeatwave(canvas);
}
