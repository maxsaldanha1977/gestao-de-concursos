import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export interface Receipt {
  createdAt: Date;
  category: string;
  recipient: string;
  confirmed: boolean;
}

export async function whatsappPdf(receipt: Receipt, message: string, temporary = false) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(temporary ? "Senha provisória" : "Registro de envio pelo WhatsApp");
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.08, 0.18, 0.23);
  const green = rgb(0.05, 0.42, 0.29);
  const muted = rgb(0.31, 0.39, 0.44);
  const stamp = receipt.createdAt.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const supported = new Set(regular.getCharacterSet());
  const clean = (s: string) => Array.from(s.normalize("NFC"), c =>
    supported.has(c.codePointAt(0)!) ? c : "?").join("");
  function newPage() {
    const page = pdf.addPage([595, 842]);
    page.drawRectangle({ x: 0, y: 834, width: 595, height: 8, color: green });
    page.drawText("GESTÃO DE CONCURSOS    /    WHATSAPP", { x: 46, y: 784, font: bold, size: 10, color: green });
    page.drawText(receipt.category, { x: 46, y: 738, font: bold, size: 25, color: ink });
    page.drawText(stamp + " (Brasília)     |     " + receipt.recipient, { x: 46, y: 709, font: regular, size: 11, color: muted });
    const status = temporary ? "Documento pessoal. Não compartilhe este arquivo." :
      receipt.confirmed ? "Envio confirmado pela API. A entrega ao destinatário não foi verificada." : "Tentativa sem confirmação de envio pela API.";
    page.drawText(status, { x: 46, y: 680, font: bold, size: 11, color: receipt.confirmed ? green : rgb(0.65, 0.29, 0.03) });
    page.drawLine({ start: { x: 46, y: 658 }, end: { x: 549, y: 658 }, color: rgb(0.8, 0.85, 0.86) });
    page.drawText("Página " + pdf.getPageCount(), { x: 46, y: 35, font: regular, size: 10, color: muted });
    return page;
  }
  let page = newPage();
  let y = 627;
  const line = (text: string) => {
    if (y < 70) { page = newPage(); y = 627; }
    if (text) page.drawText(text, { x: 46, y, font: regular, size: 12, color: ink });
    y -= 18;
  };
  for (const paragraph of message.replace(/\r\n?/g, "\n").split("\n")) {
    let buffer = "";
    for (const word of clean(paragraph.replace(/\t/g, "    ")).split(/( +)/)) {
      if (regular.widthOfTextAtSize(buffer + word, 12) > 502 && buffer) {
        line(buffer.trimEnd());
        buffer = "";
      }
      for (const c of word) {
        if (buffer.length >= 40 && regular.widthOfTextAtSize(buffer + c, 12) > 502) {
          line(buffer);
          buffer = "";
        }
        buffer += c;
      }
    }
    line(buffer);
  }
  return pdf.save();
}
