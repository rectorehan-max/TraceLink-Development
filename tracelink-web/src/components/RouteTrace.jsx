import { statusMeta } from "../lib/status";

const MAX_HOPS = 4;

// The path a request took: the starting URL, one dot per redirect, and the
// destination coloured by its result. Rows never fetched have no route.
function RouteTrace({ result }) {
  if (!result.checkedAt) {
    return <span className="muted">Not checked</span>;
  }

  const hops = result.redirectCount ?? 0;
  const shown = Math.min(hops, MAX_HOPS);
  const tone = statusMeta(result.status).tone;
  const movedTo =
    result.finalUrl && result.finalUrl !== result.normalizedUrl ? result.finalUrl : null;

  return (
    <div className="trace">
      <div className="trace-line" aria-hidden="true">
        <span className="trace-dot trace-origin" />
        {Array.from({ length: shown }, (_, index) => (
          <span key={index} className="trace-dot trace-hop" />
        ))}
        {hops > MAX_HOPS && <span className="trace-more">+{hops - MAX_HOPS}</span>}
        <span className={`trace-dot trace-end tone-${tone}`} />
      </div>
      <span className="trace-label">
        {hops === 0 ? "Direct" : `${hops} redirect${hops === 1 ? "" : "s"}`}
      </span>
      {movedTo && (
        <a className="url trace-final" href={movedTo} target="_blank" rel="noreferrer" title={movedTo}>
          {movedTo}
        </a>
      )}
    </div>
  );
}

export default RouteTrace;
