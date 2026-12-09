import type { ConviteParaEnviar } from "@/server/portas";

const ROTULO_DO_PAPEL = { dono: "dono", analista: "analista", leitura: "leitura" } as const;

const escapar = (texto: string) =>
  texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const dataBrasileira = (data: Date) =>
  new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: "America/Sao_Paulo" }).format(
    data,
  );

const CADASTRO_PELO_LINK =
  "Se ainda não tem conta no Conforma, você cria o seu acesso por ele, com este e-mail; se já tem, é só entrar.";

/** Texto em português do e-mail de convite. O nome do escritório é digitado por gente: vai escapado no HTML. */
export function montarEmailDeConvite(convite: ConviteParaEnviar) {
  const papel = ROTULO_DO_PAPEL[convite.papel];
  const validade = dataBrasileira(convite.expiraEm);
  const assunto = `Convite para entrar em ${convite.escritorioNome} no Conforma`;
  const texto = [
    "Olá,",
    "",
    `${convite.escritorioNome} convidou você para a equipe no Conforma, com o papel de ${papel}.`,
    "",
    `Para entrar na equipe, abra o link abaixo. ${CADASTRO_PELO_LINK}`,
    convite.link,
    "",
    `O link vale até ${validade} e só pode ser usado uma vez. Se você não esperava este e-mail, pode ignorá-lo.`,
  ].join("\n");
  const html = [
    "<p>Olá,</p>",
    `<p><strong>${escapar(convite.escritorioNome)}</strong> convidou você para a equipe no Conforma, com o papel de ${papel}.</p>`,
    `<p>Para entrar na equipe, abra o link abaixo. ${CADASTRO_PELO_LINK}<br><a href="${escapar(convite.link)}">${escapar(convite.link)}</a></p>`,
    `<p>O link vale até ${validade} e só pode ser usado uma vez. Se você não esperava este e-mail, pode ignorá-lo.</p>`,
  ].join("\n");
  return { assunto, texto, html };
}
