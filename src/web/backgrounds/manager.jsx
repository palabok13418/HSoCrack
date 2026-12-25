import React from 'react';
import { createRoot } from 'react-dom/client';
import {
  getStocktonAppearanceAt,
  getStocktonMinuteOfDay,
} from '../../../assets/web/heatwave-palette.js';
import Antigravity from './Antigravity.jsx';
import AeroShards from './AeroShards.jsx';
import CRTWarp from './CRTWarp.jsx';
import GradientWaves from './GradientWaves.jsx';
import FaultyTerminal from './FaultyTerminal.jsx';
import Iridescence from './Iridescence.jsx';
import './Antigravity.css';
import './AeroShards.css';
import './CRTWarp.css';
import './GradientWaves.css';
import './FaultyTerminal.css';
import './Iridescence.css';
import './backgrounds.css';

const allowedBackgrounds = new Set([
  'heatwave',
  'antigravity',
  'aero-shards',
  'crt-warp',
  'gradient-waves',
  'faulty-terminal',
  'iridescence',
]);

function BackgroundStage({ selected, palette }) {
  if (!allowedBackgrounds.has(selected) || selected === 'heatwave') return null;

  const colors = Array.isArray(palette) && palette.length >= 5
    ? palette
    : getStocktonAppearanceAt(getStocktonMinuteOfDay()).colors;

  let effect = null;
  switch (selected) {
    case 'antigravity':
      effect = <Antigravity
        colors={colors}
        colorMode="flow"
        interactive={false}
        clickRipple={false}
        clickBurst={false}
      />;
      break;
    case 'aero-shards':
      effect = <AeroShards
        shardColor={colors[2]}
        accentColor={colors[4]}
        mouseInteraction={false}
        pulseOnClick={false}
        holdToGather={false}
        onError={(error) => console.warn('[HSoCrack] Aero Shards could not initialize:', error?.message || error)}
      />;
      break;
    case 'crt-warp':
      effect = <CRTWarp
        color={colors[3]}
        backgroundColor="transparent"
        mouseReact={false}
        changeOnClick={false}
      />;
      break;
    case 'gradient-waves':
      effect = <GradientWaves
        horizonColor={colors[1]}
        waveColor={colors[3]}
        crestColor={colors[4]}
        backgroundColor="transparent"
        mouseInteraction={false}
        swellOnClick={false}
      />;
      break;
    case 'faulty-terminal':
      effect = <FaultyTerminal tint={colors[3]} mouseReact={false} clickEffect="none" />;
      break;
    case 'iridescence':
      effect = <Iridescence color={colors[3]} mouseReact={false} clickSwirl={false} />;
      break;
    default:
      return null;
  }

  return <div className="hso-background-effect">{effect}</div>;
}

const mount = document.getElementById('hso-background-root');
if (mount) {
  const root = createRoot(mount);
  const readSelection = () => {
    const selected = document.body?.dataset.hsoBackground || 'heatwave';
    return allowedBackgrounds.has(selected) ? selected : 'heatwave';
  };
  let selected = readSelection();
  let appearance = getStocktonAppearanceAt(getStocktonMinuteOfDay());

  const renderBackground = () => {
    root.render(<BackgroundStage selected={selected} palette={appearance.colors} />);
  };
  renderBackground();

  // Keep every ReactBits background on the same Stockton-time palette that
  // drives Heatwave. Polling matches Heatwave's phase-check cadence.
  const paletteTimer = window.setInterval(() => {
    const next = getStocktonAppearanceAt(getStocktonMinuteOfDay());
    if (next.name === appearance.name) return;
    appearance = next;
    renderBackground();
  }, 15000);

  const onBackgroundChange = (event) => {
    const next = allowedBackgrounds.has(event.detail?.background)
      ? event.detail.background
      : readSelection();
    if (next === selected) return;
    selected = next;
    renderBackground();
  };

  document.addEventListener('hso:background-change', onBackgroundChange);
  window.addEventListener('pagehide', () => {
    window.clearInterval(paletteTimer);
    document.removeEventListener('hso:background-change', onBackgroundChange);
    root.unmount();
  }, { once: true });
}
