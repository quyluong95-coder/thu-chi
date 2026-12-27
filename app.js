import cfg from './config.js';
const V = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-';
const $ = s => document.querySelector(s), app = $('#app'), nav = $('#nav');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);

const APP_NAME = 'Sổ Thu Chi HQ';
const DEFAULT_CATS = {
  chi: [
    ['Ăn uống', '🍜'],
    ['Ăn vặt', '🍔'],
    ['Đi lại', '🚆'],
    ['Xăng', '⛽'],
    ['Tiền điện', '💡'],
    ['Tiền nhà', '🏠'],
    ['Chi phí sinh hoạt', '🧾'],
    ['Mua sắm', '🛍️'],
    ['Phí liên lạc', '📱'],
    ['Y tế', '💊'],
    ['Con cái', '👶'],
    ['Khác', '📝']
  ],
  thu: [
    ['Lương', '💰'],
    ['Thưởng', '🎁'],
    ['Khác', '📝']
  ]
};
const THEMES = [
  ['pink', 'Hồng', '#D93872'],
  ['ocean', 'Xanh', '#1D6FD8'],
  ['emerald', 'Ngọc', '#0F8A63'],
  ['amber', 'Cam', '#C86D14'],
  ['plum', 'Tím', '#7842C4']
];
const COLORS = ['#D93872', '#1D6FD8', '#0F8A63', '#C86D14', '#7842C4', '#EC4899', '#14B8A6', '#F59E0B', '#64748B'];

const PREF_KEY = 'so_thu_chi_hq_prefs_v2';
const REC_KEY = 'so_thu_chi_hq_recurring_v2';
const CAT_KEY = 'so_thu_chi_hq_cats_v1';

const loadPrefs = () => { try { return JSON.parse(localStorage.getItem(PREF_KEY) || '{}'); } catch { return {}; } };
const loadRec = () => { try { return JSON.parse(localStorage.getItem(REC_KEY) || '[]'); } catch { return []; } };
const saveRec = list => localStorage.setItem(REC_KEY, JSON.stringify(list));

const loadCats = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(CAT_KEY) || 'null');
    if (raw && Array.isArray(raw.chi) && raw.chi.length && Array.isArray(raw.thu) && raw.thu.length) return raw;
  } catch {}
  return JSON.parse(JSON.stringify(DEFAULT_CATS));
};
let cats = loadCats();
const saveCats = () => localStorage.setItem(CAT_KEY, JSON.stringify(cats));

const catList = ty => (cats[ty] || []).map(x => x[0]);
const catIcon = (ty, name) => {
  const found = (cats[ty] || []).find(x => x[0] === name);
  if (found) return found[1];
  const other = [...(cats.chi || []), ...(cats.thu || [])].find(x => x[0] === name);
  return other ? other[1] : '📝';
};

let prefs = Object.assign({ theme: 'pink', dark: false, ledger: 'VND' }, loadPrefs());
const applyPrefs = () => {
  document.body.dataset.theme = prefs.theme || 'pink';
  document.body.dataset.dark = prefs.dark ? '1' : '0';
  localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
};
applyPrefs();

const money = (n, cur = prefs.ledger) => cur === 'JPY'
  ? Math.round(n || 0).toLocaleString('ja-JP') + ' ¥'
  : Math.round(n || 0).toLocaleString('vi-VN') + ' đ';

if (!cfg.apiKey) {
  app.innerHTML = '<div class="c">Chưa có cấu hình Firebase. Mở file config.js và làm theo HUONG_DAN.md.</div>';
  throw 0;
}

const { initializeApp } = await import(V + 'app.js');
const A = await import(V + 'auth.js'), F = await import(V + 'firestore.js');
const fb = initializeApp(cfg), auth = A.getAuth(fb);
const db = F.initializeFirestore(fb, { localCache: F.persistentLocalCache() });

let uid, me, house, tx = [], tab = 'home', month = today().slice(0, 7), selectedDate = today();
let edit = null, presetDate = null, unsub, unsubH, budgets = { VND: 0, JPY: 0 };
let filterWho = 'all', searchText = '', statType = 'chi', managingCats = false;

const run = async f => { try { await f() } catch (e) { alert('Không thực hiện được: ' + (e.code || e.message)) } };

A.onAuthStateChanged(auth, u => run(async () => {
  unsub?.(); unsubH?.(); nav.hidden = true; tx = [];
  if (!u) return login();
  uid = u.uid;
  const s = await F.getDoc(F.doc(db, 'users', uid));
  if (!s.exists()) return setup();
  ({ name: me, house } = s.data());
  start();
}));

