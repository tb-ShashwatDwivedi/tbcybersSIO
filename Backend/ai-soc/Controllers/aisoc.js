const aisocService = require('../Service/aisoc');
const aisocController = {};

aisocController.AverageRarityScore = async (req, res) => {
    const { date_from, date_to } = req.query;
    try {
        const averageRarityScore = await aisocService.AverageRarityScore(date_from, date_to);
        res.status(200).json({ success: true, data: averageRarityScore });
    } catch (error) {
        console.error('Error in aisocController.AverageRarityScore:', error);
        res.status(500).json({ success: false, message: 'Failed to get average rarity score', error });
    }   
}

aisocController.RareEventsCount = async (req, res) => {
    const { date_from, date_to } = req.query;
    try {
        const rareEventsCount = await aisocService.RareEventsCount(date_from, date_to);
        res.status(200).json({ success: true, data: rareEventsCount });
    } catch (error) {
        console.error('Error in aisocController.RareEventsCount:', error);
        res.status(500).json({ success: false, message: 'Failed to get rare events count', error });
    }
}

aisocController.ExtremelyRareEvents = async (req, res) => {
    const { date_from, date_to } = req.query;
    try {
        const extremelyRareEvents = await aisocService.ExtremelyRareEvents(date_from, date_to);
        res.status(200).json({ success: true, data: extremelyRareEvents });
    } catch (error) {
        console.error('Error in aisocController.ExtremelyRareEvents:', error);
        res.status(500).json({ success: false, message: 'Failed to get extremely rare events', error });
    }
}

aisocController.RareUsers = async (req, res) => {
    const { date_from, date_to } = req.query;
    try {
        const rareUsers = await aisocService.RareUsers(date_from, date_to);
        res.status(200).json({ success: true, data: rareUsers });
    } catch (error) {
        console.error('Error in aisocController.RareUsers:', error);
        res.status(500).json({ success: false, message: 'Failed to get rare users', error });
    }
}

aisocController.RareHosts = async (req, res) => {
    const { date_from, date_to } = req.query;
    try {
        const rareHosts = await aisocService.RareHosts(date_from, date_to);
        res.status(200).json({ success: true, data: rareHosts });
    } catch (error) {
        console.error('Error in aisocController.RareHosts:', error);
        res.status(500).json({ success: false, message: 'Failed to get rare hosts', error });
    }
}       

aisocController.RareProcesses = async (req, res) => {
    const { date_from, date_to } = req.query;
    try {
        const rareProcesses = await aisocService.RareProcesses(date_from, date_to);
        res.status(200).json({ success: true, data: rareProcesses });
    } catch (error) {
        console.error('Error in aisocController.RareProcesses:', error);
        res.status(500).json({ success: false, message: 'Failed to get rare processes', error });
    }
}

aisocController.RareIPs = async (req, res) => {
    const { date_from, date_to } = req.query;
    try {
        const rareIPs = await aisocService.RareIPs(date_from, date_to);
        res.status(200).json({ success: true, data: rareIPs });
    } catch (error) {
        console.error('Error in aisocController.RareIPs:', error);
        res.status(500).json({ success: false, message: 'Failed to get rare IPs', error });
    }
}

aisocController.HostBaselines = async (req, res) => {
    const { date_from, date_to } = req.query;
    try {
        const hostBaselines = await aisocService.HostBaselines(date_from, date_to);
        res.status(200).json({ success: true, data: hostBaselines });
    } catch (error) {
        console.error('Error in aisocController.HostBaselines:', error);
        res.status(500).json({ success: false, message: 'Failed to get host baselines', error });
    }
}

aisocController.IPBaselines = async (req, res) => {
    const { date_from, date_to } = req.query;
    try {
        const ipBaselines = await aisocService.IPBaselines(date_from, date_to);
        res.status(200).json({ success: true, data: ipBaselines });
    } catch (error) {
        console.error('Error in aisocController.IPBaselines:', error);
        res.status(500).json({ success: false, message: 'Failed to get ip baselines', error });
    }
}

