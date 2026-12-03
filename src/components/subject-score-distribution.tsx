import { scoreHistogram } from "@/lib/score-histogram";

export function SubjectScoreDistribution({ scores, maximum, provisional, locale }: {
  scores: number[]; maximum: number; provisional: number; locale: string;
}) {
  const histogram = scoreHistogram(scores, maximum);
  const peak = Math.max(1, ...histogram.bins.map(bin => bin.count));
  const format = (value: number) => value.toLocaleString(locale, { maximumFractionDigits: 2 });
  return <section aria-label="Rozložení celkových bodů" className="rounded-2xl border bg-card p-5">
    <h2 className="font-semibold">Rozložení celkových bodů</h2>
    <p className="mt-1 text-sm text-muted-foreground">Celkové body za předmět včetně korekcí · {scores.length} studentů · {provisional} s předběžným výsledkem. Zahrnuje všechny studenty i dosud neohodnocené práce s nulovým příspěvkem.</p>
    {scores.length ? <>
      <svg role="img" aria-label="Histogram celkových bodů. Vodorovná osa: body. Svislá osa: počet studentů." viewBox="0 0 640 180" className="mt-4 max-h-56 w-full text-muted-foreground">
        <path d="M40 12V148H624" stroke="currentColor" fill="none" />
        <text x="32" y="22" textAnchor="end" fill="currentColor" fontSize="12">{peak}</text>
        <text x="32" y="148" textAnchor="end" fill="currentColor" fontSize="12">0</text>
        {histogram.bins.map((bin, index) => {
          const height = bin.count / peak * 126;
          return <rect key={index} x={42 + index * 58} y={148 - height} width="54" height={height} rx="2" className="fill-primary"><title>{format(bin.from)} ≤ body {index === 9 ? "≤" : "<"} {format(bin.to)} · {bin.count} studentů</title></rect>;
        })}
        <text x="40" y="172" fill="currentColor" fontSize="12">{format(histogram.minimum)} b.</text>
        <text x="624" y="172" textAnchor="end" fill="currentColor" fontSize="12">{format(histogram.maximum)} b.</text>
      </svg>
      <details className="mt-2 text-sm"><summary className="cursor-pointer text-muted-foreground">Počty studentů podle bodů</summary><div className="mt-3 overflow-x-auto"><table className="w-full text-left tabular-nums"><thead><tr><th scope="col">Body od (včetně)</th><th scope="col">Body do (poslední včetně)</th><th scope="col">Počet studentů</th></tr></thead><tbody>{histogram.bins.map((bin, index) => <tr key={index}><td>{format(bin.from)}</td><td>{format(bin.to)}</td><td>{bin.count}</td></tr>)}</tbody></table></div></details>
    </> : <p className="mt-4 text-sm text-muted-foreground">Graf se zobrazí po přidání studentů do předmětu.</p>}
  </section>;
}
