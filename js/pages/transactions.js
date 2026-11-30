// 거래 내역 화면

const $ = (id) => document.getElementById(id);
let accounts = [];
let transactions = [];
const params = new URLSearchParams(location.search);
let typeFilter = ["INCOME", "EXPENSE"].includes(params.get("type")) ? params.get("type") : "";

const accountOf = (id) => accounts.find((a) => a.id === id);
const byNewest = (a, b) => b.transactionDate.localeCompare(a.transactionDate) || b.id - a.id;

async function init() {
  $("tx-list").innerHTML = loadingHtml();
  $("f-month").value = params.get("month") || "";
  $("f-search").value = params.get("q") || "";
  setTypeButtons();
  try {
    accounts = await Api.listAccounts();
  } catch (e) {
    $("summary").innerHTML = "";
    $("tx-list").innerHTML = errorHtml(e);
    return;
  }
  $("f-account").innerHTML = `<option value="">모든 계좌</option>` + accounts.map((a) => `<option value="${a.id}">${esc(a.accountName)}</option>`).join("");
  const fromUrl = Number(params.get("accountId"));
  if (accountOf(fromUrl)) $("f-account").value = String(fromUrl);
  await loadTransactions();
  if (params.get("new") === "1") openTxForm("거래 기록", {});
}

async function loadTransactions() {
  try {
    transactions = await Api.listTransactions($("f-account").value || null);
    render();
  } catch (e) {
    $("summary").innerHTML = "";
    $("tx-list").innerHTML = errorHtml(e);
  }
}

function setTypeButtons() {
  $("f-type").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.type === typeFilter)));
}

function syncUrl() {
  const q = new URLSearchParams();
  if ($("f-account").value) q.set("accountId", $("f-account").value);
  if (typeFilter) q.set("type", typeFilter);
  if ($("f-month").value) q.set("month", $("f-month").value);
  if ($("f-search").value.trim()) q.set("q", $("f-search").value.trim());
  history.replaceState(null, "", `transactions.html${q.toString() ? "?" + q : ""}`);
}

// 거래 후 잔액
function balancesAfter(account, list) {
  const map = new Map();
  let bal = Number(account.balance);
  for (const t of [...list].sort(byNewest)) {
    map.set(t.id, bal);
    bal -= t.type === "INCOME" ? Number(t.amount) : -Number(t.amount);
  }
  return map;
}

function filtered() {
  const month = $("f-month").value;
  const q = $("f-search").value.trim().toLowerCase();
  return transactions
    .filter((t) => !typeFilter || t.type === typeFilter)
    .filter((t) => !month || t.transactionDate.startsWith(month))
    .filter((t) => !q || `${t.merchantName || ""} ${t.category || ""}`.toLowerCase().includes(q))
    .sort(byNewest);
}

function render() {
  syncUrl();
  const list = filtered();
  const account = accountOf(Number($("f-account").value));
  const after = account ? balancesAfter(account, transactions) : null;

  const inSum = list.filter((t) => t.type === "INCOME").reduce((s, t) => s + Number(t.amount), 0);
  const outSum = list.filter((t) => t.type === "EXPENSE").reduce((s, t) => s + Number(t.amount), 0);
  const net = inSum - outSum;
  $("summary").innerHTML = `
    <div><div class="k">거래</div><div class="v num">${list.length}건</div></div>
    <div><div class="k">들어온 돈</div><div class="v num in">${won(inSum)}</div></div>
    <div><div class="k">나간 돈</div><div class="v num">${won(outSum)}</div></div>
    <div><div class="k">차이</div><div class="v num ${net > 0 ? "in" : ""}">${net > 0 ? "+" : net < 0 ? "-" : ""}${won(Math.abs(net))}</div></div>`;

  if (!list.length) {
    $("tx-list").innerHTML = transactions.length
      ? emptyHtml("조건에 맞는 거래가 없어요", "검색어나 월을 바꿔 보세요.")
      : emptyHtml("아직 기록된 거래가 없어요", "첫 거래를 기록해 보세요.", '<button class="btn primary" type="button" onclick="openTxForm(\'거래 기록\', {})">거래 기록</button>');
    return;
  }

  let html = "", day = null;
  for (const t of list) {
    if (t.transactionDate !== day) {
      if (day) html += "</ul>";
      day = t.transactionDate;
      const dnet = list.filter((x) => x.transactionDate === day).reduce((s, x) => s + (x.type === "INCOME" ? 1 : -1) * x.amount, 0);
      html += `<div class="day"><span class="d">${dayLabel(day)}</span><span class="net num ${dnet > 0 ? "in" : ""}">${dnet > 0 ? "+" : "-"}${money(Math.abs(dnet))}</span></div><ul class="list">`;
    }
    const isIn = t.type === "INCOME";
    const acc = accountOf(t.accountId);
    const sub = [t.category, account ? "" : acc && acc.accountName].filter(Boolean).join(", ");
    html += `<li><div class="row tx" data-id="${t.id}">
      <span class="name">${esc(t.merchantName || (isIn ? "입금" : "출금"))}</span>
      <span class="meta cat">${esc(sub)}</span>
      <span class="amt ${isIn ? "in" : ""}">${isIn ? "+" : "-"}${money(t.amount)}</span>
      ${account ? `<span class="after num">${money(after.get(t.id))}</span>` : ""}
      <span class="actions"><button class="btn ghost" type="button" data-edit="${t.id}">수정</button><button class="btn ghost del" type="button" data-del="${t.id}">삭제</button></span>
    </div></li>`;
  }
  const thead = `<div class="thead" aria-hidden="true"><span>내용</span><span>분류</span><span class="r">금액</span>${account ? '<span class="r">거래 후 잔액</span>' : ""}<span></span></div>`;
  $("tx-list").innerHTML = `<div class="txs has-act ${account ? "has-bal" : ""}">${thead}${html}</ul></div>`;
}

