export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      aceite_termos: {
        Row: {
          aceito_em: string;
          documento: string;
          escritorio_id: string;
          id: string;
          usuario_id: string;
          versao: string;
        };
        ComputedFields: never;
        Insert: {
          aceito_em?: string;
          documento: string;
          escritorio_id: string;
          id?: string;
          usuario_id: string;
          versao: string;
        };
        Update: {
          aceito_em?: string;
          documento?: string;
          escritorio_id?: string;
          id?: string;
          usuario_id?: string;
          versao?: string;
        };
        Relationships: [
          {
            foreignKeyName: "aceite_termos_escritorio_id_fkey";
            columns: ["escritorio_id"];
            isOneToOne: false;
            referencedRelation: "escritorio";
            referencedColumns: ["id"];
          },
        ];
      };
      aliquota_referencia: {
        Row: {
          cadastrada_em: string;
          cbs: number;
          fonte: string;
          ibs_estadual: number;
          ibs_municipal: number;
          id: string;
          municipio_ibge: string | null;
          uf: string | null;
          vigencia_fim: string | null;
          vigencia_inicio: string;
        };
        ComputedFields: never;
        Insert: {
          cadastrada_em?: string;
          cbs: number;
          fonte: string;
          ibs_estadual: number;
          ibs_municipal: number;
          id?: string;
          municipio_ibge?: string | null;
          uf?: string | null;
          vigencia_fim?: string | null;
          vigencia_inicio: string;
        };
        Update: {
          cadastrada_em?: string;
          cbs?: number;
          fonte?: string;
          ibs_estadual?: number;
          ibs_municipal?: number;
          id?: string;
          municipio_ibge?: string | null;
          uf?: string | null;
          vigencia_fim?: string | null;
          vigencia_inicio?: string;
        };
        Relationships: [];
      };
      aliquota_simples_cliente: {
        Row: {
          atualizada_em: string;
          atualizada_por: string | null;
          cliente_id: string;
          competencia: string;
          escritorio_id: string;
          p_cbs: number;
          p_ibs: number;
        };
        ComputedFields: never;
        Insert: {
          atualizada_em?: string;
          atualizada_por?: string | null;
          cliente_id: string;
          competencia: string;
          escritorio_id: string;
          p_cbs: number;
          p_ibs: number;
        };
        Update: {
          atualizada_em?: string;
          atualizada_por?: string | null;
          cliente_id?: string;
          competencia?: string;
          escritorio_id?: string;
          p_cbs?: number;
          p_ibs?: number;
        };
        Relationships: [
          {
            foreignKeyName: "aliquota_simples_cliente_escritorio_id_cliente_id_fkey";
            columns: ["escritorio_id", "cliente_id"];
            isOneToOne: false;
            referencedRelation: "cliente";
            referencedColumns: ["escritorio_id", "id"];
          },
          {
            foreignKeyName: "aliquota_simples_cliente_escritorio_id_fkey";
            columns: ["escritorio_id"];
            isOneToOne: false;
            referencedRelation: "escritorio";
            referencedColumns: ["id"];
          },
        ];
      };
      analise: {
        Row: {
          cliente_id: string;
          conferencias: NonNullable<Json>;
          criada_em: string;
          duracao_ms: number | null;
          entrada_hash: string;
          escritorio_id: string;
          id: string;
          itens: NonNullable<Json>;
          nao_apurado: NonNullable<Json>;
          nota_id: string;
          resultado: Database["public"]["Enums"]["resultado_analise"];
          simulado: boolean;
          versao_leitor: string;
          versao_motor: NonNullable<Json>;
          versao_motor_chave: string;
          versao_regras: string;
        };
        ComputedFields: never;
        Insert: {
          cliente_id: string;
          conferencias: NonNullable<Json>;
          criada_em?: string;
          duracao_ms?: number | null;
          entrada_hash: string;
          escritorio_id: string;
          id?: string;
          itens: NonNullable<Json>;
          nao_apurado?: NonNullable<Json>;
          nota_id: string;
          resultado: Database["public"]["Enums"]["resultado_analise"];
          simulado?: boolean;
          versao_leitor: string;
          versao_motor: NonNullable<Json>;
          versao_motor_chave: string;
          versao_regras: string;
        };
        Update: {
          cliente_id?: string;
          conferencias?: NonNullable<Json>;
          criada_em?: string;
          duracao_ms?: number | null;
          entrada_hash?: string;
          escritorio_id?: string;
          id?: string;
          itens?: NonNullable<Json>;
          nao_apurado?: NonNullable<Json>;
          nota_id?: string;
          resultado?: Database["public"]["Enums"]["resultado_analise"];
          simulado?: boolean;
          versao_leitor?: string;
          versao_motor?: NonNullable<Json>;
          versao_motor_chave?: string;
          versao_regras?: string;
        };
        Relationships: [
          {
            foreignKeyName: "analise_escritorio_id_cliente_id_fkey";
            columns: ["escritorio_id", "cliente_id"];
            isOneToOne: false;
            referencedRelation: "cliente";
            referencedColumns: ["escritorio_id", "id"];
          },
          {
            foreignKeyName: "analise_escritorio_id_fkey";
            columns: ["escritorio_id"];
            isOneToOne: false;
            referencedRelation: "escritorio";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "analise_nota_fkey";
            columns: ["escritorio_id", "nota_id"];
            isOneToOne: false;
            referencedRelation: "nota";
            referencedColumns: ["escritorio_id", "id"];
          },
        ];
      };
      analise_atual: {
        Row: {
          analise_id: string;
          atualizada_em: string;
          cliente_id: string;
          competencia: string;
          escritorio_id: string;
          nota_id: string;
          pendencias_abertas: number;
          pior_severidade: Database["public"]["Enums"]["severidade_pendencia"] | null;
          primeira_conclusiva: Database["public"]["Enums"]["resultado_analise"] | null;
          resultado: Database["public"]["Enums"]["resultado_analise"];
          simulado: boolean;
        };
        ComputedFields: never;
        Insert: {
          analise_id: string;
          atualizada_em?: string;
          cliente_id: string;
          competencia: string;
          escritorio_id: string;
          nota_id: string;
          pendencias_abertas?: number;
          pior_severidade?: Database["public"]["Enums"]["severidade_pendencia"] | null;
          primeira_conclusiva?: Database["public"]["Enums"]["resultado_analise"] | null;
          resultado: Database["public"]["Enums"]["resultado_analise"];
          simulado?: boolean;
        };
        Update: {
          analise_id?: string;
          atualizada_em?: string;
          cliente_id?: string;
          competencia?: string;
          escritorio_id?: string;
          nota_id?: string;
          pendencias_abertas?: number;
          pior_severidade?: Database["public"]["Enums"]["severidade_pendencia"] | null;
          primeira_conclusiva?: Database["public"]["Enums"]["resultado_analise"] | null;
          resultado?: Database["public"]["Enums"]["resultado_analise"];
          simulado?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "analise_atual_analise_id_fkey";
            columns: ["analise_id"];
            isOneToOne: false;
            referencedRelation: "analise";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "analise_atual_escritorio_id_cliente_id_fkey";
            columns: ["escritorio_id", "cliente_id"];
            isOneToOne: false;
            referencedRelation: "cliente";
            referencedColumns: ["escritorio_id", "id"];
          },
          {
            foreignKeyName: "analise_atual_escritorio_id_fkey";
            columns: ["escritorio_id"];
            isOneToOne: false;
            referencedRelation: "escritorio";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "analise_atual_nota_fkey";
            columns: ["escritorio_id", "nota_id"];
            isOneToOne: false;
            referencedRelation: "nota";
            referencedColumns: ["escritorio_id", "id"];
          },
        ];
      };
      assinatura: {
        Row: {
          apagar_em: string | null;
          asaas_assinatura_id: string | null;
          asaas_cliente_id: string | null;
          atualizada_em: string;
          cancelada_em: string | null;
          escritorio_id: string;
          plano: string;
          plano_proximo: string | null;
          proximo_vencimento: string | null;
          situacao: Database["public"]["Enums"]["situacao_conta"];
          teste_ate: string;
        };
        ComputedFields: never;
        Insert: {
          apagar_em?: string | null;
          asaas_assinatura_id?: string | null;
          asaas_cliente_id?: string | null;
          atualizada_em?: string;
          cancelada_em?: string | null;
          escritorio_id: string;
          plano: string;
          plano_proximo?: string | null;
          proximo_vencimento?: string | null;
          situacao?: Database["public"]["Enums"]["situacao_conta"];
          teste_ate: string;
        };
        Update: {
          apagar_em?: string | null;
          asaas_assinatura_id?: string | null;
          asaas_cliente_id?: string | null;
          atualizada_em?: string;
          cancelada_em?: string | null;
          escritorio_id?: string;
          plano?: string;
          plano_proximo?: string | null;
          proximo_vencimento?: string | null;
          situacao?: Database["public"]["Enums"]["situacao_conta"];
          teste_ate?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assinatura_escritorio_id_fkey";
            columns: ["escritorio_id"];
            isOneToOne: true;
            referencedRelation: "escritorio";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assinatura_plano_fkey";
            columns: ["plano"];
            isOneToOne: false;
            referencedRelation: "plano";
            referencedColumns: ["codigo"];
          },
          {
            foreignKeyName: "assinatura_plano_proximo_fkey";
            columns: ["plano_proximo"];
            isOneToOne: false;
            referencedRelation: "plano";
            referencedColumns: ["codigo"];
          },
        ];
      };
      aviso: {
        Row: {
          assunto: string;
          canal_pedido: Database["public"]["Enums"]["canal_mensagem"];
          cliente_id: string;
          contato_id: string | null;
          criado_em: string;
          criado_por: string | null;
          editado: boolean;
          enfileirado_em: string | null;
          escritorio_id: string;
          id: string;
          id_requisicao: string;
          mensagem_id: string | null;
          modelo: string | null;
          motivo_falha: string | null;
          motivo_reserva: string | null;
          origem_texto: string;
          situacao: Database["public"]["Enums"]["situacao_aviso"];
          texto: string | null;
        };
        ComputedFields: never;
        Insert: {
          assunto: string;
          canal_pedido: Database["public"]["Enums"]["canal_mensagem"];
          cliente_id: string;
          contato_id?: string | null;
          criado_em?: string;
          criado_por?: string | null;
          editado: boolean;
          enfileirado_em?: string | null;
          escritorio_id: string;
          id?: string;
          id_requisicao: string;
          mensagem_id?: string | null;
          modelo?: string | null;
          motivo_falha?: string | null;
          motivo_reserva?: string | null;
          origem_texto: string;
          situacao?: Database["public"]["Enums"]["situacao_aviso"];
          texto?: string | null;
        };
        Update: {
          assunto?: string;
          canal_pedido?: Database["public"]["Enums"]["canal_mensagem"];
          cliente_id?: string;
          contato_id?: string | null;
          criado_em?: string;
          criado_por?: string | null;
          editado?: boolean;
          enfileirado_em?: string | null;
          escritorio_id?: string;
          id?: string;
          id_requisicao?: string;
          mensagem_id?: string | null;
          modelo?: string | null;
          motivo_falha?: string | null;
          motivo_reserva?: string | null;
          origem_texto?: string;
          situacao?: Database["public"]["Enums"]["situacao_aviso"];
          texto?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "aviso_contato_id_fkey";
            columns: ["contato_id"];
            isOneToOne: false;
            referencedRelation: "contato_cliente";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "aviso_escritorio_id_cliente_id_fkey";
            columns: ["escritorio_id", "cliente_id"];
            isOneToOne: false;
            referencedRelation: "cliente";
            referencedColumns: ["escritorio_id", "id"];
          },
          {
            foreignKeyName: "aviso_escritorio_id_fkey";
            columns: ["escritorio_id"];
            isOneToOne: false;
            referencedRelation: "escritorio";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "aviso_mensagem_id_fkey";
            columns: ["mensagem_id"];
            isOneToOne: false;
            referencedRelation: "mensagem";
            referencedColumns: ["id"];
          },
        ];
      };
      aviso_item: {
        Row: {
          aviso_id: string;
          causa_id: string;
          codigo: string;
          escritorio_id: string;
          nota_ids: string[] | null;
          notas_total: number;
        };
        ComputedFields: never;
        Insert: {
          aviso_id: string;
          causa_id: string;
          codigo: string;
          escritorio_id: string;
          nota_ids?: string[] | null;
          notas_total: number;
        };
        Update: {
          aviso_id?: string;
          causa_id?: string;
          codigo?: string;
          escritorio_id?: string;
          nota_ids?: string[] | null;
          notas_total?: number;
        };
        Relationships: [
          {
            foreignKeyName: "aviso_item_aviso_id_fkey";
            columns: ["aviso_id"];
            isOneToOne: false;
            referencedRelation: "aviso";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "aviso_item_causa_id_fkey";
            columns: ["causa_id"];
            isOneToOne: false;
            referencedRelation: "causa";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "aviso_item_escritorio_id_fkey";
            columns: ["escritorio_id"];
            isOneToOne: false;
            referencedRelation: "escritorio";
            referencedColumns: ["id"];
          },
        ];
      };
      cache_cnpj: {
        Row: {
          cnpj: string;
          consultado_em: string;
          dados: NonNullable<Json>;
          fonte: string;
        };
        ComputedFields: never;
        Insert: {
          cnpj: string;
          consultado_em?: string;
          dados: NonNullable<Json>;
          fonte: string;
        };
        Update: {
          cnpj?: string;
          consultado_em?: string;
          dados?: NonNullable<Json>;
          fonte?: string;
        };
        Relationships: [];
      };
      causa: {
        Row: {
          atualizada_em: string;
          baixada_em: string | null;
          baixada_por: string | null;
          chave: string;
          cliente_id: string;
          codigo: string;
          criada_em: string;
          escritorio_id: string;
          id: string;
          motivo_ignorar: Database["public"]["Enums"]["motivo_ignorar"] | null;
          notas_abertas: number;
          pendencias_abertas: number;
          pendencias_total: number;
          primeira_emissao: string | null;
          severidade: Database["public"]["Enums"]["severidade_pendencia"];
          simulado: boolean;
          situacao: Database["public"]["Enums"]["situacao_pendencia"];
          ultima_emissao: string | null;
        };
        ComputedFields: never;
        Insert: {
          atualizada_em?: string;
          baixada_em?: string | null;
          baixada_por?: string | null;
          chave: string;
          cliente_id: string;
          codigo: string;
          criada_em?: string;
          escritorio_id: string;
          id?: string;
          motivo_ignorar?: Database["public"]["Enums"]["motivo_ignorar"] | null;
          notas_abertas?: number;
          pendencias_abertas?: number;
          pendencias_total?: number;
          primeira_emissao?: string | null;
          severidade: Database["public"]["Enums"]["severidade_pendencia"];
          simulado?: boolean;
          situacao?: Database["public"]["Enums"]["situacao_pendencia"];
          ultima_emissao?: string | null;
        };
        Update: {
          atualizada_em?: string;
          baixada_em?: string | null;
          baixada_por?: string | null;
          chave?: string;
          cliente_id?: string;
          codigo?: string;
          criada_em?: string;
          escritorio_id?: string;
          id?: string;
          motivo_ignorar?: Database["public"]["Enums"]["motivo_ignorar"] | null;
          notas_abertas?: number;
          pendencias_abertas?: number;
          pendencias_total?: number;
          primeira_emissao?: string | null;
          severidade?: Database["public"]["Enums"]["severidade_pendencia"];
          simulado?: boolean;
          situacao?: Database["public"]["Enums"]["situacao_pendencia"];
          ultima_emissao?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "causa_escritorio_id_cliente_id_fkey";
            columns: ["escritorio_id", "cliente_id"];
            isOneToOne: false;
            referencedRelation: "cliente";
            referencedColumns: ["escritorio_id", "id"];
          },
          {
            foreignKeyName: "causa_escritorio_id_fkey";
            columns: ["escritorio_id"];
            isOneToOne: false;
            referencedRelation: "escritorio";
            referencedColumns: ["id"];
          },
        ];
      };
      classificacao_nbs: {
        Row: {
          busca: string | null;
          descricao: string;
          nbs: string;
        };
        ComputedFields: never;
        Insert: {
          busca?: never;
          descricao: string;
          nbs: string;
        };
        Update: {
          busca?: never;
          descricao?: string;
          nbs?: string;
        };
        Relationships: [];
      };
      classificacao_nbs_vinculo: {
        Row: {
          classificacao: string;
          nbs: string;
        };
        ComputedFields: never;
        Insert: {
          classificacao: string;
          nbs: string;
        };
        Update: {
          classificacao?: string;
          nbs?: string;
        };
        Relationships: [
          {
            foreignKeyName: "classificacao_nbs_vinculo_classificacao_fkey";
            columns: ["classificacao"];
            isOneToOne: false;
            referencedRelation: "classificacao_tributaria";
            referencedColumns: ["codigo"];
          },
          {
            foreignKeyName: "classificacao_nbs_vinculo_nbs_fkey";
            columns: ["nbs"];
            isOneToOne: false;
            referencedRelation: "classificacao_nbs";
            referencedColumns: ["nbs"];
          },
        ];
      };
      classificacao_ncm: {
        Row: {
          busca: string | null;
          descricao: string;
          ncm: string;
        };
        ComputedFields: never;
        Insert: {
          busca?: never;
          descricao: string;
          ncm: string;
        };
        Update: {
          busca?: never;
          descricao?: string;
          ncm?: string;
        };
        Relationships: [];
      };
      classificacao_tributaria: {
        Row: {
          atualizada_em: string | null;
          busca: string | null;
          codigo: string;
          cst: string;
          cst_descricao: string;
          descricao: string;
          documentos: string[];
          fundamentacao: NonNullable<Json>;
          nomenclatura: string;
          reducao_cbs: number;
          reducao_ibs_mun: number;
          reducao_ibs_uf: number;
          tipo_aliquota: string;
          todas_nbs: boolean;
          tratamento: string;
        };
        ComputedFields: never;
        Insert: {
          atualizada_em?: string | null;
          busca?: never;
          codigo: string;
          cst: string;
          cst_descricao?: string;
          descricao: string;
          documentos?: string[];
          fundamentacao?: NonNullable<Json>;
          nomenclatura?: string;
          reducao_cbs?: number;
          reducao_ibs_mun?: number;
          reducao_ibs_uf?: number;
          tipo_aliquota?: string;
          todas_nbs?: boolean;
          tratamento?: string;
        };
        Update: {
          atualizada_em?: string | null;
          busca?: never;
          codigo?: string;
          cst?: string;
          cst_descricao?: string;
          descricao?: string;
          documentos?: string[];
          fundamentacao?: NonNullable<Json>;
          nomenclatura?: string;
          reducao_cbs?: number;
          reducao_ibs_mun?: number;
          reducao_ibs_uf?: number;
          tipo_aliquota?: string;
          todas_nbs?: boolean;
          tratamento?: string;
        };
        Relationships: [];
      };
      classificacao_versao: {
        Row: {
          chave: string;
          copiada_em: string;
          data_referencia: string;
          data_versao_db: string;
          descricao_versao_db: string;
          id: boolean;
          versao_app: string;
          versao_db: string;
        };
        ComputedFields: never;
        Insert: {
          chave: string;
          copiada_em?: string;
          data_referencia: string;
          data_versao_db: string;
          descricao_versao_db?: string;
          id?: boolean;
          versao_app: string;
          versao_db: string;
        };
        Update: {
          chave?: string;
          copiada_em?: string;
          data_referencia?: string;
          data_versao_db?: string;
          descricao_versao_db?: string;
          id?: boolean;
          versao_app?: string;
          versao_db?: string;
        };
        Relationships: [];
      };
      cliente: {
        Row: {
          atualizado_em: string;
          cnpj: string;
          criado_em: string;
          enquadramento: Database["public"]["Enums"]["enquadramento_cliente"] | null;
          escritorio_id: string;
          id: string;
          municipio_ibge: string | null;
          nome_fantasia: string | null;
          origem: Database["public"]["Enums"]["origem_cliente"];
          razao_social: string;
          regime: Database["public"]["Enums"]["regime_cliente"] | null;
          responsavel_id: string | null;
          situacao: Database["public"]["Enums"]["situacao_cliente"];
          situacao_cadastral: string | null;
          uf: string | null;
        };
        ComputedFields: never;
        Insert: {
          atualizado_em?: string;
          cnpj: string;
          criado_em?: string;
          enquadramento?: Database["public"]["Enums"]["enquadramento_cliente"] | null;
          escritorio_id: string;
          id?: string;
          municipio_ibge?: string | null;
          nome_fantasia?: string | null;
          origem: Database["public"]["Enums"]["origem_cliente"];
          razao_social: string;
          regime?: Database["public"]["Enums"]["regime_cliente"] | null;
          responsavel_id?: string | null;
          situacao?: Database["public"]["Enums"]["situacao_cliente"];
          situacao_cadastral?: string | null;
          uf?: string | null;
        };
        Update: {
          atualizado_em?: string;
          cnpj?: string;
          criado_em?: string;
          enquadramento?: Database["public"]["Enums"]["enquadramento_cliente"] | null;
          escritorio_id?: string;
          id?: string;
          municipio_ibge?: string | null;
          nome_fantasia?: string | null;
          origem?: Database["public"]["Enums"]["origem_cliente"];
          razao_social?: string;
          regime?: Database["public"]["Enums"]["regime_cliente"] | null;
          responsavel_id?: string | null;
          situacao?: Database["public"]["Enums"]["situacao_cliente"];
          situacao_cadastral?: string | null;
          uf?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "cliente_escritorio_id_fkey";
            columns: ["escritorio_id"];
            isOneToOne: false;
            referencedRelation: "escritorio";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cliente_escritorio_id_responsavel_id_fkey";
            columns: ["escritorio_id", "responsavel_id"];
            isOneToOne: false;
            referencedRelation: "membro";
            referencedColumns: ["escritorio_id", "usuario_id"];
          },
        ];
      };
      cobranca: {
        Row: {
          asaas_id: string;
          escritorio_id: string;
          forma: string | null;
          id: string;
          link_fatura: string;
          paga_em: string | null;
          situacao: Database["public"]["Enums"]["situacao_cobranca"];
          valor_centavos: number;
          vencimento: string;
        };
        ComputedFields: never;
        Insert: {
          asaas_id: string;
          escritorio_id: string;
          forma?: string | null;
          id?: string;
          link_fatura: string;
          paga_em?: string | null;
          situacao: Database["public"]["Enums"]["situacao_cobranca"];
          valor_centavos: number;
          vencimento: string;
        };
        Update: {
          asaas_id?: string;
          escritorio_id?: string;
          forma?: string | null;
          id?: string;
          link_fatura?: string;
          paga_em?: string | null;
          situacao?: Database["public"]["Enums"]["situacao_cobranca"];
          valor_centavos?: number;
          vencimento?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cobranca_escritorio_id_fkey";
            columns: ["escritorio_id"];
            isOneToOne: false;
            referencedRelation: "escritorio";
            referencedColumns: ["id"];
          },
        ];
      };
      config_entrada: {
        Row: {
          apelido: string;
          atualizado_em: string;
          dia_pedido: number;
          email_ligado: boolean;
          escritorio_id: string;
          pedido_ligado: boolean;
          retencao_dias: number;
        };
        ComputedFields: never;
        Insert: {
          apelido: string;
          atualizado_em?: string;
          dia_pedido?: number;
          email_ligado?: boolean;
          escritorio_id: string;
          pedido_ligado?: boolean;
          retencao_dias?: number;
        };
        Update: {
          apelido?: string;
          atualizado_em?: string;
          dia_pedido?: number;
          email_ligado?: boolean;
          escritorio_id?: string;
          pedido_ligado?: boolean;
          retencao_dias?: number;
        };
        Relationships: [
          {
            foreignKeyName: "config_entrada_escritorio_id_fkey";
            columns: ["escritorio_id"];
            isOneToOne: true;
            referencedRelation: "escritorio";
            referencedColumns: ["id"];
          },
        ];
      };
      config_ia: {
        Row: {
          atualizada_em: string;
          escritorio_id: string;
          ligada: boolean;
          tom: string;
        };
        ComputedFields: never;
        Insert: {
          atualizada_em?: string;
          escritorio_id: string;
          ligada?: boolean;
          tom?: string;
        };
        Update: {
          atualizada_em?: string;
          escritorio_id?: string;
          ligada?: boolean;
          tom?: string;
        };
        Relationships: [
          {
            foreignKeyName: "config_ia_escritorio_id_fkey";
            columns: ["escritorio_id"];
            isOneToOne: true;
            referencedRelation: "escritorio";
            referencedColumns: ["id"];
          },
        ];
      };
      config_simples_cliente: {
        Row: {
          atualizada_em: string;
          atualizada_por: string | null;
          c_ativ_sn: string | null;
          cliente_id: string;
          escritorio_id: string;
        };
        ComputedFields: never;
        Insert: {
          atualizada_em?: string;
          atualizada_por?: string | null;
          c_ativ_sn?: string | null;
          cliente_id: string;
          escritorio_id: string;
        };
        Update: {
          atualizada_em?: string;
          atualizada_por?: string | null;
          c_ativ_sn?: string | null;
          cliente_id?: string;
          escritorio_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "config_simples_cliente_escritorio_id_cliente_id_fkey";
            columns: ["escritorio_id", "cliente_id"];
            isOneToOne: false;
            referencedRelation: "cliente";
            referencedColumns: ["escritorio_id", "id"];
          },
          {
            foreignKeyName: "config_simples_cliente_escritorio_id_fkey";
            columns: ["escritorio_id"];
            isOneToOne: false;
            referencedRelation: "escritorio";
            referencedColumns: ["id"];
          },
        ];
      };
      contato_cliente: {
        Row: {
          atualizado_em: string;
          canal_preferido: Database["public"]["Enums"]["canal_contato"] | null;
          cargo: string | null;
          cliente_id: string;
          criado_em: string;
          email: string | null;
          escritorio_id: string;
          id: string;
          nome: string;
          recebe_avisos: boolean;
          telefone: string | null;
        };
        ComputedFields: never;
        Insert: {
          atualizado_em?: string;
          canal_preferido?: Database["public"]["Enums"]["canal_contato"] | null;
          cargo?: string | null;
          cliente_id: string;
          criado_em?: string;
          email?: string | null;
          escritorio_id: string;
          id?: string;
          nome: string;
          recebe_avisos?: boolean;
          telefone?: string | null;
        };
        Update: {
          atualizado_em?: string;
          canal_preferido?: Database["public"]["Enums"]["canal_contato"] | null;
          cargo?: string | null;
          cliente_id?: string;
          criado_em?: string;
          email?: string | null;
          escritorio_id?: string;
          id?: string;
          nome?: string;
          recebe_avisos?: boolean;
          telefone?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "contato_cliente_escritorio_id_cliente_id_fkey";
            columns: ["escritorio_id", "cliente_id"];
            isOneToOne: false;
            referencedRelation: "cliente";
            referencedColumns: ["escritorio_id", "id"];
          },
          {
            foreignKeyName: "contato_cliente_escritorio_id_fkey";
            columns: ["escritorio_id"];
            isOneToOne: false;
            referencedRelation: "escritorio";
            referencedColumns: ["id"];
          },
        ];
      };
      convite: {
        Row: {
          aceito_em: string | null;
          cancelado_em: string | null;
          criado_em: string;
          criado_por: string | null;
          email: string;
          escritorio_id: string;
          expira_em: string;
          id: string;
          papel: Database["public"]["Enums"]["papel"];
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          aceito_em?: string | null;
          cancelado_em?: string | null;
          criado_em?: string;
          criado_por?: string | null;
          email: string;
          escritorio_id: string;
          expira_em: string;
          id?: string;
          papel: Database["public"]["Enums"]["papel"];
          token_hash: string;
        };
        Update: {
          aceito_em?: string | null;
          cancelado_em?: string | null;
          criado_em?: string;
          criado_por?: string | null;
          email?: string;
          escritorio_id?: string;
          expira_em?: string;
          id?: string;
          papel?: Database["public"]["Enums"]["papel"];
          token_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: "convite_escritorio_id_fkey";
            columns: ["escritorio_id"];
            isOneToOne: false;
            referencedRelation: "escritorio";
            referencedColumns: ["id"];
          },
        ];
      };
      escritorio: {
        Row: {
          atualizado_em: string;
          cnpj: string;
          cor_marca: string | null;
          criado_em: string;
          email_contato: string | null;
          id: string;
          logo_caminho: string | null;
          nome: string;
          nome_fantasia: string | null;
        };
        ComputedFields: never;
        Insert: {
          atualizado_em?: string;
          cnpj: string;
          cor_marca?: string | null;
          criado_em?: string;
          email_contato?: string | null;
          id?: string;
          logo_caminho?: string | null;
          nome: string;
          nome_fantasia?: string | null;
        };
        Update: {
          atualizado_em?: string;
          cnpj?: string;
          cor_marca?: string | null;
          criado_em?: string;
          email_contato?: string | null;
          id?: string;
          logo_caminho?: string | null;
          nome?: string;
          nome_fantasia?: string | null;
        };
        Relationships: [];
      };
      evento_asaas: {
        Row: {
          erro: string | null;
          id: string;
          objeto_id: string | null;
          processado_em: string | null;
          recebido_em: string;
          tipo: string;
        };
        ComputedFields: never;
        Insert: {
          erro?: string | null;
          id: string;
          objeto_id?: string | null;
          processado_em?: string | null;
          recebido_em?: string;
          tipo: string;
        };
        Update: {
          erro?: string | null;
          id?: string;
          objeto_id?: string | null;
          processado_em?: string | null;
          recebido_em?: string;
          tipo?: string;
        };
        Relationships: [];
      };
      evento_auditoria: {
        Row: {
          acao: string;
          alvo_id: string | null;
          alvo_tipo: string;
          criado_em: string;
          detalhes: NonNullable<Json>;
          escritorio_id: string;
          id: number;
          usuario_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          acao: string;
          alvo_id?: string | null;
          alvo_tipo: string;
          criado_em?: string;
          detalhes?: NonNullable<Json>;
          escritorio_id: string;
          id?: never;
          usuario_id?: string | null;
        };
        Update: {
          acao?: string;
          alvo_id?: string | null;
          alvo_tipo?: string;
          criado_em?: string;
          detalhes?: NonNullable<Json>;
          escritorio_id?: string;
          id?: never;
          usuario_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "evento_auditoria_escritorio_id_fkey";
            columns: ["escritorio_id"];
            isOneToOne: false;
            referencedRelation: "escritorio";
            referencedColumns: ["id"];
          },
        ];
      };
      exportacao: {
        Row: {
          atualizado_em: string;
          criado_em: string;
          erro: string | null;
          escritorio_id: string;
          expira_em: string | null;
          id: string;
          iniciado_em: string | null;
          pedido_por: string;
          pronta_em: string | null;
          situacao: Database["public"]["Enums"]["situacao_exportacao"];
          tamanho_bytes: number | null;
        };
        ComputedFields: never;
        Insert: {
          atualizado_em?: string;
          criado_em?: string;
          erro?: string | null;
          escritorio_id: string;
          expira_em?: string | null;
          id?: string;
          iniciado_em?: string | null;
          pedido_por: string;
          pronta_em?: string | null;
          situacao?: Database["public"]["Enums"]["situacao_exportacao"];
          tamanho_bytes?: number | null;
        };
        Update: {
          atualizado_em?: string;
          criado_em?: string;
          erro?: string | null;
          escritorio_id?: string;
          expira_em?: string | null;
          id?: string;
          iniciado_em?: string | null;
          pedido_por?: string;
          pronta_em?: string | null;
          situacao?: Database["public"]["Enums"]["situacao_exportacao"];
          tamanho_bytes?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "exportacao_escritorio_id_fkey";
            columns: ["escritorio_id"];
            isOneToOne: false;
            referencedRelation: "escritorio";
            referencedColumns: ["id"];
          },
        ];
      };
      link_envio: {
        Row: {
          cliente_id: string;
          criado_em: string;
          criado_por: string | null;
          escritorio_id: string;
          expira_em: string;
          id: string;
          revogado_em: string | null;
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          cliente_id: string;
          criado_em?: string;
          criado_por?: string | null;
          escritorio_id: string;
          expira_em: string;
          id?: string;
          revogado_em?: string | null;
          token_hash: string;
        };
        Update: {
          cliente_id?: string;
          criado_em?: string;
          criado_por?: string | null;
          escritorio_id?: string;
          expira_em?: string;
          id?: string;
          revogado_em?: string | null;
          token_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: "link_envio_cliente_do_escritorio";
            columns: ["escritorio_id", "cliente_id"];
            isOneToOne: false;
            referencedRelation: "cliente";
            referencedColumns: ["escritorio_id", "id"];
          },
          {
            foreignKeyName: "link_envio_cliente_id_fkey";
            columns: ["cliente_id"];
            isOneToOne: false;
            referencedRelation: "cliente";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "link_envio_escritorio_id_fkey";
            columns: ["escritorio_id"];
            isOneToOne: false;
            referencedRelation: "escritorio";
            referencedColumns: ["id"];
          },
        ];
      };
      lote: {
        Row: {
          clientes_novos: number;
          concluido_em: string | null;
          criado_em: string;
          criado_por: string | null;
          duplicadas: number;
          erro: string | null;
          escritorio_id: string;
          id: string;
          liberacao_de: string | null;
          lidas: number;
          link_envio_id: string | null;
          origem: Database["public"]["Enums"]["origem_lote"];
          quarentena: number;
          recebidas: number;
          recebidos: number;
          situacao: Database["public"]["Enums"]["situacao_lote"];
        };
        ComputedFields: never;
        Insert: {
          clientes_novos?: number;
          concluido_em?: string | null;
          criado_em?: string;
          criado_por?: string | null;
          duplicadas?: number;
          erro?: string | null;
          escritorio_id: string;
          id?: string;
          liberacao_de?: string | null;
          lidas?: number;
          link_envio_id?: string | null;
          origem: Database["public"]["Enums"]["origem_lote"];
          quarentena?: number;
          recebidas?: number;
          recebidos?: number;
          situacao?: Database["public"]["Enums"]["situacao_lote"];
        };
        Update: {
          clientes_novos?: number;
          concluido_em?: string | null;
          criado_em?: string;
          criado_por?: string | null;
          duplicadas?: number;
          erro?: string | null;
          escritorio_id?: string;
          id?: string;
          liberacao_de?: string | null;
          lidas?: number;
          link_envio_id?: string | null;
          origem?: Database["public"]["Enums"]["origem_lote"];
          quarentena?: number;
          recebidas?: number;
          recebidos?: number;
          situacao?: Database["public"]["Enums"]["situacao_lote"];
        };
        Relationships: [
          {
            foreignKeyName: "lote_escritorio_id_fkey";
            columns: ["escritorio_id"];
            isOneToOne: false;
            referencedRelation: "escritorio";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "lote_liberacao_de_fkey";
            columns: ["liberacao_de"];
            isOneToOne: false;
            referencedRelation: "quarentena";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "lote_link_envio_id_fkey";
            columns: ["link_envio_id"];
            isOneToOne: false;
            referencedRelation: "link_envio";
            referencedColumns: ["id"];
          },
        ];
      };
      membro: {
        Row: {
          criado_em: string;
          escritorio_id: string;
          nome_exibicao: string;
          papel: Database["public"]["Enums"]["papel"];
          usuario_id: string;
        };
        ComputedFields: never;
        Insert: {
          criado_em?: string;
          escritorio_id: string;
          nome_exibicao: string;
          papel: Database["public"]["Enums"]["papel"];
          usuario_id: string;
        };
        Update: {
          criado_em?: string;
          escritorio_id?: string;
          nome_exibicao?: string;
          papel?: Database["public"]["Enums"]["papel"];
          usuario_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "membro_escritorio_id_fkey";
            columns: ["escritorio_id"];
            isOneToOne: false;
            referencedRelation: "escritorio";
            referencedColumns: ["id"];
          },
        ];
      };
      mensagem: {
        Row: {
          agendada_para: string;
          assunto: string | null;
          canal: Database["public"]["Enums"]["canal_mensagem"] | null;
          chave_deduplicacao: string;
          contato_id: string | null;
          criada_em: string;
          destino_hash: string;
          destino_mascarado: string;
          enviada_em: string | null;
          erro: string | null;
          escritorio_id: string;
          id: string;
          id_externo: string | null;
          membro_usuario_id: string | null;
          situacao: Database["public"]["Enums"]["situacao_mensagem"];
          texto: string | null;
          texto_apagado_em: string | null;
          tipo: Database["public"]["Enums"]["tipo_mensagem"];
        };
        ComputedFields: never;
        Insert: {
          agendada_para?: string;
          assunto?: string | null;
          canal?: Database["public"]["Enums"]["canal_mensagem"] | null;
          chave_deduplicacao: string;
          contato_id?: string | null;
          criada_em?: string;
          destino_hash: string;
          destino_mascarado: string;
          enviada_em?: string | null;
          erro?: string | null;
          escritorio_id: string;
          id?: string;
          id_externo?: string | null;
          membro_usuario_id?: string | null;
          situacao?: Database["public"]["Enums"]["situacao_mensagem"];
          texto?: string | null;
          texto_apagado_em?: string | null;
          tipo: Database["public"]["Enums"]["tipo_mensagem"];
        };
        Update: {
          agendada_para?: string;
          assunto?: string | null;
          canal?: Database["public"]["Enums"]["canal_mensagem"] | null;
          chave_deduplicacao?: string;
          contato_id?: string | null;
          criada_em?: string;
          destino_hash?: string;
          destino_mascarado?: string;
          enviada_em?: string | null;
          erro?: string | null;
          escritorio_id?: string;
          id?: string;
          id_externo?: string | null;
          membro_usuario_id?: string | null;
          situacao?: Database["public"]["Enums"]["situacao_mensagem"];
          texto?: string | null;
          texto_apagado_em?: string | null;
          tipo?: Database["public"]["Enums"]["tipo_mensagem"];
        };
        Relationships: [
          {
            foreignKeyName: "mensagem_contato_id_fkey";
            columns: ["contato_id"];
            isOneToOne: false;
            referencedRelation: "contato_cliente";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "mensagem_escritorio_id_fkey";
            columns: ["escritorio_id"];
            isOneToOne: false;
            referencedRelation: "escritorio";
            referencedColumns: ["id"];
          },
        ];
      };
      nota: {
        Row: {
          assinatura: Database["public"]["Enums"]["assinatura_nota"];
          caminho_xml: string | null;
          chave: string;
          cliente_id: string;
          competencia: string;
          criado_em: string;
          emitida_em: string;
          escritorio_id: string;
          id: string;
          lida: NonNullable<Json>;
          lote_id: string | null;
          modelo: Database["public"]["Enums"]["modelo_nota"];
          numero: string;
          serie: string | null;
          situacao: Database["public"]["Enums"]["situacao_nota"];
          valor_total: number;
          versao_leitor: string;
          xml_apagado_em: string | null;
        };
        ComputedFields: never;
        Insert: {
          assinatura: Database["public"]["Enums"]["assinatura_nota"];
          caminho_xml?: string | null;
          chave: string;
          cliente_id: string;
          competencia: string;
          criado_em?: string;
          emitida_em: string;
          escritorio_id: string;
          id?: string;
          lida: NonNullable<Json>;
          lote_id?: string | null;
          modelo: Database["public"]["Enums"]["modelo_nota"];
          numero: string;
          serie?: string | null;
          situacao: Database["public"]["Enums"]["situacao_nota"];
          valor_total: number;
          versao_leitor: string;
          xml_apagado_em?: string | null;
        };
        Update: {
          assinatura?: Database["public"]["Enums"]["assinatura_nota"];
          caminho_xml?: string | null;
          chave?: string;
          cliente_id?: string;
          competencia?: string;
          criado_em?: string;
          emitida_em?: string;
          escritorio_id?: string;
          id?: string;
          lida?: NonNullable<Json>;
          lote_id?: string | null;
          modelo?: Database["public"]["Enums"]["modelo_nota"];
          numero?: string;
          serie?: string | null;
          situacao?: Database["public"]["Enums"]["situacao_nota"];
          valor_total?: number;
          versao_leitor?: string;
          xml_apagado_em?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "nota_cliente_do_escritorio";
            columns: ["escritorio_id", "cliente_id"];
            isOneToOne: false;
            referencedRelation: "cliente";
            referencedColumns: ["escritorio_id", "id"];
          },
          {
            foreignKeyName: "nota_cliente_id_fkey";
            columns: ["cliente_id"];
            isOneToOne: false;
            referencedRelation: "cliente";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nota_escritorio_id_fkey";
            columns: ["escritorio_id"];
            isOneToOne: false;
            referencedRelation: "escritorio";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nota_lote_id_fkey";
            columns: ["lote_id"];
            isOneToOne: false;
            referencedRelation: "lote";
            referencedColumns: ["id"];
          },
        ];
      };
      nota_faltando: {
        Row: {
          atualizada_em: string;
          baixada_por: string | null;
          cliente_id: string;
          competencia: string | null;
          criada_em: string;
          escritorio_id: string;
          id: string;
          modelo: Database["public"]["Enums"]["modelo_nota"] | null;
          motivo: Database["public"]["Enums"]["motivo_nota_faltando"] | null;
          numero_ate: number | null;
          numero_de: number | null;
          serie: string;
          situacao: Database["public"]["Enums"]["situacao_nota_faltando"];
          tipo: Database["public"]["Enums"]["tipo_nota_faltando"];
        };
        ComputedFields: never;
        Insert: {
          atualizada_em?: string;
          baixada_por?: string | null;
          cliente_id: string;
          competencia?: string | null;
          criada_em?: string;
          escritorio_id: string;
          id?: string;
          modelo?: Database["public"]["Enums"]["modelo_nota"] | null;
          motivo?: Database["public"]["Enums"]["motivo_nota_faltando"] | null;
          numero_ate?: number | null;
          numero_de?: number | null;
          serie?: string;
          situacao?: Database["public"]["Enums"]["situacao_nota_faltando"];
          tipo: Database["public"]["Enums"]["tipo_nota_faltando"];
        };
        Update: {
          atualizada_em?: string;
          baixada_por?: string | null;
          cliente_id?: string;
          competencia?: string | null;
          criada_em?: string;
          escritorio_id?: string;
          id?: string;
          modelo?: Database["public"]["Enums"]["modelo_nota"] | null;
          motivo?: Database["public"]["Enums"]["motivo_nota_faltando"] | null;
          numero_ate?: number | null;
          numero_de?: number | null;
          serie?: string;
          situacao?: Database["public"]["Enums"]["situacao_nota_faltando"];
          tipo?: Database["public"]["Enums"]["tipo_nota_faltando"];
        };
        Relationships: [
          {
            foreignKeyName: "nota_faltando_escritorio_id_cliente_id_fkey";
            columns: ["escritorio_id", "cliente_id"];
            isOneToOne: false;
            referencedRelation: "cliente";
            referencedColumns: ["escritorio_id", "id"];
          },
          {
            foreignKeyName: "nota_faltando_escritorio_id_fkey";
            columns: ["escritorio_id"];
            isOneToOne: false;
            referencedRelation: "escritorio";
            referencedColumns: ["id"];
          },
        ];
      };
      pendencia: {
        Row: {
          analise_id: string;
          atualizada_em: string;
          baixada_em: string | null;
          baixada_por: string | null;
          campo: string;
          causa_id: string;
          cliente_id: string;
          codigo: string;
          dados: NonNullable<Json>;
          declarado: string | null;
          detectada_em: string;
          escritorio_id: string;
          id: string;
          impacto_2027_centavos: number | null;
          impacto_centavos: number | null;
          item: number;
          motivo_ignorar: Database["public"]["Enums"]["motivo_ignorar"] | null;
          motor: string | null;
          nota_id: string;
          primeira_analise_id: string;
          severidade: Database["public"]["Enums"]["severidade_pendencia"];
          simulado: boolean;
          situacao: Database["public"]["Enums"]["situacao_pendencia"];
          unidade: string | null;
        };
        ComputedFields: never;
        Insert: {
          analise_id: string;
          atualizada_em?: string;
          baixada_em?: string | null;
          baixada_por?: string | null;
          campo?: string;
          causa_id: string;
          cliente_id: string;
          codigo: string;
          dados?: NonNullable<Json>;
          declarado?: string | null;
          detectada_em?: string;
          escritorio_id: string;
          id?: string;
          impacto_2027_centavos?: number | null;
          impacto_centavos?: number | null;
          item?: number;
          motivo_ignorar?: Database["public"]["Enums"]["motivo_ignorar"] | null;
          motor?: string | null;
          nota_id: string;
          primeira_analise_id: string;
          severidade: Database["public"]["Enums"]["severidade_pendencia"];
          simulado?: boolean;
          situacao?: Database["public"]["Enums"]["situacao_pendencia"];
          unidade?: string | null;
        };
        Update: {
          analise_id?: string;
          atualizada_em?: string;
          baixada_em?: string | null;
          baixada_por?: string | null;
          campo?: string;
          causa_id?: string;
          cliente_id?: string;
          codigo?: string;
          dados?: NonNullable<Json>;
          declarado?: string | null;
          detectada_em?: string;
          escritorio_id?: string;
          id?: string;
          impacto_2027_centavos?: number | null;
          impacto_centavos?: number | null;
          item?: number;
          motivo_ignorar?: Database["public"]["Enums"]["motivo_ignorar"] | null;
          motor?: string | null;
          nota_id?: string;
          primeira_analise_id?: string;
          severidade?: Database["public"]["Enums"]["severidade_pendencia"];
          simulado?: boolean;
          situacao?: Database["public"]["Enums"]["situacao_pendencia"];
          unidade?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "pendencia_analise_id_fkey";
            columns: ["analise_id"];
            isOneToOne: false;
            referencedRelation: "analise";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pendencia_causa_id_fkey";
            columns: ["causa_id"];
            isOneToOne: false;
            referencedRelation: "causa";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pendencia_escritorio_id_cliente_id_fkey";
            columns: ["escritorio_id", "cliente_id"];
            isOneToOne: false;
            referencedRelation: "cliente";
            referencedColumns: ["escritorio_id", "id"];
          },
          {
            foreignKeyName: "pendencia_escritorio_id_fkey";
            columns: ["escritorio_id"];
            isOneToOne: false;
            referencedRelation: "escritorio";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pendencia_nota_fkey";
            columns: ["escritorio_id", "nota_id"];
            isOneToOne: false;
            referencedRelation: "nota";
            referencedColumns: ["escritorio_id", "id"];
          },
          {
            foreignKeyName: "pendencia_primeira_analise_id_fkey";
            columns: ["primeira_analise_id"];
            isOneToOne: false;
            referencedRelation: "analise";
            referencedColumns: ["id"];
          },
        ];
      };
      plano: {
        Row: {
          ativo: boolean;
          codigo: string;
          limite_cnpjs: number;
          limite_pessoas: number | null;
          nome: string;
          ordem: number;
          preco_centavos: number | null;
          recursos: string[];
        };
        ComputedFields: never;
        Insert: {
          ativo?: boolean;
          codigo: string;
          limite_cnpjs: number;
          limite_pessoas?: number | null;
          nome: string;
          ordem: number;
          preco_centavos?: number | null;
          recursos?: string[];
        };
        Update: {
          ativo?: boolean;
          codigo?: string;
          limite_cnpjs?: number;
          limite_pessoas?: number | null;
          nome?: string;
          ordem?: number;
          preco_centavos?: number | null;
          recursos?: string[];
        };
        Relationships: [];
      };
      preferencia_resumo: {
        Row: {
          atualizada_em: string;
          email_ligado: boolean;
          escritorio_id: string;
          usuario_id: string;
          whatsapp_aceite_em: string | null;
          whatsapp_telefone: string | null;
        };
        ComputedFields: never;
        Insert: {
          atualizada_em?: string;
          email_ligado?: boolean;
          escritorio_id: string;
          usuario_id: string;
          whatsapp_aceite_em?: string | null;
          whatsapp_telefone?: string | null;
        };
        Update: {
          atualizada_em?: string;
          email_ligado?: boolean;
          escritorio_id?: string;
          usuario_id?: string;
          whatsapp_aceite_em?: string | null;
          whatsapp_telefone?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "preferencia_resumo_escritorio_id_usuario_id_fkey";
            columns: ["escritorio_id", "usuario_id"];
            isOneToOne: true;
            referencedRelation: "membro";
            referencedColumns: ["escritorio_id", "usuario_id"];
          },
        ];
      };
      quarentena: {
        Row: {
          caminho: string;
          chave: string | null;
          cnpj_emitente: string | null;
          escritorio_id: string;
          id: string;
          lote_id: string | null;
          motivo: Database["public"]["Enums"]["motivo_quarentena"];
          nome_arquivo: string;
          origem: Database["public"]["Enums"]["origem_lote"];
          recebido_em: string;
          resolucao: string | null;
          resolvido_em: string | null;
          resolvido_por: string | null;
        };
        ComputedFields: never;
        Insert: {
          caminho: string;
          chave?: string | null;
          cnpj_emitente?: string | null;
          escritorio_id: string;
          id?: string;
          lote_id?: string | null;
          motivo: Database["public"]["Enums"]["motivo_quarentena"];
          nome_arquivo: string;
          origem: Database["public"]["Enums"]["origem_lote"];
          recebido_em?: string;
          resolucao?: string | null;
          resolvido_em?: string | null;
          resolvido_por?: string | null;
        };
        Update: {
          caminho?: string;
          chave?: string | null;
          cnpj_emitente?: string | null;
          escritorio_id?: string;
          id?: string;
          lote_id?: string | null;
          motivo?: Database["public"]["Enums"]["motivo_quarentena"];
          nome_arquivo?: string;
          origem?: Database["public"]["Enums"]["origem_lote"];
          recebido_em?: string;
          resolucao?: string | null;
          resolvido_em?: string | null;
          resolvido_por?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "quarentena_escritorio_id_fkey";
            columns: ["escritorio_id"];
            isOneToOne: false;
            referencedRelation: "escritorio";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quarentena_lote_id_fkey";
            columns: ["lote_id"];
            isOneToOne: false;
            referencedRelation: "lote";
            referencedColumns: ["id"];
          },
        ];
      };
      relatorio: {
        Row: {
          apagado_em: string | null;
          arquivo_caminho: string | null;
          atualizado_em: string;
          cliente_id: string;
          competencia: string;
          criado_em: string;
          criado_por: string;
          dados: NonNullable<Json>;
          duracao_ms: number | null;
          escritorio_id: string;
          gerado_em: string | null;
          id: string;
          iniciado_em: string | null;
          linguagem: string;
          motivo_falha: string | null;
          paginas: number | null;
          recado: string | null;
          recado_origem: string | null;
          secoes: string[];
          situacao: Database["public"]["Enums"]["situacao_relatorio"];
          tamanho_bytes: number | null;
          versao_modelo: number;
          versao_regras: string;
        };
        ComputedFields: never;
        Insert: {
          apagado_em?: string | null;
          arquivo_caminho?: string | null;
          atualizado_em?: string;
          cliente_id: string;
          competencia: string;
          criado_em?: string;
          criado_por: string;
          dados: NonNullable<Json>;
          duracao_ms?: number | null;
          escritorio_id: string;
          gerado_em?: string | null;
          id?: string;
          iniciado_em?: string | null;
          linguagem: string;
          motivo_falha?: string | null;
          paginas?: number | null;
          recado?: string | null;
          recado_origem?: string | null;
          secoes: string[];
          situacao?: Database["public"]["Enums"]["situacao_relatorio"];
          tamanho_bytes?: number | null;
          versao_modelo: number;
          versao_regras: string;
        };
        Update: {
          apagado_em?: string | null;
          arquivo_caminho?: string | null;
          atualizado_em?: string;
          cliente_id?: string;
          competencia?: string;
          criado_em?: string;
          criado_por?: string;
          dados?: NonNullable<Json>;
          duracao_ms?: number | null;
          escritorio_id?: string;
          gerado_em?: string | null;
          id?: string;
          iniciado_em?: string | null;
          linguagem?: string;
          motivo_falha?: string | null;
          paginas?: number | null;
          recado?: string | null;
          recado_origem?: string | null;
          secoes?: string[];
          situacao?: Database["public"]["Enums"]["situacao_relatorio"];
          tamanho_bytes?: number | null;
          versao_modelo?: number;
          versao_regras?: string;
        };
        Relationships: [
          {
            foreignKeyName: "relatorio_escritorio_id_cliente_id_fkey";
            columns: ["escritorio_id", "cliente_id"];
            isOneToOne: false;
            referencedRelation: "cliente";
            referencedColumns: ["escritorio_id", "id"];
          },
          {
            foreignKeyName: "relatorio_escritorio_id_fkey";
            columns: ["escritorio_id"];
            isOneToOne: false;
            referencedRelation: "escritorio";
            referencedColumns: ["id"];
          },
        ];
      };
      resumo_codigo_whatsapp: {
        Row: {
          codigo_hash: string;
          criado_em: string;
          escritorio_id: string;
          expira_em: string;
          mensagem_id: string | null;
          tentativas: number;
          usuario_id: string;
          whatsapp_telefone: string;
        };
        ComputedFields: never;
        Insert: {
          codigo_hash: string;
          criado_em?: string;
          escritorio_id: string;
          expira_em: string;
          mensagem_id?: string | null;
          tentativas?: number;
          usuario_id: string;
          whatsapp_telefone: string;
        };
        Update: {
          codigo_hash?: string;
          criado_em?: string;
          escritorio_id?: string;
          expira_em?: string;
          mensagem_id?: string | null;
          tentativas?: number;
          usuario_id?: string;
          whatsapp_telefone?: string;
        };
        Relationships: [
          {
            foreignKeyName: "resumo_codigo_whatsapp_escritorio_id_usuario_id_fkey";
            columns: ["escritorio_id", "usuario_id"];
            isOneToOne: true;
            referencedRelation: "membro";
            referencedColumns: ["escritorio_id", "usuario_id"];
          },
          {
            foreignKeyName: "resumo_codigo_whatsapp_mensagem_id_fkey";
            columns: ["mensagem_id"];
            isOneToOne: false;
            referencedRelation: "mensagem";
            referencedColumns: ["id"];
          },
        ];
      };
      resumo_da_manha: {
        Row: {
          criado_em: string;
          dia: string;
          escritorio_id: string;
          id: string;
          mensagem_id: string | null;
          modelo: string | null;
          motivo_reserva: string | null;
          origem_texto: string;
          texto: string | null;
          usuario_id: string;
        };
        ComputedFields: never;
        Insert: {
          criado_em?: string;
          dia: string;
          escritorio_id: string;
          id?: string;
          mensagem_id?: string | null;
          modelo?: string | null;
          motivo_reserva?: string | null;
          origem_texto: string;
          texto?: string | null;
          usuario_id: string;
        };
        Update: {
          criado_em?: string;
          dia?: string;
          escritorio_id?: string;
          id?: string;
          mensagem_id?: string | null;
          modelo?: string | null;
          motivo_reserva?: string | null;
          origem_texto?: string;
          texto?: string | null;
          usuario_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "resumo_da_manha_escritorio_id_usuario_id_fkey";
            columns: ["escritorio_id", "usuario_id"];
            isOneToOne: false;
            referencedRelation: "membro";
            referencedColumns: ["escritorio_id", "usuario_id"];
          },
          {
            foreignKeyName: "resumo_da_manha_mensagem_id_fkey";
            columns: ["mensagem_id"];
            isOneToOne: false;
            referencedRelation: "mensagem";
            referencedColumns: ["id"];
          },
        ];
      };
      resumo_descadastro: {
        Row: {
          criado_em: string;
          escritorio_id: string;
          expira_em: string;
          token_hash: string;
          usado_em: string | null;
          usuario_id: string;
        };
        ComputedFields: never;
        Insert: {
          criado_em?: string;
          escritorio_id: string;
          expira_em: string;
          token_hash: string;
          usado_em?: string | null;
          usuario_id: string;
        };
        Update: {
          criado_em?: string;
          escritorio_id?: string;
          expira_em?: string;
          token_hash?: string;
          usado_em?: string | null;
          usuario_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "resumo_descadastro_escritorio_id_usuario_id_fkey";
            columns: ["escritorio_id", "usuario_id"];
            isOneToOne: false;
            referencedRelation: "membro";
            referencedColumns: ["escritorio_id", "usuario_id"];
          },
        ];
      };
      uso_ia: {
        Row: {
          chamadas: number;
          escritorio_id: string;
          mes: string;
          reservas: number;
          tokens_entrada: number;
          tokens_saida: number;
        };
        ComputedFields: never;
        Insert: {
          chamadas?: number;
          escritorio_id: string;
          mes: string;
          reservas?: number;
          tokens_entrada?: number;
          tokens_saida?: number;
        };
        Update: {
          chamadas?: number;
          escritorio_id?: string;
          mes?: string;
          reservas?: number;
          tokens_entrada?: number;
          tokens_saida?: number;
        };
        Relationships: [
          {
            foreignKeyName: "uso_ia_escritorio_id_fkey";
            columns: ["escritorio_id"];
            isOneToOne: false;
            referencedRelation: "escritorio";
            referencedColumns: ["id"];
          },
        ];
      };
      whatsapp_escritorio: {
        Row: {
          alertado_em: string | null;
          atualizado_em: string;
          caiu_em: string | null;
          canal_atendimento: string | null;
          confirmou_dedicado_em: string | null;
          escritorio_id: string;
          instancia: string;
          janela_fim: string;
          janela_inicio: string;
          numero_mascarado: string | null;
          resposta_automatica: string;
          segredo_id: string | null;
          situacao: Database["public"]["Enums"]["situacao_whatsapp"];
          teto_diario: number;
        };
        ComputedFields: never;
        Insert: {
          alertado_em?: string | null;
          atualizado_em?: string;
          caiu_em?: string | null;
          canal_atendimento?: string | null;
          confirmou_dedicado_em?: string | null;
          escritorio_id: string;
          instancia: string;
          janela_fim?: string;
          janela_inicio?: string;
          numero_mascarado?: string | null;
          resposta_automatica?: string;
          segredo_id?: string | null;
          situacao?: Database["public"]["Enums"]["situacao_whatsapp"];
          teto_diario?: number;
        };
        Update: {
          alertado_em?: string | null;
          atualizado_em?: string;
          caiu_em?: string | null;
          canal_atendimento?: string | null;
          confirmou_dedicado_em?: string | null;
          escritorio_id?: string;
          instancia?: string;
          janela_fim?: string;
          janela_inicio?: string;
          numero_mascarado?: string | null;
          resposta_automatica?: string;
          segredo_id?: string | null;
          situacao?: Database["public"]["Enums"]["situacao_whatsapp"];
          teto_diario?: number;
        };
        Relationships: [
          {
            foreignKeyName: "whatsapp_escritorio_escritorio_id_fkey";
            columns: ["escritorio_id"];
            isOneToOne: true;
            referencedRelation: "escritorio";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      aceitar_convite: { Args: { token: string }; Returns: string };
      aceitar_convite_da_conta_nova: {
        Args: { p_token: string; p_usuario: string };
        Returns: string;
      };
      apagar_quarentenas: { Args: { p_itens: string[] }; Returns: number };
      apagar_relatorio: { Args: { p_relatorio: string }; Returns: string };
      apagar_resumos_antigos: { Args: { p_dias: number }; Returns: number };
      avaliar_clientes_sem_nota: { Args: { p_competencia: string }; Returns: number };
      avisadas_recentemente: { Args: { p_contato: string; p_itens: Json }; Returns: number };
      avisos_sem_mensagem: {
        Args: { p_limite?: number };
        Returns: {
          aviso_id: string;
          criado_em: string;
          escritorio_id: string;
          id_requisicao: string;
        }[];
      };
      baixar_xml_da_nota: { Args: { p_nota: string }; Returns: string };
      buscar_classificacoes: { Args: { digitos?: string; palavras?: string[] }; Returns: Json };
      cabe_no_plano: { Args: { escritorio: string; o_que: string }; Returns: boolean };
      cadastrar_cliente_do_xml: {
        Args: {
          p_cnpj: string;
          p_escritorio: string;
          p_municipio_ibge?: string;
          p_nome_fantasia?: string;
          p_razao_social: string;
          p_regime?: Database["public"]["Enums"]["regime_cliente"];
          p_situacao_cadastral?: string;
          p_uf?: string;
        };
        Returns: {
          cliente_id: string;
          criado: boolean;
        }[];
      };
      caminho_da_exportacao: { Args: { p_exportacao: string }; Returns: string };
      caminho_do_relatorio: { Args: { p_relatorio: string }; Returns: string };
      canais_do_resumo: { Args: { p_escritorio: string; p_usuario: string }; Returns: Json };
      concluir_exportacao: { Args: { p_exportacao: string; p_tamanho: number }; Returns: boolean };
      concluir_relatorio: {
        Args: {
          p_caminho: string;
          p_dados?: Json;
          p_duracao_ms: number;
          p_paginas: number;
          p_relatorio: string;
          p_tamanho: number;
        };
        Returns: boolean;
      };
      confirmar_telefone_do_resumo: {
        Args: { p_codigo_hash: string; p_escritorio: string; p_usuario: string };
        Returns: string;
      };
      consumir_limite: {
        Args: { chave: string; janela_segundos: number; maximo: number };
        Returns: {
          permitido: boolean;
          reinicia_em: string;
          restante: number;
        }[];
      };
      contexto_da_analise: { Args: { p_nota: string }; Returns: Json };
      contexto_do_aviso: {
        Args: { p_cliente: string; p_contato: string; p_itens: Json };
        Returns: Json;
      };
      contexto_do_envio_do_aviso: { Args: { p_aviso: string }; Returns: Json };
      contexto_do_relatorio: { Args: { p_relatorio: string }; Returns: Json };
      convite_para_cadastro: {
        Args: { p_token: string };
        Returns: {
          email: string;
          escritorio_nome: string;
          expira_em: string;
          papel: Database["public"]["Enums"]["papel"];
          tem_conta: boolean;
        }[];
      };
      corrigir_causa: { Args: { p_causa: string }; Returns: number };
      corrigir_pendencia: { Args: { p_pendencia: string }; Returns: number };
      criar_aviso: {
        Args: {
          p_assunto: string;
          p_canal: Database["public"]["Enums"]["canal_mensagem"];
          p_cliente: string;
          p_contato: string;
          p_editado: boolean;
          p_id_requisicao: string;
          p_itens: Json;
          p_modelo: string;
          p_motivo_reserva: string;
          p_origem: string;
          p_texto: string;
        };
        Returns: string;
      };
      criar_descadastro_do_resumo: {
        Args: {
          p_escritorio: string;
          p_token_hash: string;
          p_usuario: string;
          p_validade_dias: number;
        };
        Returns: boolean;
      };
      criar_escritorio: {
        Args: { cnpj: string; nome: string; nome_exibicao: string };
        Returns: string;
      };
      criar_rascunho_do_relatorio: {
        Args: {
          p_cliente: string;
          p_competencia: string;
          p_dados: Json;
          p_linguagem: string;
          p_recado: string;
          p_recado_origem: string;
          p_secoes: string[];
          p_versao_regras: string;
        };
        Returns: {
          criado: boolean;
          id: string;
        }[];
      };
      dados_da_nota: { Args: { p_nota: string }; Returns: Json };
      descadastrar_do_resumo: { Args: { p_token_hash: string }; Returns: boolean };
      destinatarios_do_resumo: {
        Args: { p_dia: string };
        Returns: {
          email_ligado: boolean;
          escritorio_id: string;
          origem_texto: string;
          papel: Database["public"]["Enums"]["papel"];
          resumo_id: string;
          texto: string;
          usuario_id: string;
          whatsapp_ligado: boolean;
        }[];
      };
      detalhe_da_analise: { Args: { p_nota: string }; Returns: Json };
      detalhe_do_aviso: { Args: { p_aviso: string }; Returns: Json };
      detalhe_do_relatorio: { Args: { p_relatorio: string }; Returns: Json };
      devolver_exportacao: { Args: { p_exportacao: string }; Returns: boolean };
      editar_recado_do_relatorio: {
        Args: { p_recado: string; p_relatorio: string };
        Returns: boolean;
      };
      email_ja_recebido: {
        Args: { p_escritorio: string; p_id_mensagem_hash: string };
        Returns: boolean;
      };
      equipe_do_escritorio: {
        Args: Record<PropertyKey, never>;
        Returns: {
          desde: string;
          email: string;
          nome: string;
          papel: Database["public"]["Enums"]["papel"];
          usuario_id: string;
        }[];
      };
      exportacoes_orfas: {
        Args: { p_limite?: number };
        Returns: {
          caminho: string;
        }[];
      };
      exportacoes_para_gerar: {
        Args: { p_limite?: number };
        Returns: {
          escritorio_id: string;
          exportacao_id: string;
        }[];
      };
      falhar_exportacao: { Args: { p_erro: string; p_exportacao: string }; Returns: boolean };
      falhar_relatorio: { Args: { p_motivo: string; p_relatorio: string }; Returns: boolean };
      fila_adiar: { Args: { atraso_segundos: number; fila: string; id: number }; Returns: boolean };
      fila_apagar: { Args: { fila: string; id: number }; Returns: boolean };
      fila_arquivar: { Args: { fila: string; id: number }; Returns: boolean };
      fila_enviar: {
        Args: { atraso_segundos?: number; fila: string; mensagem: Json };
        Returns: number;
      };
      fila_ler: {
        Args: { fila: string; quantidade: number; visibilidade_segundos: number };
        Returns: {
          enfileirada_em: string;
          id: number;
          mensagem: Json;
          tentativas: number;
        }[];
      };
      fila_limpar_arquivo: { Args: { dias?: number }; Returns: number };
      gravar_analise: {
        Args: { p_analise: Json; p_escritorio: string; p_nota: string };
        Returns: Json;
      };
      gravar_nota: {
        Args: {
          p_assinatura: Database["public"]["Enums"]["assinatura_nota"];
          p_caminho_xml: string;
          p_chave: string;
          p_cliente: string;
          p_competencia: string;
          p_emitida_em: string;
          p_escritorio: string;
          p_id_requisicao: string;
          p_lida: Json;
          p_lote: string;
          p_modelo: Database["public"]["Enums"]["modelo_nota"];
          p_numero: string;
          p_serie: string;
          p_situacao: Database["public"]["Enums"]["situacao_nota"];
          p_valor_total: number;
          p_versao_leitor: string;
        };
        Returns: {
          criada: boolean;
          nota_id: string;
        }[];
      };
      gravar_resumo_do_dia: {
        Args: {
          p_dia: string;
          p_escritorio: string;
          p_modelo: string;
          p_motivo: string;
          p_origem: string;
          p_texto: string;
          p_usuario: string;
        };
        Returns: string;
      };
      guardar_codigo_do_resumo: {
        Args: {
          p_codigo_hash: string;
          p_escritorio: string;
          p_telefone: string;
          p_usuario: string;
          p_validade_minutos: number;
        };
        Returns: boolean;
      };
      ignorar_causa: {
        Args: { p_causa: string; p_motivo: Database["public"]["Enums"]["motivo_ignorar"] };
        Returns: number;
      };
      ignorar_nota_faltando: {
        Args: { p_aviso: string; p_motivo: Database["public"]["Enums"]["motivo_nota_faltando"] };
        Returns: number;
      };
      ignorar_pendencia: {
        Args: { p_motivo: Database["public"]["Enums"]["motivo_ignorar"]; p_pendencia: string };
        Returns: number;
      };
      iniciar_exportacao: { Args: { p_exportacao: string }; Returns: boolean };
      iniciar_relatorio: { Args: { p_relatorio: string }; Returns: boolean };
      liberar_quarentena: {
        Args: { p_id_requisicao: string; p_item: string; p_novo_lote: string };
        Returns: string;
      };
      ligar_aviso_a_mensagem: { Args: { p_aviso: string; p_mensagem: string }; Returns: boolean };
      ligar_codigo_do_resumo_a_mensagem: {
        Args: { p_escritorio: string; p_mensagem: string; p_usuario: string };
        Returns: boolean;
      };
      ligar_resumo_a_mensagem: { Args: { p_mensagem: string; p_resumo: string }; Returns: boolean };
      limpar_exportacoes: {
        Args: { p_limite?: number };
        Returns: {
          caminho: string;
          exportacao_id: string;
        }[];
      };
      limpar_relatorios: {
        Args: { p_limite?: number };
        Returns: {
          caminho: string;
          relatorio_id: string;
        }[];
      };
      listar_avisos: {
        Args: {
          p_causa: string;
          p_cliente: string;
          p_nota: string;
          p_pagina: number;
          p_por_pagina: number;
          p_situacao: string;
        };
        Returns: Json;
      };
      listar_causas: {
        Args: {
          p_cliente: string;
          p_codigo: string;
          p_competencia: string;
          p_id: string;
          p_ordem: string;
          p_pagina: number;
          p_por_pagina: number;
          p_responsavel: string;
          p_severidade: Database["public"]["Enums"]["severidade_pendencia"];
          p_simulado: boolean;
          p_situacao: Database["public"]["Enums"]["situacao_pendencia"];
        };
        Returns: Json;
      };
      listar_nota_faltando: {
        Args: {
          p_cliente: string;
          p_id: string;
          p_pagina: number;
          p_por_pagina: number;
          p_situacao: Database["public"]["Enums"]["situacao_nota_faltando"];
          p_tipo: Database["public"]["Enums"]["tipo_nota_faltando"];
        };
        Returns: Json;
      };
      listar_notas_analisadas: {
        Args: {
          p_chave: string;
          p_cliente: string;
          p_com_pendencia_aberta: boolean;
          p_competencia: string;
          p_modelo: Database["public"]["Enums"]["modelo_nota"];
          p_motivo: string;
          p_nota: string;
          p_numero: string;
          p_pagina: number;
          p_por_pagina: number;
          p_resultado: string;
        };
        Returns: Json;
      };
      listar_pendencias_da_causa: {
        Args: {
          p_causa: string;
          p_pagina: number;
          p_por_pagina: number;
          p_situacao: Database["public"]["Enums"]["situacao_pendencia"];
        };
        Returns: Json;
      };
      lote_enviado: {
        Args: { p_escritorio: string; p_id_requisicao: string; p_lote: string };
        Returns: boolean;
      };
      marcar_aviso_falhou: { Args: { p_aviso: string; p_motivo: string }; Returns: boolean };
      marcar_exportacoes_expiradas: { Args: { p_exportacoes: string[] }; Returns: number };
      marcar_relatorios_apagados: { Args: { p_relatorios: string[] }; Returns: number };
      marcar_xmls_apagados: { Args: { p_notas: string[] }; Returns: number };
      mensagem_apagar_texto_antigo: { Args: { dias?: number }; Returns: number };
      mensagem_do_aviso: { Args: { p_aviso: string }; Returns: string };
      montar_resumo_da_pessoa: {
        Args: { p_dia: string; p_escritorio: string; p_usuario: string };
        Returns: Json;
      };
      notas_sem_analise: {
        Args: { p_limite: number };
        Returns: {
          escritorio_id: string;
          nota_id: string;
        }[];
      };
      pedir_exportacao: {
        Args: { p_escritorio: string };
        Returns: {
          criado: boolean;
          id: string;
        }[];
      };
      pedir_geracao_do_relatorio: {
        Args: { p_id_requisicao: string; p_relatorio: string };
        Returns: Database["public"]["Enums"]["situacao_relatorio"];
      };
      pedir_reanalise: {
        Args: { p_cliente: string; p_competencia: string; p_id_requisicao: string; p_nota: string };
        Returns: number;
      };
      placar_dos_clientes: {
        Args: { p_cliente: string; p_competencia: string; p_responsavel: string };
        Returns: {
          abertas: number;
          avaliacao_abertas: number;
          avaliacao_corrigidas: number;
          avaliacao_discordancia: number;
          bloqueia_abertas: number;
          bloqueia_apontadas: number;
          causas_abertas: number;
          cliente_id: string;
          cliente_nome: string;
          com_problema: number;
          conformes: number;
          corrigidas: number;
          corrigir_abertas: number;
          corrigir_apontadas: number;
          fora_da_reforma: number;
          ignoradas: number;
          nao_apuradas: number;
          notas_conferidas: number;
          notas_faltando: number;
          responsavel_id: string;
          revisar_abertas: number;
          revisar_apontadas: number;
          sem_analise: number;
          simuladas: number;
          valor_conferido: number;
          valor_em_jogo_2027_centavos: number;
          valor_em_jogo_centavos: number;
        }[];
      };
      quarentena_por_motivo: {
        Args: { p_lotes: string[] };
        Returns: {
          lote_id: string;
          motivo: Database["public"]["Enums"]["motivo_quarentena"];
          total: number;
        }[];
      };
      quarentenas_vencidas: {
        Args: { p_limite?: number };
        Returns: {
          caminho: string;
          escritorio_id: string;
          quarentena_id: string;
        }[];
      };
      reabrir_causa: { Args: { p_causa: string }; Returns: number };
      reabrir_pendencia: { Args: { p_pendencia: string }; Returns: number };
      recalcular_numeracao: { Args: { p_limite: number }; Returns: number };
      receber_lote: {
        Args: {
          p_escritorio: string;
          p_id_mensagem_hash?: string;
          p_id_requisicao: string;
          p_link: string;
          p_lote: string;
          p_origem: Database["public"]["Enums"]["origem_lote"];
          p_remetente_mascarado?: string;
        };
        Returns: boolean;
      };
      registrar_assinaturas: {
        Args: {
          p_escritorio: string;
          p_notas: string[];
          p_valores: Database["public"]["Enums"]["assinatura_nota"][];
        };
        Returns: number;
      };
      registrar_cancelamento: { Args: { p_chave: string; p_escritorio: string }; Returns: boolean };
      registrar_cpf_exibido: { Args: { p_nota: string }; Returns: boolean };
      registrar_uso_ia: {
        Args: {
          entrada: number;
          escritorio: string;
          novas_chamadas: number;
          novas_reservas: number;
          saida: number;
        };
        Returns: undefined;
      };
      relatorios_orfaos: {
        Args: { p_limite?: number };
        Returns: {
          caminho: string;
        }[];
      };
      reservar_texto_ia: { Args: { escritorio: string; teto: number }; Returns: boolean };
      resumo_de_hoje: { Args: { p_escritorio: string }; Returns: Json };
      salvar_preferencia_do_resumo: {
        Args: { p_email_ligado: boolean; p_escritorio: string; p_retirar_whatsapp: boolean };
        Returns: {
          atualizada_em: string;
          email_ligado: boolean;
          escritorio_id: string;
          usuario_id: string;
          whatsapp_aceite_em: string | null;
          whatsapp_telefone: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "preferencia_resumo";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      salvar_simples_do_cliente: {
        Args: { p_aliquotas: Json; p_c_ativ_sn: string; p_cliente: string };
        Returns: boolean;
      };
      situacao_da_conta: {
        Args: { escritorio: string };
        Returns: Database["public"]["Enums"]["situacao_conta"];
      };
      trocar_apelido_entrada: { Args: { p_base?: string; p_escritorio: string }; Returns: string };
      trocar_tabelas_do_motor: {
        Args: { classificacoes: Json; nbs: Json; ncms: Json; versao: Json; vinculos: Json };
        Returns: boolean;
      };
      uso_do_plano: {
        Args: { escritorio: string };
        Returns: {
          cnpjs: number;
          pessoas: number;
        }[];
      };
      versoes_do_motor: { Args: { p_cliente: string; p_competencia: string }; Returns: Json };
      whatsapp_apagar_segredo: { Args: { escritorio: string }; Returns: undefined };
      whatsapp_guardar_segredo: { Args: { escritorio: string; segredo: string }; Returns: string };
      whatsapp_ler_segredo: {
        Args: { nome_da_instancia: string };
        Returns: {
          escritorio_id: string;
          segredo: string;
        }[];
      };
      xmls_vencidos: {
        Args: { p_limite?: number };
        Returns: {
          caminho_xml: string;
          escritorio_id: string;
          nota_id: string;
        }[];
      };
    };
    Enums: {
      assinatura_nota: "valida" | "invalida" | "ausente";
      canal_contato: "whatsapp" | "email";
      canal_mensagem: "whatsapp" | "email";
      enquadramento_cliente:
        | "lucro_real"
        | "lucro_presumido"
        | "real_ou_presumido"
        | "simples"
        | "simples_hibrido"
        | "mei";
      modelo_nota: "nfe" | "nfce" | "nfse";
      motivo_ignorar: "nao_se_aplica" | "risco_aceito" | "erro_do_conforma" | "outro";
      motivo_nota_faltando: "inutilizada" | "nao_emitida" | "outro";
      motivo_quarentena:
        | "assinatura_invalida"
        | "assinatura_ausente"
        | "cnpj_fora_da_carteira"
        | "cnpj_de_outro_cliente"
        | "nao_e_nota"
        | "fora_do_leiaute"
        | "arquivo_grande";
      origem_cliente: "manual" | "cnpj" | "xml";
      origem_lote: "upload" | "email" | "link";
      papel: "dono" | "analista" | "leitura";
      regime_cliente: "regular" | "simples" | "mei";
      resultado_analise: "conforme" | "com_pendencia" | "nao_apurado" | "fora_da_reforma";
      severidade_pendencia: "bloqueia" | "corrigir" | "revisar";
      situacao_aviso: "pedido" | "enfileirado" | "falhou";
      situacao_cliente: "ativo" | "pausado" | "arquivado";
      situacao_cobranca: "pendente" | "paga" | "vencida" | "estornada" | "cancelada";
      situacao_conta: "teste" | "ativa" | "atrasada" | "suspensa" | "cancelada";
      situacao_exportacao: "na_fila" | "gerando" | "pronta" | "falhou" | "expirada";
      situacao_lote: "aguardando_envio" | "na_fila" | "lendo" | "concluido" | "falhou";
      situacao_mensagem:
        "na_fila" | "enviada" | "entregue" | "lida" | "falhou" | "caiu_para_email" | "descartada";
      situacao_nota: "lida" | "cancelada" | "fora_da_reforma" | "recebida";
      situacao_nota_faltando: "aberta" | "chegou" | "ignorada";
      situacao_pendencia: "aberta" | "corrigida" | "ignorada" | "obsoleta";
      situacao_relatorio: "rascunho" | "na_fila" | "gerando" | "pronto" | "falhou";
      situacao_whatsapp: "desconectado" | "aguardando_qr" | "conectado" | "caiu";
      tipo_mensagem: "aviso_cliente" | "resumo_manha" | "pedido_notas" | "alerta" | "teste";
      tipo_nota_faltando: "numeracao" | "cliente_sem_nota";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      assinatura_nota: ["valida", "invalida", "ausente"],
      canal_contato: ["whatsapp", "email"],
      canal_mensagem: ["whatsapp", "email"],
      enquadramento_cliente: [
        "lucro_real",
        "lucro_presumido",
        "real_ou_presumido",
        "simples",
        "simples_hibrido",
        "mei",
      ],
      modelo_nota: ["nfe", "nfce", "nfse"],
      motivo_ignorar: ["nao_se_aplica", "risco_aceito", "erro_do_conforma", "outro"],
      motivo_nota_faltando: ["inutilizada", "nao_emitida", "outro"],
      motivo_quarentena: [
        "assinatura_invalida",
        "assinatura_ausente",
        "cnpj_fora_da_carteira",
        "cnpj_de_outro_cliente",
        "nao_e_nota",
        "fora_do_leiaute",
        "arquivo_grande",
      ],
      origem_cliente: ["manual", "cnpj", "xml"],
      origem_lote: ["upload", "email", "link"],
      papel: ["dono", "analista", "leitura"],
      regime_cliente: ["regular", "simples", "mei"],
      resultado_analise: ["conforme", "com_pendencia", "nao_apurado", "fora_da_reforma"],
      severidade_pendencia: ["bloqueia", "corrigir", "revisar"],
      situacao_aviso: ["pedido", "enfileirado", "falhou"],
      situacao_cliente: ["ativo", "pausado", "arquivado"],
      situacao_cobranca: ["pendente", "paga", "vencida", "estornada", "cancelada"],
      situacao_conta: ["teste", "ativa", "atrasada", "suspensa", "cancelada"],
      situacao_exportacao: ["na_fila", "gerando", "pronta", "falhou", "expirada"],
      situacao_lote: ["aguardando_envio", "na_fila", "lendo", "concluido", "falhou"],
      situacao_mensagem: [
        "na_fila",
        "enviada",
        "entregue",
        "lida",
        "falhou",
        "caiu_para_email",
        "descartada",
      ],
      situacao_nota: ["lida", "cancelada", "fora_da_reforma", "recebida"],
      situacao_nota_faltando: ["aberta", "chegou", "ignorada"],
      situacao_pendencia: ["aberta", "corrigida", "ignorada", "obsoleta"],
      situacao_relatorio: ["rascunho", "na_fila", "gerando", "pronto", "falhou"],
      situacao_whatsapp: ["desconectado", "aguardando_qr", "conectado", "caiu"],
      tipo_mensagem: ["aviso_cliente", "resumo_manha", "pedido_notas", "alerta", "teste"],
      tipo_nota_faltando: ["numeracao", "cliente_sem_nota"],
    },
  },
} as const;
