// Simple localStorage "DB" for auth & approvals
const KEY_COMPANIES = "acth_companies_v1"; // [{id, name, abn, licenseId, email, wallet, docs, status, username, password, roles}]
const KEY_SESSION   = "acth_session_v1";   // { username, role, wallet, companyId }

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback)); } catch { return fallback; }
}
function write(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

// -- Companies
export function listCompanies() {
  return read(KEY_COMPANIES, []);
}
export function createCompany({ name, abn, licenseId, email, wallet, docs }) {
  const rows = listCompanies();
  const id = uid();
  rows.push({ id, name, abn, licenseId, email, wallet, docs, status: "pending", username: null, password: null, roles: { M:false,W:false,P:false,G:false }});
  write(KEY_COMPANIES, rows);
  return id;
}
export function findCompanyByCreds(username, password) {
  return listCompanies().find(c => c.username === username && c.password === password && c.status === "approved");
}
export function findCompanyByWallet(wallet) {
  if (!wallet) return null;
  return listCompanies().find(c => c.wallet?.toLowerCase() === wallet.toLowerCase() && c.status === "approved");
}
export function approveCompany(id, roles = {}) {
  const rows = listCompanies();
  const idx = rows.findIndex(r => r.id === id);
  if (idx < 0) return null;
  const username = (rows[idx].name || "user").toLowerCase().replace(/\s+/g, "") + "_" + uid();
  const password = uid() + uid().slice(0,2);
  rows[idx] = { ...rows[idx], status: "approved", username, password, roles: { ...rows[idx].roles, ...roles } };
  write(KEY_COMPANIES, rows);
  return rows[idx];
}
export function rejectCompany(id) {
  const rows = listCompanies().filter(r => r.id !== id);
  write(KEY_COMPANIES, rows);
}

// -- Session
export function setSession(session) { write(KEY_SESSION, session); }
export function getSession() { return read(KEY_SESSION, null); }
export function clearSession() { localStorage.removeItem(KEY_SESSION); }

// -- Mock email sender
export function sendEmailMock(to, subject, body) {
  console.log("📧 MOCK EMAIL →", { to, subject, body });
  alert(`Mock email to ${to}\n\n${subject}\n\n${body}`);
}
