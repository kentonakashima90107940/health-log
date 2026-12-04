'use strict';

// ===== データ保存（端末内 localStorage） =====
const KEY = 'health-log-v1';
const CONDITIONS = ['異常なし', '出血', '浸出液', '赤み', '腫れ', '痛み', 'かゆみ', '臭い'];

let records = load(); // [{id, type:'supp'|'gauze', at:'YYYY-MM-DDTHH:mm', ...}]

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || []; }
  catch { return []; }
}
function save() {
  localStorage.setItem(KEY, JSON.stringify(records));
}
function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// ===== 共通ヘルパー =====
const $ = (s) => document.querySelector(s);
const pad = (n) => String(n).padStart(2, '0');
function nowLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function fmtNum(n) {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 1600);
}

// ===== タブ切り替え =====
document.querySelectorAll('.tab').forEach((btn) => {
  btn.addEventListener('click', () => showView(btn.dataset.view));
});
function showView(name) {
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + name));
  if (name === 'log') renderLog();
  if (name === 'supp') $('#s-at').value = nowLocal();
  if (name === 'gauze') $('#g-at').value = nowLocal();
}

// ===== サプリ・栄養ドリンク =====
function lastSuppByName() {
  // 品名ごとの最新記録（新しい順）
  const map = new Map();
  [...records].filter((r) => r.type === 'supp')
    .sort((a, b) => b.at.localeCompare(a.at))
    .forEach((r) => { if (!map.has(r.name)) map.set(r.name, r); });
  return [...map.values()];
}
function renderSuppHelpers() {
  const items = lastSuppByName();
  $('#names').innerHTML = items.map((r) => `<option value="${esc(r.name)}">`).join('');
  $('#quick').innerHTML = items.slice(0, 8).map((r, i) =>
    `<button type="button" data-i="${i}">${esc(r.name)} ${fmtNum(r.amount)}${esc(r.unit)}</button>`).join('');
  $('#quick').querySelectorAll('button').forEach((b) => {
    b.addEventListener('click', () => {
      const r = items[b.dataset.i];
      $('#s-name').value = r.name;
      $('#s-amount').value = r.amount;
      $('#s-unit').value = r.unit;
    });
  });
}
$('#s-name').addEventListener('change', () => {
  // 過去と同じ品名なら単位を自動で合わせる
  const r = lastSuppByName().find((x) => x.name === $('#s-name').value.trim());
  if (r) $('#s-unit').value = r.unit;
});
$('#form-supp').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#s-name').value.trim();
  const amount = parseFloat($('#s-amount').value);
  if (!name || !(amount > 0)) return;
  records.push({ id: newId(), type: 'supp', at: $('#s-at').value || nowLocal(), name, amount, unit: $('#s-unit').value });
  save();
  $('#s-name').value = '';
  $('#s-amount').value = 1;
  $('#s-at').value = nowLocal();
  renderSuppHelpers();
  toast(`${name} を記録しました`);
});

// ===== ガーゼ交換 =====
$('#conds').innerHTML = CONDITIONS.map((c) => `<button type="button">${c}</button>`).join('');
$('#conds').querySelectorAll('button').forEach((b) => {
  b.addEventListener('click', () => {
    const none = b.textContent === '異常なし';
    if (!b.classList.contains('on')) {
      // 「異常なし」と他の症状は同時に選べない
      $('#conds').querySelectorAll('button').forEach((x) => {
        if (none ? x !== b : x.textContent === '異常なし') x.classList.remove('on');
      });
    }
    b.classList.toggle('on');
    syncLevels();
  });
});

// 「出血」「浸出液」は量（多い・普通・少ない）も記録する
const LEVELED = ['出血', '浸出液'];
const LEVELS = ['多い', '普通', '少ない'];
let levels = {};
const selectedConds = () => [...$('#conds').querySelectorAll('button.on')].map((b) => b.textContent);
function syncLevels() {
  const on = selectedConds();
  LEVELED.forEach((c) => {
    if (on.includes(c)) { if (!levels[c]) levels[c] = '普通'; }
    else delete levels[c];
  });
  $('#levels').innerHTML = LEVELED.filter((c) => on.includes(c)).map((c) =>
    `<div class="level-row"><span>${c}の量</span><div class="seg">` +
    LEVELS.map((l) => `<button type="button" data-c="${c}" data-l="${l}" class="${levels[c] === l ? 'on' : ''}">${l}</button>`).join('') +
    '</div></div>').join('');
  $('#levels').querySelectorAll('button').forEach((b) => {
    b.addEventListener('click', () => { levels[b.dataset.c] = b.dataset.l; syncLevels(); });
  });
}
// 表示用：「出血（少ない）・赤み」のような文字列
function condText(r) {
  return r.conds.map((c) => (r.levels && r.levels[c] ? `${c}（${r.levels[c]}）` : c)).join('・');
}

