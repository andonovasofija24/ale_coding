"""A stored visualization as one self-contained HTML file: the test's code, and the run frame by frame (explanation,
why, phase, condition, call stack, variables, data structures, output). No external resources — it opens in any
browser, offline, without ALE (e.g. for a lecture or the course page)."""
import html
import json

from app.models.task import TestCase

_TEXT = {
    "mk": {"title": "Визуелизација", "test": "Пример", "prev": "← Претходен", "next": "Следен →", "step": "Чекор",
           "of": "од", "why": "Зошто", "tip": "Знаеше ли", "cond": "Услов", "calls": "Повици", "vars": "Променливи",
           "state": "Состојба", "output": "Излез", "error": "Исклучок", "input": "Влез", "code": "Код на тестот",
           "keys": "Стрелки ← → за чекорите", "made": "Направено со ALE · ФИНКИ", "returns": "враќа",
           "waits": "чека", "now": "тековна ќелија", "changed": "сега променета", "read": "сега се чита",
           "nodes": {"current": "се обработува", "frontier": "чека (во редот)", "visited": "посетен", "done": "завршен"}},
    "en": {"title": "Visualization", "test": "Example", "prev": "← Previous", "next": "Next →", "step": "Step",
           "of": "of", "why": "Why", "tip": "Did you know", "cond": "Condition", "calls": "Calls", "vars": "Variables",
           "state": "State", "output": "Output", "error": "Exception", "input": "Input", "code": "Test code",
           "keys": "Arrow keys ← → for the steps", "made": "Made with ALE · FINKI", "returns": "returns",
           "waits": "waits for", "now": "current cell", "changed": "changed now", "read": "read now",
           "nodes": {"current": "processed now", "frontier": "waiting (in the queue)", "visited": "visited", "done": "finished"}},
}

