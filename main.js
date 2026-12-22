const KEY = "africano_suppliers_v1";
const CURRENT_USER_KEY = "africano_suppliers_current";
const THEME_KEY = "africano_suppliers_theme";
const BACKUP_KEY = "africano_suppliers_backups";
const MAX_BACKUPS = 20;

function dateToLocalStr(d){
  if (!d) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(d);
  const y = parts.find(p => p.type === "year").value;
  const m = parts.find(p => p.type === "month").value;
  const day = parts.find(p => p.type === "day").value;
  return `${y}-${m}-${day}`;
}
function today(){ return dateToLocalStr(new Date()); }
function fmt(n){ n = Number(n)||0; return Math.round(n).toLocaleString("en-US"); }

let data = {
  suppliers: [],
  deliveries: [],
  deposits: [],
  oldDebtPayments: [],
  nextId: { sup: 1, del: 1, dep: 1, oldPay: 1 }
};

let confirmCb = null;
let editContext = { type: null, id: null };

// ============================================================
// ============ التهيئة ============
// ============================================================
window.addEventListener("load", () => {
  if (sessionStorage.getItem(CURRENT_USER_KEY)) {
    document.getElementById("login").style.display = "none";
    document.getElementById("app").style.display = "block";
    load(); refreshAll();
  }
});

// ============================================================
// ============ النسخ الاحتياطي ============
// ============================================================
function saveBackup(reason = "auto"){
  try {
    const backups = JSON.parse(localStorage.getItem(BACKUP_KEY) || "[]");
    const snapshot = {
      id: Date.now(),
      date: new Date().toISOString(),
      reason: reason,
      data: JSON.parse(JSON.stringify(data))
    };
    backups.push(snapshot);
    while (backups.length > MAX_BACKUPS) backups.shift();
    localStorage.setItem(BACKUP_KEY, JSON.stringify(backups));
    return true;
  } catch(e) { return false; }
}

function save(){
  localStorage.setItem(KEY, JSON.stringify(data));
  saveBackup("auto");
}

function load(){
  const s = localStorage.getItem(KEY);
  if(s){ try{ data = JSON.parse(s); }catch(e){} }
  if(!data.suppliers) data.suppliers = [];
  if(!data.deliveries) data.deliveries = [];
  if(!data.deposits) data.deposits = [];
  if(!data.oldDebtPayments) data.oldDebtPayments = [];
  if(!data.nextId) data.nextId = {};
  if(!data.nextId.sup) data.nextId.sup = 1;
  if(!data.nextId.del) data.nextId.del = 1;
  if(!data.nextId.dep) data.nextId.dep = 1;
  if(!data.nextId.oldPay) data.nextId.oldPay = 1;
}

function toast(msg, type="success"){ 
  const t = document.getElementById("toast"); 
  if (!t) return;
  const icons = { success: "✅", error: "❌", warning: "⚠️", info: "ℹ️" };
  t.innerHTML = `<span style="font-size:18px">${icons[type] || ""}</span><span>${msg}</span>`;
  t.className = "toast " + type + " show"; 
  setTimeout(()=>t.classList.remove("show"), 2800); 
}

// ============================================================
// ============ Login ============
// ============================================================
function doLogin(){
  const pass = document.getElementById("pwInput").value;
  const errBox = document.getElementById("loginErr");
  if (!pass) { errBox.textContent = "❌ أدخل كلمة السر"; errBox.style.display = "block"; return; }
  if (pass !== "2711#") {
    errBox.textContent = "❌ كلمة السر غير صحيحة"; errBox.style.display = "block";
    document.getElementById("pwInput").value = ""; return;
  }
  errBox.style.display = "none";
  sessionStorage.setItem(CURRENT_USER_KEY, "1");
  document.getElementById("login").style.display = "none";
  document.getElementById("app").style.display = "block";
  load(); refreshAll();
  toast(`مرحباً بك`);
}

function logout(){ 
  if (!confirm("هل تريد الخروج؟")) return;
  sessionStorage.removeItem(CURRENT_USER_KEY);
  window.location.replace(window.location.pathname + "?logout=" + Date.now());
}
(function checkLogoutParam() {
  if (window.location.search.includes("logout=")) {
    sessionStorage.removeItem(CURRENT_USER_KEY);
    window.history.replaceState({}, document.title, window.location.pathname);
  }
})();

// ============================================================
// ============ Theme & Sidebar ============
// ============================================================
function toggleTheme(){
  const cur = document.documentElement.getAttribute("data-theme");
  const next = cur === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem(THEME_KEY, next);
}
(function(){ const t = localStorage.getItem(THEME_KEY) || "light"; document.documentElement.setAttribute("data-theme", t); })();

function toggleSidebar(){
  const sidebar = document.getElementById("sidebar");
  const overlay = document.getElementById("sidebarOverlay");
  if (!sidebar) return;
  sidebar.classList.toggle("open");
  if (overlay) overlay.classList.toggle("show", sidebar.classList.contains("open"));
}

function closeSidebar(){
  const sidebar = document.getElementById("sidebar");
  const overlay = document.getElementById("sidebarOverlay");
  if (sidebar) sidebar.classList.remove("open");
  if (overlay) overlay.classList.remove("show");
}

// إغلاق القائمة عند الضغط على ESC
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeSidebar();
});

// ============================================================
// ============ Navigation ============
// ============================================================
function go(page, event){
  document.querySelectorAll(".page").forEach(p => p.classList.remove("active"));
  document.querySelectorAll(".nav-item").forEach(n => n.classList.remove("active"));
  const target = document.getElementById("page-" + page);
  if (target) target.classList.add("active");
  if (event && event.currentTarget) event.currentTarget.classList.add("active");
  // إغلاق القائمة على الجوال
  if (window.innerWidth <= 900) closeSidebar();
  if (page === "backup") setTimeout(renderBackupsList, 100);
  if (page === "dashboard") setTimeout(renderDashboard, 50);
  if (page === "accounts") setTimeout(renderAccount, 50);
  if (page === "olddebt") setTimeout(renderOldDebtPayments, 50);
}

function refreshAll(){
  renderDashboard();
  renderSuppliers();
  renderDeliveries();
  renderDeposits();
  renderOldDebtPayments();
  renderAccount();
  fillAllSupplierSelects();
  if (document.getElementById("backupsList")) renderBackupsList();
}

