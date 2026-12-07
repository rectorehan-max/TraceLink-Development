// TraceLink's mark: a link's route, drawn the same way as the route traces in
// scan results. A hollow starting point, one redirect, and the destination.
function BrandMark({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M4.5 14.5 L10 9 L15.5 5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="4.5" cy="14.5" r="2.4" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="10" cy="9" r="1.7" fill="currentColor" />
      <circle cx="15.5" cy="5.5" r="2.9" fill="currentColor" />
    </svg>
  );
}

export default BrandMark;
