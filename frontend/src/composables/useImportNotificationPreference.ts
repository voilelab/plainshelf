import { booleanPreference, preferenceRef } from './preferenceRef';

const enabled = preferenceRef('import-notifications', booleanPreference(true));

export function useImportNotificationPreference() {
  return {
    enabled: enabled.value,
    setEnabled: enabled.set
  };
}
