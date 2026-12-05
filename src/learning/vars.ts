/**
 * Page variables shared by `tangle` numbers, `:out` values, `plot` and
 * `formula` (Learning v2 P3-03, P6-04). One namespace per lesson page.
 */
const values: Record<string, number> = {}
const EVENT = 'lx:var'

export function getVars(): Record<string, number> {
  return values
}

/** Set a default only if nothing has set the variable yet. */
export function initVar(name: string, value: number): void {
  if (!(name in values)) values[name] = value
}

export function setVar(name: string, value: number, source?: Element): void {
  if (values[name] === value) return
  values[name] = value
  document.dispatchEvent(
    new CustomEvent(EVENT, { detail: { name, value, source } }),
  )
}

/** Call `fn` whenever one of `names` changes (all changes if `names` is empty). */
export function onVars(
  names: Iterable<string>,
  fn: (name: string, source?: Element) => void,
): void {
  const watch = new Set(names)
  document.addEventListener(EVENT, (e) => {
    const { name, source } = (
      e as CustomEvent<{ name: string; source?: Element }>
    ).detail
    if (!watch.size || watch.has(name)) fn(name, source)
  })
}

/** Wire `.lx-params` range inputs (`data-var`) inside `root` to page variables. */
export function bindParams(root: Element, show: (n: number) => string): void {
  const box = root.querySelector<HTMLElement>(':scope > .lx-params')
  if (!box) return
  box.hidden = false
  box.querySelectorAll<HTMLInputElement>('input[data-var]').forEach((input) => {
    const name = input.dataset.var!
    const out = input.parentElement?.querySelector('output')
    initVar(name, Number(input.value))
    const sync = () => {
      const v = getVars()[name]
      if (Number(input.value) !== v) input.value = String(v)
      if (out) out.textContent = show(v)
    }
    sync()
    input.addEventListener('input', () =>
      setVar(name, Number(input.value), input),
    )
    onVars([name], sync)
  })
}
