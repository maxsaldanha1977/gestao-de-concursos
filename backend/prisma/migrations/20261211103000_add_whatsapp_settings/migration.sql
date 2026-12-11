DO $$
BEGIN
  IF to_regclass('public."User"') IS NOT NULL THEN
    ALTER TABLE "User"
      ADD COLUMN IF NOT EXISTS "whatsappSenderPhone" TEXT,
      ADD COLUMN IF NOT EXISTS "whatsappInvitationUrl" TEXT;

    CREATE UNIQUE INDEX IF NOT EXISTS "User_whatsappSenderPhone_key"
      ON "User"("whatsappSenderPhone");
  END IF;
END $$;
