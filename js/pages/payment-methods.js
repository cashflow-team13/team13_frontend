// 결제수단·혜택 화면

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
let users = [];
let cards = [];
let products = [];
let benefits = [];
let benefitsByCard = new Map();
let selectedId = Number(params.get("cardId")) || null;

const userId = () => Number($("f-user").value);
const selected = () => cards.find((c) => c.id === selectedId);

async function init() {
  $("cards").innerHTML = `<li>${loadingHtml()}</li>`;
  try {
    users = await Api.usersOf(await Api.listAccounts());
  } catch (e) {
    $("cards").innerHTML = `<li>${errorHtml(e)}</li>`;
    return;
  }
  if (!users.length) {
    $("cards").innerHTML = `<li>${emptyHtml("사용자가 없어요", "사용자·계좌 화면에서 먼저 사용자를 만들어 주세요.")}</li>`;
    $("add-card").disabled = true;
    return;
  }
  $("f-user").innerHTML = users.map((u) => `<option value="${u.id}">${esc(u.name)}</option>`).join("");
  const fromUrl = Number(params.get("userId"));
  if (users.some((u) => u.id === fromUrl)) $("f-user").value = String(fromUrl);
  await loadCards();
}

async function loadCards() {
  try {
    [cards, products] = await Promise.all([Api.listPaymentMethods(userId()), products.length ? products : Api.listCardProducts()]);
    const lists = await Promise.all(cards.map((c) => Api.listCardBenefits(c.cardProductId)));
    benefitsByCard = new Map(cards.map((c, i) => [c.id, lists[i]]));
  } catch (e) {
    $("cards").innerHTML = `<li>${errorHtml(e)}</li>`;
    return;
  }
  if (!selected()) selectedId = cards.length ? cards[0].id : null;
  renderCards();
  await loadBenefits();
}

function renderCards() {
  $("card-count").textContent = cards.length ? `${cards.length}장` : "";
  if (!cards.length) {
    $("cards").innerHTML = `<li>${emptyHtml("등록된 카드가 없어요", "카드 추가를 눌러 첫 카드를 등록해 주세요.")}</li>`;
    return;
  }
  $("cards").innerHTML = cards.map((c) => `
    <li aria-selected="${c.id === selectedId}">
      <div class="row card-row" data-id="${c.id}" tabindex="0" role="button" aria-label="${esc(c.cardName)} 선택">
        <span class="name">${esc(c.cardName)}</span>
        <span class="actions"><button class="btn ghost" type="button" data-edit="${c.id}">수정</button><button class="btn ghost del" type="button" data-del="${c.id}">삭제</button></span>
        <span class="meta">${cardMeta(c)}</span>
      </div>
    </li>`).join("");
}

function cardMeta(c) {
  const list = benefitsByCard.get(c.id) || [];
  const top = [...list].sort((a, b) => b.benefitValue - a.benefitValue)[0];
  const product = products.find((p) => p.id === c.cardProductId);
  const parts = [product && esc(product.cardCompany), CARD_TYPE[c.cardType] || esc(c.cardType), `혜택 ${list.length}개`].filter(Boolean);
  if (top) parts.push(`최대 ${BENEFIT_TYPE[top.benefitType] || esc(top.benefitType)} ${Number(top.benefitValue)}%`);
  return parts.join(" · ");
}

async function loadBenefits() {
  const card = selected();
  const q = new URLSearchParams({ userId: userId() });
  if (card) q.set("cardId", card.id);
  history.replaceState(null, "", `payment-methods.html?${q}`);
  $("add-benefit").disabled = !card;
  $("benefit-title").textContent = card ? `${card.cardName} 혜택` : "혜택";
  if (!card) {
    $("benefits").innerHTML = emptyHtml("카드를 골라 주세요", "왼쪽에서 카드를 고르면 혜택이 여기에 나와요.");
    return;
  }
  $("benefits").innerHTML = loadingHtml();
  try {
    benefits = await Api.listCardBenefits(card.cardProductId);
  } catch (e) {
    $("benefits").innerHTML = errorHtml(e);
    return;
  }
  if (!benefits.length) {
    $("benefits").innerHTML = emptyHtml("등록된 혜택이 없어요", "혜택 추가를 눌러 할인이나 적립 혜택을 넣어 주세요.");
    return;
  }
  const max = Math.max(...[...benefitsByCard.values()].flat().map((b) => Number(b.benefitValue)), 1);
  const rows = [...benefits].sort((a, b) => b.benefitValue - a.benefitValue).map((b) => `<div class="table-row">
      <span class="name">${esc(categoryLabel(b.category))}</span>
      <span>${BENEFIT_TYPE[b.benefitType] || esc(b.benefitType)}</span>
      <span class="share"><span class="bar ${b.benefitType === "DISCOUNT" ? "" : "mint"}"><i style="width:${Math.round(Number(b.benefitValue) / max * 100)}%"></i></span></span>
      <span class="r num">${Number(b.benefitValue)}%</span>
      <span class="actions"><button class="btn ghost" type="button" data-edit="${b.id}">수정</button><button class="btn ghost del" type="button" data-del="${b.id}">삭제</button></span>
    </div>`).join("");
  $("benefits").innerHTML = `<div class="benefits"><div class="table-head"><span>분류</span><span>혜택 종류</span><span></span><span class="r">혜택</span><span></span></div>${rows}</div>`;
}

