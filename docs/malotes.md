# Reinício das conferências de malotes

O usuário autenticado deve ter acesso ao evento. Durante a operação, o POST em `/api/v1/events/:id/mailbags/restart/:stage` arquiva as conferências da etapa, incluindo suas correções. O corpo JSON contém `checkIds`, a lista dos IDs de todas as versões ativas daquela etapa retornadas pelo GET de malotes. O resultado HTTP 201 contém `count`, a quantidade de versões arquivadas.

- `FECHAMENTO` reinicia o envio e mantém o recebimento.
- `ABERTURA` reinicia o recebimento. Havendo envios ativos, reinicie o envio primeiro.

Etapa inválida ou operação fora de andamento retorna 400. Envios ativos impedindo reinício do recebimento, etapa vazia ou lista desatualizada retornam 409. O arquivamento registra a data e o responsável na mesma transação.

O GET em `/api/v1/events/:id/mailbags` retorna apenas conferências ativas. Use `?archived=true` para consultar as arquivadas, inclusive fotos, data do reinício (`archivedAt`) e identificador do responsável (`archivedBy`). Conferências arquivadas ficam disponíveis somente para leitura e não contam no roteiro ou na conclusão da operação.

## Uso de malotes por evento

O coordenador define “Usar malotes” ao cadastrar ou editar cada evento. O POST em `/api/v1/events` e o PUT em `/api/v1/events/:id` aceitam o booleano `mailbagsEnabled`. Quando omitido, o campo começa habilitado no cadastro e mantém o valor anterior na edição.

Desativar a opção oculta os controles e retira as tarefas de malotes do modelo de roteiro. O histórico e os passos já cadastrados são preservados. As operações de malotes ficam indisponíveis para a equipe do evento. Se houver conferências pendentes, reative a opção e conclua as conferências antes de encerrar a operação.
