// 홈

const $ = (id) => document.getElementById(id);
let accounts = [];
let users = [];
const txCache = {};
const subsCache = {};
const HORIZON = 45;   // 월급날을 찾기 위해 넉넉히 계산하는 기간

async function txOf(accountId) {
  if (!txCache[accountId]) txCache[accountId] = await Api.listTransactions(accountId);
  return txCache[accountId];
}
async function subsOf(userId) {
  if (!subsCache[userId]) subsCache[userId] = await Api.upcomingSubscriptions(userId).catch(() => []);
  return subsCache[userId];
}

// 구독은 첫 계좌에서 빠진다고 계산
async function forecastOf(account) {
  const first = accounts.find((a) => a.userId === account.userId);
  const subs = first && first.id === account.id ? await subsOf(account.userId) : [];
  return buildForecast({ account, transactions: await txOf(account.id), subscriptions: subs, days: HORIZON, threshold: CONFIG.RISK_THRESHOLD });
}

// 월급날까지 자르기
function cutToPayday(f) {
  const pay = nextPayday(f);
  const until = pay || f.points[Math.min(30, f.points.length - 1)].date;
  return { ...f, points: f.points.filter((p) => p.date <= until), events: f.events.filter((e) => e.date <= until), payday: pay };
}

async function init() {
  $("schedule").innerHTML = loadingHtml();
  $("recent").innerHTML = loadingHtml();
  try {
    accounts = await Api.listAccounts();
    const ids = [...new Set(accounts.map((a) => a.userId))];
    users = await Promise.all(ids.map((id) => Api.getUser(id).catch(() => ({ id, name: `사용자 ${id}` }))));
  } catch (e) {
    $("hero-title").textContent = "잔액을 불러오지 못했어요";
    $("chart").innerHTML = errorHtml(e);
    $("schedule").innerHTML = ""; $("recent").innerHTML = "";
    return;
  }
  if (!accounts.length) {
    $("hero-title").textContent = "아직 계좌가 없어요";
    $("chart").innerHTML = emptyHtml("계좌를 먼저 만들어 주세요", "계좌를 만들면 다음 월급날까지의 잔액을 계산해 드려요.", '<a class="btn primary" href="accounts.html">계좌 만들기</a>');
    $("chart").style.height = "auto";
    $("schedule").innerHTML = ""; $("recent").innerHTML = "";
    return;
  }

  $("f-account").innerHTML = users.map((u) => `<optgroup label="${esc(u.name)}">${
    accounts.filter((a) => a.userId === u.id).map((a) => `<option value="${a.id}">${esc(a.accountName)}</option>`).join("")}</optgroup>`).join("");
  const fromUrl = Number(new URLSearchParams(location.search).get("accountId"));
  if (accounts.some((a) => a.id === fromUrl)) $("f-account").value = String(fromUrl);
  await update();
}

async function update() {
  const account = accounts.find((a) => a.id === Number($("f-account").value));
  history.replaceState(null, "", `index.html?accountId=${account.id}`);
  $("go-forecast").href = `forecast.html?accountId=${account.id}`;
  $("go-record").href = `transactions.html?accountId=${account.id}&new=1`;
  $("ev-more").href = `forecast.html?accountId=${account.id}`;
  $("tx-more").href = `transactions.html?accountId=${account.id}`;

  try {
    const full = await forecastOf(account);
    const f = cutToPayday(full);
    const low = lowestBefore(f, f.payday);
    const last = f.points[f.points.length - 1];
    const below = f.points.slice(1).filter((p) => (!f.payday || p.date < f.payday) && p.balance < f.threshold);
    const expenses = f.events.filter((e) => e.type === "EXPENSE");
    const level = low.balance < 0 ? "crit" : low.balance < f.threshold ? "warn" : "good";

    $("hero-title").textContent = f.payday ? "다음 월급까지의 돈 흐름" : "앞으로 30일 돈 흐름";
    $("period-note").textContent = `${shortDate(f.points[0].date)}부터 ${shortDate(last.date)}까지 · 최근 90일 거래 기준`;
    $("lowest-balance").textContent = won(low.balance);
    $("low-date").textContent = dayLabel(low.date);
    $("pay-days").textContent = f.payday ? `다음 월급까지 ${daysBetween(f.points[0].date, f.payday)}일` : "";
    $("hero-detail").textContent = riskMessage({ ...f, level, minBalance: low.balance, minDate: low.date, firstBelowDate: below.length ? below[0].date : low.date }, account.accountName).title;
    $("risk-days").textContent = below.length ? `위험 구간 ${below.length}일` : "";
    drawTimeline($("chart"), { points: f.points, events: f.events, threshold: f.threshold });

    $("strip").innerHTML = `
      <div><div class="k">현재 잔액</div><div class="v num">${won(account.balance)}</div></div>
      <div><div class="k">예정된 지출</div><div class="v num">${won(expenses.reduce((s, e) => s + Number(e.amount), 0))}</div></div>
      <div><div class="k">${f.payday ? "월급 들어온 뒤" : shortDate(last.date)}</div><div class="v num ${f.payday ? "in" : ""}">${won(last.balance)}</div></div>`;

    renderSchedule(f);
    await renderAccounts(account, f, low, expenses);
    renderRecent(await txOf(account.id), account);
  } catch (e) {
    $("chart").innerHTML = errorHtml(e);
  }
}

