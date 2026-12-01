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
};
