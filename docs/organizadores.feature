# language: pt
Funcionalidade: Escolher o órgão ou a banca de um evento
  Cenário: ✅ [SO-ORG-01] Reutilizar uma banca
    Dado que sou coordenador e tenho um evento com a banca "Fundação Regional"
    Quando digito "fundacao reg" no campo de organizador de outro evento
    Então posso selecionar "Fundação Regional"

  Cenário: ⚠️ [SO-ORG-02] Informar uma banca ausente ou sem acesso às sugestões
    Dado que a banca desejada não aparece nas sugestões
    Quando digito o nome e salvo o evento
    Então o evento registra o nome informado
    E a próxima consulta bem-sucedida inclui o nome para esse coordenador

  Cenário: ❌ [SO-ORG-03] Restringir nomes particulares
    Dado que somente outro coordenador cadastrou uma banca fora do catálogo inicial
    Quando consulto as sugestões
    Então essa banca não aparece na minha lista
