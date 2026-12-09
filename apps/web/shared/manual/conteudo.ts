import type { EntradaDoManual, IdDaTela, PassoDoTour, TermoDoGlossario } from "./tipos";

export const VISAO_GERAL =
  "O Conforma confere, nota a nota, o CBS e o IBS das notas dos seus clientes com os motores oficiais da Receita Federal. Você cadastra o cliente e entra as notas, por arquivo, por e-mail ou pelo link de envio. O Conforma analisa cada nota e junta os problemas por causa: um ajuste costuma resolver várias notas. Você vê o que pesa no painel e nas pendências, avisa o cliente pelo WhatsApp ou por e-mail e entrega o relatório em PDF.";

export const MANUAL: Record<IdDaTela, EntradaDoManual> = {
  painel: {
    tela: "painel",
    titulo: "Painel",
    paraQueServe:
      "Mostra a saúde da carteira no mês escolhido: quantas notas foram conferidas, quanto está em conformidade, o que está aberto e o que pesa mais. É a primeira tela depois do login.",
    comoUsar: [
      "Escolha o período no alto da tela. Até o dia 20 a tela abre no mês anterior, o do fechamento, e mostra o selo com o link para o mês atual; do dia 21 em diante, abre no mês atual.",
      "Leia os avisos amarelos, se houver: notas que bloqueiam, notas faltando e notas para conferir à mão. Cada um leva à lista certa.",
      "Veja os quatro números do mês: notas conferidas, conformidade, pendências abertas e valor em jogo.",
      "Olhe as causas que mais pesam e os clientes que pedem atenção. Clique no nome para abrir a causa ou o cliente.",
      "Use Importar notas para trazer o mês, Relatórios para gerar o PDF e Buscar (Ctrl K) para achar cliente ou nota.",
    ],
    perguntas: [
      {
        pergunta: "Por que o painel está vazio ou sem clientes?",
        resposta:
          "Sem cliente cadastrado não há o que conferir. Use Adicionar cliente e depois Importar notas. O painel preenche sozinho assim que as primeiras notas forem analisadas.",
      },
      {
        pergunta: "O que significa “notas esperam a conferência”?",
        resposta:
          "São notas já recebidas que ainda não passaram pelos motores da Receita. A tela atualiza sozinha, então basta esperar alguns minutos.",
      },
      {
        pergunta: "Como a conformidade é calculada?",
        resposta:
          "É a parte das notas conferidas que passou sem problema na primeira análise. Corrigir depois não melhora o número. Notas fora da reforma e notas para conferir à mão ficam de fora.",
      },
      {
        pergunta: "O que é “1 ajuste resolve N notas”?",
        resposta:
          "Muitas notas erram pelo mesmo motivo, como um código errado no cadastro do produto. O Conforma junta tudo numa causa só. Corrigir a origem resolve todas as notas daquela causa.",
      },
      {
        pergunta: "Por que o valor em jogo não soma tudo?",
        resposta:
          "Só entra o que tem valor, como diferença de base ou de imposto. Erro de classificação ou de leiaute aparece como não mensurado, porque não dá para dizer quanto custa.",
      },
      {
        pergunta: "Como acho uma nota ou um cliente depressa?",
        resposta:
          "Aperte Ctrl K (ou Cmd K) em qualquer tela. A busca aceita nome, CNPJ, número da nota e chave de acesso.",
      },
    ],
  },

  resumo: {
    tela: "resumo",
    titulo: "Resumo de hoje",
    paraQueServe:
      "Mostra o que mudou para você desde o último dia útil: pendências novas, notas faltando e avisos ao cliente que falharam. É o mesmo resumo que chega por e-mail às 7h30.",
    comoUsar: [
      "Leia o texto de bom dia, se ele já foi escrito. Ele chega junto com o e-mail da manhã.",
      "Clique em cada item da lista: ele leva direto à fila certa, já filtrada.",
      "Para mudar como recebe o resumo, use Escolher como receber.",
    ],
    perguntas: [
      {
        pergunta: "Por que a tela diz que está tudo em dia?",
        resposta:
          "Porque não há pendência nova, nota faltando nem aviso com falha para você. Nesses dias o e-mail também não sai.",
      },
      {
        pergunta: "Por que não vejo o texto de bom dia?",
        resposta:
          "O texto é escrito uma vez por dia, junto com o envio das 7h30 nos dias úteis. A lista abaixo é montada na hora e está sempre atualizada.",
      },
      {
        pergunta: "Abrir esta tela gasta o teto de textos da IA?",
        resposta:
          "Não. Abrir a tela só lê o que já existe. A IA só escreve o texto no envio da manhã, e a lista é montada pelo Conforma, com os números e os links.",
      },
      {
        pergunta: "Por que meu colega vê uma lista diferente da minha?",
        resposta:
          "O resumo mostra as suas pendências e as dos clientes que são seus. O dono do escritório vê o escritório inteiro e também os avisos da conta, como a quarentena e o plano.",
      },
      {
        pergunta: "Quando o resumo não sai?",
        resposta:
          "Aos sábados, domingos e feriados nacionais, e quando não há novidade para você. Uma conta suspensa ou cancelada também não recebe.",
      },
    ],
  },

  "configuracoes-resumo": {
    tela: "configuracoes-resumo",
    titulo: "Resumo",
    paraQueServe:
      "Cada pessoa escolhe como recebe o resumo da manhã: por e-mail, por WhatsApp no próprio número ou nos dois.",
    comoUsar: [
      "Deixe marcado Receber o resumo por e-mail, ou desmarque para parar de receber.",
      "Clique em Salvar para guardar a escolha do e-mail.",
      "Para receber também pelo WhatsApp, digite o seu número com DDD e clique em Enviar código. Digite o código de 6 dígitos que chegou nesse número e clique em Confirmar número. O WhatsApp do escritório precisa estar conectado.",
    ],
    perguntas: [
      {
        pergunta: "Posso receber o resumo no WhatsApp de outra pessoa?",
        resposta:
          "Não. O WhatsApp só liga depois que você digita o código que chegou no número. Quem não tem o aparelho em mãos não consegue ligar, então um número digitado errado nunca recebe o resumo.",
      },
      {
        pergunta: "O WhatsApp não chegou. O que olhar?",
        resposta:
          "O número de avisos do escritório precisa estar conectado, em Configurações, na aba Conexões. Se mudar o número aqui, é preciso aceitar de novo.",
      },
      {
        pergunta: "Como paro de receber o e-mail sem entrar no Conforma?",
        resposta:
          "Todo e-mail do resumo tem, no fim, o link para parar de receber. Ele vale uma vez e pede um clique de confirmação.",
      },
      {
        pergunta: "Desliguei o e-mail e quero voltar. Como faço?",
        resposta: "Marque de novo Receber o resumo por e-mail aqui e clique em Salvar.",
      },
    ],
  },

  clientes: {
    tela: "clientes",
    titulo: "Clientes",
    paraQueServe:
      "Lista as empresas que o escritório atende e mostra como cada uma está no mês: notas conferidas, conformidade, pendências e responsável.",
    comoUsar: [
      "Escolha o período e, se quiser, filtre por enquadramento, responsável ou situação do cadastro. Até o dia 20 a tela abre no mês anterior, o do fechamento, e mostra o selo com o link para o mês atual; do dia 21 em diante, abre no mês atual.",
      "Use os botões de situação no mês para ver só os clientes com bloqueio, com pendência, para conferir à mão, conformes ou sem notas.",
      "Procure por nome ou CNPJ no campo Buscar.",
      "Clique no nome do cliente para abrir o detalhe.",
      "Para um cliente novo, use Adicionar cliente.",
    ],
    perguntas: [
      {
        pergunta: "Por que esse cliente aparece sem dados?",
        resposta:
          "“Sem dados deste mês” quer dizer que ainda não há resultado de análise para o mês escolhido. Isso não significa que o cliente está em dia. Importe as notas do mês ou espere a conferência terminar.",
      },
      {
        pergunta: "Qual a diferença entre “Sem dados” e “Sem notas no mês”?",
        resposta:
          "“Sem notas no mês” é o cliente que não tem nenhuma nota recebida ou conferida no período. “Sem dados” é quando o Conforma ainda não tem o resultado do mês para ele.",
      },
      {
        pergunta: "O que significa “Para conferir à mão”?",
        resposta:
          "O Conforma não conseguiu conferir alguma nota sozinho, por exemplo por falta de dado do cliente. A nota não está certa nem errada: precisa de olho humano.",
      },
      {
        pergunta: "Por que não vejo o botão Adicionar cliente?",
        resposta:
          "O cadastro é de dono e analista. Com acesso somente leitura você vê a lista, mas não cadastra. Peça ao dono do escritório para mudar o seu acesso.",
      },
      {
        pergunta: "Aparece só uma parte dos meus clientes. O que houve?",
        resposta:
          "Quando a carteira é grande, a tela avisa “Mostrando os primeiros clientes” e mostra só até o limite. Use a busca e os filtros para chegar ao cliente que precisa.",
      },
    ],
  },

  "cliente-novo": {
    tela: "cliente-novo",
    titulo: "Novo cliente",
    paraQueServe:
      "Cadastra uma empresa na carteira. Ao digitar o CNPJ, o Conforma busca os dados e preenche o resto sozinho.",
    comoUsar: [
      "Digite o CNPJ do cliente. Os dados da empresa vêm preenchidos.",
      "Confira razão social, nome fantasia, UF e município.",
      "Escolha o enquadramento do cliente e, se quiser, o responsável pela conta.",
      "Clique em Cadastrar cliente. Você vai direto para o detalhe dele.",
    ],
    perguntas: [
      {
        pergunta: "A consulta do CNPJ não funcionou. E agora?",
        resposta:
          "Dá para preencher os campos à mão. A tela avisa quando a consulta falha, e o cadastro funciona do mesmo jeito.",
      },
      {
        pergunta: "O que é o enquadramento e qual escolher?",
        resposta:
          "É a forma de tributação do cliente: Lucro Real, Lucro Presumido, Real ou Presumido (a definir), Simples Nacional, Simples Nacional híbrido ou MEI. Se ainda não sabe, deixe “Não informado” e volte depois.",
      },
      {
        pergunta: "O que é o Simples híbrido?",
        resposta:
          "É o Simples que recolhe o IBS e a CBS por fora do DAS, opção que começa em 2027. Por enquanto ele só fica marcado: a análise trata os dois Simples do mesmo jeito.",
      },
      {
        pergunta: "Posso mudar o CNPJ depois de cadastrar?",
        resposta:
          "Não. O CNPJ não muda. Se foi digitado errado, cadastre o cliente certo e exclua o errado, o que só o dono pode fazer.",
      },
      {
        pergunta: "Aparece “o dígito verificador não bate”. O que é?",
        resposta:
          "O CNPJ digitado tem algum número errado. Confira com o documento do cliente e digite de novo.",
      },
    ],
  },

  cliente: {
    tela: "cliente",
    titulo: "Detalhe do cliente",
    paraQueServe:
      "Reúne tudo de um cliente: os números do mês, as pendências, as notas, o cadastro, os contatos e o link para ele enviar notas. Daqui você também avisa o cliente e gera o relatório dele.",
    comoUsar: [
      "Escolha o período no alto e veja a aba Visão geral: quatro números, conformidade mês a mês e os erros que mais se repetem. Até o dia 20 a tela abre no mês anterior, o do fechamento, e mostra o selo com o link para o mês atual; do dia 21 em diante, abre no mês atual.",
      "Abra a aba Pendências para ver as causas abertas deste cliente. Lá você resolve, ignora ou avisa.",
      "Na aba Notas, filtre por resultado, modelo ou número e abra a nota que quiser.",
      "Mantenha o Cadastro e os Contatos em dia. Quem tem “Recebe os avisos” marcado recebe as mensagens do escritório.",
      "Use a aba Link de envio para pedir as notas ao cliente, ou o botão Avisar o cliente quando houver pendência.",
    ],
    perguntas: [
      {
        pergunta: "O que há em cada aba?",
        resposta:
          "Visão geral: números do mês e causas que mais se repetem. Pendências: as causas abertas do cliente. Notas: lista de notas com filtros. Simples: atividade e alíquotas, só para clientes do Simples. Cadastro: dados da empresa e enquadramento. Contatos: quem recebe os avisos. Link de envio: endereço para o cliente mandar notas.",
      },
      {
        pergunta: "Por que não vejo a aba Simples?",
        resposta:
          "Ela só aparece para cliente do Simples Nacional, do Simples híbrido ou com enquadramento não informado. Para Lucro Real, Lucro Presumido e MEI ela não é mostrada.",
      },
      {
        pergunta: "Como peço as notas ao cliente?",
        resposta:
          "Na aba Link de envio, escolha por quantos dias o link vale (5, 10 ou 30) e clique em Criar link. Copie o endereço na hora e mande ao cliente: ele só aparece uma vez. O cliente envia os arquivos sem precisar entrar no Conforma.",
      },
      {
        pergunta: "Por que o Conforma pede a atividade e a alíquota do Simples?",
        resposta:
          "Para conferir o IBS e a CBS de uma nota do Simples, ele precisa saber a atividade do cliente e a alíquota efetiva do mês, que vem do PGDAS-D. Sem isso, o valor da nota fica “para conferir à mão”.",
      },
      {
        pergunta: "Quem pode excluir um cliente?",
        resposta:
          "Só o dono do escritório. A exclusão apaga também os contatos do cliente e não tem volta.",
      },
    ],
  },

  aviso: {
    tela: "aviso",
    titulo: "Avisar o cliente",
    paraQueServe:
      "Junta as pendências abertas de um cliente numa mensagem só e envia ao contato dele por WhatsApp ou e-mail. Você confere e ajusta o texto antes de enviar.",
    comoUsar: [
      "Marque as causas que entram na mensagem. O limite é de 5 por aviso.",
      "Escolha o contato e o canal: WhatsApp ou e-mail.",
      "Clique em Preparar mensagem para ver a prévia.",
      "Leia e edite o texto, se quiser. Não pode ter CPF, CNPJ nem chave de acesso.",
      "Clique em Enviar. Se preferir mandar por conta própria, use Só copiar o texto.",
      "Acompanhe a situação do aviso na tela seguinte.",
    ],
    perguntas: [
      {
        pergunta: "Por que não consigo escolher um contato?",
        resposta:
          "Só aparecem contatos com “Recebe os avisos” marcado. Abra o cadastro do cliente, na aba Contatos, e marque quem deve receber.",
      },
      {
        pergunta: "O que significa “Texto sugerido”, “Texto padrão” e “Texto editado”?",
        resposta:
          "Texto sugerido foi escrito pela IA, texto padrão é o modelo fixo do Conforma, usado quando a IA está desligada ou falha, e texto editado é quando você mexeu na mensagem.",
      },
      {
        pergunta: "O que é o aviso “Já avisado hoje”?",
        resposta:
          "Algumas dessas pendências já foram avisadas a este contato nas últimas 24 horas. Você pode enviar mesmo assim, mas o aviso evita mensagem repetida.",
      },
      {
        pergunta: "O WhatsApp está desconectado. O aviso sai?",
        resposta:
          "Sai por e-mail, se o contato tiver e-mail. Para voltar a enviar pelo WhatsApp, o dono precisa reconectar o número em Configurações, na aba Conexões.",
      },
      {
        pergunta: "O que cada situação do aviso quer dizer?",
        resposta:
          "Pedido recebido e Na fila: o aviso foi aceito e espera a vez de sair, que respeita o horário de envio. Enviada, Entregue e Lida: já saiu. Enviada por e-mail: o WhatsApp falhou e foi por e-mail. Falhou ou Descartada: não saiu, e a tela explica o motivo.",
      },
    ],
  },

  nota: {
    tela: "nota",
    titulo: "Detalhe da nota",
    paraQueServe:
      "Mostra uma nota por inteiro: o resultado da análise, as pendências, o que a nota declarou e o que o motor oficial recalculou, item a item.",
    comoUsar: [
      "Veja o selo de resultado e a pior gravidade no alto.",
      "Leia as pendências: cada uma diz o que está errado, o que isso causa e como corrigir.",
      "Compare, na tabela, o CBS e o IBS declarados com os do motor. A coluna Situação diz se confere ou diverge.",
      "Use Baixar XML para pegar o arquivo da nota e Avisar o cliente para mandar a pendência.",
      "Marque uma pendência como corrigida quando o cliente resolver. Dá para reabrir depois.",
    ],
    perguntas: [
      {
        pergunta: "O que significa Bloqueia?",
        resposta:
          "É a gravidade mais alta: o problema provavelmente faz a nota ser rejeitada. Corrigir é diferença de valor que se ajusta nas próximas notas. Revisar vale conferir, como diferenças pequenas.",
      },
      {
        pergunta: "O que quer dizer “Não apurado”?",
        resposta:
          "O Conforma não conseguiu conferir a nota. Isso não quer dizer que ela esteja certa. A tela lista o que faltou, e nas listas a nota aparece como “Para conferir à mão”.",
      },
      {
        pergunta: "O que é “Simulado”?",
        resposta:
          "Quer dizer que a alíquota de 2027 usada na conta é de referência, não a definitiva. O resultado é uma projeção.",
      },
      {
        pergunta: "Por que a nota diz “Fora da reforma”?",
        resposta:
          "Ela não entra na conferência do IBS e da CBS. Fica de fora da conformidade, mas continua guardada.",
      },
      {
        pergunta: "Por que não consigo baixar o XML?",
        resposta:
          "Pode ser acesso somente leitura, ou o arquivo já foi apagado pelo prazo de guarda do escritório. A nota lida e as pendências continuam mesmo sem o XML.",
      },
      {
        pergunta: "O resultado vale como validação da SEFAZ?",
        resposta:
          "Não. O Conforma recalcula com a Calculadora de Tributos da Receita Federal, mas a análise não substitui a validação da SEFAZ.",
      },
    ],
  },

  pendencias: {
    tela: "pendencias",
    titulo: "Pendências",
    paraQueServe:
      "Lista tudo o que o Conforma achou nas notas, agrupado por causa. Aqui você decide o que resolver, ignorar ou avisar ao cliente.",
    comoUsar: [
      "Comece pela aba Causas abertas. A ordem padrão é pela gravidade.",
      "Filtre por gravidade, tipo de pendência, cliente, período ou só as suas.",
      "Clique numa causa para ver as notas dela e o que está errado, o que isso causa e como corrigir.",
      "Resolva na origem e clique em Marcar como resolvida. Se não se aplica, use Ignorar e diga o motivo.",
      "Use as outras abas: Já resolvidas, Ignoradas, Para conferir à mão e Notas faltando.",
    ],
    perguntas: [
      {
        pergunta: "O que é uma causa?",
        resposta:
          "É um problema que se repete em várias notas do mesmo cliente. Em vez de uma lista enorme de notas, você vê uma causa só e corrige a origem.",
      },
      {
        pergunta: "O que significam Bloqueia, Corrigir e Revisar?",
        resposta:
          "Bloqueia: rejeição provável, resolva primeiro. Corrigir: diferença de valor, corrija nas próximas notas. Revisar: vale conferir, como diferença de um centavo.",
      },
      {
        pergunta: "Qual a diferença entre resolver e ignorar?",
        resposta:
          "Resolver diz que o problema foi corrigido, e o Conforma confere de novo nas próximas notas. Ignorar diz que não precisa corrigir, com motivo registrado, e não melhora a conformidade.",
      },
      {
        pergunta: "Marquei errado. Dá para desfazer?",
        resposta:
          "Sim. Logo depois da ação aparece o botão Desfazer. Depois disso, use a aba Já resolvidas ou Ignoradas e escolha reabrir.",
      },
      {
        pergunta: "O que é “Notas faltando”?",
        resposta:
          "O Conforma percebe buracos na numeração ou um mês sem nenhuma nota. Você pode pedir ao cliente pelo link de envio ou ignorar, dizendo se a nota foi inutilizada, nunca foi emitida ou outro motivo.",
      },
      {
        pergunta: "Existem atalhos de teclado?",
        resposta:
          "Sim. Com o foco numa causa, as setas movem, Enter abre as notas, R resolve, I ignora e A avisa o cliente. Aperte ? para ver a lista toda.",
      },
    ],
  },

  importar: {
    tela: "importar",
    titulo: "Importar notas",
    paraQueServe:
      "Traz as notas do mês para o Conforma. Você manda um ZIP ou vários XMLs, pode misturar clientes e o Conforma separa tudo pelo CNPJ do emitente.",
    comoUsar: [
      "Arraste o ZIP ou os XMLs para a área tracejada, ou clique em Selecionar arquivos.",
      "Espere o envio terminar. A barra mostra o andamento.",
      "Acompanhe a leitura do lote: a tela mostra notas lidas, repetidas ignoradas e arquivos em quarentena.",
      "Se houver arquivos em quarentena, abra a quarentena para liberar ou descartar.",
      "Se o Conforma cadastrou clientes novos pelo CNPJ das notas, confira o cadastro em Clientes.",
    ],
    perguntas: [
      {
        pergunta: "Quais arquivos posso enviar e qual o limite?",
        resposta:
          "NF-e (modelo 55), NFC-e (65) e NFS-e do padrão nacional, em ZIP ou XML. Cada envio aceita até 100 MB e 500 arquivos. Acima disso, envie em partes.",
      },
      {
        pergunta: "E se eu enviar a mesma nota duas vezes?",
        resposta:
          "O Conforma ignora as repetidas e conta quantas foram. Nada fica duplicado na carteira.",
      },
      {
        pergunta: "O que é “notas recebidas como destinatário”?",
        resposta:
          "São notas em que o cliente aparece só como quem recebeu a mercadoria ou o serviço. Ficam guardadas, mas por enquanto não são conferidas.",
      },
      {
        pergunta: "Por quanto tempo o XML fica guardado?",
        resposta:
          "Pelo prazo definido em Conexões, que é de 90 dias se ninguém mudou. Depois o XML é apagado, mas a nota lida e as pendências continuam.",
      },
      {
        pergunta: "Por que não consigo enviar arquivos?",
        resposta:
          "O envio é de dono e analista. Com acesso somente leitura você só acompanha os lotes. Também não envia se a conta estiver suspensa.",
      },
    ],
  },

  relatorios: {
    tela: "relatorios",
    titulo: "Relatórios",
    paraQueServe:
      "Gera o relatório de conformidade de um cliente em PDF, com o nome e a cor do escritório. Você baixa o arquivo e entrega ao cliente.",
    comoUsar: [
      "Escolha o cliente e a competência. Até o dia 20 a competência já vem no mês do fechamento. Use Buscar cliente para achar pelo nome ou CNPJ.",
      "Escolha para quem é o texto (dono da empresa ou fiscal) e quais seções entram. O resumo sempre entra.",
      "Clique em Criar rascunho e confira a prévia.",
      "Revise o recado do escritório, salve e marque que revisou o relatório e o recado.",
      "Clique em Gerar PDF e, quando estiver pronto, em Baixar o PDF.",
    ],
    perguntas: [
      {
        pergunta: "Por que preciso marcar “Revisei o relatório e o recado”?",
        resposta:
          "O relatório sai em nome do escritório. A marca garante que alguém olhou a prévia e o recado antes de gerar o PDF. Se o recado mudou, salve antes de gerar.",
      },
      {
        pergunta: "O que é o recado?",
        resposta:
          "É um texto curto do escritório no relatório. Pode vir sugerido pela IA ou no texto padrão, e você edita. Não pode ter CPF, e-mail nem telefone.",
      },
      {
        pergunta: "Qual a diferença entre “dono da empresa” e “fiscal”?",
        resposta:
          "O texto para o dono da empresa é simples. O texto para o fiscal traz os códigos e a gravidade do catálogo de pendências.",
      },
      {
        pergunta: "O rascunho sumiu. Por quê?",
        resposta:
          "O rascunho vale por 24 horas. Se vencer ou for descartado, crie outro. Se já havia um rascunho do mesmo cliente, competência e linguagem, o Conforma abre o que existe.",
      },
      {
        pergunta: "Quem pode gerar e apagar relatórios?",
        resposta:
          "Gerar é de dono e analista. Um relatório pronto só o dono apaga. Rascunho, dono e analista descartam.",
      },
    ],
  },

  ferramentas: {
    tela: "ferramentas",
    titulo: "Ferramentas",
    paraQueServe:
      "Reúne duas ferramentas avulsas: ver o DANFSe de uma NFS-e a partir do XML e consultar a classificação tributária de um item nas tabelas oficiais da Receita.",
    comoUsar: [
      "Para o DANFSe, escolha o XML da NFS-e. O PDF aparece na tela e você clica em Baixar PDF.",
      "Para a classificação, digite um código (cClassTrib, CST, NCM ou NBS) ou uma palavra da descrição e clique em Buscar.",
      "Numa NBS encontrada, clique em Ver classificações para ver as classificações dela.",
    ],
    perguntas: [
      {
        pergunta: "O XML que escolho vai para o Conforma?",
        resposta:
          "Não. O DANFSe é montado no seu navegador, com o gerador oficial da Receita. O XML não sai do seu computador e não entra na carteira.",
      },
      {
        pergunta: "Por que o CPF não aparece no PDF?",
        resposta:
          "Por padrão o CPF fica escondido. Se a nota tem CPF, marque Mostrar o CPF no PDF. Confira com quem vai receber o arquivo antes de enviar.",
      },
      {
        pergunta: "De onde vêm as classificações da consulta?",
        resposta:
          "Das tabelas do motor da Receita. A linha acima do resultado mostra a versão das tabelas e a data em que foram copiadas para o Conforma.",
      },
      {
        pergunta: "Usar estas ferramentas muda alguma coisa nos meus clientes?",
        resposta:
          "Não. Elas são avulsas: não importam nota, não abrem pendência e não aparecem nos relatórios. Para conferir as notas de um cliente, use Importar notas.",
      },
    ],
  },

  configuracoes: {
    tela: "configuracoes",
    titulo: "Configurações",
    paraQueServe:
      "Reúne o que é do escritório como um todo: os dados dele, a equipe, as conexões de entrada e saída de mensagens e o plano.",
    comoUsar: [
      "Abra a aba Escritório para ajustar nome, cor e logo que aparecem no relatório.",
      "Use Equipe para convidar pessoas e definir o acesso de cada uma.",
      "Em Conexões, configure o e-mail de entrada, o WhatsApp de avisos e a IA.",
      "Em Plano, veja o uso e a cobrança.",
      "Para levar os seus dados, o dono usa Exportar dados do escritório, na aba Escritório.",
    ],
    perguntas: [
      {
        pergunta: "Quem pode mexer nas configurações?",
        resposta:
          "A maior parte é do dono: dados do escritório, equipe, conexões e plano. Quem tem outro acesso vê o que o papel permite, e a tela avisa quando uma opção está travada.",
      },
      {
        pergunta: "Onde mudo a logo do relatório?",
        resposta:
          "Na aba Escritório. Você escolhe a cor da marca e a logo, e vê a prévia ao lado antes de salvar.",
      },
      {
        pergunta: "Onde conecto o WhatsApp?",
        resposta: "Na aba Conexões, em WhatsApp de avisos. Só o dono conecta o número.",
      },
      {
        pergunta: "Onde vejo quanto estou pagando?",
        resposta:
          "Na aba Plano, que mostra o plano atual, o uso de CNPJs e de pessoas, o próximo vencimento e as faturas.",
      },
    ],
  },

  escritorio: {
    tela: "escritorio",
    titulo: "Escritório",
    paraQueServe:
      "Guarda os dados do escritório que aparecem no relatório que o cliente recebe: nome, e-mail de resposta, cor e logo.",
    comoUsar: [
      "Confira a razão social e o nome que vai no relatório.",
      "Informe o e-mail de resposta do relatório.",
      "Escolha a cor da marca e envie a logo.",
      "Olhe a prévia e clique em Salvar.",
      "Mais abaixo, o dono pode pedir a exportação dos dados do escritório e baixar o arquivo.",
    ],
    perguntas: [
      {
        pergunta: "Por que os campos estão travados?",
        resposta: "Só o dono do escritório altera estes dados. Quem tem outro acesso só vê.",
      },
      {
        pergunta: "O que é o “Nome no relatório”?",
        resposta:
          "É o nome que aparece no relatório. Se ficar em branco, o Conforma usa a razão social.",
      },
      {
        pergunta: "Posso mudar o CNPJ do escritório?",
        resposta: "Não. O CNPJ aparece só para consulta e não pode ser editado nesta tela.",
      },
      {
        pergunta: "Para que serve o e-mail de resposta do relatório?",
        resposta:
          "É o endereço para onde o cliente responde quando recebe o relatório do escritório.",
      },
      {
        pergunta: "Como levo os dados do escritório?",
        resposta:
          "Na aba Escritório, em Exportar dados do escritório, o dono pede o arquivo. Ele chega em um ZIP com planilhas (clientes, notas, pendências e avisos), sem CPF, XML nem o texto das mensagens, e fica para baixar por 7 dias. Dá para pedir até 3 por dia, e vale também com a conta em só leitura ou cancelada.",
      },
    ],
  },

  equipe: {
    tela: "equipe",
    titulo: "Equipe",
    paraQueServe:
      "Mostra quem tem acesso ao escritório e deixa o dono convidar pessoas, mudar o acesso de cada uma e remover quem saiu.",
    comoUsar: [
      "Veja a lista de pessoas e o acesso de cada uma.",
      "Para chamar alguém, clique em Convidar pessoa, informe o e-mail e escolha o acesso.",
      "Acompanhe os convites em aberto. Dá para reenviar ou cancelar.",
      "Para mudar o acesso de alguém, escolha outro na lista. Para tirar da equipe, clique em Remover.",
    ],
    perguntas: [
      {
        pergunta: "Qual a diferença entre Dono, Analista e Somente leitura?",
        resposta:
          "Dono faz tudo: escritório, equipe, plano e exclusão de cliente. Analista cadastra e edita clientes e contatos, importa notas, resolve pendências, avisa clientes e gera relatórios. Somente leitura só vê.",
      },
      {
        pergunta: "Por que não vejo o botão Convidar pessoa?",
        resposta: "Convidar, mudar acesso e remover são só do dono do escritório.",
      },
      {
        pergunta: "O convite venceu. E agora?",
        resposta:
          "O convite vale por 7 dias. Na lista de convites, use Reenviar para mandar de novo.",
      },
      {
        pergunta: "A pessoa disse que o convite não funcionou. O que checar?",
        resposta:
          "O convite só funciona para quem entra com o mesmo e-mail em que foi enviado. Confira se o endereço está certo.",
      },
    ],
  },

  plano: {
    tela: "plano",
    titulo: "Plano",
    paraQueServe:
      "Mostra o plano do escritório, o uso de CNPJs e de pessoas, a situação da conta e as faturas. O dono assina, muda de plano ou cancela por aqui.",
    comoUsar: [
      "Veja o plano atual, a situação da conta e quanto do limite você já usa.",
      "Compare os planos na seção Planos e clique em Assinar ou Mudar para.",
      "Pague a fatura que abrir em outra aba, com Pix, boleto ou cartão.",
      "Acompanhe as cobranças em Faturas.",
    ],
    perguntas: [
      {
        pergunta: "Quanto dura o teste grátis?",
        resposta:
          "O escritório novo começa em teste por 14 dias. Se terminar sem assinatura, a conta fica só para leitura.",
      },
      {
        pergunta: "O que acontece se eu atrasar o pagamento?",
        resposta:
          "A conta aparece como “Pagamento em atraso” e continua funcionando por alguns dias, com uma faixa de aviso. Depois fica suspensa: dá para ler, mas não importar nem enviar.",
      },
      {
        pergunta: "Como o preço é calculado?",
        resposta:
          "O preço é por mês e muda com a quantidade de CNPJs monitorados. A tela de cada plano mostra os limites de CNPJs e de pessoas.",
      },
      {
        pergunta: "Por que não consigo mudar para um plano menor?",
        resposta:
          "A troca só é aceita se o uso atual couber nos limites do novo plano. A tela diz quantos CNPJs ou pessoas precisam sair antes.",
      },
      {
        pergunta: "O que acontece se eu cancelar?",
        resposta:
          "A conta fica só para leitura até o fim do período pago, com exportação liberada. Os dados são apagados 90 dias depois, com aviso por e-mail aos 60 e aos 85 dias. Só o dono cancela.",
      },
    ],
  },

  conexoes: {
    tela: "conexoes",
    titulo: "Conexões",
    paraQueServe:
      "Reúne tudo o que liga o Conforma ao mundo de fora: como as notas chegam, para onde vão os arquivos duvidosos, como saem os avisos e se a IA escreve os textos.",
    comoUsar: [
      "Use E-mail de entrada para receber notas por um endereço do escritório.",
      "Use Quarentena para decidir o que fazer com os arquivos que o Conforma não aceitou sozinho.",
      "Use WhatsApp de avisos para conectar o número que envia os avisos.",
      "Use Histórico de envios para ver tudo o que saiu.",
      "Use IA para ligar ou desligar a redação automática dos textos.",
    ],
    perguntas: [
      {
        pergunta: "Qual a ordem para configurar tudo?",
        resposta:
          "Comece pelo e-mail de entrada e, se quiser, conecte o WhatsApp de avisos. A IA é opcional: sem ela, os textos saem no modelo padrão.",
      },
      {
        pergunta: "Quem pode alterar as conexões?",
        resposta:
          "Só o dono do escritório. Os outros acessos veem a tela, mas as opções ficam travadas.",
      },
      {
        pergunta: "O que acontece se o WhatsApp cair?",
        resposta:
          "Os avisos saem por e-mail enquanto o número estiver fora do ar. O dono reconecta lendo um código novo no mesmo número.",
      },
    ],
  },

  "conexoes-email": {
    tela: "conexoes-email",
    titulo: "E-mail de entrada",
    paraQueServe:
      "Dá ao escritório um endereço de e-mail só para notas. Todo XML que chegar nele entra na carteira e é conferido, sem ninguém subir arquivo.",
    comoUsar: [
      "Copie o endereço de entrada.",
      "No sistema emissor do cliente, coloque o endereço no campo de e-mail do contador, ou crie no e-mail do escritório uma regra que encaminhe as mensagens com XML.",
      "Deixe marcado “Receber notas por este endereço”.",
      "Se quiser, escolha por quantos dias o XML fica guardado.",
      "Se quiser, ligue o pedido automático de notas e escolha o dia do mês.",
    ],
    perguntas: [
      {
        pergunta: "Como o Conforma sabe de qual cliente é a nota?",
        resposta:
          "Pelo CNPJ da nota. Só entra XML com assinatura digital válida e de um CNPJ da carteira. O resto vai para a quarentena.",
      },
      {
        pergunta: "O que é o pedido automático de notas?",
        resposta:
          "No dia escolhido, o Conforma manda por e-mail o link de envio aos contatos que recebem avisos, dos clientes que ainda não mandaram as notas do mês anterior. O dia vai até o 28, para valer em todos os meses.",
      },
      {
        pergunta: "Quando devo trocar o endereço?",
        resposta:
          "Se ele vazar ou chegar muito spam. O endereço antigo para de aceitar notas na hora, então avise quem ainda manda para ele.",
      },
      {
        pergunta: "Por quanto tempo o XML fica guardado?",
        resposta:
          "Você escolhe entre 30, 60 e 90 dias. Depois disso o XML é apagado, mas a nota lida e as pendências continuam.",
      },
      {
        pergunta: "Por que não consigo mudar as opções?",
        resposta: "Só o dono do escritório altera esta tela.",
      },
    ],
  },

  "conexoes-whatsapp": {
    tela: "conexoes-whatsapp",
    titulo: "WhatsApp de avisos",
    paraQueServe:
      "Conecta o número que envia os avisos do Conforma aos contatos dos seus clientes, e define o teto diário e o horário de envio.",
    comoUsar: [
      "Use um número separado do WhatsApp de atendimento do escritório, marque a confirmação e clique em Conectar o número.",
      "No celular do número de avisos, abra o WhatsApp, toque em Aparelhos conectados e depois em Conectar aparelho.",
      "Aponte a câmera para o código que aparece na tela. A tela muda sozinha quando o número conecta.",
      "Ajuste o teto de mensagens por dia, o horário de envio e a resposta automática.",
      "Envie uma mensagem de teste para conferir.",
    ],
    perguntas: [
      {
        pergunta: "Por que preciso de um número separado?",
        resposta:
          "Para proteger o WhatsApp do dia a dia do escritório. Este número só envia avisos do Conforma e não recebe atendimento.",
      },
      {
        pergunta: "O código expirou. O que faço?",
        resposta: "Clique em Gerar outro código e leia de novo com o celular do número de avisos.",
      },
      {
        pergunta: "O Conforma envia mensagem em massa?",
        resposta:
          "Não. Ele envia só para contatos cadastrados dos seus clientes, respeita o teto diário (até 150), o horário e um intervalo entre os envios.",
      },
      {
        pergunta: "O que a resposta automática faz?",
        resposta:
          "Quando alguém responde ao aviso, recebe uma mensagem pronta com o canal de atendimento do escritório. Cada pessoa recebe no máximo uma vez a cada 24 horas.",
      },
      {
        pergunta: "O número mostra “Caiu”. E agora?",
        resposta:
          "Os avisos saem por e-mail até reconectar. Clique em Reconectar e leia um código novo no mesmo número. Só o dono faz isso.",
      },
    ],
  },

  "conexoes-ia": {
    tela: "conexoes-ia",
    titulo: "IA",
    paraQueServe:
      "Liga ou desliga a IA que escreve os textos dos avisos, do resumo da manhã e do pedido de notas, e mostra quanto do teto do mês já foi usado.",
    comoUsar: [
      "Marque ou desmarque “Usar a IA para redigir os textos”.",
      "Escolha o tom dos textos: Formal ou Próximo.",
      "Acompanhe o uso no mês e veja quanto falta para o teto.",
      "Leia a lista do que vai e do que não vai para a IA.",
    ],
    perguntas: [
      {
        pergunta: "A IA vê os dados dos meus clientes?",
        resposta:
          "Não os dados pessoais. Ela recebe o código e o título da pendência e marcadores no lugar de nomes e valores. XML, CPF, CNPJ, e-mail, telefone e nomes não vão.",
      },
      {
        pergunta: "A IA pode inventar um número ou um nome?",
        resposta:
          "O Conforma confere o texto antes de usar e recusa o que trouxer número, nome ou marcador fora do combinado. Nesse caso entra o texto padrão. E você revê tudo antes de enviar.",
      },
      {
        pergunta: "O que acontece quando o teto do mês acaba?",
        resposta: "Até o próximo mês, os textos saem no texto padrão. Nada deixa de funcionar.",
      },
      {
        pergunta: "O tom vale com a IA desligada?",
        resposta: "Sim. O tom vale para a IA e também para o texto padrão.",
      },
    ],
  },

  "conexoes-quarentena": {
    tela: "conexoes-quarentena",
    titulo: "Quarentena",
    paraQueServe:
      "Guarda os arquivos que o Conforma não aceitou sozinho, cada um com o motivo. Você libera o que confia e descarta o que não serve.",
    comoUsar: [
      "Filtre por motivo, se quiser.",
      "Leia o motivo e a explicação de cada arquivo, o emitente e por onde chegou.",
      "Clique em Liberar para os arquivos que podem entrar.",
      "Clique em Descartar para os que não servem e confirme.",
    ],
    perguntas: [
      {
        pergunta: "Por que um arquivo vai para a quarentena?",
        resposta:
          "Os motivos são: assinatura inválida ou ausente, CNPJ fora da carteira, CNPJ de outro cliente, arquivo que não é nota, fora do leiaute e arquivo grande. Cada linha traz a explicação.",
      },
      {
        pergunta: "Quando posso liberar?",
        resposta:
          "Para CNPJ fora da carteira, o Conforma cadastra o cliente ao liberar. Para CNPJ de outro cliente, a nota vai para o cliente certo. Os outros motivos só permitem descartar.",
      },
      {
        pergunta: "Posso recuperar um arquivo descartado?",
        resposta:
          "Não. A tela pede confirmação porque ele não volta. Se descartou sem querer, envie o arquivo de novo.",
      },
      {
        pergunta: "Por que a quarentena está vazia?",
        resposta: "Porque todo arquivo que chegou foi lido sem problema. É o melhor cenário.",
      },
      {
        pergunta: "Por que não vejo Liberar e Descartar?",
        resposta:
          "Só dono e analista resolvem a quarentena. Com acesso somente leitura você apenas vê.",
      },
    ],
  },

  "conexoes-historico": {
    tela: "conexoes-historico",
    titulo: "Histórico de envios",
    paraQueServe:
      "Lista tudo o que o Conforma enviou por WhatsApp e por e-mail: avisos, resumos, pedidos de notas e testes, com o destino mascarado e a situação de cada um.",
    comoUsar: [
      "Filtre por canal, situação ou tipo.",
      "Confira a situação de cada envio na coluna da direita.",
      "Use a paginação para ver os mais antigos.",
    ],
    perguntas: [
      {
        pergunta: "Por que o telefone e o e-mail aparecem escondidos?",
        resposta:
          "O destino sai sempre mascarado, para proteger o contato. Você reconhece pelo tipo e pela hora do envio.",
      },
      {
        pergunta: "O que significa cada situação?",
        resposta:
          "Na fila: espera a vez de sair. Enviada, Entregue e Lida: já saiu e chegou. Caiu para e-mail: o WhatsApp falhou e foi por e-mail. Falhou: não saiu. Descartada: o contato deixou de receber avisos antes do envio.",
      },
      {
        pergunta: "Por quanto tempo o histórico fica guardado?",
        resposta: "O texto das mensagens fica guardado por 90 dias.",
      },
      {
        pergunta: "Meu aviso não saiu. Onde vejo o motivo?",
        resposta:
          "Procure o envio aqui pela situação Falhou, ou veja a situação na tela do aviso. Fora do horário de envio, o aviso espera a próxima janela.",
      },
    ],
  },
};

