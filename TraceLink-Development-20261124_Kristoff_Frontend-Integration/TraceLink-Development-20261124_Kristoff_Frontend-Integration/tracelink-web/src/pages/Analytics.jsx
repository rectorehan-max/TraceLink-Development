import { BarChart3 } from "lucide-react";

import PlannedPage from "../components/PlannedPage";

function Analytics() {
  return (
    <PlannedPage
      title="Analytics"
      description="Trends across your scans, such as how link health changes over time."
      icon={BarChart3}
      heading="Analytics aren't connected yet"
    >
      The measures for this screen still need to be agreed. Until then, each scan's results page
      shows its own status breakdown.
    </PlannedPage>
  );
}

export default Analytics;
