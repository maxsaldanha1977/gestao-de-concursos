function setupParticipantRegistrationForm() {
  const form = FormApp.getActiveForm();
  if (!form) {
    throw new Error(
      "Abra o Apps Script pelo formulário em Extensões > Apps Script.",
    );
  }
  ensureShortAnswer(form, "WhatsApp", "Informe o número com DDD.");
  ensureShortAnswer(
    form,
    "E-mail do coordenador responsável",
    "Use o e-mail do coordenador que compartilhou este formulário.",
  );

  let spreadsheetId = form.getDestinationId();
  if (!spreadsheetId) {
    const spreadsheet = SpreadsheetApp.create("Ficha de Cadastro - Respostas");
    form.setDestination(FormApp.DestinationType.SPREADSHEET, spreadsheet.getId());
    spreadsheetId = spreadsheet.getId();
  }

  const properties = PropertiesService.getScriptProperties();
  properties.setProperty("PARTICIPANT_GOOGLE_FORM_ID", form.getId());
  const apiBaseUrl = properties.getProperty("PARTICIPANT_API_BASE_URL");
  const webhookToken = properties.getProperty("PARTICIPANT_FORM_WEBHOOK_TOKEN");
  const coordinatorEmail = properties.getProperty("PARTICIPANT_COORDINATOR_EMAIL");
  if (apiBaseUrl && webhookToken) {
    const triggerExists = ScriptApp.getProjectTriggers().some(
      (trigger) =>
        trigger.getHandlerFunction() === "onParticipantRegistrationSubmit",
    );
    if (!triggerExists) {
      ScriptApp.newTrigger("onParticipantRegistrationSubmit")
        .forForm(form)
        .onFormSubmit()
        .create();
    }
  }

  Logger.log("Formulário: " + form.getPublishedUrl());
  if (coordinatorEmail) {
    const coordinatorEmailItem = form
      .getItems(FormApp.ItemType.TEXT)
      .map((item) => item.asTextItem())
      .find(
        (item) =>
          item.getTitle().trim() === "E-mail do coordenador responsável",
      );
    if (!coordinatorEmailItem) {
      throw new Error(
        'Não foi encontrada a pergunta "E-mail do coordenador responsável".',
      );
    }
    const prefilledUrl = form
      .createResponse()
      .withItemResponse(coordinatorEmailItem.createResponse(coordinatorEmail))
      .toPrefilledUrl();
    Logger.log(
      "Link para compartilhar (e-mail do coordenador pré-preenchido): " +
        prefilledUrl,
    );
  }
  Logger.log(
    "Planilha de respostas: https://docs.google.com/spreadsheets/d/" +
      spreadsheetId +
      "/edit",
  );
  if (!apiBaseUrl || !webhookToken) {
    Logger.log(
      "Execute configureParticipantRegistrationForm e informe o código de conexão do perfil para ativar o envio à plataforma.",
    );
  }
}

function configureParticipantRegistrationForm() {
  const ui = FormApp.getUi();
  const result = ui.prompt(
    "Conectar à plataforma",
    "Cole o código de configuração gerado no perfil do coordenador.",
    ui.ButtonSet.OK_CANCEL,
  );
  if (result.getSelectedButton() !== ui.Button.OK) return;

  const code = result.getResponseText().trim();
  let config;
  try {
    const paddedCode = code + "=".repeat((4 - (code.length % 4)) % 4);
    const decoded = Utilities.newBlob(
      Utilities.base64DecodeWebSafe(paddedCode),
      "application/json",
    ).getDataAsString();
    config = JSON.parse(decoded);
  } catch {
    throw new Error("Código inválido. Gere um novo código no perfil e tente novamente.");
  }
  if (
    config.version !== 1 ||
    typeof config.apiBaseUrl !== "string" ||
    !config.apiBaseUrl.startsWith("https://") ||
    !config.apiBaseUrl.endsWith("/api/v1") ||
    typeof config.token !== "string" ||
    !config.token ||
    typeof config.coordinatorEmail !== "string" ||
    !config.coordinatorEmail.includes("@")
  ) {
    throw new Error("O código não contém uma configuração válida da plataforma.");
  }

  const properties = PropertiesService.getScriptProperties();
  properties.setProperty("PARTICIPANT_API_BASE_URL", config.apiBaseUrl);
  properties.setProperty("PARTICIPANT_FORM_WEBHOOK_TOKEN", config.token);
  properties.setProperty(
    "PARTICIPANT_COORDINATOR_EMAIL",
    config.coordinatorEmail,
  );
  setupParticipantRegistrationForm();
  ui.alert(
    "Integração configurada",
    "O formulário e o envio automático foram configurados. Envie uma resposta de teste para confirmar.",
    ui.ButtonSet.OK,
  );
}

function ensureShortAnswer(form, title, helpText) {
  const existing = form
    .getItems()
    .find((item) => item.getTitle().trim() === title);
  let textItem;
  if (existing) {
    if (existing.getType() !== FormApp.ItemType.TEXT) {
      throw new Error('A pergunta "' + title + '" precisa ser de resposta curta.');
    }
    textItem = existing.asTextItem();
  } else {
    textItem = form.addTextItem().setTitle(title);
  }
  textItem.setRequired(true);
  if (helpText) textItem.setHelpText(helpText);
  if (title.toLowerCase().includes("e-mail")) {
    textItem.setValidation(
      FormApp.createTextValidation().requireTextIsEmail().build(),
    );
  }
}

function onParticipantRegistrationSubmit(event) {
  const properties = PropertiesService.getScriptProperties();
  const apiBaseUrl = properties.getProperty("PARTICIPANT_API_BASE_URL");
  const webhookToken = properties.getProperty("PARTICIPANT_FORM_WEBHOOK_TOKEN");
  const formId = properties.getProperty("PARTICIPANT_GOOGLE_FORM_ID");
  if (!apiBaseUrl || !webhookToken) {
    throw new Error("A URL da API e o token do webhook precisam ser configurados.");
  }
  if (!formId) {
    throw new Error("Execute setupParticipantRegistrationForm antes de testar o formulário.");
  }

  const formResponse = event.response;
  const answers = {};
  formResponse.getItemResponses().forEach((itemResponse) => {
    answers[itemResponse.getItem().getTitle().trim()] = String(
      itemResponse.getResponse() || "",
    ).trim();
  });
  const payload = {
    responseId: formId + ":" + formResponse.getId(),
    coordinatorEmail: answers["E-mail do coordenador responsável"],
    name: answers["Nome completo"],
    email: answers["E-mail"],
    cpf: answers["CPF"],
    phone: answers["WhatsApp"],
    pixKeyType: normalizePixKeyType(answers["Tipo de chave"]),
    pixKey: answers["Chave PIX"],
  };
  const baseUrl = apiBaseUrl.replace(/\/+$/, "");
  const response = UrlFetchApp.fetch(
    baseUrl + "/participants/google-form/submissions",
    {
      method: "post",
      contentType: "application/json",
      headers: { "X-Participant-Form-Token": webhookToken },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
    },
  );
  if (response.getResponseCode() < 200 || response.getResponseCode() >= 300) {
    throw new Error(
      "A plataforma recusou a solicitação (" +
        response.getResponseCode() +
        "): " +
        response.getContentText(),
    );
  }
}

function normalizePixKeyType(value) {
  const types = {
    CPF: "CPF",
    CNPJ: "CNPJ",
    Telefone: "TELEFONE",
    "E-mail": "EMAIL",
    "Aleatória": "ALEATORIA",
  };
  return types[value] || "";
}
