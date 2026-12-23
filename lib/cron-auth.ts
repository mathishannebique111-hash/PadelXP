/**
 * Vercel joint « Authorization: Bearer CRON_SECRET » à ses tâches planifiées dès que la variable existe.
 * Sans elle, on reconnaît seulement Vercel à ses en-têtes, qu'un inconnu peut imiter : CRON_SECRET est
 * recommandée. Les tâches qui utilisent cette fonction peuvent être relancées sans effet en double.
 */
export function isCronAllowed(req: Request): boolean {
  const secrets = [process.env.CRON_SECRET, process.env.SUBSCRIPTION_CRON_SECRET].filter(Boolean);
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (token && secrets.includes(token)) return true;
  const looksLikeVercel = req.headers.get("x-vercel-cron") === "1" || !!req.headers.get("user-agent")?.startsWith("vercel-cron/");
  return !process.env.CRON_SECRET && looksLikeVercel;
}
