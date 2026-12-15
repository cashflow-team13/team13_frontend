// API 호출

class ApiError extends Error {
  constructor(message, status, errors) {
    super(message);
    this.status = status;
    this.errors = errors || {};
  }
}

async function request(method, path, body) {
  let res;
  try {
    res = await fetch(CONFIG.API_BASE + path, {
      method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    throw new ApiError("서버에 연결할 수 없어요. 백엔드가 실행 중인지, CORS 설정이 되어 있는지 확인해 주세요.", 0);
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError((data && data.message) || "요청에 실패했어요.", res.status, data && data.errors);
  }
  return data;
}

const byNewest = (a, b) => b.transactionDate.localeCompare(a.transactionDate) || b.id - a.id;

// 현재 잔액에서 최근 거래를 거꾸로 되돌려 거래 직후 잔액을 구한다.
function balancesAfter(account, list) {
  const balances = new Map();
  let balance = Number(account.balance);
  for (const transaction of [...list].sort(byNewest)) {
    balances.set(transaction.id, balance);
    const amount = Number(transaction.amount);
    balance -= transaction.type === "INCOME" ? amount : -amount;
  }
  return balances;
}

// 가짜 데이터
function mockFind(table, id) {
  const row = MockDB.data[table].find((r) => r.id === Number(id));
  if (!row) throw new ApiError("데이터를 찾을 수 없어요.", 404);
  return row;
}

function mockDelay(value) {
  return Promise.resolve(JSON.parse(JSON.stringify(value ?? null)));
}

function applyBalance(account, amount, type, sign) {
  const delta = (type === "INCOME" ? 1 : -1) * Number(amount) * sign;
  account.balance = Number(account.balance) + delta;
}

const Api = {
  // 사용자
  async getUser(id) {
    if (CONFIG.USE_MOCK) return mockDelay(mockFind("users", id));
    return request("GET", `/api/users/${id}`);
  },
  async listUsersMock() {
    return mockDelay(MockDB.data.users);
  },
  async createUser(body) {
    if (CONFIG.USE_MOCK) {
      if (MockDB.data.users.some((u) => u.email === body.email)) {
        throw new ApiError("이미 쓰고 있는 이메일이에요.", 409);
      }
      const user = { id: MockDB.nextId("users"), ...body };
      MockDB.data.users.push(user);
      MockDB.save();
      return mockDelay(user);
    }
    return request("POST", "/api/users", body);
  },
  async updateUser(id, body) {
    if (CONFIG.USE_MOCK) {
      const user = mockFind("users", id);
      Object.assign(user, body);
      MockDB.save();
      return mockDelay(user);
    }
    return request("PUT", `/api/users/${id}`, body);
  },
  async deleteUser(id) {
    if (CONFIG.USE_MOCK) {
      MockDB.data.users = MockDB.data.users.filter((u) => u.id !== Number(id));
      MockDB.save();
      return mockDelay(null);
    }
    return request("DELETE", `/api/users/${id}`);
  },

  // 계좌
  async listAccounts() {
    if (CONFIG.USE_MOCK) return mockDelay(MockDB.data.accounts);
    return request("GET", "/api/accounts");
  },
  async createAccount(body) {
    if (CONFIG.USE_MOCK) {
      mockFind("users", body.userId);
      const account = { id: MockDB.nextId("accounts"), ...body, balance: Number(body.balance) };
      MockDB.data.accounts.push(account);
      MockDB.save();
      return mockDelay(account);
    }
    return request("POST", "/api/accounts", body);
  },
  async updateAccount(id, body) {
    // 이름만 수정 가능
    if (CONFIG.USE_MOCK) {
      const account = mockFind("accounts", id);
      account.accountName = body.accountName;
      MockDB.save();
      return mockDelay(account);
    }
    return request("PUT", `/api/accounts/${id}`, body);
  },
  async deleteAccount(id) {
    if (CONFIG.USE_MOCK) {
      MockDB.data.accounts = MockDB.data.accounts.filter((a) => a.id !== Number(id));
      MockDB.data.transactions = MockDB.data.transactions.filter((t) => t.accountId !== Number(id));
      MockDB.save();
      return mockDelay(null);
    }
    return request("DELETE", `/api/accounts/${id}`);
  },

  // 거래
  async listTransactions(accountId) {
    if (CONFIG.USE_MOCK) {
      const all = MockDB.data.transactions;
      return mockDelay(accountId ? all.filter((t) => t.accountId === Number(accountId)) : all);
    }
    return request("GET", "/api/transactions" + (accountId ? `?accountId=${accountId}` : ""));
  },
  async createTransaction(body) {
    if (CONFIG.USE_MOCK) {
      const account = mockFind("accounts", body.accountId);
      const tx = { id: MockDB.nextId("transactions"), ...body, amount: Number(body.amount) };
      MockDB.data.transactions.push(tx);
      applyBalance(account, tx.amount, tx.type, 1);
      MockDB.save();
      return mockDelay(tx);
    }
    return request("POST", "/api/transactions", body);
  },
  async updateTransaction(id, body) {
    if (CONFIG.USE_MOCK) {
      const tx = mockFind("transactions", id);
      const account = mockFind("accounts", tx.accountId);
      applyBalance(account, tx.amount, tx.type, -1);
      Object.assign(tx, body, { amount: Number(body.amount) });
      applyBalance(account, tx.amount, tx.type, 1);
      MockDB.save();
      return mockDelay(tx);
    }
    return request("PUT", `/api/transactions/${id}`, body);
  },
  async deleteTransaction(id) {
    if (CONFIG.USE_MOCK) {
      const tx = mockFind("transactions", id);
      const account = MockDB.data.accounts.find((a) => a.id === tx.accountId);
      if (account) applyBalance(account, tx.amount, tx.type, -1);
      MockDB.data.transactions = MockDB.data.transactions.filter((t) => t.id !== Number(id));
      MockDB.save();
      return mockDelay(null);
    }
    return request("DELETE", `/api/transactions/${id}`);
  },

  // 다가오는 구독 결제
  async upcomingSubscriptions(userId) {
    if (CONFIG.USE_MOCK) {
      return mockDelay(MockDB.data.subscriptions.filter((s) => s.userId === Number(userId)));
    }
    return request("GET", `/api/subscriptions/upcoming?userId=${userId}`);
  },

  // 계좌에 연결된 사용자 목록
  async usersOf(accounts) {
    if (CONFIG.USE_MOCK) return mockDelay(MockDB.data.users);
    const ids = [...new Set(accounts.map((a) => a.userId))];
    const results = await Promise.allSettled(ids.map((id) => Api.getUser(id)));
    return results.filter((r) => r.status === "fulfilled").map((r) => r.value);
  },

  // 구독
  async listSubscriptions(userId) {
    if (CONFIG.USE_MOCK) return mockDelay(MockDB.data.subscriptions.filter((s) => s.userId === Number(userId)));
    return request("GET", `/api/subscriptions?userId=${userId}`);
  },
  async subscriptionSummary(userId) {
    if (CONFIG.USE_MOCK) {
      const mine = MockDB.data.subscriptions.filter((s) => s.userId === Number(userId));
      const monthlyTotal = mine.reduce((sum, s) => sum + (s.billingCycle === "YEARLY" ? Number(s.price) / 12 : Number(s.price)), 0);
      return mockDelay({ userId: Number(userId), subscriptionCount: mine.length, monthlyTotal: Math.round(monthlyTotal) });
    }
    return request("GET", `/api/subscriptions/summary?userId=${userId}`);
  },
  async createSubscription(body) {
    if (CONFIG.USE_MOCK) {
      mockFind("users", body.userId);
      const sub = { id: MockDB.nextId("subscriptions"), ...body, price: Number(body.price) };
      MockDB.data.subscriptions.push(sub);
      MockDB.save();
      return mockDelay(sub);
    }
    return request("POST", "/api/subscriptions", body);
  },
  async updateSubscription(id, body) {
    if (CONFIG.USE_MOCK) {
      const sub = mockFind("subscriptions", id);
      Object.assign(sub, { price: Number(body.price), nextPaymentDate: body.nextPaymentDate, billingCycle: body.billingCycle });
      MockDB.save();
      return mockDelay(sub);
    }
    return request("PUT", `/api/subscriptions/${id}`, body);
  },
  async deleteSubscription(id, userId) {
    if (CONFIG.USE_MOCK) {
      MockDB.data.subscriptions = MockDB.data.subscriptions.filter((s) => s.id !== Number(id));
      MockDB.save();
      return mockDelay(null);
    }
    return request("DELETE", `/api/subscriptions/${id}?userId=${userId}`);
  },
  async detectSubscriptions(accountId, userId) {
    if (CONFIG.USE_MOCK) return mockDelay(mockDetect(Number(accountId), Number(userId)));
    return request("GET", `/api/subscriptions/detect?accountId=${accountId}&userId=${userId}`);
  },
  async confirmSubscription(body) {
    if (CONFIG.USE_MOCK) {
      const found = mockDetect(body.accountId, body.userId).find((c) => c.merchantName === body.merchantName);
      if (!found) throw new ApiError("반복 결제 후보를 찾을 수 없어요.", 404);
      return Api.createSubscription({ userId: body.userId, serviceName: found.merchantName, price: found.averageAmount, nextPaymentDate: found.nextExpectedPaymentDate, billingCycle: "MONTHLY" });
    }
    return request("POST", "/api/subscriptions/confirm", body);
  },
  async rejectSubscription(body) {
    if (CONFIG.USE_MOCK) {
      MockDB.data.rejectedSubscriptions.push({ userId: body.userId, accountId: body.accountId, merchantName: body.merchantName });
      MockDB.save();
      return mockDelay(null);
    }
    return request("POST", "/api/subscriptions/reject", body);
  },

  // 카드 상품
  async listCardProducts() {
    if (CONFIG.USE_MOCK) return mockDelay(MockDB.data.cardProducts);
    return request("GET", "/api/card-products");
  },

  // 결제수단, 카드 이름과 종류는 카드 상품에서 가져온다
  async listPaymentMethods(userId) {
    if (CONFIG.USE_MOCK) return mockDelay(MockDB.data.paymentMethods.filter((p) => p.userId === Number(userId)));
    return request("GET", `/api/payment-methods/user/${userId}`);
  },
  async createPaymentMethod(body) {
    if (CONFIG.USE_MOCK) {
      mockFind("users", body.userId);
      const pm = { id: MockDB.nextId("paymentMethods"), ...mockPaymentMethod(body) };
      MockDB.data.paymentMethods.push(pm);
      MockDB.save();
      return mockDelay(pm);
    }
    return request("POST", "/api/payment-methods", body);
  },
  async updatePaymentMethod(id, body) {
    if (CONFIG.USE_MOCK) {
      const pm = mockFind("paymentMethods", id);
      Object.assign(pm, mockPaymentMethod(body));
      MockDB.save();
      return mockDelay(pm);
    }
    return request("PUT", `/api/payment-methods/${id}`, body);
  },
  async deletePaymentMethod(id) {
    if (CONFIG.USE_MOCK) {
      MockDB.data.paymentMethods = MockDB.data.paymentMethods.filter((p) => p.id !== Number(id));
      MockDB.save();
      return mockDelay(null);
    }
    return request("DELETE", `/api/payment-methods/${id}`);
  },

  // 카드 혜택, 카드 상품 기준
  async listCardBenefits(cardProductId) {
    if (CONFIG.USE_MOCK) return mockDelay(MockDB.data.cardBenefits.filter((b) => b.cardProductId === Number(cardProductId)));
    return request("GET", `/api/card-benefits/card-product/${cardProductId}`);
  },
  async createCardBenefit(body) {
    if (CONFIG.USE_MOCK) {
      mockFind("cardProducts", body.cardProductId);
      const benefit = { id: MockDB.nextId("cardBenefits"), ...body, benefitValue: Number(body.benefitValue) };
      MockDB.data.cardBenefits.push(benefit);
      MockDB.save();
      return mockDelay(benefit);
    }
    return request("POST", "/api/card-benefits", body);
  },
  async updateCardBenefit(id, body) {
    if (CONFIG.USE_MOCK) {
      const benefit = mockFind("cardBenefits", id);
      Object.assign(benefit, body, { benefitValue: Number(body.benefitValue) });
      MockDB.save();
      return mockDelay(benefit);
    }
    return request("PUT", `/api/card-benefits/${id}`, body);
  },
  async deleteCardBenefit(id) {
    if (CONFIG.USE_MOCK) {
      MockDB.data.cardBenefits = MockDB.data.cardBenefits.filter((b) => b.id !== Number(id));
      MockDB.save();
      return mockDelay(null);
    }
    return request("DELETE", `/api/card-benefits/${id}`);
  },

  // 카드 추천
  async recommendCards(userId) {
    if (CONFIG.USE_MOCK) return mockDelay(mockRecommend(Number(userId)));
    return request("GET", `/api/card-recommendations/user/${userId}`);
  },

  // 30일 잔액 예측, 사용자의 모든 계좌 합산
  async getForecast(userId) {
    if (CONFIG.USE_MOCK) return mockDelay(mockForecast(Number(userId)));
    return request("GET", `/api/forecasts/${userId}`);
  },
  async getBalanceAlert(userId, minimumBalance) {
    if (CONFIG.USE_MOCK) {
      const f = mockForecast(Number(userId));
      const risk = f.dailyForecasts.find((d) => d.predictedBalance <= minimumBalance);
      return mockDelay({
        userId: Number(userId), minimumBalance, lowBalanceRisk: Boolean(risk),
        firstRiskDate: risk ? risk.date : null, predictedBalanceAtRisk: risk ? risk.predictedBalance : null,
        alertMessage: risk ? "잔액 부족 위험이 있습니다." : "향후 30일 동안 잔액 부족 위험이 없습니다.",
      });
    }
    return request("GET", `/api/forecasts/${userId}/alerts?minimumBalance=${minimumBalance}`);
  },
};

// 같은 곳에 비슷한 금액으로 3번 이상, 25~35일 간격이면 구독 후보
function mockDetect(accountId, userId) {
  const subscribed = new Set(MockDB.data.subscriptions.filter((s) => s.userId === userId).map((s) => s.serviceName));
  const rejected = new Set(MockDB.data.rejectedSubscriptions.filter((r) => r.userId === userId && r.accountId === accountId).map((r) => r.merchantName));
  const groups = new Map();
  for (const t of MockDB.data.transactions) {
    if (t.accountId !== accountId || t.type !== "EXPENSE" || !t.merchantName) continue;
    if (!groups.has(t.merchantName)) groups.set(t.merchantName, []);
    groups.get(t.merchantName).push(t);
  }
  const found = [];
  for (const [merchantName, list] of groups) {
    if (list.length < 3 || subscribed.has(merchantName) || rejected.has(merchantName)) continue;
    list.sort((a, b) => a.transactionDate.localeCompare(b.transactionDate));
    const average = list.reduce((s, t) => s + Number(t.amount), 0) / list.length;
    if (list.some((t) => Math.abs(t.amount - average) > average * 0.1)) continue;
    const gaps = list.slice(1).map((t, i) => daysBetween(list[i].transactionDate, t.transactionDate));
    const interval = Math.round(gaps.reduce((s, g) => s + g, 0) / gaps.length);
    if (interval < 25 || interval > 35) continue;
    const last = list[list.length - 1].transactionDate;
    const [y, m, d] = last.split("-").map(Number);
    found.push({
      merchantName,
      averageAmount: Math.round(average),
      paymentCount: list.length,
      averageIntervalDays: interval,
      lastPaymentDate: last,
      nextExpectedPaymentDate: isoOf(new Date(y, m - 1, d + interval)),
    });
  }
  return found.sort((a, b) => a.nextExpectedPaymentDate.localeCompare(b.nextExpectedPaymentDate));
}

function mockPaymentMethod(body) {
  const product = mockFind("cardProducts", body.cardProductId);
  return { userId: Number(body.userId), cardProductId: product.id, cardName: product.cardName, cardType: product.cardType };
}

// 최근 30일 지출 분류와 카드 상품 혜택을 맞춰 본다
function mockRecommend(userId) {
  mockFind("users", userId);
  const endDate = todayIso();
  const accountIds = new Set(MockDB.data.accounts.filter((a) => a.userId === userId).map((a) => a.id));
  const spending = {};
  let totalSpending = 0;
  for (const t of MockDB.data.transactions) {
    if (!accountIds.has(t.accountId) || t.type !== "EXPENSE") continue;
    const age = daysBetween(t.transactionDate, endDate);
    if (age < 0 || age > 29) continue;
    const code = categoryCode(t.category);
    spending[code] = (spending[code] || 0) + Number(t.amount);
    totalSpending += Number(t.amount);
  }
  const recommendations = [];
  for (const card of MockDB.data.cardProducts) {
    const benefits = MockDB.data.productBenefits.filter((b) => b.cardProductId === card.id && b.category !== "OTHER" && spending[b.category]);
    if (!benefits.length) continue;
    const categories = [...new Set(benefits.map((b) => b.category))];
    const matched = categories.reduce((s, c) => s + spending[c], 0);
    const illustrativeBenefit = categories.reduce((s, c) => s + spending[c] * Math.max(...benefits.filter((b) => b.category === c).map((b) => b.benefitRate)), 0);
    recommendations.push({
      cardId: card.id, cardCompany: card.cardCompany, cardName: card.cardName, cardType: card.cardType,
      matchScore: Math.round(matched / totalSpending * 10000) / 100,
      illustrativeBenefit: Math.round(illustrativeBenefit * 100) / 100,
      matchedCategories: categories,
      matchedBenefits: benefits.map((b) => ({ category: b.category, benefitType: b.benefitType, benefitRate: b.benefitRate, evidence: b.evidence, verificationStatus: b.verificationStatus })),
      sourceUrl: card.sourceUrl, lastCollectedAt: card.lastCollectedAt, verificationStatus: "UNVERIFIED_CANDIDATE",
    });
  }
  recommendations.sort((a, b) => b.illustrativeBenefit - a.illustrativeBenefit || b.matchScore - a.matchScore || a.cardId - b.cardId);
  const start = new Date();
  start.setDate(start.getDate() - 29);
  return { userId, startDate: isoOf(start), endDate, totalSpending, spendingByCategory: spending, recommendations: recommendations.slice(0, 5) };
}

// 계좌별 예측을 더해 사용자 전체 30일 예측을 만든다
function mockForecast(userId) {
  const accounts = MockDB.data.accounts.filter((a) => a.userId === userId);
  if (!accounts.length) throw new ApiError("등록된 계좌가 없습니다.", 400);
  const subscriptions = MockDB.data.subscriptions.filter((s) => s.userId === userId);
  const forecasts = accounts.map((account, i) => buildForecast({
    account,
    transactions: MockDB.data.transactions.filter((t) => t.accountId === account.id),
    subscriptions: i === 0 ? subscriptions : [],
    days: 30,
  }));
  const totals = {};
  const dailyForecasts = [];
  for (let i = 1; i <= 30; i++) {
    const date = forecasts[0].points[i].date;
    const byCategory = {};
    let income = 0;
    for (const f of forecasts) {
      for (const [code, amount] of Object.entries(f.dailyByCategory)) byCategory[code] = (byCategory[code] || 0) + amount;
      for (const e of f.events.filter((ev) => ev.date === date)) {
        if (e.type === "INCOME") income += e.amount;
        else {
          const code = categoryCode(e.category);
          byCategory[code] = (byCategory[code] || 0) + e.amount;
        }
      }
    }
    for (const code of Object.keys(byCategory)) {
      byCategory[code] = Math.round(byCategory[code]);
      totals[code] = (totals[code] || 0) + byCategory[code];
    }
    dailyForecasts.push({
      date,
      predictedIncome: income,
      predictedExpense: Object.values(byCategory).reduce((s, v) => s + v, 0),
      predictedBalance: Math.round(forecasts.reduce((s, f) => s + f.points[i].balance, 0)),
      predictedExpenseByCategory: byCategory,
    });
  }
  const currentBalance = accounts.reduce((s, a) => s + Number(a.balance), 0);
  return {
    userId,
    startDate: forecasts[0].points[0].date,
    endDate: dailyForecasts[29].date,
    currentBalance,
    totalPredictedIncome: dailyForecasts.reduce((s, d) => s + d.predictedIncome, 0),
    totalPredictedExpense: dailyForecasts.reduce((s, d) => s + d.predictedExpense, 0),
    endingBalance: dailyForecasts[29].predictedBalance,
    dailyForecasts,
    totalPredictedExpenseByCategory: totals,
  };
}
