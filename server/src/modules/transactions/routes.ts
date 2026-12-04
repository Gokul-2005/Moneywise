import {
  importQuerySchema,
  transactionInputSchema,
  transactionQuerySchema,
} from '@moneywise/shared';
import { Router, type RequestHandler } from 'express';
import multer from 'multer';
import { requireAuth } from '../../middleware/requireAuth';
import { uuidParam } from '../../middleware/uuidParam';
import { validate } from '../../middleware/validate';
import { AppError } from '../../utils/errors';
import * as controller from './controller';

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
});

/** Runs multer and turns its failures into the standard error format. */
const csvUpload: RequestHandler = (req, res, next) => {
  upload.single('file')(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      const tooBig = err.code === 'LIMIT_FILE_SIZE';
      return next(
        new AppError(
          400,
          'BAD_REQUEST',
          tooBig ? 'CSV file is larger than 2 MB' : 'Invalid file upload',
        ),
      );
    }
    if (err) return next(err);
    const file = req.file;
    if (file && !/\.csv$/i.test(file.originalname)) {
      return next(
        new AppError(422, 'VALIDATION_ERROR', 'Only CSV files can be imported', [
          { field: 'file', message: 'Upload a .csv file' },
        ]),
      );
    }
    next();
  });
};

export function transactionRoutes(): Router {
  const router = Router();
  router.use(requireAuth);
  router.get('/', validate(transactionQuerySchema, 'query'), controller.list);
  router.post('/', validate(transactionInputSchema), controller.create);
  // Fixed paths before '/:id'.
  router.get('/export', validate(transactionQuerySchema, 'query'), controller.exportCsv);
  router.post('/import', csvUpload, validate(importQuerySchema, 'query'), controller.importCsv);
  router.get('/:id', uuidParam, controller.get);
  router.put('/:id', uuidParam, validate(transactionInputSchema), controller.update);
  router.delete('/:id', uuidParam, controller.remove);
  return router;
}