// ============================================================
// ============ Helpers ============
// ============================================================
function emptyState(title, sub){
  return `<div class="empty"><div class="icon">📭</div><p>${title}</p>${sub ? `<p style="font-size:11px;margin-top:4px">${sub}</p>` : ''}</div>`;
}
function openModal(title, body, cb){
  confirmCb = cb;
  document.getElementById("modalTitle").textContent = title;
  document.getElementById("modalBody").innerHTML = `<p>${body}</p>`;
  document.getElementById("modalBg").classList.add("show");
}
function modalConfirm(){ if (confirmCb) { const cb = confirmCb; confirmCb = null; document.getElementById("modalBg").classList.remove("show"); cb(); } }
function modalClose(){ confirmCb = null; document.getElementById("modalBg").classList.remove("show"); }
function closeEditModal(){ document.getElementById("editModalBg").classList.remove("show"); editContext = { type: null, id: null }; }
function openEditModal(title, html, type, id) {
  editContext = { type, id };
  document.getElementById("editModalTitle").textContent = "✏️ " + title;
  document.getElementById("editModalBody").innerHTML = html;
  document.getElementById("editModalBg").classList.add("show");
}
function copyToClipboard(txt){
  if (navigator.clipboard) navigator.clipboard.writeText(txt).then(()=>toast("تم النسخ")).catch(()=>{});
  else { const ta = document.createElement("textarea"); ta.value = txt; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); toast("تم النسخ"); }
}

// ============================================================
// ============ حسابات المستورد ============
// ============================================================
function supplierTotal(sid){
  return data.deliveries.filter(d => d.supplier_id === sid).reduce((s,d) => s + (Number(d.total)||0), 0);
}
function supplierPaid(sid){
  return data.deposits.filter(p => p.supplier_id === sid).reduce((s,p) => s + (Number(p.amount)||0), 0);
}
function supplierOldDebt(sid){
  const s = data.suppliers.find(x => x.id === sid);
  return s && s.old_debt ? Number(s.old_debt) : 0;
}
function supplierOldDebtPaid(sid){
  return data.oldDebtPayments.filter(p => p.supplier_id === sid).reduce((s,p) => s + (Number(p.amount)||0), 0);
}
function supplierOldDebtRemaining(sid){
  return Math.max(0, supplierOldDebt(sid) - supplierOldDebtPaid(sid));
}
function supplierDebt(sid){
  return supplierOldDebtRemaining(sid) + supplierTotal(sid) - supplierPaid(sid);
}

// ============================================================
// ============ لوحة التحكم ============
// ============================================================
function renderDashboard(){
  const el = document.getElementById("dashKpis");
  if (!el) return;
  const totalSuppliers = data.suppliers.length;
  const totalDeliveries = data.deliveries.reduce((s,d) => s + (Number(d.total)||0), 0);
  const totalDeposits = data.deposits.reduce((s,p) => s + (Number(p.amount)||0), 0);
  const totalOldDebt = data.suppliers.reduce((s,sup) => s + (Number(sup.old_debt)||0), 0);
  const totalOldDebtPaid = data.oldDebtPayments.reduce((s,p) => s + (Number(p.amount)||0), 0);
  const totalDebt = data.suppliers.reduce((s,sup) => s + supplierDebt(sup.id), 0);
  
  el.innerHTML = `
    <div class="kpi"><div class="kpi-label">👥 عدد المستوردين</div><div class="kpi-value">${totalSuppliers}</div></div>
    <div class="kpi"><div class="kpi-label">💰 مديونية قديمة</div><div class="kpi-value">${fmt(totalOldDebt)} ج</div></div>
    <div class="kpi"><div class="kpi-label">💸 سداد القديم</div><div class="kpi-value">${fmt(totalOldDebtPaid)} ج</div></div>
    <div class="kpi"><div class="kpi-label">📦 إجمالي التسليمات</div><div class="kpi-value">${fmt(totalDeliveries)} ج</div></div>
    <div class="kpi"><div class="kpi-label">💵 إجمالي العربونات</div><div class="kpi-value">${fmt(totalDeposits)} ج</div></div>
    <div class="kpi"><div class="kpi-label">📊 إجمالي المديونية</div><div class="kpi-value">${fmt(totalDebt)} ج</div></div>`;
  
  const alerts = data.suppliers
    .map(s => ({ s, debt: supplierDebt(s.id) }))
    .filter(x => x.debt > 0)
    .sort((a, b) => b.debt - a.debt);
  
  const alertsEl = document.getElementById("dashAlerts");
  if (!alerts.length) {
    alertsEl.innerHTML = `<div class="empty"><div class="icon">✨</div><p>لا يوجد مستوردين عليهم مديونية</p></div>`;
    return;
  }
  alertsEl.innerHTML = `<div class="table-wrap"><table>
    <tr><th>المستورد</th><th>الهاتف</th><th>المديونية الإجمالية</th><th></th></tr>
    ${alerts.map(({s, debt}) => `<tr>
      <td><b>${s.name}</b></td>
      <td>${s.phone || '-'}</td>
      <td><b>${fmt(debt)} ج</b></td>
      <td>
        <button class="btn info sm" onclick="viewSupplier(${s.id})">👁️</button>
        <button class="btn sm" onclick="viewSupplierAccount(${s.id})">💳</button>
      </td>
    </tr>`).join("")}
  </table></div>`;
}

// ============================================================
// ============ المستوردين ============
// ============================================================
function renderSuppliers(){
  const body = document.getElementById("suppliersBody");
  if (!body) return;
  const search = (document.getElementById("supSearch")?.value || "").toLowerCase().trim();
  let suppliers = data.suppliers.slice().reverse();
  if (search) {
    suppliers = suppliers.filter(s =>
      s.name.toLowerCase().includes(search) ||
      (s.phone || "").toLowerCase().includes(search)
    );
  }
  if (!suppliers.length) {
    body.innerHTML = emptyState("لا يوجد مستوردين", search ? "لا يوجد نتائج" : "أضف أول مستورد");
    return;
  }
  body.innerHTML = `<div class="table-wrap"><table>
    <tr>
      <th>#</th><th>الاسم</th><th>الهاتف</th><th>العنوان</th>
      <th>مديونية قديمة</th><th>مسدد من القديم</th><th>باقي القديم</th>
      <th>التسليمات</th><th>العربونات</th><th>الإجمالي</th><th></th>
    </tr>
    ${suppliers.map((s, i) => {
      const total = supplierTotal(s.id);
      const paid = supplierPaid(s.id);
      const oldDebt = Number(s.old_debt) || 0;
      const oldPaid = supplierOldDebtPaid(s.id);
      const oldRem = supplierOldDebtRemaining(s.id);
      const debt = oldRem + total - paid;
      return `<tr>
        <td>${i+1}</td>
        <td><b>${s.name}</b></td>
        <td>${s.phone || '-'}</td>
        <td>${s.address || '-'}</td>
        <td>${fmt(oldDebt)} ج</td>
        <td>${fmt(oldPaid)} ج</td>
        <td><b>${fmt(oldRem)} ج</b></td>
        <td>${fmt(total)} ج</td>
        <td>${fmt(paid)} ج</td>
        <td><b>${fmt(debt)} ج</b></td>
        <td>
          <button class="btn info sm" onclick="viewSupplier(${s.id})" title="عرض">👁️</button>
          <button class="btn sm" onclick="viewSupplierAccount(${s.id})" title="كشف حساب">💳</button>
          <button class="btn warning sm" onclick="editSupplier(${s.id})" title="تعديل">✏️</button>
          <button class="btn danger sm" onclick="delSupplier(${s.id})" title="حذف">🗑️</button>
        </td>
      </tr>`;
    }).join("")}
  </table></div>`;
}

