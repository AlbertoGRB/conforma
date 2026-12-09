import type { CodigoDeErro } from "@/shared/contratos/v1";

export const STATUS_DO_CODIGO: Record<CodigoDeErro, number> = {
  VALIDACAO: 400,
  SEM_SESSAO: 401,
  SEM_PERMISSAO: 403,
  NAO_ENCONTRADO: 404,
  DUPLICADO: 409,
  CORPO_GRANDE: 413,
  REGRA_DE_NEGOCIO: 422,
  LIMITE: 429,
  ERRO_INTERNO: 500,
};

export type Detalhe = { campo: string; codigo: string };

/** Erro esperado: vira resposta no envelope com o status do código. */
export class ErroDeRota extends Error {
  readonly codigo: CodigoDeErro;
  readonly detalhes: Detalhe[] | undefined;
  readonly cabecalhos: Record<string, string>;

  constructor(
    codigo: CodigoDeErro,
    mensagem: string,
    detalhes?: Detalhe[],
    cabecalhos: Record<string, string> = {},
  ) {
    super(mensagem);
    this.name = "ErroDeRota";
    this.codigo = codigo;
    this.detalhes = detalhes;
    this.cabecalhos = cabecalhos;
  }

  get status(): number {
    return STATUS_DO_CODIGO[this.codigo];
  }
}

export type TipoErroDeBanco = "duplicado" | "referencia" | "permissao" | "regra";

/** O que os repositórios lançam quando o banco recusa; a rota traduz para o envelope. */
export class ErroDeBanco extends Error {
  readonly tipo: TipoErroDeBanco;
  constructor(tipo: TipoErroDeBanco) {
    super(`banco recusou: ${tipo}`);
    this.name = "ErroDeBanco";
    this.tipo = tipo;
  }
}

export function erroDeRotaDoBanco(erro: ErroDeBanco): ErroDeRota {
  switch (erro.tipo) {
    case "duplicado":
      return new ErroDeRota("DUPLICADO", "Esse registro já existe.");
    case "referencia":
      return new ErroDeRota("VALIDACAO", "Uma referência informada não existe.", [
        { campo: "referencia", codigo: "invalida" },
      ]);
    case "permissao":
      return new ErroDeRota("SEM_PERMISSAO", "Você não tem permissão para isso.");
    case "regra":
      return new ErroDeRota("REGRA_DE_NEGOCIO", "A operação não é permitida nesta situação.");
  }
}
