/* 손풀이 수학 사이트 엔진 (AI 없음, 단독 정적 파일)
   - index.html          : 문제 목록
   - index.html#p151     : 151번 문제 (data/p151.js 하나만 받음)
   - data/concepts.js    : 여러 문제가 같이 쓰는 개념·퀴즈 (한 번 받으면 브라우저가 보관)
   제출한 풀이·질문은 지금은 이 기기에만 저장. 서버를 붙이면 submitSolution/saveQuestion 두 곳만 바꾸면 됨. */
(() => {
"use strict";
const UNITS = ["명제", "절대부등식", "함수", "합성·역함수", "유리식·유리함수", "무리식·무리함수"];
const app = document.getElementById("app");
const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (sel, root = document) => root.querySelector(sel);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const loaded = new Set();
const loadOnce = src => loaded.has(src) ? Promise.resolve() : loadScript(src).then(() => loaded.add(src));
const loadScript = src => new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error(src)); document.head.appendChild(s); });
const store = {
  get(k, d = null) { try { const v = localStorage.getItem("mhw-" + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem("mhw-" + k, JSON.stringify(v)); return true; } catch (e) { return false; } }
};
// 글씨 크기 (문제·풀이·개념·변형문제 칸을 함께 키움, 기기에 기억)
const ZOOMS = [0.9, 1, 1.12, 1.25, 1.4];
const zoomNow = () => { const z = store.get("zoom", 1); return ZOOMS.includes(z) ? z : 1; };
const applyZoom = () => document.documentElement.style.setProperty("--zm", zoomNow());
applyZoom();
function fontCtl() {
  const n = h("span", { class: "fs-n", "aria-live": "polite" });
  const go = d => { const i = Math.max(0, Math.min(ZOOMS.length - 1, ZOOMS.indexOf(zoomNow()) + d)); store.set("zoom", ZOOMS[i]); applyZoom(); upd(); };
  const minus = h("button", { type: "button", class: "btn small", "aria-label": "글씨 작게", onclick: () => go(-1) }, "가−");
  const plus = h("button", { type: "button", class: "btn small fs-big", "aria-label": "글씨 크게", onclick: () => go(1) }, "가+");
  const upd = () => { const z = zoomNow(); n.textContent = Math.round(z * 100) + "%"; minus.disabled = z <= ZOOMS[0]; plus.disabled = z >= ZOOMS[ZOOMS.length - 1]; };
  upd();
  return h("div", { class: "fs-ctl", role: "group", "aria-label": "글씨 크기" }, h("span", { class: "fs-l" }, "글씨"), minus, n, plus);
}
// 실험판: server.py 로 열었을 때만 '선생님께 질문 남기기'에 claude -p 가 바로 답함 (홈페이지에 올린 정적 사이트에서는 저장만)
const AI = { on: false, sid: {} };
const AIREADY = location.protocol.startsWith("http")
  ? fetch("api/ping", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(j => (AI.on = !!(j && j.ok))).catch(() => false)
  : Promise.resolve(false);
const bytes = o => new TextEncoder().encode(typeof o === "string" ? o : JSON.stringify(o)).length;
const fmt = b => b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1048576).toFixed(1)} MB`;
const scrollTo = node => node.scrollIntoView({ behavior: RM ? "auto" : "smooth", block: "start" });
function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const k in attrs) { if (k === "class") e.className = attrs[k]; else if (k === "html") e.innerHTML = attrs[k]; else if (k.startsWith("on")) e.addEventListener(k.slice(2), attrs[k]); else if (attrs[k] !== null && attrs[k] !== undefined) e.setAttribute(k, attrs[k]); }
  for (const c of kids) if (c !== null && c !== undefined) e.append(c);
  return e;
}

/* =========================== 활자 수식 (작은 LaTeX) =========================== */
const SYM = { le: "≤", ge: "≥", ne: "≠", leq: "≤", geq: "≥", neq: "≠", lt: "<", gt: ">", to: "→", rightarrow: "→", Rightarrow: "⇒", Leftrightarrow: "⇔",
  in: "∈", notin: "∉", subset: "⊂", subseteq: "⊆", supset: "⊃", sim: "∼", cap: "∩", cup: "∪", emptyset: "∅", times: "×", circ: "∘",
  cdots: "⋯", ldots: "…", pm: "±", angle: "∠", pi: "π", div: "÷", cdot: "·", quad: " ", alpha: "α", beta: "β", theta: "θ", gamma: "γ", delta: "δ", triangle: "△", approx: "≈", therefore: "∴", because: "∵", infty: "∞", perp: "⊥", parallel: "∥", ldots: "…", dots: "…", neg: "∼", varnothing: "∅", leftarrow: "←", Leftarrow: "⇐", geqq: "≥", leqq: "≤", circ: "∘" };
const PAD = new Set(["≤", "≥", "≠", "<", ">", "→", "⇒", "⇔", "∈", "∉", "⊂", "⊆", "⊃", "=", "×"]);
function matchBrace(s, i) { let d = 0; for (let j = i; j < s.length; j++) { if (s[j] === "\\") { j++; continue; } if (s[j] === "{") d++; else if (s[j] === "}" && --d === 0) return j; } return s.length; }
function splitTop(s, sep) {
  const out = []; let d = 0, last = 0;
  for (let j = 0; j < s.length; j++) {
    if (s[j] === "\\" && s.slice(j, j + sep.length) !== sep) { j++; continue; }
    if (s[j] === "{") d++; else if (s[j] === "}") d--;
    else if (d === 0 && s.slice(j, j + sep.length) === sep) { out.push(s.slice(last, j)); last = j + sep.length; j += sep.length - 1; }
  }
  out.push(s.slice(last)); return out;
}
function mathHTML(s, rm = false) {
  let i = 0, out = "", prev = "";
  const raw = () => { while (s[i] === " ") i++; if (s[i] === "{") { const j = matchBrace(s, i); const r = s.slice(i + 1, j); i = j + 1; return r; } if (s[i] === "\\") { const m = /^\\[a-zA-Z]+/.exec(s.slice(i)); if (m) { i += m[0].length; return m[0]; } } return s[i++] || ""; };
  const arg = () => mathHTML(raw(), rm);
  const put = (html, ch) => { out += html; prev = ch; };
  while (i < s.length) {
    const c = s[i];
    if (c === "\\") {
      const m = /^\\([a-zA-Z]+)/.exec(s.slice(i));
      if (!m) { const n = s[i + 1]; i += 2; if (n === "{" || n === "}") put(n, n); else if (n === "\\") put("<br>", ""); else if (n === "," || n === " " || n === ";") put(" ", " "); else if (n === "|") put("|", "|"); continue; }
      i += m[0].length; const name = m[1];
      if (name === "frac") { const a = arg(), b = arg(); put(`<span class="fr"><span class="nu">${a}</span><span class="de">${b}</span></span>`, "x"); }
      else if (name === "sqrt") put(`<span class="sq">√<span class="sqb">${arg()}</span></span>`, "x");
      else if (name === "overline") put(`<span class="ol">${arg()}</span>`, "x");
      else if (name === "mathrm") put(`<span class="rm">${mathHTML(raw(), true)}</span>`, "x");
      else if (name === "text") put(`<span class="tx">${esc(raw())}</span>`, "x");
      else if (name === "box") put(`<span class="bx">${esc(raw())}</span>`, "x");
      else if (name === "cases") {
        const rows = splitTop(raw(), "\\\\").filter(r => r.trim());
        const cells = rows.map(r => { const [a, b = ""] = splitTop(r, "&"); return `<span>${mathHTML(a.trim(), rm)}</span><span>${mathHTML(b.trim(), rm)}</span>`; }).join("");
        put(`<span class="cases"><span class="brace">{</span><span class="rows">${cells}</span></span>`, "x");
      }
      else if (name === "left" || name === "right") { if (s[i] === ".") i++; }
      else if (name === "int") put(`<span class="int">∫</span>`, "x");
      else if (name === "prime") put("′", "x");
      else if (name === "lim") {
        let j = i; while (s[j] === " ") j++;
        if (s[j] === "_") { i = j + 1; put(`<span class="limop"><span class="rm">lim</span><span class="ul">${arg()}</span></span>`, "x"); }
        else put(`<span class="rm">lim</span>`, "x");
      }
      else if (SYM[name]) { const v = SYM[name]; put(PAD.has(v) ? ` ${v} ` : (v === "∩" || v === "∪" || v === "∘") ? ` ${v} ` : v, v); }
      else put(esc(name), name);
      continue;
    }
    if (c === "{") { const j = matchBrace(s, i); put(mathHTML(s.slice(i + 1, j), rm), "x"); i = j + 1; continue; }
    if (c === "^" || c === "_") {
      i++; const a = arg(); let j = i; while (s[j] === " ") j++;
      const o = c === "^" ? "_" : "^";
      if (s[j] === o) { i = j + 1; const b = arg(), up = c === "^" ? a : b, dn = c === "^" ? b : a; put(`<span class="lim2"><span class="u">${up}</span><span class="d">${dn}</span></span>`, "x"); continue; }
      put(c === "^" ? `<sup>${a}</sup>` : `<sub>${a}</sub>`, "x"); continue;
    }
    if (c === "'") { put("′", "x"); i++; continue; }
    if (c === " ") { i++; continue; }
    if (/[a-zA-Z]/.test(c)) { put(rm ? c : `<i>${c}</i>`, c); i++; continue; }
    if (c === "<" || c === ">" || c === "=") { put(` ${esc(c)} `, c); i++; continue; }
    if (c === "+" || c === "-") { const un = prev === "" || "(,=<>≤≥≠[{→:".includes(prev.trim().slice(-1) || "("); put(un ? (c === "-" ? "−" : "+") : ` ${c === "-" ? "−" : "+"} `, c); i++; continue; }
    if (c === ",") { put(", ", ","); i++; continue; }
    if (c === ":") { put(" : ", ":"); i++; continue; }
    put(esc(c), c); i++;
  }
  return out;
}
function tex(s) {
  if (!s) return "";
  return String(s).split("$").map((part, k) => k % 2 ? `<span class="mx${part.replace(/\\[a-zA-Z]+|[{}^_\s]/g, "").length > 24 ? " long" : ""}">${mathHTML(part)}</span>` : esc(part).replace(/\n/g, "<br>")).join("");
}

/* =========================== 풀이 글씨 (문제집 활자: 한글 명조 + 수식 STIX) =========================== */
// 한 줄 = SVG 한 장. 단위: 글자 기준선 y=10.2, 줄 높이 약 15.5. 글자는 한 자씩 나타나고 루트·분수 선은 그어짐.
const SVGNS = "http://www.w3.org/2000/svg";
const HAND = 13.2;                       // 한글 크기
const MATHS = 14.6;                      // 수식 글자 크기 (STIX 는 같은 크기에서 한글보다 작아 보여서 조금 크게)
const BASE_Y = 10.2;
const F_KR = '"Noto Serif KR", "Nanum Myeongjo", "AppleMyungjo", Batang, serif';
const F_MATH = '"STIX Two Text", "Times New Roman", "Cambria Math", "Noto Serif KR", serif';
const mctx = document.createElement("canvas").getContext("2d");
const MCACHE = new Map();
const measure = (ch, size, kind) => {
  const key = kind + size + ch; if (MCACHE.has(key)) return MCACHE.get(key);
  mctx.font = kind === "kr" ? `500 ${size}px ${F_KR}` : `${kind === "mi" ? "italic " : ""}${size}px ${F_MATH}`;
  const w = mctx.measureText(ch).width; MCACHE.set(key, w); return w;
};
// 글자 종류: 영문 = 기울인 수식체, 숫자·기호 = 바른 수식체, 그 밖(한글 등) = 명조
const MATHCH = /[0-9()[\]+\-−=<>≤≥≠≈×÷·,.:;|!'′/%∞°π∈∉⊂⊆⊃∩∪∅→←↔⇒⇐⇔∼~^αβγθ△∠⊥∥±√□∫]/;
const kindOf = ch => /[a-zA-Z]/.test(ch) ? "mi" : MATHCH.test(ch) ? "mn" : "kr";
const REL = new Set(["=", "<", ">", "≤", "≥", "≠", "≈", "→", "⇒", "⇔", "∈", "∉", "⊂", "⊆", "⊃"]);
function el(tag, attrs = {}, parent) { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
function rng(str) {
  let x = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { x = Math.imul(x ^ str.charCodeAt(i), 3432918353); x = (x << 13) | (x >>> 19); }
  return () => { x = Math.imul(x ^ (x >>> 16), 2246822507); x = Math.imul(x ^ (x >>> 13), 3266489909); x ^= x >>> 16; return (x >>> 0) / 4294967296; };
}
function matchParen(s, i) { let d = 0; for (let j = i; j < s.length; j++) { if (s[j] === "(") d++; else if (s[j] === ")" && --d === 0) return j; } return s.length; }
function findTop(s, sep) { let d = 0; for (let j = 0; j < s.length; j++) { if (s[j] === "{") d++; else if (s[j] === "}") d--; else if (d === 0 && s.startsWith(sep, j)) return j; } return -1; }
// 줄 표기 → 토큰: {r:..} 색, {a//b} 분수, ^x ^(..) 위첨자, _x _(..) 아래첨자, √x √(..) 루트
function parse(str, base = "k") {
  const out = [], stack = [base]; let i = 0;
  const color = () => stack[stack.length - 1];
  while (i < str.length) {
    const c = str[i];
    if (c === "{") {
      if (str[i + 2] === ":" && "rbgmk".includes(str[i + 1])) { stack.push(str[i + 1]); i += 3; continue; }
      let d = 0, j = i; for (; j < str.length; j++) { if (str[j] === "{") d++; else if (str[j] === "}" && --d === 0) break; }
      const inner = str.slice(i + 1, j), k = findTop(inner, "//");
      if (k >= 0) out.push({ frac: [inner.slice(0, k), inner.slice(k + 2)], color: color() });
      else out.push(...parse(inner, color()));
      i = j + 1; continue;
    }
    if (c === "}" && stack.length > 1) { stack.pop(); i++; continue; }
    if (c === "^" || c === "_") {
      const flag = c === "^" ? "sup" : "sub"; let body;
      if (str[i + 1] === "(") { const j = matchParen(str, i + 1); body = str.slice(i + 2, j); i = j + 1; }
      else if (/\d/.test(str[i + 1] || "")) { const m = /^\d+/.exec(str.slice(i + 1)); body = m[0]; i += 1 + m[0].length; }  // A_36, 2^10: 숫자는 이어진 만큼 모두
      else { body = str[i + 1] || ""; i += 2; }
      out.push(...parse(body, color()).map((t, k) => ({ ...t, [flag]: true, gs: k === 0 }))); continue;
    }
    if (c === "√") {
      let body, j = i + 1;
      if (str[j] === "(") { const e = matchParen(str, j); body = str.slice(j + 1, e); i = e + 1; }
      else if (str[j] === "|" && str.indexOf("|", j + 1) > j) { const e = str.indexOf("|", j + 1); body = str.slice(j, e + 1); i = e + 1; }   // √|x|
      else { let e = j; while (e < str.length && /[0-9a-zA-Z□]/.test(str[e])) e++; body = str.slice(j, e); i = e; }
      if (!body) {
        // 뒤에 아무것도 없으면(줄 끝) 확인 표시 ✓, 낱말처럼 쓴 √('√ 안이 …')는 루트 기호 글자 그대로
        out.push(/^[\s}]*$/.test(str.slice(i)) ? { ch: "✓", check: true, color: color() } : { ch: "√", solo: true, color: color() });
        continue;
      }
      const inner = parse(body, color());
      out.push({ ch: "√", color: color() });
      if (inner.length) inner[inner.length - 1].radEnd = (inner[inner.length - 1].radEnd || 0) + 1;
      out.push(...inner); continue;
    }
    if (c === "l" && str.startsWith("lim", i) && !/[a-zA-Z]/.test(str[i - 1] || "") && !/[a-zA-Z]/.test(str[i + 3] || "")) { for (const ch of "lim") out.push({ ch, color: color(), rm: true }); i += 3; continue; }   // lim 은 바른 글씨
    out.push({ ch: c, color: color() }); i++;
  }
  return out;
}
const plain = s => String(s).replace(/\{[a-z]:/g, "").replace(/\{([^{}]*)\/\/([^{}]*)\}/g, "($1)/($2)").replace(/[{}]/g, "").replace(/~/g, "  ");
// 한 줄(또는 분수의 분자·분모)을 parent 안에 씀. top = 가장 높이 올라간 곳(y, 작을수록 위) → 루트 윗선·보이는 칸 높이에 씀
function buildRun(parent, str, seed) {
  const g = el("g", {}, parent), items = [];
  let x = 0, top = 99, bottom = -99, prevCh = "";
  const drop = b => { bottom = Math.max(bottom, b); };
  const rads = [];   // 열린 루트들: { x, node, top }
  const lift = t => { top = Math.min(top, t); rads.forEach(R => { R.top = Math.min(R.top, t); }); };
  const toks = parse(str);
  // ∫_0^2, [F(x)]_1^3 처럼 아래첨자 바로 뒤 위첨자(또는 반대)는 같은 자리에 위아래로 쌓음
  let grp = null, stackEnd = null;
  for (let ti = 0; ti < toks.length; ti++) {
    const t = toks[ti], next = toks[ti + 1], nextSp = !next || next.ch === " " || next.ch === "~";
    const tk = t.sup ? "sup" : t.sub ? "sub" : null;
    if (tk && t.gs) {
      const prev = toks[ti - 1];
      if (grp && prev && grp.kind !== tk && (prev.sup || prev.sub) && stackEnd === null) { stackEnd = x; x = grp.x0; }
      else if (stackEnd !== null) { x = Math.max(x, stackEnd); stackEnd = null; }
      grp = { kind: tk, x0: x };
    } else if (!tk) { if (stackEnd !== null) { x = Math.max(x, stackEnd); stackEnd = null; } grp = null; }
    if (t.frac) {
      const k = 0.8, barY = 6.6;
      const wrap = s => t.color === "k" ? s : `{${t.color}:${s}}`;
      const gN = el("g", {}, g), gD = el("g", {}, g);
      const rn = buildRun(gN, wrap(t.frac[0]), seed + "n"), rd = buildRun(gD, wrap(t.frac[1]), seed + "d");
      const w = Math.max(rn.width, rd.width) * k, W = w + 1.8;
      const ny = barY - 1.2 - BASE_Y * k, dy = barY + 1.0 - (rd.top < 99 ? rd.top : 1) * k;
      gN.setAttribute("transform", `translate(${(x + 0.9 + (w - rn.width * k) / 2).toFixed(2)} ${ny.toFixed(2)}) scale(${k})`);
      gD.setAttribute("transform", `translate(${(x + 0.9 + (w - rd.width * k) / 2).toFixed(2)} ${dy.toFixed(2)}) scale(${k})`);
      const bar = el("path", { d: `M${(x + 0.3).toFixed(2)} ${barY}L${(x + W - 0.3).toFixed(2)} ${barY}`, class: "c-" + t.color + " bar" }, g);
      items.push(...rn.items, { type: "path", node: bar, sp: 0.6 }, ...rd.items, { type: "gap", dur: 30 });
      lift(ny + (rn.top < 99 ? rn.top : 1) * k); drop(dy + (rd.bottom > -99 ? rd.bottom : BASE_Y) * k);
      x += W + 0.6; prevCh = "x";
    } else if (t.ch === " ") { x += 3.3; items.push({ type: "gap", dur: 35 }); prevCh = " "; continue; }
    else if (t.ch === "~") { x += 11; continue; }
    else if (t.check || t.ch === "✓" || t.ch === "✔") {
      // 확인 표시: 짧게 내려갔다 길게 올라가는 체크 획
      const p = el("path", { class: "c-" + t.color + " rad chk", d: `M${(x + 0.8).toFixed(2)} 6.2L${(x + 3).toFixed(2)} 9.8L${(x + 7.6).toFixed(2)} 1.6` }, g);
      items.push({ type: "path", node: p, sp: 0.6 }); lift(1); x += 8.6; prevCh = "x";
    } else if (t.ch === "√" && !t.solo) {
      const small = t.sup || t.sub, k = small ? 0.68 : 1;
      const p = el("path", { class: "c-" + t.color + " rad" }, g);
      rads.push({ x, k, node: p, top: 99, sub: t.sub, sup: t.sup });
      items.push({ type: "path", node: p, sp: 0.55 });
      x += 7.0 * k;
    } else {
      const small = t.sup || t.sub, ch = t.ch === "-" ? "−" : t.ch, kind = t.rm ? "mn" : kindOf(ch);
      const big = ch === "∫" && !small;
      const size = (kind === "kr" ? HAND : MATHS) * (small ? 0.68 : big ? 1.5 : 1);
      const ty = t.sup ? 5.4 : t.sub ? 13.2 : big ? BASE_Y + 2.4 : BASE_Y;
      // 관계 기호(=, < …)·두 수 사이 +, − 앞뒤에 빈칸이 없으면 조금 띄움 (문제집처럼). 맨 앞·괄호 뒤 − 는 부호라 안 띄움
      const bin = !small && "+−×÷±".includes(ch) && prevCh !== "" && prevCh !== " " && !"([{,=<>≤≥≠→⇒⇔:".includes(prevCh);
      const rel = REL.has(ch) && !small, gap = rel ? 2.6 : bin ? 2.2 : 0;
      if (gap && prevCh !== " " && prevCh !== "") x += gap;
      // 기울인 글자 다음 바른 글자: 살짝 띄워 겹침 방지
      if (kind !== "mi" && prevCh && kindOf(prevCh) === "mi" && !small) x += 0.5;
      const w = measure(ch, size, kind);
      const tx = el("text", { class: "c-" + t.color + " " + kind, x: x.toFixed(2), y: ty.toFixed(2), "font-size": size.toFixed(2) }, g);
      tx.textContent = ch;
      items.push({ type: "text", node: tx, step: kind === "kr" ? 55 : 45 });
      lift(ty - size * (kind === "kr" ? 0.84 : ch === "√" ? 0.95 : ch === "(" || ch === ")" || ch === "|" ? 0.8 : 0.68));
      drop(ty + size * (kind === "kr" ? 0.14 : /[()|gjpqyfβγ,;/√]/.test(ch) ? 0.25 : 0.05));
      x += w + (kind === "kr" ? 0.25 : 0.1);
      if (gap && !nextSp) x += gap;
      prevCh = ch;
    }
    // 루트 닫기: 기호 + 윗선을 한 획으로 (안에 든 글자보다 조금 위)
    for (let n = t.radEnd || 0; n > 0 && rads.length; n--) {
      const R = rads.pop(), k = R.k, oy = Math.min(R.top - 1.1, (R.sup ? 0 : R.sub ? 7 : 0.2)), bot = (R.sup ? 6.2 : R.sub ? 14 : BASE_Y + 1.1);
      const ax = R.x, end = x + 0.4;
      R.node.setAttribute("d", `M${(ax + 0.2 * k).toFixed(2)} ${(bot - 4.3 * k).toFixed(2)}L${(ax + 1.5 * k).toFixed(2)} ${(bot - 4.9 * k).toFixed(2)}L${(ax + 3.6 * k).toFixed(2)} ${bot.toFixed(2)}L${(ax + 6.4 * k).toFixed(2)} ${oy.toFixed(2)}L${end.toFixed(2)} ${oy.toFixed(2)}`);
      lift(oy - 0.6); drop(bot + 0.5);
      x += 0.6;
    }
  }
  if (stackEnd !== null) x = Math.max(x, stackEnd);
  // 닫히지 않은 루트(√ 뒤에 아무것도 없음)는 기호만
  rads.forEach(R => R.node.setAttribute("d", `M${(R.x + 0.2).toFixed(2)} ${(BASE_Y - 3.2).toFixed(2)}L${(R.x + 1.5).toFixed(2)} ${(BASE_Y - 3.8).toFixed(2)}L${(R.x + 3.6).toFixed(2)} ${(BASE_Y + 1.1).toFixed(2)}L${(R.x + 6.4).toFixed(2)} 0.2`));
  return { g, width: x, items, top, bottom };
}
function renderLine(str, seed = "l") {
  const tall = /\{[^{}]*\/\//.test(str);
  const svg = el("svg", { class: "hw" + (tall ? " tall" : ""), role: "img", "aria-label": plain(str) });
  const run = buildRun(svg, str, seed);
  // 위로 가장 높이 올라간 곳(루트 윗선·분자)까지 칸 안에 들도록: 아래 끝은 그대로 두고 위만 늘림
  const bottom = Math.max(tall ? 16 : 13.5, run.bottom + 0.4), y0 = Math.min(tall ? -3.6 : -2, run.top - 1.2), hh = bottom - y0;
  const w = Math.max(run.width + 2, 4);   // 끝 글자가 기울어져 조금 삐져나와도 svg.hw 는 overflow:visible 이라 보임
  svg.setAttribute("viewBox", `-1 ${y0.toFixed(2)} ${w.toFixed(2)} ${hh.toFixed(2)}`);
  svg.style.aspectRatio = `${w.toFixed(2)} / ${hh.toFixed(2)}`;
  if (hh > (tall ? 19.6 : 15.5) + 0.01) svg.style.height = `calc(var(--lh) * ${(hh / 15.5).toFixed(3)})`;
  return { svg, items: run.items };
}
let ACTIVE = [];
function play(items) {
  let t = 0; const anims = [];
  for (const it of items) {
    if (it.type === "gap") { t += it.dur; continue; }
    if (it.type === "path") {
      const n = it.node, len = n.getTotalLength() || 1, dur = it.dur ?? (40 + len * 8) * (it.sp || 1);
      n.style.strokeDasharray = `${len} ${len}`; n.style.strokeDashoffset = len;
      anims.push(n.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: dur, delay: t, fill: "forwards", easing: "cubic-bezier(.4,.1,.3,1)" }));
      t += dur + 18;
    } else {
      anims.push(it.node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: it.dur ?? 150, delay: t, fill: "backwards", easing: "ease-out" }));
      t += it.step ?? 85;
    }
  }
  ACTIVE.push(...anims);
  if (RM) anims.forEach(a => a.finish());
  return Promise.all(anims.map(a => a.finished.catch(() => {})));
}
function skipAll() { ACTIVE.forEach(a => { try { a.finish(); } catch (e) {} }); ACTIVE = []; }
function writeLines(box, lines, seed) {
  const items = [];
  (lines || []).forEach((ln, j) => { const { svg, items: its } = renderLine(ln, seed + j); box.appendChild(svg); items.push(...its, { type: "gap", dur: 200 }); });
  return items;
}
function linesBox(parent) { const d = h("div", { class: "lines", title: "누르면 바로 끝까지 보여요", onclick: skipAll }); parent.appendChild(d); return d; }

/* =========================== 그래프 =========================== */
function compile(f) {
  const src = String(f).replace(/\^/g, "**").replace(/sqrt/g, "Math.sqrt").replace(/abs/g, "Math.abs");
  try { return new Function("x", "return " + src); } catch (e) { return () => NaN; }
}
function renderGraph(spec, seed) {
  const [x0, x1] = spec.view.x, [y0, y1] = spec.view.y;
  const L = 18, R = 14, T = 14, B = 18;
  let k = (340 - L - R) / (x1 - x0);
  if ((y1 - y0) * k > 360) k = 360 / (y1 - y0);
  const W = (x1 - x0) * k + L + R, H = (y1 - y0) * k + T + B;
  const sx = x => L + (x - x0) * k, sy = y => T + (y1 - y) * k;
  const svg = el("svg", { class: "hw graph", viewBox: `0 0 ${W.toFixed(1)} ${H.toFixed(1)}`, role: "img", "aria-label": spec.alt || "그래프" });
  const r = rng(seed), items = [];
  if (spec.grid !== false) {
    const grid = el("g", { class: "grid" }, svg);
    const stp = (x1 - x0) > 24 ? 2 : 1;
    for (let x = Math.ceil(x0 / stp) * stp; x <= x1; x += stp) el("line", { x1: sx(x), x2: sx(x), y1: sy(y0), y2: sy(y1) }, grid);
    for (let y = Math.ceil(y0 / stp) * stp; y <= y1; y += stp) el("line", { x1: sx(x0), x2: sx(x1), y1: sy(y), y2: sy(y) }, grid);
  }
  const toD = pts => "M" + pts.map(p => p[0].toFixed(1) + " " + p[1].toFixed(1)).join("L");
  const shaky = (ax, ay, bx, by, amp = 0.25) => {
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1, n = Math.max(2, Math.round(len / 9)), nx = -dy / len, ny = dx / len, ph = r() * 6.28, pts = [];
    for (let i = 0; i <= n; i++) { const t = i / n, o = amp * Math.sin(t * Math.PI * 1.7 + ph) * Math.sin(t * Math.PI); pts.push([ax + dx * t + nx * o, ay + dy * t + ny * o]); }
    return toD(pts);
  };
  const stroke = (d, color, dur) => items.push({ type: "path", node: el("path", { d, class: "c-" + color, filter: "url(#inkG)" }, svg), dur });
  const label = (text, px, py, color = "k", s = 1.2) => {
    const wrap = el("g", { class: "lab", transform: `translate(${px.toFixed(1)} ${(py - 10 * s).toFixed(1)}) scale(${s})` }, svg);
    items.push(...buildRun(wrap, color === "k" ? text : `{${color}:${text}}`, seed + text).items);
  };
  if (spec.axes === "x") {
    // 수직선: 가로축만 (y 축·O 없음)
    const oy = sy(0);
    stroke(shaky(sx(x0), oy, sx(x1) + 4, oy), "k", 380);
    stroke(`M${sx(x1) - 3} ${oy - 4}L${sx(x1) + 4} ${oy}L${sx(x1) - 3} ${oy + 4}`, "k", 110);
    label(spec.xname || "x", sx(x1) - 2, oy + 15);
  } else if (spec.axes !== false) {
    const ox = sx(Math.min(Math.max(0, x0), x1)), oy = sy(Math.min(Math.max(0, y0), y1));
    stroke(shaky(sx(x0), oy, sx(x1) + 4, oy), "k", 380);
    stroke(`M${sx(x1) - 3} ${oy - 4}L${sx(x1) + 4} ${oy}L${sx(x1) - 3} ${oy + 4}`, "k", 110);
    stroke(shaky(ox, sy(y0), ox, sy(y1) - 4), "k", 380);
    stroke(`M${ox - 4} ${sy(y1) + 3}L${ox} ${sy(y1) - 4}L${ox + 4} ${sy(y1) + 3}`, "k", 110);
    if (x0 <= 0 && y0 <= 0) label("O", ox - 12, oy + 14);
    label(spec.xname || "x", sx(x1) - 2, oy + 15); label(spec.yname || "y", ox + 6, sy(y1) + 6);
  }
  const inView = y => y >= y0 - (y1 - y0) * 0.02 && y <= y1 + (y1 - y0) * 0.02;
  for (const it of spec.items || []) {
    const c = it.color || "k";
    if (it.t === "curve") {
      const f = compile(it.f), [a, b] = it.domain || [x0, x1], N = Math.max(60, Math.ceil((b - a) * k / 2)), ph = r() * 6.28;
      let seg = [];
      const flush = () => { if (seg.length > 1) stroke(toD(seg), c, Math.min(1300, 200 + seg.length * 6)); seg = []; };
      for (let i = 0; i <= N; i++) {
        const x = a + (b - a) * i / N, y = f(x);
        if (!isFinite(y) || !inView(y)) { flush(); continue; }
        seg.push([sx(x), sy(y) + 0.25 * Math.sin(i * 0.04 + ph)]);
      }
      flush();
    } else if (it.t === "fill") {
      const ft = compile(it.top), fb = compile(it.bottom), [a, b] = it.domain, N = 80, top = [], bot = [];
      for (let i = 0; i <= N; i++) { const x = a + (b - a) * i / N; const yt = ft(x), yb = fb(x); if (isFinite(yt) && isFinite(yb)) { top.push([sx(x), sy(Math.min(yt, y1))]); bot.push([sx(x), sy(Math.max(yb, y0))]); } }
      if (top.length > 1) items.push({ type: "text", node: el("path", { d: toD(top.concat(bot.reverse())) + "Z", class: "fill c-" + c }, svg), dur: 400, step: 150 });
    } else if (it.t === "line") stroke(shaky(sx(it.from[0]), sy(it.from[1]), sx(it.to[0]), sy(it.to[1])), c, 360);
    else if (it.t === "dash") {
      const ax = sx(it.from[0]), ay = sy(it.from[1]), bx = sx(it.to[0]), by = sy(it.to[1]), len = Math.hypot(bx - ax, by - ay);
      for (let s = 0; s < len; s += 10) { const t1 = s / len, t2 = Math.min(1, (s + 6) / len); stroke(`M${(ax + (bx - ax) * t1).toFixed(1)} ${(ay + (by - ay) * t1).toFixed(1)}L${(ax + (bx - ax) * t2).toFixed(1)} ${(ay + (by - ay) * t2).toFixed(1)}`, c, 26); }
    } else if (it.t === "poly") {
      const pts = it.pts.map(p => [sx(p[0]), sy(p[1])]);
      if (it.fill) items.push({ type: "text", node: el("path", { d: toD(pts) + "Z", class: "fill c-" + c }, svg), dur: 300, step: 100 });
      for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; if (i === pts.length - 1 && it.open) break; stroke(shaky(p[0], p[1], q[0], q[1]), c, 260); }
    } else if (it.t === "circle") {
      const pts = []; for (let i = 0; i <= 72; i++) { const a = i / 72 * Math.PI * 2; pts.push([sx(it.c[0] + it.r * Math.cos(a)), sy(it.c[1] + it.r * Math.sin(a))]); }
      stroke(toD(pts), c, 900);
    } else if (it.t === "point") items.push({ type: "text", node: el("circle", { cx: sx(it.at[0]), cy: sy(it.at[1]), r: it.r || 3.2, class: "pt c-" + c + (it.open ? " open" : "") }, svg), dur: 200, step: 140 });
    else if (it.t === "range") {
      // 수직선 위 범위: 끝점에서 위로 꺾어 올린 선 (교과서 모양). from/to 가 null 이면 그쪽 끝까지 화살표
      const hgt = it.y || 0.6, a = it.from, b = it.to, op = it.open || [false, false];
      const Lx = sx(a === null || a === undefined ? x0 : a), Rr = sx(b === null || b === undefined ? x1 : b), Y = sy(hgt), Y0 = sy(0);
      if (a !== null && a !== undefined) stroke(shaky(Lx, Y0, Lx, Y, 0.15), c, 160);
      stroke(shaky(Lx, Y, Rr, Y), c, 420);
      if (b !== null && b !== undefined) stroke(shaky(Rr, Y, Rr, Y0, 0.15), c, 160);
      if (a === null || a === undefined) stroke(`M${Lx + 6} ${Y - 4}L${Lx} ${Y}L${Lx + 6} ${Y + 4}`, c, 90);
      if (b === null || b === undefined) stroke(`M${Rr - 6} ${Y - 4}L${Rr} ${Y}L${Rr - 6} ${Y + 4}`, c, 90);
      [[a, op[0]], [b, op[1]]].forEach(([v, o]) => { if (v !== null && v !== undefined) items.push({ type: "text", node: el("circle", { cx: sx(v), cy: Y0, r: 3.4, class: "pt c-" + c + (o ? " open" : "") }, svg), dur: 160, step: 120 }); });
    }
    else if (it.t === "lattice") {
      const ft = compile(it.top), fb = compile(it.bottom), [a, b] = it.domain;
      for (let x = Math.ceil(a); x <= b; x++) { const lo = Math.ceil(fb(x) - 1e-9), hi = Math.floor(ft(x) + 1e-9); for (let y = lo; y <= hi; y++) items.push({ type: "text", node: el("circle", { cx: sx(x), cy: sy(y), r: it.r || 2.4, class: "pt c-" + c }, svg), dur: 140, step: 14 }); items.push({ type: "gap", dur: 60 }); }
    } else if (it.t === "label") label(it.text, sx(it.at[0]), sy(it.at[1]), c);
  }
  return { svg, items };
}
function figureNode(fig, seed, animate) {
  const wrap = h("div", { class: "graph-wrap" });
  if (fig.img) { wrap.classList.add("figbox"); wrap.append(h("img", { src: "data/figs/" + fig.img, alt: fig.alt || "문제 그림", loading: "lazy" })); return { node: wrap, items: [] }; }
  const g = renderGraph(fig, seed); wrap.append(g.svg);
  return { node: wrap, items: animate ? g.items : [] };
}

/* =========================== 목록 페이지 =========================== */
function statusOf(k) { return store.get("rec-" + k, null); }
function statusMark(rec) { if (!rec) return ""; return rec.st === "ok" ? `<span class="st-ok">✓ 맞음</span>` : rec.st === "no" ? `<span class="st-no">✗ 다시</span>` : rec.st === "sub" ? `<span class="st-sub">제출함</span>` : ""; }
const tile = p => h("a", { class: "tile", href: `#${p.k}`, html: `<span class="n"><span>${p.n}번</span>${statusMark(statusOf(p.k))}</span><span class="t">${esc(p.t)}</span>` });
// 목록: 학교(묶음) → 회차 → 문제. #set=isan1 이면 그 회차만
const GRADE_TXT = { 1: "고1 2학기 기말 · 공통수학2 (명제 ~ 유리·무리함수)", 2: "고2 2학기 기말 · 미적분1 (도함수의 활용 ~ 적분)" };
async function listPage(only) {
  document.title = "손풀이 수학";
  await loadOnce("data/index.js");
  const ALL = window.__I || [];
  app.innerHTML = ""; app.classList.remove("prob");
  if (peekOff) { peekOff(); peekOff = null; }
  const open = only || store.get("lastSet", null);
  const grades = [...new Set(ALL.map(s => s.gr || 1))].sort();
  const fromSet = (ALL.find(s => s.id === open) || {}).gr;
  let gr = only && fromSet ? fromSet : store.get("grade", fromSet || grades[0]);
  if (!grades.includes(gr)) gr = grades[0];
  const S = ALL.filter(s => (s.gr || 1) === gr);
  const all = S.flatMap(s => s.items), done = all.filter(p => (statusOf(p.k) || {}).st === "ok").length;
  document.title = `손풀이 수학 · 고${gr}`;
  app.append(h("header", {},
    h("div", { class: "eyebrow" }, GRADE_TXT[gr] || `고${gr}`),
    h("div", { class: "top-row" }, h("h1", {}, "손풀이 수학 문제"), h("a", { class: "btn small ghost admin-btn", href: "#admin" }, "관리자")),
    h("p", { class: "lede" }, `${S.length}개 묶음 · ${all.length}문제 · 맞힌 문제 ${done}개. 문제를 고르면 먼저 직접 풀고, 막히면 풀이를 한 단계씩 볼 수 있어요.`)));
  // 학년 탭 (고1 | 고2)
  if (grades.length > 1) {
    const tabs = h("div", { class: "seg main-tabs grade-tabs", role: "tablist", "aria-label": "학년" });
    grades.forEach(g => tabs.append(h("button", { type: "button", role: "tab", "aria-selected": g === gr ? "true" : "false",
      onclick: () => { if (g === gr) return; store.set("grade", g); if (location.hash.startsWith("#set=")) history.replaceState(null, "", "#"); listPage(); window.scrollTo(0, 0); } }, `고${g}`)));
    app.append(tabs);
  }
  store.set("grade", gr);
  for (const g of [...new Set(S.map(s => s.g))]) {
    const sec = h("section", { class: "card unit" }, h("h2", {}, g));
    for (const s of S.filter(s => s.g === g)) {
      const ok = s.items.filter(p => (statusOf(p.k) || {}).st === "ok").length;
      const det = h("details", { class: "set", open: s.id === open || S.length === 1 ? "" : null }, h("summary", { html: `<span>${esc(s.name)}</span><span class="note">${s.items.length}문제 · 맞힘 ${ok}</span>` }));
      det.addEventListener("toggle", () => { if (det.open) store.set("lastSet", s.id); });
      if (s.bu) {
        for (const u of [...new Set(s.items.map(p => p.u))]) { const ps = s.items.filter(p => p.u === u); const tiles = h("div", { class: "tiles" }); ps.forEach(p => tiles.append(tile(p))); det.append(h("div", { class: "label" }, `${u} · ${ps.length}`), tiles); }
      } else { const tiles = h("div", { class: "tiles" }); s.items.forEach(p => tiles.append(tile(p))); det.append(tiles); }
      sec.append(det);
    }
    app.append(sec);
  }
}

/* =========================== 문제 페이지 =========================== */
let P, C, T = {}, I, SET, KEY, state, runtime, current = -1, flow;
async function problemPage(key) {
  try { await Promise.all([loadOnce("data/concepts.js"), loadOnce("data/tips.js").catch(() => {}), loadOnce("data/index.js"), loadScript(`data/${key}.js`)]); }
  catch (e) { app.innerHTML = `<p class="note">문제를 찾을 수 없어요. <a href="#">목록으로</a></p>`; return; }
  P = window.__P; C = window.__C || {}; T = window.__T || {}; KEY = key;
  SET = (window.__I || []).find(s => s.items.some(p => p.k === key)) || { id: "", name: "", items: [] };
  I = SET.items; store.set("lastSet", SET.id);
  document.title = `${SET.name} ${P.n}번 · ${P.title} · 손풀이 수학`;
  resetState();
  const k = I.findIndex(p => p.k === key), prev = I[k - 1], next = I[k + 1];
  const nav = () => h("div", { class: "pager" },
    prev ? h("a", { class: "btn small", href: `#${prev.k}` }, `← ${prev.n}번`) : h("span"),
    h("a", { class: "btn small", href: `#set=${SET.id}` }, "목록"),
    next ? h("a", { class: "btn small", href: `#${next.k}` }, `${next.n}번 →`) : h("span"));
  app.innerHTML = ""; app.classList.add("prob");
  app.append(nav());
  app.append(h("header", {}, h("div", { class: "eyebrow" }, `${SET.name} · ${P.n}번 · ${P.unit}${P.sec ? ` · ${P.sec}` : ""}${P.pt ? ` · ${P.pt}점` : ""}`), h("div", { class: "top-row" }, h("h1", {}, P.title), fontCtl())));
  // 화면 배치: 좁으면 한 줄(문제 → 탭), 넓으면 왼쪽 문제 고정 + 오른쪽 탭
  const colQ = h("div", { class: "col-q" }), colS = h("div", { class: "col-s" });
  app.append(h("div", { class: "layout" }, colQ, colS));
  // 문제 카드
  const card = h("section", { class: "card", "aria-labelledby": "ptitle" }, h("div", { class: "label", id: "ptitle" }, "문제"));
  card.append(...statementNodes(P, "fig" + P.n));
  if (P.choices) {
    // 선택지가 길면 한 줄에 덜 놓음
    const longest = Math.max(...P.choices.map(c => c.replace(/\\[a-z]+|[{}$^_]/g, "").length));
    const ul = h("ul", { class: "choices" + (longest > 26 ? " one" : longest > 12 ? " two" : "") });
    P.choices.forEach((c, i) => ul.append(h("li", { html: `<span class="num">${"①②③④⑤"[i]}</span><span class="statement">${tex(c)}</span>` })));
    card.append(ul);
  }
  const bodyNodes = [...card.children].slice(1);   // 문제 본문만 (팝업에 복사해 씀)
  const ids = [...new Set([...P.steps, ...((P.fast && P.fast.steps) || [])].flatMap(s => s.c || []))].filter(id => C[id]);
  colQ.append(card);
  setupPeek(card, bodyNodes);
  // 컴퓨터·태블릿(문제가 늘 보이는 화면)에서도 문제 카드에서 바로 자유선택 → 풀이 노트에 붙여넣기
  const cardLasso = peekLasso(card, () => cardLasso.off());
  cardLasso.bar.classList.add("card-tools"); colQ.insertBefore(cardLasso.bar, card);
  // 문제 아래 큰 탭 3개: 풀이 보기(기본) | 직접 풀기 | 개념 설명. 탭을 오가도 각 탭 화면은 그대로 남아 있음
  const tabs = h("div", { class: "seg main-tabs", role: "tablist", "aria-label": "문제 공부 방법" });
  const pane = (m, on) => h("div", { class: "tabpane", id: "pane-" + m, role: "tabpanel", "aria-labelledby": "mt-" + m, hidden: on ? null : "" });
  const panes = { steps: pane("steps", true), solve: pane("solve"), concepts: pane("concepts") };
  [["steps", "풀이 보기"], ["solve", "직접 풀기"], ["concepts", "개념 설명"]].forEach(([m, label]) => tabs.append(h("button", { type: "button", role: "tab", id: "mt-" + m, "data-tab": m, "aria-selected": m === "steps" ? "true" : "false", "aria-controls": "pane-" + m, onclick: () => showTab(m) }, label)));
  TAB = { now: "steps", y: {} };
  panes.solve.append(solveCard());
  panes.concepts.append(conceptsCard(ids));
  // 풀이 보기: 위에 단계 진행 막대, 아래에 지금 단계 하나만
  const toc = h("div", { class: "stepper", id: "toc", role: "list" });
  const tocNote = h("p", { class: "note" }, "번호를 누르면 그 단계로 가요.");
  const tocCard = h("section", { class: "card stepbar", "aria-label": "풀이 단계" });
  // 빠른풀이가 있는 문제: 기본풀이 / 빠른풀이 고르기
  if (P.fast && (P.fast.steps || []).length) {
    const seg = h("div", { class: "seg modes", role: "tablist", "aria-label": "풀이 종류" });
    [["base", "기본풀이"], ["fast", "빠른풀이" + (P.fast.name ? " · " + P.fast.name : "")]].forEach(([m, label]) => {
      seg.append(h("button", { type: "button", role: "tab", "data-mode": m, "aria-selected": m === "base" ? "true" : "false", onclick: () => setMode(m) }, label));
    });
    tocCard.append(seg);
  }
  tocCard.append(toc, tocNote);
  flow = h("div", { id: "flow" });
  panes.steps.append(tocCard, flow);
  colS.append(tabs, panes.steps, panes.solve, panes.concepts);
  app.append(nav());
  buildToc(toc);
  // 손글씨 폭을 정확히 재려면 쓰는 한글 글자를 먼저 받아 둠 (구글 폰트가 필요한 조각만 받음)
  const used = JSON.stringify(P) + ids.map(id => JSON.stringify(C[id])).join("") + (P.tips || []).map(t => JSON.stringify(T[t] || "")).join("");
  const chars = [...new Set(used.match(/[가-힣]/g) || [])].join("");
  try { await Promise.race([Promise.all([document.fonts.load(`500 ${HAND}px "Noto Serif KR"`, chars || "가"), document.fonts.load(`${MATHS}px "STIX Two Text"`, "0123456789+=()"), document.fonts.load(`italic ${MATHS}px "STIX Two Text"`, "abcxyz")]), new Promise(r => setTimeout(r, 3000))]); MCACHE.clear(); } catch (e) {}
  // 풀이 보기가 기본: 글꼴을 받은 뒤 1단계를 씀 (처음엔 화면을 내리지 않음)
  if (KEY === key && !arts.length) startAt(0, { quiet: true });
}
// 스크롤해서 문제 카드가 화면 위로 사라지면 위쪽에 '문제 보기' 버튼. 누르면 문제가 팝업으로, 버튼은 '닫기'로.
let peekOff = null;
// 문제 보기 팝업의 '자유선택': 문제 위를 둘러 그리면 그 부분을 복사 → 직접 풀기의 풀이 노트에 붙여넣기 (PADCLIP)
function peekLasso(card, close) {
  const btn = h("button", { type: "button", class: "btn small peek-lasso-btn", "aria-pressed": "false" }, "➰ 자유선택");
  const msg = h("span", { class: "peek-msg" }, "");
  const go = h("button", { type: "button", class: "btn small primary", hidden: "" }, "📋 풀이 노트에 붙여넣기");
  const bar = h("div", { class: "peek-tools" }, btn, msg, go);
  const cv = h("canvas", { class: "peek-cv", "aria-hidden": "true", hidden: "" });
  card.append(cv);
  let active = false, path = null, pid = null, shape = null;
  const g = cv.getContext("2d");
  const size = () => { const d = window.devicePixelRatio || 1; cv.width = Math.round(card.offsetWidth * d); cv.height = Math.round(card.offsetHeight * d); g.setTransform(d, 0, 0, d, 0, 0); };
  const loc = e => { const r = card.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * card.offsetWidth, (e.clientY - r.top) / r.height * card.offsetHeight]; };
  // 끄는 동안은 지나온 선만(채우지 않음) + 시작점 표시. 끝점이 시작점에 닿아 닫혀야 선택됨
  const near = () => { if (!path || path.length < 8) return false; const k = card.offsetWidth / card.getBoundingClientRect().width, a = path[0], b = path[path.length - 1]; return Math.hypot(a[0] - b[0], a[1] - b[1]) <= 26 * k; };
  const paint = (p, done) => {
    g.clearRect(0, 0, cv.width, cv.height); if (!p || !p.length) return;
    g.save(); g.lineWidth = 2; g.strokeStyle = "#3b82f6"; g.setLineDash([6, 5]);
    g.beginPath(); g.moveTo(p[0][0], p[0][1]); p.forEach(q => g.lineTo(q[0], q[1]));
    if (done) { g.closePath(); g.fillStyle = "rgba(59,130,246,.16)"; g.fill(); g.stroke(); g.restore(); return; }
    g.stroke(); g.setLineDash([]);
    const ok = near();   // 시작점: 닿으면 초록색으로 커짐
    g.beginPath(); g.arc(p[0][0], p[0][1], ok ? 11 : 7, 0, 7); g.fillStyle = ok ? "#22c55e" : "#fff"; g.fill(); g.lineWidth = 2.5; g.strokeStyle = ok ? "#15803d" : "#3b82f6"; g.stroke();
    g.restore();
  };
  const setOn = v => {
    active = v; btn.setAttribute("aria-pressed", v); cv.hidden = !v && !shape; card.classList.toggle("lassoing", v);
    if (v) { size(); paint(null); shape = null; go.hidden = true; msg.textContent = "복사할 부분을 둘러 그리고, 끝을 시작점까지 이어서 닫아 주세요."; }
    else if (!shape) msg.textContent = "";
  };
  btn.addEventListener("click", () => setOn(!active));
  cv.addEventListener("pointerdown", e => { if (!active || pid !== null) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (err) {} pid = e.pointerId; path = [loc(e)]; });
  cv.addEventListener("pointermove", e => { if (e.pointerId !== pid) return; const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : []; (evs.length ? evs : [e]).forEach(ev => path.push(loc(ev))); paint(path); });
  const end = e => {
    if (e.pointerId !== pid) return; pid = null;
    if (!near()) { paint(null); msg.textContent = "선택하려면 끝을 시작점(동그라미)까지 이어서 닫아 주세요."; return; }
    const xs = path.map(p => p[0]), ys = path.map(p => p[1]);
    const bx = Math.max(0, Math.min(...xs)), by = Math.max(0, Math.min(...ys)), bw = Math.min(card.offsetWidth, Math.max(...xs)) - bx, bh = Math.min(card.offsetHeight, Math.max(...ys)) - by;
    if (bw < 16 || bh < 12) { paint(null); return; }
    const poly = path.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
    const clone = card.cloneNode(true); clone.querySelectorAll(".peek-cv").forEach(n => n.remove()); clone.querySelectorAll("[id]").forEach(n => n.removeAttribute("id"));
    const o = { id: "p" + Date.now().toString(36), html: clone.innerHTML, w: card.offsetWidth, poly, bx, by, bw, bh, x: 0, y: 0, s: 1 };
    PADCLIP = { strokes: [], objs: [o], box: { x: bx, y: by, w: bw, h: bh }, poly, from: "peek" };
    if (pad) pad.syncPaste();
    shape = poly; paint(poly, true); active = false; btn.setAttribute("aria-pressed", "false"); card.classList.remove("lassoing");
    msg.textContent = "복사했어요!"; go.hidden = false;
  };
  cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);
  go.addEventListener("click", () => {
    close(); showTab("solve");
    const tb = $("#tab-pen"); if (tb && tb.getAttribute("aria-selected") !== "true") tb.click();
    if (pad) { pad.show(); setTimeout(() => pad.paste(), 60); }
  });
  return { bar, off() { pid = null; shape = null; setOn(false); cv.hidden = true; go.hidden = true; msg.textContent = ""; } };
}
function setupPeek(card, bodyNodes) {
  if (peekOff) { peekOff(); peekOff = null; }
  const btn = h("button", { type: "button", class: "peek-btn", "aria-expanded": "false", "aria-controls": "peek-pop", hidden: "" }, "문제 보기");
  const back = h("div", { class: "peek-back", hidden: "" });
  const pop = h("div", { class: "peek-pop", id: "peek-pop", role: "dialog", "aria-label": "문제", hidden: "" });
  const inner = h("div", { class: "card" }, h("div", { class: "label" }, `문제 · ${P.n}번`));
  bodyNodes.forEach(n => inner.append(n.cloneNode(true)));
  const lasso = peekLasso(inner, () => set(false));
  pop.append(lasso.bar, inner);
  let open = false, gone = false;
  const sync = () => { btn.hidden = !(gone || open); };
  const set = v => {
    if (!v) lasso.off();
    open = v; pop.hidden = back.hidden = !v;
    btn.textContent = v ? "닫기" : "문제 보기"; btn.setAttribute("aria-expanded", v ? "true" : "false");
    btn.classList.toggle("on", v); sync();
    if (v) pop.scrollTop = 0;
  };
  btn.addEventListener("click", () => set(!open));
  back.addEventListener("click", () => set(false));
  pop.addEventListener("keydown", e => { if (e.key === "Escape") { set(false); btn.focus(); } });
  btn.addEventListener("keydown", e => { if (e.key === "Escape" && open) set(false); });
  // 문제 카드 아래쪽 끝이 화면 위로 올라가면 버튼을 보임
  let raf = 0;
  const check = () => { raf = 0; if (!card.isConnected) return; const g = card.getBoundingClientRect().bottom < 0; if (g !== gone) { gone = g; if (!g && open) set(false); sync(); } };
  const onScroll = () => { if (!raf) raf = setTimeout(check, 60); };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
  peekOff = () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); };
  app.append(back, pop, btn);
  check();
}
// 직접 풀기: 탭을 처음 열 때부터 본 문제 푸는 시간을 잼. 맞히거나 제출하면 멈춤 (틀리면 계속)
let stimer = null, solveTries = 0;
function startSolveTimer() {
  if (stimer || !$("#solve")) return;
  stimer = quizTimer(); stimer.node.classList.add("solve-t");
  const card = $("#solve"); card.insertBefore(stimer.node, card.children[1]);
}
function solveDone(ok, how) {
  if (!stimer) return;
  solveTries++;
  if (how === "sent") { state.solveSecs = stimer.stop("sent"); return; }
  if (ok && !stimer.node.classList.contains("done")) { state.solveSecs = stimer.stop(solveTries === 1 ? "first" : "retry"); timePopup(state.solveSecs, solveTries); }
}
function resetState() {
  stimer = null; solveTries = 0;
  P._base = P.steps; MODE = "base";
  state = { problem: KEY, startedAt: new Date().toISOString(), startStep: null, steps: [], conceptsViewed: [], answerChecks: [] };
  resetSteps();
}
// 미니퀴즈 난이도 사다리 (낮을수록 쉬움): 개념 쉬움 0 < 단계 쉬움 1 < 단계 보통 2 < 개념 보통 3 < 개념 어려움 4
const RANK_NAME = ["기초 개념", "이 단계 · 쉬움", "이 단계 · 보통", "개념 · 보통", "개념 · 어려움"];
function resetSteps() {
  state.steps = P.steps.map((s, i) => ({ step: i + 1, seen: false, understood: false, helpLevel: 0, dunno: 0, faqViewed: [], quizzes: [] }));
  runtime = P.steps.map((s, i) => {
    const pool = [
      ...(s.qz || []).map((q, k) => ({ ...q, key: `s${i}-${k}`, rank: q.lv === 1 ? 1 : 2, own: true })),
      ...(s.c || []).flatMap(id => (C[id] && C[id].qz || []).map((q, k) => ({ ...q, key: id + k, rank: [0, 0, 3, 4][q.lv] ?? 3 })))];
    return { pool, used: new Set(), lastQuiz: null, lastResult: null, quizOpen: false, busy: false };
  });
  arts = [];
}
let arts = [];   // 단계별 카드 (한 번 만든 카드는 보관해 두고 단계를 오갈 때 다시 보여 줌)
// 기본풀이(base) ↔ 빠른풀이(fast) 바꾸기: 지금 보는 단계 목록만 바꿔 끼움
let MODE = "base";
function setMode(m) {
  if (m === MODE || (m === "fast" && !P.fast)) return;
  skipAll(); MODE = m;
  P.steps = m === "fast" ? P.fast.steps : P._base;
  resetSteps(); current = -1;
  const toc = $("#toc"); toc.innerHTML = ""; buildToc(toc);
  flow.innerHTML = "";
  document.querySelectorAll(".seg.modes button").forEach(b => b.setAttribute("aria-selected", b.dataset.mode === m ? "true" : "false"));
  const note = toc.nextElementSibling;
  if (note) note.textContent = m === "fast" ? "빠른풀이는 시험장에서 빨리 푸는 방법이에요. 기본풀이를 이해한 뒤 보면 좋아요." : "번호를 누르면 그 단계로 가요.";
  if (!$("#pane-steps").hidden) startAt(0);
}
// 문제 아래 탭: 풀이 보기 | 직접 풀기 | 개념 설명.
// 탭 화면은 숨기기만 하고 지우지 않아서, 다른 탭에 갔다 와도 보던 단계·도움 설명·퀴즈가 그대로 있음.
// 탭마다 보던 스크롤 위치도 기억했다가 돌아오면 그 자리로.
let TAB = { now: "steps", y: {} };
function showTab(m) {
  const tabsBar = $(".main-tabs");
  if (TAB.now !== m) TAB.y[TAB.now] = window.scrollY;
  document.querySelectorAll(".main-tabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === m ? "true" : "false"));
  ["steps", "solve", "concepts"].forEach(k => { const p = $("#pane-" + k); if (p) p.hidden = k !== m; });
  const first = !(m in TAB.y) && TAB.now !== m;
  TAB.now = m;
  if (m === "solve") { if (pad) pad.resize(); startSolveTimer(); }
  if (m === "steps" && current === -1 && !arts.length) startAt(0);
  if (m === "concepts") openFirstConcept();
  // 돌아온 탭은 보던 자리로, 처음 여는 탭은 탭 막대가 화면 위쪽에 오게
  if (m in TAB.y) window.scrollTo(0, TAB.y[m]);
  else if (first && tabsBar && tabsBar.getBoundingClientRect().top < 0) tabsBar.scrollIntoView({ block: "start" });
}
// ---------- 꿀팁 · 변형 퀴즈 · 꼬리 질문 ----------
function tipOf(ref) {
  if (!ref) return null;
  const m = /^x(\d)$/.exec(ref);
  if (m) { const t = (P.tipx || [])[+m[1]]; return t ? { name: t.t, off: !!t.off, l: t.l, ex: t.ex } : null; }
  return T[ref] || null;
}
const allTips = () => [...(P.tips || []).map(id => tipOf(id)), ...(P.tipx || []).map((_, k) => tipOf("x" + k))].filter(Boolean);
function tipCard(t, seed) {
  const card = h("div", { class: "concept tip" }, h("div", { class: "label", html: `꿀팁 · ${esc(t.name)}${t.off ? ' <span class="badge off">교육과정 밖</span>' : ""}` }));
  const items = writeLines(linesBox(card), t.l, "tl" + seed);
  if (t.ex && t.ex.length) { card.append(h("div", { class: "note" }, "예")); items.push(...writeLines(linesBox(card), t.ex, "te" + seed)); }
  return { card, items };
}
// 쉽게 푸는 팁 묶음 (정답을 맞혔을 때, 풀이를 마쳤을 때)
function tipsBlock(seed) {
  const tips = allTips(); if (!tips.length) return null;
  const block = h("div", { class: "block" }, h("div", { class: "label" }, "쉽게 푸는 팁"));
  const items = [];
  tips.forEach((t, k) => { const c = tipCard(t, seed + k); block.append(c.card); items.push(...c.items, { type: "gap", dur: 150 }); });
  return { block, items };
}
// ---------- 개념 설명 탭: 이 문제에 필요한 개념을 선생님 설명처럼 (concepts.json 의 d: 소제목별 손글씨 + 그림) ----------
// 개념마다 접힌 카드. 펼치면 그때 손글씨로 써 줌(한 번 쓴 카드는 그대로 둠). 탭을 처음 열면 첫 개념이 펼쳐짐
function conceptsCard(ids) {
  const card = h("section", { class: "card concepts-tab", "aria-labelledby": "ctitle" }, h("div", { class: "label", id: "ctitle" }, ids.length ? `이 문제에 필요한 개념 ${ids.length}개` : "개념 설명"));
  if (!ids.length) { card.append(h("p", { class: "note" }, "이 문제에 따로 정리한 개념이 없어요.")); return card; }
  card.append(h("p", { class: "note" }, "개념 이름을 누르면 선생님 설명이 펼쳐져요."));
  ids.forEach((id, k) => card.append(conceptItem(id, k)));
  return card;
}
function conceptSections(c) {
  if (c.d && c.d.length) return c.d;
  return [{ t: "핵심 정리", l: c.l }, { t: "더 쉽게", l: c.e }];   // 자세한 설명(d)이 아직 없는 개념
}
function conceptItem(id, k) {
  const c = C[id];
  const body = h("div", { class: "cx-body", id: "cx-" + id, hidden: "" });
  const head = h("button", { type: "button", class: "cx-head", "aria-expanded": "false", "aria-controls": "cx-" + id },
    h("span", { class: "cx-n" }, String(k + 1)), h("span", { class: "cx-name" }, c.name), h("small", {}, c.lv), h("span", { class: "cx-arrow", "aria-hidden": "true" }, "▾"));
  const item = h("div", { class: "cx", "data-id": id }, head, body);
  let built = false;
  const write = () => {
    body.innerHTML = ""; let items = [];
    conceptSections(c).forEach((s, j) => {
      const sec = h("div", { class: "cx-sec" }, h("div", { class: "cx-t" }, s.t));
      body.append(sec);
      items.push(...writeLines(linesBox(sec), s.l, `cx${id}-${j}-`));
      if (s.g) { const f = figureNode(s.g, `cxg${id}-${j}`, true); sec.append(f.node); items.push({ type: "gap", dur: 150 }, ...f.items); }
      items.push({ type: "gap", dur: 250 });
    });
    const again = h("button", { type: "button", class: "btn small ghost", onclick: () => { skipAll(); play(write()); } }, "다시 쓰기");
    body.append(h("div", { class: "cx-foot" }, again));
    return items;
  };
  head.addEventListener("click", () => {
    const open = head.getAttribute("aria-expanded") !== "true";
    head.setAttribute("aria-expanded", open ? "true" : "false"); body.hidden = !open; item.classList.toggle("open", open);
    if (open && !built) { built = true; play(write()); if (!state.conceptsViewed.includes(id)) state.conceptsViewed.push(id); }
  });
  return item;
}
function openFirstConcept() {
  const first = $(".concepts-tab .cx-head");
  if (first && !$(".concepts-tab .cx.open") && !first.dataset.auto) { first.dataset.auto = "1"; first.click(); }
}
// '선생님께 질문 남기기': 질문을 기기에 남기고, 실험판이면 claude -p 답을 바로 손글씨로 보여 줌
async function askTeacher(ta, btn, status, step, makeBlock) {
  const q = ta.value.trim();
  if (!q) { status.textContent = "궁금한 부분을 먼저 적어 주세요."; ta.focus(); return; }
  const all = store.get("questions", []);
  const rec = { at: new Date().toISOString(), problem: KEY, step, question: q, status: "답변 대기" };
  all.push(rec); store.set("questions", all.slice(-30));
  ta.value = "";
  if (!AI.on) { status.textContent = "선생님께 남겼어요. 답이 달리면 알려 드려요."; return; }
  btn.disabled = true; status.textContent = "선생님께 남겼어요. 바로 답을 쓰고 있어요.";
  const block = makeBlock(q); scrollTo(block);
  const ok = await aiAnswer(block, q, step, lines => {   // 답이 도착하는 즉시 기록 (손글씨 애니메이션을 기다리지 않음)
    rec.status = "답변 완료"; rec.answer = lines;
    const now = store.get("questions", []), k = now.findIndex(x => x.at === rec.at && x.question === q);
    if (k >= 0) { now[k] = rec; store.set("questions", now); }
    status.textContent = "답이 왔어요. 더 궁금하면 이어서 물어봐도 돼요.";
    btn.disabled = false;
  });
  if (!ok) { status.textContent = "질문은 남겼지만 답을 받지 못했어요. 다시 눌러 주세요."; btn.disabled = false; }
}
// 실험판: 내 컴퓨터의 claude -p 로 답 받기 (같은 문제에서는 앞 대화를 이어서 기억). 성공하면 답 줄 배열을 돌려줌
// 답 기다리는 동안: 색이 흐르며 차오르는 막대 + 기다린 초. 걸리는 시간을 몰라서 90% 근처까지만 천천히 차고, 답이 오면 100%
function waitBar(label = "선생님이 답을 쓰는 중이에요… ") {
  const sec = h("span", { class: "sec" }, "0초");
  const fill = h("div", { class: "fill" });
  const node = h("div", { class: "aiwait", role: "status" }, h("p", { class: "note" }, label, sec), h("div", { class: "aibar", "aria-hidden": "true" }, fill));
  const t0 = Date.now();
  const tick = () => { const e = Date.now() - t0; sec.textContent = Math.floor(e / 1000) + "초"; fill.style.width = (90 * (1 - Math.exp(-e / 5000))).toFixed(1) + "%"; };
  tick(); const timer = setInterval(tick, 200);
  return { node, async done(ok) { clearInterval(timer); if (ok) { fill.style.width = "100%"; await new Promise(r => setTimeout(r, 300)); } node.remove(); } };
}
const aiWarn = () => h("p", { class: "aiwarn" }, "AI가 만든 답이라 틀릴 수 있어요. 이상하면 선생님께 꼭 다시 확인하세요.");
async function aiAnswer(block, q, step, onLines) {
  const key = KEY;
  const wait = waitBar(), warn = aiWarn();
  block.append(wait.node, warn);
  try {
    const r = await fetch("api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key, step, q, sid: AI.sid[key] || null }) });
    const j = await r.json().catch(() => ({}));
    const ok = r.ok && !!j.lines;
    await wait.done(ok);
    if (!ok) { warn.remove(); block.append(h("p", { class: "status" }, j.error || "답을 받지 못했어요. 다시 눌러 주세요.")); return false; }
    if (j.sid) AI.sid[key] = j.sid;
    if (onLines) onLines(j.lines);
    let items;
    const seed = `ai${Date.now()}-`;
    try { items = writeLines(linesBox(block), j.lines, seed); }
    catch (e) { block.append(h("p", { class: "statement" }, j.lines.join(" ")), warn); return j.lines; }
    if (j.graph) { try { const f = figureNode(j.graph, seed + "g", true); block.append(f.node); items.push({ type: "gap", dur: 200 }, ...f.items); } catch (e) {} }
    block.append(warn);   // 안내 문구는 답 아래로
    await play(items);
    return j.lines;
  } catch (e) {
    await wait.done(false); warn.remove();
    block.append(h("p", { class: "status" }, "AI 서버에 연결하지 못했어요. server.py 창이 켜져 있는지 확인해 주세요."));
    return false;
  }
}
const levelsOf = i => { const s = P.steps[i], L = []; if (s.x && s.x.length) L.push("x"); if ((s.c || []).some(id => C[id])) L.push("concept", "easy"); return L; };

// ---------- 직접 풀어보기 ----------
function solveCard() {
  const card = h("section", { class: "card", id: "solve", "aria-labelledby": "stitle" }, h("div", { class: "label", id: "stitle" }, "답 내기 · 정답을 고르거나 풀이를 제출해요"));
  const seg = h("div", { class: "seg", role: "tablist", "aria-label": "답을 내는 방법" });
  const panes = {};
  [["pen", "풀이 쓰기"], ["answer", "정답 입력"]].forEach(([m, label], k) => {
    const b = h("button", { type: "button", role: "tab", id: "tab-" + m, "aria-selected": k === 0 ? "true" : "false", "aria-controls": "pane-" + m }, label);
    b.addEventListener("click", () => { seg.querySelectorAll("button").forEach(x => { const on = x === b; x.setAttribute("aria-selected", on); panes[x.id.slice(4)].hidden = !on; }); if (m === "pen") pad.resize(); });
    seg.append(b);
    panes[m] = h("div", { class: "pane", id: "pane-" + m, role: "tabpanel", "aria-labelledby": "tab-" + m, hidden: k === 0 ? null : "" });
  });
  card.append(seg, panes.pen, panes.answer, h("div", { id: "solveResult", "aria-live": "polite" }), h("div", { id: "subs" }));
  buildAnswer(panes.answer);
  pad = setupPad(panes.pen);
  setTimeout(renderSubs, 0);
  return card;
}
// 문제 본문(q, 상자, q2, 그림) 노드들. 원래 문제와 변형문제가 같이 씀
function statementNodes(Q, seed) {
  // 선생님 설명(tk.hl)이 있으면 문제 문장·조건 상자·q2 의 그 조각에 밑줄 자리(<mark>)를 만들어 둠
  const mk = s => Q === P && P.tk && P.tk.hl ? texMarked(s, P.tk.hl) : tex(s);
  const out = [h("p", { class: "statement", html: mk(Q.q) })];
  if (Q.box) {
    const b = h("div", { class: "box" });
    if (Q.box.title) b.append(h("div", { class: "bt" }, `<${Q.box.title}>`));
    Q.box.lines.forEach(l => b.append(h("p", { class: "statement", html: mk(l) })));
    out.push(b);
  }
  if (Q.q2) {
    // q2가 "<보기>..." 로 시작하면 두 번째 상자로 그림 (상자가 둘인 문제)
    const m2 = /^\s*<(보기|조건)>\s*\n?([\s\S]*)$/.exec(Q.q2);
    if (m2) {
      const b = h("div", { class: "box" }, h("div", { class: "bt" }, `<${m2[1]}>`));
      m2[2].split("\n").filter(l => l.trim()).forEach(l => b.append(h("p", { class: "statement", html: mk(l) })));
      out.push(b);
    } else out.push(h("p", { class: "statement", html: mk(Q.q2) }));
  }
  if (Q.fig) out.push(figureNode(Q.fig, seed, false).node);
  return out;
}
// 교재 변형문제 (올림포스 기말 변형): 문제와 정답 확인만, 풀이는 없음
// 풀이 끝의 '변형문제 풀기' 버튼 (푼 기록이 있으면 버튼 글에 표시)
function variantButton() {
  const key = "var-" + KEY, rec = () => store.get(key, null);
  const btn = h("button", { type: "button", class: "btn primary var-btn" });
  const paint = () => { const r = rec(); btn.textContent = "✏️ 변형문제 풀기" + (r ? (r.ok ? " · ✔ 맞힘" : r.shown ? " · 정답 봄" : " · 다시 도전") : ""); };
  btn.addEventListener("click", () => openVariant(paint));
  paint();
  return btn;
}
const VAR_T0 = {};   // 문제별 변형문제 시작 시각·시도 횟수 (페이지를 새로 열기 전까지)
function openVariant(onSave) {
  const V = P.var, A = V.answer, key = "var-" + KEY;
  const save = patch => { store.set(key, { ...(store.get(key, null) || {}), ...patch, at: new Date().toISOString() }); onSave(); };
  const ov = h("div", { class: "overlay" });
  const close = () => { ov.remove(); document.removeEventListener("keydown", onKey); };
  const onKey = e => { if (e.key === "Escape") close(); };
  const x = h("button", { type: "button", class: "btn small", onclick: close }, "닫기");
  const dr = h("div", { class: "drawer var-drawer", role: "dialog", "aria-modal": "true", "aria-label": `${P.n}번 변형문제` }, h("div", { class: "drawer-head" }, h("h2", {}, `${P.n}번 변형문제`), x));
  dr.append(h("div", { class: "var-body" }, ...statementNodes(V, "vfig" + P.n)));
  const res = h("div", { class: "var-res", "aria-live": "polite" });
  if (!VAR_T0[KEY]) VAR_T0[KEY] = { t0: Date.now(), tries: 0 };
  const VT = VAR_T0[KEY];
  const timer = quizTimer(VT.t0); timer.node.classList.add("var-t");   // 걸린 시간: 처음 연 때부터(닫았다 열어도 이어짐), 맞히거나 정답을 보면 멈춤
  const showAns = () => {
    const txt = A.type === "pick" ? A.value.join(", ") : A.type === "num" ? A.value : null;
    res.innerHTML = "";
    res.append(h("div", { class: "showans statement", html: "정답: " + (txt !== null ? esc(txt) : tex(A.show)) }), h("p", { class: "note" }, "풀이는 원래 문제의 '풀이 보기'를 참고해 다시 풀어 봐요."));
    timer.stop("fail"); delete VAR_T0[KEY];
    save({ shown: true });
  };
  const judge = ok => {
    const tries = ++VT.tries; res.innerHTML = "";
    if (ok) { const secs = timer.stop(tries === 1 ? "first" : "retry"); delete VAR_T0[KEY]; timePopup(secs, tries); res.append(h("p", { class: "var-ok" }, tries === 1 ? "정답이에요! 한 번에 맞혔어요 🎉" : "정답이에요! 🎉")); save({ ok: true }); return; }
    res.append(h("p", { class: "var-no" }, "아쉬워요. 다시 생각해 봐요."), h("button", { type: "button", class: "btn small", onclick: showAns }, "정답 보기"));
    if (!(store.get(key, null) || {}).ok) save({ ok: false });   // 한 번 맞힌 기록은 유지
  };
  const area = h("div", { class: "var-ans" });
  if (A.type === "num") {
    const inp = h("input", { class: "ans-in", type: "text", autocomplete: "off", spellcheck: "false", "aria-label": "답", placeholder: "답" });
    const root = h("button", { type: "button", class: "btn small", "aria-label": "루트 기호 넣기", onclick: () => { const a = inp.selectionStart ?? inp.value.length, b = inp.selectionEnd ?? a; inp.value = inp.value.slice(0, a) + "√" + inp.value.slice(b); inp.focus(); inp.setSelectionRange(a + 1, a + 1); } }, "√");
    const form = h("form", { class: "ask-row", novalidate: "" }, inp, root, h("button", { class: "btn primary", type: "submit" }, "정답 확인"));
    const note = h("p", { class: "note" }, "음수는 -2, 분수는 1/2, 루트는 √ 버튼으로 10√2 처럼 적어요.");
    form.addEventListener("submit", e => {
      e.preventDefault();
      const v = parseNum(inp.value); inp.classList.remove("ok", "no");
      if (v === null) { note.textContent = "답을 먼저 적어 주세요."; return; }
      if (Number.isNaN(v)) { note.textContent = "숫자로 적어 주세요. (예: -2, 1/2, 10√2)"; return; }
      const ok = Math.abs(v - parseNum(A.value)) < 1e-9; inp.classList.add(ok ? "ok" : "no"); judge(ok);
    });
    area.append(form, note);
  } else if (A.type === "pick") {
    const chosen = new Set(), pick = h("div", { class: "pick", role: "group", "aria-label": "답 고르기 (여러 개)" });
    A.opts.forEach(o => { const b = h("button", { type: "button", "aria-pressed": "false" }, o); b.addEventListener("click", () => { chosen.has(o) ? chosen.delete(o) : chosen.add(o); b.setAttribute("aria-pressed", chosen.has(o)); pick.querySelectorAll("button").forEach(x => x.classList.remove("ok", "no")); }); pick.append(b); });
    const go = h("button", { type: "button", class: "btn primary" }, "정답 확인");
    go.addEventListener("click", () => {
      if (!chosen.size) { res.innerHTML = ""; res.append(h("p", { class: "note" }, "답을 하나 이상 골라 주세요.")); return; }
      const ok = chosen.size === A.value.length && A.value.every(v => chosen.has(v));
      pick.querySelectorAll("button").forEach(b => { if (chosen.has(b.textContent)) b.classList.add(ok ? "ok" : "no"); });
      judge(ok);
    });
    area.append(h("p", { class: "note" }, "맞는 것을 모두 골라요."), pick, h("div", { class: "ask-row" }, go));
  } else {
    area.append(h("button", { type: "button", class: "btn primary", onclick: showAns }, "정답 확인하기"));
  }
  dr.append(area, res, timer.node);
  ov.append(dr); document.body.append(ov);
  document.addEventListener("keydown", onKey);
  window.addEventListener("hashchange", close, { once: true });   // 다른 문제로 가면 닫힘
  ov.addEventListener("click", e => { if (e.target === ov) close(); });
  x.focus();
}
function setResult(node, el) { const r = el || $("#solveResult"); r.innerHTML = ""; r.append(node); scrollTo(node); }
// 오답 힌트의 단계 번호는 기본풀이 기준
function gotoStepBtn(n, prefix = "") { const S = (P._base || P.steps)[n - 1]; if (!S) return null; return h("button", { type: "button", class: "btn small goto", onclick: () => { setMode("base"); showTab("steps"); startAt(n - 1); } }, `${prefix}${n}단계 '${S.t}' 풀이 보기`); }
function record(st) { const old = statusOf(KEY); if (old && old.st === "ok" && st !== "ok") return; store.set("rec-" + KEY, { st, at: new Date().toISOString() }); }
function parseNum(s) {
  s = String(s).replace(/[−–]/g, "-").replace(/\s+/g, "").replace(/루트|sqrt|root|[rR]/g, "√").replace(/√\((\d+(?:\.\d+)?)\)/g, "√$1");
  if (!s) return null;
  // 정수·소수·분수, 그리고 루트: 10√2, -√3, 3√2/2, √8
  const m = s.match(/^(-)?(\d+(?:\.\d+)?)?(?:√(\d+(?:\.\d+)?))?(?:\/(-?\d+(?:\.\d+)?))?$/);
  if (!m || (m[2] === undefined && m[3] === undefined)) return NaN;
  const v = (m[1] ? -1 : 1) * (m[2] !== undefined ? +m[2] : 1) * (m[3] !== undefined ? Math.sqrt(+m[3]) : 1);
  return m[4] !== undefined ? (+m[4] ? v / +m[4] : NaN) : v;
}
function wrongResult(value) {
  const hint = (P.hints || {})[String(value)];
  const block = h("div", { class: "block" }, h("p", { class: "verdict wrong" }, "아쉬워요, 다시 확인해 보세요"));
  const box = h("div", { class: "hintbox" }, h("p", {}, hint ? hint.h : "어느 단계에서 막혔는지 풀이 단계를 하나씩 확인해 보세요."));
  const b = gotoStepBtn(hint ? hint.s : 1); if (b) box.append(b);
  block.append(box);
  return block;
}
function rightResult() {
  const block = h("div", { class: "block" }, h("p", { class: "verdict correct" }, "정답이에요!"),
    h("p", { class: "summary" }, "맞힌 풀이는 '풀이 보기'의 모범 풀이와 비교해 보세요."));
  afterSolved(block);
  return block;
}
// 맞힌 뒤: 쉽게 푸는 팁 (변형 문제는 문제 아래 '변형문제 풀기'로 충분해서 여기서는 내지 않음)
function afterSolved(parent) {
  const tb = tipsBlock("ok" + P.n);
  if (tb) { parent.append(tb.block); setTimeout(() => play(tb.items), 300); }
}
// opt.result: 결과를 보여 줄 곳(없으면 아래 공용 칸), opt.onResult(ok): 채점 결과 알림, opt.compact: 안내 문구 줄이기
function buildAnswer(pane, opt = {}) {
  const A = P.answer, done = ok => opt.onResult && opt.onResult(ok);
  if (A.type === "choice") {
    const pick = h("div", { class: "pick", role: "group", "aria-label": "답 고르기" });
    let chosen = null;
    const go = h("button", { type: "button", class: "btn primary", disabled: "" }, "채점하기");
    for (let i = 1; i <= 5; i++) {
      const b = h("button", { type: "button", "aria-pressed": "false", "aria-label": `${i}번` }, "①②③④⑤"[i - 1]);
      b.addEventListener("click", () => { chosen = i; pick.querySelectorAll("button").forEach(x => { x.setAttribute("aria-pressed", x === b); x.classList.remove("ok", "no"); }); go.disabled = false; });
      pick.append(b);
    }
    go.addEventListener("click", () => {
      if (!chosen) return;
      const ok = chosen === A.value;
      pick.querySelectorAll("button")[chosen - 1].classList.add(ok ? "ok" : "no");
      state.answerChecks.push({ at: new Date().toISOString(), value: chosen, ok }); solveDone(ok);
      record(ok ? "ok" : "no");
      setResult(ok ? rightResult() : wrongResult(chosen), opt.result); done(ok);
    });
    pane.append(pick, h("div", { class: "ask-row" }, go));
  } else if (A.type === "num") {
    const inp = h("input", { class: "ans-in", type: "text", autocomplete: "off", spellcheck: "false", "aria-label": "답", placeholder: "답" });
    const root = h("button", { type: "button", class: "btn small", "aria-label": "루트 기호 넣기", onclick: () => { const a = inp.selectionStart ?? inp.value.length, b = inp.selectionEnd ?? a; inp.value = inp.value.slice(0, a) + "√" + inp.value.slice(b); inp.focus(); inp.setSelectionRange(a + 1, a + 1); } }, "√");
    const form = h("form", { class: "ask-row", novalidate: "" }, inp, root, h("button", { class: "btn primary", type: "submit" }, "채점하기"));
    const note = h("p", { class: "note" }, "음수는 -2, 분수는 1/2, 루트는 √ 버튼을 눌러 10√2 처럼 적어요. (√ 대신 r 도 돼요: 10r2)");
    form.addEventListener("submit", e => {
      e.preventDefault();
      const v = parseNum(inp.value);
      inp.classList.remove("ok", "no");
      if (v === null) { note.textContent = "답을 먼저 적어 주세요."; return; }
      if (Number.isNaN(v)) { note.textContent = "숫자로 적어 주세요. (예: -2, 1/2, 10√2)"; return; }
      const ok = Math.abs(v - parseNum(A.value)) < 1e-9;
      inp.classList.add(ok ? "ok" : "no");
      state.answerChecks.push({ at: new Date().toISOString(), value: inp.value, ok }); solveDone(ok);
      record(ok ? "ok" : "no");
      const key = Object.keys(P.hints || {}).find(k => Math.abs(parseNum(k) - v) < 1e-9);
      setResult(ok ? rightResult() : wrongResult(key ?? "_"), opt.result); done(ok);
    });
    pane.append(form, note);
  } else {
    if (!opt.compact) pane.append(h("p", { class: "note" }, P.type === "proof" ? "증명은 '풀이 쓰기'로 제출하면 선생님이 확인해 줘요. 아래에서 모범 답안을 볼 수도 있어요." : "이 문제는 답이 식이나 문장이라, 답을 확인하고 스스로 맞았는지 표시해요."));
    const show = h("button", { type: "button", class: "btn primary" }, "정답 확인하기");
    show.addEventListener("click", () => {
      show.disabled = true;
      const block = h("div", { class: "block" }, h("div", { class: "showans statement", html: "정답: " + tex(A.show) }));
      const row = h("div", { class: "ask-row" });
      const mark = ok => { state.answerChecks.push({ at: new Date().toISOString(), self: true, ok }); solveDone(ok); record(ok ? "ok" : "no"); row.innerHTML = ""; row.append(h("p", { class: "summary" }, ok ? "잘했어요! 풀이도 확인해 보세요." : "풀이 단계를 처음부터 보며 다시 풀어 보세요."), ok ? null : gotoStepBtn(1)); if (ok) afterSolved(block); done(ok); };
      row.append(h("button", { type: "button", class: "btn", onclick: () => mark(true) }, "맞았어요"), h("button", { type: "button", class: "btn", onclick: () => mark(false) }, "틀렸어요"));
      block.append(row); setResult(block, opt.result);
    });
    pane.append(h("div", { class: "ask-row" }, show));
  }
}
// 제출: 지금은 이 기기에 저장. 서버를 붙이면 여기서 업로드
function submitSolution(mode, data, size, status) {
  solveDone(true, "sent");
  const all = store.get("subs-" + KEY, []);
  all.push({ id: Date.now().toString(36), at: new Date().toISOString(), mode, size, status: "검사 대기", data });
  if (!store.set("subs-" + KEY, all.slice(-3))) store.set("subs-" + KEY, all.slice(-3).map(s => ({ ...s, data: undefined })));
  record("sub");
  setResult(h("div", { class: "block" }, h("p", { class: "verdict sent" }, "제출했어요"), h("p", { class: "summary" }, "선생님이 검사한 뒤 틀린 곳과 힌트를 알려 드려요. 그동안 아래 풀이 단계를 봐도 좋아요.")));
  status.textContent = ""; renderSubs();
}
function renderSubs() {
  const box = $("#subs"); if (!box) return;
  const all = store.get("subs-" + KEY, []); box.innerHTML = "";
  if (!all.length) return;
  const ul = h("ul", { class: "sub-list" });
  all.slice().reverse().forEach(s => { const d = new Date(s.at); ul.append(h("li", {}, h("span", {}, `${d.getMonth() + 1}월 ${d.getDate()}일 ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")} · ${s.mode === "pen" ? "손풀이" : "사진"} · ${fmt(s.size)}`), h("span", { class: "badge" }, s.status))); });
  box.append(h("div", { class: "block" }, h("div", { class: "label" }, "제출한 풀이"), ul));
}
// 손글씨 다듬기 (AI 없음): 떨림을 펴고(이동 평균), 거의 곧은 획은 반듯한 선으로, 거의 가로·세로면 수평·수직으로.
// 점 하나·짧은 획(점, 짧은 꺾임)은 그대로 두어 글자 모양이 바뀌지 않게
function tidyStroke(pts) {
  if (pts.length < 3) return pts;
  const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1], L = Math.hypot(bx - ax, by - ay);
  let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const avgP = pts.reduce((t, p) => t + p[2], 0) / pts.length;
  // 1) 거의 곧은 선: 처음~끝 직선에서 가장 먼 점이 길이의 10%(최소 3.2px) 안쪽이고, 획 길이가 직선 길이의 1.3배 이하
  if (L > 14) {
    let dmax = 0; for (const [x, y] of pts) dmax = Math.max(dmax, Math.abs((by - ay) * x - (bx - ax) * y + bx * ay - by * ax) / L);
    if (dmax < Math.max(3.2, L * 0.1) && len < L * 1.3) {
      const ang = Math.atan2(by - ay, bx - ax) * 180 / Math.PI, a = ((ang % 180) + 180) % 180;
      let p0 = [ax, ay], p1 = [bx, by];
      if (a < 8 || a > 172) { const y = (ay + by) / 2; p0 = [ax, y]; p1 = [bx, y]; }            // 가로선 (=, 분수 막대, −)
      else if (Math.abs(a - 90) < 8) { const x = (ax + bx) / 2; p0 = [x, ay]; p1 = [x, by]; }    // 세로선
      const n = Math.max(2, Math.round(L / 6)), out = [];
      for (let i = 0; i <= n; i++) out.push([+(p0[0] + (p1[0] - p0[0]) * i / n).toFixed(1), +(p0[1] + (p1[1] - p0[1]) * i / n).toFixed(1), avgP]);
      return out;
    }
  }
  if (len < 10) return pts;
  // 2) 떨림 펴기: 끝점은 그대로 두고 가운데 점들만 이웃과 평균 (세 번)
  let q = pts.map(p => p.slice());
  for (let k = 0; k < 3; k++) {
    const r = q.map(p => p.slice());
    for (let i = 1; i < q.length - 1; i++) { r[i][0] = (q[i - 1][0] + 2 * q[i][0] + q[i + 1][0]) / 4; r[i][1] = (q[i - 1][1] + 2 * q[i][1] + q[i + 1][1]) / 4; }
    q = r;
  }
  return q.map(p => [+p[0].toFixed(1), +p[1].toFixed(1), (p[2] + avgP) / 2]);   // 굵기도 고르게
}
let pad = null;
// ---------- 풀이 노트 (직접 풀기 > 풀이 쓰기): 태블릿 필기 앱처럼 ----------
// 도구: 펜(볼펜·만년필·연필) · 형광펜 · 지우개 · 올가미(둘러서 선택 → 옮기기·크기·복사·삭제), 되돌리기·다시 실행, 붙여넣기.
// 문제 보기 팝업의 '자유선택'으로 오린 문제 조각도 여기 붙여넣음 (PADCLIP).
let PADCLIP = null;   // 복사한 것 {strokes, objs, box, from} — 다른 문제로 가도 유지(페이지를 새로 열기 전까지)
const PEN_TYPES = [["ball", "볼펜"], ["fountain", "만년필"], ["pencil", "연필"]];
const PEN_COLORS = ["k", "r", "b", "g", "o", "p"], HL_COLORS = ["y", "g2", "pk", "b2"];
const COLOR_FIX = { g: "#1f9d55", o: "#e8821e", p: "#8a4fd8", y: "#ffd60a", g2: "#5ee08a", pk: "#ff7ab8", b2: "#62c3ff" };
const COLOR_NAME = { k: "검정", r: "빨강", b: "파랑", g: "초록", o: "주황", p: "보라", y: "노랑", g2: "연두", pk: "분홍", b2: "하늘" };
const PEN_SIZES = [["s", "가늘게", 0.6], ["m", "보통", 1], ["l", "굵게", 1.7]];
const PEN_W = { ball: p => 1.3 + p * 2.4, fountain: p => 0.8 + p * 3.8, pencil: p => 1 + p * 1.3 };
let objSeq = 0;
function setupPad(pane) {
  const tool = (t, ico, label) => `<button class="tool" type="button" data-tool="${t}" aria-pressed="false"><span class="ico" aria-hidden="true">${ico}</span><span>${label}</span></button>`;
  pane.innerHTML = `<div class="pen-tools">
      <div class="pt-row">
        <div class="pt-group" role="group" aria-label="도구">${tool("pen", "✏️", "펜")}${tool("hl", "🖍️", "형광펜")}${tool("eraser", "🧽", "지우개")}${tool("lasso", "➰", "올가미")}</div>
        <div class="pt-group"><button class="tool icon" type="button" data-undo aria-label="되돌리기" title="되돌리기">↶</button><button class="tool icon" type="button" data-redo aria-label="다시 실행" title="다시 실행">↷</button></div>
      </div>
      <div class="pt-row pt-opts" data-opts></div></div>
      <div class="pt-row pt-misc">
        <button class="btn small" type="button" data-paste disabled>📋 붙여넣기</button>
        <button class="btn small" type="button" data-clear>모두 지우기</button>
        <button class="btn small neat-btn" type="button" data-neat aria-pressed="true" title="쓰다가 잠깐 멈추면 떨린 선을 매끄럽게, 거의 곧은 선은 반듯하게 다듬어요">✨ 글씨 다듬기</button>
      </div>
    <div class="pad-wrap notebook"><div class="pad-objs"></div><canvas class="pad" aria-label="풀이를 쓰는 칸"></canvas><canvas class="pad-top" aria-hidden="true"></canvas><div class="sel-menu" hidden></div><p class="pad-empty">여기에 펜이나 손가락으로 풀이를 써 주세요</p></div>
    <div class="ask-row pad-grow"><button class="btn small" type="button" data-grow>⬇ 풀이칸 넓히기</button><p class="note" data-info aria-live="polite"></p></div>
    <div class="pen-ans"><div class="label">정답 적기</div><div data-ans></div></div>
    <div data-res aria-live="polite"></div>`;
  const wrap = $(".pad-wrap", pane), cv = $("canvas.pad", wrap), ctx = cv.getContext("2d"), top = $("canvas.pad-top", wrap), tctx = top.getContext("2d");
  const objLayer = $(".pad-objs", wrap), menu = $(".sel-menu", wrap), empty = $(".pad-empty", wrap), info = $("[data-info]", pane), opts = $("[data-opts]", pane), pasteBtn = $("[data-paste]", pane);
  const VAR = { k: "--ink", r: "--red", b: "--blue" }, FALLBACK = { k: "#1c2540", r: "#cf3f37", b: "#2860c4", ...COLOR_FIX };
  let strokes = [], objs = [];
  const undo = [], redo = [];
  let cur = null, penSeen = false, dpr = 1, palette = { ...FALLBACK }, sel = null, infoTimer = 0;
  const ST = Object.assign({ type: "ball", pc: "k", hc: "y", ps: "m", hs: "m" }, store.get("pen", {}));
  ST.tool = "pen";
  const saveST = () => { const { tool, ...rest } = ST; store.set("pen", rest); };
  const sizeOf = k => (PEN_SIZES.find(s => s[0] === k) || PEN_SIZES[1])[2];
  const readPalette = () => { const cs = getComputedStyle(document.documentElement); for (const k in VAR) palette[k] = cs.getPropertyValue(VAR[k]).trim() || FALLBACK[k]; };
  const say = t => { info.textContent = t; clearTimeout(infoTimer); infoTimer = setTimeout(updateInfo, 2200); };
  // ----- 그리기 -----
  const strokeW = s => { const t = s.t || "ball", w = s.w || 1; if (t === "hl") return 14 * w; const p = s.pts.reduce((a, q) => a + q[2], 0) / s.pts.length; return (PEN_W[t] || PEN_W.ball)(p) * w; };
  function drawStroke(c, s, map) {
    const p = s.pts, col = map[s.c] || FALLBACK[s.c] || "#000", t = s.t || "ball", w = s.w || 1;
    c.save(); c.lineCap = "round"; c.lineJoin = "round"; c.strokeStyle = col; c.fillStyle = col;
    if (t === "hl" || t === "pencil") {   // 반투명 펜은 한 번에 그려야 겹친 곳이 진해지지 않음
      c.globalAlpha = t === "hl" ? 0.38 : 0.8; const lw = strokeW(s);
      if (p.length === 1) { c.beginPath(); c.arc(p[0][0], p[0][1], lw / 2, 0, 7); c.fill(); }
      else { c.lineWidth = lw; c.beginPath(); c.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) c.lineTo(p[i][0], p[i][1]); c.stroke(); }
      c.restore(); return;
    }
    const f = PEN_W[t] || PEN_W.ball;
    if (p.length === 1) { c.beginPath(); c.arc(p[0][0], p[0][1], f(p[0][2]) * w / 2, 0, 7); c.fill(); c.restore(); return; }
    let prev = 1;
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i]; let lw = f((a[2] + b[2]) / 2) * w;
      if (t === "fountain") { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(0.45, Math.min(1.35, 1.35 - d / 14)); prev = prev * 0.6 + k * 0.4; lw *= prev; }   // 빨리 그으면 가늘게
      c.lineWidth = lw; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
    }
    c.restore();
  }
  const hidden = () => (cur && cur.hide) || null;
  function redraw() {
    readPalette(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    const hide = hidden();
    strokes.forEach(s => { if (s.t === "hl" && !(hide && hide.has(s))) drawStroke(ctx, s, palette); });   // 형광펜은 글씨 밑에
    strokes.forEach(s => { if (s.t !== "hl" && !(hide && hide.has(s))) drawStroke(ctx, s, palette); });
    updateInfo();
  }
  const clearTop = () => { tctx.setTransform(dpr, 0, 0, dpr, 0, 0); tctx.clearRect(0, 0, top.width, top.height); };
  function resize() {
    const r = cv.getBoundingClientRect(); if (!r.width) return; dpr = window.devicePixelRatio || 1;
    [cv, top].forEach(c => { c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr); });
    redraw(); drawSel();
  }
  new ResizeObserver(resize).observe(wrap);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", redraw);
  function updateInfo() { empty.hidden = strokes.length > 0 || objs.length > 0; info.textContent = strokes.length || objs.length ? `획 ${strokes.length}개${objs.length ? ` · 붙인 문제 ${objs.length}개` : ""}` : ""; }
  // ----- 붙인 문제 조각 (DOM, 글씨 아래 층) -----
  const elOf = new Map();
  function renderObjs(list = objs) {
    const keep = new Set();
    list.forEach(o => {
      keep.add(o.id); let el = elOf.get(o.id);
      if (!el) {
        el = h("div", { class: "pad-obj", "aria-hidden": "true" }); const inner = h("div", { class: "card pad-clip", html: o.html });
        inner.style.width = o.w + "px"; el.append(inner); el.style.clipPath = `polygon(${o.poly.map(([x, y]) => `${x}px ${y}px`).join(",")})`;
        elOf.set(o.id, el); objLayer.append(el);
      }
      el.style.transform = `translate(${o.x}px,${o.y}px) scale(${o.s})`;
    });
    for (const [id, el] of elOf) if (!keep.has(id)) { el.remove(); elOf.delete(id); }
  }
  const objBox = o => ({ x: o.x + o.bx * o.s, y: o.y + o.by * o.s, w: o.bw * o.s, h: o.bh * o.s });
  // ----- 되돌리기 / 다시 실행: 바꾸기 직전 상태를 통째로 저장 (획·조각은 바꿀 때 새로 만들어서 공유해도 안전) -----
  const snapState = () => ({ s: strokes.slice(), o: objs.slice() });
  const commit = () => { undo.push(snapState()); if (undo.length > 100) undo.shift(); redo.length = 0; };
  const restore = st => { strokes = st.s.slice(); objs = st.o.slice(); clearSel(); renderObjs(); redraw(); };
  $("[data-undo]", pane).addEventListener("click", () => { const a = undo.pop(); if (!a) return; redo.push(snapState()); restore(a); });
  $("[data-redo]", pane).addEventListener("click", () => { const a = redo.pop(); if (!a) return; undo.push(snapState()); restore(a); });
  $("[data-clear]", pane).addEventListener("click", () => { if (!strokes.length && !objs.length) return; commit(); strokes = []; objs = []; clearSel(); renderObjs(); redraw(); say("모두 지웠어요. 되돌리기(↶)로 살릴 수 있어요."); });
  // ----- 도구 막대 -----
  const tools = pane.querySelectorAll("[data-tool]");
  function setTool(t) {
    if (ST.tool === "lasso" && t !== "lasso") clearSel();
    ST.tool = t; tools.forEach(b => b.setAttribute("aria-pressed", b.dataset.tool === t));
    wrap.dataset.tool = t; renderOpts();
  }
  tools.forEach(b => b.addEventListener("click", () => setTool(b.dataset.tool)));
  function renderOpts() {
    opts.innerHTML = "";
    const t = ST.tool;
    if (t === "eraser") { opts.append(h("p", { class: "pt-hint" }, "지우고 싶은 글씨를 문지르면 그 획이 지워져요.")); return; }
    if (t === "lasso") { opts.append(h("p", { class: "pt-hint" }, "글씨를 둘러 그리고 끝을 시작점까지 이어 닫으면 선택돼요. 선택한 것은 끌어서 옮기고, 모서리 ● 를 끌면 크기가 바뀌어요.")); return; }
    const hl = t === "hl", ck = hl ? "hc" : "pc", sk = hl ? "hs" : "ps";
    if (!hl) {
      const g = h("div", { class: "pt-group pt-types", role: "group", "aria-label": "펜 종류" });
      PEN_TYPES.forEach(([k, label]) => g.append(h("button", { type: "button", class: "chip pt-type", "aria-pressed": ST.type === k ? "true" : "false", onclick: () => { ST.type = k; saveST(); renderOpts(); } }, label)));
      opts.append(g);
    }
    const cg = h("div", { class: "pt-group", role: "group", "aria-label": "색" });
    (hl ? HL_COLORS : PEN_COLORS).forEach(k => {
      const b = h("button", { type: "button", class: "swatch" + (hl ? " hl" : ""), "aria-label": `${COLOR_NAME[k]}${hl ? " 형광펜" : " 펜"}`, title: COLOR_NAME[k], "aria-pressed": ST[ck] === k ? "true" : "false", onclick: () => { ST[ck] = k; saveST(); renderOpts(); } });
      b.style.background = VAR[k] ? `var(${VAR[k]})` : COLOR_FIX[k]; cg.append(b);
    });
    opts.append(cg);
    const sg = h("div", { class: "pt-group", role: "group", "aria-label": "굵기" });
    PEN_SIZES.forEach(([k, label, m]) => {
      const dot = h("span", { class: "dot" }); const d = hl ? 6 + m * 8 : 2 + m * 6; dot.style.width = dot.style.height = d + "px";
      sg.append(h("button", { type: "button", class: "size", "aria-label": label, title: label, "aria-pressed": ST[sk] === k ? "true" : "false", onclick: () => { ST[sk] = k; saveST(); renderOpts(); } }, dot));
    });
    opts.append(sg);
  }
  // ----- 좌표 -----
  const r1 = n => Math.round(n * 10) / 10;
  const pos = e => { const r = cv.getBoundingClientRect(); return [r1(e.clientX - r.left), r1(e.clientY - r.top), e.pointerType === "pen" ? r1(e.pressure || 0.5) : 0.5]; };
  const inPoly = (x, y, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  // ----- 지우개 -----
  function eraseAt(pt) {
    let n = 0;
    for (let i = strokes.length - 1; i >= 0; i--) { const s = strokes[i], rr = 10 + strokeW(s) / 2; if (s.pts.some(q => Math.hypot(q[0] - pt[0], q[1] - pt[1]) < rr)) { strokes.splice(i, 1); n++; } }
    if (n) { cur.changed = true; redraw(); }
  }
  // ----- 올가미 선택 -----
  function selBox() {
    if (!sel) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    sel.s.forEach(s => { const m = strokeW(s) / 2; s.pts.forEach(p => { x0 = Math.min(x0, p[0] - m); y0 = Math.min(y0, p[1] - m); x1 = Math.max(x1, p[0] + m); y1 = Math.max(y1, p[1] + m); }); });
    sel.o.forEach(o => { const b = objBox(o); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); });
    return { x: x0 - 6, y: y0 - 6, w: x1 - x0 + 12, h: y1 - y0 + 12 };
  }
  function clearSel() { sel = null; menu.hidden = true; clearTop(); }
  // 선택 모양 = 그린 올가미 모양 그대로 (톡 눌러 고르거나 붙여넣은 것은 둘레 사각형)
  function setSel(ss, oo, poly) { sel = ss.length || oo.length ? { s: new Set(ss), o: new Set(oo), poly: poly || null } : null; drawSel(); }
  const rectPoly = b => [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]];
  const shapeOf = () => sel ? (sel.poly || rectPoly(selBox())) : null;
  const polyBox = p => { const xs = p.map(q => q[0]), ys = p.map(q => q[1]), x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; };
  function drawSel(shape) {
    clearTop(); if (!sel) { menu.hidden = true; return; }
    const p = shape || shapeOf(), b = polyBox(p);
    tctx.save(); tctx.strokeStyle = "#3b82f6"; tctx.lineWidth = 1.5; tctx.setLineDash([6, 4]);
    tctx.beginPath(); tctx.moveTo(p[0][0], p[0][1]); p.forEach(q => tctx.lineTo(q[0], q[1])); tctx.closePath();
    tctx.fillStyle = "rgba(59,130,246,.08)"; tctx.fill(); tctx.stroke(); tctx.setLineDash([]);
    tctx.fillStyle = "#fff"; tctx.beginPath(); tctx.arc(b.x + b.w, b.y + b.h, 9, 0, 7); tctx.fill(); tctx.lineWidth = 2.5; tctx.stroke();
    tctx.fillStyle = "#3b82f6"; tctx.beginPath(); tctx.arc(b.x + b.w, b.y + b.h, 4.5, 0, 7); tctx.fill(); tctx.restore();
    if (shape) { menu.hidden = true; return; }   // 끄는 동안은 메뉴 숨김
    placeMenu(b);
  }
  function placeMenu(b) {
    menu.hidden = false;
    const W = wrap.clientWidth, mw = menu.offsetWidth, mh = menu.offsetHeight;
    let x = Math.max(4, Math.min(b.x + b.w / 2 - mw / 2, W - mw - 4)), y = b.y - mh - 10;
    if (y < 4) y = Math.min(b.y + b.h + 14, wrap.clientHeight - mh - 4);
    menu.style.transform = `translate(${x}px,${y}px)`;
  }
  // 선택한 것 바꾸기: 점 p → a + (p − a)·k + d (획 굵기·조각 크기도 k배)
  function xform(k, ax, ay, dx, dy) {
    const fx = x => r1(ax + (x - ax) * k + dx), fy = y => r1(ay + (y - ay) * k + dy);
    const mapS = s => ({ ...s, pts: s.pts.map(p => [fx(p[0]), fy(p[1]), p[2]]), raw: s.raw && s.raw.map(p => [fx(p[0]), fy(p[1]), p[2]]), w: (s.w || 1) * k });
    const mapO = o => ({ ...o, x: ax + (o.x - ax) * k + dx, y: ay + (o.y - ay) * k + dy, s: o.s * k });
    return { mapS, mapO };
  }
  function applySel(k, ax, ay, dx, dy) {
    const { mapS, mapO } = xform(k, ax, ay, dx, dy), ns = [], no = [];
    strokes = strokes.map(s => { if (!sel.s.has(s)) return s; const n = mapS(s); ns.push(n); return n; });
    objs = objs.map(o => { if (!sel.o.has(o)) return o; const n = mapO(o); no.push(n); return n; });
    const poly = sel.poly && sel.poly.map(([x, y]) => [ax + (x - ax) * k + dx, ay + (y - ay) * k + dy]);
    sel = { s: new Set(ns), o: new Set(no), poly }; renderObjs(); redraw(); growTo(polyBox(shapeOf())); drawSel();
  }
  function previewSel(k, ax, ay, dx, dy) {
    const { mapS, mapO } = xform(k, ax, ay, dx, dy);
    clearTop(); readPalette();
    const ts = [...sel.s].map(mapS);
    ts.filter(s => s.t === "hl").forEach(s => drawStroke(tctx, s, palette)); ts.filter(s => s.t !== "hl").forEach(s => drawStroke(tctx, s, palette));
    renderObjs(objs.map(o => sel.o.has(o) ? mapO(o) : o));
    drawSel(cur.poly0.map(([x, y]) => [ax + (x - ax) * k + dx, ay + (y - ay) * k + dy]));
    // drawSel 이 지우므로 획을 한 번 더 (상자 위에)
    ts.filter(s => s.t === "hl").forEach(s => drawStroke(tctx, s, palette)); ts.filter(s => s.t !== "hl").forEach(s => drawStroke(tctx, s, palette));
  }
  const lassoClosed = p => p.length >= 8 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) <= 26;
  function lassoPick(path) {
    let len = 0; for (let i = 1; i < path.length; i++) len += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
    if (len >= 12 && !lassoClosed(path)) { setSel([], []); say("선택하려면 끝을 시작점(동그라미)까지 이어서 닫아 주세요."); return; }
    if (len < 12) {   // 톡 누르기: 그 자리의 획이나 붙인 조각 하나
      const [x, y] = path[0];
      for (let i = strokes.length - 1; i >= 0; i--) { const s = strokes[i], rr = 10 + strokeW(s) / 2; if (s.pts.some(q => Math.hypot(q[0] - x, q[1] - y) < rr)) return setSel([s], []); }
      for (let i = objs.length - 1; i >= 0; i--) { const b = objBox(objs[i]); if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return setSel([], [objs[i]]); }
      return setSel([], []);
    }
    const ss = strokes.filter(s => { const inn = s.pts.filter(p => inPoly(p[0], p[1], path)).length; return inn >= Math.max(1, s.pts.length * 0.5); });
    const oo = objs.filter(o => { const b = objBox(o); return inPoly(b.x + b.w / 2, b.y + b.h / 2, path); });
    setSel(ss, oo, ss.length || oo.length ? path.map(q => [q[0], q[1]]) : null);
  }
  // 선택 메뉴
  const mbtn = (label, fn, aria) => h("button", { type: "button", class: "btn small", "aria-label": aria || label, onclick: e => { e.stopPropagation(); fn(); } }, label);
  const scaleBy = k => { if (!sel) return; const b = polyBox(shapeOf()); commit(); applySel(k, b.x + b.w / 2, b.y + b.h / 2, 0, 0); };
  function copySel(cut) {
    if (!sel) return;
    const b = selBox();
    PADCLIP = { strokes: [...sel.s].map(s => ({ ...s })), objs: [...sel.o].map(o => ({ ...o })), box: b, poly: sel.poly, from: "pad" };
    syncPaste();
    if (cut) { commit(); strokes = strokes.filter(s => !sel.s.has(s)); objs = objs.filter(o => !sel.o.has(o)); clearSel(); renderObjs(); redraw(); say("잘라 냈어요. '📋 붙여넣기'로 붙일 수 있어요."); }
    else say("복사했어요. '📋 붙여넣기'를 누르면 붙어요.");
  }
  menu.append(
    mbtn("복사", () => copySel(false)), mbtn("잘라내기", () => copySel(true)),
    mbtn("삭제", () => { commit(); strokes = strokes.filter(s => !sel.s.has(s)); objs = objs.filter(o => !sel.o.has(o)); clearSel(); renderObjs(); redraw(); }),
    mbtn("−", () => scaleBy(1 / 1.2), "작게"), mbtn("+", () => scaleBy(1.2), "크게"),
    mbtn("✕", () => clearSel(), "선택 해제"));
  menu.addEventListener("pointerdown", e => e.stopPropagation());
  // ----- 붙여넣기 -----
  function syncPaste() { pasteBtn.disabled = !PADCLIP; pasteBtn.textContent = PADCLIP && PADCLIP.from === "peek" ? "📋 문제 붙여넣기" : "📋 붙여넣기"; }
  function growTo(b) { if (b && b.y + b.h + 40 > wrap.offsetHeight) { wrap.style.height = Math.min(Math.ceil(b.y + b.h + 60), 6000) + "px"; setTimeout(resize, 280); } }
  function paste() {
    if (!PADCLIP) return;
    const C = PADCLIP, b = C.box, W = wrap.clientWidth, r = wrap.getBoundingClientRect();
    const visTop = Math.max(0, -r.top + $(".pen-tools", pane).offsetHeight + 4), visBot = Math.min(r.height, innerHeight - r.top);   // 70: 위쪽 도구 막대
    let k = 1, tx, ty;
    if (C.from === "peek") { k = Math.min(1, (W - 36) / b.w); tx = Math.max(16, Math.min(60, W - b.w * k - 18)); ty = visTop + 12; }
    else {
      tx = Math.max(4, Math.min(b.x + 24, W - b.w - 4));
      ty = b.y >= visTop && b.y + b.h <= visBot ? b.y + 24 : visTop + 12;
    }
    commit();
    const { mapS, mapO } = xform(k, b.x, b.y, tx - b.x, ty - b.y);
    const ns = C.strokes.map(mapS), no = C.objs.map(o => ({ ...mapO(o), id: "o" + (++objSeq) }));
    strokes.push(...ns); objs.push(...no);
    const np = C.poly && C.poly.map(([x, y]) => [b.x + (x - b.x) * k + tx - b.x, b.y + (y - b.y) * k + ty - b.y]);   // 붙인 것도 원래 둘러 그린 모양으로 선택
    setTool("lasso"); renderObjs(); redraw(); setSel(ns, no, np); growTo(polyBox(shapeOf()));
    say("붙였어요. 끌어서 옮기고, 모서리 ● 로 크기를 바꿔요.");
  }
  pasteBtn.addEventListener("click", paste);
  syncPaste();
  // ----- 펜 입력 -----
  cv.addEventListener("pointerdown", e => {
    if (e.pointerType === "pen") penSeen = true;
    if (e.pointerType === "touch" && penSeen) return; // 펜을 쓰는 중이면 손바닥 터치 무시
    if (e.button > 0 || cur) return;
    e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    const pt = pos(e), t = ST.tool;
    clearTimeout(neatTimer);
    if (t === "eraser") { commit(); cur = { id: e.pointerId, kind: "erase", changed: false }; eraseAt(pt); return; }
    if (t === "lasso") {
      const shp = shapeOf(), b = shp && polyBox(shp);
      if (b && Math.hypot(pt[0] - (b.x + b.w), pt[1] - (b.y + b.h)) < 24) { cur = { id: e.pointerId, kind: "scale", p0: pt, box0: b, poly0: shp, hide: new Set(sel.s) }; redraw(); previewSel(1, b.x, b.y, 0, 0); return; }
      if (b && inPoly(pt[0], pt[1], shp)) { cur = { id: e.pointerId, kind: "move", p0: pt, box0: b, poly0: shp, hide: new Set(sel.s) }; redraw(); previewSel(1, b.x, b.y, 0, 0); return; }
      clearSel(); cur = { id: e.pointerId, kind: "lasso", path: [pt] }; return;
    }
    const hl = t === "hl";
    cur = { id: e.pointerId, kind: "draw", s: { c: hl ? ST.hc : ST.pc, t: hl ? "hl" : ST.type, w: sizeOf(hl ? ST.hs : ST.ps), pts: [pt] } };
    clearTop(); readPalette(); drawStroke(tctx, cur.s, palette); empty.hidden = true;
  });
  cv.addEventListener("pointermove", e => {
    if (!cur || e.pointerId !== cur.id) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    const list = evs.length ? evs : [e];
    if (cur.kind === "erase") { list.forEach(ev => eraseAt(pos(ev))); return; }
    if (cur.kind === "lasso") {
      list.forEach(ev => cur.path.push(pos(ev)));
      // 지나온 선만(채우지 않음) + 시작점 동그라미. 끝이 시작점에 닿으면 초록색
      clearTop(); const p = cur.path, ok = lassoClosed(p); tctx.save(); tctx.strokeStyle = "#3b82f6"; tctx.lineWidth = 1.8; tctx.setLineDash([5, 5]);
      tctx.beginPath(); tctx.moveTo(p[0][0], p[0][1]); p.forEach(q => tctx.lineTo(q[0], q[1])); tctx.stroke(); tctx.setLineDash([]);
      tctx.beginPath(); tctx.arc(p[0][0], p[0][1], ok ? 11 : 7, 0, 7); tctx.fillStyle = ok ? "#22c55e" : "#fff"; tctx.fill(); tctx.lineWidth = 2.5; tctx.strokeStyle = ok ? "#15803d" : "#3b82f6"; tctx.stroke(); tctx.restore();
      return;
    }
    if (cur.kind === "move" || cur.kind === "scale") {
      const pt = pos(list[list.length - 1]), b = cur.box0;
      if (cur.kind === "move") { cur.last = [1, b.x, b.y, pt[0] - cur.p0[0], pt[1] - cur.p0[1]]; }
      else { const k = Math.max(0.2, Math.min(5, Math.max((pt[0] - b.x) / b.w, (pt[1] - b.y) / b.h))); cur.last = [k, b.x, b.y, 0, 0]; }
      previewSel(...cur.last); return;
    }
    let changed = false;
    for (const ev of list) { const pt = pos(ev), last = cur.s.pts[cur.s.pts.length - 1]; if (Math.hypot(pt[0] - last[0], pt[1] - last[1]) < 1) continue; cur.s.pts.push(pt); changed = true; }
    if (changed) { clearTop(); drawStroke(tctx, cur.s, palette); }
  });
  // ✨ 글씨 다듬기 (AI 없이): 쓰다가 0.6초 멈추면 새로 쓴 획들을 다듬음. 끄면 원래 획으로 되돌림
  let neat = store.get("neat", true), neatTimer = 0;
  const neatBtn = $("[data-neat]", pane);
  const syncNeat = () => { neatBtn.setAttribute("aria-pressed", neat); neatBtn.textContent = neat ? "✨ 다듬기 켜짐" : "✨ 다듬기 꺼짐"; };
  const tidyAll = () => { let ch = false; strokes.forEach(s => { if (!s.raw && !s.moved) { s.raw = s.pts; s.pts = tidyStroke(s.pts); ch = true; } }); if (ch) { redraw(); if (sel) drawSel(); } };
  neatBtn.addEventListener("click", () => {
    neat = !neat; store.set("neat", neat); syncNeat();
    if (neat) tidyAll(); else { strokes.forEach(s => { if (s.raw) { s.pts = s.raw; delete s.raw; } }); redraw(); if (sel) drawSel(); }
  });
  syncNeat();
  const end = e => {
    if (!cur || e.pointerId !== cur.id) return;
    const c = cur; cur = null;
    if (c.kind === "erase") { if (!c.changed) undo.pop(); updateInfo(); return; }
    if (c.kind === "lasso") { clearTop(); lassoPick(c.path); return; }
    if (c.kind === "move" || c.kind === "scale") {
      const L = c.last;
      if (!L || (L[0] === 1 && Math.hypot(L[3], L[4]) < 2)) { renderObjs(); redraw(); drawSel(); return; }   // 안 움직임
      commit(); applySel(...L); return;
    }
    commit(); strokes.push(c.s); clearTop();
    if (c.s.t === "hl") redraw(); else { readPalette(); drawStroke(ctx, c.s, palette); updateInfo(); }
    if (neat) neatTimer = setTimeout(() => { if (!cur) tidyAll(); }, 600);
  };
  cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);
  setTool("pen");
  // 풀이가 길면 칸을 아래로 넓힘 (쓴 획은 그대로)
  $("[data-grow]", pane).addEventListener("click", () => {
    wrap.style.height = Math.min(wrap.offsetHeight + 320, 6000) + "px";
    setTimeout(() => { resize(); wrap.scrollIntoView({ behavior: RM ? "auto" : "smooth", block: "end" }); }, 300);   // 넓어진 만큼 그리는 판도 바로 맞춤
  });
  // 틀린 풀이 확인용 사진: 흰 바탕에 획만, 글씨가 있는 곳만 잘라서 2배 크기로
  function snapshot() {
    if (!strokes.length) return null;
    const pts = strokes.flatMap(s => s.pts), pad = 24, sc = 2;
    const x0 = Math.max(0, Math.min(...pts.map(p => p[0])) - pad), y0 = Math.max(0, Math.min(...pts.map(p => p[1])) - pad);
    const x1 = Math.max(...pts.map(p => p[0])) + pad, y1 = Math.max(...pts.map(p => p[1])) + pad;
    const c = document.createElement("canvas"); c.width = Math.round((x1 - x0) * sc); c.height = Math.round((y1 - y0) * sc);
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    g.setTransform(sc, 0, 0, sc, -x0 * sc, -y0 * sc);
    strokes.filter(s => s.t === "hl").forEach(s => drawStroke(g, s, FALLBACK)); strokes.filter(s => s.t !== "hl").forEach(s => drawStroke(g, s, FALLBACK));
    return { url: c.toDataURL("image/png") };
  }
  // 풀이 아래 정답 칸 → 틀렸을 때만 '틀린 풀이 확인하기'(실험판 AI)가 나옴
  const chk = checkBox(pane, async () => snapshot(), { gated: true });
  buildAnswer($("[data-ans]", pane), { result: $("[data-res]", pane), compact: true, onResult: ok => chk.open(!ok) });
  return { resize, paste, syncPaste, show() { pane.scrollIntoView({ behavior: "auto", block: "start" }); } };
}
// ---------- 틀린 풀이 확인 (실험판: Sonnet 이 손풀이 사진에서 틀린 곳을 찾아 빨갛게 표시) ----------
function checkBox(pane, getShot, opt = {}) {
  const btn = h("button", { type: "button", class: "btn chk-btn" }, opt.gated ? "🔍 틀린 풀이 확인하기" : "🔍 틀린 풀이 확인");
  const status = h("p", { class: "status", "aria-live": "polite" }), res = h("div", { class: "chk-res", "aria-live": "polite" });
  const wrap = h("div", { class: "chk", hidden: "" }, h("div", { class: "ask-row" }, btn), status, res);
  pane.append(wrap);
  let ai = false, gate = !opt.gated;
  const sync = () => { wrap.hidden = !(ai && gate); };
  AIREADY.then(ok => { ai = ok; sync(); });   // AI 서버(실험판)에서만 보임
  if (opt.gated) wrap.prepend(h("p", { class: "note" }, "답이 틀렸어요. AI가 내 풀이에서 틀린 곳을 찾아 표시해 줘요."));
  btn.addEventListener("click", async () => {
    let shot = null; try { shot = await getShot(); } catch (e) {}
    if (!shot) { status.textContent = "먼저 풀이를 써 주세요."; return; }
    const day = new Date().toISOString().slice(0, 10), used = store.get("chk-" + KEY, {});
    if ((used[day] || 0) >= CHECK_DAILY) { status.textContent = `이 문제는 오늘 ${CHECK_DAILY}번 확인했어요. 풀이 보기로 단계를 확인하거나 내일 다시 해 봐요.`; return; }
    status.textContent = ""; btn.disabled = true; res.innerHTML = "";
    const wait = waitBar("틀린 곳을 찾는 중이에요… "); res.append(wait.node); scrollTo(res);
    try {
      const image = await gridify(shot.url);
      const r = await fetch("api/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: KEY, image }) });
      const j = await r.json().catch(() => ({}));
      await wait.done(r.ok && !!j.verdict);
      if (!r.ok || !j.verdict) { res.append(h("p", { class: "status" }, j.error || "확인하지 못했어요. 다시 눌러 주세요.")); return; }
      state.checks = [...(state.checks || []), { at: new Date().toISOString(), verdict: j.verdict, n: (j.errors || []).length, secs: j.secs }];
      if (!j.cached) store.set("chk-" + KEY, { [day]: (used[day] || 0) + 1 });   // 오늘 날짜만 남김
      showCheck(res, shot.url, j);
    } catch (e) {
      await wait.done(false);
      res.append(h("p", { class: "status" }, "AI 서버에 연결하지 못했어요. server.py 창이 켜져 있는지 확인해 주세요."));
    } finally { btn.disabled = false; }
  });
  // gated: 정답을 틀렸을 때만 열림. 다시 맞히면 닫고 결과도 지움
  return { open(v) { gate = !opt.gated || v; if (!gate) { res.innerHTML = ""; status.textContent = ""; } sync(); } };
}
// 비용 절약: 사진 토큰은 넓이에 비례 → 긴 변 1100px 로 줄여 보냄 (글씨는 충분히 읽힘)
const CHECK_MAX = 1100, CHECK_DAILY = 10;   // 문제당 하루 확인 횟수 (같은 사진 다시 누르기는 서버가 저장해 둔 결과라 세지 않음)
// AI 에게 보낼 사진: 위치를 말하기 쉽게 연한 눈금(0~100)을 그려 넣음 (화면에는 원래 사진만 보여 줌)
function gridify(url) {
  return new Promise((ok, no) => {
    const im = new Image();
    im.onload = () => {
      const k = Math.min(1, CHECK_MAX / Math.max(im.width, im.height)), w = Math.round(im.width * k), hh = Math.round(im.height * k);
      const c = document.createElement("canvas"); c.width = w; c.height = hh;
      const g = c.getContext("2d"); g.drawImage(im, 0, 0, w, hh);
      g.strokeStyle = "rgba(0,120,255,.28)"; g.lineWidth = 1; g.fillStyle = "rgba(0,110,255,.75)";
      g.font = `${Math.max(11, Math.round(Math.min(w, hh) / 45))}px sans-serif`;
      for (let t = 10; t < 100; t += 10) {
        const x = w * t / 100, y = hh * t / 100;
        g.beginPath(); g.moveTo(x, 0); g.lineTo(x, hh); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
        g.fillText(String(t), x + 2, 12); g.fillText(String(t), 2, y - 2);
      }
      ok(c.toDataURL("image/jpeg", 0.85));
    };
    im.onerror = no; im.src = url;
  });
}
// 결과: 사진 위에 틀린 곳을 반투명 빨간 네모로, 누르면 작은 팝업에 맞는 풀이
function showCheck(res, url, j) {
  const errs = j.errors || [];
  const head = { "정답": "틀린 곳이 없어요!", "부분": "거의 맞았어요. 고칠 곳을 확인해 보세요.", "오답": `틀린 곳 ${errs.length}군데를 찾았어요`, "판단불가": "글씨를 읽기 어려워요. 더 크게, 밝게 다시 찍어 주세요." }[j.verdict] || "";
  res.append(h("p", { class: "verdict " + (j.verdict === "정답" ? "correct" : j.verdict === "판단불가" ? "sent" : "wrong") }, head));
  if (j.summary) res.append(h("p", { class: "summary" }, j.summary));
  const stage = h("div", { class: "chk-stage" }, h("img", { src: url, alt: "내 풀이" }));
  res.append(stage);
  const list = h("ol", { class: "chk-list" }), pops = [];
  const open = k => pops.forEach((p, i) => {
    const on = i === k && p.pop.hidden;
    p.pop.hidden = !on; p.box && p.box.classList.toggle("on", on);
    if (on && !p.played) { p.played = true; play(p.items); }
  });
  errs.forEach((e, k) => {
    const pop = h("div", { class: "chk-pop", role: "dialog", "aria-label": `${k + 1}번 맞는 풀이`, hidden: "" },
      h("div", { class: "label" }, `${k + 1} · 맞는 풀이`), h("p", { class: "chk-what" }, handText(e.what)));
    const items = writeLines(linesBox(pop), e.fix && e.fix.length ? e.fix : ["(맞는 풀이를 받지 못했어요)"], `chk${Date.now()}-${k}-`);
    let box = null;
    if (e.box) {
      const [x0, y0, x1, y1] = e.box;
      box = h("button", { type: "button", class: "chk-box", style: `left:${x0}%;top:${y0}%;width:${x1 - x0}%;height:${y1 - y0}%`, "aria-label": `틀린 곳 ${k + 1}: ${e.what}`, onclick: () => open(k) }, h("span", { class: "chk-n" }, String(k + 1)));
      // 네모 아래 → (아래가 좁으면) 네모 위 → (네모가 사진 대부분이면) 사진 아래. 가로는 사진 폭에 맞춤 (CSS)
      pop.setAttribute("style", y1 <= 62 ? `top:calc(${y1}% + 6px)` : y0 >= 38 ? `bottom:calc(${100 - y0}% + 6px)` : "top:calc(100% + 6px)");
      stage.append(box, pop);
    } else res.append(pop);   // 위치를 못 받으면 사진 아래에
    pops.push({ pop, box, items, played: false });
    list.append(h("li", {}, h("button", { type: "button", class: "chk-item", onclick: () => open(k) }, handText(e.what))));
  });
  if (errs.length) { res.append(list); open(0); }
  res.append(aiWarn());
}

// ---------- 풀이 단계 ----------
// ---------- 풀이 보기: 단계 진행 막대 + 한 단계씩 ----------
function buildToc(list) {
  if (tkOn() && P.tk.read) list.append(h("button", { type: "button", class: "sp read", role: "listitem", "data-i": "r", "aria-label": "0단계 문제 읽기", onclick: () => { startAt(0); setTimeout(() => { const s = $('.tk-sec[data-sec="read"]'); if (s) scrollTo(s); }, 60); } },
    h("span", { class: "n" }, "0"), h("span", { class: "t" }, "문제 읽기")));
  P.steps.forEach((s, i) => {
    const b = h("button", { type: "button", class: "sp", role: "listitem", "data-i": i, onclick: () => startAt(i), "aria-label": `${i + 1}단계 ${s.t}` },
      h("span", { class: "n" }, `${i + 1}`), h("span", { class: "t" }, handText(s.t)));
    list.append(b);
  });
  updateToc();
}
function updateToc() {
  document.querySelectorAll(".sp").forEach(b => {
    const reading = current === 0 && tkOn() && !!P.tk.read && !(runtime[0] && runtime[0].readDone);
    if (b.dataset.i === "r") { b.classList.toggle("seen", !!state.steps[0].seen); b.classList.toggle("ok", !!(runtime[0] && runtime[0].readDone)); b.classList.toggle("current", reading); b.setAttribute("aria-current", reading ? "step" : "false"); return; }
    const i = +b.dataset.i, S = state.steps[i], cur = i === current && !reading;
    b.classList.toggle("current", cur); b.setAttribute("aria-current", cur ? "step" : "false");
    b.classList.toggle("ok", !!S.understood); b.classList.toggle("seen", !!S.seen);
  });
}
// 단계 i 보이기: 이미 만든 카드는 그대로 다시 보여 주고(도움 받은 내용 유지), 처음이면 새로 씀
// opt.quiet: 처음 열 때(화면을 내리지 않고, 종이 넘김 없이)
function startAt(i, opt = {}) {
  skipAll();
  const fin = arts[P.steps.length], from = current === -1 && fin && !fin.hidden ? P.steps.length : current;
  if (state.startStep === null && !opt.quiet) state.startStep = i + 1;
  const snap = opt.quiet ? null : snapPage();
  arts.forEach(a => { if (a) a.hidden = true; });
  if (arts[i]) { arts[i].hidden = false; current = i; updateToc(); curlAway(snap, i - from); scrollTo($(".stepbar")); renderActions(arts[i], i); return; }
  renderStep(i, opt, i - from, snap);
}
// 웹소설처럼 책장 넘기기: 지금 페이지를 복사해 위에 덮고, 오른쪽 아래 모서리부터 위로 말려 올라가며 새 페이지가 드러남
// (뒤로 갈 때는 왼쪽 아래 모서리부터)
function snapPage() {
  const cur = arts.find(a => a && !a.hidden);
  if (RM || !cur) return null;
  const c = cur.cloneNode(true);
  c.querySelectorAll("[id]").forEach(e => e.removeAttribute("id"));
  c.style.height = cur.offsetHeight + "px";
  return c;
}
function curlAway(snap, dir) {
  if (!snap || !dir || !flow) return;
  const back = h("div", { class: "back" });
  const wrap = h("div", { class: "curl " + (dir > 0 ? "curl-f" : "curl-b"), "aria-hidden": "true", style: `height:${snap.style.height}` }, snap, h("div", { class: "flapwrap" }, back));
  flow.prepend(wrap);
  const done = () => wrap.remove();
  snap.addEventListener("animationend", done, { once: true });
  setTimeout(done, 1100);   // 애니메이션이 멈춘 화면에서도 덮개가 남지 않게
}
function stepCard(tag, title) {
  const art = h("article", { class: "card sheet", html: `<div class="step-head"><div><div class="step-tag"></div><div class="step-title"></div></div><button class="btn small" type="button" data-replay>다시 쓰기</button></div><div class="lines main" title="누르면 바로 끝까지 보여요"></div><div class="hint-tap">풀이를 누르면 바로 끝까지 보여요</div><div class="extra"></div><div class="actions step-actions"></div>` });
  $(".step-tag", art).textContent = tag; $(".step-title", art).textContent = handText(title);
  flow.append(art); return art;
}
function addBlock(art, label, cls = "") { const ex = $(".extra", art), b = h("div", { class: "block " + cls }, h("div", { class: "label" }, label)); ex.insertBefore(b, $(".ask", ex)); return b; }
/* ---------- 선생님 설명 (문제 tk, SPEC §20) ----------
   짧은 식 몇 줄 → 선생님 말풍선 → "이해했어요?"
   네 → 다음 덩어리 / 아니요 → 예상 질문 고르기 → 답(식·그림·말풍선) → "이제 이해했어요?"
   1단계 앞에는 '문제 읽기'(조건에 색 밑줄, 구하는 것, 계획) */
const tkOn = () => !!(P && P.tk && MODE === "base");
const tkOf = i => tkOn() ? ((P.tk.steps || [])[i] || null) : null;
const tkWait = ms => new Promise(r => setTimeout(r, RM ? 0 : ms));
// 문제 문장에서 tk.hl 의 글자 조각을 <mark> 로 감쌈 (처음엔 표시 없음, 설명이 그 조건을 말할 때 색 밑줄)
function texMarked(q, marks) {
  const pos = (marks || []).map((m, k) => ({ k, m, at: q.indexOf(m.m) })).filter(o => o.at >= 0).sort((a, b) => a.at - b.at);
  let out = "", i = 0;
  for (const o of pos) {
    if (o.at < i) continue;
    out += tex(q.slice(i, o.at)) + `<mark class="hl hl-${o.m.c || "r"}" data-hl="${o.k}">${tex(o.m.m)}</mark>`;
    i = o.at + o.m.m.length;
  }
  return out + tex(q.slice(i));
}
function markHL(ids) {
  (ids || []).forEach(k => document.querySelectorAll(`mark.hl[data-hl="${k}"]`).forEach(m => {
    m.classList.add("on"); m.classList.remove("flash"); void m.offsetWidth; m.classList.add("flash");
  }));
}
function bubble(text, me = false) {
  return h("div", { class: "bubble" + (me ? " me" : "") }, me ? null : h("div", { class: "bub-who" }, "선생님"), h("div", { class: "bub-t", html: tex(text) }));
}
const tkBtn = (label, cls, fn) => h("button", { type: "button", class: "btn " + (cls || ""), onclick: fn }, label);
const near = node => node.scrollIntoView({ behavior: RM ? "auto" : "smooth", block: "nearest" });
// 식 몇 줄(+그림)을 써 줌
function tkWrite(parent, lines, g, seed) {
  const items = [];
  if (lines && lines.length) { const lb = h("div", { class: "lines" }); parent.append(lb); items.push(...writeLines(lb, lines, seed)); }
  if (g) { const f = figureNode(g, seed + "g", true); parent.append(f.node); items.push({ type: "gap", dur: 150 }, ...f.items); }
  return items;
}
async function tkRun(art, i, chunks) {
  const rt = runtime[i], S = P.steps[i], box = $(".lines.main", art);
  box.classList.add("talk"); box.removeAttribute("title");
  $("[data-replay]", art).hidden = true;
  $(".hint-tap", art).textContent = "글씨를 누르면 바로 끝까지 보여요";
  const list = [];
  const tag0 = $(".step-tag", art).textContent, title0 = $(".step-title", art).textContent;
  if (i === 0 && P.tk.read && !rt.readDone) { $(".step-tag", art).textContent = "0단계"; $(".step-title", art).textContent = "문제 읽기"; }
  if (i === 0 && P.tk.read) list.push({ sec: "먼저 문제를 같이 읽어요" }, ...P.tk.read.map(c => ({ ...c, read: true })), { sec: `1단계 · ${handText(S.t)}` });
  list.push(...chunks);
  const total = list.filter(c => !c.sec).length;
  rt.busy = true; renderActions(art, i);
  let n = 0;
  for (const c of list) {
    if (arts[i] !== art) return;   // 다른 문제·풀이로 바뀜
    if (c.sec) { if (!c.sec.startsWith("먼저")) { rt.readDone = true; updateToc(); $(".step-tag", art).textContent = tag0; $(".step-title", art).textContent = title0; } box.append(h("div", { class: "tk-sec", "data-sec": c.sec.startsWith("먼저") ? "read" : "" }, c.sec)); continue; }
    n++;
    const last = n === total;
    await tkChunk(box, c, `tk${P.n}-${i}-${n}-`, i, last ? (i === P.steps.length - 1 ? "네 · 마무리" : "네 · 다음 단계") : "네, 이해했어요");
  }
  if (arts[i] !== art) return;
  rt.busy = false; rt.tkDone = true; renderActions(art, i);
  finishStep(art, i);
}
async function tkChunk(box, c, seed, i, yesLabel) {
  const wrap = h("div", { class: "tk" }); box.append(wrap);
  const items = tkWrite(wrap, c.l, c.g, seed);
  markHL(c.hl);
  near(wrap);
  await play(items);
  await tkWait(250);
  const b = bubble(c.s); wrap.append(b); near(b);
  await tkWait(400);
  return tkAsk(wrap, c, seed, i, yesLabel);
}
// 단계 i 의 j번째 줄이 들어 있는 tk 덩어리 (덩어리 l 들은 S.l 을 순서대로 나눈 것)
function tkChunkOfLine(i, j) {
  const T = P.tk && P.tk.steps && P.tk.steps[i]; if (!T) return null;
  let n = 0;
  for (const c of T) { n += (c.l || []).length; if (j < n) return (c.q && c.q.length) ? c : null; }
  return null;
}
function tkAsk(wrap, c, seed, i, yesLabel, startPick = false) {
  return new Promise(done => {
    const ask = h("div", { class: "tk-ask" }), asked = new Set();
    let extra = 0, nAns = 0;   // extra: '그래도 모르겠어요' 횟수 (단계의 d1 → d2), nAns: 답 번호(그림 id 겹침 방지)
    // 줄 고르기에서 왔으면 이미 본 d1/d2(잘/또 모르겠어요)는 빼고
    const S = P.steps[i], deeps = c.read ? [] : [S.d1, S.d2].slice(startPick ? (state.steps[i].dunno || 0) : 0).filter(Boolean);
    const put = () => { wrap.append(ask); near(ask); };
    const yesNo = again => {
      ask.innerHTML = "";
      // 단계 마지막 덩어리('네 · 다음 단계/마무리')에는 왼쪽에 '← 이전 단계'(2단계부터, 2026-12-07 사용자 요청)
      const prev = !c.read && i > 0 && /다음 단계|마무리/.test(yesLabel) ? tkBtn("← 이전 단계", "", () => startAt(i - 1)) : null;
      ask.append(h("span", { class: "tk-q" }, again ? "이제 이해했어요?" : "이해했어요?"), ...(prev ? [prev] : []),
        tkBtn(yesLabel, "primary", () => { ask.remove(); wrap.append(h("div", { class: "tk-ok" }, "✓ 이해했어요")); done(); }),
        tkBtn(again ? "아직이요" : "아니요", "", pick));
      put();
    };
    const answer = async (label, lines, g, s, hl) => {
      ask.remove();
      wrap.append(bubble(handText(label), true));
      markHL(hl);
      const items = tkWrite(wrap, lines, g, seed + "a" + (++nAns));
      if (items.length) { near(wrap.lastChild); await play(items); }
      if (s) { await tkWait(200); const b = bubble(s); wrap.append(b); near(b); await tkWait(300); }
      yesNo(true);
    };
    // 이미 답한 질문을 또 고르면 같은 답 대신 다른 설명: 이 덩어리 줄의 쉬운 풀이(lx) → d1/d2 → 필요한 개념 → 개념 설명 탭
    const alts = [];
    const ci = c.read ? -1 : ((P.tk.steps || [])[i] || []).indexOf(c);
    if (ci >= 0 && S.lx) {
      let from = 0; for (let k = 0; k < ci; k++) from += (P.tk.steps[i][k].l || []).length;
      const lx = []; for (let j = from; j < from + (c.l || []).length; j++) if (S.lx[String(j)]) lx.push(...S.lx[String(j)]);
      if (lx.length) alts.push({ l: lx, s: "한 줄씩 더 쉽게 풀어서 다시 써 봤어요." });
    }
    const cl = (S.c || []).filter(id => C[id] && C[id].e && C[id].e.length);
    let altUsed = 0;
    const nextAlt = () => {
      if (altUsed < alts.length) return alts[altUsed++];
      if (extra < deeps.length) { const D = deeps[extra++]; return { l: D.l, g: D.g, s: "이번엔 다른 방법으로 설명해 봤어요." }; }
      if (altUsed === alts.length && cl.length) { altUsed++; return { l: cl.flatMap(id => C[id].e), s: `바탕이 되는 개념(${cl.map(id => C[id].name).join(", ")})부터 쉽게 다시 봤어요.` }; }
      return null;
    };
    const again = Q => {
      const A = nextAlt();
      if (A) return answer(handText(Q.q) + " · 다르게 설명해 주세요", A.l, A.g, A.s, Q.hl);
      ask.remove(); wrap.append(bubble(handText(Q.q) + " · 다르게 설명해 주세요", true),
        bubble("이 부분은 '개념 설명' 탭에서 기초부터 차근차근 보면 좋아요. 보고 와서 다시 풀이를 봐요."));
      yesNo(true);
    };
    const pick = () => {
      ask.innerHTML = "";
      const qs = h("div", { class: "tk-qs" });
      (c.q || []).forEach((Q, k) => qs.append(tkBtn((asked.has(k) ? "✓ " : "") + handText(Q.q) + (asked.has(k) ? " · 다르게 설명" : ""), "q" + (asked.has(k) ? " done" : ""), () => {
        if (asked.has(k)) return again(Q);
        asked.add(k); answer(Q.q, Q.l, Q.g, Q.s, Q.hl);
      })));
      // 질문에 없으면: 이 단계를 더 자세히(d1) → 다른 방법(d2) → 개념 설명 탭
      if (extra < deeps.length) {
        const D = deeps[extra];
        qs.append(tkBtn(extra === 0 ? "여기 없어요 · 더 자세히 설명해 주세요" : "그래도 모르겠어요 · 다른 방법으로", "q other", () => { extra++; answer(extra === 1 ? "더 자세히 설명해 주세요" : "다른 방법으로 설명해 주세요", D.l, D.g, null); }));
      } else qs.append(tkBtn("개념 설명 탭에서 기초부터 볼래요", "q other", () => showTab("concepts")));
      ask.append(h("span", { class: "tk-q" }, "어떤 게 궁금해요?"), qs);
      put();
    };
    if (startPick) pick(); else yesNo(false);
  });
}
function renderStep(i, opt = {}, dir = 1, snap = null) {
  const S = P.steps[i], rt = runtime[i];
  current = i; state.steps[i].seen = true; updateToc();
  const art = stepCard(`풀이 ${i + 1} / ${P.steps.length}`, S.t), box = $(".lines.main", art);
  arts[i] = art;
  const write = () => { box.innerHTML = ""; const items = writeLines(box, S.l, `s${P.n}-${i}-`); if (S.g) { const f = figureNode(S.g, "g" + P.n + i, true); box.append(f.node); items.push(...f.items); } return play(items); };
  box.addEventListener("click", skipAll);
  $("[data-replay]", art).addEventListener("click", () => { skipAll(); write(); });
  if (!opt.quiet) { curlAway(snap, dir); scrollTo($(".stepbar")); }
  const T = tkOf(i);
  if (T) { tkRun(art, i, T); return; }
  rt.busy = true; renderActions(art, i);
  write().then(() => { rt.busy = false; renderActions(art, i); });
}
// 미니퀴즈 고르기. dir: 0 처음/비슷하게, -1 더 쉽게, +1 더 어렵게 (난이도 사다리 rank 기준)
function pickQuiz(i, dir) {
  const rt = runtime[i], free = rt.pool.filter(q => !rt.used.has(q.key)), last = rt.lastQuiz;
  if (!free.length) return null;
  const at = r => free.filter(q => q.rank === r)[0];
  if (!last) return at(2) || at(1) || at(3) || free.slice().sort((a, b) => b.rank - a.rank)[0];
  const L = last.rank;
  const up = free.filter(q => q.rank > L).sort((a, b) => a.rank - b.rank)[0];
  const down = free.filter(q => q.rank < L).sort((a, b) => b.rank - a.rank)[0];
  const same = at(L);
  return dir > 0 ? (up || same || null) : dir < 0 ? (down || same || null) : (same || down || up || null);
}
// 퀴즈를 끝낸 결과에 따라 다음 퀴즈 버튼: 한 번에 맞힘 → 더 어렵게, 다시 해서 맞힘 → 비슷하게, 정답 보기 → 더 쉽게
function nextQuizButton(i) {
  const rt = runtime[i];
  if (!rt.lastQuiz) return rt.pool.some(q => q.own) && pickQuiz(i, 0) ? ["미니퀴즈로 확인하기", 0] : null;
  const dir = rt.lastResult === "first" ? 1 : rt.lastResult === "retry" ? 0 : -1;
  const q = pickQuiz(i, dir); if (!q) return null;
  const label = dir > 0 ? "한 문제 더 · 조금 어렵게" : dir < 0 ? "더 쉬운 문제로 다시" : "비슷한 문제 한 번 더";
  return [label, dir];
}
function renderActions(art, i) {
  const A = $(".step-actions", art), st = state.steps[i], rt = runtime[i], last = i === P.steps.length - 1;
  A.innerHTML = "";
  if (rt.busy) return;
  const btn = (label, cls, fn, parent = A) => { const b = h("button", { type: "button", class: "btn" + (cls ? " " + cls : ""), onclick: fn }, label); parent.append(b); return b; };
  btn(last ? "이해했어요 · 마무리" : "이해했어요 · 다음 단계", "primary", () => finishStep(art, i));
  btn(st.dunno ? "또 모르겠어요" : "잘 모르겠어요", "", () => openPicker(art, i));
  if (!rt.quizOpen) { const nb = nextQuizButton(i); if (nb) btn(nb[0], "", () => nextQuiz(art, i, nb[1])); }
  if (P.steps[i].kn && !st.knSeen && tipOf(P.steps[i].kn)) btn("💡 알면 좋은 내용", "small know", () => showKnow(art, i));
  if (i > 0) btn("← 이전 단계", "small ghost", () => startAt(i - 1));
}
// 교과서에는 없지만 알면 이 단계가 훨씬 잘 보이는 내용 (steps[].kn → tipx 또는 공유 팁)
async function showKnow(art, i) {
  const st = state.steps[i], rt = runtime[i], t = tipOf(P.steps[i].kn);
  st.knSeen = true; rt.busy = true; renderActions(art, i);
  const block = addBlock(art, "알면 좋은 내용 · 교과서 밖", "know");
  const c = tipCard(t, `kn${P.n}-${i}`); block.append(c.card);
  scrollTo(block); await play(c.items);
  rt.busy = false; renderActions(art, i);
}
function finishStep(art, i) {
  state.steps[i].understood = true; updateToc();
  if (i < P.steps.length - 1) startAt(i + 1); else renderFinal();
}
// 잘 모르겠어요: 이 단계의 줄 하나, 필요한 개념, 단계 전체 중 고르게 함. 두 번째(또 모르겠어요)부터 선생님께 질문하기가 켜짐
const SUP = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "C": "ᶜ", "c": "ᶜ", "n": "ⁿ", "x": "ˣ", "-": "⁻", "+": "⁺" };
const sup = t => [...t].every(ch => SUP[ch]) ? [...t].map(ch => SUP[ch]).join("") : "^(" + t + ")";
const handText = s => plain(s).replace(/\^\(([^()]*)\)/g, (_, t) => sup(t)).replace(/\^(\w)/g, (_, t) => sup(t)).replace(/_(\w)/g, "$1").replace(/\s+/g, " ").trim();
// 잘 모르겠어요(1번째) → 이 단계를 더 자세히 풀어 쓴 풀이(d1, 그림 포함)를 먼저 써 주고,
// 또 모르겠어요(2번째) → 다른 방법(수형도·표·그림·작은 숫자 예)으로 다시 설명(d2). 그 아래에 줄 고르기 등
async function openPicker(art, i) {
  const old = $(".block.picker", art); if (old) old.remove();
  const S = P.steps[i], st = state.steps[i], rt = runtime[i];
  st.dunno = (st.dunno || 0) + 1; updateToc();
  const deep = st.dunno === 1 ? S.d1 : st.dunno === 2 ? S.d2 : null;
  if (deep) {
    rt.busy = true; renderActions(art, i);
    const block = addBlock(art, st.dunno === 1 ? "자세한 풀이" : "다른 방법으로 다시 설명", "deep");
    const items = writeLines(linesBox(block), deep.l, `dp${P.n}-${i}-${st.dunno}-`);
    if (deep.g) { const f = figureNode(deep.g, `dpg${P.n}-${i}-${st.dunno}`, true); block.append(f.node); items.push({ type: "gap", dur: 200 }, ...f.items); }
    scrollTo(block); await play(items);
    rt.busy = false;
  }
  renderActions(art, i);
  buildPicker(art, i, !!deep);
}
function buildPicker(art, i, afterDeep) {
  const S = P.steps[i], st = state.steps[i], L = levelsOf(i);
  const block = addBlock(art, afterDeep ? "그래도 어려운 곳이 있으면 골라요" : st.dunno > 1 ? "또 모르겠어요 · 어느 부분이 어려워요?" : "어느 부분이 어려워요?", "picker");
  const list = h("div", { class: "pick-list" });
  const choose = fn => () => { block.remove(); fn(); };
  (S.l || []).forEach((ln, j) => {
    const t = handText(ln);
    list.append(h("button", { type: "button", class: "pick-line" + ((st.lineHelp || []).includes(j) ? " seen" : ""), onclick: choose(() => explainLine(art, i, j)) },
      h("span", { class: "pl-n" }, `${j + 1}줄`), h("span", { class: "pl-t" }, t.length > 34 ? t.slice(0, 33) + "…" : t)));
  });
  const more = h("div", { class: "chips" });
  if (S.vn) more.append(h("button", { type: "button", class: "chip", onclick: choose(() => showVenn(art, i)) }, "벤 다이어그램으로 보기"));
  if ((S.c || []).some(id => C[id])) more.append(h("button", { type: "button", class: "chip", onclick: choose(() => showConcepts(art, i)) }, "필요한 개념이 기억 안 나요"));
  if (st.helpLevel < L.length) more.append(h("button", { type: "button", class: "chip", onclick: choose(() => showHelp(art, i)) }, "이 단계 전체가 어려워요"));
  const can = st.dunno >= 2;
  const ask = h("button", { type: "button", class: can ? "btn small primary" : "btn small", disabled: can ? null : "", onclick: can ? choose(() => { ensureFaq(art, i); const a = $(".ask", art); if (a) { scrollTo(a); const t = $("textarea", a); if (t) t.focus({ preventScroll: true }); } }) : null }, "선생님께 질문하기");
  const askNote = h("p", { class: "note" }, can ? (AI.on ? "질문을 남기면 바로 답해 줘요." : "자주 묻는 질문을 보고, 없으면 질문을 남겨요.") : "설명을 보고도 모르겠으면 '또 모르겠어요'를 눌러요. 그때 질문할 수 있어요.");
  block.append(h("p", { class: "note" }, "모르는 줄을 누르면 그 줄만 다시 설명해 줘요."), list, more, h("div", { class: "ask-gate" }, ask, askNote));
  if (!afterDeep) scrollTo(block);
}
async function explainLine(art, i, j) {
  const S = P.steps[i], st = state.steps[i], rt = runtime[i], line = S.l[j];
  const again = (st.lineHelp || []).includes(j);   // 이미 한 번 설명한 줄을 또 고름 → 같은 설명 대신 예상 질문
  st.lineHelp = [...new Set([...(st.lineHelp || []), j])];
  const wasBusy = rt.busy; rt.busy = true; renderActions(art, i); updateToc();
  const lx = S.lx && S.lx[String(j)];
  const ch = again ? tkChunkOfLine(i, j) : null;
  if (ch) {
    const block = addBlock(art, `${j + 1}줄 · 어떤 게 궁금해요?`, "linehelp");
    block.append(h("p", { class: "asked" }, handText(line)));
    const wrap = h("div", { class: "tk" }); block.append(wrap);
    if (ch.s) wrap.append(bubble(ch.s));
    scrollTo(block);
    await tkAsk(wrap, ch, `lq${P.n}-${i}-${j}-${Date.now()}`, i, "네, 이해했어요", true);
    rt.busy = wasBusy; renderActions(art, i);
    return;
  }
  const block = addBlock(art, `${j + 1}줄 다시 설명`, "linehelp");
  block.append(h("p", { class: "asked" }, handText(line)));
  if (lx && lx.length) { scrollTo(block); await play(writeLines(linesBox(block), lx, `lx${P.n}-${i}-${j}-${Date.now()}`)); }
  else if (AI.on) { scrollTo(block); await aiAnswer(block, `${i + 1}단계의 이 줄이 이해가 안 돼요: "${handText(line)}" 이 줄만 더 쉽게 설명해 주세요.`, i + 1); }
  else if (S.x && S.x.length) { scrollTo(block); await play(writeLines(linesBox(block), S.x, `x${P.n}-${i}-${Date.now()}`)); }
  else { block.remove(); rt.busy = wasBusy; return showConcepts(art, i, "easy"); }
  rt.busy = wasBusy; renderActions(art, i);
}
// 명제(p → q 참·거짓, 필요·충분조건)를 진리집합 벤 다이어그램으로 다시 설명 (steps[].vn = {g, l})
async function showVenn(art, i) {
  const S = P.steps[i], rt = runtime[i], st = state.steps[i];
  st.vennSeen = true;
  rt.busy = true; renderActions(art, i);
  const block = addBlock(art, "벤 다이어그램으로 보기", "venn");
  const f = figureNode(S.vn.g, `vn${P.n}-${i}-${Date.now()}`, true);
  block.append(f.node);
  const items = [...f.items, { type: "gap", dur: 200 }, ...writeLines(linesBox(block), S.vn.l, `vnl${P.n}-${i}-${Date.now()}`)];
  scrollTo(block); await play(items);
  rt.busy = false; renderActions(art, i);
}
async function showConcepts(art, i, kind = "concept") {
  const S = P.steps[i], rt = runtime[i], st = state.steps[i];
  rt.busy = true; renderActions(art, i);
  const block = addBlock(art, kind === "concept" ? "필요한 개념" : "개념 더 쉽게"); let items = [];
  for (const id of (S.c || [])) {
    const c = C[id]; if (!c) continue;
    const card = h("div", { class: "concept" }, h("div", { class: "label" }, `${c.name} (${c.lv})`));
    block.append(card);
    items.push({ type: "gap", dur: 150 }, ...writeLines(linesBox(card), kind === "concept" ? c.l : c.e, `${kind}${id}-`));
    if (!state.conceptsViewed.includes(id)) state.conceptsViewed.push(id);
  }
  // 단계 전체 도움말 순서(자세히 → 개념 → 쉽게)에서 이미 본 것으로 넘김
  const L = levelsOf(i), want = kind === "concept" ? "concept" : "easy";
  if (L[st.helpLevel] === want || (want === "easy" && L[st.helpLevel] === "concept")) st.helpLevel = L.indexOf(want) + 1;
  updateToc(); scrollTo(block); await play(items);
  rt.busy = false; renderActions(art, i);
}
async function showHelp(art, i) {
  const S = P.steps[i], st = state.steps[i], rt = runtime[i], kind = levelsOf(i)[st.helpLevel];
  st.helpLevel++; rt.busy = true; renderActions(art, i); updateToc();
  let block, items = [];
  if (kind === "x") { block = addBlock(art, "자세한 설명"); items = writeLines(linesBox(block), S.x, `x${P.n}-${i}-`); }
  else {
    block = addBlock(art, kind === "concept" ? "필요한 개념" : "더 쉽게 설명");
    for (const id of (S.c || [])) {
      const c = C[id]; if (!c) continue;
      const card = h("div", { class: "concept" }, h("div", { class: "label" }, `${c.name} (${c.lv})`));
      block.append(card);
      items.push({ type: "gap", dur: 150 }, ...writeLines(linesBox(card), kind === "concept" ? c.l : c.e, `${kind}${id}-`));
      if (!state.conceptsViewed.includes(id)) state.conceptsViewed.push(id);
    }
  }
  scrollTo(block);
  await play(items);
  rt.busy = false; renderActions(art, i);
}
function ensureFaq(art, i) {
  const ex = $(".extra", art);
  if ($(".ask", ex)) return;
  const box = h("div", { class: "ask teacher-ask" });
  const faq = P.faq || [];
  if (faq.length) {
    const list = h("div", { class: "chips" });
    faq.forEach((f, n) => {
      const b = h("button", { type: "button", class: "chip", "aria-pressed": "false" }, f.q);
      b.addEventListener("click", () => {
        if (b.getAttribute("aria-pressed") === "true") return;
        b.setAttribute("aria-pressed", "true");
        if (!state.steps[i].faqViewed.includes(n)) state.steps[i].faqViewed.push(n); updateToc();
        const block = addBlock(art, "자주 묻는 질문", "faqcard");
        block.append(h("p", { class: "asked" }, "질문: " + f.q));
        const items = writeLines(linesBox(block), f.a, `f${P.n}-${n}-`);
        const t = tipOf(f.tip); if (t) { const c = tipCard(t, "ft" + n); block.append(c.card); items.push({ type: "gap", dur: 200 }, ...c.items); }
        scrollTo(block); play(items);
      });
      list.append(b);
    });
    box.append(h("div", { class: "label" }, "자주 묻는 질문 · 눌러서 보기"), list);
  }
  const id = `tq-${i}`;
  const ta = h("textarea", { id, maxlength: "300", placeholder: "어디가 이해가 안 되는지 적어 주세요" });
  const status = h("p", { class: "status", "aria-live": "polite" });
  // 실험판(AI.on)에서는 남긴 질문에 claude -p 가 바로 답함. 홈페이지(정적)에서는 기기에 저장만.
  const send = h("button", { type: "button", class: AI.on ? "btn primary" : "btn" }, "선생님께 질문 남기기");
  send.addEventListener("click", () => askTeacher(ta, send, status, i + 1, q => { const b = addBlock(art, "선생님 답", "faqcard aicard"); b.append(h("p", { class: "asked" }, "질문: " + q)); return b; }));
  const row = h("div", { class: "ask-row" }, send);
  box.append(h("label", { class: "note", for: id }, AI.on ? "찾는 질문이 없으면 선생님께 질문을 남겨 주세요. 바로 답해 줘요." : faq.length ? "찾는 질문이 없으면 선생님께 남겨 주세요." : "그래도 모르겠으면 선생님께 질문을 남겨 주세요."), ta, row, status);
  ex.append(box);
}
function nextQuiz(art, i, dir) { const q = pickQuiz(i, dir); if (!q) return; runtime[i].used.add(q.key); showQuiz(art, i, q); }
const fmtSecs = s => s < 60 ? `${s}초` : `${Math.floor(s / 60)}분 ${s % 60}초`;
// 정답을 맞히면 걸린 시간을 팝업으로 (틀린 동안은 시간이 계속 흐름)
function timePopup(secs, tries) {
  const ov = h("div", { class: "overlay time-ov" });
  const close = () => { ov.remove(); document.removeEventListener("keydown", onKey); };
  const onKey = e => { if (e.key === "Escape" || e.key === "Enter") { e.preventDefault(); close(); } };
  const ok = h("button", { type: "button", class: "btn primary", onclick: close }, "확인");
  ov.append(h("div", { class: "time-pop", role: "dialog", "aria-modal": "true", "aria-label": "정답" },
    h("div", { class: "tp-emo", "aria-hidden": "true" }, "🎉"),
    h("div", { class: "tp-t" }, "정답이에요!"),
    h("div", { class: "tp-l" }, "걸린 시간"),
    h("div", { class: "tp-n" }, fmtSecs(secs)),
    h("div", { class: "tp-s" }, tries <= 1 ? "한 번에 맞혔어요" : `${tries}번 만에 맞혔어요`), ok));
  ov.addEventListener("click", e => { if (e.target === ov) close(); });
  document.body.append(ov); document.addEventListener("keydown", onKey); ok.focus();
}
// 미니퀴즈 아래 타이머: 걸린 시간을 0초부터 재고, 끝나면 멈춰서 결과를 보여 줌
function quizTimer(start) {
  const t = h("span", { class: "qt-n" }, "0초");
  const node = h("div", { class: "qtimer", role: "timer", "aria-live": "off" }, h("span", { class: "qt-i", "aria-hidden": "true" }, "⏱"), h("span", { class: "qt-l" }, "걸린 시간"), t);
  const t0 = start || Date.now(); let secs = 0, id = null;
  const fmtS = fmtSecs;
  const tick = () => { secs = Math.floor((Date.now() - t0) / 1000); t.textContent = fmtS(secs); };
  id = setInterval(() => { if (!node.isConnected) { clearInterval(id); return; } tick(); }, 500);
  return {
    node,
    stop(result) {
      if (node.classList.contains("done")) return secs;
      clearInterval(id); tick(); node.classList.add("done", result === "fail" ? "fail" : "ok");
      $(".qt-l", node).textContent = result === "first" ? "한 번에 맞혔어요 ·" : result === "retry" ? "다시 풀어서 맞혔어요 ·" : result === "sent" ? "제출까지 ·" : "정답 보기까지 ·";
      return secs;
    }
  };
}
// 보기 손글씨가 길면(높이 28px 기준 140px 넘음) 두 칸 대신 한 줄에 하나씩 놓아 글씨가 작아지지 않게
function fitOpts(opts) {
  const long = [...opts.querySelectorAll("svg.hw")].some(s => { const v = s.viewBox && s.viewBox.baseVal; return v && v.height && 28 * v.width / v.height > 140; });
  opts.classList.toggle("one", long);
}
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// 미니퀴즈: 한 번 틀리면 힌트 + 관련 줄 다시 보기 → 다시 / 두 번 틀리면 정답과 해설 → 더 쉬운 문제 권하기
function showQuiz(art, i, Q) {
  const rt = runtime[i], st = state.steps[i];
  rt.quizOpen = true; rt.lastQuiz = Q; rt.lastResult = null;
  const rec = { key: Q.key, lv: Q.lv, rank: Q.rank, tries: 0, firstTry: null }; st.quizzes.push(rec);
  const n = st.quizzes.length;
  const block = addBlock(art, `미니퀴즈 ${n} · ${RANK_NAME[Q.rank] || ""}`, "quiz");
  const ql = h("div", { class: "lines" }), opts = h("div", { class: "opts" }), fb = h("div", { class: "qfb", "aria-live": "polite" });
  const timer = quizTimer();
  block.append(ql, opts, fb, timer.node);
  Q.q.forEach((ln, j) => ql.append(renderLine(ln, `q${Q.key}-${j}`).svg));
  const btns = [];
  const end = result => {
    rec.secs = timer.stop(result);
    rec.firstTry = result === "first"; rec.result = result; rt.lastResult = result; rt.quizOpen = false;
    btns.forEach(x => x.disabled = true); renderActions(art, i);
  };
  shuffle(Q.o.map((_, k) => k)).forEach(k => {
    const b = h("button", { type: "button", class: "opt", "aria-label": "보기: " + plain(Q.o[k]) });
    b.append(renderLine(Q.o[k], `o${Q.key}-${k}`).svg);
    b.addEventListener("click", () => {
      rec.tries++; fb.innerHTML = "";
      if (k === Q.a) {
        b.classList.add("right");
        fb.append(h("p", { class: "feedback ok" }, rec.tries === 1 ? "정답이에요! 다음 단계로 가거나 한 문제 더 풀어 봐요." : "정답이에요! 비슷한 문제로 한 번 더 확인해 봐요."));
        end(rec.tries === 1 ? "first" : "retry");
        return;
      }
      b.classList.add("wrong"); b.disabled = true;
      if (rec.tries === 1) {
        fb.append(h("p", { class: "feedback no" }, "다시 생각해 보세요. 힌트: " + Q.h));
        if (Number.isInteger(Q.ln) && P.steps[i].l[Q.ln] !== undefined) fb.append(h("button", { type: "button", class: "btn small", onclick: e => { e.currentTarget.remove(); explainLine(art, i, Q.ln); } }, `관련 줄 다시 보기 · ${Q.ln + 1}줄`));
        return;
      }
      // 두 번째 틀림: 정답과 해설
      btns[Q.a] && btns[Q.a].classList.add("right");
      fb.append(h("p", { class: "feedback no" }, "정답은 초록색 보기예요. 해설을 보고 더 쉬운 문제로 다시 해 봐요."));
      const ex = h("div", { class: "concept qexp" }, h("div", { class: "label" }, "해설"));
      fb.append(ex);
      play(writeLines(linesBox(ex), Q.e && Q.e.length ? Q.e : [Q.h], `qe${Q.key}-${Date.now()}`));
      end("fail");
    });
    btns[k] = b; opts.append(b);
  });
  fitOpts(opts);
  scrollTo(block); renderActions(art, i);
}
function renderFinal() {
  skipAll(); current = -1; updateToc();
  const snap = snapPage();
  arts.forEach(a => { if (a) a.hidden = true; });
  const done = arts[P.steps.length]; if (done) { done.hidden = false; curlAway(snap, 1); scrollTo($(".stepbar")); return; }
  const art = stepCard("완료", "풀이 끝"); arts[P.steps.length] = art;
  $("[data-replay]", art).remove(); $(".hint-tap", art).remove();
  curlAway(snap, 1); scrollTo($(".stepbar"));
  const ans = P.answer.type === "choice" ? `정답 ${"①②③④⑤"[P.answer.value - 1]}` : null;
  const lines = $(".lines.main", art);
  if (ans) play(writeLines(lines, [`{b:${ans}}`], "fin"));
  else lines.append(h("div", { class: "showans statement", html: "정답: " + tex(P.answer.show || P.answer.value) }));
  const weak = new Set();
  state.steps.forEach((s, i) => { if (s.helpLevel || s.dunno || (s.lineHelp || []).length || s.faqViewed.length || s.quizzes.some(q => q.firstTry === false)) (P.steps[i].c || []).forEach(c => weak.add(c)); });
  const log = store.get("log", []); log.push({ problem: KEY, at: new Date().toISOString(), startStep: state.startStep, weak: [...weak], steps: state.steps.map(s => ({ h: s.helpLevel, d: s.dunno, q: s.quizzes.length, f: s.faqViewed.length })) }); store.set("log", log.slice(-200));
  // 풀이 끝 버튼: 변형문제 풀기 · 다음 문제 · 목록으로 (변형문제는 여기서만 열림 — 사용자 요청)
  const A = $(".step-actions", art);
  const k = I.findIndex(p => p.k === KEY), next = I[k + 1];
  if (P.var) A.append(variantButton());
  if (next) A.append(h("a", { class: "btn" + (P.var ? "" : " primary"), href: `#${next.k}` }, `다음 문제 ${next.n}번 →`));
  A.append(h("a", { class: "btn", href: "#" }, "목록으로"));
  A.append(h("button", { type: "button", class: "btn small ghost", onclick: () => startAt(P.steps.length - 1) }, "← 마지막 단계"));
}

