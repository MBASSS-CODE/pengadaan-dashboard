import {
  getCronConfig,
  getCronStatus,
  getEndpointLogs,
  getNextScheduledRunWib,
  getOrCreateCronToken,
  isMaintenanceModeEnabled,
} from '../../utils/cronManager';
import { isDeveloper } from '../../../shared/utils/roles';

export default defineEventHandler(async (event) => {
  try {
    const [rawConfig, logs, status] = await Promise.all([
      getCronConfig(),
      getEndpointLogs(),
      getCronStatus(),
    ]);

    const { webhookToken: _hiddenToken, ...safeConfig } = rawConfig;
    const isDev = isDeveloper(event.context.user?.role);
    const webhook = isDev ? await getOrCreateCronToken() : undefined;
    const nextRunAt =
      safeConfig.enableMainCron !== false
        ? getNextScheduledRunWib(safeConfig.schedule)
        : null;

    return {
      success: true,
      data: {
        config: safeConfig,
        logs,
        status,
        nextRunAt,
        maintenanceMode: isMaintenanceModeEnabled(),
        ...(webhook ? { webhook } : {}),
      },
    };
  } catch (error: any) {
    return {
      success: false,
      message: error.message,
    };
  }
});
