// O prefixo internacional distingue números estrangeiros de números locais com DDD.
export function storedRecipient(recipient: string): string {
  return /^55\d{10,11}$/.test(recipient) ? recipient : `+${recipient}`;
}