/* =========================== 접속자 수 · 관리자 =========================== */
// 날짜별 접속자 수: 홈페이지(github.io)에서만 셈. 같은 기기·브라우저는 하루에 한 번만 (한국 시간 기준 날짜).
// 무료 카운터 서비스 abacus.jasoncameron.dev 를 씀 (가입 없음, 이름 없이 숫자만 올라감, 6개월 동안 안 쓰인 날짜 칸은 지워질 수 있음, 10초에 30번까지)
const VISIT = { ns: "sonmath-k7q2v9x4", api: "https://abacus.jasoncameron.dev" };
const kstDay = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);   // 2026-12-04
const dayKey = day => "d" + day.replace(/-/g, "");
function countVisit() {
  if (!/\.github\.io$/.test(location.hostname)) return;   // 내 컴퓨터(실험판)에서 연 것은 세지 않음
  const today = kstDay();
  if (store.get("visit") === today) return;
  store.set("visit", today);
  for (const k of [dayKey(today), "total"]) fetch(`${VISIT.api}/hit/${VISIT.ns}/${k}`, { cache: "no-store" }).catch(() => {});
}
// 관리자 비밀번호는 화면 코드에 그대로 적지 않고 해시만 둠 (간단한 잠금 · 진짜 보안 장치는 아님)
const pinHash = s => { let x = 2166136261; for (const ch of "son-math:" + s) { x ^= ch.charCodeAt(0); x = Math.imul(x, 16777619) >>> 0; } return x.toString(16); };
const ADMIN_PIN = "e438903f";
const adminOK = () => { try { return sessionStorage.getItem("mhw-admin") === "1"; } catch (e) { return false; } };
function adminPage() {
  document.title = "관리자 · 손풀이 수학";
  app.innerHTML = ""; app.classList.remove("prob");
  if (peekOff) { peekOff(); peekOff = null; }
  app.append(h("div", { class: "pager" }, h("a", { class: "btn small", href: "#" }, "← 목록"), h("span"), h("span")));
  app.append(h("header", {}, h("div", { class: "eyebrow" }, "관리자"), h("h1", {}, "날짜별 접속자 수")));
  if (!adminOK()) {
    const inp = h("input", { class: "ans-in", type: "password", inputmode: "numeric", autocomplete: "off", "aria-label": "비밀번호", placeholder: "비밀번호" });
    const msg = h("p", { class: "status", "aria-live": "polite" });
    const form = h("form", { class: "ask-row", novalidate: "" }, inp, h("button", { class: "btn primary", type: "submit" }, "들어가기"));
    form.addEventListener("submit", e => {
      e.preventDefault();
      if (pinHash(inp.value.trim()) === ADMIN_PIN) { try { sessionStorage.setItem("mhw-admin", "1"); } catch (err) {} adminPage(); }
      else { msg.textContent = "비밀번호가 달라요."; inp.value = ""; inp.focus(); }
    });
    app.append(h("section", { class: "card" }, h("div", { class: "label" }, "비밀번호를 넣어 주세요"), form, msg));
    inp.focus();
    return;
  }
  const sum = h("div", { class: "visit-sum" }), list = h("div", { class: "visit-list" }), status = h("p", { class: "note", "aria-live": "polite" }, "불러오는 중…");
  const more = h("button", { type: "button", class: "btn small" }, "이전 4주 더 보기");
  app.append(h("section", { class: "card" }, h("div", { class: "label" }, "요약"), sum),
    h("section", { class: "card" }, h("div", { class: "label" }, "날짜별 (한국 시간 · 같은 기기는 하루 한 번)"), status, list, h("div", { class: "ask-row" }, more)),
    h("p", { class: "note" }, "홈페이지(github.io)에서 연 것만 세요. 내 컴퓨터 실험판에서 연 것은 빠져요. 이 기능을 넣은 날부터 셉니다."));
  const get = k => fetch(`${VISIT.api}/get/${VISIT.ns}/${k}`, { cache: "no-store" }).then(r => r.status === 404 ? { value: 0 } : r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status))).then(j => +j.value || 0);
  const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
  const days = []; let shown = 0, max = 1;
  const rows = [];
  const draw = () => {
    max = Math.max(1, ...days.map(d => d.n));
    list.innerHTML = "";
    days.forEach(d => {
      const [y, mo, da] = d.day.split("-").map(Number), wd = WEEK[new Date(Date.UTC(y, mo - 1, da)).getUTCDay()];
      list.append(h("div", { class: "visit-row" + (wd === "일" || wd === "토" ? " we" : "") },
        h("span", { class: "vd" }, `${mo}월 ${da}일 (${wd})`),
        h("span", { class: "vbar" }, h("i", { style: `width:${(100 * d.n / max).toFixed(1)}%` })),
        h("span", { class: "vn" }, `${d.n}명`)));
    });
    const s7 = days.slice(0, 7).reduce((a, d) => a + d.n, 0);
    sum.innerHTML = "";
    [["오늘", days[0] ? days[0].n : 0], ["어제", days[1] ? days[1].n : 0], ["최근 7일", s7], ["지금까지 모두", rows.total ?? "…"]].forEach(([k, v]) => sum.append(h("div", { class: "vs" }, h("span", { class: "k" }, k), h("b", {}, `${v}명`))));
  };
  const load = async () => {
    more.disabled = true; status.textContent = "불러오는 중…"; status.hidden = false;
    const want = [];
    for (let i = shown; i < shown + 28; i++) want.push(kstDay(new Date(Date.now() - i * 864e5)));
    try {
      const [vals, total] = await Promise.all([Promise.all(want.map(d => get(dayKey(d)))), rows.total === undefined ? get("total") : Promise.resolve(rows.total)]);
      rows.total = total;
      want.forEach((d, i) => days.push({ day: d, n: vals[i] }));
      shown += 28; status.hidden = true; draw();
    } catch (e) { status.textContent = "접속자 수를 불러오지 못했어요. 잠시 뒤(10초쯤) 다시 눌러 주세요."; }
    more.disabled = false;
  };
  more.addEventListener("click", load);
  load();
}