_CSS = """
:root{--ink:#1A2233;--paper:#EEF1F6;--surface:#fff;--line:#D5DBE5;--muted:#5B667A;--marker:#F5C84B;--cobalt:#2747C9;--ok:#1E8A5A;--bad:#C2413A}
*{box-sizing:border-box}body{margin:0;font:15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--ink);background:var(--paper)}
header{background:var(--ink);color:#fff;padding:18px 24px}header h1{margin:0;font-size:20px}header p{margin:2px 0 0;color:#B8C2D6;font-size:13px}
main{max-width:1180px;margin:0 auto;padding:20px;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);gap:20px}
@media(max-width:860px){main{grid-template-columns:1fr}}
.card{background:var(--surface);border:2px solid var(--ink);border-radius:14px;box-shadow:4px 4px 0 var(--ink);overflow:hidden}
.card h2{margin:0;font-size:12px;font-weight:700;color:var(--muted);padding:10px 14px;border-bottom:1px solid var(--line)}
pre{margin:0;font:13px/1.65 ui-monospace,Consolas,monospace;padding:10px 0;overflow-x:auto}
.ln{display:block;padding:0 14px;white-space:pre}.ln b{display:inline-block;width:2.2em;color:#9AA4B5;font-weight:400}
.ln.on{background:#FFF3C4;box-shadow:inset 4px 0 0 var(--marker)}
.pane{padding:16px;display:flex;flex-direction:column;gap:12px}
.phase{align-self:flex-start;background:var(--ink);color:#fff;border-radius:99px;padding:2px 10px;font-size:12px;font-weight:700}
.expl{background:#FFF7DC;border:1px solid #F0D98A;border-radius:10px;padding:10px 12px;font-size:15px}
.why{font-size:13.5px;color:#334}.why b{color:var(--cobalt)}
.cond{display:flex;gap:8px;align-items:center;border:2px solid;border-radius:10px;padding:6px 10px;font-family:ui-monospace,monospace;font-size:13px}
.cond.t{border-color:#9fd6bb;background:#E8F6EF}.cond.f{border-color:#efb4b0;background:#FBEBEA}
.cond i{font-style:normal;margin-left:auto;color:#fff;border-radius:6px;padding:0 6px;font-weight:700}.cond.t i{background:var(--ok)}.cond.f i{background:var(--bad)}
.lbl{font-size:11.5px;font-weight:700;color:var(--muted);margin-bottom:4px}
.chips{display:flex;flex-wrap:wrap;gap:6px}.chip{border:2px solid var(--line);border-radius:8px;padding:1px 8px;font:13px ui-monospace,monospace}
.chip.ch{border-color:var(--ink);background:var(--marker)}.chip s{color:#9AA4B5;font-size:11px;margin-left:4px}
.call{font:12.5px ui-monospace,monospace;border:2px solid var(--line);background:var(--paper);border-radius:7px;padding:2px 8px;margin:3px 0;color:var(--muted);display:flex;flex-wrap:wrap;gap:5px;align-items:center}
.call.run{border-color:var(--ink);background:#FFF7DC;color:var(--ink);font-weight:700}
.call .lv{border:1px solid var(--line);background:#fff;border-radius:5px;padding:0 4px;font-weight:400;color:var(--ink)}
.call .w{margin-left:auto;font:11px system-ui,sans-serif;color:#9AA4B5}
.ret{display:flex;gap:8px;align-items:center;border:2px solid #9fd6bb;background:#E8F6EF;border-radius:10px;padding:6px 10px;font:13px ui-monospace,monospace}
.ret i{font-style:normal;background:var(--ok);color:#fff;border-radius:6px;padding:0 6px;font-weight:700}
.mx{border-collapse:separate;border-spacing:3px}.mx td,.mx th{border:0;padding:0}
.mx td{width:34px;height:34px;border:2px solid var(--line);border-radius:6px;text-align:center;background:#fff}
.mx th{font:10px ui-monospace,monospace;color:#9AA4B5;font-weight:400;background:none;padding:0 3px}.mx th.on{color:var(--cobalt);font-weight:700}
.mx td.g-visited{background:#DDF1E7}.mx td.g-path{background:#DCE3FA}.mx td.g-blocked{background:#3a4357;color:#fff}.mx td.g-done{background:var(--paper);color:var(--muted)}
.mx td.rd{border-color:var(--cobalt);border-style:dashed}.mx td.hl{border-color:var(--ink);background:var(--marker);font-weight:700}
.mx td.cur{border-color:var(--cobalt);box-shadow:0 0 0 3px #2747C955;font-weight:700}
.mx s{display:block;font-size:9px;color:#9AA4B5}
.lg{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:11px;color:var(--muted);margin-top:6px}.lg span{display:inline-flex;align-items:center;gap:4px}
.lg b{display:inline-block;width:12px;height:12px;border:2px solid var(--line);border-radius:3px}
.rg{height:4px;margin-top:2px}.rg.done{background:var(--ok)}.rg.active{background:var(--cobalt)}.rg.muted{background:var(--line)}
.cell.r-done{background:#E3F3EA}.cell.r-muted{opacity:.4}
.ref{background:#DCE3FA;color:var(--cobalt);font-weight:700;border-radius:4px;padding:0 4px}.oid{background:var(--cobalt);color:#fff;border-radius:4px;padding:0 4px;font-size:10px;font-weight:700;margin-left:4px}
.bk{display:flex;align-items:center;gap:5px;margin:3px 0}.bk .i{width:26px;height:26px;border:2px solid var(--line);border-radius:5px;background:var(--paper);display:flex;align-items:center;justify-content:center;font:11px ui-monospace,monospace;color:var(--muted)}
.bk .i.on{border-color:var(--cobalt);color:var(--cobalt);font-weight:700}.bk .cell{height:26px;min-width:30px;font-size:12.5px}
svg text{font-family:ui-monospace,Consolas,monospace}
.node small.v{color:var(--ok);font-weight:700}.node.act{border-color:var(--cobalt);background:#DCE3FA}.node.done{color:var(--muted);background:var(--paper)}
.st{margin-bottom:10px}.st .nm{font:12px ui-monospace,monospace;color:var(--muted);margin-bottom:3px}
.row{display:flex;flex-wrap:wrap;gap:4px;align-items:flex-start}
.cell{min-width:36px;height:36px;border:2px solid var(--line);border-radius:6px;display:flex;align-items:center;justify-content:center;font:14px ui-monospace,monospace;padding:0 6px;background:#fff;position:relative}
.cell.hl{border-color:var(--ink);background:var(--marker);font-weight:700}
.idx{font-size:10px;color:#9AA4B5;text-align:center}.ptr{font:bold 11px ui-monospace,monospace;color:var(--cobalt);text-align:center}
table{border-collapse:collapse;font:13px ui-monospace,monospace}td,th{border:1px solid var(--line);padding:3px 8px;text-align:left}th{background:var(--paper)}
td.hl{background:var(--marker);font-weight:700}
.tree ul{list-style:none;margin:0;padding-left:18px;border-left:2px solid var(--line)}.tree>ul{border:0;padding:0}
.tree li{margin:3px 0}.node{display:inline-block;border:2px solid var(--line);border-radius:99px;padding:0 9px;font:13px ui-monospace,monospace;background:#fff}.node.hl{background:var(--marker);border-color:var(--ink);font-weight:700}
.out{background:var(--ink);color:#E7ECF5;border-radius:8px;padding:8px 10px;font:13px ui-monospace,monospace;white-space:pre-wrap}
.exc{background:#FBEBEA;border:1px solid #efb4b0;color:var(--bad);border-radius:8px;padding:8px 10px}
nav{grid-column:1/-1;display:flex;align-items:center;gap:12px}
button{font:inherit;font-weight:700;border:2px solid var(--ink);background:#fff;border-radius:10px;padding:7px 14px;cursor:pointer;box-shadow:2px 2px 0 var(--ink)}
button:disabled{opacity:.4;cursor:default}button:focus-visible{outline:3px solid var(--cobalt);outline-offset:2px}
.bar{flex:1;height:8px;background:var(--line);border-radius:99px;overflow:hidden}.bar span{display:block;height:100%;background:var(--cobalt)}
footer{grid-column:1/-1;font-size:12px;color:var(--muted)}
"""

