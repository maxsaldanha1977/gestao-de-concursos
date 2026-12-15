export interface WhatsAppSettings {
  personalPhone: string | null;
  senderPhone: string | null;
  connection: "connected" | "disconnected" | "pairing" | "mismatch";
  publicUrlReady: boolean;
  publicUrl?: string;
}

export interface WhatsAppBackup {
  id: string;
  category: string;
  recipient: string;
  createdAt: string;
  confirmed: boolean;
}
