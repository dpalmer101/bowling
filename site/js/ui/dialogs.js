import { $ } from '../util/dom.js';

const all = selector => document.querySelectorAll(selector);

// Buttons marked data-open="id" and data-close open and close dialogs. `before` runs just before one opens.
export function wireDialogs(before) {
  for (const button of all('[data-open]')) {
    button.addEventListener('click', () => {
      const id = button.dataset.open;
      before[id]?.();
      document.getElementById(id).showModal();
    });
  }
  for (const button of all('dialog [data-close]')) button.addEventListener('click', () => button.closest('dialog').close(button.value));
}

// Resolves to true only if the player presses the `yes` button.
export function ask(question, yes) {
  const dialog = $('#ask');
  $('#ask-question').textContent = question;
  $('#ask-yes').textContent = yes;
  dialog.returnValue = ''; // Escape would leave the last answer in place
  dialog.showModal();
  return new Promise(resolve => {
    // The event arrives late, so one from the last question can turn up while this one is still open.
    dialog.onclose = () => { if (!dialog.open) resolve(dialog.returnValue === 'yes'); };
  });
}

export const dialogOpen = () => document.querySelector('dialog[open]') !== null;
export const closeDialogs = () => { for (const dialog of all('dialog[open]')) dialog.close(); };
