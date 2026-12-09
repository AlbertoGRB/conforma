import type { Cliente, Contato, Equipe, Escritorio, Eu } from "@/shared/contratos/v1";

// Tudo fictício, com domínio .test.
export const ID_MARINA = "7b7e3c1e-5f4a-4a8e-9c1d-2b3a4c5d6e01";
export const ID_RAFAEL = "7b7e3c1e-5f4a-4a8e-9c1d-2b3a4c5d6e02";
export const CNPJ_VALIDO = "11222333000181";
export const CNPJ_ALFANUMERICO = "12ABC34501DE35";

export const escritorioExemplo: Escritorio = {
  id: "0b0d2a64-7a3e-4c36-9d3e-1d5f6f0a0001",
  cnpj: "98765432000110",
  nome: "Contábil Aurora Ltda",
  nomeFantasia: "Contábil Aurora",
  logoUrl: null,
  corMarca: "#0E4D5C",
  emailContato: "atendimento@aurora.test",
};

export function euExemplo(substituir: Partial<Eu> = {}): Eu {
  return {
    usuario: { id: ID_MARINA, nome: "Marina Alves", email: "marina@aurora.test" },
    escritorio: escritorioExemplo,
    papel: "dono",
    aceitesPendentes: [],
    ...substituir,
  };
}

export const clienteExemplo: Cliente = {
  id: "c-1",
  cnpj: CNPJ_VALIDO,
  razaoSocial: "Distribuidora Ponte Alta Ltda",
  nomeFantasia: "Ponte Alta",
  regime: "regular",
  enquadramento: "lucro_presumido",
  uf: "MG",
  municipioIbge: "3127107",
  situacaoCadastral: "Ativa",
  situacao: "ativo",
  responsavel: { usuarioId: ID_RAFAEL, nome: "Rafael Costa" },
  origem: "cnpj",
  criadoEm: "2026-11-01T12:00:00.000Z",
  atualizadoEm: "2026-11-20T12:00:00.000Z",
};

export const contatoExemplo: Contato = {
  id: "ct-1",
  clienteId: "c-1",
  nome: "Paula Teixeira",
  cargo: "Financeiro",
  telefone: "+5511912345678",
  email: "paula@pontealta.test",
  canalPreferido: "whatsapp",
  recebeAvisos: true,
};

export const equipeExemplo: Equipe = {
  membros: [
    {
      usuarioId: ID_MARINA,
      nome: "Marina Alves",
      email: "marina@aurora.test",
      papel: "dono",
      desde: "2026-10-01T12:00:00.000Z",
    },
    {
      usuarioId: ID_RAFAEL,
      nome: "Rafael Costa",
      email: "rafael@aurora.test",
      papel: "analista",
      desde: "2026-10-15T12:00:00.000Z",
    },
  ],
  convites: [
    {
      id: "cv-1",
      email: "nova.pessoa@aurora.test",
      papel: "leitura",
      expiraEm: "2026-12-01T12:00:00.000Z",
      situacao: "pendente",
    },
  ],
};