function renderSchedule(f) {
  if (!f.events.length) {
    $("schedule").innerHTML = emptyHtml("예정된 입출금이 없어요", "매달 반복되는 거래가 생기면 여기에 나와요.");
    return;
  }
  const balanceOn = new Map(f.points.map((p) => [p.date, p.balance]));
  const rows = f.events.map((e) => {
    const income = e.type === "INCOME";
    const after = balanceOn.get(e.date);
    const cls = income ? "payday" : after < f.threshold ? "risk" : "";
    return `<div class="table-row ${cls}">
      <span class="num">${dayLabel(e.date)}</span>
      <span class="name">${esc(e.name)}</span>
      <span>${eventKind(e)}</span>
      <span class="r num ${income ? "in" : ""}">${income ? "+" : "-"}${won(e.amount)}</span>
      <span class="r num after">${won(after)}</span>
    </div>`;
  }).join("");
  $("schedule").innerHTML = `<div class="schedule"><div class="table-head"><span>날짜</span><span>일정</span><span>구분</span><span class="r">금액</span><span class="r">거래 후 예상 잔액</span></div>${rows}</div>`;
}

async function renderAccounts(current, f, low, expenses) {
  const mine = accounts.filter((a) => a.userId === current.userId);
  const levels = await Promise.all(mine.map(async (a) => (a.id === current.id ? f : cutToPayday(await forecastOf(a))).level));
  $("total").textContent = won(mine.reduce((s, a) => s + Number(a.balance), 0));
  $("accounts").innerHTML = mine.map((a, i) => {
    const status = levels[i] === "good" ? "월급날까지 여유 있어요" : a.id === current.id ? `${shortDate(low.date)} ${LEVEL_TEXT[levels[i]]}` : LEVEL_TEXT[levels[i]];
    return `<li aria-selected="${a.id === current.id}"><a class="row acc" href="index.html?accountId=${a.id}" data-id="${a.id}">
      <span class="name">${esc(a.accountName)}</span><span class="bal num">${won(a.balance)}</span>
      <span class="badge ${levels[i]}">${status}</span>
    </a></li>`;
  }).join("");

  const biggest = [...expenses].sort((a, b) => b.amount - a.amount)[0];
  $("acc-summary").innerHTML = `
    <div class="accounts-bottom"><span>나갈 돈 일정 ${expenses.length}건</span><strong class="num">${won(expenses.reduce((s, e) => s + Number(e.amount), 0))}</strong></div>
    ${biggest ? `<div class="accounts-bottom"><span>가장 큰 예정 지출</span><strong>${shortDate(biggest.date)} ${esc(biggest.name)}</strong></div>` : ""}`;

  const short = f.threshold - low.balance;
  const donor = mine.filter((a) => a.id !== current.id).sort((a, b) => b.balance - a.balance)[0];
  if (short > 0 && donor && donor.balance > short) {
    const amount = Math.ceil(short / 100000) * 100000;
    $("tip").innerHTML = `<div class="advice">${icon("alert")}<p>${esc(donor.accountName)}에서 <strong class="num">${won(amount)}</strong>을 미리 옮겨 두면 위험 기준 아래로 내려가지 않아요.</p></div>`;
  } else {
    $("tip").innerHTML = "";
  }
}

function renderRecent(tx, account) {
  const list = [...tx].sort(byNewest).slice(0, 5);
  if (!list.length) {
    $("recent").innerHTML = emptyHtml("아직 거래가 없어요", "거래를 기록하면 여기에 나와요.", `<a class="btn primary" href="transactions.html?accountId=${account.id}&new=1">거래 기록</a>`);
    return;
  }
  const after = balancesAfter(account, list);
  const rows = list.map((t) => {
    const isIn = t.type === "INCOME";
    const categoryAndAccount = esc([t.category && categoryLabel(t.category), account.accountName].filter(Boolean).join(" · "));
    return `<div class="table-row">
      <span class="num">${t.transactionDate.replaceAll("-", ".")}</span>
      <span class="name">${esc(t.merchantName || (isIn ? "입금" : "출금"))}</span>
      <span class="recent-category" title="${categoryAndAccount}">${categoryAndAccount}</span>
      <span class="r num ${isIn ? "in" : ""}">${isIn ? "+" : "-"}${won(t.amount)}</span>
      <span class="r num after">${won(after.get(t.id))}</span>
    </div>`;
  }).join("");
  $("recent").innerHTML = `<div class="recent"><div class="table-head"><span>날짜</span><span>내용</span><span>분류·계좌</span><span class="r">금액</span><span class="r">거래 후 잔액</span></div>${rows}</div>`;
}

$("f-account").onchange = update;
$("accounts").onclick = (e) => {
  const a = e.target.closest("a[data-id]");
  if (!a) return;
  e.preventDefault();
  $("f-account").value = a.dataset.id;
  update();
};

init();
