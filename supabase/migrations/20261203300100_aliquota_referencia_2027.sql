-- Referência nacional de 2027 para o "valor em jogo em 2027" (spec 004, decisão 8), que é simulado.
-- Provisória: o Senado fixa a CBS de 2027 por resolução; se fixar outro valor, uma migração nova
-- fecha esta vigência e abre a oficial. 2028 fica de fora até haver cálculo para ele.
insert into public.aliquota_referencia (vigencia_inicio, vigencia_fim, uf, municipio_ibge, cbs, ibs_estadual, ibs_municipal, fonte)
values (
  '2027-01-01',
  '2027-12-31',
  null,
  null,
  11.2,
  0.05,
  0.05,
  'TCU, Acórdão 2933/2026: CBS de referência de 11,3%, menos 0,1 ponto em 2027 (LC 214/2025). '
    || 'IBS de 0,05% estadual e 0,05% municipal em 2027 (EC 132/2023). Provisória até a resolução do Senado.'
);
