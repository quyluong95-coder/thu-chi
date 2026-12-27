import cfg from './config.js';
const V = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-';
const $ = s => document.querySelector(s), app = $('#app'), nav = $('#nav');
const money = n => n.toLocaleString('vi-VN') + ' đ';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);

const CATS = {
  chi: ['Ăn uống', 'Nhà ở', 'Đi lại', 'Điện nước', 'Con cái', 'Sức khỏe', 'Khác'],
  thu: ['Lương', 'Thưởng', 'Khác']
};
const ICONS = {
  'Ăn uống': '🍜',
  'Nhà ở': '🏠',
  'Đi lại': '🚗',
  'Điện nước': '💡',
  'Con cái': '👶',
  'Sức khỏe': '💊',
  'Lương': '💰',
  'Thưởng': '🎁',
  'Khác': '📝'
};

if (!cfg.apiKey) {
  app.innerHTML = '<div class="c">Chưa có cấu hình Firebase. Mở file config.js và làm theo HUONG_DAN.md.</div>';
  throw 0;
}

const { initializeApp } = await import(V + 'app.js');
const A = await import(V + 'auth.js'), F = await import(V + 'firestore.js');
const fb = initializeApp(cfg), auth = A.getAuth(fb);
const db = F.initializeFirestore(fb, { localCache: F.persistentLocalCache() });