_JS = r"""
const F = DATA.frames, T = DATA.text, SRC = DATA.source;
let i = 0;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const ref = (v) => /^→/.test(v || '') ? `<span class="ref">${esc(v)}</span>` : esc(v);
function buckets(s) {
  const hit = (b, k) => (s.cells || []).some(([x, y]) => x === b && y === k);
  return (s.buckets || []).map((ch, b) => `<div class="bk"><span class="i ${(s.cells || []).some(([x]) => x === b) ? 'on' : ''}">${b}</span>${
    ch.length ? ch.map((v, k) => `→ <span class="cell ${hit(b, k) ? 'hl' : ''}">${esc(v)}</span>`).join(' ') : '<span style="color:#9AA4B5">—</span>'}</div>`).join('');
}
const NODE_FILL = { current: ['#DCE3FA', '#2747C9'], frontier: ['#FFF3C4', '#C99A12'], visited: ['#DDF1E7', '#1E8A5A'], done: ['#B9E3CD', '#1E8A5A'], '': ['#fff', '#D5DBE5'] };
function graph(s) {
  const nodes = s.nodes || [], edges = s.edges || [], n = nodes.length, R = 18;
  if (!n) return '';
  const ring = n === 1 ? 0 : Math.max(62, n * 15), W = 2 * ring + 2 * R + 60, H = 2 * ring + 2 * R + 44;
  const pos = {}; nodes.forEach((nd, i) => { const a = -Math.PI / 2 + 2 * Math.PI * i / n; pos[nd.id] = { x: W / 2 + ring * Math.cos(a), y: H / 2 + ring * Math.sin(a), a }; });
  let h = `<svg width="${W}" height="${H}"><defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#5B667A"/></marker></defs>`;
  edges.forEach((e) => {
    const a = pos[e.from], b = pos[e.to]; if (!a || !b) return;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, end = R + (s.directed ? 3 : 0);
    const col = e.state === 'active' ? '#C99A12' : e.state === 'tree' ? '#2747C9' : '#D5DBE5', w = e.state ? 3.5 : 2;
    h += `<line x1="${a.x + dx / d * R}" y1="${a.y + dy / d * R}" x2="${b.x - dx / d * end}" y2="${b.y - dy / d * end}" stroke="${col}" stroke-width="${w}" ${e.state === 'active' ? 'stroke-dasharray="6 4"' : ''} ${s.directed ? 'marker-end="url(#ah)"' : ''}/>`;
    if (e.label) h += `<text x="${(a.x + b.x) / 2 - dy / d * 8}" y="${(a.y + b.y) / 2 + dx / d * 8}" text-anchor="middle" dominant-baseline="central" font-size="11" font-weight="700" stroke="#fff" stroke-width="4" paint-order="stroke" fill="#334">${esc(e.label)}</text>`;
  });
  nodes.forEach((nd) => {
    const p = pos[nd.id], c = NODE_FILL[nd.state || ''] || NODE_FILL[''];
    h += `<circle cx="${p.x}" cy="${p.y}" r="${R}" fill="${c[0]}" stroke="${c[1]}" stroke-width="${nd.state === 'current' ? 3.5 : 2}"/><text x="${p.x}" y="${p.y}" text-anchor="middle" dominant-baseline="central" font-size="12">${esc(nd.label)}</text>`;
    if (nd.note) h += `<text x="${p.x + Math.cos(p.a) * (R + 13)}" y="${p.y + Math.sin(p.a) * (R + 11)}" text-anchor="middle" dominant-baseline="central" font-size="11" font-weight="700" fill="#2747C9" stroke="#fff" stroke-width="4" paint-order="stroke">${esc(nd.note)}</text>`;
  });
  h += '</svg>';
  const st = [...new Set(nodes.map((nd) => nd.state).filter(Boolean))];
  if (st.length) h += '<div class="lg">' + st.map((x) => `<span><b style="background:${NODE_FILL[x][0]};border-color:${NODE_FILL[x][1]};border-radius:99px"></b>${esc(T.nodes[x] || x)}</span>`).join('') + '</div>';
  return h;
}
const TONE = { main: ['#1A2233', '#1A22331a'], accent: ['#2747C9', '#2747C940'], muted: ['#9AA4B5', '#D5DBE566'], ok: ['#1E8A5A', '#1E8A5A40'], bad: ['#C2413A', '#C2413A40'] };
function canvas(s) {
  const W = s.width || 400, H = s.height || 300, math = s.axes === 'math';
  let sx = 300 / W, sy = 230 / H; if (!math) sx = sy = Math.min(sx, sy);
  const L = math ? 30 : 8, Tp = 10, R = 44, B = math ? 20 : 10, k = Math.min(sx, sy);
  const px = (x) => L + x * sx, py = (y) => Tp + (math ? H - y : y) * sy;
  let h = `<svg width="${L + W * sx + R}" height="${Tp + H * sy + B}" style="overflow:visible"><rect x="${px(0)}" y="${Tp}" width="${W * sx}" height="${H * sy}" fill="#fff" stroke="#D5DBE5" stroke-width="2"/>`;
  if (math) h += `<text x="${px(0)}" y="${Tp + H * sy + 13}" text-anchor="middle" font-size="10" fill="#9AA4B5">0</text><text x="${px(W)}" y="${Tp + H * sy + 13}" text-anchor="middle" font-size="10" fill="#9AA4B5">${W}</text><text x="${L - 4}" y="${Tp + 4}" text-anchor="end" font-size="10" fill="#9AA4B5">${H}</text>`;
  const lbl = (sh, x, y, a, col) => sh.label ? `<text x="${x}" y="${y}" text-anchor="${a}" dominant-baseline="central" font-size="11" fill="${col}" stroke="#fff" stroke-width="3" paint-order="stroke" ${sh.highlight ? 'font-weight="700"' : ''}>${esc(sh.label)}</text>` : '';
  (s.shapes || []).forEach((sh) => {
    const [st, fi] = TONE[sh.tone] || TONE.main, sw = sh.highlight ? 3 : 2;
    if (sh.type === 'rect') { const x = px(sh.x), y = math ? py(sh.y + sh.h) : py(sh.y), w = sh.w * sx, hh = sh.h * sy;
      if (sh.highlight) h += `<rect x="${x - 4}" y="${y - 4}" width="${w + 8}" height="${hh + 8}" rx="5" fill="none" stroke="#F5C84B" stroke-width="2.5"/>`;
      h += `<rect x="${x}" y="${y}" width="${w}" height="${hh}" rx="3" fill="${fi}" stroke="${st}" stroke-width="${sw}"/>` + lbl(sh, x + w / 2, y + hh / 2, 'middle', st); }
    else if (sh.type === 'circle' || sh.type === 'point') { const r = sh.type === 'point' ? 4 : Math.max(3, sh.r * k), cx = px(sh.x), cy = py(sh.y);
      if (sh.highlight) h += `<circle cx="${cx}" cy="${cy}" r="${r + 5}" fill="none" stroke="#F5C84B" stroke-width="2.5"/>`;
      h += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fi}" stroke="${st}" stroke-width="${sw}"/>` + lbl(sh, cx + r + 4, cy, 'start', st); }
    else if (sh.type === 'line') { const x1 = px(sh.x), y1 = py(sh.y), x2 = px(sh.x2), y2 = py(sh.y2);
      if (sh.highlight) h += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#F5C84B" stroke-opacity=".6" stroke-width="8" stroke-linecap="round"/>`;
      h += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${st}" stroke-width="${sw}" stroke-linecap="round"/>` + lbl(sh, (x1 + x2) / 2, (y1 + y2) / 2 - 11, 'middle', st); }
    else h += lbl(sh, px(sh.x), py(sh.y), 'start', st);
  });
  return h + '</svg>';
}
function cells(s, f) {
  const ptr = (k) => (s.pointers || []).filter((p) => p.index === k).map((p) => p.name).join(',');
  const on = (k) => (s.highlight || []).includes(k) || (f.focus === s.name && f.focus_index === k);
  const rg = (k) => (s.ranges || []).find((r) => r.from <= k && k <= r.to);
  return '<div class="row">' + (s.items || []).map((v, k) =>
    `<div><div class="cell ${on(k) ? 'hl' : rg(k) ? 'r-' + rg(k).tone : ''}">${ref(v)}</div>${(s.ranges || []).length ? `<div class="rg ${rg(k) ? rg(k).tone : ''}"></div>` : ''}<div class="idx">${k}</div>${ptr(k) ? `<div class="ptr">↑${esc(ptr(k))}</div>` : ''}</div>` +
    (s.kind === 'linked' ? '<div style="padding-top:8px">→</div>' : '')).join('') + (s.kind === 'linked' ? '<div style="padding-top:8px;color:#9AA4B5">null</div>' : '') + '</div>';
}
function tree(s) {
  const nodes = s.nodes || [], marked = s.marked || [];
  const kids = (id) => nodes.filter((n) => (n.parent || '') === id).sort((a, b) => (a.side === 'R') - (b.side === 'R'));
  const binary = nodes.some((n) => n.parent && n.side === 'R') && !nodes.some((n) => n.state);
  const li = (n) => `<li><span class="node ${marked.includes(n.id) ? 'hl' : n.state === 'active' ? 'act' : n.state === 'done' ? 'done' : ''}">${binary && n.parent ? `<small style="color:#9AA4B5">${esc(n.side)}</small> ` : ''}${esc(n.label)}${n.value ? ` <small class="v">= ${esc(n.value)}</small>` : ''}</span>${kids(n.id).length ? '<ul>' + kids(n.id).map(li).join('') + '</ul>' : ''}</li>`;
  return '<div class="tree"><ul>' + kids('').map(li).join('') + '</ul></div>';
}
let PREV = null;
const prevStruct = (s) => ((PREV && PREV.structures) || []).find((p) => p.name === s.name && p.kind === s.kind);
function matrix(s, before) {
  const k = (r, c) => r + ',' + c, set = (a) => new Set((a || []).map(([r, c]) => k(r, c)));
  const ch = set(s.cells), rd = set(s.read), cur = s.cursor ? k(s.cursor[0], s.cursor[1]) : '';
  const tone = new Map(); (s.groups || []).forEach((g) => (g.cells || []).forEach(([r, c]) => tone.set(k(r, c), g.tone)));
  const cols = Math.max(0, ...(s.rows || []).map((r) => r.length));
  const ptr = (axis, i) => (s.pointers || []).filter((p) => (axis === 'col' ? p.axis === 'col' : p.axis !== 'col') && p.index === i).map((p) => p.name).join(',');
  const activeRow = s.cursor ? s.cursor[0] : -1;
  let h = '<table class="mx"><tr><th></th>' + Array.from({ length: cols }, (_, c) =>
    `<th class="${s.cursor && s.cursor[1] === c ? 'on' : ''}">${ptr('col', c) ? `<b style="color:var(--cobalt)">${esc(ptr('col', c))}↓</b><br>` : ''}${esc((s.col_labels || [])[c] ?? c)}</th>`).join('') + '</tr>';
  (s.rows || []).forEach((row, r) => {
    h += `<tr><th class="${r === activeRow ? 'on' : ''}">${ptr('row', r) ? `<b style="color:var(--cobalt)">${esc(ptr('row', r))}→</b> ` : ''}${esc((s.row_labels || [])[r] ?? r)}</th>`;
    row.forEach((v, c) => {
      const key = k(r, c), cls = [tone.has(key) ? 'g-' + tone.get(key) : '', rd.has(key) ? 'rd' : '', ch.has(key) ? 'hl' : '', key === cur ? 'cur' : ''].join(' ');
      const old = before && before.rows && before.rows[r] ? before.rows[r][c] : undefined;
      h += `<td class="${cls}">${esc(v)}${ch.has(key) && old !== undefined && old !== v ? `<s>${esc(old || '∅')}</s>` : ''}</td>`;
    });
    h += '</tr>';
  });
  h += '</table>';
  const lg = [];
  if (cur) lg.push(['#DCE3FA;border-color:var(--cobalt)', T.now]);
  if (ch.size) lg.push(['var(--marker);border-color:var(--ink)', T.changed]);
  if (rd.size) lg.push(['#fff;border-color:var(--cobalt);border-style:dashed', T.read]);
  const sw = { visited: '#DDF1E7', path: '#DCE3FA', blocked: '#3a4357', done: 'var(--paper)' };
  (s.groups || []).forEach((g) => { if ((g.cells || []).length) lg.push([sw[g.tone] || sw.visited, g.label || g.tone]); });
  if (lg.length) h += '<div class="lg">' + lg.map(([c, t]) => `<span><b style="background:${c}"></b>${esc(t)}</span>`).join('') + '</div>';
  return h;
}
function structure(s, f) {
  let body = '';
  if (['array', 'stack', 'queue', 'linked'].includes(s.kind)) body = cells(s, f);
  else if (s.kind === 'matrix') {
    body = matrix(s, prevStruct(s));
  } else if (s.kind === 'table') {
    body = '<table><tr>' + (s.columns || []).map((c) => `<th>${esc(c)}</th>`).join('') + '</tr>' +
      (s.rows || []).map((row, r) => `<tr>${row.map((v) => `<td class="${(s.highlight || []).includes(r) ? 'hl' : ''}">${esc(v)}</td>`).join('')}</tr>`).join('') + '</table>';
  } else if (s.kind === 'map') {
    body = '<table>' + (s.entries || []).map((e, k) => `<tr><th>${esc(e.key)}</th><td class="${(s.highlight || []).includes(k) ? 'hl' : ''}">${esc(e.value)}</td></tr>`).join('') + '</table>';
  } else if (s.kind === 'object') {
    body = '<table>' + (s.fields || []).map((x) => `<tr><th>${esc(x.name)}</th><td class="${f.focus === s.name && f.focus_field === x.name ? 'hl' : ''}">${ref(x.value)}</td></tr>`).join('') + '</table>';
  } else if (s.kind === 'tree') body = tree(s);
  else if (s.kind === 'buckets') body = buckets(s);
  else if (s.kind === 'graph') body = graph(s);
  else if (s.kind === 'canvas') body = canvas(s);
  else body = `<div class="cell hl" style="display:inline-flex">${esc(s.value)}</div>`;
  return `<div class="st"><div class="nm">${esc(s.type)} ${esc(s.name)}${s.id ? `<span class="oid">${esc(s.id)}</span>` : ''}</div>${body}</div>`;
}
function show() {
  const f = F[i], prev = F[i - 1];
  PREV = prev || null;
  $('src').innerHTML = SRC.map((l, k) => `<span class="ln ${f.line === k + 1 ? 'on' : ''}"><b>${k + 1}</b>${esc(l)}</span>`).join('');
  const before = new Map(((prev && prev.variables) || []).map((v) => [v.name, v.value]));
  let h = '';
  if (f.phase) h += `<span class="phase">${esc(f.phase)}</span>`;
  if (f.line === 0 && f.code) h += `<pre style="background:#F7F9FC;border-radius:8px;padding:6px 10px">${esc(f.code)}</pre>`;
  h += `<div class="expl">${esc(f.explanation)}</div>`;
  if (f.why) h += `<div class="why"><b>${T.why}:</b> ${esc(f.why)}</div>`;
  if (f.tip) h += `<div class="why"><b>${T.tip}:</b> ${esc(f.tip)}</div>`;
  if (f.condition) h += `<div class="cond ${f.condition.value ? 't' : 'f'}"><small>${T.cond}</small> ${esc(f.condition.expr)} <i>${f.condition.value}</i></div>`;
  if (f.returned) h += `<div class="ret">↩ ${esc(f.returned.call)} <small>${T.returns}</small> <i>${esc(f.returned.value || '—')}</i></div>`;
  const calls = (f.calls || []).map((c) => typeof c === 'string' ? { call: c, locals: [], waiting: '' } : c);
  if (calls.length && !(calls.length === 1 && !calls[0].locals.length && /^main\b/.test(calls[0].call)))
    h += `<div><div class="lbl">${T.calls}</div>${calls.map((c, k) => `<div class="call ${k === calls.length - 1 ? 'run' : ''}" style="margin-left:${Math.min(k, 8) * 12}px">${esc(c.call)}${
      (c.locals || []).map((v) => `<span class="lv">${esc(v.name)}=<b>${esc(v.value)}</b></span>`).join('')}${c.waiting && k < calls.length - 1 ? `<span class="w">${T.waits} ${esc(c.waiting)}</span>` : ''}</div>`).join('')}</div>`;
  if ((f.variables || []).length) h += `<div><div class="lbl">${T.vars}</div><div class="chips">${f.variables.map((v) => {
    const old = before.get(v.name), ch = v.changed || (old !== undefined && old !== v.value);
    return `<span class="chip ${ch ? 'ch' : ''}">${esc(v.name)} = <b>${esc(v.value)}</b>${ch && old !== undefined && old !== v.value ? `<s>${esc(old)}</s>` : ''}</span>`; }).join('')}</div></div>`;
  if ((f.structures || []).length) h += `<div><div class="lbl">${T.state}</div>${f.structures.map((s) => structure(s, f)).join('')}</div>`;
  if (f.output) h += `<div><div class="lbl">${T.output}</div><div class="out">${esc(f.output)}</div></div>`;
  if (f.exception) h += `<div class="exc"><b>${T.error}:</b> ${esc(f.exception)}</div>`;
  $('pane').innerHTML = h;
  $('count').textContent = `${T.step} ${i + 1} ${T.of} ${F.length}`;
  $('fill').style.width = ((i + 1) / F.length * 100) + '%';
  $('prev').disabled = i === 0; $('next').disabled = i === F.length - 1;
}
$('prev').onclick = () => { if (i > 0) { i--; show(); } };
$('next').onclick = () => { if (i < F.length - 1) { i++; show(); } };
document.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') $('prev').click(); if (e.key === 'ArrowRight') $('next').click(); });
show();
"""


