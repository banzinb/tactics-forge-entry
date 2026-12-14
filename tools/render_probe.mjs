// tools/render_probe.mjs — run render.js and ui.js against a stub 2D context, so a drawing error
// surfaces here, with its stack, instead of inside a headless browser.

import { buildScene } from '../game/src/scenes.js';
import { drawScene } from '../game/src/render.js';
import { drawRightPanel } from '../game/src/ui.js';

function makeContext() {
  const calls = [];
  const handler = {
    get(target, property) {
      if (property === 'measureText') return (text) => ({ width: String(text).length * 7 });
      if (property === 'createLinearGradient' || property === 'createRadialGradient') {
        return () => ({ addColorStop() {} });
      }
      if (property in target) return target[property];
      return (...args) => {
        calls.push([property, args.length]);
      };
    },
    set(target, property, value) {
      target[property] = value;
      return true;
    },
  };
  return new Proxy({ canvas: { width: 1280, height: 720 } }, handler);
}

const ctx = makeContext();
for (const name of ['deploy', 'combat', 'result']) {
  const state = buildScene(name, 1);
  try {
    drawScene(ctx, state);
    drawRightPanel(ctx, state);
    console.log(`scene ${name}: drew without error`);
  } catch (error) {
    console.log(`scene ${name}: FAILED — ${error.message}`);
    console.log(error.stack.split('\n').slice(0, 6).join('\n'));
  }
}
