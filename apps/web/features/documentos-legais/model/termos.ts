import { lista, p, type DocumentoLegal } from "./tipos";

export const termos: DocumentoLegal = {
  slug: "termos",
  titulo: "Termos de uso",
  resumo:
    "As regras para o escritório contábil usar o Conforma: o que o serviço faz, o que ele não faz e como cancelar.",
  secoes: [
    {
      id: "resumo",
      titulo: "Resumo antes de aceitar",
      blocos: [
        lista(
          "O que é: o Conforma confere a CBS e o IBS das notas fiscais dos clientes do escritório com os motores de cálculo da Receita Federal e mostra o que está errado e como corrigir.",
          "Quem usa: escritórios contábeis e as pessoas da equipe deles. O cliente do escritório não entra no sistema.",
          "Preço e teste grátis: [[PREENCHER: planos, preços, período de teste e forma de cobrança | Alberto]].",
          "Limite importante: o resultado é uma conferência de apoio. Quem responde pela escrituração e pelas obrigações fiscais é o escritório.",
          "Números de 2027 são sempre simulados, porque a tabela oficial de alíquotas ainda não está no motor da Receita.",
          "Como sair: o dono do escritório cancela em [[PREENCHER: caminho do cancelamento na tela, que depende da spec 008 | Alberto]]. Os dados são exportados e depois apagados em 30 dias.",
        ),
      ],
    },
    {
      id: "quem-oferece",
      titulo: "1. Quem oferece o serviço",
      blocos: [
        p(
          "[[PREENCHER: razão social | Alberto]], CNPJ [[PREENCHER: CNPJ | Alberto]], com sede em [[PREENCHER: endereço completo | Alberto]]. Contato: [[PREENCHER: e-mail de atendimento | Alberto]].",
        ),
      ],
    },
    {
      id: "aceite",
      titulo: "2. Aceite",
      blocos: [
        p(
          "Ao criar o escritório no Conforma, o dono aceita estes Termos, a Política de Privacidade e o Acordo de Tratamento de Dados (DPA) em nome do escritório. Cada aceite fica registrado com a versão do documento, a data e a pessoa que aceitou. O endereço IP não é guardado.",
        ),
        p(
          "Quando um documento mudar de versão, o dono precisa aceitar a nova versão para continuar usando o serviço. Os três documentos formam um conjunto; em caso de conflito, vale o mais específico para o assunto, e nenhum deles reduz um direito que a lei garante.",
        ),
      ],
    },
    {
      id: "servico",
      titulo: "3. O serviço",
      blocos: [
        p("O Conforma permite ao escritório:"),
        lista(
          "cadastrar a carteira de clientes, preenchendo os dados pelo CNPJ a partir de consultas públicas;",
          "importar notas fiscais eletrônicas (NF-e, NFC-e e NFS-e) e recalcular os tributos item a item com os motores da Receita;",
          "ver as pendências, o impacto estimado e a orientação de correção;",
          "gerar relatórios para entregar ao cliente do escritório.",
        ),
        p(
          "As funções de entrada de notas, pendências e relatório chegam por etapas. O que ainda não estiver disponível aparece na tela como “em breve”.",
        ),
        p(
          "O Conforma usa o código aberto da Calculadora de Tributos do Consumo, publicado pela Receita Federal sob licença MIT. O Conforma não é um serviço do governo nem tem vínculo com a Receita Federal.",
        ),
      ],
    },
    {
      id: "limites",
      titulo: "4. O que o Conforma não faz",
      blocos: [
        lista(
          "Não substitui o contador. A conferência aponta divergências; a decisão e a responsabilidade pela escrituração continuam do escritório.",
          "Não garante o resultado fiscal. Os motores da Receita podem mudar de versão e alterar valores. A versão do motor usada fica à vista na tela.",
          "Todo número de 2027 é simulado e vem marcado como tal.",
          "Não envia nota ao fisco e não emite nota fiscal.",
        ),
        p(
          "[[PREENCHER: limitação de responsabilidade e teto de indenização, em destaque (CDC art. 54, §4º) | Alberto e advogado]]",
        ),
      ],
    },
    {
      id: "conta",
      titulo: "5. Conta, equipe e papéis",
      blocos: [
        p(
          "Quem cria o escritório vira dono. O dono convida pessoas por e-mail, com um destes papéis:",
        ),
        lista(
          "dono: tudo, incluindo escritório, equipe, termos e exclusão de clientes;",
          "analista: cria, edita e arquiva clientes e contatos;",
          "leitura: só consulta.",
        ),
        p(
          "O escritório nunca fica sem dono. O convite vale por 7 dias e só a conta com o e-mail convidado consegue aceitar. Cada pessoa deve guardar a própria senha em sigilo e avisar o escritório se suspeitar de acesso indevido.",
        ),
        p(
          "Idade mínima: [[PREENCHER: idade mínima de uso, em geral a maioridade civil | Alberto]].",
        ),
      ],
    },
    {
      id: "uso",
      titulo: "6. Uso permitido",
      blocos: [
        p("O escritório se compromete a:"),
        lista(
          "enviar só notas que tem o direito de tratar, de clientes que atende;",
          "ter base legal para tratar os dados dos clientes dele e informá-los, como controlador (veja o DPA);",
          "não tentar acessar dados de outro escritório, burlar limites ou testar a segurança sem autorização;",
          "não revender a conferência como produto próprio sem acordo prévio: [[PREENCHER: regra de uso por terceiros e marca branca | Alberto]].",
        ),
      ],
    },
    {
      id: "dados",
      titulo: "7. Dados do escritório e dos clientes",
      blocos: [
        p(
          "Os dados da conta (nome, e-mail e papel das pessoas da equipe) são tratados pelo Conforma como controlador, conforme a Política de Privacidade. Os arquivos que o escritório envia, como os XML das notas, são tratados pelo Conforma como operador, conforme o DPA.",
        ),
        p(
          "O XML bruto é apagado depois de 90 dias, prazo que o escritório pode reduzir. Os números agregados e as pendências ficam, sem CPF.",
        ),
      ],
    },
    {
      id: "propriedade",
      titulo: "8. Propriedade intelectual",
      blocos: [
        p(
          "O software, a marca e o design do Conforma são de [[PREENCHER: razão social | Alberto]]. Os dados enviados e os relatórios gerados a partir deles continuam sendo do escritório. O código da calculadora da Receita segue a licença MIT original.",
        ),
      ],
    },
    {
      id: "preco",
      titulo: "9. Preço, cobrança e cancelamento",
      blocos: [
        p(
          "[[PREENCHER: plano, valor, reajuste, meio de cobrança e provedor de cobrança, que ainda não foi definido | Alberto]]",
        ),
        p(
          "O dono pode cancelar a qualquer momento. Antes do apagamento, o escritório pode exportar os dados. Os dados do escritório são apagados 30 dias depois do cancelamento. [[PREENCHER: direito de arrependimento e reembolso (CDC art. 49) | Alberto e advogado]]",
        ),
      ],
    },
    {
      id: "disponibilidade",
      titulo: "10. Disponibilidade e suporte",
      blocos: [
        p(
          "[[PREENCHER: meta de disponibilidade, janela de manutenção e canais de suporte | Alberto]]",
        ),
      ],
    },
    {
      id: "mudancas",
      titulo: "11. Mudanças nestes Termos",
      blocos: [
        p(
          "Cada mudança gera uma nova versão com data. Se a mudança alterar obrigação, preço ou limitar direito, o escritório é avisado antes, em destaque na tela e por e-mail, e precisa aceitar a nova versão. [[PREENCHER: antecedência mínima do aviso | Alberto]]",
        ),
      ],
    },
    {
      id: "foro",
      titulo: "12. Lei aplicável e foro",
      blocos: [
        p(
          "Estes Termos seguem as leis do Brasil. Foro: [[PREENCHER: comarca do foro, respeitado o foro do consumidor quando aplicável | Alberto e advogado]].",
        ),
      ],
    },
  ],
};
