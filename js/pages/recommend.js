// 결제수단 추천 화면

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
let users = [];
let accounts = [];

const userId = () => Number($("f-user").value);

async function init() {
  $("recs").innerHTML = loadingHtml();
  try {
    accounts = await Api.listAccounts();
    users = await Api.usersOf(accounts);
  } catch (e) {
    $("recs").innerHTML = errorHtml(e);
    return;
  }
  if (!users.length) {
    $("recs").innerHTML = emptyHtml("사용자가 없어요", "사용자·계좌 화면에서 먼저 사용자를 만들어 주세요.");
    return;
  }
  $("f-user").innerHTML = users.map((u) => `<option value="${u.id}">${esc(u.name)}</option>`).join("");
  const fromUrl = Number(params.get("userId"));
  if (users.some((u) => u.id === fromUrl)) $("f-user").value = String(fromUrl);
  await update();
}

async function update() {
  history.replaceState(null, "", `recommend.html?userId=${userId()}`);
  for (const id of ["verdict", "plan", "single"]) $(id).innerHTML = "";
  $("recs").innerHTML = loadingHtml();
  try {
    const mine = accounts.filter((a) => a.userId === userId());
    const [txLists, cards] = await Promise.all([
      Promise.all(mine.map((a) => Api.listTransactions(a.id))),
      Api.listPaymentMethods(userId()),
    ]);
    const benefitLists = await Promise.all(cards.map((c) => Api.listCardBenefits(c.id)));
    render(txLists.flat(), cards, benefitLists);
  } catch (e) {
    $("recs").innerHTML = errorHtml(e);
  }
}

// 분류별 지출에 가장 큰 혜택을 주는 카드
function recommend(transactions, cards, benefitLists) {
  const today = todayIso();
  const spend = new Map();
  for (const t of transactions) {
    if (t.type !== "EXPENSE" || !t.category || daysBetween(t.transactionDate, today) > 90) continue;
    spend.set(t.category, (spend.get(t.category) || 0) + Number(t.amount));
  }
  return [...spend].map(([category, total]) => {
    let best = null;
    cards.forEach((card, i) => {
      for (const b of benefitLists[i].filter((x) => x.category === category)) {
        const value = total * Number(b.benefitValue) / 100;
        if (!best || value > best.value) best = { card, benefit: b, value };
      }
    });
    return { category, total, best, monthly: best ? Math.round(best.value / 3) : 0 };
  }).sort((a, b) => b.monthly - a.monthly || b.total - a.total);
}

// 카드 하나로 모든 지출을 냈을 때 한 달 혜택
function singleCard(rows, cards, benefitLists) {
  return cards.map((card, i) => {
    const total = rows.reduce((sum, r) => {
      const rates = benefitLists[i].filter((b) => b.category === r.category).map((b) => Number(b.benefitValue));
      return sum + (rates.length ? r.total * Math.max(...rates) / 100 : 0);
    }, 0);
    return { card, monthly: Math.round(total / 3) };
  }).sort((a, b) => b.monthly - a.monthly);
}