def render(task_title: str, n: int, tc: TestCase, frames: list[dict], lang: str) -> str:
    t = _TEXT["en" if lang == "en" else "mk"]
    is_stdin = tc.type == "stdin_stdout"
    source = ((tc.stdin if is_stdin else tc.test_code) or "").rstrip("\n").split("\n")
    data = json.dumps({"frames": frames, "text": t, "source": source}, ensure_ascii=False).replace("</", "<\\/")
    title = html.escape(f"{t['title']} · {task_title} · {t['test']} {n}")
    return f"""<!DOCTYPE html>
<html lang="{'en' if lang == 'en' else 'mk'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title}</title><style>{_CSS}</style></head>
<body>
<header><h1>{html.escape(task_title)}</h1><p>{t['title']} · {t['test']} {n} · {t['keys']}</p></header>
<main>
  <section class="card"><h2>{t['input'] if is_stdin else t['code']}</h2><pre id="src"></pre></section>
  <section class="card"><h2 id="count"></h2><div class="pane" id="pane"></div></section>
  <nav><button id="prev">{t['prev']}</button><div class="bar"><span id="fill"></span></div><button id="next">{t['next']}</button></nav>
  <footer>{t['made']}</footer>
</main>
<script>const DATA = {data};</script>
<script>{_JS}</script>
</body></html>"""
