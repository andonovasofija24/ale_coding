/**
 * Keyboard helpers shared by the whole app:
 *   - ↑ / ↓ scroll whatever can scroll: the panel under the mouse (a list, a code box, a dialog), the open
 *     dialog, otherwise the page — never while the person is typing or in the code editor;
 *   - ← / → move between steps (the tour, the AI studio, the visualizer);
 *   - Escape or a click on the dimmed background closes a dialog.
 */
import { useEffect, useRef } from 'react'

/** The key went to a text field, a select, the code editor or a control that uses arrows itself. */
export function isTyping(e: KeyboardEvent): boolean {
  const el = e.target as HTMLElement | null
  if (!el || !(el instanceof HTMLElement)) return false
  return el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || !!el.closest('.monaco-editor')
    || !!el.closest('[role="listbox"],[role="menu"],[role="slider"],[role="radiogroup"],[role="tablist"],[role="grid"]')
}

/** Is a dialog (or the tour) open over the page? Page-level shortcuts then stay quiet. */
export function dialogOpen(): boolean {
  return !!document.querySelector('[aria-modal="true"]')
}

const STEP = 90

function canScroll(el: Element): boolean {
  if (!(el instanceof HTMLElement)) return false
  const oy = getComputedStyle(el).overflowY
  return (oy === 'auto' || oy === 'scroll' || oy === 'overlay') && el.scrollHeight > el.clientHeight + 1
}
/** the nearest element that can still move in that direction, from `start` up to `stop` */
function scrollerFrom(start: Element | null, dy: number, stop?: Element | null): HTMLElement | null {
  for (let el = start; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
    if (canScroll(el)) {
      const h = el as HTMLElement
      const room = dy > 0 ? h.scrollHeight - h.clientHeight - h.scrollTop : h.scrollTop
      if (room > 1) return h
    }
    if (el === stop) break
  }
  return null
}
function firstScroller(root: Element, dy: number): HTMLElement | null {
  if (canScroll(root)) return root as HTMLElement
  for (const el of Array.from(root.querySelectorAll('*'))) {
    if (canScroll(el)) {
      const h = el as HTMLElement
      const room = dy > 0 ? h.scrollHeight - h.clientHeight - h.scrollTop : h.scrollTop
      if (room > 1) return h
    }
  }
  return null
}

let mouse: { x: number; y: number } | null = null
let installed = false

/** Install once (main.tsx): ↑ / ↓ anywhere in the app. */
export function installArrowScroll() {
  if (installed) return
  installed = true
  window.addEventListener('mousemove', (e) => { mouse = { x: e.clientX, y: e.clientY } }, { passive: true })
  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || isTyping(e)) return
    const dy = e.key === 'ArrowDown' ? STEP : -STEP
    const dialogs = Array.from(document.querySelectorAll('[aria-modal="true"]'))
    const top = dialogs[dialogs.length - 1] ?? null
    const under = mouse ? document.elementFromPoint(mouse.x, mouse.y) : null
    let target: HTMLElement | null = null
    // 1. what is under the mouse (inside the open dialog, if there is one)
    if (under && (!top || top.contains(under))) target = scrollerFrom(under, dy, top)
    // 2. what has the focus
    if (!target && document.activeElement && document.activeElement !== document.body)
      target = scrollerFrom(document.activeElement, dy, top)
    // 3. the open dialog's own scrolling part
    if (!target && top) target = firstScroller(top, dy)
    e.preventDefault()
    if (target) target.scrollBy({ top: dy, behavior: 'smooth' })
    else window.scrollBy({ top: dy, behavior: 'smooth' })
  })
}

// open dialogs, newest last: only the top one answers Escape
const stack: symbol[] = []

/** For a dialog: Escape closes it, and a click on the dimmed background around it closes it (spread the result on the backdrop). */
export function useDialogKeys(onClose: () => void) {
  const me = useRef(Symbol('dialog'))
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const id = me.current
    stack.push(id)
    const key = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== id) return
      if (e.key === 'Escape') { e.preventDefault(); close.current() }
    }
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('keydown', key)
      const i = stack.indexOf(id); if (i >= 0) stack.splice(i, 1)
    }
  }, [])
  // a click that starts and ends on the background (not a text selection dragged out of the dialog)
  const downOnBackdrop = useRef(false)
  return {
    onMouseDown: (e: React.MouseEvent) => { downOnBackdrop.current = e.target === e.currentTarget },
    onClick: (e: React.MouseEvent) => {
      if (downOnBackdrop.current && e.target === e.currentTarget) close.current()
      downOnBackdrop.current = false
    },
  }
}
