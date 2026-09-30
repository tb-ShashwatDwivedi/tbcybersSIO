const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const { asyncHandler } = require('../middleware/errorHandler');
const notificationRecipientService = require('../services/notificationRecipientService');

const router = express.Router();

const CHANNELS = ['email', 'sms'];

const validateRequest = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: errors.array(),
    });
  }
  return next();
};

const actorUserId = (req) => req.user?.userId || req.user?.user_id || null;

router.get(
  '/',
  [
    query('user_id').optional().trim().isUUID(),
    query('channel').optional().trim().isIn(CHANNELS),
    query('is_active').optional().isIn(['true', 'false']),
    query('include_deleted').optional().isIn(['true', 'false']),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { user_id: userId, channel, is_active: isActiveRaw, include_deleted: includeDeletedRaw } =
      req.query;

    const isActive =
      isActiveRaw === undefined ? undefined : isActiveRaw === 'true';
    const includeDeleted = includeDeletedRaw === 'true';

    const rows = await notificationRecipientService.listRecipients({
      userId,
      channel,
      isActive,
      includeDeleted,
    });

    return res.json({
      success: true,
      count: rows.length,
      data: rows,
    });
  })
);

router.get(
  '/:id',
  [param('id').trim().isUUID()],
  validateRequest,
  asyncHandler(async (req, res) => {
    const row = await notificationRecipientService.getRecipientById(req.params.id);
    if (!row) {
      return res.status(404).json({
        success: false,
        message: 'Notification recipient not found',
      });
    }
    return res.json({ success: true, data: row });
  })
);

router.post(
  '/',
  [
    body('channel').trim().notEmpty().isIn(CHANNELS),
    body('address').trim().notEmpty(),
    body('user_id').optional({ nullable: true }).trim().isUUID(),
    body('user_name').optional({ nullable: true }).trim().isLength({ max: 100 }),
    body('display_name').optional({ nullable: true }).trim(),
    body('is_active').optional().isBoolean(),
    body('sort_order').optional().isInt({ min: 0 }),
    body('metadata').optional().isObject(),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const created = await notificationRecipientService.createRecipient(
      req.body,
      actorUserId(req)
    );
    return res.status(201).json({
      success: true,
      message: 'Notification recipient created',
      data: created,
    });
  })
);

router.patch(
  '/:id',
  [
    param('id').trim().isUUID(),
    body('channel').optional().trim().notEmpty().isIn(CHANNELS),
    body('address').optional().trim().notEmpty(),
    body('user_id').optional({ nullable: true }).trim().isUUID(),
    body('user_name').optional({ nullable: true }).trim().isLength({ max: 100 }),
    body('display_name').optional({ nullable: true }).trim(),
    body('is_active').optional().isBoolean(),
    body('sort_order').optional().isInt({ min: 0 }),
    body('metadata').optional().isObject(),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const updated = await notificationRecipientService.updateRecipient(
      req.params.id,
      req.body,
      actorUserId(req)
    );
    return res.json({
      success: true,
      message: 'Notification recipient updated',
      data: updated,
    });
  })
);

router.delete(
  '/:id',
  [param('id').trim().isUUID()],
  validateRequest,
  asyncHandler(async (req, res) => {
    const deleted = await notificationRecipientService.deleteRecipient(
      req.params.id,
      actorUserId(req)
    );
    return res.json({
      success: true,
      message: 'Notification recipient deleted',
      data: deleted,
    });
  })
);

module.exports = router;
