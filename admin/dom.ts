type Child = Node | string | false | null | undefined
type Attributes = Record<string, string | number | boolean | undefined>

function fill<T extends Element>(element: T, attributes: Attributes, children: Child[]): T {
  for (const [name, value] of Object.entries(attributes)) if (value !== undefined && value !== false) element.setAttribute(name, value === true ? '' : String(value))
  // Text always goes in as text: names come from strangers.
  element.append(...children.filter((child): child is Node | string => !!child || child === ''))
  return element
}

export const make = <K extends keyof HTMLElementTagNameMap>(tag: K, attributes: Attributes = {}, ...children: Child[]) =>
  fill(document.createElement(tag), attributes, children)

export const shape = <K extends keyof SVGElementTagNameMap>(tag: K, attributes: Attributes = {}, ...children: Child[]) =>
  fill(document.createElementNS('http://www.w3.org/2000/svg', tag), attributes, children)

export function button(attributes: Attributes, onClick: () => void, ...children: Child[]) {
  const element = make('button', { type: 'button', ...attributes }, ...children)
  element.onclick = onClick
  return element
}

export const byId = <T extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as T

/** Puts new parts in. Whoever works with the keyboard stays on the same one, found by its data-key. */
export function replace(parent: Element, ...children: Child[]) {
  const active = document.activeElement
  const key = active instanceof HTMLElement && parent.contains(active) ? active.dataset.key : undefined
  parent.replaceChildren()
  fill(parent, {}, children)
  if (key) [...parent.querySelectorAll<HTMLElement>('[data-key]')].find((each) => each.dataset.key === key)?.focus({ preventScroll: true })
}

/** Buttons of which one is chosen. */
export function choices<T extends string | number>(parent: Element, options: [value: T, text: string, label?: string][], chosen: T, onChoose: (value: T) => void) {
  replace(parent, ...options.map(([value, text, label]) => button({ 'aria-pressed': String(value === chosen), 'aria-label': label, 'data-key': value }, () => onChoose(value), text)))
}

const icon = (d: string) => () => shape('svg', { viewBox: '0 0 24 24', class: 'icon', 'aria-hidden': 'true' }, shape('path', { d }))
export const icons = {
  check: icon('m5 12.5 4.5 4.5L19 7.5'),
  warning: icon('M12 8v5m0 3.5v.1M12 3 2.5 20h19Z'),
  eye: icon('M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12ZM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z'),
  eyeOff: icon('M4 4l16 16M9.5 5.9A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3 3.7M6 7.6A16 16 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4-.9'),
}

/** Something that needs the owner, above everything else. */
export const warning = (title: string, text: string) =>
  make('section', { class: 'card warning', role: 'alert' }, icons.warning(), make('div', {}, make('b', {}, title), make('p', {}, text)))

export const fact = (label: string, value: string, ...more: Child[]) => make('div', {}, make('dt', {}, label), make('dd', {}, value, ...more))
