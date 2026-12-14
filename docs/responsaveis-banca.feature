# language: pt
Funcionalidade: Gerenciar responsáveis da banca
  Cenário: Editar uma conta vinculada a eventos
    Dado que sou coordenador e há um responsável vinculado a um evento
    Quando salvo nome, e-mail e WhatsApp válidos
    Então a lista mostra os dados atualizados e o vínculo permanece

  Cenário: Impedir o uso de um e-mail já cadastrado
    Dado que sou coordenador e outra conta já usa o e-mail informado
    Quando tento salvar a alteração
    Então o sistema informa o conflito e preserva os dados originais

  Cenário: Excluir uma conta
    Dado que sou coordenador e há um responsável vinculado a eventos
    Quando confirmo a exclusão
    Então a conta e os vínculos são removidos
    E os eventos permanecem cadastrados

  Cenário: Cancelar a exclusão
    Dado que sou coordenador e solicitei a exclusão de uma conta
    Quando cancelo a confirmação
    Então a conta e seus vínculos permanecem cadastrados

  Cenário: Proteger contas compartilhadas
    Dado que um responsável está vinculado a eventos de duas coordenações
    Quando um desses coordenadores consulta a lista
    Então a conta aparece somente para leitura
    E a API impede alterações e exclusão dessa conta

  Cenário: Remover o gerenciamento do perfil master
    Dado que sou master
    Quando acesso o sistema
    Então não vejo o menu de responsáveis da banca
    E não posso listar, cadastrar, editar ou excluir responsáveis pela API
