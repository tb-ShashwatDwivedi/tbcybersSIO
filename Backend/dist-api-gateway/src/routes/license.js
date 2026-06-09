const express = require('express');
const { body, param, query } = require('express-validator');
const { asyncHandler } = require('../middleware/errorHandler');
const licenseIntegration = require('../services/licenseIntegration');
const { validationResult } = require('express-validator');
const logger = require('../utils/logger');

const router = express.Router();

// Add JSON parsing middleware specifically for license routes
router.use(express.json({ limit: '10mb' }));

/**
 * License Routes
 */

// Create / update platform license (single row in platform_license table)
router.post('/platform-license',
  [
    body('license_key')
      .notEmpty()
      .withMessage('license_key is required')
      .matches(/^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{16}$/)
      .withMessage('license_key must be 16 uppercase alphanumeric chars with at least one letter and one digit'),
    body('start_date').optional().isISO8601().withMessage('Start date must be a valid ISO 8601 date'),
    body('end_date')
      .isISO8601()
      .withMessage('end_date is required and must be ISO 8601')
      .custom((value, { req }) => {
        if (!req.body.start_date) return true;
        if (new Date(value) <= new Date(req.body.start_date)) {
          throw new Error('end_date must be greater than start_date');
        }
        return true;
      }),
    body('max_users').isInt({ min: 0 }).withMessage('max_users must be a non-negative integer'),
    body('max_admins').isInt({ min: 0 }).withMessage('max_admins must be a non-negative integer'),
    body('current_users').optional().isInt({ min: 0 }).withMessage('current_users must be a non-negative integer'),
    body('max_assets').isInt({ min: 0 }).withMessage('max_assets must be a non-negative integer'),
    body('current_assets').optional().isInt({ min: 0 }).withMessage('current_assets must be a non-negative integer'),
    body('current_admins').optional().isInt({ min: 0 }).withMessage('current_admins must be a non-negative integer'),
    body('grace_days').optional().isInt({ min: 0 }).withMessage('grace_days must be a non-negative integer'),
    body('status').optional().isIn(['issued', 'active', 'validated', 'expired', 'revoked']).withMessage('invalid status'),
    body('enforcement_mode').optional().isIn(['hard', 'soft']).withMessage('enforcement_mode must be hard or soft'),
    body('metadata').optional().isObject().withMessage('metadata must be an object')
  ],
  asyncHandler(async (req, res) => {
    const result = await licenseIntegration.createPlatformLicense(req.body);
    logger.info('Platform license saved via gateway', {
      licenseKey: req.body.license_key
    });
    res.status(201).json(result);
  })
);

// Get platform license (single row in platform_license table)
router.get('/platform-license',
  asyncHandler(async (req, res) => {
    const result = await licenseIntegration.getPlatformLicense();

    logger.info('Platform license retrieved via gateway', {
      licenseKey: result.license?.license_key
    });

    res.json(result);
  })
);

// Create product license (stored in product_licenses table)
router.post('/product-licenses',
  [
    body('product_id').isInt().withMessage('Valid product ID is required'),
    body('license_key')
      .notEmpty()
      .withMessage('license_key is required')
      .matches(/^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{16}$/)
      .withMessage('license_key must be 16 uppercase alphanumeric chars with at least one letter and one digit'),
    body('start_date').optional().isISO8601().withMessage('Start date must be a valid ISO 8601 date'),
    body('end_date')
      .isISO8601()
      .withMessage('end_date is required and must be ISO 8601')
      .custom((value, { req }) => {
        if (!req.body.start_date) return true;
        if (new Date(value) <= new Date(req.body.start_date)) {
          throw new Error('end_date must be greater than start_date');
        }
        return true;
      }),
    body('grace_days').optional().isInt({ min: 0 }).withMessage('grace_days must be a non-negative integer'),
    body('status').optional().isIn(['issued', 'active', 'validated', 'expired', 'revoked']).withMessage('invalid status'),
    body('enforcement_mode').optional().isIn(['hard', 'soft']).withMessage('enforcement_mode must be hard or soft'),
    body('eps_value').optional().isInt({ min: 0 }).withMessage('eps_value must be a non-negative integer'),
    body('storage_value').optional().isString().withMessage('storage_value must be a string like 500GB/2048MB'),
    body('max_users').optional().isInt({ min: 0 }).withMessage('max_users must be a non-negative integer'),
    body('max_assets').optional().isInt({ min: 0 }).withMessage('max_assets must be a non-negative integer'),
    body('asset_scope').optional().isString().withMessage('asset_scope must be a string'),
    body('metadata').optional().isObject().withMessage('metadata must be an object'),
    body('support_start_date').optional().isISO8601().withMessage('support_start_date must be a valid ISO 8601 date'),
    body('support_end_date').optional().isISO8601().withMessage('support_end_date must be a valid ISO 8601 date'),
  ],
  asyncHandler(async (req, res) => {
    const result = await licenseIntegration.createProductLicense(req.body);
    logger.info('Product license created via gateway', {
      productId: req.body.product_id,
      licenseKey: req.body.license_key
    });
    res.status(201).json(result);
  })
);