aisocController.ProcessBaselines = async (req, res) => {
    const { date_from, date_to } = req.query;
    try {
        const processBaselines = await aisocService.ProcessBaselines(date_from, date_to);
        res.status(200).json({ success: true, data: processBaselines });
    } catch (error) {
        console.error('Error in aisocController.ProcessBaselines:', error);
        res.status(500).json({ success: false, message: 'Failed to get process baselines', error });
    }
}

aisocController.TotalAnomaliesDetected = async (req, res) => {
    const { date_from, date_to } = req.query;
    try {
        const totalAnomaliesDetected = await aisocService.TotalAnomaliesDetected(date_from, date_to);
        res.status(200).json({ success: true, data: totalAnomaliesDetected });
    } catch (error) {
        console.error('Error in aisocController.TotalAnomaliesDetected:', error);
        res.status(500).json({ success: false, message: 'Failed to get total anomalies detected', error });
    }
}

aisocController.AverageAnomalyScore = async (req, res) => {
    const { date_from, date_to } = req.query;
    try {
        const averageAnomalyScore = await aisocService.AverageAnomalyScore(date_from, date_to);
        res.status(200).json({ success: true, data: averageAnomalyScore });
    } catch (error) {
        console.error('Error in aisocController.AverageAnomalyScore:', error);
        res.status(500).json({ success: false, message: 'Failed to get average anomaly score', error });
    }
}

aisocController.HighConfidenceAnomalies = async (req, res) => {
    const { date_from, date_to } = req.query;
    try {
        const highConfidenceAnomalies = await aisocService.HighConfidenceAnomalies(date_from, date_to);
        res.status(200).json({ success: true, data: highConfidenceAnomalies });
    } catch (error) {
        console.error('Error in aisocController.HighConfidenceAnomalies:', error);
        res.status(500).json({ success: false, message: 'Failed to get high confidence anomalies', error });
    }
}
 
aisocController.TopAnomalousUsers = async (req, res) => {
    const { date_from, date_to } = req.query;
    try {
        const topAnomalousUsers = await aisocService.TopAnomalousUsers(date_from, date_to);
        res.status(200).json({ success: true, data: topAnomalousUsers });
    } catch (error) {
        console.error('Error in aisocController.TopAnomalousUsers:', error);
        res.status(500).json({ success: false, message: 'Failed to get top anomalous users', error });
    }
}

aisocController.TopAnomalousHosts = async (req, res) => {
    const { date_from, date_to } = req.query;
    try {
        const topAnomalousHosts = await aisocService.TopAnomalousHosts(date_from, date_to);
        res.status(200).json({ success: true, data: topAnomalousHosts });
    } catch (error) {
        console.error('Error in aisocController.TopAnomalousHosts:', error);
        res.status(500).json({ success: false, message: 'Failed to get top anomalous hosts', error });
    }
}

aisocController.TopAnomalousProcesses = async (req, res) => {
    const { date_from, date_to } = req.query;
    try {
        const topAnomalousProcesses = await aisocService.TopAnomalousProcesses(date_from, date_to);
        res.status(200).json({ success: true, data: topAnomalousProcesses });
    } catch (error) {
        console.error('Error in aisocController.TopAnomalousProcesses:', error);
        res.status(500).json({ success: false, message: 'Failed to get top anomalous processes', error });
    }
}

aisocController.RiskDistribution = async (req, res) => {
    const { date_from, date_to } = req.query;
    try {
        const riskDistribution = await aisocService.RiskDistribution(date_from, date_to);
        res.status(200).json({ success: true, data: riskDistribution });
    } catch (error) {
        console.error('Error in aisocController.RiskDistribution:', error);
        res.status(500).json({ success: false, message: 'Failed to get risk distribution', error });
    }
}

