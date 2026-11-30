// 사용자·계좌 화면

let users = [];        // 화면에 보이는 사용자
let accounts = [];     // 전체 계좌
let selectedUserId = Number(new URLSearchParams(location.search).get("userId")) || null;
const $ = (id) => document.getElementById(id);

// 사용자 전체 조회 API가 없어서 아는 id를 저장해 둠
const KNOWN_KEY = "cashflow-known-users";
function knownUserIds() {
  try { return JSON.parse(localStorage.getItem(KNOWN_KEY)) || []; } catch (e) { return []; }
}
function rememberUser(id) {
  const ids = new Set(knownUserIds());
  ids.add(Number(id));
  try { localStorage.setItem(KNOWN_KEY, JSON.stringify([...ids])); } catch (e) {}
}
function forgetUser(id) {
  try { localStorage.setItem(KNOWN_KEY, JSON.stringify(knownUserIds().filter((x) => x !== Number(id)))); } catch (e) {}
}

async function loadAll() {
  if (!users.length) $("users").innerHTML = `<li>${loadingHtml()}</li>`;
  try {
    accounts = await Api.listAccounts();
    if (CONFIG.USE_MOCK) {
      users = await Api.listUsersMock();
    } else {
      const ids = new Set([...accounts.map((a) => a.userId), ...knownUserIds()]);
      const results = await Promise.allSettled([...ids].map((id) => Api.getUser(id)));
      users = results.filter((r) => r.status === "fulfilled").map((r) => r.value);
    }
    users.sort((a, b) => a.id - b.id);
    if (!users.some((u) => u.id === selectedUserId)) selectedUserId = users.length ? users[0].id : null;
    renderUsers();
    renderAccounts();
  } catch (e) {
    $("users").innerHTML = `<li>${errorHtml(e)}</li>`;
    $("accounts").innerHTML = "";
  }
}

function renderUsers() {
  $("user-count").textContent = users.length ? `${users.length}명` : "";
  if (!users.length) {
    $("users").innerHTML = `<li>${emptyHtml("등록된 사용자가 없어요", "사용자 추가를 눌러 첫 사용자를 만들어 주세요.")}</li>`;
    return;
  }
  $("users").innerHTML = users.map((u) => `
    <li aria-selected="${u.id === selectedUserId}">
      <div class="row" style="grid-template-columns:minmax(0,1fr) auto;cursor:pointer" data-id="${u.id}" tabindex="0" role="button" aria-label="${esc(u.name)} 선택">
        <span style="min-width:0"><span class="name" style="display:block">${esc(u.name)}</span><span class="meta">${esc(u.email)}</span></span>
        <span class="actions">
          <button class="btn ghost" type="button" data-edit="${u.id}">수정</button>
          <button class="btn ghost del" type="button" data-del="${u.id}">삭제</button>
        </span>
      </div>
    </li>`).join("");
}

function renderAccounts() {
  const user = users.find((u) => u.id === selectedUserId);
  $("add-account").disabled = !user;
  $("account-title").textContent = user ? `${user.name}님의 계좌` : "계좌";
  if (user) history.replaceState(null, "", `accounts.html?userId=${user.id}`);

  if (!user) {
    $("accounts").innerHTML = `<li>${emptyHtml("사용자를 골라 주세요", "왼쪽에서 사용자를 고르면 계좌가 여기에 나와요.")}</li>`;
    $("account-sum").hidden = true;
    return;
  }
  const mine = accounts.filter((a) => a.userId === user.id);
  $("accounts").innerHTML = mine.length
    ? mine.map((a) => `
      <li><div class="row acc">
        <span class="name">${esc(a.accountName)}</span>
        <span class="bal num">${won(a.balance)}</span>
        <span class="meta"><a class="more" href="transactions.html?accountId=${a.id}">거래 내역</a>&nbsp;&nbsp;<a class="more" href="forecast.html?accountId=${a.id}">잔액 예측</a></span>
        <span class="actions" style="justify-content:flex-end">
          <button class="btn ghost" type="button" data-rename="${a.id}">이름 바꾸기</button>
          <button class="btn ghost del" type="button" data-del-account="${a.id}">삭제</button>
        </span>
      </div></li>`).join("")
    : `<li>${emptyHtml("계좌가 없어요", `계좌 추가를 눌러 ${user.name}님의 첫 계좌를 만들어 주세요.`)}</li>`;

  $("account-sum").hidden = !mine.length;
  $("account-sum").style.marginTop = "16px";
  $("account-sum").innerHTML = `
    <div><div class="k">계좌</div><div class="v num">${mine.length}개</div></div>
    <div><div class="k">잔액 합계</div><div class="v num">${won(mine.reduce((s, a) => s + Number(a.balance), 0))}</div></div>`;
}

