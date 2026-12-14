-- Mesmo formato brasileiro de storedRecipient, preservando números estrangeiros.
UPDATE "User"
SET phone = substring(phone FROM 2)
WHERE role = 'RESPONSAVEL_BANCA'
  AND phone ~ '^[+]55[1-9][0-9]{9,10}$';
