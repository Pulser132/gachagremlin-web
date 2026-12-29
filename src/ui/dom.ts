/** Small DOM builders shared by the Endgame tab and the account dialogs. */
export function characterCount(count: number): string {
  return `${count} character${count === 1 ? '' : 's'}`;
}

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function button(label: string, className: string, onClick: () => void): HTMLButtonElement {
  const node = el('button', className, label);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

/** Shows a native modal dialog that removes itself on close. It goes on
 * <body> so the per-game tokens on <html> still apply. */
export function openDialog(className: string, build: (dialog: HTMLDialogElement) => void): void {
  const dialog = el('dialog', className);
  build(dialog);
  dialog.addEventListener('close', () => dialog.remove());
  document.body.appendChild(dialog);
  try {
    dialog.showModal();
  } catch {
    dialog.setAttribute('open', ''); // test DOMs without full <dialog> support
  }
}

export function radio(name: string, value: string, label: string, checked: boolean, onPick: () => void): HTMLElement {
  const wrap = el('label', 'endgame-option');
  const input = el('input');
  input.type = 'radio';
  input.name = name;
  input.value = value;
  input.checked = checked;
  input.addEventListener('change', onPick);
  wrap.append(input, el('span', '', label));
  return wrap;
}

export function fieldset(className: string, legend: string): HTMLFieldSetElement {
  const set = el('fieldset', className);
  set.appendChild(el('legend', '', legend));
  return set;
}
