from pathlib import Path
import re
logs = Path(__file__).resolve().parent
ddl=(logs/'postgresql-schema.sql').read_text(encoding='utf-8-sig')
assertions={
'ledger and 16 application tables': len(re.findall(r'^CREATE TABLE public\.',ddl,re.M))==17,
'partial unique OPEN assignment': bool(re.search(r'CREATE UNIQUE INDEX review_assignment_open_result_key .*WHERE .*OPEN',ddl)),
'assignment state check': 'CONSTRAINT review_assignment_resolution_check CHECK' in ddl,
'exact assignment completion identity': 'FOREIGN KEY (completed_review_id, scan_result_id, assignee_user_id) REFERENCES public.manual_review(manual_review_id, scan_result_id, reviewer_user_id)' in ddl,
'cache scope/fingerprint uniqueness': bool(re.search(r'CREATE UNIQUE INDEX cache_record_scope_key_url_fingerprint_key .*\(scope_key, url_fingerprint\)',ddl)),
'workspace batch RESTRICT and support SET NULL': bool(re.search(r'url_batch_workspace_id_fkey .*ON DELETE RESTRICT',ddl) and re.search(r'support_ticket_workspace_id_fkey .*ON DELETE SET NULL',ddl)),
'session and reset token user CASCADE': all(re.search(name+r' .*ON DELETE CASCADE',ddl) for name in ['account_session_user_id_fkey','password_reset_token_user_id_fkey']),
'result review and assignment CASCADE': all(re.search(name+r' .*ON DELETE CASCADE',ddl) for name in ['manual_review_scan_result_id_fkey','review_assignment_scan_result_id_fkey']),
'support role/status index': bool(re.search(r'CREATE INDEX .*ON public.support_ticket .*\(escalated_to_role, status\)',ddl)),
'all four member permissions present': all('member_can_'+s in ddl for s in ['submit_scans','refresh_scans','review','export']),
}
msg='\n'.join(f'{"PASS" if ok else "FAIL"} {name}' for name,ok in assertions.items())+'\n'
(logs/'catalog-checks.log').write_text(msg,encoding='utf-8')
print(msg)
assert all(assertions.values())