function addSupplier(){
  const name = document.getElementById("supName").value.trim();
  const phone = document.getElementById("supPhone").value.trim();
  const address = document.getElementById("supAddress").value.trim();
  const note = document.getElementById("supNote").value.trim();
  const oldDebt = Number(document.getElementById("supOldDebt").value) || 0;
  if (name.length < 2) return toast("الاسم قصير جداً", "error");
  data.suppliers.push({
    id: data.nextId.sup++,
    name, phone, address, note,
    old_debt: oldDebt,
    created: today()
  });
  save(); refreshAll();
  document.getElementById("supName").value = "";
  document.getElementById("supPhone").value = "";
  document.getElementById("supAddress").value = "";
  document.getElementById("supNote").value = "";
  document.getElementById("supOldDebt").value = 0;
  toast(`تم إضافة ${name}`);
}

function editSupplier(id){
  const s = data.suppliers.find(x => x.id === id);
  if (!s) return;
  const html = `
    <label>الاسم</label><input id="edit-sup-name" value="${s.name}">
    <label>الهاتف</label><input id="edit-sup-phone" value="${s.phone || ''}">
    <label>العنوان</label><input id="edit-sup-address" value="${s.address || ''}">
    <label>ملاحظات</label><input id="edit-sup-note" value="${s.note || ''}">
    <label>💰 مديونية قديمة</label><input type="number" id="edit-sup-olddebt" value="${s.old_debt || 0}">`;
  openEditModal("تعديل مستورد", html, "supplier", id);
}

function delSupplier(id){
  const s = data.suppliers.find(x => x.id === id);
  if (!s) return;
  openModal("حذف مستورد", `سيتم حذف "${s.name}" وكل عملياته. متابعة؟`, () => {
    data.suppliers = data.suppliers.filter(x => x.id !== id);
    data.deliveries = data.deliveries.filter(x => x.supplier_id !== id);
    data.deposits = data.deposits.filter(x => x.supplier_id !== id);
    data.oldDebtPayments = data.oldDebtPayments.filter(x => x.supplier_id !== id);
    save(); refreshAll(); toast("تم الحذف");
  });
}

function viewSupplier(id){
  const s = data.suppliers.find(x => x.id === id);
  if (!s) return;
  const total = supplierTotal(id);
  const paid = supplierPaid(id);
  const oldDebt = Number(s.old_debt) || 0;
  const oldPaid = supplierOldDebtPaid(id);
  const oldRem = supplierOldDebtRemaining(id);
  const debt = oldRem + total - paid;
  const delivs = data.deliveries.filter(d => d.supplier_id === id).slice().reverse();
  const deps = data.deposits.filter(p => p.supplier_id === id).slice().reverse();
  const oldPays = data.oldDebtPayments.filter(p => p.supplier_id === id).slice().reverse();
  const html = `<div>
    <h3>🏭 ${s.name}</h3>
    <p style="font-size:12px;color:var(--text-muted)">📞 ${s.phone || '-'} • 📍 ${s.address || '-'}</p>
    <div class="kpis" style="margin-top:12px">
      <div class="kpi"><div class="kpi-label">مديونية قديمة</div><div class="kpi-value" style="font-size:16px">${fmt(oldDebt)} ج</div></div>
      <div class="kpi"><div class="kpi-label">مسدد من القديم</div><div class="kpi-value" style="font-size:16px">${fmt(oldPaid)} ج</div></div>
      <div class="kpi"><div class="kpi-label">باقي القديم</div><div class="kpi-value" style="font-size:16px">${fmt(oldRem)} ج</div></div>
      <div class="kpi"><div class="kpi-label">التسليمات</div><div class="kpi-value" style="font-size:16px">${fmt(total)} ج</div></div>
      <div class="kpi"><div class="kpi-label">العربونات</div><div class="kpi-value" style="font-size:16px">${fmt(paid)} ج</div></div>
      <div class="kpi"><div class="kpi-label">الإجمالي</div><div class="kpi-value" style="font-size:16px">${fmt(debt)} ج</div></div>
    </div>
    <h4 style="margin:14px 0 8px">💰 سداد المديونية القديمة (${oldPays.length})</h4>
    <table style="font-size:11px"><tr><th>المبلغ</th><th>ملاحظة</th><th>التاريخ</th></tr>
    ${oldPays.map(p => `<tr><td><b>${fmt(p.amount)} ج</b></td><td>${p.note||'-'}</td><td>${p.date}</td></tr>`).join("") || '<tr><td colspan="3">لا يوجد</td></tr>'}
    </table>
    <h4 style="margin:14px 0 8px">📦 التسليمات (${delivs.length})</h4>
    <table style="font-size:11px"><tr><th>الشغل</th><th>العدد</th><th>السعر</th><th>الإجمالي</th><th>التاريخ</th></tr>
    ${delivs.map(d => `<tr><td>${d.name}</td><td>${fmt(d.qty)}</td><td>${fmt(d.price)} ج</td><td><b>${fmt(d.total)} ج</b></td><td>${d.date}</td></tr>`).join("") || '<tr><td colspan="5">لا يوجد</td></tr>'}
    </table>
    <h4 style="margin:14px 0 8px">💵 العربونات (${deps.length})</h4>
    <table style="font-size:11px"><tr><th>المبلغ</th><th>ملاحظة</th><th>التاريخ</th></tr>
    ${deps.map(p => `<tr><td><b>${fmt(p.amount)} ج</b></td><td>${p.note||'-'}</td><td>${p.date}</td></tr>`).join("") || '<tr><td colspan="3">لا يوجد</td></tr>'}
    </table>
  </div>`;
  openModal("كشف حساب المستورد", html);
  confirmCb = null;
}

