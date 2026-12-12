export const jwtSecret = process.env.JWT_SECRET;

if (
  !jwtSecret ||
  jwtSecret.length < 32 ||
  [
    "replace-with-a-long-random-secret",
    "troque-por-uma-chave-aleatoria-longa",
    "local-development-secret-change-me",
  ].includes(jwtSecret)
)
  throw new Error(
    "JWT_SECRET precisa ser uma chave aleatória exclusiva com pelo menos 32 caracteres.",
  );
