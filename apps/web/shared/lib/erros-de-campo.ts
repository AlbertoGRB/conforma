import type { z } from "zod";
import { ErroDeApi, mensagemParaPessoa } from "./chamar-api";

export type ErrosPorCampo = Record<string, string>;

const OBRIGATORIO = "Preencha este campo.";

/** O contrato só define `campo` e `codigo` nos detalhes; aqui o código vira frase de contador. */
function frase(campo: string, codigo: string): string {
  switch (codigo) {
    case "invalid_format":
      if (campo.toLowerCase().includes("email")) return "Esse e-mail não parece certo.";
      if (campo === "telefone") return "Telefone inválido. Use o DDD e o número.";
      return "Esse formato não está certo.";
    case "too_small":
      return "Esse valor é curto demais.";
    case "too_big":
      return "Esse valor é longo demais.";
    case "invalid_type":
    case "required":
    case "obrigatorio":
      return OBRIGATORIO;
    case "invalid_value":
      return "Escolha uma das opções.";
    case "tipo_invalido":
      return "Use uma imagem PNG, JPG ou SVG.";
    case "cnpj_invalido":
      return "Confira o CNPJ: o dígito verificador não bate.";
    case "duplicado":
      return "Esse valor já está em uso.";
    case "ja_existe":
      return "Esse e-mail já tem conta. Use o Entrar.";
    case "senha_fraca":
      return "Senha fraca. Misture letras, números e símbolos.";
    default:
      return "Confira este campo.";
  }
}

export function errosDoEnvelope(
  erro: ErroDeApi,
  opcoes: { duplicado?: string; mensagemDuplicado?: string } = {},
): ErrosPorCampo {
  const erros: ErrosPorCampo = {};
  for (const detalhe of erro.detalhes) {
    erros[detalhe.campo] = frase(detalhe.campo, detalhe.codigo);
  }
  if (erro.codigo === "DUPLICADO" && opcoes.duplicado && !erros[opcoes.duplicado]) {
    erros[opcoes.duplicado] =
      opcoes.mensagemDuplicado ??
      (opcoes.duplicado === "cnpj"
        ? "Este CNPJ já está na carteira."
        : "Esse valor já está em uso.");
  }
  return erros;
}

export type ResultadoDaValidacao<T> = { ok: true; dados: T } | { ok: false; erros: ErrosPorCampo };

/** Valida com o mesmo schema do contrato, para a tela e o servidor concordarem. */
export function validarComSchema<S extends z.ZodType>(
  esquema: S,
  valores: unknown,
): ResultadoDaValidacao<z.output<S>> {
  const resultado = esquema.safeParse(valores);
  if (resultado.success) return { ok: true, dados: resultado.data };

  const erros: ErrosPorCampo = {};
  for (const problema of resultado.error.issues) {
    const campo = problema.path.join(".");
    if (erros[campo]) continue;
    const valor = (valores as Record<string, unknown> | undefined)?.[String(problema.path[0])];
    const vazio = valor === undefined || valor === null || valor === "";
    erros[campo] = vazio ? OBRIGATORIO : frase(campo, problema.code);
  }
  return { ok: false, erros };
}

/** Erro de campo vai para o campo; o resto (limite, rede, sessão) vira uma mensagem geral. */
export function separarErro(
  erro: unknown,
  opcoes: { duplicado?: string; mensagemDuplicado?: string } = {},
): { campos: ErrosPorCampo; geral?: string } {
  // Regra de negócio (conta suspensa, limite do plano) traz um código em `campo`, não um campo da tela:
  // sem a mensagem geral a pessoa clicaria e nada apareceria.
  const dosCampos = erro instanceof ErroDeApi && erro.codigo !== "REGRA_DE_NEGOCIO";
  const campos = dosCampos ? errosDoEnvelope(erro, opcoes) : {};
  if (Object.keys(campos).length > 0) return { campos };
  return { campos, geral: mensagemParaPessoa(erro) };
}
