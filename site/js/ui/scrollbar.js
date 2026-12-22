import { el, setVars } from '../util/dom.js';

const SHORTEST = 36;

// Draws a themed scroll bar in `box`, because browsers differ in how far their own can be styled.
export function addScrollbar(box) {
  const thumb = el('div', { class: 'thumb' });
  const bar = el('div', { class: 'scrollbar', 'aria-hidden': 'true' }, thumb);
  const size = () => Math.max(SHORTEST, box.clientHeight ** 2 / box.scrollHeight);
  const perPixel = () => (box.scrollHeight - box.clientHeight) / (box.clientHeight - size());
  const update = () => {
    bar.hidden = true; // or the thumb's old size would count towards the height
    bar.hidden = box.scrollHeight <= box.clientHeight + 1;
    if (!bar.hidden) setVars(thumb, { size: `${size()}px`, at: `${box.scrollTop / perPixel()}px` });
  };

  let grab = null;
  thumb.addEventListener('pointerdown', e => {
    e.preventDefault();
    thumb.setPointerCapture(e.pointerId);
    grab = { y: e.clientY, top: box.scrollTop };
  });
  thumb.addEventListener('pointermove', e => { if (grab) box.scrollTop = grab.top + (e.clientY - grab.y) * perPixel(); });
  thumb.addEventListener('lostpointercapture', () => { grab = null; });
  box.addEventListener('scroll', update, { passive: true });

  // The contents can change height while the box stays the same, so watch both.
  const watcher = new ResizeObserver(update);
  for (const node of [box, ...box.children]) watcher.observe(node);
  box.prepend(bar);
}
