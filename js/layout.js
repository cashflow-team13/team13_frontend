// 공통 UI

// 아이콘
const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h5v-6h4v6h5V9.5"/>',
  wallet: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18"/><path d="M16 15h2"/><path d="M6 6V5a1 1 0 0 1 1-1h10"/>',
  ledger: '<path d="M6 3h12v18H6z"/><path d="M9 8h6M9 12h6M9 16h4"/>',
  trend: '<path d="M3 17l5-5 4 3 8-8"/><path d="M15 7h5v5"/>',
  repeat: '<path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12"/><path d="M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/>',
  card: '<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M2.5 10h19"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  alert: '<path d="M12 8v5"/><path d="M12 16.5v.5"/><path d="M10.3 3.9 2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.5"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
};

function icon(name, cls = "icon") {
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ""}</svg>`;
}

const MENU = [
  { title: "내 자산", items: [
    { href: "index.html", label: "홈", icon: "home" },
    { href: "accounts.html", label: "사용자·계좌", icon: "wallet" },
    { href: "transactions.html", label: "거래 내역", icon: "ledger" },
    { href: "forecast.html", label: "잔액 예측", icon: "trend" },
  ]},
  { title: "구독·결제", items: [
    { href: "subscriptions.html", label: "구독 관리", icon: "repeat" },
    { href: "payment-methods.html", label: "결제수단·혜택", icon: "card" },
    { href: "recommend.html", label: "결제수단 추천", icon: "spark" },
  ]},
];

function renderLayout() {
  const current = location.pathname.split("/").pop() || "index.html";
  const groups = MENU.map((group) => `<div class="nav-group"><div class="nav-title">${group.title}</div>${group.items.map((it) => it.href
    ? `<a href="${it.href}" ${it.href === current ? 'aria-current="page"' : ""}>${icon(it.icon)}${it.label}</a>`
    : `<span class="soon"><span>${it.label}</span><small>준비 중</small></span>`).join("")}</div>`).join("");

  const header = document.createElement("header");
  header.className = "nav";
  header.innerHTML = `
    <div class="nav-in">
      <a class="logo" href="index.html"><svg viewBox="0 0 28 28" aria-hidden="true"><path d="M3 21h7v-8h6V5h9"/><path d="M3 8h5M20 21h5"/></svg><span>Cash</span><b>Flow</b></a>
      <nav class="links" aria-label="메뉴">${groups}</nav>
      <div class="mode"><i class="${CONFIG.USE_MOCK ? "" : "live"}"></i>${CONFIG.USE_MOCK ? "예시 데이터" : "서버 연결됨"}</div>
    </div>`;
  const skip = document.createElement("a");
  skip.className = "skip";
  skip.href = "#main";
  skip.textContent = "본문으로 건너뛰기";
  document.body.prepend(header);
  document.body.prepend(skip);
}

function loadingHtml() {
  return `<div class="skel" aria-label="불러오는 중"><i></i><i></i><i></i></div>`;
}
function emptyHtml(title, body, actionHtml = "") {
  return `<div class="state"><strong>${esc(title)}</strong><p>${esc(body)}</p>${actionHtml}</div>`;
}
function errorHtml(err) {
  return `<div class="state error" role="alert"><strong>불러오지 못했어요</strong><p>${esc(err && err.message ? err.message : "잠시 후 다시 시도해 주세요.")}</p>
    <button class="btn" type="button" onclick="location.reload()">다시 불러오기</button></div>`;
}

function isoOf(d) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0"), dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}
function daysBetween(fromIso, toIso) {
  const [a, b] = [fromIso, toIso].map((s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); });
  return Math.round((b - a) / 86400000);
}

function money(n) {
  return Math.round(Number(n) || 0).toLocaleString("ko-KR");
}

function won(n) {
  return money(n) + "원";
}

function manwon(n) {
  const v = Math.round(n / 10000);
  return `${v.toLocaleString("ko-KR")}만`;
}

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

function shortDate(iso) {
  const [, m, d] = iso.split("-");
  return `${Number(m)}월 ${Number(d)}일`;
}

function dayLabel(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${m}월 ${d}일 (${WEEKDAYS[new Date(y, m - 1, d).getDay()]})`;
}

function todayIso() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

const CARD_TYPE = { CREDIT: "신용카드", CHECK: "체크카드" };
const BENEFIT_TYPE = { DISCOUNT: "할인", POINT: "적립", CASHBACK: "캐시백" };
const CYCLE = { MONTHLY: "매월", YEARLY: "매년" };

// 백엔드 분류 코드
const CATEGORY = {
  FOOD: "식비", CAFE: "카페", TRANSPORT: "교통", SHOPPING: "쇼핑", CONVENIENCE: "편의점", MART: "마트",
  SUBSCRIPTION: "구독", TELECOM: "통신", GAS: "주유", MEDICAL: "의료", ENTERTAINMENT: "문화", OTHER: "기타",
};
const CATEGORY_ALIAS = {
  CAFE: ["커피"], FOOD: ["음식", "음식점", "외식", "배달"], TRANSPORT: ["교통비", "대중교통", "택시"],
  SHOPPING: ["의류", "온라인쇼핑"], MART: ["장보기"], SUBSCRIPTION: ["구독료", "OTT"], TELECOM: ["통신비", "통신요금"],
  GAS: ["주유비"], MEDICAL: ["병원", "약국"], ENTERTAINMENT: ["문화생활", "영화", "여가"],
};