function viewSupplierAccount(id){
  document.getElementById("accSupplier").value = id;
  document.querySelectorAll(".page").forEach(p => p.classList.remove("active"));
  document.querySelectorAll(".nav-item").forEach(n => n.classList.remove("active"));
  document.getElementById("page-accounts").classList.add("active");
  document.querySelectorAll(".nav-item")[6].classList.add("active");
  renderAccount();
  if (window.innerWidth <= 900) closeSidebar();
}

// ============================================================
// ============ تعبئة القوائم ============
// ============================================================
function fillAllSupplierSelects(){
  const ids = ["delSupplier", "depSupplier", "oldSupplier", "accSupplier", "delFilter", "depFilter", "oldFilter"];
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    const val = el.value;
    const isFilter = id.includes("Filter");
    el.innerHTML = `<option value="${isFilter ? 'all' : ''}">${isFilter ? 'كل المستوردين' : '— اختار —'}</option>` +
      data.suppliers.map(s => `<option value="${s.id}">${s.name}</option>`).join("");
    try { el.value = val; } catch(e) {}
  });
}

// ============================================================
// ============ تسليم الشغل ============
// ============================================================
function updateDelPreview(){
  const qty = Number(document.getElementById("delQty").value) || 0;
  const price = Number(document.getElementById("delPrice").value) || 0;
  document.getElementById("delTotalPreview").textContent = `الإجمالي: ${fmt(qty * price)} ج`;
}

function addDelivery(){
  const sid = Number(document.getElementById("delSupplier").value);
  const name = document.getElementById("delName").value.trim();
  const qty = Number(document.getElementById("delQty").value);
  const price = Number(document.getElementById("delPrice").value);
  const date = document.getElementById("delDate").value || today();
  const note = document.getElementById("delNote").value.trim();
  if (!sid) return toast("اختار المستورد", "error");
  if (name.length < 2) return toast("اسم الشغل قصير", "error");
  if (!qty || qty <= 0) return toast("عدد غير صحيح", "error");
  if (!price || price <= 0) return toast("سعر غير صحيح", "error");
  data.deliveries.push({
    id: data.nextId.del++,
    supplier_id: sid,
    name, qty, price,
    total: qty * price,
    date, note
  });
  save(); refreshAll();
  document.getElementById("delName").value = "";
  document.getElementById("delQty").value = "";
  document.getElementById("delPrice").value = "";
  document.getElementById("delNote").value = "";
  document.getElementById("delTotalPreview").textContent = "الإجمالي: 0 ج";
  toast(`تم تسجيل تسليم ${fmt(qty*price)} ج`);
}

function renderDeliveries(){
  fillAllSupplierSelects();
  const filterSel = document.getElementById("delFilter");
  const fv = filterSel ? filterSel.value : "all";
  let logs = data.deliveries.slice().reverse();
  if (fv !== "all") logs = logs.filter(d => String(d.supplier_id) === fv);
  const body = document.getElementById("deliveriesBody");
  if (!body) return;
  if (!logs.length) { body.innerHTML = emptyState("لا يوجد تسليمات", "سجل أول تسليم"); return; }
  body.innerHTML = `<div class="table-wrap"><table>
    <tr><th>المستورد</th><th>الشغل</th><th>العدد</th><th>السعر</th><th>الإجمالي</th><th>التاريخ</th><th>ملاحظات</th><th></th></tr>
    ${logs.map(d => {
      const s = data.suppliers.find(x => x.id === d.supplier_id);
      return `<tr>
        <td><b>${s?s.name:'?'}</b></td>
        <td>${d.name}</td>
        <td>${fmt(d.qty)}</td>
        <td>${fmt(d.price)} ج</td>
        <td><b>${fmt(d.total)} ج</b></td>
        <td>${d.date}</td>
        <td>${d.note||'-'}</td>
        <td>
          <button class="btn warning sm" onclick="editDelivery(${d.id})">✏️</button>
          <button class="btn danger sm" onclick="delDelivery(${d.id})">🗑️</button>
        </td>
      </tr>`;
    }).join("")}
  </table></div>`;
}

function editDelivery(id){
  const d = data.deliveries.find(x => x.id === id);
  if (!d) return;
  const supOpts = data.suppliers.map(s => `<option value="${s.id}" ${s.id===d.supplier_id?'selected':''}>${s.name}</option>`).join("");
  const html = `
    <label>المستورد</label><select id="edit-del-supplier">${supOpts}</select>
    <label>اسم الشغل</label><input id="edit-del-name" value="${d.name}">
    <label>العدد</label><input type="number" id="edit-del-qty" value="${d.qty}">
    <label>السعر</label><input type="number" id="edit-del-price" value="${d.price}">
    <label>التاريخ</label><input type="date" id="edit-del-date" value="${d.date}">
    <label>ملاحظات</label><input id="edit-del-note" value="${d.note||''}">`;
  openEditModal("تعديل تسليم", html, "delivery", id);
}

function delDelivery(id){
  openModal("حذف تسليم", "سيتم الحذف.", () => {
    data.deliveries = data.deliveries.filter(x => x.id !== id);
    save(); refreshAll(); toast("تم الحذف");
  });
}

// ============================================================
// ============ عربون الشغل ============
// ============================================================
function addDeposit(){
  const sid = Number(document.getElementById("depSupplier").value);
  const amount = Number(document.getElementById("depAmount").value);
  const date = document.getElementById("depDate").value || today();
  const note = document.getElementById("depNote").value.trim();
  if (!sid) return toast("اختار المستورد", "error");
  if (!amount || amount <= 0) return toast("مبلغ غير صحيح", "error");
  data.deposits.push({
    id: data.nextId.dep++,
    supplier_id: sid,
    amount, date, note
  });
  save(); refreshAll();
  document.getElementById("depAmount").value = "";
  document.getElementById("depNote").value = "";
  toast(`تم تسجيل عربون ${fmt(amount)} ج`);
}

function renderDeposits(){
  fillAllSupplierSelects();
  const filterSel = document.getElementById("depFilter");
  const fv = filterSel ? filterSel.value : "all";
  let logs = data.deposits.slice().reverse();
  if (fv !== "all") logs = logs.filter(d => String(d.supplier_id) === fv);
  const body = document.getElementById("depositsBody");
  if (!body) return;
  if (!logs.length) { body.innerHTML = emptyState("لا يوجد عربونات", "سجل أول عربون"); return; }
  body.innerHTML = `<div class="table-wrap"><table>
    <tr><th>المستورد</th><th>المبلغ</th><th>ملاحظة</th><th>التاريخ</th><th></th></tr>
    ${logs.map(d => {
      const s = data.suppliers.find(x => x.id === d.supplier_id);
      return `<tr>
        <td><b>${s?s.name:'?'}</b></td>
        <td><b>${fmt(d.amount)} ج</b></td>
        <td>${d.note||'-'}</td>
        <td>${d.date}</td>
        <td>
          <button class="btn warning sm" onclick="editDeposit(${d.id})">✏️</button>
          <button class="btn danger sm" onclick="delDeposit(${d.id})">🗑️</button>
        </td>
      </tr>`;
    }).join("")}
  </table></div>`;
}

