begin;
select plan(5);

-- A linha nacional de 2027 vem da migração (provisória até a resolução do Senado).
select is(privado.referencia_vigente('2027-03-01', 'MG', '3106200')->>'cbs', '11.2000', '2027: CBS de 11,3% menos 0,1 ponto');
select is(privado.referencia_vigente('2027-03-01', 'MG', '3106200')->>'ibsEstadual', '0.0500', '2027: IBS estadual de 0,05%');
select is(privado.referencia_vigente('2027-03-01', 'MG', '3106200')->>'ibsMunicipal', '0.0500', '2027: IBS municipal de 0,05%');
select is(privado.referencia_vigente('2028-01-01', 'MG', '3106200'), null, '2028 ainda não tem referência');
select ok(
  (select fonte from public.aliquota_referencia where vigencia_inicio = '2027-01-01' and uf is null and municipio_ibge is null) like '%Acórdão 2933/2026%',
  'a fonte cita o acórdão do TCU');

select * from finish();
rollback;
