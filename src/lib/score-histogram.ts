export function scoreHistogram(scores: number[], maximum: number) {
  const values = scores.filter(Number.isFinite);
  let minimum = 0;
  let upper = Math.max(1, maximum);
  for (const value of values) {
    minimum = Math.min(minimum, Math.floor(value));
    upper = Math.max(upper, Math.ceil(value));
  }
  const step = (upper - minimum) / 10;
  const bins = Array.from({ length: 10 }, (_, index) => ({
    from: minimum + index * step,
    to: minimum + (index + 1) * step,
    count: 0,
  }));
  for (const value of values) {
    const index = Math.min(9, Math.floor((value - minimum) / step));
    bins[index].count++;
  }
  return { minimum, maximum: upper, bins };
}
