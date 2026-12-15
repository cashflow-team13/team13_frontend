// 잔액 예측 화면

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
let accounts = [];
let users = [];

const userId = () => Number($("f-user").value);
function threshold() { return Math.max(0, Number($("f-threshold").value) || 0); }

async function init() {
  $("f-threshold").value = params.get("threshold") || CONFIG.RISK_THRESHOLD;
  $("calendar").innerHTML = loadingHtml();
  try {
    accounts = await Api.listAccounts();
    users = await Api.usersOf(accounts);
  } catch (e) {
    $("chart").innerHTML = errorHtml(e);
    $("calendar").innerHTML = "";
    return;
  }
  if (!users.length) {
    $("chart").style.height = "auto";
    $("chart").innerHTML = emptyHtml("예측할 계좌가 없어요", "계좌를 만들고 거래를 기록하면 앞으로의 잔액을 계산해 드려요.", '<a class="btn primary" href="accounts.html">계좌 만들기</a>');
    $("calendar").innerHTML = "";
    return;
  }
  $("f-user").innerHTML = users.map((u) => `<option value="${u.id}">${esc(u.name)}</option>`).join("");
  const fromAccount = accounts.find((a) => a.id === Number(params.get("accountId")));
  const fromUrl = Number(params.get("userId")) || (fromAccount && fromAccount.userId);
  if (users.some((u) => u.id === fromUrl)) $("f-user").value = String(fromUrl);
  update();
}

// 수입이 있는 날과 평소보다 지출이 큰 날
function eventsOf(days) {
  const median = (list) => {
    const sorted = [...list].sort((a, b) => a - b);
    return sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
  };
  const usual = median(days.map((d) => Number(d.predictedExpense)));
  const usualByCategory = {};
  for (const d of days) {
    for (const code of Object.keys(d.predictedExpenseByCategory || {})) usualByCategory[code] = true;
  }
  for (const code of Object.keys(usualByCategory)) {
    usualByCategory[code] = median(days.map((d) => Number((d.predictedExpenseByCategory || {})[code] || 0)));
  }
  const events = [];
  for (const d of days) {
    if (Number(d.predictedIncome) > 0) events.push({ date: d.date, name: "예상 수입", type: "INCOME", amount: Number(d.predictedIncome) });
    const extra = Number(d.predictedExpense) - usual;
    if (extra < 10000 || extra < usual) continue;
    const [code] = Object.entries(d.predictedExpenseByCategory || {})
      .map(([c, v]) => [c, Number(v) - (usualByCategory[c] || 0)])
      .sort((a, b) => b[1] - a[1])[0] || ["OTHER"];
    events.push({ date: d.date, name: `${categoryLabel(code)} 지출`, type: "EXPENSE", amount: Math.round(extra), category: code });
  }
  return events;
}

async function update() {
  const q = new URLSearchParams({ userId: userId(), threshold: threshold() });
  history.replaceState(null, "", `forecast.html?${q}`);

  try {
    const [res, alert] = await Promise.all([Api.getForecast(userId()), Api.getBalanceAlert(userId(), threshold())]);
    const days = res.dailyForecasts || [];
    const points = [{ date: res.startDate, balance: Number(res.currentBalance) }, ...days.map((d) => ({ date: d.date, balance: Number(d.predictedBalance) }))];
    const events = eventsOf(days);
    const income = events.find((e) => e.type === "INCOME");
    const f = { points, events, threshold: threshold(), payday: income ? income.date : null };
    const low = points.slice(1).reduce((m, p) => (p.balance < m.balance ? p : m), points[points.length - 1]);

    $("risk").innerHTML = riskHtml(alert, low);
    $("chart").style.height = "";
    drawTimeline($("chart"), f);

    $("strip").innerHTML = `
      <div><div class="k">지금, 모든 계좌</div><div class="v num">${won(res.currentBalance)}</div></div>
      <div><div class="k">가장 적을 때, ${shortDate(low.date)}</div><div class="v num ${low.balance < f.threshold ? "warn-text" : ""}">${won(low.balance)}</div></div>
      <div><div class="k">${shortDate(res.endDate)}</div><div class="v num">${won(res.endingBalance)}</div></div>
      <div><div class="k">30일 예상 지출</div><div class="v num">${won(res.totalPredictedExpense)}</div></div>`;

    renderCategories(res);
    $("ev-count").textContent = events.length ? `눈에 띄는 날 ${events.length}일` : "";
    renderCashCalendar($("calendar"), f);
  } catch (e) {
    $("risk").innerHTML = "";
    $("strip").innerHTML = "";
    $("categories").innerHTML = "";
    $("calendar").innerHTML = "";
    $("chart").innerHTML = errorHtml(e);
  }
}

function riskHtml(alert, low) {
  let level = "good";
  let title = "앞으로 30일은 괜찮아요";
  let body = `가장 적을 때도 ${won(low.balance)}은 남아요.`;
  if (alert.lowBalanceRisk && low.balance < 0) {
    level = "crit";
    title = `${shortDate(low.date)}쯤 잔액이 마이너스가 될 수 있어요`;
    body = `가장 적을 때 ${won(low.balance)}이에요. 큰 지출은 조금 미루는 게 좋아요.`;
  } else if (alert.lowBalanceRisk) {
    level = "warn";
    title = `${shortDate(alert.firstRiskDate)}부터 잔액이 ${won(alert.minimumBalance)} 아래로 내려가요`;
    body = `그날 예상 잔액은 ${won(alert.predictedBalanceAtRisk)}, 가장 적을 때는 ${shortDate(low.date)} ${won(low.balance)}이에요.`;
  }
  return `<div class="notice ${level}" role="${level === "good" ? "status" : "alert"}">
    ${icon(LEVEL_ICON[level])}
    <div style="flex:1;min-width:0"><strong>${esc(title)}</strong><p>${esc(body)}</p></div>
  </div>`;
}

function renderCategories(res) {
  const entries = Object.entries(res.totalPredictedExpenseByCategory || {}).map(([k, v]) => [k, Number(v)]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  $("cat-total").textContent = entries.length ? `합계 ${won(res.totalPredictedExpense)}` : "";
  if (!entries.length) {
    $("categories").innerHTML = emptyHtml("예상되는 지출이 없어요", "최근 거래가 쌓이면 분류별로 나눠 보여 드려요.");
    return;
  }
  const max = entries[0][1];
  $("categories").innerHTML = entries.map(([code, amount]) => `
    <div class="single-row">
      <div class="single-top"><span class="name">${esc(categoryLabel(code))}</span><span class="num">${won(amount)}</span></div>
      <span class="bar ${code === "OTHER" ? "dim" : ""}"><i style="width:${Math.round(amount / max * 100)}%"></i></span>
    </div>`).join("");
}

$("f-user").onchange = update;
$("threshold-form").onsubmit = (e) => { e.preventDefault(); update(); };
$("f-threshold").onchange = update;

init();
