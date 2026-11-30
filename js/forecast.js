// 잔액 예측 계산, 백엔드 예측 API 생기면 교체

const DAY_MS = 24 * 60 * 60 * 1000;
const LOOKBACK_DAYS = 90;

function parseIso(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function toIso(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

function buildForecast({ account, transactions, subscriptions = [], days = 30, threshold = 0 }) {
  const today = parseIso(todayIso());
  const end = addDays(today, days);
  const since = addDays(today, -LOOKBACK_DAYS);

  const recent = transactions.filter((t) => {
    const d = parseIso(t.transactionDate);
    return d > since && d <= today;
  });

  // 반복 거래 찾기
  const groups = {};
  for (const t of recent) {
    if (!t.merchantName) continue;
    const key = `${t.type}|${t.merchantName.trim()}`;
    (groups[key] = groups[key] || []).push(t);
  }

  const events = [];
  const recurringIds = new Set();
  const recurringNames = new Set();

  for (const list of Object.values(groups)) {
    if (list.length < 2) continue;
    list.sort((a, b) => a.transactionDate.localeCompare(b.transactionDate));
    const dates = list.map((t) => parseIso(t.transactionDate));
    let gapSum = 0;
    for (let i = 1; i < dates.length; i++) gapSum += (dates[i] - dates[i - 1]) / DAY_MS;
    const gap = Math.round(gapSum / (dates.length - 1));
    if (gap < 25 || gap > 35) continue;

    // 금액 차이 10% 이내
    const avg = list.reduce((s, t) => s + Number(t.amount), 0) / list.length;
    if (list.some((t) => Math.abs(Number(t.amount) - avg) > avg * 0.1)) continue;

    const last = list[list.length - 1];
    list.forEach((t) => recurringIds.add(t.id));
    recurringNames.add(last.merchantName.trim().toLowerCase());

    let next = addDays(dates[dates.length - 1], gap);
    while (next <= end) {
      if (next > today) {
        events.push({
          date: toIso(next),
          name: last.merchantName,
          type: last.type,
          amount: Number(last.amount),
          category: last.category || "",
          source: "반복 거래",
        });
      }
      next = addDays(next, gap);
    }
  }

  // 나머지 지출 하루 평균
  const irregular = recent
    .filter((t) => t.type === "EXPENSE" && !recurringIds.has(t.id))
    .reduce((s, t) => s + Number(t.amount), 0);
  const dailySpend = irregular / LOOKBACK_DAYS;

  // 아직 안 들어간 구독
  for (const s of subscriptions) {
    if (!s.nextPaymentDate || recurringNames.has(String(s.serviceName).trim().toLowerCase())) continue;
    let next = parseIso(s.nextPaymentDate);
    while (next <= end) {
      if (next > today) {
        events.push({ date: toIso(next), name: s.serviceName, type: "EXPENSE", amount: Number(s.price), category: "구독", source: "구독" });
      }
      if (s.billingCycle === "YEARLY") next = addDays(next, 365);
      else next = addDays(next, 30);
    }
  }

  events.sort((a, b) => a.date.localeCompare(b.date));

  // 하루씩 잔액 계산
  let balance = Number(account.balance);
  const points = [{ date: toIso(today), balance }];
  let minBalance = balance;
  let minDate = toIso(today);
  let firstBelowDate = balance < threshold ? toIso(today) : null;

  for (let i = 1; i <= days; i++) {
    const date = toIso(addDays(today, i));
    balance -= dailySpend;
    for (const ev of events) {
      if (ev.date === date) balance += ev.type === "INCOME" ? ev.amount : -ev.amount;
    }
    points.push({ date, balance });
    if (balance < minBalance) { minBalance = balance; minDate = date; }
    if (firstBelowDate === null && balance < threshold) firstBelowDate = date;
  }

  let level = "good";
  if (minBalance < 0) level = "crit";
  else if (minBalance < threshold) level = "warn";

  return { points, events, dailySpend, minBalance, minDate, firstBelowDate, endBalance: balance, level, threshold };
}

const LEVEL_TEXT = { good: "안정", warn: "주의", crit: "위험" };
const LEVEL_ICON = { good: "check", warn: "alert", crit: "alert" };

// 위험 알림 문구
function riskMessage(f, accountName) {
  if (f.level === "crit") {
    return {
      title: `${shortDate(f.minDate)}쯤 ${accountName} 잔액이 마이너스가 될 수 있어요`,
      body: `가장 적을 때 ${won(f.minBalance)}이에요. 큰 지출은 조금 미루는 게 좋아요.`,
    };
  }
  if (f.level === "warn") {
    return {
      title: `${shortDate(f.firstBelowDate)}부터 ${accountName} 잔액이 ${won(f.threshold)} 아래로 내려가요`,
      body: `가장 적을 때는 ${shortDate(f.minDate)}, ${won(f.minBalance)}이에요.`,
    };
  }
  return {
    title: `${josa(accountName, "은", "는")} 당분간 괜찮아요`,
    body: `가장 적을 때도 ${won(f.minBalance)}은 남아요.`,
  };
}

function noticeHtml(f, accountName, link) {
  const m = riskMessage(f, accountName);
  return `<div class="notice ${f.level}" role="${f.level === "good" ? "status" : "alert"}">
    ${icon(LEVEL_ICON[f.level])}
    <div style="flex:1;min-width:0"><strong>${esc(m.title)}</strong><p>${esc(m.body)}</p></div>
    ${link ? `<a class="more" href="${link}">예측 보기</a>` : ""}
  </div>`;
}

// 일정 구분
function eventKind(ev) {
  if (ev.type === "INCOME") return /급여|월급/.test(ev.category + ev.name) ? "급여" : "입금";
  if (ev.source === "구독" || ev.category === "구독") return "구독";
  return "고정지출";
}

// 다음 월급날
function nextPayday(f) {
  const ev = f.events.find((e) => e.type === "INCOME");
  return ev ? ev.date : null;
}

// 월급날 전 최저 잔액
function lowestBefore(f, untilIso) {
  const pts = f.points.slice(1).filter((p) => !untilIso || p.date < untilIso);
  if (!pts.length) return f.points[0];
  return pts.reduce((m, p) => (p.balance < m.balance ? p : m), pts[0]);
}
