export interface RpaTemplateConfig {
  title: string;
  firstStatement: string;
  firstSignature: string;
  secondStatement: string;
  secondSignature: string;
}

export const DEFAULT_RPA_TEMPLATE: RpaTemplateConfig = {
  title: "Recibo de Pagamento a Autônomo",
  firstStatement:
    "Referente ao pagamento de {{valor_base}} pela função {{funcao}} no evento {{evento}}.",
  firstSignature: "Assinatura do(a) prestador(a) de serviço",
  secondStatement:
    "Valor total do pagamento: {{valor_total}}, incluindo {{adicional}} de adicional. Status: {{status}}.",
  secondSignature: "Assinatura do(a) responsável pelo pagamento",
};