function cardForm(title, card) {
  const owned = new Set(cards.filter((c) => c.id !== card.id).map((c) => c.cardProductId));
  const options = products.filter((p) => !owned.has(p.id)).map((p) => ({ value: p.id, label: `${p.cardCompany} ${p.cardName}` }));
  if (!options.length) {
    toast("더 추가할 수 있는 카드 상품이 없어요.", true);
    return;
  }
  openForm({
    title, submitLabel: card.id ? "저장" : "추가",
    fields: [
      { name: "cardProductId", label: "카드 상품", type: "select", value: card.cardProductId || options[0].value, options },
    ],
    onSubmit: async (v) => {
      const body = { userId: userId(), cardProductId: Number(v.cardProductId) };
      const saved = card.id ? await Api.updatePaymentMethod(card.id, body) : await Api.createPaymentMethod(body);
      if (!card.id) selectedId = saved.id;
      toast(card.id ? "카드를 저장했어요." : `${josa(saved.cardName, "을", "를")} 추가했어요.`);
      await loadCards();
    },
  });
}

function benefitForm(title, benefit) {
  openForm({
    title, submitLabel: benefit.id ? "저장" : "추가",
    fields: [
      { name: "category", label: "분류", type: "select", value: benefit.category || "FOOD",
        options: Object.entries(CATEGORY).filter(([code]) => code !== "OTHER").map(([value, label]) => ({ value, label })) },
      { name: "benefitType", label: "혜택 종류", type: "select", value: benefit.benefitType || "DISCOUNT",
        options: Object.entries(BENEFIT_TYPE).map(([value, label]) => ({ value, label })) },
      { name: "benefitValue", label: "혜택 비율 (%)", type: "number", min: 0, step: 0.1, value: benefit.benefitValue, required: true, placeholder: "5" },
    ],
    onSubmit: async (v) => {
      const body = { cardProductId: selected().cardProductId, category: v.category, benefitType: v.benefitType, benefitValue: Number(v.benefitValue) };
      if (benefit.id) await Api.updateCardBenefit(benefit.id, body);
      else await Api.createCardBenefit(body);
      toast(benefit.id ? "혜택을 저장했어요." : "혜택을 추가했어요.");
      await loadCards();
    },
  });
}

$("add-card").onclick = () => cardForm("카드 추가", {});
$("add-benefit").onclick = () => benefitForm("혜택 추가", {});

$("cards").onclick = async (e) => {
  const editId = Number(e.target.dataset.edit);
  const delId = Number(e.target.dataset.del);
  if (editId) {
    cardForm("카드 수정", cards.find((c) => c.id === editId));
    return;
  }
  if (delId) {
    const card = cards.find((c) => c.id === delId);
    const ok = await confirmBox({ title: `${josa(card.cardName, "을", "를")} 삭제할까요?`, message: "내 카드 목록에서 빠져요. 카드 상품과 혜택 정보는 남아요." });
    if (!ok) return;
    try {
      await Api.deletePaymentMethod(card.id);
      toast(`${josa(card.cardName, "을", "를")} 삭제했어요.`);
      await loadCards();
    } catch (err) {
      showError(err);
    }
    return;
  }
  const row = e.target.closest(".card-row");
  if (row) {
    selectedId = Number(row.dataset.id);
    renderCards();
    await loadBenefits();
  }
};

$("cards").onkeydown = (e) => {
  const row = e.target.closest(".card-row");
  if (row && (e.key === "Enter" || e.key === " ") && e.target === row) {
    e.preventDefault();
    row.click();
  }
};

$("benefits").onclick = async (e) => {
  const editId = Number(e.target.dataset.edit);
  const delId = Number(e.target.dataset.del);
  if (editId) benefitForm("혜택 수정", benefits.find((b) => b.id === editId));
  if (delId) {
    const benefit = benefits.find((b) => b.id === delId);
    const ok = await confirmBox({ title: `${categoryLabel(benefit.category)} 혜택을 삭제할까요?`, message: "이 카드 상품을 쓰는 모든 사용자에게서 빠져요. 되돌릴 수 없어요." });
    if (!ok) return;
    try {
      await Api.deleteCardBenefit(benefit.id);
      toast("혜택을 삭제했어요.");
      await loadCards();
    } catch (err) {
      showError(err);
    }
  }
};

$("f-user").onchange = () => {
  selectedId = null;
  loadCards();
};

init();
