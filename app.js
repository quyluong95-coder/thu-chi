import cfg from './config.js';
const V='https://www.gstatic.com/firebasejs/10.12.2/firebase-';
const $=s=>document.querySelector(s), app=$('#app'), nav=$('#nav');
const money=n=>n.toLocaleString('vi-VN')+' đ';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const today=()=>new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10);
const CATS={chi:['Ăn uống','Nhà ở','Đi lại','Điện nước','Con cái','Sức khỏe','Khác'],thu:['Lương','Thưởng','Khác']};
if(!cfg.apiKey){app.textContent='Chưa có cấu hình Firebase. Mở file config.js và làm theo HUONG_DAN.md.';throw 0}
const {initializeApp}=await import(V+'app.js');
const A=await import(V+'auth.js'), F=await import(V+'firestore.js');
const fb=initializeApp(cfg), auth=A.getAuth(fb);
const db=F.initializeFirestore(fb,{localCache:F.persistentLocalCache()});
let uid,me,house,tx=[],tab='home',month=today().slice(0,7),edit=null,unsub,unsubH,budget=0;
const run=async f=>{try{await f()}catch(e){alert('Không thực hiện được: '+(e.code||e.message))}};

A.onAuthStateChanged(auth,u=>run(async()=>{
  unsub?.();unsubH?.();nav.hidden=true;tx=[];
  if(!u)return login();
  uid=u.uid;
  const s=await F.getDoc(F.doc(db,'users',uid));
  if(!s.exists())return setup();
  ({name:me,house}=s.data());start();
}));
function login(){
  app.innerHTML=`<h1>Thu chi nhà mình</h1><input id="e" type="email" placeholder="Email"><input id="pw" type="password" placeholder="Mật khẩu (từ 6 ký tự)"><button class="p" id="in">Đăng nhập</button><button class="p" id="up">Tạo tài khoản mới</button>`;
  $('#in').onclick=()=>run(()=>A.signInWithEmailAndPassword(auth,$('#e').value,$('#pw').value));
  $('#up').onclick=()=>run(()=>A.createUserWithEmailAndPassword(auth,$('#e').value,$('#pw').value));
}
function setup(){
  app.innerHTML=`<h1>Lập nhà mình</h1><select id="n"><option>Vợ</option><option>Chồng</option></select><button class="p" id="new">Tạo nhà mới</button><div class="c">Hoặc nhập mã người kia gửi<input id="code"><button class="p" id="join">Vào nhà</button></div>`;
  const save=async h=>{house=h;me=$('#n').value;await F.setDoc(F.doc(db,'users',uid),{name:me,house});start()};
  $('#new').onclick=()=>run(async()=>{const r=F.doc(F.collection(db,'houses'));await F.setDoc(r,{members:[uid],budget:0});await save(r.id)});
  $('#join').onclick=()=>run(async()=>{const h=$('#code').value.trim();await F.updateDoc(F.doc(db,'houses',h),{members:F.arrayUnion(uid)});await save(h)});
}
function start(){
  nav.hidden=false;
  unsubH=F.onSnapshot(F.doc(db,'houses',house),s=>{budget=s.data()?.budget||0;if(tab!=='add')draw()});
  unsub=F.onSnapshot(F.collection(db,'houses',house,'tx'),s=>{tx=s.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>b.date.localeCompare(a.date));if(tab!=='add')draw()},e=>alert(e.code));
}
const sum=(l,t)=>l.filter(x=>x.type===t).reduce((a,x)=>a+x.amount,0);
const inM=m=>tx.filter(x=>x.date.startsWith(m));
const shift=(m,k)=>{let [y,n]=m.split('-').map(Number);const d=new Date(Date.UTC(y,n-1+k,1));return d.toISOString().slice(0,7)};
const item=x=>`<div class="row" data-id="${x.id}"><div>${esc(x.note||x.cat)}<br><small>${esc(x.who)}, ${x.date.slice(8)}/${x.date.slice(5,7)}</small></div><b>${x.type==='thu'?'+':'−'}${money(x.amount)}</b></div>`;
function draw(){
  nav.innerHTML=[['home','Trang chủ'],['add','+ Ghi'],['cal','Lịch'],['stat','Thống kê']].map(([k,t])=>`<button data-t="${k}" class="${k===tab?'on':''}">${t}</button>`).join('');
  nav.querySelectorAll('button').forEach(b=>b.onclick=()=>{tab=b.dataset.t;edit=null;draw()});
  if(tab==='add')return form();
  const l=inM(month), chi=sum(l,'chi'), thu=sum(l,'thu');
  let h=`<div class="row"><button id="prev" aria-label="Tháng trước">‹</button><b>Tháng ${month.slice(5)}/${month.slice(0,4)}</b><button id="next" aria-label="Tháng sau">›</button></div>`;
  if(tab==='home')h+=`<div class="c hero">Còn lại<b>${money(thu-chi)}</b>Thu ${money(thu)}<br>Chi ${money(chi)}</div><div class="c">Ngân sách tháng: ${budget?money(budget):'chưa đặt'}${budget?`<br>${chi>budget?'Đã vượt '+money(chi-budget):'Còn được chi '+money(budget-chi)}`:''}<button class="p" id="bud">Đặt ngân sách</button></div><div class="c">${l.map(item).join('')||'Chưa có khoản nào. Bấm “+ Ghi” để thêm.'}</div>`;
  if(tab==='cal'){
    const [y,m]=month.split('-').map(Number), first=(new Date(y,m-1,1).getDay()+6)%7, n=new Date(y,m,0).getDate();
    h+='<div class="cal">'+['T2','T3','T4','T5','T6','T7','CN'].map(d=>`<small>${d}</small>`).join('')+'<span></span>'.repeat(first);
    for(let d=1;d<=n;d++){const c=sum(l.filter(x=>+x.date.slice(8)===d),'chi');h+=`<div>${d}<small>${c?(c/1000).toLocaleString('vi-VN',{maximumFractionDigits:0})+'k':''}</small></div>`}
    h+='</div>';
  }
  if(tab==='stat'){
    const bar=(a,v,max)=>`<div class="row"><span>${a}</span><span>${money(v)}</span></div><div class="bar" style="width:${max?v/max*100:0}%"></div>`;
    h+='<div class="c"><b>Chi theo danh mục</b>'+CATS.chi.map(c=>[c,sum(l.filter(x=>x.cat===c),'chi')]).filter(x=>x[1]).map(x=>bar(x[0],x[1],chi)).join('')+'</div>';
    const ms=[-5,-4,-3,-2,-1,0].map(k=>shift(month,k)), v=ms.map(m=>sum(inM(m),'chi'));
    h+='<div class="c"><b>6 tháng gần đây</b>'+ms.map((m,i)=>bar('Tháng '+m.slice(5),v[i],Math.max(...v))).join('')+'</div>';
    h+=`<div class="c">Mã mời người kia:<br><b style="user-select:all">${house}</b><button class="p" id="out">Đăng xuất</button></div>`;
  }
  app.innerHTML=h;
  $('#prev').onclick=()=>{month=shift(month,-1);draw()};$('#next').onclick=()=>{month=shift(month,1);draw()};
  app.querySelectorAll('[data-id]').forEach(r=>r.onclick=()=>{edit=tx.find(x=>x.id===r.dataset.id);tab='add';draw()});
  if($('#bud'))$('#bud').onclick=()=>{const v=prompt('Ngân sách chi mỗi tháng (đ)',budget);if(v!==null)run(()=>F.updateDoc(F.doc(db,'houses',house),{budget:+v.replace(/\D/g,'')}))};
  if($('#out'))$('#out').onclick=()=>A.signOut(auth);
}
function form(){
  const x=edit||{type:'chi',amount:'',cat:'Ăn uống',who:me,date:today(),note:''};
  const opt=(l,s)=>l.map(o=>`<option ${o===s?'selected':''}>${o}</option>`).join('');
  app.innerHTML=`<h1>${edit?'Sửa khoản':'Ghi khoản mới'}</h1><select id="ty"><option value="chi">Chi</option><option value="thu">Thu</option></select><input id="am" inputmode="numeric" placeholder="Số tiền (đ)" value="${x.amount?x.amount.toLocaleString('vi-VN'):''}"><select id="ca">${opt(CATS[x.type],x.cat)}</select><select id="wh">${opt(['Vợ','Chồng'],x.who)}</select><input id="da" type="date" value="${x.date}"><input id="no" placeholder="Ghi chú" value="${esc(x.note)}"><button class="p" id="save">Lưu</button>${edit?'<button class="p" id="del">Xóa khoản này</button>':''}`;
  $('#ty').value=x.type;
  $('#ty').onchange=()=>$('#ca').innerHTML=opt(CATS[$('#ty').value]);
  $('#am').oninput=e=>{const n=+e.target.value.replace(/\D/g,'');e.target.value=n?n.toLocaleString('vi-VN'):''};
  const col=F.collection(db,'houses',house,'tx'), done=()=>{edit=null;tab='home';draw()};
  $('#save').onclick=()=>{
    const amount=+$('#am').value.replace(/\D/g,''), date=$('#da').value;
    if(!amount||!date)return alert('Hãy nhập số tiền và ngày.');
    const d={type:$('#ty').value,amount,cat:$('#ca').value,who:$('#wh').value,date,note:$('#no').value.trim()};
    // không await: khi mất mạng vẫn lưu trong máy rồi đồng bộ sau
    F.setDoc(edit?F.doc(col,edit.id):F.doc(col),d).catch(e=>alert(e.code));
    month=date.slice(0,7);done();
  };
  if(edit)$('#del').onclick=()=>{if(confirm('Xóa khoản này?')){F.deleteDoc(F.doc(col,edit.id)).catch(e=>alert(e.code));done()}};
}
