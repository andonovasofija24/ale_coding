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
           "keys": "Стрелки ← → за чекорите", "made": "Направено со ALE · ФИНКИ"},
    "en": {"title": "Visualization", "test": "Example", "prev": "← Previous", "next": "Next →", "step": "Step",
           "of": "of", "why": "Why", "tip": "Did you know", "cond": "Condition", "calls": "Calls", "vars": "Variables",
           "state": "State", "output": "Output", "error": "Exception", "input": "Input", "code": "Test code",
           "keys": "Arrow keys ← → for the steps", "made": "Made with ALE · FINKI"},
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
.calls span{display:inline-block;font:12.5px ui-monospace,monospace;background:var(--paper);border:1px solid var(--line);border-radius:6px;padding:1px 6px;margin:2px 4px 2px 0}
.calls span:last-child{background:var(--marker);border-color:var(--ink);font-weight:700}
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
function cells(s, f) {
  const ptr = (k) => (s.pointers || []).filter((p) => p.index === k).map((p) => p.name).join(',');
  const on = (k) => (s.highlight || []).includes(k) || (f.focus === s.name && f.focus_index === k);
  return '<div class="row">' + (s.items || []).map((v, k) =>
    `<div><div class="cell ${on(k) ? 'hl' : ''}">${esc(v)}</div><div class="idx">${k}</div>${ptr(k) ? `<div class="ptr">↑${esc(ptr(k))}</div>` : ''}</div>` +
    (s.kind === 'linked' ? '<div style="padding-top:8px">→</div>' : '')).join('') + (s.kind === 'linked' ? '<div style="padding-top:8px;color:#9AA4B5">null</div>' : '') + '</div>';
}
function tree(s) {
  const nodes = s.nodes || [], marked = s.marked || [];
  const kids = (id) => nodes.filter((n) => (n.parent || '') === id).sort((a, b) => (a.side === 'R') - (b.side === 'R'));
  const li = (n) => `<li><span class="node ${marked.includes(n.id) ? 'hl' : ''}">${n.side ? `<small style="color:#9AA4B5">${esc(n.side)}</small> ` : ''}${esc(n.label)}</span>${kids(n.id).length ? '<ul>' + kids(n.id).map(li).join('') + '</ul>' : ''}</li>`;
  return '<div class="tree"><ul>' + kids('').map(li).join('') + '</ul></div>';
}
function structure(s, f) {
  let body = '';
  if (['array', 'stack', 'queue', 'linked'].includes(s.kind)) body = cells(s, f);
  else if (s.kind === 'matrix') {
    const hit = (r, c) => (s.cells || []).some(([a, b]) => a === r && b === c);
    body = '<table>' + (s.rows || []).map((row, r) => '<tr>' + row.map((v, c) => `<td class="${hit(r, c) ? 'hl' : ''}">${esc(v)}</td>`).join('') + '</tr>').join('') + '</table>';
  } else if (s.kind === 'table') {
    body = '<table><tr>' + (s.columns || []).map((c) => `<th>${esc(c)}</th>`).join('') + '</tr>' +
      (s.rows || []).map((row, r) => `<tr>${row.map((v) => `<td class="${(s.highlight || []).includes(r) ? 'hl' : ''}">${esc(v)}</td>`).join('')}</tr>`).join('') + '</table>';
  } else if (s.kind === 'map') {
    body = '<table>' + (s.entries || []).map((e, k) => `<tr><th>${esc(e.key)}</th><td class="${(s.highlight || []).includes(k) ? 'hl' : ''}">${esc(e.value)}</td></tr>`).join('') + '</table>';
  } else if (s.kind === 'object') {
    body = '<table>' + (s.fields || []).map((x) => `<tr><th>${esc(x.name)}</th><td class="${f.focus === s.name && f.focus_field === x.name ? 'hl' : ''}">${esc(x.value)}</td></tr>`).join('') + '</table>';
  } else if (s.kind === 'tree') body = tree(s);
  else body = `<div class="cell hl" style="display:inline-flex">${esc(s.value)}</div>`;
  return `<div class="st"><div class="nm">${esc(s.type)} ${esc(s.name)}</div>${body}</div>`;
}
function show() {
  const f = F[i], prev = F[i - 1];
  $('src').innerHTML = SRC.map((l, k) => `<span class="ln ${f.line === k + 1 ? 'on' : ''}"><b>${k + 1}</b>${esc(l)}</span>`).join('');
  const before = new Map(((prev && prev.variables) || []).map((v) => [v.name, v.value]));
  let h = '';
  if (f.phase) h += `<span class="phase">${esc(f.phase)}</span>`;
  if (f.line === 0 && f.code) h += `<pre style="background:#F7F9FC;border-radius:8px;padding:6px 10px">${esc(f.code)}</pre>`;
  h += `<div class="expl">${esc(f.explanation)}</div>`;
  if (f.why) h += `<div class="why"><b>${T.why}:</b> ${esc(f.why)}</div>`;
  if (f.tip) h += `<div class="why"><b>${T.tip}:</b> ${esc(f.tip)}</div>`;
  if (f.condition) h += `<div class="cond ${f.condition.value ? 't' : 'f'}"><small>${T.cond}</small> ${esc(f.condition.expr)} <i>${f.condition.value}</i></div>`;
  if ((f.calls || []).length) h += `<div><div class="lbl">${T.calls}</div><div class="calls">${f.calls.map((c) => `<span>${esc(c)}</span>`).join('')}</div></div>`;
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
