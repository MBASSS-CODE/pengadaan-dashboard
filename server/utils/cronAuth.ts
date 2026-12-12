import crypto from 'node:crypto';
import type { H3Event } from 'h3';
import { getCronStatus, getOrCreateCronToken, runCronTick } from './cronManager';

const sha256Buffer = (value: string): Buffer =>
  crypto.createHash('sha256').update(value, 'utf8').digest();

/**
 * Memvalidasi token cron eksternal dari query `?token=`, header `x-cron-token`,
 * atau header `Authorization: Bearer <token>` dengan perbandingan constant-time.
 */
export const verifyCronRequestToken = async (event: H3Event): Promise<void> => {
  const query = getQuery(event);
  const authHeader = getHeader(event, 'authorization') || '';
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const headerToken = getHeader(event, 'x-cron-token') || '';
  const queryToken = typeof query.token === 'string' ? query.token.trim() : '';

  const providedToken = headerToken.trim() || bearerToken || queryToken;
  if (!providedToken) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Unauthorized: Token cron wajib disertakan',
    });
  }

  const { token: expectedToken } = await getOrCreateCronToken();
  const isValid = crypto.timingSafeEqual(
    sha256Buffer(providedToken),
    sha256Buffer(expectedToken)
  );

  if (!isValid) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Unauthorized: Token cron tidak valid',
    });
  }
};

export const handleCronWebhook = async (
  event: H3Event,
  options: { sourceLabel: string; defaultForce: boolean }
) => {
  await verifyCronRequestToken(event);

  const query = getQuery(event);
  const wait = query.wait === 'true';
  const force = options.defaultForce || query.force === 'true';

  const result = await runCronTick(options.sourceLabel, { wait, force });
  if (result.blocked) {
    setResponseStatus(event, 503);
    setHeader(event, 'Retry-After', '3600');
  }
  const status = await getCronStatus();

  return {
    success: !result.blocked,
    ...result,
    status,
  };
};
