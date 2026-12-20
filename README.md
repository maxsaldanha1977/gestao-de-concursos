# Gestão de Concursos

Aplicação para planejar eventos, cadastrar locais e espaços, escalar equipes e acompanhar a operação. O documento de requisitos de referência está em `documentos/01-requisitos-concurso.md` no repositório de especificações.

## Executar com Docker

1. Copie `.env.example` para `.env`. Gere valores diferentes com `openssl rand -hex 32` para `JWT_SECRET`, `EVOLUTION_API_KEY` e `EVOLUTION_DATABASE_PASSWORD`. Preencha `MASTER_EMAIL` e `MASTER_PASSWORD` com as credenciais iniciais do perfil master.
2. Configure o SMTP para os e-mails de participantes e os comprovantes.
3. Execute `docker compose up -d --wait`. O comando aguarda o banco, a API e a interface ficarem prontos; na primeira inicialização, o Angular pode levar alguns segundos para compilar.

A interface fica em `http://localhost:4200`, a API em `http://localhost:3000/api/v1` e o PostgreSQL na porta `5433` do host. O backend executa `prisma db push` ao iniciar, aplicando o schema atual.

Na tela de login, escolha **Cadastrar-me como participante**. Informe nome, e-mail, CPF, WhatsApp, senha e o e-mail do coordenador. O link de **Meu perfil → Configurações → Cadastro de participantes** já identifica o coordenador. Também é possível compartilhá-lo em **Avisos → Convite para pré-cadastro**.

Em **Participantes → Solicitações de cadastro**, o coordenador aprova ou rejeita o pedido. Após a aprovação, entre com a senha escolhida no cadastro. Quem já tem conta usa a senha atual para solicitar vínculo com outra equipe. Assistentes usam a própria conta de participante. Em **Meu perfil**, o participante pode alterar nome, WhatsApp, senha e chave Pix. O acesso à gestão de eventos continua restrito à equipe autorizada.

Na tela de login, escolha **Cadastrar-me como coordenador** e informe nome, e-mail, WhatsApp e senha. A solicitação fica pendente até a decisão do master em **Meu perfil**, **Painel master** ou **Coordenadores**. Para aprovar, informe a mensalidade (0 para VIP). No plano mensal, a primeira cobrança pendente é criada automaticamente. Após a aprovação, entre com o e-mail e a senha definidos no cadastro. Se o pedido for recusado, é possível fazer outro.

Para recuperar o acesso a uma conta existente, use **Esqueci minha senha** na tela de login. A Evolution API envia uma senha provisória ao WhatsApp cadastrado, válida por 15 minutos e para um único acesso. Ao entrar com ela, o titular deve definir uma nova senha pessoal. Em **Coordenadores**, o master pode corrigir o número pela ação **Editar**. O backend recusa iniciar com um `JWT_SECRET` ausente, curto ou igual aos valores de exemplo.

O perfil master é provisionado na inicialização da API e, no primeiro login, deve trocar o e-mail inicial e criar uma senha com pelo menos 12 caracteres. Depois de concluir a troca, remova `MASTER_PASSWORD` do `.env` e recrie o backend; a conta existente não será recriada nem terá a senha redefinida. O master gerencia coordenadores, valores e cobranças mensais, confirma pagamentos, inativa acessos, concede ou revoga o plano VIP, consulta logs e vê seu próprio perfil, mas não acessa dados, telas ou operações dos eventos. Os logs guardam metadados de auditoria, sem o conteúdo das requisições ou dados dos eventos. A cobrança é registrada manualmente; não há integração com gateway. A regra de acesso exige um plano mensal com valor definido e pagamento válido. Vencido o período ou sem plano mensal, o coordenador fica restrito ao perfil e às informações de cobrança para regularização; o acesso é restabelecido após o master registrar o pagamento. O plano VIP é gratuito enquanto o master o mantiver ativo e dispensa cobranças. Coordenadores consultam as cobranças no perfil e podem solicitar exclusão da conta. A exclusão de participante pelo coordenador remove seus vínculos dos eventos desse coordenador e apaga a conta quando não houver outros vínculos.

Se a porta PostgreSQL estiver ocupada, altere `POSTGRES_PORT` no `.env`. Os dados ficam no volume `concursos-data`.

## Funções implementadas

