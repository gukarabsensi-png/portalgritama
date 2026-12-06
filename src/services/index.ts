import { APP_CONFIG } from '../config/appConfig';
import { AppsScriptAdapter } from './appsScriptAdapter';
import { PortalDataAdapter } from './dataAdapter';
import { MockDataAdapter } from './mockAdapter';

let singletonAdapter: PortalDataAdapter | null = null;

export function getPortalAdapter(): PortalDataAdapter {
  if (!singletonAdapter) {
    singletonAdapter =
      APP_CONFIG.APP_MODE === 'PRODUCTION' ? new AppsScriptAdapter() : new MockDataAdapter();
  }
  return singletonAdapter;
}