function login() {
  app.innerHTML = `
    <div class="auth-header">
      <img src="icon.png" alt="${APP_NAME}">
      <h1>${APP_NAME}</h1>
      <p class="subtitle">Sổ chi tiêu chung — 2 luồng VN (đ) & Nhật (¥)</p>
    </div>
    <div class="c">
      <label class="fl">Email</label>
      <input id="e" type="email" placeholder="ten@email.com">
      <label class="fl">Mật khẩu</label>
      <input id="pw" type="password" placeholder="Từ 6 ký tự trở lên">
      <button class="p" id="in">Đăng nhập</button>
      <button class="p secondary" id="up">Tạo tài khoản mới</button>
    </div>
    <div class="app-footer">© 2026 Quy Luong · Sổ Thu Chi HQ</div>`;
  $('#in').onclick = () => run(() => A.signInWithEmailAndPassword(auth, $('#e').value, $('#pw').value));
  $('#up').onclick = () => run(() => A.createUserWithEmailAndPassword(auth, $('#e').value, $('#pw').value));
}

function setup() {
  app.innerHTML = `
    <div class="auth-header">
      <img src="icon.png" alt="Lập sổ">
      <h1>Lập sổ ${APP_NAME}</h1>
      <p class="subtitle">Chọn vai trò để bắt đầu ghi chép</p>
    </div>
    <div class="c">
      <label class="fl">Bạn là</label>
      <select id="n"><option>Vợ</option><option>Chồng</option></select>
      <button class="p" id="new">Tạo sổ mới</button>
    </div>
    <div class="c">
      <label class="fl">Hoặc nhập mã mời người kia gửi</label>
      <input id="code" placeholder="Dán mã sổ vào đây">
      <button class="p secondary" id="join">Vào sổ</button>
    </div>`;
  const save = async h => {
    house = h; me = $('#n').value;
    await F.setDoc(F.doc(db, 'users', uid), { name: me, house });
    start();
  };
  $('#new').onclick = () => run(async () => {
    const r = F.doc(F.collection(db, 'houses'));
    await F.setDoc(r, { members: [uid], budget: 0, budgets: { VND: 0, JPY: 0 } });
    await save(r.id);
  });
  $('#join').onclick = () => run(async () => {
    const h = $('#code').value.trim();
    await F.updateDoc(F.doc(db, 'houses', h), { members: F.arrayUnion(uid) });
    await save(h);
  });
}

function start() {
  nav.hidden = false;
  unsubH = F.onSnapshot(F.doc(db, 'houses', house), s => {
    const d = s.data() || {};
    budgets = Object.assign({ VND: d.budget || 0, JPY: 0 }, d.budgets || {});
    if (tab !== 'add') draw();
  });
  unsub = F.onSnapshot(F.collection(db, 'houses', house, 'tx'), s => {
    tx = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.date.localeCompare(a.date));
    if (tab !== 'add') draw();
  }, e => alert(e.code));
}