- Cadastro de coordenadores com senha pessoal e aprovação pelo master.
- Perfil **Responsável da banca**. No menu **Responsáveis da banca**, o master pode cadastrar e consultar contas pelo nome, e-mail e WhatsApp. Em **Eventos**, o coordenador do evento pode vincular um ou mais responsáveis por e-mail. Para criar a conta no primeiro vínculo, informe também nome e WhatsApp. O primeiro acesso é feito pelo login com a senha provisória solicitada em **Esqueci minha senha**, seguido da definição de uma senha pessoal. Em **Relatório de presença**, o responsável consulta nome, banca organizadora, data e totais de candidatos presentes e ausentes nas salas dos eventos vinculados. O coordenador pode revogar o acesso por evento. Consulte o [contrato da API](docs/banca.openapi.yaml).
- Menu **Coordenadores** com cadastro e lista expansível. Em cada registro, o master pode editar nome, e-mail de acesso e WhatsApp, além de gerenciar acesso, plano e cobranças. A exclusão exige uma solicitação do coordenador e a confirmação do e-mail da conta. O menu **Logs do sistema** exibe os registros de auditoria.
- Cadastro e edição de eventos com horários, contato do local, pagamento previsto e dados de treinamento online.
- Perfil próprio com telefone e chave Pix tipada, validação básica e cópia da chave.
- Locais, observações, andares, espaços, dimensionamento, funções e horário de chegada. Cada participante tem no máximo uma alocação por evento, inclusive em provas com vários dias.
- Designação de assistentes por evento. Assistentes não recebem e-mail, comprovante ou Pix dos participantes. Ao retirar a pessoa da equipe, sua designação e seus andares são removidos. Retirar apenas a designação mantém a pessoa na equipe.
- Checklist independente por evento, com criação, edição, exclusão e conferência.
- Histórico de participação, presença e pagamento por evento. O aviso de pagamento usa o WhatsApp do coordenador, com registro de falhas para reenvio. Credenciais de participantes usam SMTP.
- Operação de malotes com processos separados de recebimento das provas e envio ao correio, incluindo fotos, ocorrências, visualização detalhada e correções com justificativa após a conferência de envio. A versão anterior continua consultável.
- Impressão da escala pela função de impressão do navegador, que pode salvar como PDF.

Nos eventos com mais de um dia de prova, use **Quadro de horários → Adicionar dia de prova**. Cada data tem seu próprio quadro de manhã e tarde. A primeira data em ordem cronológica é usada no calendário e para programar o lembrete de presença do evento.

## Roteiro da coordenação

Em **Cadastros do evento → Roteiro da coordenação**, escolha o evento e o dia. Use **Adicionar etapa** para definir nome, grupo, horário ou momento e ordem de execução. Na linha da etapa, use o lápis para editar ou a lixeira para excluir. A exclusão pede confirmação e remove os passos daquela etapa. As demais etapas e os materiais são preservados.

Use o botão **+** no cabeçalho da etapa para adicionar um passo. A etapa já vem selecionada. A coordenação e seus assistentes podem marcar, editar e excluir os passos. O progresso considera apenas os passos cadastrados naquele dia.

No fim do roteiro, **Modelo SEPLAG/RJ → Usar modelo SEPLAG/RJ** importa os passos do manual de 29/11/2026 para os turnos cadastrados ou para ambos quando não houver horários definidos. A indicação “manual” identifica horários de referência. Reaplicar o modelo recupera passos excluídos sem sobrescrever edições ou conclusões. Passos de datas ou turnos removidos continuam disponíveis no fim do roteiro.

Em **Checklist de materiais**, informe a descrição e a quantidade inteira de cada material. O indicador de materiais conferidos é independente do progresso do roteiro. Os quantitativos de candidatos do Mapa do local aparecem no roteiro, na etapa de início da prova.

Em **Malotes**, informe o total recebido ao iniciar a primeira conferência. Selecione o código da etiqueta (por exemplo, `001/005`), selecione o estado do lacre, anexe uma foto da etiqueta e outra do lacre e confirme a verificação visual. Em cada campo de foto, escolha **Tirar foto** para usar a câmera do celular ou **Galeria** para selecionar uma imagem de até 7 MB. Confira a prévia antes de registrar. Use **Refazer foto** se precisar de outra captura. Repita para cada sacola, em qualquer ordem. O primeiro registro salvo fixa a quantidade da etapa.

Após concluir o recebimento, abra a aba **Envio**, clique em **Registrar envio** e escolha a sacola que será devolvida como volume externo. Informe o total de volumes externos e selecione o código de saída. Se das cinco sacolas recebidas uma voltar vazia dentro de outra, registre quatro envios, de `001/004` a `004/004`. A aba **Recebimento** mostra as cinco entradas e a aba **Envio** mostra apenas as quatro saídas. Uma ocorrência não dispensa as fotos.

Durante a operação, **Reiniciar envio** arquiva todas as conferências de saída e libera uma nova quantidade a devolver, mantendo o recebimento. **Reiniciar recebimento** arquiva todas as conferências de entrada e permite informar novamente a quantidade recebida. Se já houver envios, reinicie primeiro o envio. Cada ação pede confirmação e vale para o conjunto inteiro. Consulte as fotos e versões anteriores em **Histórico de reinícios**.

