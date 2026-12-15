// 가짜 데이터, 초기화는 콘솔에서 MockDB.reset()

const MockDB = (() => {
  const KEY = "cashflow-mock-v5";

  function isoDaysAgo(n) {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return d.toISOString().slice(0, 10);
  }

  function isoDaysLater(n) {
    return isoDaysAgo(-n);
  }

  function seed() {
    const transactions = [];
    let id = 1;
    const add = (accountId, daysAgo, type, amount, category, merchantName) =>
      transactions.push({ id: id++, accountId, amount, type, category, merchantName, transactionDate: isoDaysAgo(daysAgo) });

    // 계좌 1
    // 매달 반복
    for (let m = 0; m < 3; m++) {
      const base = m * 30;
      add(1, base + 2, "INCOME", 2500000, "급여", "회사 급여");
      add(1, base + 1, "EXPENSE", 1450000, "저축", "적금 자동이체");
      add(1, base + 5, "EXPENSE", 550000, "주거", "월세");
      add(1, base + 8, "EXPENSE", 17000, "구독", "넷플릭스");
      add(1, base + 12, "EXPENSE", 10900, "구독", "유튜브 프리미엄");
      add(1, base + 15, "EXPENSE", 65000, "통신", "SKT 통신요금");
    }
    // 불규칙 지출
    const daily = [
      [1, 4500, "카페", "스타벅스"], [3, 32000, "식비", "배달의민족"], [4, 1250, "교통", "지하철"],
      [6, 89000, "쇼핑", "쿠팡"], [9, 6100, "카페", "메가커피"], [11, 45000, "식비", "이마트"],
      [13, 27000, "식비", "배달의민족"], [17, 4800, "카페", "스타벅스"], [18, 230000, "쇼핑", "무신사"],
      [21, 12000, "식비", "김밥천국"], [24, 52000, "식비", "이마트"], [27, 2500, "교통", "지하철"],
      [31, 41000, "쇼핑", "쿠팡"], [34, 19000, "식비", "배달의민족"], [38, 5200, "카페", "스타벅스"],
      [44, 120000, "문화", "CGV"], [49, 38000, "식비", "이마트"], [55, 23000, "식비", "배달의민족"],
      [58, 158000, "쇼핑", "쿠팡"], [63, 4500, "카페", "스타벅스"], [69, 61000, "식비", "이마트"],
      [74, 35000, "식비", "배달의민족"], [80, 76000, "쇼핑", "무신사"], [86, 9000, "식비", "김밥천국"],
    ];
    for (const [daysAgo, amount, category, merchant] of daily) {
      add(1, daysAgo, "EXPENSE", amount, category, merchant);
    }
    // 계좌 2
    add(2, 20, "INCOME", 300000, "저축", "자동이체 입금");
    add(2, 50, "INCOME", 300000, "저축", "자동이체 입금");

    const product = (id, cardCompany, cardName, cardType) => ({
      id, cardCompany, cardName, cardType, sourceUrl: null, benefitText: null,
      lastCollectedAt: `${isoDaysAgo(1)}T03:00:00`, lastChangedAt: null, lastVerifiedAt: null, verificationStatus: "PENDING",
    });
    const benefitRows = [
      [1, "FOOD", "DISCOUNT", 5, "음식점 5% 할인"], [1, "TRANSPORT", "DISCOUNT", 10, "대중교통 10% 할인"], [1, "TELECOM", "DISCOUNT", 5, "통신요금 5% 할인"],
      [2, "CAFE", "POINT", 20, "커피전문점 20% 적립"], [2, "FOOD", "POINT", 2, "음식점 2% 적립"],
      [3, "SHOPPING", "POINT", 5, "온라인쇼핑 5% 적립"], [3, "ENTERTAINMENT", "DISCOUNT", 30, "영화 30% 할인"], [3, "SUBSCRIPTION", "DISCOUNT", 10, "OTT 10% 할인"],
      [4, "FOOD", "DISCOUNT", 3, "음식점 3% 할인"],
      [5, "SUBSCRIPTION", "CASHBACK", 20, "OTT 20% 캐시백"], [5, "CAFE", "DISCOUNT", 10, "커피전문점 10% 할인"],
      [6, "TRANSPORT", "DISCOUNT", 10, "대중교통 10% 할인"], [6, "TELECOM", "DISCOUNT", 10, "통신요금 10% 할인"],
    ];
    const cardBenefits = benefitRows.map(([cardProductId, category, benefitType, benefitValue], i) => ({ id: i + 1, cardProductId, category, benefitType, benefitValue }));
    const productBenefits = benefitRows.map(([cardProductId, category, benefitType, value, evidence], i) => ({
      id: i + 1, cardProductId, category, benefitType, benefitRate: value / 100,
      benefitLimit: null, minimumSpending: null, verificationStatus: "PENDING", evidence,
    }));

    const balanceOf = (accountId, opening) => transactions
      .filter((t) => t.accountId === accountId)
      .reduce((b, t) => b + (t.type === "INCOME" ? t.amount : -t.amount), opening);

    return {
      users: [
        { id: 1, name: "조성규", email: "sungkyu@example.com" },
        { id: 2, name: "황규철", email: "gyucheol@example.com" },
      ],
      accounts: [
        { id: 1, userId: 1, accountName: "생활비 통장", balance: balanceOf(1, 1050000) },
        { id: 2, userId: 1, accountName: "비상금 통장", balance: balanceOf(2, 900000) },
        { id: 3, userId: 2, accountName: "주거래 통장", balance: 850000 },
      ],
      transactions,
      subscriptions: [
        { id: 1, userId: 1, serviceName: "넷플릭스", price: 17000, nextPaymentDate: isoDaysLater(8), billingCycle: "MONTHLY" },
        { id: 2, userId: 1, serviceName: "유튜브 프리미엄", price: 10900, nextPaymentDate: isoDaysLater(12), billingCycle: "MONTHLY" },
      ],
      cardProducts: [
        product(1, "가나카드", "생활 할인 카드", "CREDIT"),
        product(2, "다라카드", "카페 적립 체크카드", "CHECK"),
        product(3, "마바카드", "쇼핑 포인트 카드", "CREDIT"),
        product(4, "가나카드", "기본 체크카드", "CHECK"),
        product(5, "다라카드", "구독 캐시백 카드", "CREDIT"),
        product(6, "마바카드", "교통 통신 할인 카드", "CREDIT"),
      ],
      paymentMethods: [
        { id: 1, userId: 1, cardProductId: 1, cardName: "생활 할인 카드", cardType: "CREDIT" },
        { id: 2, userId: 1, cardProductId: 2, cardName: "카페 적립 체크카드", cardType: "CHECK" },
        { id: 3, userId: 1, cardProductId: 3, cardName: "쇼핑 포인트 카드", cardType: "CREDIT" },
        { id: 4, userId: 2, cardProductId: 4, cardName: "기본 체크카드", cardType: "CHECK" },
      ],
      cardBenefits,
      productBenefits,
      rejectedSubscriptions: [],
      nextId: { users: 3, accounts: 4, transactions: id, subscriptions: 3, cardProducts: 7, paymentMethods: 5, cardBenefits: cardBenefits.length + 1 },
    };
  }

  let db;
  try {
    db = JSON.parse(localStorage.getItem(KEY)) || seed();
  } catch (e) {
    db = seed();
  }
  // 예전에 저장된 데이터에 새 항목 채우기
  const fresh = seed();
  for (const key of ["cardProducts", "paymentMethods", "cardBenefits", "productBenefits", "rejectedSubscriptions"]) {
    if (!db[key]) db[key] = fresh[key];
    if (db.nextId[key] === undefined && fresh.nextId[key] !== undefined) db.nextId[key] = fresh.nextId[key];
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {}
  }

  function reset() {
    db = seed();
    save();
    location.reload();
  }

  return {
    get data() { return db; },
    nextId(table) { return db.nextId[table]++; },
    save,
    reset,
  };
})();
