import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import {
  exportUserBackup,
  validateBackupPayload,
  previewImportBackup,
  executeImportBackup,
} from '../services/backup.service.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/export',
  asyncHandler(async (req, res) => {
    const payload = await exportUserBackup(req.userId!);
    const filename = `watchflow-backup-${new Date().toISOString().slice(0, 10)}.json`;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.json(payload);
  })
);

router.post(
  '/import',
  asyncHandler(async (req, res) => {
    const { backup, mode = 'merge', dryRun = false, confirmed = false } = req.body || {};
    if (!backup) {
      throw new AppError('Backup JSON payload is required', 400);
    }

    const parsed = validateBackupPayload(backup);
    if (!parsed.success) {
      throw new AppError('Invalid backup file format', 400, 'INVALID_BACKUP', parsed.error.flatten());
    }

    if (dryRun) {
      const preview = await previewImportBackup(req.userId!, parsed.data);
      res.json({ success: true, data: { preview } });
      return;
    }

    if (mode === 'replace' && !confirmed) {
      throw new AppError(
        'Replacing your existing library requires explicit confirmation',
        400,
        'CONFIRMATION_REQUIRED'
      );
    }

    const summary = await executeImportBackup(
      req.userId!,
      parsed.data,
      mode === 'replace' ? 'replace' : 'merge'
    );
    res.json({ success: true, data: { summary } });
  })
);

export default router;
