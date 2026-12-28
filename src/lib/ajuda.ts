/** Textos do botão "Ajuda?". Uma página nova precisa entrar aqui: ajuda.test.ts acusa a que faltar. */
export interface Tarefa { como: string; passos: string[]; }
export interface AjudaDaPagina { nome: string; paraQue: string; tarefas: Tarefa[]; dica?: string }

const AJUDA: Record<string, AjudaDaPagina> = {
  '/dashboard': {
    nome: 'Painel', paraQue: 'Mostra como está o trabalho agora: o que foi finalizado, o que pede atenção e quem está no campo.',
    tarefas: [
      { como: 'Ver os finalizados de um mês', passos: ['Toque na barra do mês no gráfico.', 'O número grande muda para o mês escolhido.', 'Toque em "Ver os finalizados" para abrir a lista.'] },
      { como: 'Saber quem está trabalhando', passos: ['Olhe em "No campo agora". O nome aparece quando o operador toca em Iniciar no celular.', 'Em "Próximos" fica a fila de cada operador. Arraste para mudar a ordem.'] },
      { como: 'Resolver um lugar sem operador', passos: ['Em "Onde esperam a máquina", toque em "Ninguém atende".', 'Escolha o operador e confirme.'] },
    ],
    dica: '"O que pede atenção" só aparece quando existe algo para resolver.',
  },
  '/services': {
    nome: 'Atendimentos', paraQue: 'Reúne todos os pedidos dos produtores, começando por quem espera há mais tempo.',
    tarefas: [
      { como: 'Cadastrar um atendimento', passos: ['Toque em "Novo atendimento".', 'Escolha o produtor e o serviço.', 'Confira os dados e salve.'] },
      { como: 'Colocar na fila de um operador', passos: ['Toque no atendimento.', 'Escolha o operador. Quem costuma atender aquele lugar aparece primeiro.', 'Toque em "Pôr na fila de…".'] },
      { como: 'Registrar o pagamento', passos: ['Abra o atendimento e toque em "Registrar pagamento".', 'Escolha "Por DAM" ou "Direto no posto".', 'Anexe o comprovante, confira valor e data e salve. No posto, dá para salvar sem comprovante.', 'Se quem registrou foi o Coordenador, o pagamento espera a confirmação da direção.'] },
      { como: 'Definir quem atende um assentamento', passos: ['Toque em "…" e depois em "Operador do assentamento".', 'Escolha o assentamento e o operador.', 'Confirme. Isso vale para os próximos pedidos daquele lugar.'] },
      { como: 'Cancelar um atendimento', passos: ['Abra o atendimento e toque em "Cancelar".', 'Escreva o motivo.', 'Se a DAM já estava paga, faça também o ofício de restituição.'] },
    ],
    dica: 'Não achou alguém? A busca procura na aba aberta. Veja também em "Finalizados" e "Cancelados".',
  },
  '/dam': {
    nome: 'DAMs', paraQue: 'Mostra quanto entrou em DAMs, quem pagou, quem ainda deve e o que precisa ser devolvido.',
    tarefas: [
      { como: 'Registrar um pagamento', passos: ['Toque em "Registrar pagamento" e procure o produtor.', 'Escolha "Por DAM" ou "Direto no posto".', 'Anexe o comprovante, confira valor e data e salve. No posto, dá para salvar sem comprovante.'] },
      { como: 'Descobrir se alguém pagou', passos: ['Digite o nome ou o CPF na busca. Ela procura em todos os meses.', 'Se não aparecer, abra "A receber".'] },
      { como: 'Devolver o dinheiro de um cancelado', passos: ['Abra "A devolver".', 'Toque em "Fazer o ofício" e preencha os dados do banco do produtor.', 'Depois que a Finanças devolver, toque em "Já foi devolvido".'] },
      { como: 'Confirmar o que o Coordenador informou', passos: ['Abra "Para confirmar" e toque em "Conferir".', 'Veja o comprovante, o valor e a data.', 'Toque em "Confirmar pagamento", ou em "Não foi pago" para devolver.'] },
      { como: 'Baixar o extrato', passos: ['Escolha o mês no gráfico.', 'Toque em "Extrato" e escolha o mês ou o ano todo.'] },
    ],
    dica: 'O que foi pago direto no posto fica separado e nunca entra nas somas das DAMs.',
  },
  '/analytics': {
    nome: 'Análises', paraQue: 'Mostra o que foi feito no ano: serviços, horas, hectares, diesel, entregas e calcário, sempre ao lado do ano anterior.',
    tarefas: [
      { como: 'Ver os detalhes de um número', passos: ['Toque em um cartão, um mês, um assentamento, uma pessoa ou um quadradinho.', 'Abre uma janela com os totais e as listas.', 'Para ver um por um, toque em "Ver os atendimentos" ou "Ver as entregas".'] },
      { como: 'Trocar o que o gráfico mostra', passos: ['Em "Mostrar", escolha serviços, horas, hectares ou diesel.', 'Em "Dividir", escolha por mês ou por serviço.'] },
      { como: 'Olhar só um lugar, um serviço ou uma pessoa', passos: ['Toque no item e depois em "Filtrar a página por isto".', 'Os filtros ligados aparecem no topo. Toque em um deles para tirar.'] },
      { como: 'Levar para uma reunião', passos: ['Deixe na tela o ano e os filtros que você quer.', 'Toque em "Relatório" e escolha o modelo.', 'O PDF sai com o que está escolhido na tela.'] },
    ],
    dica: 'No ano que ainda corre, a comparação com o ano anterior vai até a mesma data de hoje. Assim ela fica justa.',
  },
  '/deliveries': {
    nome: 'Entregas', paraQue: 'Controla o que é entregue aos produtores, como mudas e alevinos, e o estoque de cada lote.',
    tarefas: [
      { como: 'Registrar uma entrega', passos: ['Toque em "Nova entrega" e ache o produtor pelo nome, CPF ou telefone.', 'Escolha o que será entregue, o lote e a quantidade.', 'Se a pessoa já levou, marque "A pessoa já recebeu".'] },
      { como: 'Marcar como entregue', passos: ['No cartão "Falta entregar", toque em "Ver quem falta receber".', 'Toque na entrega e depois em "Marcar como entregue".', 'Confira o dia e confirme.'] },
      { como: 'Ver um lote por dentro', passos: ['Em "Lotes", toque no cartão do lote.', 'Aparece quem recebeu, o que sobrou e como o lote foi dividido.', 'Ali também dá para imprimir a lista e exportar os contatos.'] },
      { como: 'Cadastrar um lote', passos: ['Toque em "Novo lote". No celular, ele fica nos três pontinhos.', 'Informe o que será entregue, o nome e a quantidade.', 'O estoque baixa sozinho a cada entrega.'] },
      { como: 'Fazer o termo de entrega', passos: ['Abra a entrega e toque em "Gerar o termo para assinar".', 'Imprima e colha a assinatura.', 'Na mesma tela, toque em "Anexar o termo assinado".'] },
      { como: 'Ver os números de todas as entregas', passos: ['Toque em "Métricas".', 'Escolha um ano ou deixe todos.', 'Toque em um número ou em uma barra para ver a lista.'] },
    ],
    dica: 'Na barra do lote, verde é o que já foi entregue e amarelo é o que está reservado.',
  },
  '/producers': {
    nome: 'Produtores', paraQue: 'É o cadastro dos produtores, com contato, propriedade e tudo o que a Secretaria já fez para cada um.',
    tarefas: [
      { como: 'Achar um produtor', passos: ['Digite o nome, o CPF ou o telefone em "Quem você procura?".', 'No próprio cartão dá para chamar no WhatsApp ou fazer um pedido novo.', 'Toque em "Ver ficha" para ver o resto.'] },
      { como: 'Ver o que já foi feito para ele', passos: ['Abra a ficha e desça até "Histórico".', 'Cada linha mostra a área, as horas ou a quantidade daquele serviço.', 'Toque na linha para abrir o atendimento ou a entrega.', 'No fim da lista aparece a soma de tudo o que foi finalizado.'] },
      { como: 'Cadastrar um produtor', passos: ['Procure antes, para não repetir.', 'Toque em "Novo produtor".', 'Preencha nome, CPF, telefone e assentamento. O resto é se quiser.'] },
      { como: 'Juntar dois cadastros da mesma pessoa', passos: ['Abra a ficha de um deles.', 'Toque em "Juntar cadastros" e escolha o outro.', 'Confira qual fica antes de confirmar. Dá para desfazer.'] },
      { como: 'Ver no mapa', passos: ['Toque em "Ver no mapa".', 'Só aparece quem tem o ponto marcado no cadastro.'] },
    ],
    dica: 'Quem tem atendimento ou entrega não pode ser excluído, para o histórico não se perder.',
  },

  '/operators': {
    nome: 'Colaboradores', paraQue: 'Reúne quem usa o sistema, os responsáveis técnicos e quem indica atendimentos.',
    tarefas: [
      { como: 'Achar uma pessoa', passos: ['Escolha o grupo no alto ou escreva o nome.', 'Toque na pessoa para abrir a ficha.', 'Na ficha estão os números, os dados e os botões.'] },
      { como: 'Cadastrar alguém', passos: ['Toque em "Cadastrar" e escolha o que a pessoa é.', 'Preencha os dados e salve.'] },
      { como: 'Tirar alguém que saiu', passos: ['Abra a ficha e toque em "Desativar". O histórico fica guardado.', 'Se aparecer "Desativados com serviço", toque nesse quadro.', 'Abra os atendimentos da pessoa e escolha outro operador.'] },
      { como: 'Ver as indicações', passos: ['Toque em "Indicações". Cada cartão mostra quantos pedidos a pessoa indicou.', 'Toque nos quadros do alto para ver só as finalizadas, as que esperam e as outras.', 'Para o papel, use "Relatório" no alto (todos) ou na ficha (uma pessoa).'] },
      { como: 'Anotar quem indicou', passos: ['Ao cadastrar ou editar um atendimento, escolha o nome em "Indicado por".', 'Se ninguém indicou, deixe como está.'] },
      { como: 'Dizer quem atende cada assentamento', passos: ['Isso é feito em Atendimentos.', 'Lá, toque em "…" e em "Operador do assentamento".'] },
    ],
    dica: 'Só Secretário, Diretor de Campo ou Supervisor podem mudar a função de alguém.',
  },
  '/demand-types': {
    nome: 'Serviços', paraQue: 'É a garagem da Secretaria: tudo o que ela oferece, com os números de cada serviço no ano.',
    tarefas: [
      { como: 'Ver os detalhes de um serviço', passos: ['Toque em "Ver detalhes" ou em qualquer parte do cartão.', 'A ficha mostra os números do ano, quem faz e os botões.'] },
      { como: 'Colocar a foto da máquina', passos: ['Abra a ficha do serviço.', 'Toque em "Colocar foto" e escolha a foto ou tire uma na hora.', 'Sem foto da equipe, aparece uma foto de exemplo.'] },
      { como: 'Parar de oferecer um serviço', passos: ['Desligue a chave do cartão. Ele some dos pedidos novos.', 'Os pedidos que já esperam continuam, e o histórico também.'] },
      { como: 'Criar ou corrigir um serviço', passos: ['Para criar, toque em "Novo serviço".', 'Para corrigir, abra a ficha e toque em "Editar".'] },
      { como: 'Anotar o combustível do mês', passos: ['Toque na aba "Combustível" e escolha o mês.', 'Escreva os litros e toque em "Guardar".'] },
    ],
    dica: 'O grupo escolhido muda onde o serviço é contado em Análises.',
  },
  '/settlements': {
    nome: 'Assentamentos', paraQue: 'Mostra até onde a Secretaria já chegou em cada lugar e quem ainda falta atender.',
    tarefas: [
      { como: 'Entender a estrada', passos: ['Cada lugar é uma estrada. O trator anda conforme os produtores são atendidos.', 'Conta como atendido quem já teve pelo menos um serviço finalizado.', 'Quem só recebeu entrega aparece separado, na ficha do lugar.'] },
      { como: 'Ver quem falta atender', passos: ['Toque no lugar para abrir a ficha.', 'Toque em "Ver quem falta atender". Quem já pediu vem primeiro.'] },
      { como: 'Achar onde está mais atrasado', passos: ['Toque em "Falta atender" ou em "Espera maior" para mudar a ordem.', 'Os quadros do alto mostram só os lugares daquele assunto.'] },
      { como: 'Cadastrar um assentamento', passos: ['Procure antes, para não repetir.', 'Toque em "Cadastrar", escreva o nome e salve.'] },
      { como: 'Dizer quem atende, cuidar das glebas ou tirar um relatório', passos: ['Abra a ficha do lugar.', 'Toque em "Operador", "Glebas" ou "Relatório".'] },
    ],
    dica: 'Só dá para excluir um lugar vazio, sem produtores, atendimentos nem entregas.',
  },
  '/associacoes': {
    nome: 'Associações', paraQue: 'Acompanha a documentação, as máquinas cedidas e os atendimentos das associações rurais.',
    tarefas: [
      { como: 'Cadastrar uma associação', passos: ['Toque em "Nova associação".', 'Só o nome é obrigatório. O resto pode ser completado depois.'] },
      { como: 'Resolver o que falta', passos: ['No cartão da associação, toque no nome do documento que falta.', 'Veja como conseguir e toque em "Anexar".'] },
      { como: 'Tirar uma certidão', passos: ['Em "Sites oficiais", toque na certidão.', 'Dentro da associação, o CNPJ é copiado quando você abre o site: é só colar.'] },
      { como: 'Mudar os documentos pedidos', passos: ['Toque nos três pontos e em "Documentos pedidos".', 'A mudança vale para todas as associações.'] },
    ],
  },
  '/associacoes/:id': {
    nome: 'Associação', paraQue: 'Tudo de uma associação: documentos, máquinas cedidas, atendimentos e dados da diretoria.',
    tarefas: [
      { como: 'Anexar um documento', passos: ['Em "Documentos", ache o que falta e toque em "Anexar".', 'Escolha o arquivo e informe a validade, se houver.'] },
      { como: 'Quando um documento não é exigido', passos: ['Toque em "Ver" no documento e em "Não se aplica".', 'Escreva o motivo.'] },
      { como: 'Registrar um atendimento', passos: ['Abra "Atendimentos" e toque em "Registrar atendimento".', 'Informe quem foi atendido, o serviço e a máquina.'] },
      { como: 'Registrar a devolução de uma máquina', passos: ['Abra "Máquinas" e toque em "Devolver".', 'Confirme a data.'] },
    ],
    dica: 'Se a associação parou de funcionar, mude a situação para Inativa em vez de excluir.',
  },
  '/frota': {
    nome: 'Veículos e máquinas', paraQue: 'É a ficha de cada veículo e máquina: documentos, abastecimentos e o que já aconteceu com ele.',
    tarefas: [
      { como: 'Lançar um abastecimento', passos: ['Toque no veículo ou na máquina.', 'Toque em "Abastecer".', 'Informe os litros e o preço do litro. Se tiver, anexe a nota.', 'Salve.'] },
      { como: 'Conferir documentos', passos: ['Abra a ficha do veículo.', 'Em "Documentos", veja as validades. O sistema avisa antes de vencer.'] },
      { como: 'Achar um item', passos: ['Escolha entre "Maquinários" e "Veículos".', 'Use o filtro de situação para ver, por exemplo, só o que está em manutenção.'] },
    ],
  },
  '/frota?aba=viagens': {
    nome: 'Viagens', paraQue: 'Controla quem saiu com cada veículo, para onde foi e quando volta.',
    tarefas: [
      { como: 'Marcar uma viagem', passos: ['Toque em "Nova viagem".', 'Informe veículo, condutor, finalidade, saída e retorno previstos.', 'Salve como pedido, ou já aprovada.'] },
      { como: 'Aprovar um pedido', passos: ['Ache o pedido que espera aprovação.', 'Toque em "Aprovar", ou em "Recusar" e escreva o motivo.'] },
      { como: 'Registrar saída e retorno', passos: ['O condutor faz isso pelo celular, em "Minhas viagens".', 'Se precisar, registre aqui mesmo na viagem.'] },
    ],
    dica: 'Veículo em manutenção pode ser agendado, mas só sai depois que ela for finalizada.',
  },
  '/frota?aba=manutencoes': {
    nome: 'Manutenções', paraQue: 'Registra os reparos da frota, o tempo parado e quanto foi gasto.',
    tarefas: [
      { como: 'Registrar uma manutenção', passos: ['Toque em "Nova manutenção".', 'Escolha o veículo, descreva o problema e informe quando começou.', 'Se ainda não acabou, deixe o término vazio.'] },
      { como: 'Finalizar', passos: ['Ache a manutenção em aberto.', 'Toque em "Finalizar", confira o término e informe o valor gasto.'] },
      { como: 'Ver gastos e tempo parado', passos: ['Abra a parte "Painel" desta tela.', 'Escolha o ano ou o veículo.'] },
    ],
  },
  '/frota?aba=multas': {
    nome: 'Multas', paraQue: 'Guarda as multas da frota, quem dirigia e o prazo para recorrer.',
    tarefas: [
      { como: 'Registrar uma multa', passos: ['Toque em "Nova multa" e escolha o veículo.', 'Preencha data, horário, local e auto de infração.', 'Informe o limite para recurso e anexe o documento.'] },
      { como: 'Descobrir quem dirigia', passos: ['Confira a data e o horário da multa.', 'Vincule a viagem daquele momento.'] },
    ],
  },
  '/frota?aba=condutores': {
    nome: 'Condutores', paraQue: 'É o cadastro de quem pode dirigir, com os dados e a validade da CNH.',
    tarefas: [
      { como: 'Cadastrar um condutor', passos: ['Toque em "Novo condutor".', 'Se a pessoa já usa o sistema, escolha o nome dela.', 'Preencha a CNH, a categoria e a validade.'] },
      { como: 'Alguém não dirige mais', passos: ['Abra o cadastro.', 'Desligue "Condutor ativo". O histórico continua guardado.'] },
    ],
  },
  '/frota?aba=termos': {
    nome: 'Termos', paraQue: 'Guarda os termos de responsabilidade de quem fica com um veículo.',
    tarefas: [
      { como: 'Fazer um termo', passos: ['Toque em "Novo termo".', 'Escolha o veículo, o condutor e o período.', 'Baixe, colha as assinaturas e anexe o documento assinado.'] },
    ],
    dica: 'Ao mudar um termo, as viagens ligadas a ele mudam junto.',
  },
  '/minhas-viagens': {
    nome: 'Minhas viagens', paraQue: 'Aqui você registra as suas viagens com os veículos da prefeitura.',
    tarefas: [
      { como: 'Sair com o veículo', passos: ['Ache a viagem aprovada.', 'Toque em "Registrar saída" e tire a foto do painel, com o km aparecendo.'] },
      { como: 'Durante a viagem', passos: ['Toque em "Parada" se precisar parar.', 'Ao chegar, toque em "Cheguei ao destino".'] },
      { como: 'Voltar', passos: ['Toque em "Registrar retorno".', 'Tire outra foto do painel, com o km aparecendo.'] },
    ],
    dica: 'Sem sinal, pode registrar do mesmo jeito. O celular guarda e envia quando a internet voltar.',
  },
  '/patrimony': {
    nome: 'Patrimônio', paraQue: 'É a estante dos bens da secretaria, com foto, número, valor, estado e onde estão. Os de mesmo nome ficam num cartão só.',
    tarefas: [
      { como: 'Achar um bem', passos: ['Busque pelo nome, número, lugar ou pessoa.', 'Toque no tipo ou escolha uma situação, como "Sem lugar".', 'Se o cartão tiver várias unidades, toque nele e escolha o número.'] },
      { como: 'Dizer onde está ou mudar de lugar', passos: ['Abra a ficha do bem.', 'Toque em "Dizer onde está" ou "Mudar de lugar".', 'Escolha o lugar, a pessoa e o estado e guarde. Dá para desfazer logo depois.'] },
      { como: 'Cadastrar um bem', passos: ['Toque em "Novo bem".', 'Informe nome, número do patrimônio e tipo e salve.'] },
      { como: 'Dar baixa', passos: ['Abra a ficha e toque em "Dar baixa".', 'O bem sai da estante e da soma, mas continua guardado em "Com baixa".'] },
    ],
  },
  '/sefaz': {
    nome: 'SEFAZ', paraQue: 'Registra os atendimentos fiscais: notas, boletos de GTA e declarações.',
    tarefas: [
      { como: 'Registrar quem chegou', passos: ['Digite o nome em "Quem chegou?".', 'Toque em "Nota Fiscal". Para outro serviço, outro dia ou várias de uma vez, toque em "Outro".', 'Errou? Toque em "Desfazer" no aviso.'] },
      { como: 'Cadastrar uma pessoa', passos: ['Toque em "Nova pessoa".', 'Preencha o nome e o documento e guarde. O registro abre em seguida.'] },
      { como: 'Passar uma lista de papel', passos: ['Toque no mês, no quadro do ano.', 'Toque em "Passar uma lista" e confira o dia e o serviço.', 'Digite cada nome e toque na pessoa, ou aperte Enter.'] },
      { como: 'Anexar a folha assinada', passos: ['Toque no mês, no quadro do ano.', 'Toque em "Anexar foto ou PDF".'] },
      { como: 'Mudar ou tirar um atendimento', passos: ['Toque nele, na lista do dia ou na ficha da pessoa.', 'Mude e guarde, ou toque em "Tirar este atendimento".'] },
    ],
  },
  '/calendar': {
    nome: 'Calendário', paraQue: 'Mostra em cada dia o que foi feito, o que está marcado e os pedidos que chegaram.',
    tarefas: [
      { como: 'Ver um dia', passos: ['Toque no dia. O dia de hoje tem uma luz em volta.', 'A lista do dia aparece ao lado. No celular, logo abaixo.', 'Toque em um atendimento para ver os detalhes ou abrir a ficha.'] },
      { como: 'Trocar o número dos dias', passos: ['Toque em "Feitos", "Em execução", "Marcados" ou "Pedidos novos".', 'Cada dia passa a mostrar a quantidade do que você escolheu.'] },
      { como: 'Marcar um atendimento', passos: ['Toque no dia de hoje ou em um dia que ainda vai chegar.', 'Toque em "Marcar um atendimento neste dia".', 'Escolha o produtor e confirme.'] },
      { como: 'Mudar ou tirar uma data', passos: ['Toque no atendimento marcado.', 'Escolha o novo dia ou toque em "Tirar a data".'] },
    ],
    dica: 'No Painel, os próximos com data marcada aparecem primeiro. No celular do operador a ordem não muda.',
  },
  '/audit': {
    nome: 'Auditoria', paraQue: 'Mostra quem criou, mudou ou excluiu cada registro, e quando.',
    tarefas: [
      { como: 'Descobrir quem mudou algo', passos: ['Escreva o nome do produtor ou da pessoa da equipe. A busca olha todo o histórico.', 'Toque na mudança para ver como era e como ficou.', 'Toque em Ver a história toda para voltar passo a passo.'] },
      { como: 'Ver um dia, uma semana ou um mês', passos: ['Escolha Dias, Semanas ou Meses.', 'Use as setas para voltar no tempo.', 'Toque em uma coluna para ver só aquele período.'] },
      { como: 'Ver só valores, exclusões ou senhas', passos: ['Toque em um dos quadros do alto.', 'Toque em Relatório para baixar o que está na tela.'] },
    ],
    dica: 'Aqui é só consulta. Nada pode ser mudado por esta tela.',
  },
  '/settings': {
    nome: 'Configurações', paraQue: 'São os seus dados, a sua senha e a instalação do Siscampo no celular.',
    tarefas: [
      { como: 'Mudar o nome ou a foto', passos: ['Toque em "Editar dados".', 'A foto é guardada na hora. O nome, só depois de tocar em "Salvar".'] },
      { como: 'Trocar a senha', passos: ['Toque em "Trocar senha" e escreva a nova senha duas vezes.', 'Use pelo menos 6 caracteres e não repasse a ninguém.'] },
      { como: 'Colocar o Siscampo na tela do celular', passos: ['Toque em "Siscampo no celular" e em "Colocar na tela inicial".', 'Se o botão não aparecer, siga os passos do seu aparelho, na mesma janela.'] },
    ],
    dica: 'O e-mail e a função só podem ser mudados pela equipe interna.',
  },
  '/field-services': {
    nome: 'Atendimentos por operador', paraQue: 'Mostra os atendimentos prontos para ir a campo, a fila de cada operador e os que estão sem ninguém para atender.',
    tarefas: [
      { como: 'Ver a fila de alguém', passos: ['Toque no nome do operador.', 'Aparecem os pagos, os próximos e os que estão em execução, na ordem.', 'Toque em um atendimento para ver os detalhes. Se ele tiver localização, aparece "Ver no mapa".'] },
      { como: 'Passar atendimentos para um operador', passos: ['Toque em "Escolher operador", no aviso do alto, ou em "Passar para outro", na fila de um desativado.', 'Marque um por um ou o assentamento inteiro.', 'Escolha quem vai e confirme. Dá para desfazer logo depois.'] },
      { como: 'Mandar a lista para o operador', passos: ['Abra a fila dele e toque em "Mandar a lista".', 'Confira o texto e toque em Enviar ou Copiar.'] },
    ],
    dica: 'Só aparece para escolher quem faz aquele serviço. O Assistente de Campo consulta as filas, mas não passa atendimentos.',
  },
  '/import': {
    nome: 'Importar planilha', paraQue: 'Cadastra vários atendimentos de uma vez a partir do Excel. Nada entra antes de você conferir.',
    tarefas: [
      { como: 'Importar', passos: ['Toque em "Baixar o modelo" e preencha sem mudar os títulos das colunas.', 'Toque em "Escolher arquivo".', 'Responda o que aparecer em "O que precisa de você".', 'Confira quantos entram e toque em "Importar".'] },
      { como: 'Resolver uma dúvida', passos: ['Toque na resposta certa ou escolha da lista. Ela vale para todas as linhas com o mesmo problema.', 'Para mudar, toque na resposta de novo.', 'O que ficar sem resposta e estiver em "não entram sem corrigir" fica de fora.'] },
      { como: 'Entender os repetidos', passos: ['Mesmo produtor, mesmo serviço e mesma data contam como repetido.', 'Eles ficam de fora sozinhos.', 'Se foram dois serviços de verdade, toque em "Entrar mesmo assim".'] },
      { como: 'Aproveitar as linhas que ficaram de fora', passos: ['Depois de importar, toque em "Baixar as de fora".', 'Arrume no Excel. O motivo está na última coluna.', 'Envie esse arquivo.'] },
    ],
    dica: 'Produtor que ainda não está no cadastro precisa de CPF para ser criado.',
  },
  '/caderno': {
    nome: 'Caderno da associação', paraQue: 'Aqui a associação anota os atendimentos e cadastra os produtores que ela atende.',
    tarefas: [
      { como: 'Cadastrar um atendimento', passos: ['Toque em "Cadastrar atendimento".', 'Procure o produtor por nome ou CPF. Se não estiver, cadastre na hora.', 'Escolha o serviço, a máquina e a situação.', 'Toque em "Salvar".'] },
      { como: 'Mudar a situação', passos: ['Toque no atendimento.', 'Toque em "Editar".', 'Marque "Em execução" ou "Finalizado" e salve. Ao finalizar, informe data, horas, área e combustível.'] },
      { como: 'Cadastrar um produtor', passos: ['Toque em "Produtores" e depois em "Cadastrar produtor".', 'Preencha nome, CPF e onde mora.', 'Se estiver na propriedade, marque o local.'] },
    ],
    dica: 'O caderno precisa de internet. A Secretaria de Agricultura vê o que a associação cadastra aqui.',
  },
  '/operator': {
    nome: 'Meus Atendimentos', paraQue: 'Aqui ficam os serviços que você vai fazer.',
    tarefas: [
      { como: 'Começar um serviço', passos: ['Ache o produtor na lista.', 'Ao chegar no local, toque em "Iniciar".'] },
      { como: 'Terminar um serviço', passos: ['Toque em "Finalizar".', 'Preencha o que o aplicativo pedir e confirme.'] },
      { como: 'Levar calcário ou carga', passos: ['No carregamento, toque em "Carregamento" e tire a foto.', 'Na propriedade, toque em "Entrega" e tire a foto.', 'Depois toque em "Finalizar".'] },
      { como: 'Trabalhar sem internet', passos: ['Use o aplicativo do mesmo jeito.', 'O celular guarda tudo e envia quando o sinal voltar.', 'Não saia da conta enquanto aparecer "aguardando sincronização".'] },
    ],
    dica: 'Antes de ir para um lugar sem sinal, abra o aplicativo com internet para carregar a lista.',
  },
  '/login': {
    nome: 'Entrar no Siscampo', paraQue: 'Use o e-mail e a senha que a secretaria cadastrou para você.',
    tarefas: [
      { como: 'Não consigo entrar', passos: ['Confira se o e-mail está certo.', 'Toque em "Mostrar" para conferir a senha.', 'Veja se há internet. O primeiro acesso precisa dela.', 'Se não der certo, peça uma nova senha à equipe interna.'] },
      { como: 'Ainda não tenho cadastro', passos: ['Peça o cadastro à equipe interna da secretaria.'] },
    ],
    dica: 'Quer só ver os números públicos? Toque em "Painel de transparência".',
  },
  '/transparencia': {
    nome: 'Portal da Transparência', paraQue: 'Qualquer pessoa pode ver aqui o que a Secretaria de Agricultura fez pelos produtores.',
    tarefas: [
      { como: 'Ver os números de um ano', passos: ['Escolha o ano no alto da página.'] },
      { como: 'Ver um mês', passos: ['Toque na coluna do mês.', 'Os números aparecem embaixo do gráfico, ao lado dos do ano anterior.'] },
      { como: 'Ver um serviço ou um assentamento', passos: ['Toque em "Abrir" na linha dele.', 'A explicação aparece logo abaixo.'] },
    ],
    dica: 'Aqui só aparecem somas. Nenhum nome, documento ou endereço de produtor é mostrado.',
  },
  '/conecta-confresa': { nome: 'Conecta Confresa', paraQue: 'É a vitrine da agricultura familiar do município.', tarefas: [] },
  '/oficios': { nome: 'Ofícios', paraQue: 'Reúne os ofícios da secretaria, numerados em sequência.', tarefas: [] },
};

