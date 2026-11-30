// 예상 잔액 그래프

function drawTimeline(container, { points, events = [], threshold }) {
  if (!window.Chart) {
    container.innerHTML = emptyHtml("그래프를 불러오지 못했어요", "인터넷 연결을 확인해 주세요.");
    return;
  }
  const css = getComputedStyle(document.documentElement);
  const C = (n) => css.getPropertyValue(n).trim();
  const rgba = (hex, a) => { const n = parseInt(hex.replace("#", ""), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  const INK = C("--ink"), CASH = C("--cash"), DEPOSIT = C("--deposit"), WARN = C("--warn"), DANGER = C("--danger"), SURFACE = C("--surface"), STRONG = C("--strong"), CANVAS = C("--canvas");
  const FONT = C("--font") || "sans-serif";
  const narrowScreen = window.innerWidth < 640;

  const labels = points.map((p, i) => (i === 0 ? "오늘" : shortDate(p.date)));
  const evOn = (date) => events.filter((e) => e.date === date);

  // 일정 점, 이름
  const marks = {
    id: "marks",
    afterDatasetsDraw(c) {
      const k = c.ctx, x = c.scales.x, y = c.scales.y, area = c.chartArea;
      const narrow = area.right - area.left < 500;
      k.save();
      const lowIndex = points.reduce((best, point, index) => point.balance < points[best].balance ? index : best, 0);
      const markers = [
        { index: 0, label: "오늘", color: INK, dash: [] },
        { index: lowIndex, label: "가장 적은 날", color: WARN, dash: [3, 3] },
      ];
      k.font = `600 11px ${FONT}`;
      markers.forEach((marker) => {
        const px = x.getPixelForValue(marker.index);
        k.strokeStyle = marker.color;
        k.lineWidth = 1;
        k.setLineDash(marker.dash);
        k.beginPath(); k.moveTo(px, area.top); k.lineTo(px, area.bottom); k.stroke();
        k.setLineDash([]);
        k.fillStyle = marker.color;
        k.textAlign = marker.index === 0 ? "left" : px > area.right - 70 ? "right" : "center";
        k.fillText(marker.label, px + (marker.index === 0 ? 6 : 0), area.top - 8);
      });
      k.font = `500 12px ${FONT}`;
      if (!narrow) {
        k.fillStyle = WARN; k.textAlign = "left";
        k.fillText(`위험 기준 ${manwon(threshold)}원`, area.left + 6, y.getPixelForValue(threshold) - 7);
      }
      const seen = new Set();
      events.forEach((e) => {
        const i = points.findIndex((p) => p.date === e.date);
        if (i < 0 || seen.has(e.date)) return;
        seen.add(e.date);
        const px = x.getPixelForValue(i), py = y.getPixelForValue(points[i].balance);
        k.lineWidth = 2; k.strokeStyle = e.type === "INCOME" ? DEPOSIT : CASH; k.fillStyle = e.type === "INCOME" ? DEPOSIT : SURFACE;
        k.beginPath(); k.arc(px, py, 4, 0, Math.PI * 2); k.fill(); k.stroke();
        if (narrow && Math.abs(e.amount) < 300000) return;
        k.fillStyle = e.type === "INCOME" ? DEPOSIT : INK;
        const up = (e.type === "INCOME" || py + 22 > area.bottom || (!narrow && seen.size % 2 === 1)) && py - 30 > area.top;
        k.textAlign = px > area.right - 48 ? "right" : px < area.left + 40 ? "left" : "center";
        const tx = px + (k.textAlign === "right" ? 6 : 0), ty = up ? py - 12 : py + 20;
        const w = k.measureText(e.name).width;
        const left = k.textAlign === "right" ? tx - w : k.textAlign === "center" ? tx - w / 2 : tx;
        const color = k.fillStyle;
        k.fillStyle = SURFACE; k.fillRect(left - 3, ty - 11, w + 6, 15);
        k.fillStyle = color; k.fillText(e.name, tx, ty);
      });
      k.restore();
    },
  };

  if (container._chart) container._chart.destroy();
  container.innerHTML = '<canvas role="img" aria-label="예상 잔액 그래프"></canvas>';

  container._chart = new Chart(container.querySelector("canvas"), {
    type: "line",
    plugins: [marks],
    data: {
      labels,
      datasets: [
        {
          data: points.map((p) => p.balance),
          borderColor: CASH, borderWidth: 2, borderDash: [5, 4], stepped: "after",
          pointRadius: 0, pointHoverRadius: 5, pointHoverBackgroundColor: CASH,
          fill: { target: { value: threshold }, below: rgba(DANGER, 0.12), above: rgba(CASH, 0.07) },
        },
        { data: points.map(() => threshold), borderColor: rgba(WARN, 0.55), borderWidth: 1, borderDash: [3, 4], pointRadius: 0, pointHoverRadius: 0 },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false,
      layout: { padding: { top: 22, right: 10, left: 4, bottom: 2 } },
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: STRONG, titleColor: CANVAS, bodyColor: CANVAS, footerColor: CANVAS,
          titleFont: { family: FONT, weight: "400", size: 12 }, bodyFont: { family: FONT, weight: "600", size: 14 }, footerFont: { family: FONT, weight: "400", size: 12 },
          padding: 10, displayColors: false, cornerRadius: 10, caretSize: 0,
          filter: (i) => i.datasetIndex === 0,
          callbacks: {
            title: (it) => (!it.length ? "" : it[0].dataIndex === 0 ? "오늘" : dayLabel(points[it[0].dataIndex].date)),
            label: (it) => `${it.dataIndex === 0 ? "" : "예상 "}${won(it.raw)}`,
            footer: (it) => (!it.length ? [] : evOn(points[it[0].dataIndex].date).map((e) => `${e.name} ${e.type === "INCOME" ? "+" : "-"}${money(e.amount)}`)),
          },
        },
      },
      scales: {
        x: { grid: { display: false }, border: { display: false }, ticks: { color: INK, font: { family: FONT, size: 12 }, autoSkip: true, maxTicksLimit: narrowScreen ? 4 : 7, maxRotation: 0 } },
        y: { grid: { color: rgba(INK, 0.08), drawTicks: false }, border: { display: false }, ticks: { color: INK, padding: 8, font: { family: FONT, size: 12 }, maxTicksLimit: 4, callback: (v) => (v === 0 ? "0" : manwon(v)) } },
      },
    },
  });
}