let uid, me, house, tx = [], tab = 'home', month = today().slice(0, 7), edit = null, unsub, unsubH, budget = 0, filterWho = 'all';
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
      <img src="icon.png" alt="Thu chi nhà mình">
      <h1>Thu chi nhà mình</h1>
      <p class="subtitle">Sổ chi tiêu chung của hai vợ chồng</p>
    </div>
    <div class="c">
      <label class="fl">Email</label>
      <input id="e" type="email" placeholder="ten@email.com">
      <label class="fl">Mật khẩu</label>
      <input id="pw" type="password" placeholder="Từ 6 ký tự trở lên">
      <button class="p" id="in">Đăng nhập</button>
      <button class="p secondary" id="up">Tạo tài khoản mới</button>
    </div>`;
  $('#in').onclick = () => run(() => A.signInWithEmailAndPassword(auth, $('#e').value, $('#pw').value));
  $('#up').onclick = () => run(() => A.createUserWithEmailAndPassword(auth, $('#e').value, $('#pw').value));
}

function setup() {
  app.innerHTML = `
    <div class="auth-header">
      <img src="icon.png" alt="Lập nhà mình">
      <h1>Lập nhà mình</h1>
      <p class="subtitle">Chọn vai trò để bắt đầu ghi chép</p>
    </div>
    <div class="c">
      <label class="fl">Bạn là</label>
      <select id="n"><option>Vợ</option><option>Chồng</option></select>
      <button class="p" id="new">Tạo nhà mới</button>
    </div>
    <div class="c">
      <label class="fl">Hoặc nhập mã người kia gửi</label>
      <input id="code" placeholder="Dán mã nhà vào đây">
      <button class="p secondary" id="join">Vào nhà</button>
    </div>`;
  const save = async h => {
    house = h; me = $('#n').value;
    await F.setDoc(F.doc(db, 'users', uid), { name: me, house });
    start();
  };
  $('#new').onclick = () => run(async () => {
    const r = F.doc(F.collection(db, 'houses'));
    await F.setDoc(r, { members: [uid], budget: 0 });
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
    budget = s.data()?.budget || 0;
    if (tab !== 'add') draw();
  });
  unsub = F.onSnapshot(F.collection(db, 'houses', house, 'tx'), s => {
    tx = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.date.localeCompare(a.date));
    if (tab !== 'add') draw();
  }, e => alert(e.code));
}

const sum = (l, t) => l.filter(x => x.type === t).reduce((a, x) => a + x.amount, 0);
const inM = m => tx.filter(x => x.date.startsWith(m));
const shift = (m, k) => {
  let [y, n] = m.split('-').map(Number);
  const d = new Date(Date.UTC(y, n - 1 + k, 1));
  return d.toISOString().slice(0, 7);
};

const item = x => {
  const bc = x.who === 'Chồng' ? 'chong' : (x.who === 'Quỹ chung' ? 'chung' : '');
  return `
  <div class="tx-item" data-id="${x.id}">
    <div class="tx-icon">${ICONS[x.cat] || '📝'}</div>
    <div class="tx-info">
      <div class="tx-title">${esc(x.note || x.cat)}</div>
      <div class="tx-meta">
        <span class="badge ${bc}">${esc(x.who)}</span>
        <span>${x.date.slice(8)}/${x.date.slice(5, 7)}</span>
      </div>
    </div>
    <div class="tx-amt ${x.type}">${x.type === 'thu' ? '+' : '−'}${money(x.amount)}</div>
  </div>`;
};

function draw() {
  const tabs = [
    ['home', '🏠', 'Trang chủ'],
    ['add', '＋', 'Ghi'],
    ['cal', '📅', 'Lịch'],
    ['stat', '📊', 'Thống kê']
  ];
  nav.innerHTML = tabs.map(([k, ic, t]) =>
    `<button data-t="${k}" class="${k === tab ? 'on' : ''}"><span class="ic">${ic}</span><span>${t}</span></button>`
  ).join('');
  nav.querySelectorAll('button').forEach(b => b.onclick = () => { tab = b.dataset.t; edit = null; draw(); });

  if (tab === 'add') return form();

  const l = inM(month), chi = sum(l, 'chi'), thu = sum(l, 'thu');
  const shown = filterWho === 'all' ? l : l.filter(x => x.who === filterWho);

  let h = `
    <div class="month-bar">
      <button class="icon-btn" id="prev" aria-label="Tháng trước">‹</button>
      <b>Tháng ${month.slice(5)}/${month.slice(0, 4)}</b>
      <button class="icon-btn" id="next" aria-label="Tháng sau">›</button>
    </div>`;

  if (tab === 'home') {
    const pct = budget ? Math.min(100, (chi / budget) * 100) : 0;
    const isOver = budget && chi > budget;
    h += `
      <div class="c hero">
        <div class="hero-label">Còn lại tháng này</div>
        <div class="hero-bal">${money(thu - chi)}</div>
        <div class="hero-grid">
          <div class="hero-stat"><small>↙ Tổng thu</small><b>${money(thu)}</b></div>
          <div class="hero-stat"><small>↗ Tổng chi</small><b>${money(chi)}</b></div>
        </div>
      </div>

      <div class="c">
        <div class="bud-head">
          <b>Ngân sách: ${budget ? money(budget) : 'chưa đặt'}</b>
          <button class="bud-link" id="bud">${budget ? 'Sửa' : 'Đặt'}</button>
        </div>
        ${budget ? `
          <div class="progress ${isOver ? 'over' : ''}"><div style="width:${pct}%"></div></div>
          <div class="bud-note ${isOver ? 'over' : ''}">
            ${isOver ? '⚠️ Đã vượt ' + money(chi - budget) : 'Còn được chi ' + money(budget - chi)}
          </div>` : '<div class="bud-note">Đặt hạn mức để dễ theo dõi chi tiêu mỗi tháng.</div>'}
      </div>

      <div class="chips">
        ${[['all', 'Tất cả'], ['Vợ', 'Vợ'], ['Chồng', 'Chồng'], ['Quỹ chung', 'Quỹ chung']].map(([k, t]) =>
          `<button class="chip ${filterWho === k ? 'on' : ''}" data-w="${k}">${t}</button>`
        ).join('')}
      </div>

      <div class="c">
        <div class="section-title">Giao dịch <span>${shown.length} khoản</span></div>
        ${shown.map(item).join('') || '<div class="empty">Chưa có khoản nào.<br>Bấm nút <b>＋ Ghi</b> bên dưới để thêm nhé!</div>'}
      </div>`;
  }

  if (tab === 'cal') {
    const [y, m] = month.split('-').map(Number);
    const first = (new Date(y, m - 1, 1).getDay() + 6) % 7;
    const n = new Date(y, m, 0).getDate();
    const td = today();
    h += '<div class="c"><div class="cal">' +
      ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(d => `<div class="dow">${d}</div>`).join('') +
      '<span></span>'.repeat(first);
    for (let d = 1; d <= n; d++) {
      const ds = `${month}-${String(d).padStart(2, '0')}`;
      const c = sum(l.filter(x => +x.date.slice(8) === d), 'chi');
      h += `<div class="cal-day ${ds === td ? 'today' : ''}">${d}<small>${c ? (c / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 0 }) + 'k' : ''}</small></div>`;
    }
    h += '</div></div>';
  }

  if (tab === 'stat') {
    const bar = (a, v, max) => `
      <div class="stat-row">
        <div class="stat-head"><span>${a}</span><b>${money(v)}</b></div>
        <div class="bar-bg"><div class="bar-fill" style="width:${max ? v / max * 100 : 0}%"></div></div>
      </div>`;
    const catsHtml = CATS.chi
      .map(c => [c, sum(l.filter(x => x.cat === c), 'chi')])
      .filter(x => x[1])
      .sort((a, b) => b[1] - a[1])
      .map(x => bar((ICONS[x[0]] || '') + ' ' + x[0], x[1], chi))
      .join('');

    h += `<div class="c"><div class="section-title">Chi theo danh mục</div>${catsHtml || '<div class="empty">Chưa có khoản chi nào trong tháng.</div>'}</div>`;

    const ms = [-5, -4, -3, -2, -1, 0].map(k => shift(month, k));
    const vs = ms.map(m => sum(inM(m), 'chi'));
    h += `<div class="c"><div class="section-title">6 tháng gần đây</div>${ms.map((m, i) => bar('Tháng ' + m.slice(5), vs[i], Math.max(...vs))).join('')}</div>`;

    h += `
      <div class="c">
        <div class="section-title">Mã mời người kia</div>
        <div class="code-box">${house}</div>
        <button class="p secondary" id="cp">Sao chép mã mời</button>
        <button class="p danger" id="out">Đăng xuất</button>
      </div>`;
  }

  app.innerHTML = h;
  $('#prev').onclick = () => { month = shift(month, -1); draw(); };
  $('#next').onclick = () => { month = shift(month, 1); draw(); };
  app.querySelectorAll('.chip').forEach(c => c.onclick = () => { filterWho = c.dataset.w; draw(); });
  app.querySelectorAll('[data-id]').forEach(r => r.onclick = () => {
    edit = tx.find(x => x.id === r.dataset.id);
    tab = 'add';
    draw();
  });
  if ($('#bud')) $('#bud').onclick = () => {
    const v = prompt('Ngân sách chi mỗi tháng (đ)', budget);
    if (v !== null) run(() => F.updateDoc(F.doc(db, 'houses', house), { budget: +v.replace(/\D/g, '') }));
  };
  if ($('#cp')) $('#cp').onclick = () => {
    navigator.clipboard?.writeText(house);
    $('#cp').textContent = '✓ Đã sao chép!';
    setTimeout(() => $('#cp').textContent = 'Sao chép mã mời', 1500);
  };
  if ($('#out')) $('#out').onclick = () => A.signOut(auth);
}

function form() {
  const x = edit || { type: 'chi', amount: '', cat: 'Ăn uống', who: me, date: today(), note: '' };
  let curType = x.type;
  let curCat = x.cat;
  const opt = (l, s) => l.map(o => `<option ${o === s ? 'selected' : ''}>${o}</option>`).join('');
  const renderCats = () => CATS[curType].map(c =>
    `<button type="button" class="cat-btn ${c === curCat ? 'on' : ''}" data-c="${c}"><span class="em">${ICONS[c] || '📝'}</span><span>${c}</span></button>`
  ).join('');

  app.innerHTML = `
    <h1 style="margin-bottom:14px">${edit ? 'Sửa khoản' : 'Ghi khoản mới'}</h1>
    <div class="c">
      <div class="seg">
        <button type="button" data-ty="chi" class="${curType === 'chi' ? 'on' : ''}">Khoản Chi</button>
        <button type="button" data-ty="thu" class="${curType === 'thu' ? 'on' : ''}">Khoản Thu</button>
      </div>

      <label class="fl">Số tiền (đ)</label>
      <input class="amount-input" id="am" inputmode="numeric" placeholder="0" value="${x.amount ? x.amount.toLocaleString('vi-VN') : ''}">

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
    app.querySelectorAll('.cat-btn').forEach(b => b.onclick = () => {
      curCat = b.dataset.c;
      app.querySelectorAll('.cat-btn').forEach(t => t.classList.toggle('on', t.dataset.c === curCat));
    });
  };
  bindCats();

  app.querySelectorAll('.seg button').forEach(b => b.onclick = () => {
    curType = b.dataset.ty;
    curCat = CATS[curType][0];
    app.querySelectorAll('.seg button').forEach(t => t.classList.toggle('on', t.dataset.ty === curType));
    $('#cat-grid').innerHTML = renderCats();
    bindCats();
  });

  $('#am').oninput = e => {
    const n = +e.target.value.replace(/\D/g, '');
    e.target.value = n ? n.toLocaleString('vi-VN') : '';
  };

  const col = F.collection(db, 'houses', house, 'tx');
  const done = () => { edit = null; tab = 'home'; draw(); };

  $('#save').onclick = () => {
    const amount = +$('#am').value.replace(/\D/g, ''), date = $('#da').value;
    if (!amount || !date) return alert('Hãy nhập số tiền và ngày.');
    const d = { type: curType, amount, cat: curCat, who: $('#wh').value, date, note: $('#no').value.trim() };
    F.setDoc(edit ? F.doc(col, edit.id) : F.doc(col), d).catch(e => alert(e.code));
    month = date.slice(0, 7);
    done();
  };

  if (edit) $('#del').onclick = () => {
    if (confirm('Xóa khoản này?')) {
      F.deleteDoc(F.doc(col, edit.id)).catch(e => alert(e.code));
      done();
    }
  };
}
