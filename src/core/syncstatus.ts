import { db } from './db'
/** Reviews made on this device that haven't been uploaded yet. */
export const pendingCount = () => db.revlog.where('synced').equals(0).count()
