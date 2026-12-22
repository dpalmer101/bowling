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
  for (const button of all('dialog [data-close]')) button.addEventListener('click', () => button.closest('dialog').close());
}

export const dialogOpen = () => document.querySelector('dialog[open]') !== null;
export const closeDialogs = () => { for (const dialog of all('dialog[open]')) dialog.close(); };
