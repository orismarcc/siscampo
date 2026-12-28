-- Novo tipo de usuário "associacao": presidente ou colaborador de uma associação rural.
-- Fica em arquivo separado: um valor novo de enum só pode ser usado depois de gravado.
-- Nenhuma regra existente muda: as permissões atuais olham 'admin', 'operator' e 'motorista'.
alter type public.app_role add value if not exists 'associacao';
