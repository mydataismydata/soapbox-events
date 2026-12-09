// Merge tags shown as fields, the way a word processor shows them: the whole
// {{tag}}, brackets included, is one shaded unit that is selected and
// replaced as a whole.
//
// The pattern is the server's own (server/lib/mergeTags.js renderTags), so
// what the editor shades is exactly what will be filled in at send time.
// Brackets around anything else are sent as typed, and are not shaded.
const FIELD_RE = /\{\{\s*[a-z_]+\s*\}\}/gi;

// Every field in a piece of text, as [start, end) offsets.
export function findFields(text) {
  const out = [];
  const s = String(text ?? '');
  FIELD_RE.lastIndex = 0;
  for (let m = FIELD_RE.exec(s); m; m = FIELD_RE.exec(s)) {
    out.push({ start: m.index, end: m.index + m[0].length });
  }
  return out;
}

// Text split into plain runs and fields, for drawing the shading.
export function splitFields(text) {
  const s = String(text ?? '');
  const parts = [];
  let at = 0;
  for (const f of findFields(s)) {
    if (f.start > at) parts.push({ text: s.slice(at, f.start), field: false });
    parts.push({ text: s.slice(f.start, f.end), field: true });
    at = f.end;
  }
  if (at < s.length) parts.push({ text: s.slice(at), field: false });
  return parts;
}

// The field a position falls strictly inside of, if any. A position on a
// field's edge is between it and the text beside it, so it is not inside.
export function fieldAround(fields, pos) {
  return fields.find((f) => pos > f.start && pos < f.end) || null;
}
