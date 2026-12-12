import { handleCronWebhook } from '../../utils/cronAuth';

export default defineEventHandler(async (event) => {
  return handleCronWebhook(event, { sourceLabel: 'external-cron-sync', defaultForce: true });
});