// Create product
router.post('/products',
  [
    body('name').notEmpty().withMessage('Product name is required'),
    body('description').optional().isString().withMessage('Description must be a string'),
    body('price').optional().isNumeric().withMessage('Price must be a number'),
    body('supports_user_limits').optional().isBoolean().withMessage('supports_user_limits must be a boolean'),
    body('supports_asset_limits').optional().isBoolean().withMessage('supports_asset_limits must be a boolean'),
    body('current_users').optional().isInt().withMessage('current_users must be an integer'),
    body('current_assets').optional().isInt().withMessage('current_assets must be an integer')
  ],
  asyncHandler(async (req, res) => {
    const { name, description, price, supports_user_limits, supports_asset_limits, current_users, current_assets } = req.body;
    
    const result = await licenseIntegration.createProduct({
      name,
      description,
      price,
      supports_user_limits,
      supports_asset_limits,
      current_users: current_users || 0,
      current_assets: current_assets || 0
    });
    
    logger.info('Product created via gateway', {
      productId: result.product?.product_id,
      productName: name
    });
    
    res.status(201).json(result);
  })
);

// Get all products
router.get('/products',
  asyncHandler(async (req, res) => {
    const result = await licenseIntegration.getAllProducts();

    logger.info('All products retrieved via gateway', {
      productCount: result.products?.length || 0
    });

    res.json(result);
  })
);

// Get all licenses
router.get('/',
  asyncHandler(async (req, res) => {
    const result = await licenseIntegration.getAllLicenses();
    
    logger.info('All licenses retrieved via gateway', {
      licenseCount: result.licenses?.length || 0
    });
    
    res.json(result);                                                       
  })
);

// Get all product licenses (must be before /:licenseId)
router.get('/my/licenses',
  asyncHandler(async (req, res) => {
    const result = await licenseIntegration.getAllLicenses();
    logger.info('All product licenses retrieved via gateway', {
      licenseCount: result.licenses?.length || 0
    });
    
    res.json(result);
  })
);

// Get license by ID (product_license_id UUID)
router.get('/:licenseId',
  [
    param('licenseId').isUUID().withMessage('Valid product license UUID is required')
  ],
  asyncHandler(async (req, res) => {
    const { licenseId } = req.params;
    
    const result = await licenseIntegration.getLicenseById(licenseId);
    
    logger.info('License retrieved by ID via gateway', {
      licenseId
    });
    
    res.json(result);
  })
);

// Create license
router.post('/create',
  [
    body('product_id').isInt().withMessage('Valid product ID is required'),
    body('start_date').optional().isISO8601().withMessage('Start date must be a valid ISO 8601 date'),
    body('end_date').optional().isISO8601().withMessage('End date must be a valid ISO 8601 date'),
    body('max_users').optional().isInt({ min: 0 }).withMessage('max_users must be a non-negative integer'),
    body('max_assets').optional().isInt({ min: 0 }).withMessage('max_assets must be a non-negative integer'),
    body('asset_scope').optional().isString().withMessage('asset_scope must be a string'),
    body('enforcement_mode').optional().isIn(['hard','soft']).withMessage('enforcement_mode must be hard or soft'),
    body('eps_value').optional().isInt({ min: 0 }).withMessage('eps_value must be a non-negative integer'),
    body('storage_value').optional().isString().withMessage('storage_value must be a string like 500GB/2048MB'),
    body('metadata').optional().isObject().withMessage('metadata must be an object')
  ],
  asyncHandler(async (req, res) => {
    const { product_id, start_date, end_date, max_users, max_assets, asset_scope, enforcement_mode, eps_value, storage_value, metadata } = req.body;
    const result = await licenseIntegration.createLicense({
      product_id,
      start_date,
      end_date,
      max_users,
      max_assets,
      asset_scope,
      enforcement_mode,
      eps_value,
      storage_value,
      metadata
    });
    logger.info('License created via gateway', {
      productLicenseId: result.license?.product_license_id,
      productId: product_id
    });
    
    res.status(201).json(result);
  })
);

