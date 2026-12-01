// 구독 관리 화면

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
let users = [];
let accounts = [];
let subs = [];

const userId = () => Number($("f-user").value);
const accountId = () => Number($("f-account").value);

async function init() {
  $("subs").innerHTML = loadingHtml();
  try {
    accounts = await Api.listAccounts();
    users = await Api.usersOf(accounts);
  } catch (e) {
    $("subs").innerHTML = errorHtml(e);
    $("candidates").innerHTML = "";
    return;
  }
  if (!users.length) {
    $("subs").innerHTML = emptyHtml("사용자가 없어요", "사용자·계좌 화면에서 먼저 사용자를 만들어 주세요.", '<a class="btn primary" href="accounts.html">사용자 만들기</a>');
    $("candidates").innerHTML = "";
    $("add-sub").disabled = true;
    return;
  }
  $("f-user").innerHTML = users.map((u) => `<option value="${u.id}">${esc(u.name)}</option>`).join("");
  const fromUrl = Number(params.get("userId"));
  if (users.some((u) => u.id === fromUrl)) $("f-user").value = String(fromUrl);
  await update();
}

async function update() {
  history.replaceState(null, "", `subscriptions.html?userId=${userId()}`);
  const mine = accounts.filter((a) => a.userId === userId());
  $("f-account").innerHTML = mine.map((a) => `<option value="${a.id}">${esc(a.accountName)}</option>`).join("");
  $("f-account").disabled = !mine.length;
  await Promise.all([loadSubs(), loadCandidates()]);
}

async function loadSubs() {
  try {
    const [list, summary] = await Promise.all([Api.listSubscriptions(userId()), Api.subscriptionSummary(userId())]);
    subs = list.sort((a, b) => a.nextPaymentDate.localeCompare(b.nextPaymentDate));
    renderSummary(summary);
    renderSubs();
  } catch (e) {
    $("summary").innerHTML = "";
    $("subs").innerHTML = errorHtml(e);
  }
}

let monthlyTotal = 0;
const monthlyOf = (s) => (s.billingCycle === "YEARLY" ? Number(s.price) / 12 : Number(s.price));

function dday(iso) {
  const n = daysBetween(todayIso(), iso);
  if (n < 0 || n > 7) return "";
  return `<span class="dday">${n === 0 ? "오늘" : `D-${n}`}</span>`;
}

function renderSummary(summary) {
  monthlyTotal = Number(summary.monthlyTotal);
  const next = subs[0];
  $("summary").innerHTML = `
    <div>
      <p class="forecast-label">월 구독료 합계</p>
      <p class="forecast-amount num">${won(monthlyTotal)}</p>
      <p class="hero-note num">구독 ${summary.subscriptionCount}개 · 1년이면 ${won(monthlyTotal * 12)}</p>
    </div>
    <div class="forecast-date">${next
      ? `<strong>${dayLabel(next.nextPaymentDate)} ${dday(next.nextPaymentDate)}</strong><span>다음 결제 ${esc(next.serviceName)} ${won(next.price)}</span>`
      : "<span>예정된 결제가 없어요</span>"}</div>`;
}

function renderSubs() {
  if (!subs.length) {
    $("subs").innerHTML = emptyHtml("등록된 구독이 없어요", "구독 추가를 누르거나 아래 반복 결제 후보에서 확정해 주세요.");
    return;
  }
  const rows = subs.map((s) => {
    const share = monthlyTotal ? Math.round(monthlyOf(s) / monthlyTotal * 100) : 0;
    return `<div class="table-row">
      <span class="name">${esc(s.serviceName)}</span>
      <span>${CYCLE[s.billingCycle] || esc(s.billingCycle)}</span>
      <span class="num">${dayLabel(s.nextPaymentDate)} ${dday(s.nextPaymentDate)}</span>
      <span class="share"><span class="bar"><i style="width:${share}%"></i></span><span class="num">${share}%</span></span>
      <span class="r num">${won(s.price)}</span>
      <span class="actions"><button class="btn ghost" type="button" data-edit="${s.id}">수정</button><button class="btn ghost del" type="button" data-del="${s.id}">삭제</button></span>
    </div>`;
  }).join("");
  $("subs").innerHTML = `<div class="subs"><div class="table-head"><span>서비스</span><span>결제 주기</span><span>다음 결제일</span><span>월 구독료 비중</span><span class="r">금액</span><span></span></div>${rows}</div>`;
}

