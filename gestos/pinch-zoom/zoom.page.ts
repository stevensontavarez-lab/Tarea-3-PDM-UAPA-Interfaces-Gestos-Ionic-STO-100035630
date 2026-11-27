export function bindPinchZoom(surface: HTMLElement, image: HTMLImageElement): void {
  const activePointers = new Map<number, { x: number; y: number }>();
  let startingDistance = 0;
  let startingScale = 1;
  let scale = 1;

  const distance = (): number => {
    const [first, second] = Array.from(activePointers.values());
    if (!first || !second) return 0;
    return Math.hypot(first.x - second.x, first.y - second.y);
  };

  surface.addEventListener('pointerdown', event => {
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    surface.setPointerCapture(event.pointerId);
    if (activePointers.size === 2) {
      startingDistance = distance();
      startingScale = scale;
    }
  });

  surface.addEventListener('pointermove', event => {
    if (!activePointers.has(event.pointerId)) return;
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (activePointers.size !== 2 || startingDistance === 0) return;
    event.preventDefault();
    scale = Math.min(3.2, Math.max(1, startingScale * distance() / startingDistance));
    image.style.transform = `scale(${scale})`;
  });

  const release = (event: PointerEvent): void => {
    activePointers.delete(event.pointerId);
    if (activePointers.size < 2) startingDistance = 0;
  };
  surface.addEventListener('pointerup', release);
  surface.addEventListener('pointercancel', release);
  surface.addEventListener('lostpointercapture', release);
  surface.addEventListener('dblclick', () => {
    scale = 1;
    image.style.transform = 'scale(1)';
  });
}
