const aisoc3Service = require('../Service/aisoc3');
const { getAlertInvestigation } = require('../Service/aisoc3/alertInvestigation');
const { submitAlertReview } = require('../Service/aisoc3/submitAlertReview');
const { windowFromQuery, datesFromQuery } = require('../Service/aisoc3/window');

const aisoc3Controller = {}

function detectorFromQuery(query) {
    return query.detector || query.detector_name || '';
}

aisoc3Controller.getModelBasedActiveAlert = async (req, res) => {
        const { date_from, date_to } = datesFromQuery(req.query);
        const { severity } = req.query;
        try {
            const result = await aisoc3Service.getModelBasedActiveAlert(date_to, date_from, severity);
            res.status(200).json({
                success: true,
                message: 'Model based active alert fetched successfully',
                data: result
            });
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    }
    aisoc3Controller.getModelBasedActiveAlertDrilldown = async (req, res) => {
        const { date_from, date_to } = datesFromQuery(req.query);
        const {
            detector_name,
            severity,
            page = '0',
            limit = '50',
            searchQuery = ''
        } = req.query;
    
        try {
            const currentPage = Math.max(0, parseInt(page, 10) || 0);
            const pageLimit = Math.max(1, parseInt(limit, 10) || 50);
    
            const result =
                await aisoc3Service.getModelBasedActiveAlertDrilldown({
                    date_from,
                    date_to,
                    detector_name,
                    severity,
                    page: currentPage,
                    limit: pageLimit,
                    searchQuery
                });
    
            return res.status(200).json({
                success: true,
                message: 'Model based active alert drilldown fetched successfully',
                data: result.data,
                pagination: result.pagination
            });
        } catch (error) {
            console.error('Model based active alert drilldown error:', error);
    
            return res.status(500).json({
                success: false,
                error: error.message
            });
        }
    };

aisoc3Controller.getAlertInvestigation = async (req, res) => {
    try {
        const window = windowFromQuery(req.query);
        const data = await getAlertInvestigation(req.params.id, window);
        return res.status(200).json({
            success: true,
            message: 'Alert loaded',
            data,
            errors: null
        });
    } catch (error) {
        const code = error.statusCode || 500;
        return res.status(code).json({
            success: false,
            message: error.message,
            data: null,
            errors: [error.message]
        });
    }
};

aisoc3Controller.submitAlertReview = async (req, res) => {
    try {
        const body = req.body || {};
        const data = await submitAlertReview(req.params.id, body);
        return res.status(200).json({
            success: true,
            message: 'Review saved',
            data,
            errors: null
        });
    } catch (error) {
        const code = error.statusCode || 500;
        return res.status(code).json({
            success: false,
            message: error.message,
            data: null,
            errors: [error.message]
        });
    }
};

aisoc3Controller.getRiskyUsers = async (req, res) => {
    const { date_from, date_to } = datesFromQuery(req.query);
    const { entity_type } = req.query;
    try {
        const result = await aisoc3Service.getRiskyUsers(date_to, date_from, entity_type);
        res.status(200).json({
            success: true,
            message: 'Risky users fetched successfully',
            data: result
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

aisoc3Controller.getMitreTechniquesCount = async (req, res) => {
    const { date_from, date_to } = datesFromQuery(req.query);
    try {
        const data = await aisoc3Service.getMitreTechniquesCount(date_from, date_to);
        res.status(200).json({
            success: true,
            message: 'MITRE technique counts fetched successfully',
            data
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
};

aisoc3Controller.getMitreTacticsCount = async (req, res) => {
    const { date_from, date_to } = datesFromQuery(req.query);
    try {
        const data = await aisoc3Service.getMitreTacticsCount(date_from, date_to);
        res.status(200).json({
            success: true,
            message: 'MITRE tactic counts fetched successfully',
            data
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
};

aisoc3Controller.getMitreTechniques = async (req, res) => {
    const { date_from, date_to } = datesFromQuery(req.query);
    try {
        const data = await aisoc3Service.getMitreTechniques(date_from, date_to);
        res.status(200).json({
            success: true,
            message: 'MITRE techniques fetched successfully',
            data
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
};

aisoc3Controller.getMitreTactics = async (req, res) => {
    const { date_from, date_to } = datesFromQuery(req.query);
    try {
        const data = await aisoc3Service.getMitreTactics(date_from, date_to);
        res.status(200).json({
            success: true,
            message: 'MITRE tactics fetched successfully',
            data
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
};

aisoc3Controller.getUnusualUserActivitiesCount = async (req, res) => {
    const { date_from, date_to } = datesFromQuery(req.query);
    const { module } = req.query;
    try {
        const data = await aisoc3Service.getUnusualUserActivitiesCount(
            date_from,
            date_to,
            module
        );
        res.status(200).json({
            success: true,
            message: 'Unusual user activities count fetched successfully',
            data
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
};

aisoc3Controller.getUnusualUserActivitiesDrilldown = async (req, res) => {
    const { date_from, date_to } = datesFromQuery(req.query);
    const {
        module,
        detector_name,
        severity,
        page = '0',
        limit = '50'
    } = req.query;

    try {
        const currentPage = Math.max(0, parseInt(page, 10) || 0);
        const pageLimit = Math.max(1, parseInt(limit, 10) || 50);
        const result = await aisoc3Service.getUnusualUserActivitiesDrilldown({
            date_from,
            date_to,
            module,
            detector_name,
            severity,
            page: currentPage,
            limit: pageLimit
        });

        return res.status(200).json({
            success: true,
            message: 'Unusual user activities drilldown fetched successfully',
            data: result.data,
            pagination: result.pagination
        });
    } catch (error) {
        console.error('Unusual user activities drilldown error:', error);
        return res.status(500).json({
            success: false,
            error: error.message
        });
    }
};

aisoc3Controller.getHighRiskRareEventsCount = async (req, res) => {
    const { date_from, date_to } = datesFromQuery(req.query);
    const { severity } = req.query;
    try {
        const data = await aisoc3Service.getHighRiskRareEventsCount(
            date_from,
            date_to,
            severity
        );
        res.status(200).json({
            success: true,
            message: 'High-risk rare events count fetched successfully',
            data
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
};

aisoc3Controller.getHighRiskRareEventsDrilldown = async (req, res) => {
    const { date_from, date_to } = datesFromQuery(req.query);
    const {
        severity,
        detector_name,
        page = '0',
        limit = '50'
    } = req.query;

    try {
        const currentPage = Math.max(0, parseInt(page, 10) || 0);
        const pageLimit = Math.max(1, parseInt(limit, 10) || 50);
        const result = await aisoc3Service.getHighRiskRareEventsDrilldown({
            date_from,
            date_to,
            severity,
            detector_name,
            page: currentPage,
            limit: pageLimit
        });

        return res.status(200).json({
            success: true,
            message: 'High-risk rare events drilldown fetched successfully',
            data: result.data,
            pagination: result.pagination
        });
    } catch (error) {
        console.error('High-risk rare events drilldown error:', error);
        return res.status(500).json({
            success: false,
            error: error.message
        });
    }
};

aisoc3Controller.getBruteForceDetectionsCount = async (req, res) => {
    const { date_from, date_to } = datesFromQuery(req.query);
    const { severity } = req.query;
    try {
        const data = await aisoc3Service.getBruteForceDetectionsCount(
            date_from,
            date_to,
            severity,
            detectorFromQuery(req.query)
        );
        res.status(200).json({
            success: true,
            message: 'Brute-force detections count fetched successfully',
            data
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
};

aisoc3Controller.getBruteForceDetectionsDrilldown = async (req, res) => {
    const { date_from, date_to } = datesFromQuery(req.query);
    const { severity, page = '0', limit = '50' } = req.query;

    try {
        const currentPage = Math.max(0, parseInt(page, 10) || 0);
        const pageLimit = Math.max(1, parseInt(limit, 10) || 50);
        const result = await aisoc3Service.getBruteForceDetectionsDrilldown({
            date_from,
            date_to,
            severity,
            detector_name: detectorFromQuery(req.query),
            page: currentPage,
            limit: pageLimit
        });

        return res.status(200).json({
            success: true,
            message: 'Brute-force detections drilldown fetched successfully',
            data: result.data,
            pagination: result.pagination
        });
    } catch (error) {
        console.error('Brute-force detections drilldown error:', error);
        return res.status(500).json({
            success: false,
            error: error.message
        });
    }
};

aisoc3Controller.getPrivilegeEscalationCount = async (req, res) => {
    const { date_from, date_to } = datesFromQuery(req.query);
    const { severity } = req.query;
    try {
        const data = await aisoc3Service.getPrivilegeEscalationCount(
            date_from,
            date_to,
            severity,
            detectorFromQuery(req.query)
        );
        res.status(200).json({
            success: true,
            message: 'Privilege escalation count fetched successfully',
            data
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
};

aisoc3Controller.getPrivilegeEscalationDrilldown = async (req, res) => {
    const { date_from, date_to } = datesFromQuery(req.query);
    const { severity, page = '0', limit = '50' } = req.query;

    try {
        const currentPage = Math.max(0, parseInt(page, 10) || 0);
        const pageLimit = Math.max(1, parseInt(limit, 10) || 50);
        const result = await aisoc3Service.getPrivilegeEscalationDrilldown({
            date_from,
            date_to,
            severity,
            detector_name: detectorFromQuery(req.query),
            page: currentPage,
            limit: pageLimit
        });

        return res.status(200).json({
            success: true,
            message: 'Privilege escalation drilldown fetched successfully',
            data: result.data,
            pagination: result.pagination
        });
    } catch (error) {
        console.error('Privilege escalation drilldown error:', error);
        return res.status(500).json({
            success: false,
            error: error.message
        });
    }
};

module.exports = aisoc3Controller;
