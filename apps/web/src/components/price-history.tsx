import { Activity, CalendarDays } from "lucide-react";
import { useState, useId } from "react";

import { Empty, ErrorNote, Select } from "./ui";
import { useRemote } from "../hooks/use-remote";
import { price, shortDate, percent, dayMs } from "../lib/format";
import type { Variant, DailyLoader } from "../lib/types";

const yMarks = 5;
const timeFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

function scale(values: number[]) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const spread = max - min || Math.max(max / 10, 1);
  const rough = spread / 3;
  const unit = 10 ** Math.floor(Math.log10(rough));
  const step = ([1, 2, 2.5, 5, 10].find((value) => value * unit >= rough) ?? 10) * unit;
  const center = (min + max) / 2;
  const low = Math.max(0, Math.floor(center / step - 1.5) * step);
  return { low, high: low + step * (yMarks - 1), step };
}

export function PriceHistory({ variants, selected, select, load, revision, defaults = 30 }: {
  variants: Variant[]; selected?: Variant; select: (id: string) => void; load: DailyLoader; revision: number; defaults?: number;
}) {
  const [range, setRange] = useState(defaults);
  const [currencyChoice, setCurrency] = useState<string>();
  const data = useRemote(selected ? `${selected.id}:${range}:${revision}` : null, () => {
    const now = Date.now();
    const from = Math.floor(now / dayMs) * dayMs - (range - 1) * dayMs;
    return load(selected!.id, from, now);
  });
  const currencies = Array.from(new Set(data.value?.flatMap((item) => item.last !== null && item.currency ? [item.currency] : [])));
  const currency = currencyChoice && currencies.includes(currencyChoice) ? currencyChoice
    : selected?.data.currency && currencies.includes(selected.data.currency) ? selected.data.currency : currencies[0];
  const points = (data.value ?? []).flatMap((item) => item.last !== null && item.currency === currency && currency
    ? [{ date: Date.parse(item.day), label: item.last, value: Number(item.last), observations: item.observations }]
    : []);
  const last = points.at(-1);
  const first = points[0];
  const move = last && first && first.value > 0 && points.length > 1 ? (last.value - first.value) / first.value * 100 : null;
  const observedDays = `${points.length} observed ${points.length === 1 ? "day" : "days"}`;
  return <section className="panel history-panel" aria-label="Price history">
    <div className="panel-head history-heading">
      <div><h2>Price history</h2><p>Daily price for the selected variant</p></div>
      <div className="chart-controls">
        {variants.length > 0 && <Select label="Chart variant" value={selected?.id ?? ""} onChange={(id) => { setCurrency(undefined); select(id); }} className="variant-select">
          {variants.map((item) => {
            const sharedName = variants.some((other) => other.id !== item.id && other.data.name === item.data.name);
            const label = sharedName ? Object.values(item.data.attributes).join(" / ") || item.data.sku || item.identityKey : "";
            return <option key={item.id} value={item.id}>{item.data.name}{label && ` · ${label}`}</option>;
          })}
        </Select>}
        <span className="range-select"><CalendarDays aria-hidden="true" /><Select label="Price history range" value={String(range)} onChange={(value) => setRange(Number(value))}>
          {[7, 30, 90, 365].map((value) => <option key={value} value={value}>Last {value} days</option>)}
        </Select></span>
      </div>
    </div>
    {currencies.length > 1 && <div className="currency-filter"><Select label="Currency" value={currency ?? ""} onChange={setCurrency}>
      {currencies.map((item) => <option key={item}>{item}</option>)}
    </Select></div>}
    {data.error ? <ErrorNote>{data.error}</ErrorNote>
      : data.pending ? <div className="chart-empty"><Empty title="Loading price history" icon={<Activity />} /></div>
      : !last ? <div className="chart-empty"><Empty title="No prices in this range" icon={<Activity />}>
          {selected ? "Try a longer date range" : "Prices appear after the first successful product check"}
        </Empty></div>
      : <>
        <div className="chart-figure">
          <div className="chart-value"><span>{currency}</span> {price(last.label)}</div>
          {move !== null && <span className={`chart-delta ${move < 0 ? "down" : move > 0 ? "up" : ""}`}>{move === 0 ? "No change" : percent(move)}</span>}
          <span className="chart-context">{observedDays}</span>
        </div>
        <Plot key={`${selected?.id}-${range}-${currency}`} points={points} currency={currency!} />
      </>}
  </section>;
}

type Point = { date: number; label: string; value: number; observations: number };