/** A ajuda da página aberta. Na Frota, cada aba tem a sua. */
export function ajudaDaPagina(caminho: string, busca = '', assistente = false): AjudaDaPagina | null {
  if (caminho === '/frota') {
    const aba = new URLSearchParams(busca).get('aba');
    return (!assistente && aba && AJUDA[`/frota?aba=${aba}`]) || AJUDA['/frota'];
  }
  if (AJUDA[caminho]) return AJUDA[caminho];
  const dentro = Object.keys(AJUDA).find((k) => k.endsWith('/:id') && caminho.startsWith(k.slice(0, -3)));
  if (dentro) return AJUDA[dentro];
  return AJUDA[`/${caminho.split('/')[1]}`] ?? null;
}

/** Telas que ainda têm a versão antiga: a ajuda explica a nova e avisa quem está na antiga. */
const ANTIGAS: Record<string, [string, string]> = {
  '/dashboard': ['siscampo:painel', 'antigo'], '/services': ['atendimentos-visual', 'lista'], '/dam': ['siscampo:dams', 'antiga'], '/analytics': ['siscampo:analises', 'antiga'], '/calendar': ['siscampo:calendario', 'antigo'], '/operators': ['siscampo:colaboradores', 'antigo'], '/settlements': ['siscampo:assentamentos', 'antigo'], '/audit': ['siscampo:auditoria', 'antiga'], '/demand-types': ['siscampo:servicos', 'antigo'], '/producers': ['siscampo:produtores', 'antigo'], '/deliveries': ['siscampo:entregas', 'antiga'], '/field-services': ['siscampo:filas', 'antiga'], '/patrimony': ['siscampo:patrimonio', 'antigo'], '/sefaz': ['siscampo:sefaz', 'antiga'], '/associacoes': ['siscampo:associacoes', 'antiga'], '/settings': ['siscampo:configuracoes', 'antiga'], '/import': ['siscampo:importar', 'antiga'], '/transparencia': ['siscampo:transparencia', 'antiga'],
};
export function usandoTelaAntiga(caminho: string): boolean {
  const [chave, valor] = ANTIGAS[caminho.startsWith('/associacoes/') ? '/associacoes' : caminho] ?? [];
  try { return !!chave && localStorage.getItem(chave) === valor; } catch { return false; }
}
