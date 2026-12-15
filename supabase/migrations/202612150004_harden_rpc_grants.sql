-- SmartMart POS — Hardening Migration 0004
-- Revoke PUBLIC/anon EXECUTE privileges on SECURITY DEFINER functions

REVOKE ALL ON FUNCTION public.is_org_member(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.has_org_role(uuid, text[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_access_branch(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.complete_pos_checkout(uuid, uuid, text, uuid, text, numeric, text, jsonb, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.record_stock_movement(uuid, uuid, uuid, text, integer, numeric, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.process_pos_refund(uuid, uuid, numeric, text, boolean, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.onboard_new_organization(text, text, text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.is_org_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_org_role(uuid, text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_access_branch(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_pos_checkout(uuid, uuid, text, uuid, text, numeric, text, jsonb, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_stock_movement(uuid, uuid, uuid, text, integer, numeric, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.process_pos_refund(uuid, uuid, numeric, text, boolean, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.onboard_new_organization(text, text, text) TO authenticated;
