export const byId = (id) => document.getElementById(id);

/** Creates an element. Children are nodes or text, so names from others are never read as HTML. */
export function element(tag, properties = {}, ...children) {
  const { dataset, ...rest } = properties;
  const created = Object.assign(document.createElement(tag), rest);
  Object.assign(created.dataset, dataset);
  created.append(...children);
  return created;
}

export function button(label, onClick, properties = {}) {
  return element('button', { type: 'button', onclick: onClick, ...properties }, label);
}

/** A row of buttons of which one is chosen. Returns a function that sets the chosen one. */
export function fillButtonGroup(container, entries, onChoose) {
  const buttons = entries.map(({ value, label }) => ({
    value,
    node: button(label, () => onChoose(value)),
  }));
  container.replaceChildren(...buttons.map(({ node }) => node));
  return (chosen) => {
    for (const { value, node } of buttons) node.setAttribute('aria-pressed', value === chosen);
  };
}

export function downloadFile(blob, name) {
  const url = URL.createObjectURL(blob);
  element('a', { href: url, download: name }).click();
  // The download needs the address for a moment after the click.
  const KEEP_MS = 10_000;
  setTimeout(() => URL.revokeObjectURL(url), KEEP_MS);
}