function render(transactions, cards, benefitLists) {
  if (!cards.length) {
    $("verdict").innerHTML = emptyHtml("등록된 카드가 없어요", "카드와 혜택을 등록하면 지출에 맞는 카드를 추천해 드려요.", '<a class="btn primary" href="payment-methods.html">카드 등록하기</a>');
    $("recs").innerHTML = "";
    return;
  }
  const rows = recommend(transactions, cards, benefitLists);
  if (!rows.length) {
    $("verdict").innerHTML = emptyHtml("최근 90일 지출이 없어요", "거래를 기록하면 분류별로 맞는 카드를 추천해 드려요.");
    $("recs").innerHTML = "";
    return;
  }
  const matched = rows.filter((r) => r.best);
  const unmatched = rows.filter((r) => !r.best);
  const totalMonthly = matched.reduce((s, r) => s + r.monthly, 0);
  const singles = singleCard(rows, cards, benefitLists);
  const bestSingle = singles[0];
  const gain = totalMonthly - bestSingle.monthly;

  $("verdict").innerHTML = `
    <p class="forecast-label">추천대로 나눠 쓰면 한 달 예상 혜택</p>
    <p class="forecast-amount num in">${won(totalMonthly)}</p>
    <p class="hero-note num">1년이면 약 ${won(totalMonthly * 12)}${gain > 0 ? ` · 카드 한 장만 쓸 때보다 한 달 <strong class="in">${won(gain)}</strong> 더` : ""}</p>`;

  const plan = new Map();
  for (const r of matched) {
    const id = r.best.card.id;
    if (!plan.has(id)) plan.set(id, { card: r.best.card, items: [], monthly: 0 });
    plan.get(id).items.push(r);
    plan.get(id).monthly += r.monthly;
  }
  $("plan").innerHTML = [...plan.values()].sort((a, b) => b.monthly - a.monthly).map((p) => `
    <div class="plan-row">
      <div class="plan-card"><span class="name">${esc(p.card.cardName)}</span><span class="r num in">한 달 ${won(p.monthly)}</span></div>
      <div class="chips">${p.items.map((r) => `<span class="chip">${esc(r.category)} <b>${BENEFIT_TYPE[r.best.benefit.benefitType] || ""} ${Number(r.best.benefit.benefitValue)}%</b></span>`).join("")}</div>
    </div>`).join("") + (unmatched.length ? `<p class="note plan-note">${unmatched.map((r) => esc(r.category)).join(", ")}은 보유 카드에 맞는 혜택이 없어요.</p>` : "");

  const max = Math.max(totalMonthly, ...singles.map((s) => s.monthly), 1);
  $("single").innerHTML = singles.map((s, i) => `
    <div class="single-row">
      <div class="single-top"><span class="name">${esc(s.card.cardName)}${i === 0 ? ' <span class="dday">한 장이면 이 카드</span>' : ""}</span><span class="num">${won(s.monthly)}</span></div>
      <span class="bar ${i === 0 ? "" : "dim"}"><i style="width:${Math.round(s.monthly / max * 100)}%"></i></span>
    </div>`).join("") + `<div class="single-row total"><div class="single-top"><span class="name">추천대로 나눠 쓰기</span><span class="num in">${won(totalMonthly)}</span></div><span class="bar mint"><i style="width:${Math.round(totalMonthly / max * 100)}%"></i></span></div>`;

  const maxSpend = Math.max(...matched.map((r) => r.total), 1);
  const row = (r) => `<div class="table-row">
      <span class="name">${esc(r.category)}</span>
      <span class="share">${r.best ? `<span class="bar"><i style="width:${Math.round(r.total / maxSpend * 100)}%"></i></span>` : ""}</span>
      <span class="r num">${won(r.total)}</span>
      <span>${r.best ? esc(r.best.card.cardName) : "맞는 혜택 없음"}</span>
      <span>${r.best ? `${BENEFIT_TYPE[r.best.benefit.benefitType] || esc(r.best.benefit.benefitType)} ${Number(r.best.benefit.benefitValue)}%` : "-"}</span>
      <span class="r num ${r.monthly ? "in" : ""}">${r.monthly ? won(r.monthly) : "-"}</span>
    </div>`;
  $("recs").innerHTML = `<div class="recs">
    <div class="table-head"><span>분류</span><span>최근 90일 지출</span><span></span><span>추천 카드</span><span>혜택</span><span class="r">한 달 예상 혜택</span></div>
    ${matched.map(row).join("")}
    ${unmatched.length ? `<div class="group-label">보유 카드에 맞는 혜택이 없는 지출</div>${unmatched.map(row).join("")}` : ""}
  </div>`;
}

$("f-user").onchange = update;

init();
