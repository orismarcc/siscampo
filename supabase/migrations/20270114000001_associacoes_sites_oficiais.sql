-- Dois sites oficiais mudaram de endereço. Só troca quem ainda está com o endereço antigo:
-- se alguém já corrigiu pela tela, fica como está.
update public.associacao_checklist_itens
   set link_oficial = 'https://servicos.receitafederal.gov.br/servico/certidoes/'
 where codigo = 'cnd_federal' and link_oficial = 'https://solucoes.receita.fazenda.gov.br/Servicos/certidaointernet/PJ/Emitir';

update public.associacao_checklist_itens
   set link_oficial = 'https://www5.sefaz.mt.gov.br/servicos?c=6227546&e=6347020'
 where codigo = 'cnd_estadual' and link_oficial = 'https://www.sefaz.mt.gov.br';
