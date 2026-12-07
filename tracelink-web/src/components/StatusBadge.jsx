import {
  Check,
  CircleSlash,
  Clock,
  Copy,
  Lock,
  OctagonX,
  Repeat,
  TriangleAlert,
  WifiOff,
} from "lucide-react";

import { statusMeta } from "../lib/status";

const ICONS = {
  OPERATIONAL: Check,
  BROKEN: OctagonX,
  CLIENT_ERROR: OctagonX,
  SERVER_ERROR: OctagonX,
  RESTRICTED: Lock,
  TIMEOUT: Clock,
  NETWORK_ERROR: WifiOff,
  TOO_MANY_REDIRECTS: Repeat,
  RATE_LIMITED: Clock,
  DUPLICATE: Copy,
  INVALID: CircleSlash,
  PENDING: Clock,
};

// Colour shows severity; the icon and label say exactly what happened.
function StatusBadge({ status }) {
  const meta = statusMeta(status);
  const Icon = ICONS[status] || TriangleAlert;

  return (
    <span className={`badge badge-${meta.tone}`}>
      <Icon size={13} strokeWidth={2.4} aria-hidden="true" />
      {meta.label}
    </span>
  );
}

export default StatusBadge;