function editDeposit(id){
  const d = data.deposits.find(x => x.id === id);
  if (!d) return;
  const supOpts = data.suppliers.map(s => `<option value="${s.id}" ${s.id===d.supplier_id?'selected':''}>${s.name}</option>`).join("");
  const html = `
    <label>المستورد</label><select id="edit-dep-supplier">${supOpts}</select>
    <label>المبلغ</label><input type="number" id="edit-dep-amount" value="${d.amount}">
    <label>التاريخ</label><input type="date" id="edit-dep-date" value="${d.date}">
    <label>ملاحظة</label><input id="edit-dep-note" value="${d.note||''}">`;
  openEditModal("تعديل عربون", html, "deposit", id);
}

function delDeposit(id){
  openModal("حذف عربون", "سيتم الحذف.", () => {
    data.deposits = data.deposits.filter(x => x.id !== id);
    save(); refreshAll(); toast("تم الحذف");
  });
}

function clearAllDepositNotes(){
  const count = data.deposits.filter(d => d.note && d.note.trim() !== "").length;
  if (count === 0) return toast("لا توجد ملاحظات لمسحها", "info");
  openModal("مسح كل الملاحظات", `سيتم مسح الملاحظات من ${count} عربون. متابعة؟`, () => {
    data.deposits.forEach(d => { d.note = ""; });
    save(); refreshAll();
    toast(`تم مسح الملاحظات من ${count} عربون`);
  });
}

// ============================================================
// ============ سداد المديونية القديمة ============
// ============================================================
function updateOldDebtInfo(){
  const sid = Number(document.getElementById("oldSupplier").value);
  const info = document.getElementById("oldDebtInfo");
  const amtInput = document.getElementById("oldAmount");
  if (!info) return;
  if (!sid) {
    info.style.display = "none";
    if (amtInput) amtInput.removeAttribute("max");
    return;
  }
  const oldDebt = supplierOldDebt(sid);
  const oldPaid = supplierOldDebtPaid(sid);
  const oldRem = supplierOldDebtRemaining(sid);
  if (amtInput) {
    if (oldRem > 0) amtInput.setAttribute("max", oldRem);
    else amtInput.removeAttribute("max");
  }
  info.style.display = "block";
  if (oldRem <= 0) {
    info.innerHTML = `<div><b>💰 المديونية القديمة:</b> ${fmt(oldDebt)} ج</div>
      <div><b>✅ المسدد:</b> ${fmt(oldPaid)} ج</div>
      <div style="color:var(--text-muted);font-weight:800;margin-top:4px">🎉 تم سداد المديونية القديمة بالكامل</div>`;
    return;
  }
  info.innerHTML = `<div><b>💰 المديونية القديمة:</b> ${fmt(oldDebt)} ج</div>
    <div><b>✅ المسدد سابقاً:</b> ${fmt(oldPaid)} ج</div>
    <div><b>📥 الباقي (الحد الأقصى للسداد):</b> <b>${fmt(oldRem)} ج</b></div>`;
}

function updateOldDebtPreview(){
  const sid = Number(document.getElementById("oldSupplier").value);
  const amount = Number(document.getElementById("oldAmount").value) || 0;
  if (!sid || amount <= 0) return;
  const oldRem = supplierOldDebtRemaining(sid);
  if (amount > oldRem) {
    toast(`الحد الأقصى للسداد ${fmt(oldRem)} ج`, "warning");
  }
}

function addOldDebtPayment(){
  const sid = Number(document.getElementById("oldSupplier").value);
  const amount = Number(document.getElementById("oldAmount").value);
  const date = document.getElementById("oldDate").value || today();
  const note = document.getElementById("oldNote").value.trim();
  if (!sid) return toast("اختار المستورد", "error");
  if (!amount || amount <= 0) return toast("مبلغ غير صحيح", "error");
  const oldRem = supplierOldDebtRemaining(sid);
  if (oldRem <= 0) return toast("المديونية القديمة مسددة بالكامل", "error");
  if (amount > oldRem) return toast(`الحد الأقصى ${fmt(oldRem)} ج فقط`, "error");
  data.oldDebtPayments.push({
    id: data.nextId.oldPay++,
    supplier_id: sid,
    amount, date, note
  });
  save(); refreshAll();
  document.getElementById("oldAmount").value = "";
  document.getElementById("oldNote").value = "";
  document.getElementById("oldDebtInfo").style.display = "none";
  toast(`تم سداد ${fmt(amount)} ج من المديونية القديمة`);
}

function renderOldDebtPayments(){
  fillAllSupplierSelects();
  const filterSel = document.getElementById("oldFilter");
  const fv = filterSel ? filterSel.value : "all";
  let logs = data.oldDebtPayments.slice().reverse();
  if (fv !== "all") logs = logs.filter(d => String(d.supplier_id) === fv);
  const body = document.getElementById("oldDebtsBody");
  if (!body) return;
  if (!logs.length) { body.innerHTML = emptyState("لا يوجد سداد للمديونيات القديمة", "سجل أول سداد"); return; }
  body.innerHTML = `<div class="table-wrap"><table>
    <tr><th>المستورد</th><th>المبلغ</th><th>ملاحظة</th><th>التاريخ</th><th></th></tr>
    ${logs.map(d => {
      const s = data.suppliers.find(x => x.id === d.supplier_id);
      return `<tr>
        <td><b>${s?s.name:'?'}</b></td>
        <td><b>${fmt(d.amount)} ج</b></td>
        <td>${d.note||'-'}</td>
        <td>${d.date}</td>
        <td>
          <button class="btn warning sm" onclick="editOldDebtPayment(${d.id})">✏️</button>
          <button class="btn danger sm" onclick="delOldDebtPayment(${d.id})">🗑️</button>
        </td>
      </tr>`;
    }).join("")}
  </table></div>`;
}

