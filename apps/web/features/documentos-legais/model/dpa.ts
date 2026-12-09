import { lista, p, tabela, type DocumentoLegal } from "./tipos";

export const dpa: DocumentoLegal = {
  slug: "dpa",
  titulo: "Acordo de tratamento de dados (DPA)",
  resumo:
    "O contrato em que o Conforma, como operador, trata os dados dos clientes do escritório só por instrução do escritório, que é o controlador.",
  secoes: [
    {
      id: "partes",
      titulo: "1. Partes e objeto",
      blocos: [
        p(
          "Este acordo é firmado entre o escritório contábil que criou a conta (o controlador) e [[PREENCHER: razão social | Alberto]], CNPJ [[PREENCHER: CNPJ | Alberto]] (o operador, chamado aqui de Conforma). Ele faz parte dos Termos de uso e vale enquanto o Conforma tratar dados pessoais por conta do escritório.",
        ),
        p(
          "O objeto é o tratamento dos dados pessoais contidos nas notas fiscais e no cadastro de clientes que o escritório envia ao Conforma, para conferir a CBS e o IBS com os motores da Receita e mostrar o resultado ao escritório (LGPD, art. 39).",
        ),
        p(
          "Os dados da conta das pessoas da equipe do escritório (nome, e-mail, papel) são tratados pelo Conforma como controlador e seguem a Política de privacidade, não este acordo.",
        ),
      ],
    },
    {
      id: "dados",
      titulo: "2. Dados e titulares",
      blocos: [
        tabela(
          "Dados tratados por conta do escritório",
          ["Dado", "Titulares", "Observação"],
          [
            "CNPJ, razão social e endereço de empresas, nas notas e no cadastro de clientes",
            "Empresas; sócios de MEI e de empresário individual",
            "Em geral não são dados pessoais, exceto razão social de MEI e de empresário individual",
          ],
          [
            "CPF, nome e endereço de pessoa física tomadora ou consumidora, nos XML",
            "Consumidores e tomadores de serviço do cliente do escritório",
            "Aparecem só em parte das notas. O CPF fica mascarado na tela por padrão",
          ],
          [
            "Nome, cargo, telefone, e-mail e canal preferido dos contatos do cliente",
            "Pessoas de contato dos clientes do escritório",
            "Usados para os avisos que o escritório decidir enviar",
          ],
          [
            "Nome original dos arquivos que não passaram na conferência (quarentena)",
            "Qualquer pessoa que o escritório ou o cliente dele citar no nome do arquivo",
            "Guardado como veio, para o escritório reconhecer o arquivo. Pode trazer nome de paciente. Fica só no banco, isolado por escritório, e é apagado junto com a quarentena",
          ],
          [
            "Relatório do cliente em PDF, com a razão social e o CNPJ do cliente, os números das notas com pendência e o recado do escritório",
            "Empresas clientes do escritório; sócios de MEI e de empresário individual",
            "Não traz CPF nem descrição de item. Fica no armazenamento privado por 12 meses, com download por URL assinada",
          ],
        ),
        p(
          "Uma NFS-e de serviço de saúde prestado a pessoa física liga o CPF a um atendimento de saúde, o que pode tornar o dado sensível (LGPD, art. 11). O mesmo vale para o nome do arquivo quando ele traz o nome do paciente. O Conforma trata todo XML e todo nome de arquivo da quarentena como potencialmente sensíveis. A base legal do art. 11 é do escritório, como controlador. [[PREENCHER: confirmar com o advogado a base do art. 11 que o escritório usa para dado de saúde nas notas | Alberto e advogado]]",
        ),
      ],
    },
    {
      id: "instrucoes",
      titulo: "3. Instruções e finalidade",
      blocos: [
        p(
          "O Conforma trata os dados só para prestar o serviço contratado e segundo as instruções documentadas do escritório, que são: os Termos, este acordo e o que o escritório faz na ferramenta (importar, cadastrar, excluir, exportar). Não usa os dados para outra finalidade, não os vende e não os usa para treinar modelos de IA.",
        ),
        p(
          "Se uma instrução violar a lei, o Conforma avisa o escritório e pode deixar de cumpri-la.",
        ),
      ],
    },
    {
      id: "operador",
      titulo: "4. O que o Conforma garante",
      blocos: [
        lista(
          "Confidencialidade: só acessam os dados as pessoas que precisam deles para operar o serviço, sob dever de sigilo.",
          "Isolamento: cada escritório só acessa os próprios dados; o banco recusa o resto.",
          "Nenhum XML sai para terceiros. Os motores da Receita rodam em containers do próprio Conforma, em rede privada.",
          "Nenhum dado pessoal em log, em mensagem de erro ou em fixture de teste.",
          "Trilha de quem mostrou o CPF completo ou baixou o XML de cada nota.",
          "O DANFSe é montado no navegador de quem abre a nota, com o XML baixado por URL assinada de 60 segundos. O Conforma não guarda esse PDF.",
          "Ajuda ao escritório para atender pedidos dos titulares e para cumprir a LGPD, dentro do que o serviço permite.",
        ),
      ],
    },
    {
      id: "controlador",
      titulo: "5. O que o escritório garante",
      blocos: [
        lista(
          "Tem base legal para tratar os dados dos clientes dele e para enviá-los ao Conforma, inclusive a base do art. 11 quando houver dado sensível.",
          "Informa os titulares como a lei exige e responde a eles, como controlador.",
          "Envia só os dados necessários e mantém a lista de pessoas com acesso em dia, removendo quem sai da equipe.",
          "Evita, sempre que puder, nome de paciente ou de outra pessoa física no nome dos arquivos que envia.",
          "Escolhe, quando quiser, um prazo menor de guarda do XML e desliga a IA se não quiser esse recurso.",
        ),
      ],
    },
    {
      id: "suboperadores",
      titulo: "6. Suboperadores",
      blocos: [
        p(
          "O escritório autoriza o Conforma a usar os suboperadores abaixo. Avisaremos antes de incluir ou trocar um deles; o escritório pode se opor e, se não houver solução, encerrar o contrato. [[PREENCHER: antecedência do aviso e forma de aviso | Alberto]]",
        ),
        tabela(
          "Suboperadores",
          ["Suboperador", "Função", "Dados"],
          [
            "Supabase",
            "Banco de dados, autenticação e armazenamento privado",
            "Todos os dados da tabela do item 2",
          ],
          [
            "Railway",
            "Hospedagem do site, do worker e dos motores da Receita em rede privada",
            "Os mesmos, durante o processamento",
          ],
          [
            "Resend",
            "Convites e avisos por e-mail",
            "Nome e e-mail do destinatário e o texto da mensagem",
          ],
          [
            "[[PREENCHER: provedor de WhatsApp, se for adotado | Alberto]]",
            "Avisos do escritório a seus clientes",
            "Telefone do contato e o texto do aviso, que o escritório revisa antes de enviar. O Conforma recusa texto com CPF, CNPJ ou chave de acesso",
          ],
          [
            "OpenAI",
            "Redação de avisos, do recado do relatório do cliente, sugestão de classificação e o assistente de uso, que explica cada tela, sob contrato de retenção de dados e sem uso dos dados para treinar modelos. O escritório pode desligar a IA",
            "Dado derivado (código e causa da pendência, campos, NCM e NBS) e, nos avisos, a descrição do produto da NF-e e da NFC-e, com marcadores no lugar dos nomes conhecidos. A descrição do serviço da NFS-e não é enviada. Nunca XML, CPF, telefone ou e-mail. A descrição é texto livre e pode citar uma pessoa, inclusive paciente. No assistente de uso do botão Ajuda, vão o manual da tela, a pergunta digitada e um resumo do que a tela mostra (contagens, resultado da nota e texto das pendências), com nomes conhecidos e números trocados por marcadores e sem CNPJ, CPF, chave de acesso, telefone ou e-mail. Um nome que a pessoa digitar na pergunta e o Conforma não conhecer vai como foi escrito",
          ],
        ),
      ],
    },
    {
      id: "transferencia",
      titulo: "7. Transferência internacional",
      blocos: [
        p(
          "Local dos servidores: [[PREENCHER: país e região do Supabase e do Railway, que a spec não define, e a região de processamento do contrato com a OpenAI | Alberto]]. Havendo tratamento fora do Brasil, a transferência segue a LGPD (art. 33) e a Resolução CD/ANPD nº 19/2024, com as cláusulas-padrão. [[PREENCHER: instrumento adotado | Alberto e advogado]]",
        ),
      ],
    },
    {
      id: "seguranca",
      titulo: "8. Medidas de segurança",
      blocos: [
        lista(
          "Criptografia em repouso (Supabase) e TLS em trânsito.",
          "Armazenamento privado para os arquivos, com acesso por URL assinada.",
          "Isolamento por escritório no banco em toda tabela, com teste automático de que um escritório não lê, não cria, não altera e não apaga dado de outro.",
          "Sessão em cookie HTTP-only; limite de requisições, verificação de origem e cabeçalhos de segurança.",
          "Chave de serviço do banco restrita ao servidor e ao worker.",
          "Trilha de auditoria só de inclusão, sem valor de dado pessoal.",
        ),
      ],
    },
    {
      id: "incidente",
      titulo: "9. Incidente de segurança",
      blocos: [
        p(
          "O Conforma avisa o escritório sem demora ao confirmar um incidente que envolva os dados do escritório, com o que for conhecido: natureza do incidente, dados e titulares afetados e medidas tomadas. O escritório, como controlador, decide sobre o aviso à ANPD e aos titulares (Resolução CD/ANPD nº 15/2024); o Conforma ajuda no que precisar. [[PREENCHER: prazo máximo em horas para o aviso ao escritório | Alberto e advogado]]",
        ),
      ],
    },
    {
      id: "titulares",
      titulo: "10. Pedidos dos titulares",
      blocos: [
        p(
          "Se um titular pedir ao Conforma algo sobre dados que o escritório controla, o Conforma encaminha o pedido ao escritório e não responde por conta própria, salvo exigência legal. O escritório usa a ferramenta para corrigir, excluir ou exportar o que for pedido.",
        ),
      ],
    },
    {
      id: "retencao",
      titulo: "11. Guarda, devolução e eliminação",
      blocos: [
        lista(
          "O XML bruto é apagado depois de 90 dias. O escritório pode escolher um prazo menor. Pendências e números agregados ficam, sem CPF.",
          "Os arquivos da quarentena, com o nome original, são apagados no mesmo prazo do XML.",
          "O relatório do cliente em PDF é apagado 12 meses depois de gerado, e o rascunho não gerado, em 7 dias. Fica só o registro de controle: cliente, competência, data e quem gerou.",
          "O texto dos avisos aos clientes é apagado em 90 dias. Fica o registro do envio, sem o texto.",
          "Os contatos de um cliente somem quando o cliente é excluído.",
          "Com o cancelamento, o escritório pode exportar os dados antes do apagamento.",
          "Os dados do escritório são apagados 30 dias depois do cancelamento.",
        ),
        p(
          "A exportação sai em um arquivo ZIP com planilhas CSV de clientes, notas, pendências e avisos, que só o dono do escritório pede. O arquivo não traz CPF, XML nem o texto das mensagens e fica disponível para baixar por 7 dias.",
        ),
        p("[[PREENCHER: prazo das cópias de segurança | Alberto]]"),
      ],
    },
    {
      id: "auditoria",
      titulo: "12. Auditoria e prova",
      blocos: [
        p(
          "O Conforma fornece ao escritório, a pedido, as informações necessárias para mostrar o cumprimento deste acordo. [[PREENCHER: regra de auditoria presencial, frequência e quem paga | Alberto e advogado]]",
        ),
      ],
    },
    {
      id: "responsabilidade",
      titulo: "13. Responsabilidade",
      blocos: [
        p(
          "Cada parte responde pelos danos que causar em violação da LGPD e deste acordo, nos limites da lei (art. 42). [[PREENCHER: limite de responsabilidade, se houver, em destaque | Alberto e advogado]]",
        ),
      ],
    },
    {
      id: "vigencia",
      titulo: "14. Vigência, aceite e foro",
      blocos: [
        p(
          "O acordo vale desde o aceite, registrado com versão, data e pessoa, e termina quando o Conforma eliminar os dados conforme o item 11. O endereço IP não é guardado no aceite. Foro: [[PREENCHER: comarca do foro | Alberto e advogado]].",
        ),
      ],
    },
  ],
};
