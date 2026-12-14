# Revisão das regras de negócio de Gestão de Concursos

14 de dezembro de 2026 · Diagnóstico anterior às correções

As evidências e referências de linha abaixo descrevem a versão analisada antes da implementação. Consulte as [regras em vigor](../README.md#escalas-pagamentos-e-histórico) e o [guia de atualização](../backend/README.md#atualização-do-histórico-de-eventos).

| Itens | Decisão aplicada |
|---|---|
| 1–4 | Desligamento transacional, registro dos valores na confirmação, histórico de pagamentos, estornos e versões das conferências. |
| 5–7 | Proteção do cadastro compartilhado, cobertura mensal pela competência vigente e bloqueio da alteração de cobrança quitada. |
| 8–12 | Revalidação da escala, troca de oferta pendente, bloqueio de convite e aceite no encerramento, registro de respostas, alerta interno de recusa e função remunerada explícita. |
| 13–17 | Uma alocação por evento. Função obrigatória em novos convites. O roteiro identifica o público do aviso e acompanha treinamento ou presença. Convites têm consulta própria. Operações sem volumes dispensam os passos de malotes ao encerrar. Documentação e contratos locais revisados. |

## Diagnóstico original

Comparei os fluxos Angular, serviços NestJS, consultas Prisma, [modelo de dados](../backend/prisma/schema.prisma), [README](../README.md), contratos em docs e [requisitos da fábrica](../../Minha-Fabrica-Software/documentos/01-requisitos-concurso.md). A implementação local contém decisões mais recentes que alguns requisitos. Separei essas divergências dos comportamentos que podem causar perda de dados ou inconsistência. Os cenários de validação abaixo são propostas de teste. Não houve simulação em produção, consulta a dados reais nem disparos externos.

## Prioridade imediata

### 1. Remover um assistente da equipe pode manter o acesso ao evento

A designação exige participação. A remoção em Equipe apaga alocação e participação, mas a designação tem vínculo direto com usuário e evento. A consulta de acesso continua aceitando essa designação. A recusa de presença já remove ambos. A exclusão de dados também pode deixar esse vínculo quando outro coordenador mantém a conta.

**Correção proposta.** Revogar a designação e os andares na mesma transação de desligamento. Verificar designações existentes sem participação antes de corrigir a base. Preservar a ação inversa de retirar apenas a função de assistente.

**Aceite.** Remover um assistente de A mantendo sua participação em B. Ele perde a gestão de A imediatamente e conserva os vínculos de B.

[Evidência da remoção](../backend/src/services/events.service.ts#L1123) · [Escopo](../backend/src/repositories/access.repository.ts#L193) · [Privacidade](../backend/src/services/privacy.service.ts#L64) · [Recusa](../backend/src/services/event-rsvp.service.ts#L189)

### 2. O valor pago pode mudar retroativamente

O pagamento registra um indicador e um comprovante opcional. O relatório calcula o valor usando a função e o adicional atuais. Uma pessoa paga com base em R$ 150 pode passar a aparecer com R$ 180 após editar a função, sem novo pagamento. Desalocá-la pode fazer o valor desaparecer ou voltar ao da função convidada.

**Correção proposta.** Registrar valor base, adicional, total, função, data e responsável ao confirmar. Registrar estornos separadamente. Não presumir que o preço atual corresponda a pagamentos históricos sem evidência.

**Aceite.** Alterar a remuneração e a alocação depois de pagar. Relatório e recibo histórico devem manter os valores originais.

[Pagamento](../backend/src/services/events.service.ts#L1341) · [Edição da função](../backend/src/services/events.service.ts#L674) · [Cálculo](../frontend/src/app/features/payments/pages/payments.component.ts#L57)

### 3. Remoção da equipe ou recusa pode apagar comprovantes

O comprovante depende da participação com exclusão em cascata. A remoção manual e a recusa de presença excluem a participação sem verificar pagamento. A confirmação exibida em Equipe menciona apenas alocações. Uma recusa antes da prova pode atingir alguém já pago, pois o pagamento não exige o início da operação.

**Correção proposta.** Separar desligamento operacional de exclusão financeira. Até definir a política de retenção, encaminhar casos com pagamento ou comprovante para conciliação e preservar a resposta do participante. Tratar pedidos de exclusão de dados em fluxo próprio.

**Aceite.** Com pagamento e anexo registrados, remover ou recusar a participação e verificar que o histórico financeiro continua conciliável.

[Comprovante](../backend/prisma/schema.prisma#L360) · [Confirmação exibida](../frontend/src/app/features/operations/components/team.component.ts#L290) · [Recusa](../backend/src/services/event-rsvp.service.ts#L178)

### 4. Correção de malote substitui a evidência anterior

A US-011, item 9, exige preservar registros anteriores. A edição atual atualiza a mesma linha, inclusive foto, lacre e ocorrência. O campo de atualização muda, mas a operação não registra um novo autor da correção. Isso também vale após o encerramento.

**Correção proposta.** Acrescentar revisão vinculada à conferência original com autor, data e justificativa. Usar a revisão vigente nos indicadores e disponibilizar as anteriores para consulta.

**Aceite.** Dois usuários registram e corrigem a mesma conferência. Fotos, justificativas e autores das duas versões permanecem consultáveis.

[Validação](../backend/src/services/events.service.ts#L1484) · [Gravação](../backend/src/repositories/mailbags.repository.ts#L48)

## Alta prioridade

| Tema | Comportamento observado e impacto | Ação e teste recomendado |
|---|---|---|
| 5. Cadastro compartilhado | O [coordenador](../backend/src/services/participants.service.ts#L119) edita [e-mail, CPF, telefone e Pix da conta global](../backend/src/repositories/participants.repository.ts#L189). Uma alteração pode repercutir nos eventos de outro coordenador. | Definir quem confirma mudanças de identidade e Pix. Testar uma conta compartilhada entre duas coordenações e o efeito no login e nos pagamentos. |
| 6. Mensalidade | A [última fatura paga](../backend/src/repositories/master.repository.ts#L213) define o acesso pelo maior fim de período. A [validação](../backend/src/middlewares/auth.guard.ts#L53) não compara o início. Pagar fevereiro com janeiro em aberto pode liberar janeiro. | Se a cobertura for mensal, exigir um período pago que contenha a data atual. Testar lacunas, antecipação, estorno e VIP. |
| 7. Cobrança quitada | [Gerar novamente a mesma competência](../backend/src/repositories/master.repository.ts#L269) atualiza valor e observação mesmo quando já existe pagamento, mantendo a baixa. | Bloquear a alteração de cobrança quitada ou registrar ajuste. Validar uma segunda emissão com valor diferente. |
| 8. Conflito de horários | A [alocação](../backend/src/services/events.service.ts#L1194) verifica sobreposição, mas a [edição da agenda](../backend/src/services/events.service.ts#L200) não repete a verificação. A [consulta](../backend/src/repositories/team.repository.ts#L6) considera apenas quem tem alocação em ambiente, excluindo assistentes sem sala. | Revalidar todos os dias ao alterar a agenda. Testar duas escalas válidas que passam a coincidir. Decidir se assistência também ocupa horário. |
| 9. Convite desatualizado | O [aceite](../backend/src/services/event-invitations.service.ts#L44) rejeita função ou valor alterado. O [reenvio](../backend/src/services/events.service.ts#L758) continua bloqueado pelo convite válido por até 72 horas. | Permitir substituir a oferta invalidando o link anterior. Testar alteração antes do aceite e entrega da nova oferta. |
| 10. Evento encerrado | [Convite](../backend/src/services/events.service.ts#L713) e [aceite](../backend/src/services/event-invitations.service.ts#L32) não verificam o estado operacional. A [confirmação de presença](../backend/src/services/event-notices.service.ts#L78) exige evento não iniciado. Um link ainda válido pode incluir alguém após o encerramento. | Definir a janela de recrutamento. Recomenda-se bloquear encerrados e decidir sobre substituições em andamento. Testar um link emitido antes do fechamento. |
| 11. Recusa sem histórico de resposta | A [resposta negativa](../backend/src/services/event-rsvp.service.ts#L178) remove a participação. A rotina não registra um alerta de reposição para a coordenação. O [campo de confirmação](../backend/src/repositories/event-rsvp.repository.ts#L158) guarda o dia da prova, não o instante da resposta previsto na US-014. | Registrar decisão e horário separadamente da presença efetiva. Notificar a coordenação uma vez por recusa e indicar a vaga liberada. |
| 12. Função de assistente e remuneração | Ao [designar assistente](../backend/src/services/events.service.ts#L887), a alocação é removida. O [relatório](../frontend/src/app/features/payments/pages/payments.component.ts#L57) prioriza a antiga função convidada e depois tenta identificar a função de assistente pelo nome ou pela única função de andar. | Vincular explicitamente a função remunerada à designação. Testar alguém convidado como fiscal que muda para assistente. |

## Compatibilidade e redundâncias

| Tema | Diagnóstico | Recomendação |
|---|---|---|
| 13. Escala única ou múltipla | US-004, item 8, e README mencionam funções em ambientes diferentes. O [banco](../backend/prisma/schema.prisma#L370) e o [serviço](../backend/src/services/events.service.ts#L1190) limitam a uma alocação por participação, inclusive em eventos de vários dias. | Confirmar se a unidade é evento, dia ou turno. Se for por evento, corrigir os textos. Se for por turno, rever também conflito, relatórios e remuneração. |
| 14. Convite com ou sem função | A [janela](../frontend/src/app/features/operations/components/team-invitation.component.ts) exige função, mas o [DTO](../backend/src/models/invitation.dto.ts#L3) mantém o campo opcional. | Definir se o convite genérico é legado suportado antes de restringir a API. |
| 15. Avisos e roteiro | A tela centraliza quatro opções. O [roteiro](../backend/src/utils/coordination-actions.ts#L54) só considera o último envio de treinamento ou presença. Um envio para uma única pessoa pode concluir o passo genérico. O pré-cadastro abre o WhatsApp sem confirmação automática de entrega. | Explicitar tipo e público exigidos no passo. Distinguir mensagem aberta, envio confirmado e aceite. Não contabilizar cópia como envio. |
| 16. Malotes sem volumes | A [operação](../backend/src/services/events.service.ts#L1572) pode ser encerrada com lista vazia, mas o [passo automático](../backend/src/utils/coordination-actions.ts#L50) exige pelo menos um malote. | Definir se zero volumes é válido. Se for, prever “não se aplica”. Se não for, bloquear o encerramento com explicação. |
| 17. Documentação de Avisos | O [README](../README.md#L65) ainda indica Equipe. Também trata a confirmação por link como pendente na linha 97. O [contrato de modelos](avisos.openapi.yaml#L130) omite invitation e registration aceitos pelo [DTO](../backend/src/models/notices.dto.ts#L24). A US-014 prevê e-mail um dia antes e o produto usa WhatsApp com antecedência configurável. | Atualizar documentação e requisitos. Manter o endpoint de envio manual restrito a training e rsvp enquanto os convites usarem fluxos próprios. |

## O que manter separado

- **Participantes e Equipe** representam cadastro reutilizável e vínculo com um evento. Retirar alguém da lista, retirar da equipe e excluir dados precisam de mensagens distintas.
- **Convite, confirmação antecipada e presença no dia** respondem a perguntas diferentes. Aceitar a oferta não comprova comparecimento.
- **Pré-cadastro e convite ao evento** podem compartilhar a tela. O primeiro coleta dados e o segundo cria um vínculo após aceite.
- **Mensalidade e pagamento de equipe** têm pagadores, beneficiários e regras diferentes.
- **Quantitativo da banca e presença da equipe** medem candidatos e trabalhadores, respectivamente. O envio de totais à banca possui controle próprio por destinatário em [count-report.service.ts](../backend/src/services/count-report.service.ts#L49).

## Sequência sugerida

1. Tratar desligamento de assistentes e preservação de comprovantes e malotes. Identificar registros afetados antes de qualquer migração.
2. Definir a remuneração histórica, a titularidade dos dados compartilhados e a cobertura mensal. Criar testes de regressão com duas coordenações e dois eventos.
3. Ajustar agenda, substituição de convites, recusa e reposição. Validar os estados antes, durante e depois do evento.
4. Alinhar roteiro, textos, contratos e manual às decisões aprovadas.

A análise cobre os fluxos principais do código local. Não certifica o funcionamento ponta a ponta de Google Forms, SMTP, Evolution API, geração de PDF, tarefas agendadas ou estados de uma base implantada.
