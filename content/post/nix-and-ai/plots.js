// Charts for this post, rendered by layouts/_shortcodes/plot.html with Observable Plot.
// Numbers from https://repology.org/repositories/statistics/total, checked 2026-12-09.
// Repology counts projects, not packages: python3-foo and py313-foo are both the project "foo".

const STYLE = { fontSize: "13px", fontFamily: "system-ui, sans-serif", background: "transparent" };
const X_LABEL = { labelAnchor: "center", labelArrow: "none", labelOffset: 42 };
const NEWEST = "#4269d0";
const OTHER = "#97bbf5";

// [repository, total projects, projects at their newest version]
const REPOS = [
  ["nixpkgs unstable", 121282, 73671],
  ["AUR", 101978, 26780],
  ["Debian Unstable", 42222, 21987],
  ["Ubuntu 26.04", 39763, 14167],
  ["FreeBSD Ports", 33873, 21674],
  ["GNU Guix", 32230, 8671],
  ["Fedora Rawhide", 22508, 14782],
  ["MacPorts", 20226, 8916],
  ["Gentoo", 18113, 9935],
  ["openSUSE Tumbleweed", 16541, 9778],
  ["Alpine Linux Edge", 12310, 7766],
  ["Arch Linux", 12176, 9904],
  ["Homebrew", 8468, 7146],
  ["Scoop", 4957, 3025],
  ["Chocolatey", 3843, 1322],
];

const k = (n) => `${Math.round(n / 1000)}k`;
const pct = (a, b) => `${Math.round((100 * a) / b)}%`;

export default {
  repoSizes: ({ Plot, width }) => {
    const parts = ["Newest version", "Everything else"];
    const data = REPOS.flatMap(([repo, total, newest]) => [
      { repo, part: parts[0], x1: 0, x2: newest, total, newest },
      { repo, part: parts[1], x1: newest, x2: total, total, newest },
    ]);
    return Plot.plot({
      width,
      height: 26 * REPOS.length + 90,
      marginLeft: 168,
      marginRight: 44,
      marginBottom: 52,
      style: STYLE,
      x: { label: "Projects", grid: true, tickFormat: (d) => `${d / 1000}k`, ...X_LABEL },
      y: { label: null, domain: REPOS.map((r) => r[0]) },
      color: { domain: parts, range: [NEWEST, OTHER], legend: true },
      marks: [
        Plot.barX(data, { y: "repo", x1: "x1", x2: "x2", fill: "part", insetTop: 3, insetBottom: 3 }),
        Plot.text(REPOS, { y: (d) => d[0], x: (d) => d[1], text: (d) => k(d[1]), textAnchor: "start", dx: 5 }),
        Plot.tip(
          data,
          Plot.pointerY({
            y: "repo",
            x: "x2",
            title: (d) =>
              `${d.repo}\n${d.total.toLocaleString("en-US")} projects\n${d.newest.toLocaleString("en-US")} at their newest version (${pct(d.newest, d.total)})`,
          })
        ),
        Plot.ruleX([0]),
      ],
    });
  },
};