Marcar uma tarefa no roteiro não registra lacres, fotos ou ocorrências nem finaliza o evento. Consulte o [contrato de inclusão das etapas](docs/coordenacao.openapi.yaml).

### Ações vinculadas aos passos

Ao adicionar ou editar um passo, escolha **Ação vinculada**. **Nenhuma** mantém a marcação manual e oculta os resultados. Com uma ação, configure **Exibir resultado no roteiro** e **Conclusão do passo** separadamente. O botão do passo abre a tela ou o formulário. O envio de mensagens e os registros continuam dependendo da ação do usuário.

A conclusão automática acompanha os dados atuais do evento, compartilhados entre dias e turnos. A API recalcula a situação ao recarregar o evento. Se o critério deixar de ser atendido, o passo volta a ficar pendente. A conclusão manual permanece independente.

| Ação | Critério de conclusão automática |
|---|---|
| Equipe | Todas as vagas previstas em cada ambiente estão preenchidas. |
| Mapa do local | Há ao menos uma sala de aplicação. |
| Registrar Quantitativo | Em cada sala, presentes + ausentes devem somar o total inicial cadastrado. O total final soma as inclusões e desconta as transferências, sem ficar negativo. Alterar o total inicial exige registrar novamente a sala. Após o registro de todas as salas de todos os andares, a banca recebe os totais pelo WhatsApp. Correções só geram novo envio se alterarem os totais. A cada tentativa, o navegador baixa o PDF com as quatro somas, mesmo se o WhatsApp falhar. O alerta permite baixar outra cópia. |
| Malotes | A operação está encerrada, inclusive quando não houve malotes. |
| Registrar recebimento ou envio | Todas as sacolas previstas para a etapa têm conferência. Sem volumes, os passos são dispensados no encerramento. |
| Checklist de materiais | Há pelo menos um material e todos estão conferidos. |
| Avisos | O último envio manual de treinamento ou confirmação de presença teve sucesso para todos os destinatários selecionados. O resultado identifica o público. Acompanhe convites separadamente em Avisos. Somente o coordenador pode enviar. |

## WhatsApp

O menu **Participantes** reúne sua lista e o catálogo geral. Em **Cadastros do evento → Avisos → Enviar aviso por WhatsApp**, escolha **Convite para participar do evento**. Selecione uma função ativa e uma ou mais pessoas do catálogo, inclusive da sua lista, que ainda estejam fora da equipe. Cada convite vale por 72 horas. Uma oferta alterada substitui o link anterior. Não é possível renovar uma oferta idêntica ainda válida. O encerramento impede novos convites e aceites. Após o aceite, o participante aparece automaticamente para alocação. Com a página do evento visível, a equipe é verificada a cada 5 segundos, mesmo com o painel recolhido, e ao voltar à aba. Os dados de cadastro ficam disponíveis no evento confirmado.