async function loadCandidates() {
  if (!accountId()) {
    $("candidates").innerHTML = emptyHtml("계좌가 없어요", "계좌가 있어야 거래에서 반복 결제를 찾을 수 있어요.");
    return;
  }
  $("candidates").innerHTML = loadingHtml();
  try {
    const list = await Api.detectSubscriptions(accountId(), userId());
    if (!list.length) {
      $("candidates").innerHTML = emptyHtml("새로 찾은 반복 결제가 없어요", "같은 곳에 매달 비슷한 금액을 3번 이상 낸 거래가 있으면 여기에 나와요.");
      return;
    }
    const rows = list.map((c) => `<div class="table-row">
        <span class="name">${esc(c.merchantName)}</span>
        <span class="num">${c.paymentCount}번</span>
        <span class="num">${c.averageIntervalDays}일마다</span>
        <span class="num">${dayLabel(c.nextExpectedPaymentDate)}</span>
        <span class="r num">${won(c.averageAmount)}</span>
        <span class="btns"><button class="btn small primary" type="button" data-confirm="${esc(c.merchantName)}">구독 확정</button><button class="btn small" type="button" data-reject="${esc(c.merchantName)}">제외</button></span>
      </div>`).join("");
    $("candidates").innerHTML = `<div class="cands"><div class="table-head"><span>결제한 곳</span><span>횟수</span><span>간격</span><span>다음 예상일</span><span class="r">평균 금액</span><span></span></div>${rows}</div>`;
  } catch (e) {
    $("candidates").innerHTML = errorHtml(e);
  }
}

function subForm(title, sub) {
  const fields = [
    { name: "price", label: "금액 (원)", type: "number", min: 1, value: sub.price, required: true, placeholder: "17000" },
    { name: "billingCycle", label: "결제 주기", type: "select", value: sub.billingCycle || "MONTHLY",
      options: [{ value: "MONTHLY", label: "매월" }, { value: "YEARLY", label: "매년" }] },
    { name: "nextPaymentDate", label: "다음 결제일", type: "date", value: sub.nextPaymentDate || todayIso(), required: true },
  ];
  if (!sub.id) fields.unshift({ name: "serviceName", label: "서비스 이름", required: true, placeholder: "예: 넷플릭스" });
  openForm({
    title, fields, submitLabel: sub.id ? "저장" : "추가",
    onSubmit: async (v) => {
      const body = { userId: userId(), price: Number(v.price), billingCycle: v.billingCycle, nextPaymentDate: v.nextPaymentDate };
      if (sub.id) await Api.updateSubscription(sub.id, body);
      else await Api.createSubscription({ ...body, serviceName: v.serviceName.trim() });
      toast(sub.id ? "구독을 저장했어요." : "구독을 추가했어요.");
      await Promise.all([loadSubs(), loadCandidates()]);
    },
  });
}

$("add-sub").onclick = () => subForm("구독 추가", {});

$("subs").onclick = async (e) => {
  const editId = Number(e.target.dataset.edit);
  const delId = Number(e.target.dataset.del);
  if (editId) subForm(`${subs.find((s) => s.id === editId).serviceName} 수정`, subs.find((s) => s.id === editId));
  if (delId) {
    const sub = subs.find((s) => s.id === delId);
    const ok = await confirmBox({ title: `${josa(sub.serviceName, "을", "를")} 삭제할까요?`, message: "구독 목록과 잔액 예측에서 빠져요." });
    if (!ok) return;
    try {
      await Api.deleteSubscription(sub.id, userId());
      toast("구독을 삭제했어요.");
      await Promise.all([loadSubs(), loadCandidates()]);
    } catch (err) {
      showError(err);
    }
  }
};

$("candidates").onclick = async (e) => {
  const confirmName = e.target.dataset.confirm;
  const rejectName = e.target.dataset.reject;
  const body = { userId: userId(), accountId: accountId(), merchantName: confirmName || rejectName };
  if (!body.merchantName) return;
  e.target.disabled = true;
  try {
    if (confirmName) {
      await Api.confirmSubscription(body);
      toast(`${josa(confirmName, "을", "를")} 구독으로 등록했어요.`);
    } else {
      await Api.rejectSubscription(body);
      toast(`${josa(rejectName, "을", "를")} 후보에서 뺐어요.`);
    }
    await Promise.all([loadSubs(), loadCandidates()]);
  } catch (err) {
    e.target.disabled = false;
    showError(err);
  }
};

$("f-user").onchange = update;
$("f-account").onchange = loadCandidates;

init();
