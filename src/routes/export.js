const express = require('express');
const redirectGenerator = require('../services/redirectGenerator');

const router = express.Router();

// POST /api/export/yoast - Generate Yoast CSV export
router.post('/yoast', async (req, res) => {
  try {
    const { results } = req.body;

    if (!results || !Array.isArray(results)) {
      return res.status(400).json({ error: 'Results array is required' });
    }

    if (results.length === 0) {
      return res.status(400).json({ error: 'No results to export' });
    }

    // Generate Yoast CSV content
    const csvContent = redirectGenerator.generateYoastCSV(results);

    // Set headers for file download
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="yoast-redirects.csv"');
    res.setHeader('Content-Length', Buffer.byteLength(csvContent, 'utf8'));

    res.send(csvContent);

  } catch (error) {
    console.error('Yoast export error:', error);
    res.status(500).json({ error: 'Failed to generate Yoast export' });
  }
});

// POST /api/export/htaccess - Generate .htaccess rules
router.post('/htaccess', async (req, res) => {
  try {
    const { results } = req.body;

    if (!results || !Array.isArray(results)) {
      return res.status(400).json({ error: 'Results array is required' });
    }

    if (results.length === 0) {
      return res.status(400).json({ error: 'No results to export' });
    }

    // Generate .htaccess content
    const htaccessContent = redirectGenerator.generateHtaccess(results);

    res.json({
      success: true,
      htaccess: htaccessContent,
      ruleCount: results.length
    });

  } catch (error) {
    console.error('Htaccess export error:', error);
    res.status(500).json({ error: 'Failed to generate .htaccess export' });
  }
});

// POST /api/export/preview - Generate preview of redirects
router.post('/preview', async (req, res) => {
  try {
    const { results, format = 'htaccess' } = req.body;

    if (!results || !Array.isArray(results)) {
      return res.status(400).json({ error: 'Results array is required' });
    }

    if (results.length === 0) {
      return res.status(400).json({ error: 'No results to preview' });
    }

    let content;
    let contentType;

    switch (format.toLowerCase()) {
      case 'yoast':
        content = redirectGenerator.generateYoastCSV(results);
        contentType = 'text/csv';
        break;
      case 'htaccess':
      default:
        content = redirectGenerator.generateHtaccess(results);
        contentType = 'text/plain';
        break;
    }

    res.json({
      success: true,
      content,
      contentType,
      format,
      ruleCount: results.length
    });

  } catch (error) {
    console.error('Preview export error:', error);
    res.status(500).json({ error: 'Failed to generate preview' });
  }
});

// GET /api/export/stats/:sessionId - Get export statistics
router.get('/stats', (req, res) => {
  try {
    const { results } = req.query;
    
    if (!results) {
      return res.status(400).json({ error: 'Results parameter is required' });
    }

    const parsedResults = JSON.parse(results);
    
    if (!Array.isArray(parsedResults)) {
      return res.status(400).json({ error: 'Results must be an array' });
    }

    const stats = {
      total: parsedResults.length,
      redirects: parsedResults.filter(r => r.redirectType === 301).length,
      gone: parsedResults.filter(r => r.redirectType === 410).length,
      manualOverrides: parsedResults.filter(r => r.manualOverride).length,
      highConfidence: parsedResults.filter(r => r.confidence >= 0.8).length,
      mediumConfidence: parsedResults.filter(r => r.confidence >= 0.6 && r.confidence < 0.8).length,
      lowConfidence: parsedResults.filter(r => r.confidence < 0.6).length,
      averageConfidence: parsedResults.length > 0 ? 
        parsedResults.reduce((sum, r) => sum + r.confidence, 0) / parsedResults.length : 0
    };

    res.json({
      success: true,
      stats
    });

  } catch (error) {
    console.error('Stats error:', error);
    res.status(500).json({ error: 'Failed to calculate statistics' });
  }
});

module.exports = router;