function selectUser(id) {
  selectedUserId = id;
  renderUsers();
  renderAccounts();
}

// 사용자
$("add-user").onclick = () => openForm({
  title: "사용자 추가",
  submitLabel: "추가",
  fields: [
    { name: "name", label: "이름", required: true, placeholder: "홍길동" },
    { name: "email", label: "이메일", type: "email", required: true, placeholder: "name@example.com" },
  ],
  onSubmit: async (v) => {
    const user = await Api.createUser({ name: v.name.trim(), email: v.email.trim() });
    rememberUser(user.id);
    selectedUserId = user.id;
    toast(`${user.name}님을 추가했어요.`);
    await loadAll();
  },
});

$("find-form").onsubmit = async (e) => {
  e.preventDefault();
  const id = $("find-user-id").value;
  if (!id) return;
  try {
    const user = await Api.getUser(id);
    rememberUser(user.id);
    selectedUserId = user.id;
    await loadAll();
  } catch (err) {
    showError(err.status === 404 ? new Error(`${id}번 사용자가 없어요. 번호를 다시 확인해 주세요.`) : err);
  }
};

$("users").onclick = async (e) => {
  const editId = Number(e.target.dataset.edit);
  const delId = Number(e.target.dataset.del);

  if (editId) {
    const u = users.find((x) => x.id === editId);
    openForm({
      title: "사용자 정보 수정",
      fields: [
        { name: "name", label: "이름", value: u.name, required: true },
        { name: "email", label: "이메일", type: "email", value: u.email, required: true },
      ],
      onSubmit: async (v) => {
        await Api.updateUser(u.id, { name: v.name.trim(), email: v.email.trim() });
        toast("사용자 정보를 저장했어요.");
        await loadAll();
      },
    });
    return;
  }

  if (delId) {
    const u = users.find((x) => x.id === delId);
    const ok = await confirmBox({ title: `${u.name}님을 삭제할까요?`, message: "삭제한 사용자는 되돌릴 수 없어요." });
    if (!ok) return;
    try {
      await Api.deleteUser(u.id);
      forgetUser(u.id);
      toast(`${u.name}님을 삭제했어요.`);
      await loadAll();
    } catch (err) {
      showError(err);
    }
    return;
  }

  const row = e.target.closest(".row[data-id]");
  if (row) selectUser(Number(row.dataset.id));
};

$("users").onkeydown = (e) => {
  const row = e.target.closest(".row[data-id]");
  if (row && (e.key === "Enter" || e.key === " ") && e.target === row) {
    e.preventDefault();
    selectUser(Number(row.dataset.id));
  }
};

// 계좌
$("add-account").onclick = () => openForm({
  title: "계좌 추가",
  submitLabel: "추가",
  fields: [
    { name: "accountName", label: "계좌 이름", required: true, placeholder: "예: 생활비 통장" },
    { name: "balance", label: "현재 잔액 (원)", type: "number", min: 0, value: 0, required: true },
  ],
  onSubmit: async (v) => {
    await Api.createAccount({ userId: selectedUserId, accountName: v.accountName.trim(), balance: Number(v.balance) });
    toast(`${josa(v.accountName.trim(), "을", "를")} 추가했어요.`);
    await loadAll();
  },
});

$("accounts").onclick = async (e) => {
  const renameId = Number(e.target.dataset.rename);
  const delId = Number(e.target.dataset.delAccount);

  if (renameId) {
    const a = accounts.find((x) => x.id === renameId);
    openForm({
      title: "계좌 이름 변경",
      fields: [{ name: "accountName", label: "계좌 이름", value: a.accountName, required: true }],
      onSubmit: async (v) => {
        await Api.updateAccount(a.id, { accountName: v.accountName.trim() });
        toast("계좌 이름을 바꿨어요.");
        await loadAll();
      },
    });
  }

  if (delId) {
    const a = accounts.find((x) => x.id === delId);
    const ok = await confirmBox({ title: `${josa(a.accountName, "을", "를")} 삭제할까요?`, message: "이 계좌의 거래 내역도 함께 사라지며 되돌릴 수 없어요." });
    if (!ok) return;
    try {
      await Api.deleteAccount(a.id);
      toast(`${josa(a.accountName, "을", "를")} 삭제했어요.`);
      await loadAll();
    } catch (err) {
      showError(err);
    }
  }
};

loadAll();
