import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { repoPath } from "../api/queries";
import type { MapPoint, MeaningMap as MapData, MeaningRoute } from "../api/types";
import { formatNumber } from "../lib/format";

interface Props {
  map: MapData;
  route?: MeaningRoute;
  /** The repo to mark, e.g. the one a page is about. */
  focus?: string;
}

interface Hover {
  point: MapPoint | { repo: string; score?: number };
  x: number;
  y: number;
}

/** Text with a halo in the ground colour, so it stays readable over the dots. */
function haloText(context: CanvasRenderingContext2D, text: string, x: number, y: number, fill: string, halo: string) {
  context.lineJoin = "round";
  context.lineWidth = 4;
  context.strokeStyle = halo;
  context.strokeText(text, x, y);
  context.fillStyle = fill;
  context.fillText(text, x, y);
}

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** Every embedded repo placed by meaning, drawn on a canvas. With a route, the query lands as "you are here",
 * the LSH candidates light up and octilinear lines run to the top 10. */
export function MeaningMap({ map, route }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const [hover, setHover] = useState<Hover>();
  const [size, setSize] = useState({ width: 800, height: 500 });
  const progress = useRef(1);

  // The view: the middle 98% of the points. With a route, it closes in on the query and its top 10, so the
  // neighbourhood spreads out, but never to less than a quarter of the whole map.
  const view = useMemo(() => {
    const xs = map.points.map((point) => point.x).sort((a, b) => a - b);
    const ys = map.points.map((point) => point.y).sort((a, b) => a - b);
    const pick = (values: number[], share: number) => values[Math.floor((values.length - 1) * share)] ?? 0;
    const whole = { x0: pick(xs, 0.01), x1: pick(xs, 0.99), y0: pick(ys, 0.01), y1: pick(ys, 0.99) };
    if (!route || route.results.length === 0) return whole;
    const near = [{ x: route.x, y: route.y }, ...route.results];
    const fit = (low: number, high: number, wholeLow: number, wholeHigh: number) => {
      const span = Math.max((high - low) * 1.5, (wholeHigh - wholeLow) / 4);
      const middle = (low + high) / 2;
      return [middle - span / 2, middle + span / 2] as const;
    };
    const [x0, x1] = fit(Math.min(...near.map((p) => p.x)), Math.max(...near.map((p) => p.x)), whole.x0, whole.x1);
    const [y0, y1] = fit(Math.min(...near.map((p) => p.y)), Math.max(...near.map((p) => p.y)), whole.y0, whole.y1);
    return { x0, x1, y0, y1 };
  }, [map.points, route]);

  const project = (x: number, y: number) => {
    const pad = 48;
    const width = size.width - pad * 2;
    const height = size.height - pad * 2;
    return [pad + ((x - view.x0) / (view.x1 - view.x0 || 1)) * width, pad + (1 - (y - view.y0) / (view.y1 - view.y0 || 1)) * height] as const;
  };

  /** Where each result's station is drawn: at its place, pushed apart from the others and from "you are here"
   * where they would overlap, so every number can be read. */
  const markers = () => {
    if (!route) return [];
    const [qx, qy] = project(route.x, route.y);
    const placed = route.results.map((result) => {
      const [x, y] = project(result.x, result.y);
      return { x, y };
    });
    for (let round = 0; round < 60; round++) {
      let moved = false;
      for (let i = 0; i < placed.length; i++) {
        const a = placed[i]!;
        const others = [{ x: qx, y: qy, fixed: true }, ...placed.filter((_, j) => j !== i).map((b) => ({ ...b, fixed: false }))];
        for (const b of others) {
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const distance = Math.hypot(dx, dy);
          const room = b.fixed ? 30 : 24;
          if (distance < room) {
            const push = (room - distance) / (b.fixed ? 1 : 2) + 0.5;
            const angle = distance > 0.01 ? Math.atan2(dy, dx) : (i / placed.length) * Math.PI * 2;
            a.x += Math.cos(angle) * push;
            a.y += Math.sin(angle) * push;
            moved = true;
          }
        }
      }
      if (!moved) break;
    }
    return placed;
  };

  const peak = useMemo(() => Math.max(...map.points.map((point) => point.attention ?? 0), 1), [map.points]);
  const candidates = useMemo(() => new Set(route?.shown.map((item) => item.repo)), [route]);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  // A new route draws itself in: the lines grow from "you are here" to each result.
  useEffect(() => {
    if (!route || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      progress.current = 1;
      return;
    }
    progress.current = 0;
    const started = performance.now();
    let frame = 0;
    const step = (now: number) => {
      progress.current = Math.min((now - started) / 900, 1);
      draw();
      if (progress.current < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route]);

  function draw() {
    const element = canvas.current;
    if (!element) return;
    const ratio = devicePixelRatio || 1;
    element.width = size.width * ratio;
    element.height = size.height * ratio;
    const context = element.getContext("2d")!;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, size.width, size.height);

    const ink = css("--ink");
    const ink3 = css("--ink-3");
    const green = css("--green");
    const cobalt = css("--cobalt-ink");
    const scarlet = css("--scarlet");
    const ground = css("--deep");
    const display = css("--display");

    // Districts: the neighbourhood names, under everything.
    context.textAlign = "center";
    context.font = `600 15px ${display}`;
    const stations = markers();
    const busy = route ? [project(route.x, route.y), ...stations.map((m) => [m.x, m.y] as const)] : [];
    for (const district of map.districts) {
      if (district.size < map.points.length * 0.03) continue;
      const [x, y] = project(district.x, district.y);
      if (busy.some(([bx, by]) => Math.hypot(bx - x, by - y) < 80)) continue;
      const half = context.measureText(district.label.toUpperCase()).width / 2;
      if (x - half < 8 || x + half > size.width - 8 || y < 20 || y > size.height - 8) continue; // cut off by the zoom
      context.globalAlpha = route ? 0.35 : 0.8;
      haloText(context, district.label.toUpperCase(), x, y, ink3, ground);
    }
    context.globalAlpha = 1;

    // Every repo: faint dots; the ones with attention larger and cobalt.
    for (const point of map.points) {
      const [x, y] = project(point.x, point.y);
      const lit = candidates.has(point.repo);
      if (point.attention) {
        const radius = 2 + Math.sqrt(point.attention / peak) * 7;
        context.fillStyle = cobalt;
        context.globalAlpha = route && !lit ? 0.25 : 0.85;
        context.beginPath();
        context.arc(x, y, radius, 0, Math.PI * 2);
        context.fill();
      } else {
        context.fillStyle = lit ? green : ink;
        context.globalAlpha = route ? (lit ? 0.9 : 0.12) : 0.32;
        context.fillRect(x - 1, y - 1, lit ? 3 : 2, lit ? 3 : 2);
      }
    }
    context.globalAlpha = 1;

    if (!route) return;

    // Candidates that are not in the sample of dots: draw them too, in green.
    context.fillStyle = green;
    for (const item of route.shown) {
      const [x, y] = project(item.x, item.y);
      context.globalAlpha = 0.85;
      context.beginPath();
      context.arc(x, y, 2.2, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;

    // Lines from "you are here" to each result: horizontal or vertical first, then 45 degrees.
    const [qx, qy] = project(route.x, route.y);
    const grow = progress.current;
    context.lineCap = "round";
    context.lineJoin = "round";
    route.results.forEach((_, index) => {
      const { x: rx, y: ry } = stations[index]!;
      const dx = rx - qx;
      const dy = ry - qy;
      const diagonal = Math.min(Math.abs(dx), Math.abs(dy));
      const corner =
        Math.abs(dx) > Math.abs(dy)
          ? [rx - Math.sign(dx) * diagonal, qy]
          : [qx, ry - Math.sign(dy) * diagonal];
      const share = Math.min(Math.max(grow * 1.4 - index * 0.04, 0), 1);
      context.strokeStyle = green;
      context.lineWidth = 3.5;
      context.globalAlpha = 0.95;
      context.beginPath();
      context.moveTo(qx, qy);
      const first = Math.hypot(corner[0]! - qx, corner[1]! - qy);
      const second = Math.hypot(rx - corner[0]!, ry - corner[1]!);
      const reach = share * (first + second);
      if (reach <= first) {
        const t = first ? reach / first : 1;
        context.lineTo(qx + (corner[0]! - qx) * t, qy + (corner[1]! - qy) * t);
      } else {
        context.lineTo(corner[0]!, corner[1]!);
        const t = second ? (reach - first) / second : 1;
        context.lineTo(corner[0]! + (rx - corner[0]!) * t, corner[1]! + (ry - corner[1]!) * t);
      }
      context.stroke();
      if (share >= 1) {
        // The result as a station: a white tick with its rank.
        context.globalAlpha = 1;
        context.fillStyle = ground;
        context.strokeStyle = ink;
        context.lineWidth = 3;
        context.beginPath();
        context.arc(rx, ry, 9, 0, Math.PI * 2);
        context.fill();
        context.stroke();
        context.fillStyle = ink;
        context.font = `700 11px ${display}`;
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText(String(index + 1), rx, ry + 0.5);
        context.textBaseline = "alphabetic";
      }
    });

    // You are here.
    context.globalAlpha = 1;
    context.fillStyle = scarlet;
    context.strokeStyle = ink;
    context.lineWidth = 4;
    context.beginPath();
    context.arc(qx, qy, 11, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    context.font = `700 14px ${display}`;
    context.textAlign = "left";
    // The label goes on the side with the fewest stations in its way: right, left, above or below.
    const label = "YOU ARE HERE";
    const width = context.measureText(label).width;
    const sides = [
      { x: qx + 18, y: qy + 5, align: "left" as const, box: [qx + 14, qy - 10, qx + 22 + width, qy + 10] },
      { x: qx - 18, y: qy + 5, align: "right" as const, box: [qx - 22 - width, qy - 10, qx - 14, qy + 10] },
      { x: qx, y: qy - 20, align: "center" as const, box: [qx - width / 2 - 4, qy - 34, qx + width / 2 + 4, qy - 14] },
      { x: qx, y: qy + 30, align: "center" as const, box: [qx - width / 2 - 4, qy + 16, qx + width / 2 + 4, qy + 36] },
    ];
    const blocked = (box: number[]) =>
      stations.filter(
        (m) => m.x > box[0]! - 11 && m.x < box[2]! + 11 && m.y > box[1]! - 11 && m.y < box[3]! + 11,
      ).length;
    const side = sides.reduce((best, next) => (blocked(next.box) < blocked(best.box) ? next : best));
    context.textAlign = side.align;
    haloText(context, label, side.x, side.y, ink, ground);
  }

  useEffect(draw);

  const nearest = (clientX: number, clientY: number): Hover | undefined => {
    const rect = canvas.current!.getBoundingClientRect();
    const mx = clientX - rect.left;
    const my = clientY - rect.top;
    let best: Hover | undefined;
    let bestDistance = 10;
    const consider = (point: MapPoint | { repo: string; x: number; y: number; score?: number }) => {
      const [x, y] = project(point.x, point.y);
      const distance = Math.hypot(x - mx, y - my);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = { point, x, y };
      }
    };
    const stations = markers();
    route?.results.forEach((result, index) => {
      const station = stations[index]!;
      const distance = Math.hypot(station.x - mx, station.y - my);
      if (distance < 14 && distance < bestDistance + 4) {
        bestDistance = distance;
        best = { point: result, x: station.x, y: station.y };
      }
    });
    if (!best) map.points.forEach(consider);
    if (!best) route?.shown.forEach(consider);
    return best;
  };

  return (
    <div className="meaning" ref={box} data-tour="meaning-map">
      <canvas
        ref={canvas}
        role="img"
        aria-label={
          route
            ? `Map of meaning: the query lands among ${formatNumber(route.candidates)} candidate repos; lines run to the 10 closest.`
            : `Map of meaning: ${formatNumber(map.points.length)} repos placed by what their READMEs and descriptions say.`
        }
        onPointerMove={(event) => setHover(nearest(event.clientX, event.clientY))}
        onPointerLeave={() => setHover(undefined)}
        onClick={(event) => {
          const found = nearest(event.clientX, event.clientY);
          if (found) navigate(repoPath(found.point.repo));
        }}
        style={{ cursor: hover ? "pointer" : "crosshair" }}
      />
      {hover && (
        <div className="meaning-tip" style={{ left: hover.x, top: hover.y }}>
          <strong>{hover.point.repo}</strong>
          {"score" in hover.point && hover.point.score !== undefined && (
            <small>similarity {hover.point.score.toFixed(2)}</small>
          )}
          {"attention" in hover.point && hover.point.attention !== undefined && (
            <small>peak attention {formatNumber(hover.point.attention)} in 5 min</small>
          )}
          {"readme" in hover.point && <small>placed by its {hover.point.readme ? "README" : "description"}</small>}
        </div>
      )}
      <div className="meaning-legend">
        <span>
          <span className="dot" style={{ background: "var(--cobalt-ink)" }} /> got stars or forks today
        </span>
        <span>
          <span className="dot" style={{ background: "var(--ink)", opacity: 0.5 }} /> new repo, by its description
        </span>
        {route && (
          <>
            <span>
              <span className="dot" style={{ background: "var(--green)" }} /> LSH candidate: shares a band key
            </span>
            <span>
              <span className="ring" /> top 10 by exact cosine
            </span>
          </>
        )}
      </div>
    </div>
  );
}