const curLedger = () => prefs.ledger === 'JPY' ? 'JPY' : 'VND';
const ledgerTx = () => tx.filter(x => (x.currency || 'VND') === curLedger());
const sum = (l, t) => l.filter(x => x.type === t).reduce((a, x) => a + x.amount, 0);
const inM = (list, m) => list.filter(x => x.date.startsWith(m));
const shift = (m, k) => {
  let [y, n] = m.split('-').map(Number);
  const d = new Date(Date.UTC(y, n - 1 + k, 1));
  return d.toISOString().slice(0, 7);
};
const fmtShort = (n, cur) => {
  if (!n) return '';
  if (cur === 'JPY') {
    if (Math.abs(n) >= 1e4) return (n / 1e4).toFixed(1).replace('.', ',') + 'm';
    return Math.round(n).toLocaleString('ja-JP');
  }
  if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(1).replace('.', ',') + 'M';
  return Math.round(n / 1000).toLocaleString('vi-VN') + 'k';
};
const fmtDateVi = ds => {
  const [y, m, d] = ds.split('-').map(Number);
  const dow = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][new Date(y, m - 1, d).getDay()];
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y} (${dow})`;
};

const item = x => {
  const bc = x.who === 'Chồng' ? 'chong' : (x.who === 'Quỹ chung' ? 'chung' : '');
  const cur = x.currency || curLedger();
  return `
  <div class="tx-item" data-id="${x.id}">
    <div class="tx-icon">${catIcon(x.type || 'chi', x.cat)}</div>
    <div class="tx-info">
      <div class="tx-title">${esc(x.note || x.cat)}</div>
      <div class="tx-meta">
        <span class="badge ${bc}">${esc(x.who)}</span>
        <span>${esc(x.cat)}</span>
        <span>${x.date.slice(8)}/${x.date.slice(5, 7)}</span>
      </div>
    </div>
    <div class="tx-amt ${x.type}">${x.type === 'thu' ? '+' : '−'}${money(x.amount, cur)}</div>
  </div>`;
};

function draw() {
  const tabs = [['home', '🏠', 'Trang chủ'], ['add', '＋', 'Ghi'], ['cal', '📅', 'Lịch'], ['stat', '📊', 'Thống kê']];
  nav.innerHTML = tabs.map(([k, ic, t]) =>
    `<button data-t="${k}" class="${k === tab ? 'on' : ''}"><span class="ic">${ic}</span><span>${t}</span></button>`
  ).join('');
  nav.querySelectorAll('button').forEach(b => b.onclick = () => { tab = b.dataset.t; edit = null; presetDate = null; managingCats = false; draw(); });

  if (tab === 'add') return form();

  const cur = curLedger();
  const baseAll = ledgerTx();
  const l = inM(baseAll, month), chi = sum(l, 'chi'), thu = sum(l, 'thu');
  const budget = budgets[cur] || 0;
  const byWho = filterWho === 'all' ? l : l.filter(x => x.who === filterWho);
  const q = searchText.trim().toLowerCase();
  const shown = q
    ? byWho.filter(x => (x.note || '').toLowerCase().includes(q) || (x.cat || '').toLowerCase().includes(q) || (x.who || '').toLowerCase().includes(q))
    : byWho;

  let h = `
    <div class="top-brand">
      <div class="brand-left">
        <img src="icon.png" alt="Logo ${APP_NAME}">
        <div style="min-width:0">
          <div class="brand-title">${APP_NAME}</div>
          <div class="brand-sub">Bạn là ${esc(me || 'Thành viên')} · ${cur === 'JPY' ? 'Sổ Nhật (¥)' : 'Sổ VN (đ)'}</div>
        </div>
      </div>
      <div class="sync-pill">Realtime</div>
    </div>

    <div class="ledger-switch">
      <button type="button" class="ledger-btn ${cur === 'VND' ? 'on' : ''}" data-led="VND">🇻🇳 Sổ VN (đ)</button>
      <button type="button" class="ledger-btn ${cur === 'JPY' ? 'on' : ''}" data-led="JPY">🇯🇵 Sổ Nhật (¥)</button>
    </div>

    <div class="month-bar">
      <button class="icon-btn" id="prev" aria-label="Tháng trước">‹</button>
      <b>Tháng ${month.slice(5)}/${month.slice(0, 4)}</b>
      <button class="icon-btn" id="next" aria-label="Tháng sau">›</button>
    </div>`;

  if (tab === 'home') {
    const pctRaw = budget ? (chi / budget) * 100 : 0;
    const pct = Math.min(100, pctRaw);
    const isOver = budget && chi > budget;
    h += `
      <div class="c hero">
        <div class="hero-label">Còn lại tháng này (${cur === 'JPY' ? 'Yên Nhật' : 'Việt Nam Đồng'})</div>
        <div class="hero-bal">${money(thu - chi, cur)}</div>
        <div class="hero-grid">
          <div class="hero-stat"><small>↙ Tổng thu</small><b>${money(thu, cur)}</b></div>
          <div class="hero-stat"><small>↗ Tổng chi</small><b>${money(chi, cur)}</b></div>
        </div>
      </div>

      <div class="c">
        <div class="bud-head">
          <b>Ngân sách ${cur}: ${budget ? money(budget, cur) : 'chưa đặt'}</b>
          <button class="bud-link" id="bud">${budget ? 'Sửa' : 'Đặt'}</button>
        </div>
        ${budget ? `
          <div class="progress ${isOver ? 'over' : ''}"><div style="width:${pct}%"></div></div>
          <div class="bud-note ${isOver ? 'over' : ''}">
            Đã chi ${pctRaw.toFixed(0)}% · ${isOver ? 'Đã vượt ' + money(chi - budget, cur) : 'Còn được chi ' + money(budget - chi, cur)}
          </div>` : '<div class="bud-note">Đặt hạn mức riêng cho luồng ' + cur + '.</div>'}
      </div>

      <input class="search-box" id="q" placeholder="Tìm theo ghi chú, danh mục hoặc người chi..." value="${esc(searchText)}">

      <div class="chips">
        ${[['all', 'Tất cả'], ['Vợ', 'Vợ'], ['Chồng', 'Chồng'], ['Quỹ chung', 'Quỹ chung']].map(([k, t]) =>
          `<button class="chip ${filterWho === k ? 'on' : ''}" data-w="${k}">${t}</button>`
        ).join('')}
      </div>

      <div class="c">
        <div class="section-title">Giao dịch ${cur} <span>${shown.length} khoản</span></div>
        ${shown.map(item).join('') || '<div class="empty">Chưa có khoản nào ở sổ này.<br>Bấm nút <b>＋ Ghi</b> bên dưới để thêm.</div>'}
      </div>`;
  }

  if (tab === 'cal') {
    const [y, m] = month.split('-').map(Number);
    const first = (new Date(y, m - 1, 1).getDay() + 6) % 7;
    const n = new Date(y, m, 0).getDate();
    const td = today();
    if (!selectedDate.startsWith(month)) selectedDate = td.startsWith(month) ? td : `${month}-01`;
    const calBase = filterWho === 'all' ? l : l.filter(x => x.who === filterWho);
    const cThu = sum(calBase, 'thu'), cChi = sum(calBase, 'chi'), net = cThu - cChi;

    h += `
      <div class="chips">
        ${[['all', 'Tất cả'], ['Vợ', 'Vợ'], ['Chồng', 'Chồng'], ['Quỹ chung', 'Quỹ chung']].map(([k, t]) =>
          `<button class="chip ${filterWho === k ? 'on' : ''}" data-w="${k}">${t}</button>`
        ).join('')}
      </div>
      <div class="cal-summary">
        <div class="cal-sum-box thu"><small>Thu tháng</small><b>+${money(cThu, cur)}</b></div>
        <div class="cal-sum-box chi"><small>Chi tháng</small><b>−${money(cChi, cur)}</b></div>
        <div class="cal-sum-box net"><small>Tổng kết</small><b>${net >= 0 ? '+' : '−'}${money(Math.abs(net), cur)}</b></div>
      </div>
      <div class="c"><div class="cal">
        ${['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(d => `<div class="dow">${d}</div>`).join('')}
        ${'<div class="cal-empty"></div>'.repeat(first)}`;
    for (let d = 1; d <= n; d++) {
      const ds = `${month}-${String(d).padStart(2, '0')}`;
      const dayTx = calBase.filter(x => x.date === ds);
      const dayThu = sum(dayTx, 'thu'), dayChi = sum(dayTx, 'chi');
      const cls = ['cal-day'];
      if (ds === td) cls.push('today');
      if (ds === selectedDate) cls.push('selected');
      h += `<button type="button" class="${cls.join(' ')}" data-date="${ds}">
        <span>${d}</span>
        ${dayThu ? `<small class="c-thu">+${fmtShort(dayThu, cur)}</small>` : ''}
        ${dayChi ? `<small class="c-chi">−${fmtShort(dayChi, cur)}</small>` : ''}
      </button>`;
    }
    h += '</div></div>';
    const dayList = calBase.filter(x => x.date === selectedDate);
    h += `
      <div class="c">
        <div class="day-header">
          <div>
            <b>${fmtDateVi(selectedDate)}</b>
            <div class="day-totals">
              <span class="t-thu">Thu +${money(sum(dayList, 'thu'), cur)}</span>
              <span class="t-chi">Chi −${money(sum(dayList, 'chi'), cur)}</span>
            </div>
          </div>
          <button type="button" class="day-add-btn" id="add-day">+ Ghi ngày này</button>
        </div>
        ${dayList.map(item).join('') || '<div class="empty">Ngày này chưa có khoản thu chi nào.</div>'}
      </div>`;
  }

  if (tab === 'stat') {
    const base = filterWho === 'all' ? l : l.filter(x => x.who === filterWho);
    const total = sum(base, statType);
    const rows = catList(statType).map(c => [c, sum(base.filter(x => x.cat === c), statType)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
    let acc = 0;
    const segs = rows.map(([, v], i) => {
      const s = total ? (acc / total) * 100 : 0; acc += v; const e = total ? (acc / total) * 100 : 0;
      return `${COLORS[i % COLORS.length]} ${s.toFixed(1)}% ${e.toFixed(1)}%`;
    });
    const grad = segs.length ? `conic-gradient(${segs.join(', ')})` : 'var(--bg)';

    h += `
      <div class="seg">
        <button type="button" data-st="chi" class="${statType === 'chi' ? 'on' : ''}">Báo cáo Chi</button>
        <button type="button" data-st="thu" class="${statType === 'thu' ? 'on' : ''}">Báo cáo Thu</button>
      </div>
      <div class="c">
        <div class="section-title">Tỷ trọng (${cur}) <span>${money(total, cur)}</span></div>
        ${rows.length ? `
          <div class="donut-wrap">
            <div class="donut" style="background:${grad}" data-pct="${statType === 'chi' ? 'Chi' : 'Thu'}"></div>
            <div class="legend">${rows.map(([c, v], i) => `<div class="legend-row"><span><i class="legend-dot" style="background:${COLORS[i % COLORS.length]}"></i>${catIcon(statType, c)} ${esc(c)}</span><b>${(total ? (v / total) * 100 : 0).toFixed(1)}%</b></div>`).join('')}</div>
          </div>` : '<div class="empty">Chưa có dữ liệu trong tháng này.</div>'}
      </div>`;

    const ms = [-5, -4, -3, -2, -1, 0].map(k => shift(month, k));
    const vs = ms.map(m => sum(inM(baseAll, m), statType));
    const maxV = Math.max(...vs, 1);
    h += `<div class="c"><div class="section-title">6 tháng gần đây (${cur})</div>` +
      ms.map((m, i) => `<div class="stat-row"><div class="stat-head"><span>Tháng ${m.slice(5)}</span><b>${money(vs[i], cur)}</b></div><div class="bar-bg"><div class="bar-fill" style="width:${(vs[i] / maxV) * 100}%"></div></div></div>`).join('') + `</div>`;

    const recs = loadRec().filter(r => (r.currency || 'VND') === cur);
    h += `
      <div class="c">
        <div class="section-title">Khoản cố định (${cur}) <span>${recs.length} mục</span></div>
        ${recs.length ? recs.map(r => `
          <div class="rec-row">
            <div>
              <b>${esc(r.title)}</b>
              <div class="tx-meta"><span>${r.type === 'thu' ? 'Thu' : 'Chi'} · ${esc(r.cat)} · ${esc(r.who)}</span></div>
              <div class="tx-amt ${r.type}">${r.type === 'thu' ? '+' : '−'}${money(r.amount, cur)}</div>
            </div>
            <div class="rec-actions">
              <button type="button" class="mini-btn" data-apply="${esc(r.title)}">Ghi tháng này</button>
              <button type="button" class="mini-btn del" data-delrec="${esc(r.title)}">Xóa</button>
            </div>
          </div>`).join('') : '<div class="empty">Chưa có khoản cố định cho luồng ' + cur + '.</div>'}
        <button type="button" class="p secondary" id="add-rec">+ Thêm khoản cố định (${cur})</button>
      </div>

      <div class="c">
        <div class="section-title">Bảng màu & Xuất báo cáo</div>
        <div class="theme-grid">
          ${THEMES.map(([k, t, hex]) => `<button type="button" class="theme-btn ${prefs.theme === k ? 'on' : ''}" data-th="${k}"><span class="theme-dot" style="background:${hex}"></span><span>${t}</span></button>`).join('')}
        </div>
        <button type="button" class="p secondary" id="dark-btn">${prefs.dark ? 'Tắt chế độ tối' : 'Bật chế độ tối'}</button>
        <button type="button" class="p secondary" id="print-btn">In / Lưu báo cáo PDF</button>
      </div>

      <div class="c">
        <div class="section-title">Mã mời người kia</div>
        <div class="code-box">${house}</div>
        <button class="p secondary" id="cp">Sao chép mã mời</button>
        <button class="p danger" id="out">Đăng xuất</button>
      </div>
      <div class="c about-card">
        <div class="section-title">Giới thiệu</div>
        <div><b>Sổ Thu Chi HQ</b> · 2 luồng độc lập VN (đ) & Nhật (¥) qua Firebase.</div>
        <div>Tùy biến danh mục thu/chi trực tiếp trên app.</div>
      </div>
      <div class="app-footer">© 2026 Quy Luong · quyluong95-coder</div>`;
  }

  app.innerHTML = h;

  app.querySelectorAll('.ledger-btn').forEach(b => b.onclick = () => { prefs.ledger = b.dataset.led; applyPrefs(); draw(); });
  $('#prev').onclick = () => { month = shift(month, -1); selectedDate = today().startsWith(month) ? today() : `${month}-01`; draw(); };
  $('#next').onclick = () => { month = shift(month, 1); selectedDate = today().startsWith(month) ? today() : `${month}-01`; draw(); };
  if ($('#q')) $('#q').oninput = e => { searchText = e.target.value; draw(); };
  app.querySelectorAll('.chip').forEach(c => c.onclick = () => { filterWho = c.dataset.w; draw(); });
  app.querySelectorAll('[data-date]').forEach(btn => btn.onclick = () => { selectedDate = btn.dataset.date; draw(); });
  if ($('#add-day')) $('#add-day').onclick = () => { edit = null; presetDate = selectedDate; tab = 'add'; draw(); };
  app.querySelectorAll('[data-id]').forEach(r => r.onclick = () => { edit = tx.find(x => x.id === r.dataset.id); tab = 'add'; draw(); });
  if ($('#bud')) $('#bud').onclick = () => {
    const v = prompt(`Ngân sách ${cur} mỗi tháng`, budget);
    if (v !== null) {
      const nextBud = Object.assign({}, budgets, { [cur]: +v.replace(/\D/g, '') });
      run(() => F.updateDoc(F.doc(db, 'houses', house), { budgets: nextBud }));
    }
  };
  app.querySelectorAll('[data-st]').forEach(b => b.onclick = () => { statType = b.dataset.st; draw(); });
  app.querySelectorAll('[data-th]').forEach(b => b.onclick = () => { prefs.theme = b.dataset.th; applyPrefs(); draw(); });
  if ($('#dark-btn')) $('#dark-btn').onclick = () => { prefs.dark = !prefs.dark; applyPrefs(); draw(); };
  if ($('#print-btn')) $('#print-btn').onclick = () => window.print();

  if ($('#add-rec')) $('#add-rec').onclick = () => {
    const title = prompt(`Tên khoản cố định (${cur})`);
    if (!title) return;
    const amount = +(prompt(`Số tiền (${cur})`) || '').replace(/\D/g, '');
    if (!amount) return alert('Số tiền chưa hợp lệ.');
    const type = confirm('Bấm OK nếu là Khoản Chi, Cancel nếu là Khoản Thu') ? 'chi' : 'thu';
    const recs = loadRec();
    recs.push({ title: title.trim(), amount, type, cat: catList(type)[0] || 'Khác', who: 'Quỹ chung', currency: cur });
    saveRec(recs); draw();
  };
  app.querySelectorAll('[data-apply]').forEach(b => b.onclick = () => {
    const r = loadRec().find(x => x.title === b.dataset.apply && (x.currency || 'VND') === cur);
    if (!r) return;
    const d = { type: r.type, amount: r.amount, cat: r.cat, who: r.who, currency: cur, date: `${month}-01`, note: r.title };
    F.setDoc(F.doc(F.collection(db, 'houses', house, 'tx')), d).catch(e => alert(e.code));
    alert('Đã ghi khoản cố định vào ngày 01/' + month.slice(5));
  });
  app.querySelectorAll('[data-delrec]').forEach(b => b.onclick = () => {
    const recs = loadRec().filter(x => !(x.title === b.dataset.delrec && (x.currency || 'VND') === cur));
    saveRec(recs); draw();
  });
  if ($('#cp')) $('#cp').onclick = () => { navigator.clipboard?.writeText(house); $('#cp').textContent = '✓ Đã sao chép!'; setTimeout(() => $('#cp').textContent = 'Sao chép mã mời', 1500); };
  if ($('#out')) $('#out').onclick = () => A.signOut(auth);
}

function form() {
  const cur = curLedger();
  const x = edit || { type: 'chi', amount: '', cat: catList('chi')[0] || 'Ăn uống', who: me, currency: cur, date: presetDate || today(), note: '' };
  let curType = x.type;
  let curCat = catList(curType).includes(x.cat) ? x.cat : (catList(curType)[0] || 'Khác');
  let expr = x.amount ? String(x.amount) : '';

  const opt = (l, s) => l.map(o => `<option ${o === s ? 'selected' : ''}>${o}</option>`).join('');
  const renderCats = () => (cats[curType] || []).map(([name, em]) =>
    `<button type="button" class="cat-btn ${name === curCat ? 'on' : ''}" data-c="${esc(name)}"><span class="em">${esc(em)}</span><span>${esc(name)}</span></button>`
  ).join('') + `<button type="button" class="cat-btn edit-cat" id="open-cat-mgr"><span class="em">＋</span><span>Sửa/Thêm</span></button>`;

  const evalExpr = raw => {
    const clean = String(raw).replace(/[^0-9+\-*/().]/g, '');
    if (!clean) return 0;
    try { const val = Function(`"use strict";return (${clean})`)(); return Number.isFinite(val) && val > 0 ? Math.round(val) : 0; } catch { return 0; }
  };

  if (managingCats) {
    const list = cats[curType] || [];
    app.innerHTML = `
      <h1 style="margin-bottom:14px">Sửa / Thêm danh mục (${curType === 'chi' ? 'Chi' : 'Thu'})</h1>
      <div class="c">
        <div class="seg">
          <button type="button" data-mty="chi" class="${curType === 'chi' ? 'on' : ''}">Danh mục Chi</button>
          <button type="button" data-mty="thu" class="${curType === 'thu' ? 'on' : ''}">Danh mục Thu</button>
        </div>
        <button type="button" class="p" id="add-cat-btn">+ Thêm mục mới</button>
        <div style="margin-top:12px">
          ${list.map(([name, em], idx) => `
            <div class="cat-mgr-row">
              <div class="cat-mgr-left">
                <span style="font-size:22px">${esc(em)}</span>
                <b>${esc(name)}</b>
              </div>
              <div class="rec-actions">
                <button type="button" class="mini-btn" data-ren="${idx}">Sửa</button>
                <button type="button" class="mini-btn del" data-rm="${idx}">Xóa</button>
              </div>
            </div>`).join('')}
        </div>
        <button type="button" class="p secondary" id="reset-cat-btn">Khôi phục mặc định</button>
        <button type="button" class="p" id="done-cat-btn">Xong & quay lại ghi</button>
      </div>`;

    app.querySelectorAll('[data-mty]').forEach(b => b.onclick = () => { curType = b.dataset.mty; curCat = catList(curType)[0] || 'Khác'; form(); });
    $('#add-cat-btn').onclick = () => {
      const name = prompt('Tên danh mục mới (ví dụ: Ga/Internet, Gym...)');
      if (!name || !name.trim()) return;
      const em = (prompt('Icon emoji (ví dụ: 📶, 🏋️, 🐾)', '📌') || '📌').trim();
      cats[curType].push([name.trim(), em]);
      curCat = name.trim();
      saveCats(); form();
    };
    app.querySelectorAll('[data-ren]').forEach(b => b.onclick = () => {
      const idx = +b.dataset.ren;
      const [oldName, oldEm] = cats[curType][idx];
      const name = prompt('Đổi tên danh mục', oldName);
      if (!name || !name.trim()) return;
      const em = (prompt('Đổi icon emoji', oldEm) || oldEm).trim();
      cats[curType][idx] = [name.trim(), em];
      if (curCat === oldName) curCat = name.trim();
      saveCats(); form();
    });
    app.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => {
      const idx = +b.dataset.rm;
      if (cats[curType].length <= 1) return alert('Cần giữ ít nhất 1 danh mục.');
      if (!confirm('Xóa danh mục này?')) return;
      const [removed] = cats[curType].splice(idx, 1);
      if (curCat === removed) curCat = cats[curType][0][0];
      saveCats(); form();
    });
    $('#reset-cat-btn').onclick = () => {
      if (!confirm('Khôi phục danh mục mặc định?')) return;
      cats = JSON.parse(JSON.stringify(DEFAULT_CATS));
      curCat = catList(curType)[0] || 'Khác';
      saveCats(); form();
    };
    $('#done-cat-btn').onclick = () => { managingCats = false; form(); };
    return;
  }

  app.innerHTML = `
    <h1 style="margin-bottom:14px">${edit ? 'Sửa khoản' : 'Ghi khoản mới'} (${cur === 'JPY' ? '🇯🇵 ¥' : '🇻🇳 đ'})</h1>
    <div class="c">
      <div class="seg">
        <button type="button" data-ty="chi" class="${curType === 'chi' ? 'on' : ''}">Khoản Chi</button>
        <button type="button" data-ty="thu" class="${curType === 'thu' ? 'on' : ''}">Khoản Thu</button>
      </div>
      <label class="fl">Số tiền (${cur === 'JPY' ? '¥' : 'đ'}) — hỗ trợ máy tính</label>
      <input class="amount-input" id="am" inputmode="numeric" placeholder="0" value="${x.amount ? x.amount.toLocaleString(cur === 'JPY' ? 'ja-JP' : 'vi-VN') : ''}">
      <div class="calc-pad" id="calc">
        ${['7','8','9','+','4','5','6','-','1','2','3','×','AC','0','Del','='].map(k => `<button type="button" class="calc-btn ${['+','-','×'].includes(k)?'op':(k==='='?'eq':'')}" data-k="${k}">${k}</button>`).join('')}
      </div>
      <label class="fl">Danh mục</label>
      <div class="cat-grid" id="cat-grid">${renderCats()}</div>
      <label class="fl">Người thực hiện</label>
      <select id="wh">${opt(['Vợ', 'Chồng', 'Quỹ chung'], x.who)}</select>
      <label class="fl">Ngày</label>
      <input id="da" type="date" value="${x.date}">
      <label class="fl">Ghi chú</label>
      <input id="no" placeholder="Ví dụ: Đi siêu thị, tiền điện..." value="${esc(x.note)}">
      <button class="p" id="save">Lưu khoản này</button>
      ${edit ? '<button class="p danger" id="del">Xóa khoản này</button>' : ''}
    </div>`;

  const bindCats = () => {
    app.querySelectorAll('.cat-btn[data-c]').forEach(b => b.onclick = () => {
      curCat = b.dataset.c;
      app.querySelectorAll('.cat-btn[data-c]').forEach(t => t.classList.toggle('on', t.dataset.c === curCat));
    });
    const mgr = $('#open-cat-mgr');
    if (mgr) mgr.onclick = () => { managingCats = true; form(); };
  };
  bindCats();

  app.querySelectorAll('.seg button').forEach(b => b.onclick = () => {
    curType = b.dataset.ty;
    curCat = catList(curType)[0] || 'Khác';
    app.querySelectorAll('.seg button').forEach(t => t.classList.toggle('on', t.dataset.ty === curType));
    $('#cat-grid').innerHTML = renderCats();
    bindCats();
  });

  const am = $('#am');
  am.oninput = e => { expr = e.target.value; const n = +e.target.value.replace(/\D/g, ''); e.target.value = n ? n.toLocaleString(cur === 'JPY' ? 'ja-JP' : 'vi-VN') : ''; };
  app.querySelectorAll('#calc button').forEach(b => b.onclick = () => {
    const k = b.dataset.k;
    if (k === 'AC') { expr = ''; am.value = ''; return; }
    if (k === 'Del') { expr = expr.slice(0, -1); am.value = expr; return; }
    if (k === '=') { const v = evalExpr(expr.replace(/×/g, '*')); expr = v ? String(v) : ''; am.value = v ? v.toLocaleString(cur === 'JPY' ? 'ja-JP' : 'vi-VN') : ''; return; }
    if (/[0-9]/.test(k) && !/[+\-*/×]/.test(expr)) { const n = +((expr.replace(/\D/g, '') || '') + k); expr = String(n); am.value = n.toLocaleString(cur === 'JPY' ? 'ja-JP' : 'vi-VN'); return; }
    expr = (expr || String(+am.value.replace(/\D/g, '') || '')) + (k === '×' ? '*' : k); am.value = expr;
  });

  const col = F.collection(db, 'houses', house, 'tx');
  const done = () => { edit = null; presetDate = null; managingCats = false; tab = 'home'; draw(); };
  $('#save').onclick = () => {
    const rawAm = am.value;
    const amount = /[+\-*/×]/.test(rawAm) ? evalExpr(rawAm.replace(/×/g, '*')) : +rawAm.replace(/\D/g, '');
    const date = $('#da').value;
    if (!amount || !date) return alert('Hãy nhập số tiền và ngày.');
    const d = { type: curType, amount, cat: curCat, who: $('#wh').value, currency: edit?.currency || cur, date, note: $('#no').value.trim() };
    F.setDoc(edit ? F.doc(col, edit.id) : F.doc(col), d).catch(e => alert(e.code));
    month = date.slice(0, 7); selectedDate = date; done();
  };
  if (edit) $('#del').onclick = () => { if (confirm('Xóa khoản này?')) { F.deleteDoc(F.doc(col, edit.id)).catch(e => alert(e.code)); done(); } };
}
