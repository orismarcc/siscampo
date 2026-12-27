-- Três bens foram salvos com o valor mil vezes menor, pela leitura errada do ponto de milhar no formulário.
-- Valores confirmados pelo responsável em 27/12/2026. Só muda quem ainda está com o valor errado.
update public.patrimony p set value = v.certo
  from (values
    ('7deb2d42-c15c-43bb-bc1f-85fad37f5656'::uuid, 778.10, 778100.00),
    ('0c3c8ed4-5033-4da7-8684-bbae476d6a45'::uuid, 47.45, 47450.00),
    ('3a7ecab1-98cc-43c2-a4db-afd62fcfd890'::uuid, 14.78, 14780.00)
  ) v(id, errado, certo)
 where p.id = v.id and p.value = v.errado;
