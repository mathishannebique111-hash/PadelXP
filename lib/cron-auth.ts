/**
 * Vercel joint « Authorization: Bearer CRON_SECRET » à ses tâches planifiées dès que la variable existe.
 * Sans elle, on se contente de l'en-tête de Vercel, comme les autres tâches du projet.
 */
export function isCronAllowed(req: Request): boolean {
  const secrets = [process.env.CRON_SECRET, process.env.SUBSCRIPTION_CRON_SECRET].filter(Boolean);
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (token && secrets.includes(token)) return true;
  return !process.env.CRON_SECRET && req.headers.get("x-vercel-cron") === "1";
}
