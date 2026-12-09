import { CORES_DA_MARCA } from "../model/documentos";

export function SeletorDeCor({
  valor,
  aoEscolher,
  desabilitado = false,
}: {
  valor: string | null;
  aoEscolher: (hex: string) => void;
  desabilitado?: boolean;
}) {
  return (
    <fieldset className="flex flex-col gap-2" disabled={desabilitado}>
      <legend className="mb-1 text-sm font-semibold">Cor da marca</legend>
      <div className="flex flex-wrap gap-2.5">
        {CORES_DA_MARCA.map((cor) => {
          const ativa = valor?.toLowerCase() === cor.hex.toLowerCase();
          return (
            <button
              key={cor.hex}
              type="button"
              aria-label={cor.nome}
              aria-pressed={ativa}
              onClick={() => aoEscolher(cor.hex)}
              className={`size-11 cursor-pointer rounded-bloco border-[3px] shadow-[inset_0_0_0_2px_#fff] disabled:cursor-not-allowed disabled:opacity-60 ${
                ativa ? "border-texto" : "border-transparent"
              }`}
              style={{ background: cor.hex }}
            />
          );
        })}
      </div>
    </fieldset>
  );
}