aisocController.TopRiskUsers = async (req, res) => {
    const { date_from, date_to } = req.query;
    try {
        const topRiskUsers = await aisocService.TopRiskUsers(date_from, date_to);
        res.status(200).json({ success: true, data: topRiskUsers });
    } catch (error) {
        console.error('Error in aisocController.TopRiskUsers:', error);
        res.status(500).json({ success: false, message: 'Failed to get top risk users', error });
    }
}

aisocController.TopRiskHosts = async (req, res) => {
    const { date_from, date_to } = req.query;
    try {
        const topRiskHosts = await aisocService.TopRiskHosts(date_from, date_to);
        res.status(200).json({ success: true, data: topRiskHosts });
    } catch (error) {
        console.error('Error in aisocController.TopRiskHosts:', error);
        res.status(500).json({ success: false, message: 'Failed to get top risk hosts', error });
    }
}

aisocController.TopRiskProcesses = async (req, res) => {
    const { date_from, date_to } = req.query;
    try {
        const topRiskProcesses = await aisocService.TopRiskProcesses(date_from, date_to);
        res.status(200).json({ success: true, data: topRiskProcesses });
    } catch (error) {
        console.error('Error in aisocController.TopRiskProcesses:', error);
        res.status(500).json({ success: false, message: 'Failed to get top risk processes', error });
    }
}

aisocController.TopRiskEntities = async (req, res) => {
    const { date_from, date_to } = req.query;
    try {
        const topRiskEntities = await aisocService.TopRiskEntities(date_from, date_to);
        res.status(200).json({ success: true, data: topRiskEntities });
    } catch (error) {
        console.error('Error in aisocController.TopRiskEntities:', error);
        res.status(500).json({ success: false, message: 'Failed to get top risk entities', error });
    }
}

aisocController.DetectorPerformance = async (req, res) => {
    const { date_from, date_to } = req.query;
    try {
        const detectorPerformance = await aisocService.DetectorPerformance(date_from, date_to);
        res.status(200).json({ success: true, data: detectorPerformance });
    } catch (error) {
        console.error('Error in aisocController.DetectorPerformance:', error);
        res.status(500).json({ success: false, message: 'Failed to get detector performance', error });
    }
}

aisocController.DetectorCoverage = async (req, res) => {
    const { date_from, date_to } = req.query;
    try {
        const detectorCoverage = await aisocService.DetectorCoverage(date_from, date_to);
        res.status(200).json({ success: true, data: detectorCoverage });
    } catch (error) {
        console.error('Error in aisocController.DetectorCoverage:', error);
        res.status(500).json({ success: false, message: 'Failed to get detector coverage', error });
    }
}

aisocController.AICconfidenceScore = async (req, res) => {
    const { date_from, date_to } = req.query;
    try {
        const aICconfidenceScore = await aisocService.AICconfidenceScore(date_from, date_to);
        res.status(200).json({ success: true, data: aICconfidenceScore });
    } catch (error) {
        console.error('Error in aisocController.AICconfidenceScore:', error);
        res.status(500).json({ success: false, message: 'Failed to get aic confidence score', error });
    }
}

aisocController.DetectionEfficiency = async (req, res) => {
    const { date_from, date_to } = req.query;
    
    try {
        const detectionEfficiency = await aisocService.DetectionEfficiency(date_from, date_to);
        res.status(200).json({ success: true, data: detectionEfficiency });
    } catch (error) {
        console.error('Error in aisocController.DetectionEfficiency:', error);
        res.status(500).json({ success: false, message: 'Failed to get detection efficiency', error });
    }
}

aisocController.LoginAttempts = async (req, res) => {
    const { date_from, date_to } = req.query;
    try {
        const loginAttempts = await aisocService.LoginAttempts(date_from, date_to);
        res.status(200).json({ success: true, data: loginAttempts });
    } catch (error) {
        console.error('Error in aisocController.LoginAttempts:', error);
        res.status(500).json({ success: false, message: 'Failed to get login attempts', error });
    }
}



module.exports = aisocController;