function openTxForm(title, tx) {
  if (!accounts.length) {
    toast("계좌가 없어 거래를 기록할 수 없어요. 먼저 계좌를 만들어 주세요.", true);
    return;
  }
  const fields = [
    { name: "type", label: "구분", type: "select", value: tx.type || "EXPENSE",
      options: [{ value: "EXPENSE", label: "출금 (쓴 돈)" }, { value: "INCOME", label: "입금 (받은 돈)" }] },
    { name: "amount", label: "금액 (원)", type: "number", min: 1, value: tx.amount, required: true, placeholder: "15000" },
    { name: "merchantName", label: "내용", value: tx.merchantName, placeholder: "예: 스타벅스, 월급" },
    { name: "category", label: "분류", value: tx.category, placeholder: "예: 식비, 교통, 급여" },
    { name: "transactionDate", label: "날짜", type: "date", value: tx.transactionDate || todayIso(), required: true },
  ];
  if (!tx.id) {
    fields.unshift({ name: "accountId", label: "계좌", type: "select", value: $("f-account").value || accounts[0].id,
      options: accounts.map((a) => ({ value: a.id, label: a.accountName })) });
  }
  openForm({
    title, fields, submitLabel: tx.id ? "저장" : "기록",
    onSubmit: async (v) => {
      const body = { amount: Number(v.amount), type: v.type, category: v.category.trim() || null, merchantName: v.merchantName.trim() || null, transactionDate: v.transactionDate };
      if (tx.id) await Api.updateTransaction(tx.id, body);
      else await Api.createTransaction({ accountId: Number(v.accountId), ...body });
      accounts = await Api.listAccounts();
      toast(tx.id ? "거래를 저장했어요." : "거래를 기록했어요. 계좌 잔액에도 반영됐어요.");
      await loadTransactions();
    },
  });
}

$("add-tx").onclick = () => openTxForm("거래 기록", {});

// 모바일용 선택 창
const isPhone = () => window.matchMedia("(max-width: 640px)").matches;
function chooseAction(tx) {
  return new Promise((resolve) => {
    const { scrim, close } = openDialog(`
      <div class="dialog" role="dialog" aria-modal="true">
        <h3>${esc(tx.merchantName || "거래")}</h3>
        <div class="dialog-body"><p>${dayLabel(tx.transactionDate)} ${tx.type === "INCOME" ? "+" : "-"}${won(tx.amount)}</p></div>
        <div class="dialog-foot">
          <button type="button" data-a="">닫기</button>
          <button type="button" class="danger-fill" data-a="del">삭제</button>
          <button type="button" class="primary" data-a="edit">수정</button>
        </div>
      </div>`);
    scrim.querySelectorAll("[data-a]").forEach((b) => (b.onclick = () => { close(); resolve(b.dataset.a); }));
  });
}

$("tx-list").onclick = async (e) => {
  let editId = Number(e.target.dataset.edit);
  let delId = Number(e.target.dataset.del);
  const row = e.target.closest(".tx[data-id]");
  if (!editId && !delId && row && isPhone()) {
    const id = Number(row.dataset.id);
    const pick = await chooseAction(transactions.find((t) => t.id === id));
    if (pick === "edit") editId = id;
    if (pick === "del") delId = id;
  }
  if (editId) openTxForm("거래 수정", transactions.find((t) => t.id === editId));
  if (delId) {
    const tx = transactions.find((t) => t.id === delId);
    const ok = await confirmBox({ title: "이 거래를 삭제할까요?", message: `${dayLabel(tx.transactionDate)} ${tx.merchantName || ""} ${won(tx.amount)}. 삭제하면 계좌 잔액도 다시 계산돼요.` });
    if (!ok) return;
    try {
      await Api.deleteTransaction(tx.id);
      accounts = await Api.listAccounts();
      toast("거래를 삭제했어요.");
      await loadTransactions();
    } catch (err) {
      showError(err);
    }
  }
};

$("f-type").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  typeFilter = b.dataset.type;
  setTypeButtons();
  render();
};
$("filters").onsubmit = (e) => e.preventDefault();
$("f-account").onchange = loadTransactions;
$("f-month").onchange = render;
$("f-search").oninput = render;

init();