$('#form-gauze').addEventListener('submit', (e) => {
  e.preventDefault();
  const conds = selectedConds();
  const memo = $('#g-memo').value.trim();
  records.push({ id: newId(), type: 'gauze', at: $('#g-at').value || nowLocal(), conds, levels: { ...levels }, memo });
  save();
  $('#conds').querySelectorAll('button').forEach((b) => b.classList.remove('on'));
  syncLevels();
  $('#g-memo').value = '';
  $('#g-at').value = nowLocal();
  toast('ガーゼ交換を記録しました');
});

// ===== 記録一覧（出力） =====
const WD = ['日', '月', '火', '水', '木', '金', '土'];
function renderLog() {
  const box = $('#log');
  if (!records.length) {
    box.innerHTML = '<p class="empty">まだ記録がありません</p>';
    return;
  }
  const sorted = [...records].sort((a, b) => b.at.localeCompare(a.at));
  const days = new Map();
  sorted.forEach((r) => {
    const d = r.at.slice(0, 10);
    if (!days.has(d)) days.set(d, []);
    days.get(d).push(r);
  });

  box.innerHTML = [...days].map(([date, list]) => {
    const dt = new Date(date + 'T00:00');
    const title = `${dt.getMonth() + 1}/${dt.getDate()}（${WD[dt.getDay()]}）`;

    // 1日の集計
    const gauzeCount = list.filter((r) => r.type === 'gauze').length;
    const totals = new Map();
    list.filter((r) => r.type === 'supp').forEach((r) => {
      const k = r.name + '\u0000' + r.unit;
      totals.set(k, (totals.get(k) || 0) + r.amount);
    });
    const parts = [...totals].map(([k, v]) => {
      const [name, unit] = k.split('\u0000');
      return `${esc(name)} ${fmtNum(v)}${esc(unit)}`;
    });
    if (gauzeCount) parts.push(`ガーゼ交換 ${gauzeCount}回`);

    const entries = list.map((r) => {
      const time = r.at.slice(11, 16);
      const body = r.type === 'supp'
        ? `<span class="tag s">サプリ</span>${esc(r.name)} ${fmtNum(r.amount)}${esc(r.unit)}`
        : `<span class="tag g">ガーゼ</span>${esc(condText(r) || '状況未選択')}` +
          (r.memo ? `<span class="memo">${esc(r.memo)}</span>` : '');
      return `<div class="entry"><span class="time">${time}</span><span class="body">${body}</span>` +
        `<button class="del" data-id="${r.id}" aria-label="削除">×</button></div>`;
    }).join('');

    return `<div class="day"><h3>${title}</h3><div class="summary">${parts.join(' ／ ')}</div>${entries}</div>`;
  }).join('');

  box.querySelectorAll('.del').forEach((b) => {
    b.addEventListener('click', () => {
      if (!confirm('この記録を削除しますか？')) return;
      records = records.filter((r) => r.id !== b.dataset.id);
      save();
      renderLog();
      renderSuppHelpers();
    });
  });
}

// ===== データ管理（書き出し・バックアップ・復元） =====
function download(filename, text, type) {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const today = () => nowLocal().slice(0, 10);
const csvCell = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;

$('#btn-csv').addEventListener('click', () => {
  const rows = [['日時', '種類', '品名', '量', '単位', '傷口の状況', 'メモ']];
  [...records].sort((a, b) => a.at.localeCompare(b.at)).forEach((r) => {
    const at = r.at.replace('T', ' ');
    rows.push(r.type === 'supp'
      ? [at, 'サプリ', r.name, r.amount, r.unit, '', '']
      : [at, 'ガーゼ交換', '', '', '', condText(r), r.memo]);
  });
  // 先頭のBOMでExcelでも文字化けしない
  download(`体調記録_${today()}.csv`, '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n'), 'text/csv');
});
$('#btn-backup').addEventListener('click', () => {
  download(`体調記録_backup_${today()}.json`, JSON.stringify(records, null, 1), 'application/json');
});
$('#file-restore').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data)) throw new Error();
    const ids = new Set(records.map((r) => r.id));
    const added = data.filter((r) => r && r.id && r.at && (r.type === 'supp' || r.type === 'gauze') && !ids.has(r.id));
    records.push(...added);
    save();
    renderLog();
    renderSuppHelpers();
    toast(`${added.length}件を復元しました`);
  } catch {
    alert('バックアップファイルを読み込めませんでした');
  }
});

// ===== 起動時 =====
$('#s-at').value = nowLocal();
$('#g-at').value = nowLocal();
renderSuppHelpers();

// 端末がデータを自動削除しないよう永続化を要求
if (navigator.storage && navigator.storage.persist) navigator.storage.persist();

// オフライン対応
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js');
}
