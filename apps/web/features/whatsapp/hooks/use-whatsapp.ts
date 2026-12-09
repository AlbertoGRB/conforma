import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import {
  atualizarConfigWhatsapp,
  buscarConfigWhatsapp,
  buscarQr,
  conectarWhatsapp,
  desconectarWhatsapp,
  enviarTeste,
  listarMensagens,
} from "../api/whatsapp";
import { CHAVES_DO_WHATSAPP, qrExpirou, type FiltrosDoHistorico } from "../model/whatsapp";

const INTERVALO_DO_QR = 3000;

export function useConfigWhatsapp() {
  return useQuery({
    queryKey: CHAVES_DO_WHATSAPP.config,
    queryFn: ({ signal }) => buscarConfigWhatsapp(signal),
  });
}

/**
 * Pergunta pelo código a cada poucos segundos até conectar ou o código expirar. Ao conectar,
 * a configuração é recarregada e a tela troca sozinha.
 */
export function useQrCode(ligado: boolean) {
  const cliente = useQueryClient();
  const consulta = useQuery({
    queryKey: CHAVES_DO_WHATSAPP.qr,
    queryFn: ({ signal }) => buscarQr(signal),
    enabled: ligado,
    refetchInterval: (q) => {
      const dados = q.state.data;
      if (!dados) return INTERVALO_DO_QR;
      if ("situacao" in dados) return false;
      return qrExpirou(dados, Date.now()) ? false : INTERVALO_DO_QR;
    },
  });

  const conectou = Boolean(consulta.data && "situacao" in consulta.data);
  useEffect(() => {
    if (conectou) void cliente.invalidateQueries({ queryKey: CHAVES_DO_WHATSAPP.config });
  }, [conectou, cliente]);

  return consulta;
}

export function useConectarWhatsapp() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: conectarWhatsapp,
    onSuccess: (qr) => {
      cliente.setQueryData(CHAVES_DO_WHATSAPP.qr, qr);
      return cliente.invalidateQueries({ queryKey: CHAVES_DO_WHATSAPP.config });
    },
  });
}

export function useAtualizarConfigWhatsapp() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: atualizarConfigWhatsapp,
    onSuccess: () => cliente.invalidateQueries({ queryKey: CHAVES_DO_WHATSAPP.config }),
  });
}

export function useDesconectarWhatsapp() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: desconectarWhatsapp,
    onSuccess: () => {
      cliente.removeQueries({ queryKey: CHAVES_DO_WHATSAPP.qr });
      return cliente.invalidateQueries({ queryKey: CHAVES_DO_WHATSAPP.config });
    },
  });
}

export function useEnviarTeste() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: enviarTeste,
    // O teste cai no histórico de envios.
    onSuccess: () => cliente.invalidateQueries({ queryKey: ["whatsapp", "mensagens"] }),
  });
}

export function useMensagens(filtros: FiltrosDoHistorico) {
  return useQuery({
    queryKey: CHAVES_DO_WHATSAPP.mensagens(filtros),
    queryFn: ({ signal }) => listarMensagens(filtros, signal),
    placeholderData: keepPreviousData,
  });
}
