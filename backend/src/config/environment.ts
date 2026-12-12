import "dotenv/config";

export const environment = process.env;
export const webOrigin = environment.WEB_ORIGIN ?? "http://localhost:4200";
export const port = environment.PORT ?? 3000;
