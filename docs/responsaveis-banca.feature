# language: pt
Funcionalidade: Gerenciar responsáveis da banca
  Cenário: Editar uma conta vinculada a eventos
    Dado que sou master e há um responsável vinculado a um evento
    Quando salvo nome, e-mail e WhatsApp válidos
    Então a lista mostra os dados atualizados e o vínculo permanece

  Cenário: Impedir o uso de um e-mail já cadastrado
    Dado que sou master e outra conta já usa o e-mail informado
    Quando tento salvar a alteração
    Então o sistema informa o conflito e preserva os dados originais

  Cenário: Excluir uma conta
    Dado que sou master e há um responsável vinculado a eventos
    Quando confirmo a exclusão
    Então a conta e os vínculos são removidos
    E os eventos permanecem cadastrados

  Cenário: Cancelar a exclusão
    Dado que sou master e solicitei a exclusão de uma conta
    Quando cancelo a confirmação
    Então a conta e seus vínculos permanecem cadastrados
