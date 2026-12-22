import { $, el } from '../util/dom.js';

const title = ([first, second]) => {
  if (!second) return `You scored ${first.score}`;
  return first.score === second.score ? 'It’s a tie!' : `${first.name} wins!`;
};

export function fillResults(places, note) {
  $('#over-title').textContent = title(places);
  $('#ranking').replaceChildren(...(places.length < 2 ? [] : places.map(p => el('li', {}, el('span', {}, `${p.place}. ${p.name}`), el('b', {}, String(p.score))))));
  $('#over-note').textContent = note;
}
