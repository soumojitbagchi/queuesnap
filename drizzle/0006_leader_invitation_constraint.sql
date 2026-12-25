ALTER TABLE "staff_invitations"
  DROP CONSTRAINT "staff_invitations_role_check",
  ADD CONSTRAINT "staff_invitations_role_check" CHECK ("role"::text in ('MANAGER', 'LEADER', 'STAFF'));