O Docker Compose inicia a Evolution API com PostgreSQL e Redis dedicados. O backend usa a rede interna do Docker. [Instalação oficial](https://docs.evolutionfoundation.com.br/evolution-api/install/docker)

- **Painel master → WhatsApp**. O master pareia o número administrativo que envia senhas provisórias. Também define o endereço HTTPS da interface que os participantes abrem para aceitar convites. Esse domínio deve encaminhar `/api/v1` ao backend.
- **Meu perfil → WhatsApp**. Cada coordenador informa seu número de envio, diferente do WhatsApp pessoal cadastrado no perfil. O sistema reserva o número, cria a instância exclusiva e gera o QR Code. No aparelho do número de envio, use **Aparelhos conectados → Conectar um aparelho** e escaneie o código. A tela acompanha o pareamento e confirma se o número vinculado é o esperado.
- A configuração do Docker fornece automaticamente o endereço e a chave da Evolution API. O master pode definir inicialmente o endereço dos convites com `WHATSAPP_INVITATION_PUBLIC_URL`; o endereço salvo na tela tem prioridade.

O sistema envia um lembrete aos participantes vinculados com WhatsApp cadastrado, no fuso de São Paulo. O padrão é 2 dias corridos antes do evento. Em **Cadastros do evento → Avisos**, o coordenador pode ajustar a **Antecedência** do lembrete. Deixar o campo vazio usa o padrão. A mensagem sai pelo número do coordenador e abre uma página com **Confirmo** e **Não comparecerei**. O aceite aparece na lista **Equipe** como **Confirmado**, independentemente do registro de presença no dia da prova. A recusa remove o vínculo e as alocações somente daquele evento. O cadastro geral e os demais eventos ficam preservados. A resposta registra data e hora. A seção Equipe mostra as recusas ao coordenador para avaliar reposições.

Em **Cadastros do evento → Avisos**, o coordenador pode visualizar e editar as mensagens de **Convite para participar do evento**, **Convite para pré-cadastro**, **Pagamento efetuado**, **Treinamento online** e **Confirmar presença**. A confirmação do pagamento envia automaticamente o aviso ao membro correspondente. Treinamento e confirmação de presença também podem ser enviados manualmente para uma pessoa, uma seleção ou toda a equipe. O sistema acrescenta os links ao texto salvo e informa o resultado do envio por destinatário.

Os convites de cada evento saem pela instância do coordenador responsável. O envio de senhas do master usa a instância administrativa e funciona sem endereço público de convites.

O modelo de pré-cadastro é compartilhado pelos eventos da coordenação. Configure o formulário em Meu perfil. Em Avisos, copie a mensagem ou abra o WhatsApp para escolher os contatos e confirmar o envio. Essas ações não comprovam entrega.

## Escalas, pagamentos e histórico

A edição da agenda verifica conflitos da equipe alocada e dos assistentes, inclusive em dias adicionais. Em Equipe, escolha uma função ativa de andar para remunerar o assistente. Se não houver função de andar, a designação pode ficar sem remuneração definida. Use **Definir função remunerada** para completar designações anteriores. Dados pessoais e Pix de uma conta compartilhada com outra coordenação ficam protegidos contra mudanças pela gestão do evento, lista de participantes e aprovação de pré-cadastro.

Em Pagamentos, a confirmação registra a função, o valor base, o adicional, o total, a data e o responsável. O estorno registra a reversão e guarda o comprovante. O desligamento ou a recusa mantém o pagamento no histórico e nos totais. Valores históricos desconhecidos ficam fora da soma e da impressão de RPA. A exclusão de dados solicitada pelo participante tem tratamento próprio e retira a identificação e os anexos do histórico financeiro da coordenação. Eventos e contas de coordenação com histórico financeiro ou malotes não podem ser apagados pela remoção comum.

A mensalidade exige uma fatura paga que cubra o período atual, salvo plano VIP. Uma competência futura paga não regulariza a atual. Para corrigir o valor de uma fatura quitada, desfaça a confirmação antes de gerar a cobrança novamente.

## Dependências e validação

Os manifests e arquivos lock ficam em `frontend/` e `backend/`. Docker usa `npm ci` para instalar exatamente as versões registradas. O Docker reutiliza os volumes de dependências nas próximas inicializações e reinstala os pacotes quando os manifests, o lockfile ou o ambiente Node/npm mudam. Para forçar a reinstalação, remova apenas o arquivo `node_modules/.dependencies.sha256` dentro do contêiner correspondente e reinicie o serviço.

Para validar localmente:

```bash
cd backend && npm ci
DATABASE_URL='postgresql://concursos:concursos@localhost:5433/concursos?schema=public' npx prisma generate
npm test
cd ../frontend && npm ci
npx ng build --optimization=false
```

O build frontend com otimização padrão tenta incorporar fontes do Google durante o build; em ambientes sem acesso à internet, use `--optimization=false`.

## Requisitos ainda pendentes

O login e a verificação de identidade Google ainda não estão integrados; a alteração de e-mail também não exige uma confirmação separada. O cadastro de evento ainda não usa o Stepper Material com formulários reativos. Upload de manuais PDF, campos personalizados do evento e tarefas específicas de envio de manuais por WhatsApp ainda precisam de implementação. O envio de e-mail depende de SMTP configurado no `.env`.

## Organização do frontend

O Angular segue o padrão MVVM da [Minha Fábrica de Software](../Minha-Fabrica-Software/.agents/skills/padroes-frontend-angular.md#mvvm). Os caminhos abaixo partem de `frontend/src/app/`.

- `app.component.ts` monta o layout. `app.config.ts` registra os providers e `app.routes.ts` carrega os grupos de rotas sob demanda.
- `features/<domínio>/pages/` reúne as telas. A classe TypeScript atua como ViewModel da página. Os templates ficam em HTML e os estilos locais em SCSS. Componentes exclusivos de uma funcionalidade ficam em `components/`.
- `models/` guarda os tipos do domínio e `services/` encapsula o acesso HTTP. As requisições privadas usam `authenticated()` para ativar o interceptor de sessão.
- `core/layout/workspace.viewmodel.ts` mantém o estado legado compartilhado entre telas, como o evento selecionado e os formulários acionados pelo menu. Mantenha novas ações exclusivas de uma página no ViewModel dessa página.
- `shared/` reúne elementos visuais, estilos, diretivas e pipes reutilizáveis.

A navegação interna preserva o endereço atual. Convites e confirmações de presença continuam usando os fragmentos `#convite` e `#presenca`. A configuração de desenvolvimento troca `src/environments/environment.ts` por `environment.development.ts` e usa a porta 3000 no localhost. Em produção, a API fica em `/api/v1` na mesma origem.

## Backend

Consulte o [guia do backend](backend/README.md) para a estrutura por camadas, execução local e testes Jest.
