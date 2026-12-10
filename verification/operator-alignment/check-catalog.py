from pathlib import Path
import re

here = Path(__file__).resolve().parent
inherited = here.parent / "d10" / "check-catalog.py"
exec(compile(inherited.read_text(encoding="utf-8-sig"), str(inherited), "exec"), {"__file__": __file__})

ddl = (here / "postgresql-schema.sql").read_text(encoding="utf-8-sig")
checks = {
    "Direct request uniqueness": "CREATE UNIQUE INDEX support_ticket_requester_direct_key" in ddl,
    "Admin-only unresolved escalation": "support_ticket_no_active_operator_escalation" in ddl,
    "Direct escalation invariants": "support_ticket_direct_escalation_check" in ddl,
    "Legacy system audit invariants": "support_ticket_legacy_reroute_check" in ddl,
    "Owner assignment cancellation reason": "ASSIGNEE_BECAME_OWNER" in ddl,
    "Required invitation email binding": bool(re.search(r"invitee_email character varying\(255\) NOT NULL", ddl)),
    "Operator handoff audit identity": "support_ticket_operator_handoff_by_user_id_fkey" in ddl,
    "Operator handoff state constraint": "support_ticket_operator_handoff_state_check" in ddl,
}
lines = [f"{'PASS' if result else 'FAIL'} {name}" for name, result in checks.items()]
with (here / "catalog-checks.log").open("a", encoding="utf-8") as log:
    log.write("\n".join(lines) + "\n")
print(*lines, sep="\n")
assert all(checks.values())

