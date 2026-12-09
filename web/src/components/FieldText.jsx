import React, { forwardRef, useImperativeHandle, useLayoutEffect, useRef } from 'react';
import { fieldAround, findFields, splitFields } from './fields.js';

// A subject line or plain-text message box whose merge tags behave as fields:
// each {{tag}} is shaded grey, a click on it selects all of it, typing over
// it replaces all of it, and the caret steps over it rather than into it.
//
// The box itself stays a real <input> or <textarea>, so typing, undo, spell
// check and the parent's ref (insertAtCursor) all work as before. The
// shading is drawn on a copy of the text that sits behind the box, laid out
// with the box's own font and padding, which is why the box is see-through.
const MIRRORED = [
  'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontStretch', 'fontVariant',
  'fontFeatureSettings', 'fontKerning', 'letterSpacing', 'wordSpacing', 'lineHeight',
  'textTransform', 'textIndent', 'textAlign', 'tabSize', 'direction', 'wordBreak', 'overflowWrap',
  'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
  'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
  'borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius',
];

const FieldText = forwardRef(function FieldText(
  { multiline = false, value, className, onKeyDown, onPointerDown, onSelect, onScroll, ...rest },
  handle,
) {
  const box = useRef(null);
  const back = useRef(null);
  // Where the moving end of the selection was last, and whether the pointer
  // or the keyboard moved it: a click lands on a field and selects it, while
  // an arrow key carries the caret on past it.
  const last = useRef({ focus: 0, by: 'key' });

  useImperativeHandle(handle, () => box.current, []);

  // Lay the shading layer exactly under the box's text.
  function layout() {
    const el = box.current;
    const bk = back.current;
    if (!el || !bk) return;
    const cs = getComputedStyle(el);
    for (const p of MIRRORED) bk.style[p] = cs[p];
    // A scroll bar narrows the box's text; the layer behind has none.
    const bar = el.offsetWidth - el.clientWidth
      - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth);
    if (bar > 0) bk.style.paddingRight = `${parseFloat(cs.paddingRight) + bar}px`;
    bk.style.width = `${el.offsetWidth}px`;
    bk.style.height = `${el.offsetHeight}px`;
    follow();
  }

  function follow() {
    const el = box.current;
    const bk = back.current;
    if (!el || !bk) return;
    bk.scrollTop = el.scrollTop;
    bk.scrollLeft = el.scrollLeft;
  }

  useLayoutEffect(() => {
    layout();
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(layout);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Text that grows past the box brings in a scroll bar.
  useLayoutEffect(layout, [value]);

  // Keep the selection off the inside of a field: an end that lands inside
  // one moves to its edge, so a field is either wholly selected or not.
  function snap() {
    const el = box.current;
    if (!el || document.activeElement !== el) return;
    const fields = findFields(el.value);
    const s = el.selectionStart ?? 0;
    const e = el.selectionEnd ?? 0;
    const backward = el.selectionDirection === 'backward';
    const prev = last.current.focus;
    const byPointer = last.current.by === 'pointer';

    let start = s;
    let end = e;
    let dir = el.selectionDirection || 'none';
    if (s === e) {
      const f = fieldAround(fields, s);
      if (f && byPointer) { start = f.start; end = f.end; dir = 'forward'; }
      else if (f) start = end = s >= prev ? f.end : f.start;
    } else {
      const anchor = backward ? e : s;
      const focus = backward ? s : e;
      const fa = fieldAround(fields, anchor);
      const ff = fieldAround(fields, focus);
      // The fixed end takes in the field it started in. The moving end goes
      // to the side it was heading for.
      const a = fa ? (backward ? fa.end : fa.start) : anchor;
      let f = focus;
      if (ff) {
        if (byPointer) f = backward ? ff.start : ff.end;
        else f = focus >= prev ? ff.end : ff.start;
      }
      start = Math.min(a, f);
      end = Math.max(a, f);
      dir = f < a ? 'backward' : 'forward';
    }
    if (start !== s || end !== e) el.setSelectionRange(start, end, dir);
    last.current.focus = dir === 'backward' ? start : end;
  }

  function keyDown(ev) {
    onKeyDown?.(ev);
    if (ev.defaultPrevented) return;
    last.current.by = 'key';
    const el = box.current;
    // Backspace or Delete beside a field selects it first, as a word
    // processor does; the next press removes it. Taking it a bracket at a
    // time would leave the rest behind as ordinary text.
    if ((ev.key === 'Backspace' || ev.key === 'Delete') && !ev.metaKey && !ev.nativeEvent.isComposing
      && el && el.selectionStart === el.selectionEnd) {
      const at = el.selectionStart;
      const f = findFields(el.value).find((x) => (ev.key === 'Backspace' ? x.end === at : x.start === at));
      if (f) {
        ev.preventDefault();
        el.setSelectionRange(f.start, f.end, 'forward');
        last.current.focus = f.end;
      }
    }
  }

  const Tag = multiline ? 'textarea' : 'input';
  const parts = splitFields(value);
  return (
    <div className={`ft${multiline ? ' ft-multi' : ''}`}>
      <div ref={back} className={`ft-back${multiline ? '' : ' ft-line'}`} aria-hidden="true">
        <span className="ft-text">
          {parts.map((p, i) => (p.field
            ? <mark key={i} className="ft-field">{p.text}</mark>
            : <React.Fragment key={i}>{p.text}</React.Fragment>))}
          {/* A last empty line still takes up a line, as it does in the box. */}
          {multiline ? ' ' : null}
        </span>
      </div>
      <Tag ref={box} value={value} className={`ft-box${className ? ` ${className}` : ''}`} {...rest}
        onKeyDown={keyDown}
        onPointerDown={(ev) => { last.current.by = 'pointer'; onPointerDown?.(ev); }}
        onSelect={(ev) => { snap(); follow(); onSelect?.(ev); }}
        onScroll={(ev) => { follow(); onScroll?.(ev); }} />
    </div>
  );
});

export default FieldText;