// Activate license
router.patch('/:licenseId/activate',
  [
    param('licenseId').isUUID().withMessage('Valid product license UUID is required'),
  ],
  asyncHandler(async (req, res) => {
    const { licenseId } = req.params;

    
    const result = await licenseIntegration.activateLicense(licenseId);
    
    logger.info('License activated via gateway', {
      licenseId,
    });
    
    res.json(result);
  })
);

// Validate license (open route)
router.post('/validate',
  [
    body('license_key').notEmpty().withMessage('License key is required'),
    body('product_id').isInt().withMessage('Valid product ID is required')
  ],
  asyncHandler(async (req, res) => {
    const { license_key, product_id } = req.body;
    
    const result = await licenseIntegration.validateLicense({
      license_key,
      product_id
    });
    
    logger.info('License validated via gateway', {
      licenseKey: license_key,
      productId: product_id,
      valid: result.valid
    });
    
    res.json(result);
  })
);

// Renew license
// router.patch('/:licenseId/renew',
//   [
//     param('licenseId').isInt().withMessage('Valid license ID is required'),
//     body('new_end_date').isISO8601().withMessage('New end date must be a valid ISO 8601 date')
//   ],
//   asyncHandler(async (req, res) => {
//     const { licenseId } = req.params;
//     const { new_end_date } = req.body;
    
//     const result = await licenseIntegration.renewLicense(licenseId, new_end_date);
    
//     logger.info('License renewed via gateway', {
//       licenseId,
//       newEndDate: new_end_date
//     });
    
//     res.json(result);
//   })
// );

router.patch(
  '/:licenseId/renew',
  [
    param('licenseId')
      .isInt({ min: 1 })
      .withMessage('Valid numeric license ID is required'),

    body('end_date')
      .optional()
      .isISO8601()
      .withMessage('new_end_date must be a valid ISO 8601 date'),

    body('eps_value')
      .optional()
      .isFloat({ min: 0 })
      .withMessage('eps_value must be a positive number'),

    body('storage_value')
      .optional()
      .isFloat({ min: 0 })
      .withMessage('storage_value must be a positive number'),
    body('status')
      .optional()
      .isIn(['issued', 'active', 'validated', 'expired', 'revoked'])
      .withMessage('invalid status'),
    body('support_start_date')
      .optional()
      .isISO8601()
      .withMessage('support_start_date must be a valid ISO 8601 date'),
    body('support_end_date')
      .optional()
      .isISO8601()
      .withMessage('support_end_date must be a valid ISO 8601 date'),
    // body('max_users')
    //   .optional()
    //   .isInt({ min: 0 })
    //   .withMessage('max_users must be a non-negative integer'),
    body('max_assets')
      .optional()
      .isInt({ min: 0 })
      .withMessage('max_assets must be a non-negative integer'),
    // body('asset_scope')
    //   .optional()
    //   .isString()
    //   .withMessage('asset_scope must be a string'),
    body().custom((value) => {
      const hasUpdatableField =
        value?.end_date !== undefined ||
        value?.eps_value !== undefined ||
        value?.storage_value !== undefined ||
        value?.status !== undefined ||
        value?.support_start_date !== undefined ||
        value?.support_end_date !== undefined ||
        value?.max_users !== undefined ||
        value?.max_assets !== undefined ||
        value?.asset_scope !== undefined;

      if (!hasUpdatableField) {
        throw new Error('At least one field is required for renewal update');
      }
      return true;
    })
  ],

  asyncHandler(async (req, res) => {

    // Validate request
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        errors: errors.array()
      });
    }
    const { licenseId } = req.params;

    const result = await licenseIntegration.renewLicense(
      licenseId,
      req.body
    );

    logger.info('License renewed via gateway', {
      licenseId,
      updatedFields: req.body
    });

    res.json(result);
  })
);

// Revoke license
router.patch('/:licenseId/revoke',
  [
    param('licenseId').isUUID().withMessage('Valid product license UUID is required'),
    body('reason').optional().isString().withMessage('Reason must be a string')
  ],
  asyncHandler(async (req, res) => {
    const { licenseId } = req.params;
    const { reason } = req.body;
    
    const result = await licenseIntegration.revokeLicense(licenseId, reason);
    
    logger.info('License revoked via gateway', {
      licenseId,
      reason: reason || 'No reason provided'
    });
    
    res.json(result);
  })
);

// Expire license
router.patch('/:licenseId/expire',
  [
    param('licenseId').isUUID().withMessage('Valid product license UUID is required')
  ],
  asyncHandler(async (req, res) => {
    const { licenseId } = req.params;
    
    const result = await licenseIntegration.expireLicense(licenseId);
    
    logger.info('License expired via gateway', {
      licenseId
    });
    
    res.json(result);
  })
);

module.exports = router;
