export function prepareRoute(route) {
  const timed = items => items.map(item => ({ ...item, ms: Date.parse(item.t) }))
    .sort((a, b) => a.ms - b.ms);
  const points = timed(route.points);
  if (!points.length || points.some(point => !Number.isFinite(point.ms) ||
      !Number.isFinite(point.lat) || !Number.isFinite(point.lng))) {
    throw new Error('旅の位置データが不正です');
  }
  return {
    points,
    postcards: timed(route.postcards || []),
    segments: (route.segments || []).map(segment => ({
      ...segment, from: Date.parse(segment.start), to: Date.parse(segment.end)
    })).sort((a, b) => a.from - b.from),
    start: points[0].ms,
    end: points.at(-1).ms
  };
}

// Find the most recent item at or before the requested time.
export function indexAt(items, time) {
  let low = 0;
  let high = items.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (items[mid].ms <= time) low = mid + 1;
    else high = mid;
  }
  return low - 1;
}

export function positionAt(points, time) {
  const index = Math.max(0, indexAt(points, time));
  const a = points[index];
  const b = points[index + 1];
  if (!b || time <= a.ms) return [a.lat, a.lng];
  const fraction = (time - a.ms) / (b.ms - a.ms);
  return [a.lat + (b.lat - a.lat) * fraction, a.lng + (b.lng - a.lng) * fraction];
}

export function advanceTime(current, elapsed, speed, end, postcards) {
  const target = Math.min(end, current + elapsed * speed);
  const next = postcards[indexAt(postcards, current) + 1];
  // Stop at every postcard, even when a fast frame crosses its timestamp.
  if (next && next.ms <= target) return { time: next.ms, postcard: true };
  return { time: target, postcard: false };
}

const japanClock = new Intl.DateTimeFormat('ja-JP', {
  timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit', second: '2-digit',
  hourCycle: 'h23'
});
export const formatTime = time => japanClock.format(time);
