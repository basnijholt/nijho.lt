const STYLE = { fontSize: "13px", fontFamily: "system-ui, sans-serif", background: "transparent" };

const fmt = (n) => n.toLocaleString("en-US");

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
};