export const GLOSSARIO: TermoDoGlossario[] = [
  {
    termo: "CBS",
    explicacao:
      "Contribuição sobre Bens e Serviços. É o tributo federal da reforma tributária, que substitui PIS e Cofins. O Conforma confere o valor de CBS de cada nota.",
  },
  {
    termo: "IBS",
    explicacao:
      "Imposto sobre Bens e Serviços. É o tributo da reforma dividido entre estados e municípios, que substitui ICMS e ISS. O Conforma confere o valor de IBS de cada nota.",
  },
  {
    termo: "cClassTrib",
    explicacao:
      "Código de classificação tributária de cada item da nota. Define o tratamento do item na reforma, como alíquota reduzida ou isenção. Um código errado é uma das causas mais comuns de pendência.",
  },
  {
    termo: "NCM",
    explicacao:
      "Nomenclatura Comum do Mercosul. É o código de 8 números que classifica o produto. O Conforma mostra no formato 0000.00.00.",
  },
  {
    termo: "NBS",
    explicacao:
      "Nomenclatura Brasileira de Serviços. É o código que classifica o serviço, usado nas notas de serviço.",
  },
  {
    termo: "DAS",
    explicacao:
      "Documento de Arrecadação do Simples Nacional: a guia única em que o Simples Nacional recolhe seus tributos.",
  },
  {
    termo: "PGDAS-D",
    explicacao:
      "Programa que calcula o DAS. Dele vem a alíquota efetiva do Simples, que o Conforma pede na aba Simples do cliente.",
  },
  {
    termo: "Simples Nacional híbrido",
    explicacao:
      "Simples em que o IBS e a CBS são recolhidos por fora do DAS, opção que começa em 2027. Por enquanto o Conforma só marca o cliente como híbrido e analisa como Simples comum.",
  },
  {
    termo: "Enquadramento",
    explicacao:
      "Forma de tributação do cliente: Lucro Real, Lucro Presumido, Real ou Presumido (a definir), Simples Nacional, Simples Nacional híbrido ou MEI. A análise usa o regime que sai dele: Real e Presumido são regime regular, e os dois Simples são Simples.",
  },
  {
    termo: "Regime",
    explicacao:
      "Grupo maior em que a análise trabalha: regular (Lucro Real ou Presumido), Simples ou MEI. O Conforma tira o regime do enquadramento.",
  },
  {
    termo: "Pendência",
    explicacao:
      "Um problema que o Conforma achou numa nota depois de recalcular com os motores da Receita. Cada pendência tem gravidade e diz o que está errado, o que isso causa e como corrigir.",
  },
  {
    termo: "Causa",
    explicacao:
      "Grupo de pendências iguais do mesmo cliente. Corrigir a origem de uma causa resolve todas as notas dela de uma vez.",
  },
  {
    termo: "Bloqueia",
    explicacao: "Gravidade mais alta da pendência: rejeição provável da nota. Resolva primeiro.",
  },
  {
    termo: "Corrigir",
    explicacao: "Gravidade média: a nota tem diferença de valor. Corrija nas próximas notas.",
  },
  {
    termo: "Revisar",
    explicacao: "Gravidade mais leve: vale conferir, como uma diferença de um centavo.",
  },
  {
    termo: "Conformidade",
    explicacao:
      "Parte das notas conferidas que passou sem problema na primeira análise. Corrigir depois não melhora o número. Notas fora da reforma e notas para conferir à mão não entram.",
  },
  {
    termo: "Valor em jogo",
    explicacao:
      "Soma da diferença de valor das pendências abertas. Pendência de classificação ou de leiaute não tem valor e fica como não mensurada.",
  },
  {
    termo: "Simulado",
    explicacao:
      "Marca o que foi calculado com a alíquota de referência de 2027, e não com a definitiva. É uma projeção.",
  },
  {
    termo: "Para conferir à mão",
    explicacao:
      "Nota que o Conforma não conseguiu conferir sozinho. Aparece como “Não apurado” no detalhe da nota. Não quer dizer que a nota esteja certa.",
  },
  {
    termo: "Fora da reforma",
    explicacao: "Nota que não entra na conferência do IBS e da CBS.",
  },
  {
    termo: "Nota faltando",
    explicacao:
      "Número que falta na sequência das notas, ou mês em que não chegou nenhuma nota. Você pode pedir ao cliente ou ignorar, dizendo o motivo.",
  },
  {
    termo: "Competência",
    explicacao: "O mês a que a nota ou o relatório se refere, no formato mês e ano.",
  },
  {
    termo: "Lote",
    explicacao:
      "Um envio de arquivos: ZIP ou XMLs enviados de uma vez, por importação, por e-mail ou pelo link de envio.",
  },
  {
    termo: "Quarentena",
    explicacao:
      "Lugar onde ficam os arquivos que o Conforma não aceitou sozinho, cada um com o motivo. Você libera ou descarta.",
  },
  {
    termo: "Link de envio",
    explicacao:
      "Endereço que o cliente usa para mandar as notas do mês sem entrar no Conforma. Só aceita arquivo, não mostra nota nenhuma e vence. Você escolhe 5, 10 ou 30 dias e pode revogar a qualquer hora.",
  },
  {
    termo: "E-mail de entrada",
    explicacao:
      "Endereço do escritório que recebe notas por e-mail. Todo XML assinado de um CNPJ da carteira que chegar nele entra e é conferido.",
  },
  {
    termo: "DANFSe",
    explicacao:
      "Documento auxiliar da nota de serviço. O Conforma gera o PDF a partir do XML, se ele ainda estiver guardado.",
  },
  {
    termo: "Chave de acesso",
    explicacao:
      "Número de 44 dígitos que identifica a nota fiscal. A busca aceita a chave, mas o texto dos avisos não pode conter chave.",
  },
];

