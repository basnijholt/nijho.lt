// Monthly trueloc series updated December 19, 2026. Sources and scopes in the post.
const STYLE = { fontSize: "13px", fontFamily: "system-ui, sans-serif", background: "transparent" };

const MONTHS = [
  { month: "2024-11", added: 21497, deleted: 11283, prs: 56 },
  { month: "2024-12", added: 70418, deleted: 12091, prs: 119 },
  { month: "2025-01", added: 44918, deleted: 16227, prs: 169 },
  { month: "2025-02", added: 19010, deleted: 5804, prs: 56 },
  { month: "2025-03", added: 56669, deleted: 23146, prs: 127 },
  { month: "2025-04", added: 29604, deleted: 9353, prs: 67 },
  { month: "2025-05", added: 17189, deleted: 5375, prs: 52 },
  { month: "2025-06", added: 52283, deleted: 18831, prs: 93 },
  { month: "2025-07", added: 130903, deleted: 79168, prs: 53 },
  { month: "2025-08", added: 220780, deleted: 105164, prs: 17 },
  { month: "2025-09", added: 138738, deleted: 72385, prs: 11 },
  { month: "2025-10", added: 150731, deleted: 68607, prs: 28 },
  { month: "2025-11", added: 586230, deleted: 202455, prs: 104 },
  { month: "2025-12", added: 141706, deleted: 55315, prs: 262 },
  { month: "2026-01", added: 155097, deleted: 107530, prs: 341 },
  { month: "2026-02", added: 220063, deleted: 80020, prs: 348 },
  { month: "2026-03", added: 198562, deleted: 94237, prs: 180 },
  { month: "2026-04", added: 465428, deleted: 221209, prs: 358 },
  { month: "2026-05", added: 258376, deleted: 139996, prs: 412 },
  { month: "2026-06", added: 206076, deleted: 75910, prs: 346 },
  { month: "2026-07", added: 516761, deleted: 269908, prs: 577 },
  { month: "2026-08", added: 412945, deleted: 261129, prs: 175 },
  { month: "2026-09", added: 1670024, deleted: 789009, prs: 728 },
  { month: "2026-10", added: 1780362, deleted: 1049347, prs: 1317 },
  { month: "2026-11", added: 4798637, deleted: 1300860, prs: 2644 },
  { month: "2026-12", added: 1763058, deleted: 716635, prs: 1702, partial: true },
].map((d) => ({ ...d, total: d.added + d.deleted }));

const STACKED = MONTHS.flatMap((d) => [
  { month: d.month, kind: "Added", y1: 0, y2: d.added, partial: Boolean(d.partial) },
  { month: d.month, kind: "Deleted", y1: d.added, y2: d.total, partial: Boolean(d.partial) },
]);

const fmt = (n) => n.toLocaleString("en-US");
const TICKS = ["2024-11", "2025-07", "2026-01", "2026-07", "2026-11"];

// Python 3.13 summaries across all shards on main. Run links and counting method in the post.
const CASES = [
  ["2026-10-08", 29951, 13, 0],
  ["2026-11-20", 57345, 20, 0],
  ["2026-11-30", 65452, 38, 0],
  ["2026-12-09", 74847, 61, 0],
  ["2026-12-19", 82336, 42, 1],
].map(([date, count, skipped, xfailed]) => ({ date: new Date(date), count, skipped, xfailed }));
const shortDate = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export default {
  backendCases: ({ Plot, width }) => {
    const narrow = width < 560;
    const labels = { x: "date", y: "count", text: (d) => fmt(d.count), dy: -16, fontWeight: 600 };
    return Plot.plot({
      width,
      height: narrow ? 260 : 320,
      marginLeft: 46,
      marginRight: 33,
      marginTop: 28,
      marginBottom: 36,
      style: STYLE,
      x: {
        type: "utc",
        label: null,
        ticks: CASES.filter((_, i) => !narrow || i % 2 === 0).map((d) => d.date),
        tickFormat: shortDate,
      },
      y: { domain: [0, 92000], ticks: 5, label: "Backend test cases", labelArrow: "none", grid: true, tickFormat: "~s" },
      marks: [
        Plot.ruleY([0]),
        Plot.line(CASES, { x: "date", y: "count", stroke: "#438acb", strokeWidth: 2.5 }),
        Plot.dot(CASES, { x: "date", y: "count", fill: "#438acb", r: 4 }),
        Plot.text(CASES.slice(0, 1), { ...labels, dx: narrow ? 8 : 0, dy: 18, textAnchor: "start" }),
        Plot.text(CASES.slice(-1), { ...labels, textAnchor: "end" }),
        Plot.tip(CASES, Plot.pointerX({
          x: "date",
          y: "count",
          title: (d) => `${shortDate(d.date)}, 2026\n${fmt(d.count)} cases\n${fmt(d.count - d.skipped - d.xfailed)} passed\n${d.skipped} skipped\n${d.xfailed} expected failure${d.xfailed === 1 ? "" : "s"}`,
        })),
      ],
    });
  },
  linesPerMonth: ({ Plot, width }) => {
    const narrow = width < 560;
    return Plot.plot({
      width,
      height: Math.min(400, Math.max(290, Math.round(width * 0.48))),
      marginLeft: 52,
      marginRight: narrow ? 24 : 32,
      marginTop: 28,
      marginBottom: 46,
      style: STYLE,
      x: {
        type: "band",
        domain: MONTHS.map((d) => d.month),
        ticks: narrow ? ["2024-11", "2025-11", "2026-11"] : TICKS,
        label: null,
        padding: 0.18,
      },
      y: {
        domain: [0, 6_600_000],
        grid: true,
        label: "Lines touched per month",
        labelArrow: "none",
        tickFormat: (d) => (d === 0 ? "0" : `${d / 1_000_000}M`),
      },
      color: {
        domain: ["Added", "Deleted"],
        range: ["#3ca951", "#ff725c"],
        legend: true,
      },
      marks: [
        Plot.barY(STACKED, {
          x: "month",
          y1: "y1",
          y2: "y2",
          fill: "kind",
          fillOpacity: (d) => (d.partial ? 0.62 : 0.95),
          rx: 2,
        }),
        Plot.text(
          MONTHS.filter((d) => d.partial),
          {
            x: "month",
            y: "total",
            text: () => "Dec 1-19",
            dy: -5,
            textAnchor: "start",
            dx: 0,
            rotate: -90,
            fontSize: 11,
            fill: "currentColor",
            fillOpacity: 0.78,
          }
        ),
        Plot.ruleY([0]),
        Plot.tip(
          MONTHS,
          Plot.pointerX({
            x: "month",
            y: "total",
            title: (d) =>
              `${d.month}${d.partial ? " (Dec 1 to 19)" : ""}\n${fmt(d.total)} lines touched\n+${fmt(d.added)} added / -${fmt(d.deleted)} deleted\n${fmt(d.prs)} merged PRs`,
          })
        ),
      ],
    });
  },
};
