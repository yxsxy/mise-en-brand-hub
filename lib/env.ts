// Feature: environment variables.
// One place that reads secrets from process.env. Secrets only live in .env.local
// (local) and in Vercel project settings. They never go into the repo or into a
// response body.

export type EnvName =
  | "GEMINI_API_KEY"
  | "TAVILY_API_KEY"
  | "CLICKHOUSE_URL"
  | "CLICKHOUSE_USER"
  | "CLICKHOUSE_PASSWORD"
  | "CLICKHOUSE_DATABASE"
  | "FIGMA_TOKEN"
  | "FIGMA_FILE_KEY";

export function readEnv(name: EnvName): string | undefined {
  const value = process.env[name];
  return value && value.trim() !== "" ? value.trim() : undefined;
}

export class MissingEnvError extends Error {
  constructor(name: EnvName) {
    super(`${name} is not set. Add it to .env.local or to the Vercel project settings.`);
    this.name = "MissingEnvError";
  }
}

export function requireEnv(name: EnvName): string {
  const value = readEnv(name);
  if (!value) throw new MissingEnvError(name);
  return value;
}
