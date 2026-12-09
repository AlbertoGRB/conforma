import { z } from "zod";

// Campo novo no item ou no erro, estado novo ou campo sumido: falha alto (CONTRATO).
// Dentro dos grupos de tributo o schema é solto, e o bruto guarda o que vier a mais.

const decimal = z.string().regex(/^-?\d+(\.\d+)?$/, "decimal");

export const ESTADOS = [
  "CALCULADO",
  "CALCULO_SIMULADO",
  "NAO_CALCULADO",
  "NAO_IMPLEMENTADO",
  "INCONSISTENCIA_ENTRADA",
  "FALHA_TECNICA",
] as const;

export const erroDoMotor = z.strictObject({
  type: z.string().optional(),
  title: z.string(),
  code: z.string(),
  pointer: z.string().optional(),
  detail: z.string().optional(),
});

const reducao = z.looseObject({ pRedAliq: decimal, pAliqEfet: decimal }).optional();

const itemRegime = z.strictObject({
  nObj: z.number().int(),
  estadoItem: z.string(),
  tribCalc: z
    .strictObject({
      IS: z.looseObject({ vIS: decimal }).optional(),
      IBSCBS: z
        .looseObject({
          CST: z.string(),
          cClassTrib: z.string(),
          gIBSCBS: z
            .looseObject({
              vBC: decimal,
              gIBSUF: z.looseObject({ pIBSUF: decimal, gRed: reducao, vIBSUF: decimal }).optional(),
              gIBSMun: z
                .looseObject({ pIBSMun: decimal, gRed: reducao, vIBSMun: decimal })
                .optional(),
              vIBS: decimal.optional(),
              gCBS: z.looseObject({ pCBS: decimal, gRed: reducao, vCBS: decimal }).optional(),
            })
            .optional(),
        })
        .optional(),
    })
    .optional(),
  erros: z.array(erroDoMotor).optional(),
});

export const respostaRegime = z.strictObject({
  oper: z.looseObject({}).optional(),
  objetos: z.array(itemRegime),
  total: z
    .strictObject({
      tribCalc: z.strictObject({
        ISTot: z.looseObject({ vIS: decimal }).optional(),
        IBSCBSTot: z
          .looseObject({
            vBCIBSCBS: decimal,
            gIBS: z.looseObject({
              gIBSUF: z.looseObject({ vIBSUF: decimal }),
              gIBSMun: z.looseObject({ vIBSMun: decimal }),
              vIBS: decimal,
            }),
            gCBS: z.looseObject({ vCBS: decimal }),
          })
          .optional(),
      }),
    })
    .optional(),
});

const itemSimples = z.strictObject({
  nObj: z.number().int(),
  estadoItem: z.string(),
  motivoEstado: z.strictObject({ codigo: z.string(), descricao: z.string() }).optional(),
  tribCalc: z
    .looseObject({
      vBC: decimal.optional(),
      pIBSSN: decimal.optional(),
      vIBSSN: decimal.optional(),
      pCBSSN: decimal.optional(),
      vCBSSN: decimal.optional(),
      IS: z.looseObject({ valor: decimal }).optional(),
    })
    .optional(),
  erros: z.array(erroDoMotor).optional(),
});

export const respostaSimples = z.strictObject({
  oper: z.looseObject({}).optional(),
  resolucaoAliquotas: z.looseObject({}).optional(),
  objetos: z.array(itemSimples),
  total: z
    .looseObject({
      vBC: decimal.optional(),
      vIBSSNtot: decimal.optional(),
      vCBSSNtot: decimal.optional(),
      totalIs: decimal.optional(),
    })
    .optional(),
});

export const versaoDoMotor = z.looseObject({
  versaoApp: z.string().min(1),
  versaoDb: z.string().min(1),
  dataVersaoDb: z.string().min(1),
});

export const problema = z.looseObject({
  type: z.string().optional(),
  title: z.string().optional(),
  detail: z.string().optional(),
  errors: z
    .array(
      z.looseObject({
        code: z.string().optional(),
        title: z.string().optional(),
        pointer: z.string().optional(),
        detail: z.string().optional(),
      }),
    )
    .optional(),
});

export const baseNfe = z.looseObject({
  baseRG: decimal.nullable(),
  avisos: z.array(z.string()).optional(),
});

export const baseNfse = z.looseObject({
  baseRG: decimal.nullable(),
  baseSN: decimal.nullable(),
  avisos: z.array(z.string()),
  erros: z.array(z.strictObject({ codigo: z.string(), mensagem: z.string() })),
});

export const validacaoXml = z.boolean();
export const validacaoIndicador = z.looseObject({ valido: z.boolean() });
export const localOperacao = z.looseObject({
  codigoLocalIncidencia: z.union([z.number(), z.string()]),
  localIncidencia: z.string(),
});
export const listaIndicadores = z.array(
  z.looseObject({ cIndOp: z.string(), tipoOperacao: z.string(), localIncidencia: z.string() }),
);
export const listaClassificacoes = z.array(
  z.looseObject({
    codigoSituacaoTributaria: z.string(),
    codigoClassificacaoTributaria: z.string(),
    descricaoClassificacaoTributaria: z.string(),
  }),
);