/* =========================== 시작 =========================== */
// 주소: index.html#p151, #isan1-03 (해시 방식이라 어떤 정적 호스팅에서도 서버 설정 없이 동작)
//       #set=isan1 : 그 회차를 펼친 목록
function route() {
  skipAll(); current = -1;
  const hs = decodeURIComponent(location.hash.slice(1));
  const m = /^(p\d+|[a-z]+\d-\d{2,3})(?:\/(\d+|all))?$/.exec(hs);
  const s = /^set=([a-z0-9]+)$/.exec(hs);
  window.scrollTo(0, 0);
  if (hs === "admin") { adminPage(); return; }
  (m ? problemPage(m[1]).then(() => { if (m[2]) openDirect(m[2]); }) : listPage(s && s[1])).catch(e => { app.innerHTML = `<p class="note">불러오지 못했어요. (${esc(e.message)})</p>`; });
}
// #p151/2 : 2단계 바로 열기, #p151/all : 검수용(모든 단계·개념·퀴즈를 한 번에 펼침)
function openDirect(arg) {
  if (!P || !flow) return;
  showTab("steps");
  if (arg !== "all") { startAt(Math.min(P.steps.length, +arg) - 1); setTimeout(skipAll, 50); return; }
  skipAll(); flow.innerHTML = ""; arts = [];
  P.steps.forEach((s, i) => {
    const art = stepCard(`풀이 ${i + 1} / ${P.steps.length}`, s.t), box = $(".lines.main", art);
    writeLines(box, s.l, `s${P.n}-${i}-`);
    if (s.g) box.append(figureNode(s.g, "g" + P.n + i, false).node);
    if (s.x) writeLines(linesBox(addBlock(art, "자세한 설명")), s.x, `x${P.n}-${i}-`);
    (s.qz || []).forEach((q, k) => { const qb = addBlock(art, `단계 퀴즈 lv${q.lv} · 정답 ${q.a + 1}번 · 관련 ${Number.isInteger(q.ln) ? q.ln + 1 + "줄" : "-"} · ${q.h}`); writeLines(linesBox(qb), q.q, "sq" + i + k); writeLines(linesBox(qb), q.o.map((o, j) => `${j + 1}) ${o}`), "so" + i + k); writeLines(linesBox(qb), q.e || [], "se" + i + k); });
    for (const id of s.c || []) {
      const c = C[id]; if (!c) { addBlock(art, `개념 없음: ${id}`); continue; }
      const b = addBlock(art, `개념 · ${c.name}`); writeLines(linesBox(b), c.l, "qa" + id); writeLines(linesBox(b), c.e, "qe" + id);
      (c.qz || []).forEach((q, k) => { const qb = addBlock(art, `퀴즈 ${id} lv${q.lv} · 정답 ${q.a + 1}번 · ${q.h}`); writeLines(linesBox(qb), q.q, "qq" + id + k); writeLines(linesBox(qb), q.o.map((o, j) => `${j + 1}) ${o}`), "qo" + id + k); });
    }
  });
  if (P.fast) (P.fast.steps || []).forEach((s, i) => {
    const art = stepCard(`빠른풀이 ${i + 1} / ${P.fast.steps.length}${P.fast.name ? " · " + P.fast.name : ""}`, s.t), box = $(".lines.main", art);
    writeLines(box, s.l, `fs${P.n}-${i}-`);
    if (s.g) box.append(figureNode(s.g, "fg" + P.n + i, false).node);
  });
  (P.faq || []).forEach((f, n) => { const art = stepCard("꼬리 질문", f.q); writeLines($(".lines.main", art), f.a, `f${P.n}-${n}-`); const t = tipOf(f.tip); if (t) $(".extra", art).append(tipCard(t, "qa" + n).card); });
  const tb = tipsBlock("qa"); if (tb) $(".extra", stepCard("쉽게 푸는 팁", "")).append(tb.block);
  (P.qz || []).forEach((q, k) => { const art = stepCard(`변형 퀴즈 lv${q.lv}`, `정답 ${q.a + 1}번 · ${q.h}`); writeLines($(".lines.main", art), [...q.q, ...q.o.map((o, j) => `${j + 1}) ${o}`)], "vq" + k); });
  const hs = Object.entries(P.hints || {});
  if (hs.length) { const art = stepCard("오답 힌트", ""); hs.forEach(([k, v]) => $(".extra", art).append(h("p", { class: "note" }, `${k} → ${v.h} (${v.s}단계)`))); }
}
// 다른 페이지(풀이 고르기 등)에서 손글씨·수식·그래프 그리기만 빌려 쓸 때: window.MHW_EMBED = true 로 먼저 표시
window.MHW = { tex, renderLine, writeLines, linesBox, figureNode, play, skipAll };
if (!window.MHW_EMBED) { window.addEventListener("hashchange", route); route(); countVisit(); }
})();
