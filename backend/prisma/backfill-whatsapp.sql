-- Converte apenas números nacionais com DDD ou brasileiros com +55.
UPDATE "User"
SET phone = CASE WHEN left(phone, 1) = '+' THEN substring(phone FROM 2) ELSE '55' || phone END
WHERE phone ~ '^([+]55)?[1-9][0-9]{9,10}$';

UPDATE "ParticipantRegistrationRequest"
SET phone = CASE WHEN left(phone, 1) = '+' THEN substring(phone FROM 2) ELSE '55' || phone END
WHERE phone ~ '^([+]55)?[1-9][0-9]{9,10}$';
