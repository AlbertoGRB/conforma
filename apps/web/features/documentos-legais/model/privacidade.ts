import { h3, lista, p, tabela, type DocumentoLegal } from "./tipos";

export const privacidade: DocumentoLegal = {
  slug: "privacidade",
  titulo: "Política de privacidade",
  resumo:
    "Quais dados pessoais o Conforma trata, para quê, por quanto tempo e como a pessoa exerce os direitos dela.",
  secoes: [
    {
      id: "resumo",
      titulo: "Resumo em linguagem simples",
      blocos: [
        lista(
          "Para entrar e usar o Conforma, tratamos o nome, o e-mail e o papel de cada pessoa do escritório. Aqui o Conforma é o controlador.",
          "Os arquivos que o escritório envia, como os XML das notas dos clientes, são tratados só por conta do escritório, que é o controlador. Aqui o Conforma é o operador, e as regras estão no DPA.",
          "Não enviamos XML a terceiros. Os motores de cálculo da Receita rodam em containers do próprio Conforma.",
          "O DANFSe, o PDF da NFS-e, é montado no próprio navegador, com o XML baixado por um link que vale 60 segundos. O Conforma não guarda esse PDF.",
          "Não guardamos o endereço IP no registro de aceite dos documentos.",
          "Não usamos dado pessoal em log, em erro ou em teste.",
          "Os dados do escritório são apagados 30 dias depois do cancelamento, com exportação antes.",
        ),
      ],
    },
    {
      id: "quem-somos",
      titulo: "1. Quem somos e nosso papel",
      blocos: [
        p(
          "[[PREENCHER: razão social | Alberto]], CNPJ [[PREENCHER: CNPJ | Alberto]], com sede em [[PREENCHER: endereço completo | Alberto]].",
        ),
        p(
          "Encarregado pelo tratamento de dados pessoais (LGPD, art. 41): [[PREENCHER: nome e e-mail do encarregado | Alberto]].",
        ),
        tabela(
          "Papel do Conforma em cada tipo de dado",
          ["Dado", "Quem decide", "Papel do Conforma"],
          ["Conta e equipe do escritório (nome, e-mail, papel)", "Conforma", "Controlador"],
          [
            "Notas fiscais enviadas pelo escritório (XML) e contatos dos clientes dele",
            "O escritório",
            "Operador (veja o DPA)",
          ],
        ),
      ],
    },
    {
      id: "dados",
      titulo: "2. Quais dados tratamos, para quê e por quanto tempo",
      blocos: [
        h3("Dados da conta, em que o Conforma é controlador"),
        tabela(
          "Dados da conta",
          ["Dado", "Para quê", "Base legal", "Por quanto tempo"],
          [
            "Nome, e-mail e senha de acesso",
            "Criar a conta, entrar e recuperar a senha",
            "Execução de contrato (LGPD, art. 7º, V)",
            "Enquanto o escritório for cliente; apagados 30 dias depois do cancelamento",
          ],
          [
            "Papel na equipe e convites",
            "Controlar o que cada pessoa pode fazer",
            "Execução de contrato (art. 7º, V)",
            "Igual ao anterior; o convite expira em 7 dias",
          ],
          [
            "Aceite dos documentos: documento, versão, data e pessoa",
            "Provar o aceite",
            "Execução de contrato e exercício regular de direitos (art. 7º, V e VI)",
            "[[PREENCHER: prazo de guarda da prova de aceite | Alberto e advogado]]",
          ],
          [
            "Trilha de auditoria: quem fez o quê em qual registro, só com identificadores",
            "Segurança e prestação de contas",
            "Legítimo interesse (art. 7º, IX)",
            "[[PREENCHER: prazo de guarda da trilha | Alberto]]",
          ],
          [
            "Endereço IP da requisição, usado só para limitar abusos e conferir o anti-robô",
            "Segurança contra uso abusivo e robôs",
            "Legítimo interesse (art. 7º, IX)",
            "[[PREENCHER: tempo em que o limite de requisições guarda o IP | Alberto]]",
          ],
        ),
        h3("Dados dos clientes do escritório, em que o Conforma é operador"),
        p(
          "O escritório cadastra clientes (empresas) e os contatos deles: nome, cargo, telefone, e-mail e canal preferido. Também envia notas fiscais. O XML carrega CNPJ, razão social e endereço de empresas e, às vezes, CPF, nome e endereço de pessoa física. Com eles, o Conforma monta o relatório do cliente em PDF e o texto dos avisos que o escritório decide enviar. Tratamos esses dados só para executar o serviço, seguindo as instruções do escritório. A tabela completa, os prazos e os direitos dos titulares estão no DPA.",
        ),
        h3("Dados que podem ser sensíveis"),
        p(
          "A nota fiscal de um serviço de saúde prestado a uma pessoa física liga o CPF a um atendimento de saúde, e isso pode ser dado sensível (LGPD, art. 11). Por isso tratamos todo XML como potencialmente sensível: o CPF aparece mascarado na tela por padrão, o acesso é restrito ao escritório, e a base legal é responsabilidade do escritório como controlador.",
        ),
      ],
    },
    {
      id: "compartilhamento",
      titulo: "3. Com quem compartilhamos",
      blocos: [
        p(
          "Não vendemos dado pessoal e não enviamos XML a terceiros. Usamos estes fornecedores para operar o serviço:",
        ),
        tabela(
          "Fornecedores",
          ["Fornecedor", "Para quê", "O que recebe"],
          [
            "Supabase",
            "Banco de dados, autenticação e armazenamento privado de arquivos",
            "Dados da conta e arquivos do escritório, com criptografia em repouso e TLS",
          ],
          [
            "Railway",
            "Hospedagem do site, do processamento em segundo plano e dos motores de cálculo da Receita (em rede privada, sem endereço público)",
            "O mesmo conteúdo, só durante o processamento",
          ],
          [
            "Cloudflare Turnstile",
            "Verificação anti-robô ao criar conta e ao pedir nova senha",
            "Dados técnicos do navegador e o IP, conforme a política do fornecedor",
          ],
          [
            "Resend",
            "Confirmação de e-mail, convites e avisos",
            "Nome, e-mail e o texto da mensagem",
          ],
          [
            "[[PREENCHER: fornecedor de cobrança, ainda não definido (a spec 000 cita o Asaas) | Alberto]]",
            "Cobrança da assinatura",
            "[[PREENCHER: dados enviados à cobrança | Alberto]]",
          ],
          [
            "OpenAI",
            "Texto de avisos, recado do relatório do cliente, sugestão de classificação e o assistente de uso, que explica cada tela, sob contrato de retenção de dados e sem uso dos dados para treinar modelos",
            "Dado derivado (código e causa da pendência, campos, NCM e NBS) e, nos avisos, a descrição do produto da NF-e e da NFC-e, com marcadores no lugar dos nomes conhecidos. A descrição do serviço da NFS-e não é enviada. Nenhum XML, CPF, telefone ou e-mail. A descrição é texto livre e pode citar uma pessoa. No assistente de uso do botão Ajuda, vão o manual da tela, a pergunta digitada e um resumo do que a tela mostra (contagens, resultado da nota e texto das pendências), com nomes conhecidos e números trocados por marcadores e sem CNPJ, CPF, chave de acesso, telefone ou e-mail. Um nome que a pessoa digitar na pergunta e o Conforma não conhecer vai como foi escrito",
          ],
          [
            "[[PREENCHER: provedor de WhatsApp, ainda não definido (a spec 000 prevê a Evolution API) | Alberto]]",
            "Envio de avisos do escritório aos clientes dele",
            "Telefone do contato e o texto do aviso, que o escritório revisa antes de enviar. O Conforma recusa texto com CPF, CNPJ ou chave de acesso",
          ],
        ),
        p(
          "Também podemos compartilhar dados quando a lei ou uma ordem de autoridade exigir, na medida do que for exigido.",
        ),
      ],
    },
    {
      id: "transferencia",
      titulo: "4. Transferência internacional",
      blocos: [
        p(
          "Os servidores do Supabase, do Railway e da OpenAI ficam em [[PREENCHER: país e região de cada projeto e a região de processamento do contrato com a OpenAI | Alberto]]. Se algum dado for tratado fora do Brasil, a transferência segue a LGPD (art. 33) e as regras da ANPD (Resolução CD/ANPD nº 19/2024), com cláusulas-padrão. [[PREENCHER: mecanismo adotado para cada fornecedor | Alberto e advogado]]",
        ),
      ],
    },
    {
      id: "cookies",
      titulo: "5. Cookies",
      blocos: [
        p(
          "O Conforma usa o cookie de sessão, que é necessário para você continuar logado. Ele é definido pelo servidor, é HTTP-only e só trafega em conexão segura. Não usamos cookie de publicidade nem de rastreamento. [[PREENCHER: confirmar se o Turnstile grava cookie próprio e, se gravar, listar | Alberto]]",
        ),
      ],
    },
    {
      id: "seguranca",
      titulo: "6. Segurança",
      blocos: [
        lista(
          "Criptografia em repouso e em trânsito (TLS).",
          "Cada escritório só enxerga os próprios dados: o isolamento é feito no banco de dados, em toda tabela.",
          "Sessão em cookie HTTP-only; o navegador não tem acesso direto ao banco.",
          "Limite de requisições, verificação de origem e cabeçalhos de segurança em toda rota.",
          "Os motores de cálculo ficam em rede privada.",
          "Log sem CPF, e-mail, telefone, nome, XML, senha ou token.",
          "Trilha de auditoria só de inclusão, com identificadores e nomes de campo, sem o valor dos dados pessoais.",
          "Quem mostra o CPF completo ou baixa o XML de uma nota fica registrado na trilha.",
        ),
        p(
          "Em caso de incidente que possa causar dano relevante, avisamos a ANPD e as pessoas afetadas, nos termos da lei. No tratamento como operador, avisamos o escritório primeiro, conforme o DPA.",
        ),
      ],
    },
    {
      id: "direitos",
      titulo: "7. Seus direitos",
      blocos: [
        p(
          "Pela LGPD (art. 18), você pode pedir: confirmação de que tratamos seus dados; acesso; correção; anonimização, bloqueio ou eliminação do que for desnecessário; portabilidade; informação sobre com quem compartilhamos; informação sobre a possibilidade de não consentir; e revogação do consentimento, quando ele for a base. Você também pode reclamar à ANPD.",
        ),
        p(
          "Peça pelo e-mail do encarregado: [[PREENCHER: e-mail do encarregado | Alberto]]. [[PREENCHER: prazo de resposta que o Conforma assume | Alberto]]",
        ),
        p(
          "Se o dado for de um cliente do escritório, o controlador é o escritório. Nesse caso, encaminhamos o seu pedido ao escritório, que responde por ele.",
        ),
      ],
    },
    {
      id: "retencao",
      titulo: "8. Cancelamento e apagamento",
      blocos: [
        lista(
          "Antes do cancelamento definitivo, o dono pode exportar os dados do escritório.",
          "Os dados do escritório são apagados 30 dias depois do cancelamento.",
          "O contato de um cliente some quando o cliente é excluído.",
          "O XML bruto é apagado depois de 90 dias, prazo que o escritório pode reduzir. Pendências e números agregados ficam, sem CPF.",
          "O relatório do cliente em PDF é apagado 12 meses depois de gerado, e o rascunho não gerado, em 7 dias. Fica só o registro de que o relatório existiu: cliente, competência, data e quem gerou.",
          "O texto de um aviso enviado ao cliente é apagado em 90 dias. Fica o registro do envio, sem o texto.",
        ),
        p(
          "[[PREENCHER: guarda por obrigação legal ou para defesa em processo, se houver, e o prazo | Alberto e advogado]]",
        ),
      ],
    },
    {
      id: "criancas",
      titulo: "9. Crianças e adolescentes",
      blocos: [
        p(
          "O Conforma é uma ferramenta profissional para escritórios contábeis e não se destina a crianças e adolescentes. [[PREENCHER: confirmar o teste de escopo do ECA Digital (Lei 15.211/2025) | Alberto e advogado]]",
        ),
      ],
    },
    {
      id: "mudancas",
      titulo: "10. Mudanças nesta política",
      blocos: [
        p(
          "Cada mudança gera uma nova versão com data. Quando mudar a finalidade, o compartilhamento ou o controlador, avisamos antes, em destaque na tela e por e-mail, e pedimos novo aceite quando a lei ou os Termos exigirem.",
        ),
      ],
    },
    {
      id: "contato",
      titulo: "11. Contato",
      blocos: [
        p(
          "Encarregado: [[PREENCHER: nome e e-mail | Alberto]]. Endereço: [[PREENCHER: endereço para correspondência | Alberto]].",
        ),
      ],
    },
  ],
};
