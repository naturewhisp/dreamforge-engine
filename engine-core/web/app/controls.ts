/** Leva e pulsante sullo schermo, tastiera, trascinamento per girare la vista. */
export interface Controls {
  /** Direzione voluta: x verso destra, y in avanti, da -1 a 1. */
  move(): { x: number; y: number };
  jump(): boolean;
  /** Trascinamento accumulato dall'ultima lettura, in pixel. */
  takeDrag(): { x: number; y: number };
}

const STICK_RADIUS = 46;
const KEYS: Record<string, [number, number]> = {
  ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
};

export function createControls(view: HTMLElement, stick: HTMLElement, jumpButton: HTMLElement): Controls {
  const pressed = new Set<string>();
  const knob = stick.querySelector('i')!;
  let lever = { x: 0, y: 0 };
  let touchJump = false;
  let drag = { x: 0, y: 0 };

  addEventListener('keydown', (event) => {
    if (event.code in KEYS || event.code === 'Space') {
      if ((event.target as HTMLElement).tagName !== 'BUTTON') event.preventDefault();
      pressed.add(event.code);
    }
  });
  addEventListener('keyup', (event) => pressed.delete(event.code));
  addEventListener('blur', () => pressed.clear());

  const place = (x: number, y: number) => {
    lever = { x, y };
    knob.style.transform = `translate(${x * STICK_RADIUS}px, ${-y * STICK_RADIUS}px)`;
  };
  const follow = (event: PointerEvent) => {
    const box = stick.getBoundingClientRect();
    const [dx, dy] = [event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2];
    const length = Math.max(STICK_RADIUS, Math.hypot(dx, dy));
    place(dx / length, -dy / length);
  };
  stick.addEventListener('pointerdown', (event) => { stick.setPointerCapture(event.pointerId); follow(event); });
  stick.addEventListener('pointermove', (event) => { if (stick.hasPointerCapture(event.pointerId)) follow(event); });
  for (const type of ['pointerup', 'pointercancel'] as const) stick.addEventListener(type, () => place(0, 0));

  jumpButton.addEventListener('pointerdown', (event) => { event.preventDefault(); touchJump = true; });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) jumpButton.addEventListener(type, () => { touchJump = false; });

  // Le differenze si calcolano qui: movementX non è affidabile sui touch di iOS.
  let last = { x: 0, y: 0 };
  view.addEventListener('pointerdown', (event) => {
    view.setPointerCapture(event.pointerId);
    last = { x: event.clientX, y: event.clientY };
  });
  view.addEventListener('pointermove', (event) => {
    if (!view.hasPointerCapture(event.pointerId)) return;
    drag.x += event.clientX - last.x;
    drag.y += event.clientY - last.y;
    last = { x: event.clientX, y: event.clientY };
  });

  return {
    move() {
      const keys = [...pressed].map((code) => KEYS[code] ?? [0, 0]);
      const [x, y] = [keys.reduce((sum, key) => sum + key[0]!, lever.x), keys.reduce((sum, key) => sum + key[1]!, lever.y)];
      const length = Math.max(1, Math.hypot(x, y));
      return { x: x / length, y: y / length };
    },
    jump: () => touchJump || pressed.has('Space'),
    takeDrag() {
      const taken = drag;
      drag = { x: 0, y: 0 };
      return taken;
    },
  };
}
