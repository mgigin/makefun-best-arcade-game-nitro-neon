// NITRO NEON — keyboard + mouse input. One job: turn keys into intents.
export function makeInput() {
  const keys = new Set();
  const pressed = new Set();
  const handlers = { down: [], up: [] };

  function onKey(e, isDown) {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (isDown) {
      if (!keys.has(k)) pressed.add(k);
      keys.add(k);
    } else {
      keys.delete(k);
    }
    for (const fn of handlers[isDown ? 'down' : 'up']) fn(k, isDown);
  }

  window.addEventListener('keydown', (e) => onKey(e, true));
  window.addEventListener('keyup', (e) => onKey(e, false));
  window.addEventListener('blur', () => { keys.clear(); });

  return {
    left() { return keys.has('arrowleft') || keys.has('a'); },
    right() { return keys.has('arrowright') || keys.has('d'); },
    up() { return keys.has('arrowup') || keys.has('w'); },
    down() { return keys.has('arrowdown') || keys.has('s'); },
    nitro() { return keys.has('shift') || keys.has(' '); },
    // One-frame edge: true only on the frame the key went down.
    wasPressed(...names) {
      for (const n of names) if (pressed.has(n)) return true;
      return false;
    },
    anyKey() { return pressed.size > 0; },
    endFrame() { pressed.clear(); },
    onDown(fn) { handlers.down.push(fn); },
    onUp(fn) { handlers.up.push(fn); },
    // Mouse: clicking anywhere counts as a confirm tap.
    bindClick(el, fn) {
      el.addEventListener('pointerdown', () => fn());
    },
  };
}
