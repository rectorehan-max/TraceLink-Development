// Empty, loading and error states share one layout: an icon, what is going
// on, and (when there is one) the next thing to do.
function EmptyState({ icon: Icon, title, children, action, tone = "neutral" }) {
  return (
    <div className={`empty empty-${tone}`} role={tone === "error" ? "alert" : undefined}>
      {Icon && (
        <span className="empty-icon" aria-hidden="true">
          <Icon size={20} />
        </span>
      )}
      <div className="empty-body">
        <h3>{title}</h3>
        {children && <p>{children}</p>}
        {action && <div className="empty-action">{action}</div>}
      </div>
    </div>
  );
}

export default EmptyState;
