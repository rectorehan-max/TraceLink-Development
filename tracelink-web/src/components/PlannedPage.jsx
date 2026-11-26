import EmptyState from "./EmptyState";
import PageHeader from "./PageHeader";

// Screens that appear in the navigation so people can see what's coming, but
// whose backend isn't built yet. Each says what it will do and where it sits
// in the roadmap, instead of showing placeholder numbers.
function PlannedPage({ title, description, icon, heading, children, action }) {
  return (
    <div className="page">
      <PageHeader title={title}>{description}</PageHeader>
      <EmptyState icon={icon} title={heading} action={action}>
        {children}
      </EmptyState>
    </div>
  );
}

export default PlannedPage;
