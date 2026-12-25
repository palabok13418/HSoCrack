import React from 'react';
import { createRoot } from 'react-dom/client';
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

function BackgroundStage({ selected }) {
  if (!allowedBackgrounds.has(selected) || selected === 'heatwave') return null;

  let effect = null;
  switch (selected) {
    case 'antigravity':
      effect = <Antigravity interactive={false} clickRipple={false} clickBurst={false} />;
      break;
    case 'aero-shards':
      effect = <AeroShards
        mouseInteraction={false}
        pulseOnClick={false}
        holdToGather={false}
        onError={(error) => console.warn('[HSoCrack] Aero Shards could not initialize:', error?.message || error)}
      />;
      break;
    case 'crt-warp':
      effect = <CRTWarp mouseReact={false} changeOnClick={false} />;
      break;
    case 'gradient-waves':
      effect = <GradientWaves mouseInteraction={false} swellOnClick={false} />;
      break;
    case 'faulty-terminal':
      effect = <FaultyTerminal mouseReact={false} clickEffect="none" />;
      break;
    case 'iridescence':
      effect = <Iridescence />;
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
  root.render(<BackgroundStage selected={selected} />);

  const onBackgroundChange = (event) => {
    const next = allowedBackgrounds.has(event.detail?.background)
      ? event.detail.background
      : readSelection();
    if (next === selected) return;
    selected = next;
    root.render(<BackgroundStage selected={selected} />);
  };

  document.addEventListener('hso:background-change', onBackgroundChange);
  window.addEventListener('pagehide', () => {
    document.removeEventListener('hso:background-change', onBackgroundChange);
    root.unmount();
  }, { once: true });
}