function Plot({ points, currency }: { points: Point[]; currency: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const plotId = useId();
  const first = points[0];
  const last = points[points.length - 1];
  const active = hover === null ? null : points[hover];
  const { low, high, step } = scale(points.map((point) => point.value));
  const x = (date: number) => first.date === last.date ? 50 : (date - first.date) / (last.date - first.date) * 100;
  const y = (value: number) => 100 - (value - low) / (high - low) * 100;
  const gaps = points.flatMap((point, index) => {
    const previous = points[index - 1];
    return previous && point.date - previous.date > dayMs ? [{ previous, point }] : [];
  });
  const gapPath = gaps.map(({ previous, point }) =>
    `M ${x(previous.date)} ${y(previous.value)} L ${x(point.date)} ${y(point.value)}`,
  ).join(" ");
  const path = points.reduce((value, point, i) => i === 0
    ? `M ${x(point.date)} ${y(point.value)}`
    : point.date - points[i - 1].date > dayMs
      ? `${value} M ${x(point.date)} ${y(point.value)}`
      : `${value} H ${x(point.date)} V ${y(point.value)}`, "");
  const runs = points.reduce<Point[][]>((segments, point) => {
    const current = segments.at(-1);
    if (!current || point.date - current[current.length - 1].date > dayMs) segments.push([point]);
    else current.push(point);
    return segments;
  }, []);
  const area = runs.filter((run) => run.length > 1).map((run) =>
    `M ${x(run[0].date)} 100 V ${y(run[0].value)} ${run.slice(1).map((point) => `H ${x(point.date)} V ${y(point.value)}`).join(" ")} V 100 Z`,
  ).join(" ");
  const ticks = points.length === 1 ? [first.date] : Array.from({ length: 5 }, (_, i) =>
    first.date + Math.round((last.date - first.date) * i / 4 / dayMs) * dayMs,
  ).filter((date, i, values) => values.indexOf(date) === i);
  return <div className="plot-wrap">
    <div className="plot">
      <div className="gridlines" aria-hidden="true">{Array.from({ length: yMarks }, (_, i) =>
        <div className="gridline" key={i} style={{ top: `${i * 25}%` }}><span>{price(high - i * step)}</span></div>,
      )}</div>
      <div className="plot-data" aria-label={`Daily ${currency} prices. Use arrow keys to explore observations.`} aria-describedby={plotId} tabIndex={0}
        onFocus={() => setHover(points.length - 1)} onBlur={() => setHover(null)}
        onKeyDown={(event) => {
          if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
          event.preventDefault();
          setHover((index) => Math.max(0, Math.min(points.length - 1, (index ?? points.length - 1) + (event.key === "ArrowRight" ? 1 : -1))));
        }}
        onPointerMove={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect();
          const position = (event.clientX - bounds.left) / bounds.width * 100;
          setHover(points.reduce((nearest, point, i) => Math.abs(x(point.date) - position) < Math.abs(x(points[nearest].date) - position) ? i : nearest, 0));
        }}
        onPointerLeave={() => setHover(null)}>
        <svg className="plot-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id={`area-${plotId}`} x1="0" x2="0" y1="0" y2="1" gradientUnits="objectBoundingBox">
            <stop offset="0%" stopColor="#16845e" stopOpacity=".23" /><stop offset="100%" stopColor="#16845e" stopOpacity=".025" />
          </linearGradient></defs>
          <path d={area} fill={`url(#area-${plotId})`} />
          <path className="price-gap" d={gapPath} vectorEffect="non-scaling-stroke" />
          <path className="price-line" d={path} vectorEffect="non-scaling-stroke" />
        </svg>
        {points.map((point) => <span key={point.date} className={`plot-dot ${point === last ? "latest" : ""}`} style={{ left: `${x(point.date)}%`, top: `${y(point.value)}%` }} />)}
        {active && <>
          <span className="plot-crosshair" style={{ left: `${x(active.date)}%` }} />
          <span className="plot-dot latest" style={{ left: `${x(active.date)}%`, top: `${y(active.value)}%` }} />
          <span className={`plot-tooltip ${x(active.date) > 68 ? "align-right" : ""}`} style={{ left: `${x(active.date)}%`, top: `${y(active.value)}%` }}>
            <strong>{price(active.label, currency)}</strong><span>{timeFormat.format(active.date)} · {active.observations} {active.observations === 1 ? "check" : "checks"}</span>
          </span>
        </>}
      </div>
      <div className="plot-dates" aria-hidden="true">{ticks.map((date, index) =>
        <span key={date} className={ticks.length === 1 ? "" : index === 0 ? "first" : index === ticks.length - 1 ? "last" : ""} style={{ left: `${x(date)}%` }}>{shortDate.format(date)}</span>,
      )}</div>
    </div>
    <span className="sr-only" id={plotId} aria-live="polite">{active ? `${price(active.label, currency)} on ${shortDate.format(active.date)}` : `${price(last.label, currency)} on ${shortDate.format(last.date)}`}</span>
    <div className="chart-legend">
      <div className="chart-keys"><span><i /> Observed price</span>{gaps.length > 0 && <span><i className="gap-key" /> Gap between checks</span>}</div>
      <span>Dates in UTC</span>
    </div>
    {gaps.length > 0 && <p className="chart-note">Dashed lines connect recorded prices across days without observations</p>}
    {points.length === 1 && <p className="chart-note">One day recorded so far · a trend appears after more checks</p>}
  </div>;
}
