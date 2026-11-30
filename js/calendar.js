function renderCashCalendar(container, forecast) {
  const points = forecast.points || [];
  if (!points.length) {
    container.innerHTML = emptyHtml("표시할 날짜가 없어요", "계좌와 거래 내역을 확인해 주세요.");
    return;
  }

  const pointByDate = new Map(points.map((point) => [point.date, point]));
  const eventsByDate = new Map();
  for (const event of forecast.events || []) {
    if (!eventsByDate.has(event.date)) eventsByDate.set(event.date, []);
    eventsByDate.get(event.date).push(event);
  }

  const first = points[0].date;
  const last = points[points.length - 1].date;
  const parse = (iso) => {
    const [year, month, day] = iso.split("-").map(Number);
    return new Date(year, month - 1, day);
  };
  const start = parse(first);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const end = parse(last);
  end.setDate(end.getDate() + (7 - end.getDay()) % 7);
  const low = points.reduce((min, point) => point.balance < min.balance ? point : min, points[0]);
  const today = todayIso();
  let cells = "";

  for (const date = new Date(start); date <= end; date.setDate(date.getDate() + 1)) {
    const iso = isoOf(date);
    const point = pointByDate.get(iso);
    const events = eventsByDate.get(iso) || [];
    const classes = [
      "cal-day",
      !point ? "is-empty" : "",
      iso === today ? "is-today" : "",
      iso === low.date ? "is-low" : "",
      forecast.payday && iso === forecast.payday ? "is-payday" : "",
    ].filter(Boolean).join(" ");
    const month = date.getDate() === 1 || iso === first ? `<small>${date.getMonth() + 1}월</small>` : "";
    const eventHtml = events.map((event) => {
      const income = event.type === "INCOME";
      return `<div class="cal-event ${income ? "income" : "expense"}"><span>${esc(event.name)}</span><b class="num">${income ? "+" : "-"}${money(event.amount)}</b></div>`;
    }).join("");
    const balance = point ? `<div class="cal-balance num ${point.balance < forecast.threshold ? "warn-text" : ""}">${money(point.balance)}<small>원</small></div>` : "";
    cells += `<div class="${classes}" aria-label="${dayLabel(iso)}${point ? ` 예상 잔액 ${won(point.balance)}` : ""}">
      <div class="cal-date">${month}<b>${date.getDate()}</b></div>
      <div class="cal-events">${eventHtml}</div>
      ${balance}
    </div>`;
  }

  container.innerHTML = `<div class="cash-calendar">
    <div class="cal-weekdays">${["월", "화", "수", "목", "금", "토", "일"].map((day) => `<span>${day}요일</span>`).join("")}</div>
    <div class="cal-days">${cells}</div>
    <div class="calendar-legend"><span><i class="today-mark"></i>오늘</span><span><i class="low-mark"></i>가장 적은 날</span><span><i class="pay-mark"></i>월급날</span><strong>${shortDate(first)}부터 ${shortDate(last)}까지</strong></div>
  </div>`;
}
