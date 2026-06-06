import { getBackupOverview } from './backup-service';

export function getBackupsPageData() {
  return getBackupOverview();
}