function editOldDebtPayment(id){
  const d = data.oldDebtPayments.find(x => x.id === id);
  if (!d) return;
  const supOpts = data.suppliers.map(s => `<option value="${s.id}" ${s.id===d.supplier_id?'selected':''}>${s.name}</option>`).join("");
  const html = `
    <label>المستورد</label><select id="edit-old-supplier">${supOpts}</select>
    <label>المبلغ</label><input type="number" id="edit-old-amount" value="${d.amount}">
    <label>التاريخ</label><input type="date" id="edit-old-date" value="${d.date}">
    <label>ملاحظة</label><input id="edit-old-note" value="${d.note||''}">`;
  openEditModal("تعديل سداد مديونية قديمة", html, "oldPay", id);
}

function delOldDebtPayment(id){
  openModal("حذف سداد", "سيتم الحذف.", () => {
    data.oldDebtPayments = data.oldDebtPayments.filter(x => x.id !== id);
    save(); refreshAll(); toast("تم الحذف");
  });
}

// ============================================================
// ============ كشف الحساب ============
// ============================================================
function renderAccount(){
  fillAllSupplierSelects();
  const sel = document.getElementById("accSupplier");
  if (!sel) return;
  const sid = Number(sel.value);
  const body = document.getElementById("accBody");
  if (!sid) {
    body.innerHTML = emptyState("اختار مستورد", "لعرض كشف الحساب");
    return;
  }
  const s = data.suppliers.find(x => x.id === sid);
  if (!s) return;
  const from = document.getElementById("accFrom").value;
  const to = document.getElementById("accTo").value;
  const inRange = (d) => (!from || d >= from) && (!to || d <= to);
  const delivs = data.deliveries.filter(d => d.supplier_id === sid && inRange(d.date));
  const deps = data.deposits.filter(p => p.supplier_id === sid && inRange(p.date));
  const oldPays = data.oldDebtPayments.filter(p => p.supplier_id === sid && inRange(p.date));
  const totalDelivs = delivs.reduce((s,d) => s + (Number(d.total)||0), 0);
  const totalDeps = deps.reduce((s,p) => s + (Number(p.amount)||0), 0);
  const totalOldPays = oldPays.reduce((s,p) => s + (Number(p.amount)||0), 0);
  const oldDebt = Number(s.old_debt) || 0;
  const oldRem = Math.max(0, oldDebt - totalOldPays);
  const debt = oldRem + totalDelivs - totalDeps;
  
  body.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div class="card-title">🏭 ${s.name}</div>
        <div style="display:flex;gap:6px">
          <button class="btn info sm" onclick="shareSupplierAccount(${sid})">📤 مشاركة</button>
          <button class="btn sm" onclick="printSupplierAccount(${sid})">🖨️ طباعة</button>
        </div>
      </div>
      <p style="font-size:12px;color:var(--text-muted);margin-bottom:10px">📞 ${s.phone || '-'} • 📍 ${s.address || '-'}</p>
      <div class="kpis">
        <div class="kpi"><div class="kpi-label">💰 مديونية قديمة</div><div class="kpi-value">${fmt(oldDebt)} ج</div></div>
        <div class="kpi"><div class="kpi-label">💸 سداد القديم</div><div class="kpi-value">${fmt(totalOldPays)} ج</div></div>
        <div class="kpi"><div class="kpi-label">📥 باقي القديم</div><div class="kpi-value">${fmt(oldRem)} ج</div></div>
        <div class="kpi"><div class="kpi-label">📦 التسليمات</div><div class="kpi-value">${fmt(totalDelivs)} ج</div></div>
        <div class="kpi"><div class="kpi-label">💵 العربونات</div><div class="kpi-value">${fmt(totalDeps)} ج</div></div>
        <div class="kpi"><div class="kpi-label">📊 الإجمالي</div><div class="kpi-value">${fmt(debt)} ج</div></div>
      </div>
    </div>
    <div class="card">
      <div class="card-header"><div class="card-title">💰 سداد المديونية القديمة (${oldPays.length})</div></div>
      <div class="table-wrap"><table>
        <tr><th>المبلغ</th><th>ملاحظة</th><th>التاريخ</th></tr>
        ${oldPays.slice().reverse().map(p => `<tr>
          <td><b>${fmt(p.amount)} ج</b></td>
          <td>${p.note||'-'}</td>
          <td>${p.date}</td>
        </tr>`).join("") || '<tr><td colspan="3">لا يوجد</td></tr>'}
      </table></div>
    </div>
    <div class="card">
      <div class="card-header"><div class="card-title">📦 التسليمات (${delivs.length})</div></div>
      <div class="table-wrap"><table>
        <tr><th>الشغل</th><th>العدد</th><th>السعر</th><th>الإجمالي</th><th>التاريخ</th><th>ملاحظات</th></tr>
        ${delivs.slice().reverse().map(d => `<tr>
          <td>${d.name}</td>
          <td>${fmt(d.qty)}</td>
          <td>${fmt(d.price)} ج</td>
          <td><b>${fmt(d.total)} ج</b></td>
          <td>${d.date}</td>
          <td>${d.note||'-'}</td>
        </tr>`).join("") || '<tr><td colspan="6">لا يوجد</td></tr>'}
      </table></div>
    </div>
    <div class="card">
      <div class="card-header"><div class="card-title">💵 العربونات (${deps.length})</div></div>
      <div class="table-wrap"><table>
        <tr><th>المبلغ</th><th>ملاحظة</th><th>التاريخ</th></tr>
        ${deps.slice().reverse().map(p => `<tr>
          <td><b>${fmt(p.amount)} ج</b></td>
          <td>${p.note||'-'}</td>
          <td>${p.date}</td>
        </tr>`).join("") || '<tr><td colspan="3">لا يوجد</td></tr>'}
      </table></div>
    </div>`;
}

function shareSupplierAccount(sid){
  const s = data.suppliers.find(x => x.id === sid);
  const total = supplierTotal(sid);
  const paid = supplierPaid(sid);
  const oldDebt = supplierOldDebt(sid);
  const oldPaid = supplierOldDebtPaid(sid);
  const oldRem = supplierOldDebtRemaining(sid);
  const debt = oldRem + total - paid;
  const delivs = data.deliveries.filter(d => d.supplier_id === sid);
  const deps = data.deposits.filter(p => p.supplier_id === sid);
  const oldPays = data.oldDebtPayments.filter(p => p.supplier_id === sid);
  let txt = `🏭 أفريكانو — Africano\nكشف حساب المستورد\n👤 ${s.name}\n━━━━━━━━━━━━━━━━━━\n`;
  txt += `💰 مديونية قديمة: ${fmt(oldDebt)} ج\n`;
  txt += `💸 مسدد من القديم: ${fmt(oldPaid)} ج\n`;
  txt += `📥 باقي القديم: ${fmt(oldRem)} ج\n`;
  txt += `📦 إجمالي التسليمات: ${fmt(total)} ج\n`;
  txt += `💵 إجمالي العربونات: ${fmt(paid)} ج\n`;
  txt += `✅ المديونية الإجمالية: ${fmt(debt)} ج\n`;
  txt += `━━━━━━━━━━━━━━━━━━\n`;
  if (oldPays.length) {
    txt += `💰 سداد القديم:\n`;
    oldPays.slice(-10).forEach(p => {
      txt += `• ${fmt(p.amount)} ج — ${p.date}${p.note ? ' (' + p.note + ')' : ''}\n`;
    });
    txt += `\n`;
  }
  if (delivs.length) {
    txt += `📦 التسليمات:\n`;
    delivs.slice(-10).forEach(d => {
      txt += `• ${d.name} — ${d.qty} × ${d.price} = ${fmt(d.total)} ج (${d.date})\n`;
    });
    txt += `\n`;
  }
  if (deps.length) {
    txt += `💵 العربونات:\n`;
    deps.slice(-10).forEach(p => {
      txt += `• ${fmt(p.amount)} ج — ${p.date}${p.note ? ' (' + p.note + ')' : ''}\n`;
    });
  }
  txt += `\n📅 ${today()}`;
  if (navigator.share) {
    navigator.share({ title: "كشف حساب مستورد", text: txt })
      .then(()=>toast("تمت المشاركة"))
      .catch(()=>copyToClipboard(txt));
  } else copyToClipboard(txt);
}

function printSupplierAccount(sid){
  const s = data.suppliers.find(x => x.id === sid);
  const total = supplierTotal(sid);
  const paid = supplierPaid(sid);
  const oldDebt = supplierOldDebt(sid);
  const oldPaid = supplierOldDebtPaid(sid);
  const oldRem = supplierOldDebtRemaining(sid);
  const debt = oldRem + total - paid;
  const delivs = data.deliveries.filter(d => d.supplier_id === sid);
  const deps = data.deposits.filter(p => p.supplier_id === sid);
  const oldPays = data.oldDebtPayments.filter(p => p.supplier_id === sid);
  const win = window.open("", "_blank");
  win.document.write(`<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>كشف حساب — ${s.name}</title>
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;800;900&display=swap" rel="stylesheet">
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:'Cairo',sans-serif;background:#fff;color:#0f172a;padding:20px}
    .wrap{max-width:720px;margin:0 auto;border:2px solid #1e293b;border-radius:14px;overflow:hidden}
    .head{background:#1e293b;color:#fff;padding:22px;text-align:center;border-bottom:4px solid #f59e0b}
    .head h1{font-size:22px}.meta{padding:14px 20px;background:#f8fafc;border-bottom:1px solid #e2e8f0}
    .meta div{font-size:13px;margin-bottom:4px}.body{padding:18px 20px}
    .kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:14px}
    .kpi{background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px;text-align:center}
    .lbl{font-size:11px;color:#64748b;font-weight:700}.val{font-size:16px;font-weight:900;margin-top:4px}
    table{width:100%;border-collapse:collapse;font-size:12px;margin-top:10px}
    th{background:#f1f5f9;padding:8px;text-align:right;color:#475569;border-bottom:1px solid #e2e8f0}
    td{padding:8px;border-bottom:1px solid #f1f5f9}
    .foot{padding:14px 20px;background:#1e293b;color:#fff;text-align:center;font-size:11px}
    @media print{body{padding:0}.wrap{border:none;border-radius:0}}
  </style></head><body><div class="wrap">
  <div class="head"><h1>🏭 أفريكانو — Africano</h1><p style="font-size:12px;opacity:.9">كشف حساب مستورد</p></div>
  <div class="meta">
    <div>👤 <b>${s.name}</b></div>
    <div>📞 ${s.phone||'-'} • 📍 ${s.address||'-'}</div>
    <div>📅 ${today()}</div>
  </div>
  <div class="body">
    <div class="kpis">
      <div class="kpi"><div class="lbl">مديونية قديمة</div><div class="val">${fmt(oldDebt)} ج</div></div>
      <div class="kpi"><div class="lbl">مسدد من القديم</div><div class="val">${fmt(oldPaid)} ج</div></div>
      <div class="kpi"><div class="lbl">باقي القديم</div><div class="val">${fmt(oldRem)} ج</div></div>
      <div class="kpi"><div class="lbl">التسليمات</div><div class="val">${fmt(total)} ج</div></div>
      <div class="kpi"><div class="lbl">العربونات</div><div class="val">${fmt(paid)} ج</div></div>
      <div class="kpi"><div class="lbl">الإجمالي</div><div class="val">${fmt(debt)} ج</div></div>
    </div>
    <h3 style="font-size:14px;margin-top:14px">💰 سداد المديونية القديمة</h3>
    <table><tr><th>المبلغ</th><th>ملاحظة</th><th>التاريخ</th></tr>
    ${oldPays.map(p => `<tr><td><b>${fmt(p.amount)} ج</b></td><td>${p.note||'-'}</td><td>${p.date}</td></tr>`).join("") || '<tr><td colspan="3">لا يوجد</td></tr>'}
    </table>
    <h3 style="font-size:14px;margin-top:14px">📦 التسليمات</h3>
    <table><tr><th>الشغل</th><th>العدد</th><th>السعر</th><th>الإجمالي</th><th>التاريخ</th></tr>
    ${delivs.map(d => `<tr><td>${d.name}</td><td>${fmt(d.qty)}</td><td>${fmt(d.price)} ج</td><td><b>${fmt(d.total)} ج</b></td><td>${d.date}</td></tr>`).join("") || '<tr><td colspan="5">لا يوجد</td></tr>'}
    </table>
    <h3 style="font-size:14px;margin-top:14px">💵 العربونات</h3>
    <table><tr><th>المبلغ</th><th>ملاحظة</th><th>التاريخ</th></tr>
    ${deps.map(p => `<tr><td><b>${fmt(p.amount)} ج</b></td><td>${p.note||'-'}</td><td>${p.date}</td></tr>`).join("") || '<tr><td colspan="3">لا يوجد</td></tr>'}
    </table>
  </div>
  <div class="foot">📅 ${today()} • تطوير <b>عمر عبده - Omar Abdo</b></div>
  </div><button onclick="window.print()" style="display:block;width:100%;max-width:720px;margin:16px auto 0;padding:12px;background:#1e293b;color:#fff;border:none;border-radius:10px;font-family:'Cairo',sans-serif;font-size:14px;font-weight:800;cursor:pointer">🖨️ طباعة</button>
  <script>window.onload=()=>setTimeout(()=>window.print(),400);<\/script>
  </body></html>`);
  win.document.close();
}

// ============================================================
// ============ حفظ التعديلات ============
// ============================================================
function saveEdit(){
  const { type, id } = editContext;
  if (!type) return;
  try {
    if (type === "supplier") {
      const s = data.suppliers.find(x => x.id === id);
      s.name = document.getElementById("edit-sup-name").value.trim();
      s.phone = document.getElementById("edit-sup-phone").value.trim();
      s.address = document.getElementById("edit-sup-address").value.trim();
      s.note = document.getElementById("edit-sup-note").value.trim();
      s.old_debt = Number(document.getElementById("edit-sup-olddebt").value) || 0;
    } else if (type === "delivery") {
      const d = data.deliveries.find(x => x.id === id);
      d.supplier_id = Number(document.getElementById("edit-del-supplier").value);
      d.name = document.getElementById("edit-del-name").value.trim();
      d.qty = Number(document.getElementById("edit-del-qty").value) || d.qty;
      d.price = Number(document.getElementById("edit-del-price").value) || d.price;
      d.total = d.qty * d.price;
      d.date = document.getElementById("edit-del-date").value;
      d.note = document.getElementById("edit-del-note").value;
    } else if (type === "deposit") {
      const d = data.deposits.find(x => x.id === id);
      d.supplier_id = Number(document.getElementById("edit-dep-supplier").value);
      d.amount = Number(document.getElementById("edit-dep-amount").value) || d.amount;
      d.date = document.getElementById("edit-dep-date").value;
      d.note = document.getElementById("edit-dep-note").value;
    } else if (type === "oldPay") {
      const p = data.oldDebtPayments.find(x => x.id === id);
      p.supplier_id = Number(document.getElementById("edit-old-supplier").value);
      p.amount = Number(document.getElementById("edit-old-amount").value) || p.amount;
      p.date = document.getElementById("edit-old-date").value;
      p.note = document.getElementById("edit-old-note").value;
    }
    save(); refreshAll(); closeEditModal(); toast("تم حفظ التعديل");
  } catch (err) { console.error(err); toast("حدث خطأ", "error"); }
}

// ============================================================
// ============ النسخ الاحتياطي ============
// ============================================================
function backupData(){
  const backup = { version: "1.0", date: new Date().toISOString(), data: data };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `africano_suppliers_backup_${today()}_${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  toast("تم تحميل النسخة الاحتياطية");
}
function restoreData(event){
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      const newData = parsed.data || parsed;
      if (!newData.suppliers) return toast("ملف غير صالح", "error");
      openModal("استرجاع نسخة", "سيتم استبدال جميع البيانات الحالية. متابعة؟", () => {
        data = newData;
        if (!data.suppliers) data.suppliers = [];
        if (!data.deliveries) data.deliveries = [];
        if (!data.deposits) data.deposits = [];
        if (!data.oldDebtPayments) data.oldDebtPayments = [];
        if (!data.nextId) data.nextId = {};
        if (!data.nextId.sup) data.nextId.sup = 1;
        if (!data.nextId.del) data.nextId.del = 1;
        if (!data.nextId.dep) data.nextId.dep = 1;
        if (!data.nextId.oldPay) data.nextId.oldPay = 1;
        save(); refreshAll();
        toast("تم الاسترجاع");
      });
    } catch(err) { toast("خطأ في قراءة الملف", "error"); }
  };
  reader.readAsText(file);
  event.target.value = "";
}
function wipeAll(){
  openModal("حذف كل البيانات", "⚠️ سيتم حذف جميع البيانات نهائياً. متابعة؟", () => {
    data = { suppliers: [], deliveries: [], deposits: [], oldDebtPayments: [], nextId: { sup: 1, del: 1, dep: 1, oldPay: 1 } };
    save(); refreshAll();
    toast("تم حذف كل البيانات");
  });
}
function renderBackupsList(){
  const container = document.getElementById("backupsList");
  if (!container) return;
  const backups = JSON.parse(localStorage.getItem(BACKUP_KEY) || "[]");
  if (!backups.length) {
    container.innerHTML = emptyState("لا توجد نسخ احتياطية", "ستُنشأ تلقائياً عند أول تعديل");
    return;
  }
  container.innerHTML = `<div class="table-wrap"><table>
    <tr><th>#</th><th>التاريخ</th><th>السبب</th><th>الإجراء</th></tr>
    ${backups.slice().reverse().map((b, i) => {
      const d = new Date(b.date);
      const dateStr = d.toLocaleString("ar-EG", { timeZone: "Africa/Cairo" });
      return `<tr>
        <td>${backups.length - i}</td>
        <td>${dateStr}</td>
        <td><span class="badge">${b.reason || 'auto'}</span></td>
        <td>
          <button class="btn info sm" onclick="restoreBackup(${b.id})" title="استرجاع">🔄</button>
          <button class="btn sm" onclick="downloadBackup(${b.id})" title="تحميل">📥</button>
          <button class="btn danger sm" onclick="deleteBackup(${b.id})" title="حذف">🗑️</button>
        </td>
      </tr>`;
    }).join("")}
  </table></div>`;
}
function restoreBackup(id){
  const backups = JSON.parse(localStorage.getItem(BACKUP_KEY) || "[]");
  const b = backups.find(x => x.id === id);
  if (!b) return toast("النسخة غير موجودة", "error");
  openModal("استرجاع نسخة", `سيتم استرجاع البيانات إلى تاريخ ${new Date(b.date).toLocaleString("ar-EG")}. متابعة؟`, () => {
    data = JSON.parse(JSON.stringify(b.data));
    save(); refreshAll();
    toast("تم الاسترجاع");
  });
}
function downloadBackup(id){
  const backups = JSON.parse(localStorage.getItem(BACKUP_KEY) || "[]");
  const b = backups.find(x => x.id === id);
  if (!b) return;
  const blob = new Blob([JSON.stringify(b, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `africano_suppliers_backup_${b.reason}_${today()}_${id}.json`;
  a.click();
  URL.revokeObjectURL(url);
  toast("تم التحميل");
}
function deleteBackup(id){
  openModal("حذف نسخة", "سيتم حذف هذه النسخة الاحتياطية.", () => {
    const backups = JSON.parse(localStorage.getItem(BACKUP_KEY) || "[]").filter(x => x.id !== id);
    localStorage.setItem(BACKUP_KEY, JSON.stringify(backups));
    renderBackupsList();
    toast("تم الحذف");
  });
}