// 거래 분류(한글 또는 코드)를 혜택 분류 코드로
function categoryCode(category) {
  const value = String(category || "").trim();
  const upper = value.toUpperCase();
  for (const [code, label] of Object.entries(CATEGORY)) {
    if (upper === code || value === label || (CATEGORY_ALIAS[code] || []).includes(upper) || (CATEGORY_ALIAS[code] || []).includes(value)) return code;
  }
  return "OTHER";
}

function categoryLabel(category) {
  return CATEGORY[category] || category || "기타";
}

// 조사 붙이기
function josa(word, withFinal, withoutFinal) {
  const code = String(word).charCodeAt(String(word).length - 1) - 0xac00;
  const hasFinal = code >= 0 && code <= 11171 && code % 28 !== 0;
  return word + (hasFinal ? withFinal : withoutFinal);
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function toast(message, isError) {
  document.querySelectorAll(".toast").forEach((t) => t.remove());
  const el = document.createElement("div");
  el.className = "toast" + (isError ? " error" : "");
  el.setAttribute("role", "status");
  el.textContent = message;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add("show"));
  setTimeout(() => { el.classList.remove("show"); setTimeout(() => el.remove(), 250); }, 2600);
}

function showError(e) {
  toast(e.message || "요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.", true);
}

function openDialog(html) {
  const scrim = document.createElement("div");
  scrim.className = "scrim";
  scrim.innerHTML = html;
  document.body.appendChild(scrim);
  const close = () => { scrim.remove(); document.removeEventListener("keydown", onKey); };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  scrim.addEventListener("mousedown", (e) => { if (e.target === scrim) close(); });
  return { scrim, close };
}

// 입력 창
function openForm({ title, fields, submitLabel = "저장", onSubmit }) {
  const { scrim, close } = openDialog(`
    <form class="dialog" novalidate>
      <h3>${esc(title)}</h3>
      <div class="dialog-body fields">
        ${fields.map((f) => `
          <div class="field">
            <label for="d-${f.name}">${esc(f.label)}</label>
            ${f.type === "select"
              ? `<select id="d-${f.name}" name="${f.name}">${f.options.map((o) => `<option value="${esc(o.value)}" ${String(o.value) === String(f.value) ? "selected" : ""}>${esc(o.label)}</option>`).join("")}</select>`
              : `<input id="d-${f.name}" name="${f.name}" type="${f.type || "text"}" value="${esc(f.value ?? "")}"
                   ${f.step ? `step="${f.step}"` : ""} ${f.min !== undefined ? `min="${f.min}"` : ""}
                   ${f.placeholder ? `placeholder="${esc(f.placeholder)}"` : ""} ${f.type === "number" ? 'inputmode="numeric"' : ""}>`}
            <div class="err" data-for="${f.name}"></div>
          </div>`).join("")}
      </div>
      <div class="dialog-foot">
        <button type="button" data-cancel>취소</button>
        <button type="submit" class="primary">${esc(submitLabel)}</button>
      </div>
    </form>`);
  const form = scrim.querySelector("form");
  form.querySelector("[data-cancel]").onclick = close;
  const first = form.querySelector("input, select");
  if (first) first.focus();

  form.onsubmit = async (e) => {
    e.preventDefault();
    form.querySelectorAll(".err").forEach((el) => (el.textContent = ""));
    const values = Object.fromEntries(new FormData(form).entries());

    let ok = true;
    for (const f of fields) {
      if (f.required && !String(values[f.name] ?? "").trim()) {
        form.querySelector(`[data-for="${f.name}"]`).textContent = `${josa(f.label.replace(/\s*\(.*\)$/, ""), "을", "를")} 입력해 주세요.`;
        ok = false;
      }
    }
    if (!ok) return;

    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      await onSubmit(values);
      close();
    } catch (err) {
      // 칸별 오류
      let shown = false;
      for (const [name, msg] of Object.entries(err.errors || {})) {
        const el = form.querySelector(`[data-for="${name}"]`);
        if (el) { el.textContent = msg; shown = true; }
      }
      if (!shown) showError(err);
      btn.disabled = false;
    }
  };
}

// 확인 창
function confirmBox({ title, message, confirmLabel = "삭제" }) {
  return new Promise((resolve) => {
    const { scrim, close } = openDialog(`
      <div class="dialog" role="alertdialog" aria-modal="true">
        <h3>${esc(title)}</h3>
        <div class="dialog-body"><p>${esc(message)}</p></div>
        <div class="dialog-foot">
          <button type="button" data-no>취소</button>
          <button type="button" class="danger-fill" data-yes>${esc(confirmLabel)}</button>
        </div>
      </div>`);
    const done = (v) => { close(); resolve(v); };
    scrim.querySelector("[data-no]").onclick = () => done(false);
    scrim.querySelector("[data-yes]").onclick = () => done(true);
    scrim.querySelector("[data-yes]").focus();
  });
}

document.addEventListener("DOMContentLoaded", renderLayout);
