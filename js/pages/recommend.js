// 결제수단 추천 화면

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
let users = [];

const userId = () => Number($("f-user").value);
const percent = (rate) => `${+(Number(rate) * 100).toFixed(1)}%`;
const benefitText = (b) => `${BENEFIT_TYPE[b.benefitType] || esc(b.benefitType)} ${percent(b.benefitRate)}`;

async function init() {
  $("recs").innerHTML = loadingHtml();
  try {
    users = await Api.usersOf(await Api.listAccounts());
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
  for (const id of ["verdict", "plan", "spending"]) $(id).innerHTML = "";
  $("recs").innerHTML = loadingHtml();
  try {
    const [result, mine] = await Promise.all([Api.recommendCards(userId()), Api.listPaymentMethods(userId()).catch(() => [])]);
    render(result, new Set(mine.map((p) => p.cardProductId)));
  } catch (e) {
    $("recs").innerHTML = errorHtml(e);
  }
}

function render(result, owned) {
  renderSpending(result);
  const cards = result.recommendations || [];
  if (!Number(result.totalSpending)) {
    $("verdict").innerHTML = emptyHtml("최근 30일 지출이 없어요", "거래를 기록하면 지출에 맞는 카드를 추천해 드려요.", '<a class="btn primary" href="transactions.html">거래 기록</a>');
    $("recs").innerHTML = "";
    return;
  }
  if (!cards.length) {
    $("verdict").innerHTML = emptyHtml("지출에 맞는 카드를 찾지 못했어요", "모아 둔 카드 혜택 중 최근 지출 분류와 맞는 것이 없어요.");
    $("recs").innerHTML = "";
    return;
  }

  const ownedMark = (c) => (owned.has(c.cardId) ? ' <span class="dday">내 카드</span>' : "");
  const top = cards[0];
  $("verdict").innerHTML = `
    <p class="forecast-label">가장 잘 맞는 카드로 한 달 예상 혜택</p>
    <p class="forecast-amount num in">${won(top.illustrativeBenefit)}</p>
    <p class="hero-note">${esc(top.cardCompany)} ${esc(top.cardName)}${ownedMark(top)} · 1년이면 약 <span class="num">${won(Number(top.illustrativeBenefit) * 12)}</span></p>`;

  $("plan").innerHTML = cards.map((c) => `
    <div class="plan-row">
      <div class="plan-card"><span class="name">${esc(c.cardCompany)} ${esc(c.cardName)}${ownedMark(c)}</span><span class="r num in">한 달 ${won(c.illustrativeBenefit)}</span></div>
      <div class="plan-meta">${CARD_TYPE[c.cardType] ? `${CARD_TYPE[c.cardType]} · ` : ""}최근 지출의 <span class="num">${+Number(c.matchScore).toFixed(1)}%</span>가 혜택 분류${/^https?:\/\//.test(c.sourceUrl || "") ? ` · <a class="more" href="${esc(c.sourceUrl)}" target="_blank" rel="noopener noreferrer">카드사 안내</a>` : ""}</div>
      <div class="chips">${c.matchedBenefits.map((b) => `<span class="chip">${esc(categoryLabel(b.category))} <b>${benefitText(b)}</b></span>`).join("")}</div>
    </div>`).join("");

  const spend = result.spendingByCategory || {};
  const rows = cards.flatMap((c) => c.matchedBenefits.map((b, i) => `<div class="table-row">
      <span class="name">${i === 0 ? esc(c.cardName) : ""}</span>
      <span>${esc(categoryLabel(b.category))}</span>
      <span>${benefitText(b)}</span>
      <span class="evidence" title="${esc(b.evidence || "")}">${esc(b.evidence || "-")}</span>
      <span class="r num">${won(spend[b.category] || 0)}</span>
      <span class="r num in">${won(Number(spend[b.category] || 0) * Number(b.benefitRate))}</span>
    </div>`)).join("");
  $("recs").innerHTML = `<div class="recs">
    <div class="table-head"><span>카드</span><span>분류</span><span>혜택</span><span>카드사 안내 문구</span><span class="r">30일 지출</span><span class="r">예상 혜택</span></div>
    ${rows}
  </div>`;
}

function renderSpending(result) {
  const entries = Object.entries(result.spendingByCategory || {}).map(([k, v]) => [k, Number(v)]).sort((a, b) => b[1] - a[1]);
  $("period").textContent = result.startDate ? `${shortDate(result.startDate)}부터 ${shortDate(result.endDate)}까지` : "";
  if (!entries.length) {
    $("spending").innerHTML = "";
    return;
  }
  const max = entries[0][1] || 1;
  $("spending").innerHTML = entries.map(([code, amount]) => `
    <div class="single-row">
      <div class="single-top"><span class="name">${esc(categoryLabel(code))}</span><span class="num">${won(amount)}</span></div>
      <span class="bar ${code === "OTHER" ? "dim" : ""}"><i style="width:${Math.round(amount / max * 100)}%"></i></span>
    </div>`).join("") + `<div class="single-row total"><div class="single-top"><span class="name">합계</span><span class="num">${won(result.totalSpending)}</span></div></div>`;
}

$("f-user").onchange = update;

init();