export const PASSOS_DO_TOUR: PassoDoTour[] = [
  {
    titulo: "Ajuste os dados do escritório",
    texto: "Confira o nome, a cor e a logo. Eles aparecem no relatório que o seu cliente recebe.",
    href: "/configuracoes/escritorio",
  },
  {
    titulo: "Cadastre um cliente",
    texto:
      "Digite o CNPJ e o Conforma preenche o resto. Escolha o enquadramento para a análise usar a regra certa.",
    href: "/clientes/novo",
  },
  {
    titulo: "Importe as notas do mês",
    texto:
      "Arraste o ZIP ou os XMLs. Pode misturar clientes: o Conforma separa as notas pelo CNPJ do emitente.",
    href: "/importar",
  },
  {
    titulo: "Veja o painel",
    texto:
      "Depois da conferência, o painel mostra a conformidade do mês, o valor em jogo e os clientes que pedem atenção.",
    href: "/painel",
  },
  {
    titulo: "Trate as pendências",
    texto:
      "Cada causa junta várias notas. Corrija a origem, marque como resolvida ou ignore com o motivo.",
    href: "/pendencias",
  },
  {
    titulo: "Avise o cliente e gere o relatório",
    texto:
      "Na tela do cliente, use Avisar o cliente para mandar as pendências e Relatório do cliente para entregar o PDF.",
    href: "/relatorios",
  },
];
