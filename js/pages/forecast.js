// 잔액 예측 화면

const $ = (id) => document.getElementById(id);
let accounts = [];
const txCache = {};
const subsCache = {};

const params = new URLSearchParams(location.search);
let period = ["pay", "30", "60"].includes(params.get("period")) ? params.get("period") : "pay";

async function txOf(id) { return (txCache[id] ||= await Api.listTransactions(id)); }
async function subsOf(uid) { return (subsCache[uid] ||= await Api.upcomingSubscriptions(uid).catch(() => [])); }

function threshold() { return Math.max(0, Number($("f-threshold").value) || 0); }

async function forecastOf(account) {
  const first = accounts.find((a) => a.userId === account.userId);
  const subs = first && first.id === account.id ? await subsOf(account.userId) : [];
  const days = period === "pay" ? 45 : Number(period);
  const f = buildForecast({ account, transactions: await txOf(account.id), subscriptions: subs, days, threshold: threshold() });
  if (period !== "pay") return { ...f, payday: nextPayday(f) };
  const pay = nextPayday(f);
  const until = pay || f.points[Math.min(30, f.points.length - 1)].date;
  return { ...f, points: f.points.filter((p) => p.date <= until), events: f.events.filter((e) => e.date <= until), payday: pay };
}

async function init() {
  $("f-threshold").value = params.get("threshold") || CONFIG.RISK_THRESHOLD;
  setPeriodButtons();
  $("calendar").innerHTML = loadingHtml();
  try {
    accounts = await Api.listAccounts();
  } catch (e) {
    $("chart").innerHTML = errorHtml(e);
    $("calendar").innerHTML = "";
    return;
  }
  if (!accounts.length) {
    $("chart").style.height = "auto";
    $("chart").innerHTML = emptyHtml("예측할 계좌가 없어요", "계좌를 만들고 거래를 기록하면 앞으로의 잔액을 계산해 드려요.", '<a class="btn primary" href="accounts.html">계좌 만들기</a>');
    $("calendar").innerHTML = "";
    return;
  }
  $("f-account").innerHTML = accounts.map((a) => `<option value="${a.id}">${esc(a.accountName)}</option>`).join("");
  const fromUrl = Number(params.get("accountId"));
  if (accounts.some((a) => a.id === fromUrl)) $("f-account").value = String(fromUrl);
  update();
}

function setPeriodButtons() {
  $("f-period").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.p === period)));
}

async function update() {
  const account = accounts.find((a) => a.id === Number($("f-account").value));
  const q = new URLSearchParams({ accountId: account.id, period, threshold: threshold() });
  history.replaceState(null, "", `forecast.html?${q}`);

  try {
    const f = await forecastOf(account);
    const low = lowestBefore(f, period === "pay" ? f.payday : null);
    const last = f.points[f.points.length - 1];

    $("risk").innerHTML = noticeHtml({ ...f, minBalance: low.balance, minDate: low.date, level: low.balance < 0 ? "crit" : low.balance < f.threshold ? "warn" : "good" }, account.accountName);
    $("chart").style.height = "";
    drawTimeline($("chart"), { points: f.points, events: f.events, threshold: f.threshold });

    $("strip").innerHTML = `
      <div><div class="k">지금</div><div class="v num">${won(account.balance)}</div></div>
      <div><div class="k">가장 적을 때, ${shortDate(low.date)}</div><div class="v num ${low.balance < f.threshold ? "warn-text" : ""}">${won(low.balance)}</div></div>
      <div><div class="k">${period === "pay" && f.payday ? "월급 들어온 뒤" : `${shortDate(last.date)}`}</div><div class="v num">${won(last.balance)}</div></div>
      <div><div class="k">하루 생활비</div><div class="v num">${won(f.dailySpend)}</div></div>`;
    $("daily").textContent = won(f.dailySpend);

    renderCalendar(f);
    renderAccounts(account);
  } catch (e) {
    $("chart").innerHTML = errorHtml(e);
  }
}

function renderCalendar(f) {
  $("ev-count").textContent = f.events.length ? `예정된 입출금 ${f.events.length}건` : "";
  renderCashCalendar($("calendar"), f);
}

async function renderAccounts(current) {
  const rows = await Promise.all(accounts.map(async (a) => {
    const f = await forecastOf(a);
    const low = lowestBefore(f, period === "pay" ? f.payday : null);
    const level = low.balance < 0 ? "crit" : low.balance < f.threshold ? "warn" : "good";
    return { a, low, level };
  }));
  $("accounts").innerHTML = rows.map(({ a, low, level }) => `
    <li aria-selected="${a.id === current.id}"><a class="row acc" href="forecast.html?accountId=${a.id}" data-id="${a.id}">
      <span class="name">${esc(a.accountName)}</span><span class="bal num">${won(a.balance)}</span>
      <span class="meta">가장 적을 때 <span class="num">${won(low.balance)}</span></span>
      <span style="text-align:right"><span class="badge ${level}">${LEVEL_TEXT[level]}</span></span>
    </a></li>`).join("");
}

$("f-account").onchange = update;
$("accounts").onclick = (e) => {
  const a = e.target.closest("a[data-id]");
  if (!a) return;
  e.preventDefault();
  $("f-account").value = a.dataset.id;
  update();
};
$("f-period").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  period = b.dataset.p;
  setPeriodButtons();
  update();
};
$("threshold-form").onsubmit = (e) => { e.preventDefault(); update(); };
$("f-threshold").onchange = update;

init();
