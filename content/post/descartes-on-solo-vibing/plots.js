// Data and counting method: reproduce/fetch_steps.py
import STEPS from "./steps.js";

const fmt = (n) => n.toLocaleString("en-US");
const longDate = (d) => d.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });

let total = 0;
const DAYS = STEPS.map(([date, count, title]) => ({ date: new Date(date), count, title, total: (total += count) }));

export default {
  steps: ({ Plot, width }) => {
    const narrow = width < 560;
    const last = DAYS.at(-1);
    return Plot.plot({
      width,
      height: narrow ? 280 : 340,
      marginLeft: 46,
      marginRight: 16,
      marginTop: 28,
      marginBottom: 32,
      style: { fontSize: "13px", fontFamily: "system-ui, sans-serif", background: "transparent" },
      x: { type: "utc", label: null, ticks: narrow ? 5 : 10, tickFormat: (d) => d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }) },
      y: { domain: [0, 7500], ticks: 7, label: "Merged pull requests", labelArrow: "none", grid: true, tickFormat: fmt },
      marks: [
        Plot.ruleY([0]),
        Plot.areaY(DAYS, { x: "date", y: "total", curve: "step-after", fill: "#438acb", fillOpacity: 0.12 }),
        Plot.line(DAYS, { x: "date", y: "total", curve: "step-after", stroke: "#438acb", strokeWidth: 2 }),
        Plot.dot([last], { x: "date", y: "total", fill: "#438acb", r: 4 }),
        Plot.text([last], { x: "date", y: "total", text: (d) => fmt(d.total), dx: -8, dy: -8, textAnchor: "end", fontWeight: 600 }),
        Plot.dot(DAYS, Plot.pointerX({ x: "date", y: "total", fill: "#438acb", r: 4 })),
        Plot.tip(DAYS, Plot.pointerX({
          x: "date",
          y: "total",
          lineWidth: narrow ? 20 : 28,
          title: (d) => `${longDate(d.date)}: ${d.count} merged\n\nFirst one that day:\n${d.title}`,
        })),
      ],
    });
  },
};
