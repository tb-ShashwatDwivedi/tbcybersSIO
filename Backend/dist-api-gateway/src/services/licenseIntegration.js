const crypto = require('crypto');
const logger = require('../utils/logger');
const { query } = require('../database/db');

/**
 * Create a new license
 */

function parseStorageToMB(value) {
  if (value == null) return 0;
  if (typeof value === 'number') return value;

  if (typeof value === 'string') {
    const v = value.toUpperCase().trim();
    if (v.endsWith('GB')) return parseInt(v) * 1024;
    if (v.endsWith('MB')) return parseInt(v);
  }

  throw new Error('Invalid storage_value format. Use MB or GB.');
}

function parseMetaInt(value) {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function buildProductLicenseMetadata({
  metadata,
  max_users,
  max_assets,
  asset_scope
} = {}) {
  return {
    ...(metadata && typeof metadata === 'object' ? metadata : {}),
    ...(max_users != null && { max_users }),
    ...(max_assets != null && { max_assets }),
    ...(asset_scope != null && asset_scope !== '' && { asset_scope })
  };
}

function formatProductLicense(license) {
  if (!license) return license;

  const meta =
    license.metadata && typeof license.metadata === 'object'
      ? license.metadata
      : {};

  return {
    ...license,
    max_users:
      parseMetaInt(meta.max_users) ??
      parseMetaInt(license.max_users),
    max_assets:
      parseMetaInt(meta.max_assets) ??
      parseMetaInt(license.max_assets) ??
      0,
    asset_scope: meta.asset_scope ?? license.asset_scope ?? null
  };
}

const createLicense = async (licenseData) => {
  try {
    const {
      product_id,
      start_date,
      end_date,
      max_users,
      max_assets,
      asset_scope,
      enforcement_mode,
      eps_value,
      storage_value,
      metadata,
      grace_days
    } = licenseData;

    const storageMB = parseStorageToMB(storage_value);

    const licenseKey = crypto
      .createHmac('sha256', process.env.LICENSE_HMAC_SECRET || 'default-secret')
      .update(`${product_id}-${Date.now()}`)
      .digest('hex');

    const mergedMetadata = buildProductLicenseMetadata({
      metadata,
      max_users,
      max_assets,
      asset_scope
    });

    const start = start_date ? new Date(start_date) : new Date();
    const end = end_date
      ? new Date(end_date)
      : new Date(start.getTime() + 365 * 24 * 60 * 60 * 1000);

    const result = await query(
      `
      INSERT INTO product_licenses
      (
        product_id,
        license_key,
        start_date,
        end_date,
        grace_days,
        status,
        enforcement_mode,
        eps_value,
        storage_value,
        max_assets,
        metadata
      )
      VALUES
      (
        $1, $2, $3, $4,
        COALESCE($5, 0),
        'active',
        COALESCE($6, 'hard'),
        COALESCE($7, 0),
        COALESCE($8, 0),
        COALESCE($9, 0),
        COALESCE($10::jsonb, '{}'::jsonb)
      )
      RETURNING *;
      `,
      [
        product_id,
        licenseKey,
        start,
        end,
        grace_days || 0,
        enforcement_mode || 'hard',
        eps_value || 0,
        storageMB,
        max_assets ?? 0,
        mergedMetadata
      ],
      { isWrite: true }
    );

    return {
      message: 'License issued',
      license: formatProductLicense(result.rows[0])
    };

  } catch (error) {
    logger.error('Failed to create license', { error: error.message });
    throw error;
  }
};

/**
 * Create or update the single platform license row.
 */
const createPlatformLicense = async (licenseData) => {
  try {
    const {
      license_key,
      start_date,
      end_date,
      max_users,
      current_users,
      max_assets,
      current_assets,
      grace_days,
      status,
      enforcement_mode,
      metadata,
      max_admins,
      current_admins
    } = licenseData;

    const existingLicenseResult = await query(
      `SELECT current_users, current_admins
       FROM platform_license
       WHERE license_key = $1
       LIMIT 1`,
      [license_key]
    );

    const existingLicense = existingLicenseResult.rows[0];
    const resolvedCurrentUsers = current_users ?? existingLicense?.current_users ?? 0;
    const resolvedCurrentAdmins = current_admins ?? existingLicense?.current_admins ?? 0;

    const result = await query(
      `
      INSERT INTO platform_license
      (
        license_key,
        start_date,
        end_date,
        max_users,
        current_users,
        max_assets,
        current_assets,
        grace_days,
        status,
        enforcement_mode,
        metadata,
        max_admins,
        current_admins,
        updated_at
      )
      VALUES
      (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW()
      )
      ON CONFLICT (license_key)
      DO UPDATE SET
        start_date = EXCLUDED.start_date,
        end_date = EXCLUDED.end_date,
        max_users = EXCLUDED.max_users,
        current_users = EXCLUDED.current_users,
        max_assets = EXCLUDED.max_assets,
        current_assets = EXCLUDED.current_assets,
        grace_days = EXCLUDED.grace_days,
        status = EXCLUDED.status,
        enforcement_mode = EXCLUDED.enforcement_mode,
        metadata = EXCLUDED.metadata,
        max_admins = EXCLUDED.max_admins,
        current_admins = EXCLUDED.current_admins,
        renewal_count = platform_license.renewal_count + 1,
        updated_at = NOW()
      RETURNING *;
      `,
      [
        license_key,
        start_date || new Date(),
        end_date,
        max_users,
        resolvedCurrentUsers,
        max_assets,
        current_assets || 0,
        grace_days || 0,
        status || 'active',
        enforcement_mode || 'hard',
        metadata || {},
        max_admins || 0,
        resolvedCurrentAdmins
      ],
      { isWrite: true }
    );

    return {
      message: 'Platform license saved successfully',
      license: result.rows[0]
    };
  } catch (error) {
    logger.error('Failed to save platform license', { error: error.message });
    throw error;
  }
};

/**
 * Get latest platform license row.
 */
const getPlatformLicense = async () => {
  try {
    const result = await query(
      `SELECT *
       FROM platform_license
       ORDER BY updated_at DESC, created_at DESC
       LIMIT 1`
    );

    if (result.rowCount === 0) {
      const err = new Error('Platform license not found');
      err.status = 404;
      throw err;
    }

    logger.info('Platform license retrieved successfully', {
      licenseKey: result.rows[0]?.license_key
    });

    return {
      license: result.rows[0]
    };
  } catch (error) {
    logger.error('Failed to get platform license', { error: error.message });
    throw error;
  }
};

/**
 * Create product license in product_licenses table.
 */
const createProductLicense = async (licenseData) => {
  try {
    const {
      product_id,
      license_key,
      start_date,
      end_date,
      grace_days,
      status,
      enforcement_mode,
      eps_value,
      storage_value,
      max_users,
      max_assets,
      asset_scope,
      metadata,
      support_start_date,
      support_end_date
    } = licenseData;

    const storageMB = parseStorageToMB(storage_value);
    const mergedMetadata = buildProductLicenseMetadata({
      metadata,
      max_users,
      max_assets,
      asset_scope
    });

    const result = await query(
      `
      INSERT INTO product_licenses
      (
        product_id,
        license_key,
        start_date,
        end_date,
        grace_days,
        status,
        enforcement_mode,
        eps_value,
        storage_value,
        max_assets,
        metadata,
        support_start_date,
        support_end_date
      )
      VALUES
      (
        $1, $2, $3, $4,
        COALESCE($5, 0),
        COALESCE($6, 'active'),
        COALESCE($7, 'hard'),
        COALESCE($8, 0),
        COALESCE($9, 0),
        COALESCE($10, 0),
        COALESCE($11, '{}'::jsonb),
        COALESCE($12, CURRENT_TIMESTAMP),
        COALESCE($13, CURRENT_TIMESTAMP)
      )
      RETURNING *;
      `,
      [
        product_id,
        license_key,
        start_date || new Date(),
        end_date,
        grace_days || 0,
        status || 'active',
        enforcement_mode || 'hard',
        eps_value || 0,
        storageMB,
        max_assets ?? 0,
        mergedMetadata,
        support_start_date || new Date(),
        support_end_date || new Date()
      ],
      { isWrite: true }
    );

    return {
      message: 'Product license created successfully',
      license: formatProductLicense(result.rows[0])
    };
  } catch (error) {
    logger.error('Failed to create product license', { error: error.message });
    throw error;
  }
};

/**
 * Activate a license
 */
const activateLicense = async (licenseId) => {
  try {
    const result = await query(
      `UPDATE product_licenses
       SET status='active', start_date=NOW(), updated_at=NOW()
       WHERE product_license_id=$1 AND status='issued'
       RETURNING *`,
      [licenseId],
      { isWrite: true }
    );

    if (result.rowCount === 0) {
      const err = new Error('License not found or already active');
      err.status = 404;
      throw err;
    }

    logger.info('License activated successfully', {
      licenseId,
      endDate: result.rows[0]?.end_date
    });

    return {
      message: 'License activated',
      license: formatProductLicense(result.rows[0])
    };
  } catch (error) {
    logger.error('Failed to activate license', {
      error: error.message,
      licenseId
    });
    throw error;
  }
};

/**
 * Validate a license
 */
const validateLicense = async (licenseData) => {
  try {
    const { license_key, product_id } = licenseData;

    if (!license_key || !product_id) {
      const err = new Error('Missing required fields: license_key, product_id');
      err.status = 400;
      throw err;
    }

    const result = await query(
      `SELECT * FROM product_licenses 
       WHERE license_key = $1 
         AND product_id = $2 
         AND status IN ('active', 'validated')
         AND start_date <= NOW()
         AND grace_end_date >= NOW()`,
      [license_key, product_id]
    );

    if (result.rowCount === 0) {
      const err = new Error('License not valid, expired, or inactive');
      err.status = 404;
      throw err;
    }

    logger.info('License validated successfully', {
      licenseKey: license_key,
      productId: product_id
    });

    return {
      valid: true,
      license: formatProductLicense(result.rows[0])
    };
  } catch (error) {
    logger.error('Failed to validate license', {
      error: error.message,
      licenseKey: licenseData?.license_key,
      productId: licenseData?.product_id
    });
    throw error;
  }
};

/**
 * Renew a license
 */
// const renewLicense = async (licenseId, newEndDate) => {
//   try {
//     const result = await query(
//       `UPDATE licenses
//        SET end_date=$1, renewal_count=renewal_count+1, updated_at=NOW()
//        WHERE license_id=$2 AND status='active'
//        RETURNING *`,
//       [newEndDate, licenseId],
//       { isWrite: true }
//     );

//     if (result.rowCount === 0) {
//       const err = new Error('License not found or not active');
//       err.status = 404;
//       throw err;
//     }

//     logger.info('License renewed successfully', {
//       licenseId,
//       newEndDate
//     });

//     return {
//       message: 'License renewed',
//       license: result.rows[0]
//     };
//   } catch (error) {
//     logger.error('Failed to renew license', {
//       error: error.message,
//       licenseId,
//       newEndDate
//     });
//     throw error;
//   }
// };

const renewLicense = async (licenseId, payload) => {
  try {
    const {
      end_date,
      eps_value,
      storage_value,
      status,
      support_start_date,
      support_end_date,
      max_users,
      max_assets,
      asset_scope
    } = payload;

    let updates = [];
    let values = [];
    let index = 1;
    const metadataPatch = {};

    // Optional updates
    if (end_date !== undefined) {
      updates.push(`end_date = $${index++}`);
      values.push(end_date);
    }

    if (eps_value !== undefined) {
      updates.push(`eps_value = $${index++}`);
      values.push(eps_value);
    }

    if (storage_value !== undefined) {
      const storageMB =
        typeof storage_value === 'string'
          ? parseStorageToMB(storage_value)
          : Number(storage_value);
      updates.push(`storage_value = $${index++}`);
      values.push(storageMB);
    }

    if (status !== undefined) {
      updates.push(`status = $${index++}`);
      values.push(status);
    }

    if (support_start_date !== undefined) {
      updates.push(`support_start_date = $${index++}`);
      values.push(support_start_date);
    }

    if (support_end_date !== undefined) {
      updates.push(`support_end_date = $${index++}`);
      values.push(support_end_date);
    }

    if (max_assets !== undefined) {
      updates.push(`max_assets = $${index++}`);
      values.push(max_assets);
      metadataPatch.max_assets = max_assets;
    }

    if (max_users !== undefined) {
      metadataPatch.max_users = max_users;
    }

    if (asset_scope !== undefined) {
      metadataPatch.asset_scope = asset_scope;
    }

    if (Object.keys(metadataPatch).length > 0) {
      updates.push(
        `metadata = COALESCE(metadata, '{}'::jsonb) || $${index++}::jsonb`
      );
      values.push(JSON.stringify(metadataPatch));
    }

    if (updates.length === 0) {
      const err = new Error('At least one updatable field is required');
      err.status = 400;
      throw err;
    }

    // Always increment renewal + update timestamp
    updates.push(`renewal_count = renewal_count + 1`);
    updates.push(`updated_at = NOW()`);

    const queryText = `
      UPDATE product_licenses
      SET ${updates.join(', ')}
      WHERE license_id = $${index}
    
      RETURNING *;
    `;

    values.push(licenseId);

    const result = await query(queryText, values, { isWrite: true });

    if (result.rowCount === 0) {
      const err = new Error('License not found or not active');
      err.status = 404;
      throw err;
    }

    logger.info('License renewed successfully', {
      licenseId,
      updatedFields: {
        end_date,
        eps_value,
        storage_value,
        status,
        support_start_date,
        support_end_date,
        max_users,
        max_assets,
        asset_scope
      }
    });

    return {
      message: 'License renewed',
      license: formatProductLicense(result.rows[0])
    };

  } catch (error) {
    logger.error('Failed to renew license', {
      error: error.message,
      licenseId
    });
    throw error;
  }
};

/**
 * Revoke a license
 */
const revokeLicense = async (licenseId, reason) => {
  try {
    const result = await query(
      `UPDATE product_licenses
       SET status='revoked', revoked_reason=$1, updated_at=NOW()
       WHERE product_license_id=$2::uuid AND status!='revoked'
       RETURNING *`,
      [reason || 'No reason provided', licenseId],
      { isWrite: true }
    );

    if (result.rowCount === 0) {
      const err = new Error('License not found or already revoked');
      err.status = 404;
      throw err;
    }

    logger.info('License revoked successfully', {
      licenseId,
      reason: reason || 'No reason provided'
    });

    return {
      message: 'License revoked',
      license: formatProductLicense(result.rows[0])
    };
  } catch (error) {
    logger.error('Failed to revoke license', {
      error: error.message,
      licenseId,
      reason
    });
    throw error;
  }
};

/**
 * Expire a license manually
 */
const expireLicense = async (licenseId) => {
  try {
    const result = await query(
      `UPDATE product_licenses
       SET status='expired', updated_at=NOW()
       WHERE product_license_id=$1::uuid AND status IN ('active', 'validated')
       RETURNING *`,
      [licenseId],
      { isWrite: true }
    );

    if (result.rowCount === 0) {
      const err = new Error('License not found or not active');
      err.status = 404;
      throw err;
    }

    logger.info('License expired manually', {
      licenseId
    });

    return {
      message: 'License expired manually',
      license: formatProductLicense(result.rows[0])
    };
  } catch (error) {
    logger.error('Failed to expire license', {
      error: error.message,
      licenseId
    });
    throw error;
  }
};

/**
 * Get licenses for a specific user
 */
const getUserLicenses = async (userId) => {
  try {
    const result = await query(`
      SELECT 
        l.*,
        p.name AS product_name
      FROM product_licenses l
      LEFT JOIN products p ON l.product_id = p.product_id
      ORDER BY l.created_at DESC`,
      []
    );

    // console.log("result:::::::",result);

    logger.info('User licenses retrieved successfully', {
      userId,
      licenseCount: result.rows?.length || 0
    });

    return {
      licenses: result.rows.map(formatProductLicense)
    };
  } catch (error) {
    logger.error('Failed to get user licenses', {
      error: error.message,
      userId
    });
    throw error;
  }
};

/**
 * Get all licenses
 */
const getAllLicenses = async () => {
  try {
    const result = await query(
      `SELECT l.*, p.name AS product_name
       FROM product_licenses l
       LEFT JOIN products p ON l.product_id = p.product_id
       ORDER BY l.created_at DESC`
    );
   

    logger.info('All licenses retrieved successfully', {
      licenseCount: result.rows?.length || 0
    });

    return {
      licenses: result.rows.map(formatProductLicense)
    };
  } catch (error) {
    logger.error('Failed to get all licenses', {
      error: error.message
    });
    throw error;
  }
};

/**
 * Get license by ID
 */
const getLicenseById = async (licenseId) => {
  try {
    const result = await query(
      `SELECT l.*, p.name AS product_name
       FROM product_licenses l
       LEFT JOIN products p ON l.product_id = p.product_id
       WHERE l.product_license_id = $1::uuid`,
      [licenseId]
    );

    if (result.rowCount === 0) {
      const err = new Error('License not found');
      err.status = 404;
      throw err;
    }

    logger.info('License retrieved by ID', {
      licenseId
    });

    return {
      license: formatProductLicense(result.rows[0])
    };
  } catch (error) {
    logger.error('Failed to get license by ID', {
      error: error.message,
      licenseId
    });
    throw error;
  }
};

/**
 * Create a new product
 */
const createProduct = async (productData) => {
  try {
    const { name, description, price, supports_user_limits, supports_asset_limits, current_users, current_assets } = productData;
    
    const result = await query(
      `INSERT INTO products
        (name, description, price, supports_user_limits, supports_asset_limits, current_users, current_assets)
       VALUES ($1, $2, $3, COALESCE($4, true), COALESCE($5, true), COALESCE($6, 0), COALESCE($7, 0))
       RETURNING *`,
      [name, description || null, price || 0.00, supports_user_limits, supports_asset_limits, 0,0],
      { isWrite: true }
    );

    logger.info('Product created successfully', {
      productId: result.rows[0].product_id,
      productName: name
    });

    return {
      message: 'Product created successfully',
      product: result.rows[0]
    };
  } catch (error) {
    logger.error('Failed to create product', {
      error: error.message,
      productName: productData?.name
    });
    throw error;
  }
};

/**
 * Get all products
 */
const getAllProducts = async () => {
  try {
    const result = await query(
      `SELECT product_id,name,description,created_at
       FROM products
       ORDER BY product_id ASC`
    );

    logger.info('All products retrieved successfully', {
      productCount: result.rows?.length || 0
    });

    return {
      products: result.rows
    };
  } catch (error) {
    logger.error('Failed to get all products', {
      error: error.message
    });
    throw error;
  }
};

module.exports = {
  createPlatformLicense,
  getPlatformLicense,
  createProductLicense,
  createLicense,
  activateLicense,
  validateLicense,
  renewLicense,
  revokeLicense,
  expireLicense,
  getUserLicenses,
  getAllLicenses,
  getLicenseById,
  createProduct,
  getAllProducts
};
