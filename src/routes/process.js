const express = require('express');
const sitemapService = require('../services/sitemap');
const geminiService = require('../services/gemini');
const urlAnalyzer = require('../utils/urlAnalyzer');
const matchingAlgorithm = require('../utils/matchingAlgorithm');

const router = express.Router();

// Import sessions from upload route (in production, use shared storage)
let sessions;
setTimeout(() => {
  sessions = require('./upload').sessions;
}, 100);

// POST /api/process/validate-sitemap - Validate sitemap URL
router.post('/validate-sitemap', async (req, res) => {
  try {
    const { sitemapUrl } = req.body;

    if (!sitemapUrl) {
      return res.status(400).json({ error: 'Sitemap URL is required' });
    }

    // Validate URL format
    try {
      new URL(sitemapUrl);
    } catch (urlError) {
      return res.status(400).json({ error: 'Invalid URL format' });
    }

    const sitemapData = await sitemapService.fetchAndParseSitemap(sitemapUrl);
    
    res.json({
      success: true,
      message: 'Sitemap is valid',
      urlCount: sitemapData.length,
      sampleUrls: sitemapData.slice(0, 5).map(item => item.url)
    });

  } catch (error) {
    console.error('Sitemap validation error:', error);
    res.status(400).json({ 
      error: error.message || 'Failed to validate sitemap' 
    });
  }
});

// POST /api/process/test-api - Test Gemini API key
router.post('/test-api', async (req, res) => {
  try {
    const { apiKey } = req.body;

    if (!apiKey) {
      return res.status(400).json({ error: 'API key is required' });
    }

    const isValid = await geminiService.testApiKey(apiKey);
    
    if (isValid) {
      res.json({
        success: true,
        message: 'API key is valid'
      });
    } else {
      res.status(400).json({
        error: 'Invalid API key or API access denied'
      });
    }

  } catch (error) {
    console.error('API test error:', error);
    res.status(400).json({ 
      error: 'Failed to test API key' 
    });
  }
});

// POST /api/process - Start processing redirects
router.post('/', async (req, res) => {
  try {
    const { sessionId } = req.body;

    if (!sessionId) {
      return res.status(400).json({ error: 'Session ID is required' });
    }

    const session = sessions?.get(sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    if (session.status === 'processing') {
      return res.status(400).json({ error: 'Processing already in progress' });
    }

    // Update session status
    session.status = 'processing';
    session.startedAt = new Date();

    // Start background processing
    processRedirectsAsync(session);

    res.json({
      success: true,
      message: 'Processing started',
      sessionId
    });

  } catch (error) {
    console.error('Process start error:', error);
    res.status(500).json({ error: 'Failed to start processing' });
  }
});

// GET /api/process/results/:sessionId - Get processing results
router.get('/results/:sessionId', (req, res) => {
  try {
    const session = sessions?.get(req.params.sessionId);
    
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    res.json({
      success: true,
      status: session.status,
      progress: session.progress || 0,
      message: session.message || '',
      results: session.results || [],
      error: session.error,
      processedCount: session.processedCount || 0,
      totalCount: session.gsc404Data?.length || 0
    });

  } catch (error) {
    console.error('Results fetch error:', error);
    res.status(500).json({ error: 'Failed to get results' });
  }
});

// Async processing function
async function processRedirectsAsync(session) {
  try {
    const { gsc404Data, sitemapUrl, apiKey } = session;
    
    // Update progress
    session.progress = 10;
    session.message = 'Fetching sitemap data...';

    // Fetch sitemap
    const sitemapData = await sitemapService.fetchAndParseSitemap(sitemapUrl);
    
    session.progress = 20;
    session.message = 'Analyzing URLs...';

    // Process URLs in batches
    const batchSize = parseInt(process.env.BATCH_SIZE) || 50;
    const results = [];
    const totalUrls = gsc404Data.length;
    let processedCount = 0;

    for (let i = 0; i < gsc404Data.length; i += batchSize) {
      const batch = gsc404Data.slice(i, i + batchSize);
      
      session.message = `Processing batch ${Math.floor(i/batchSize) + 1}/${Math.ceil(totalUrls/batchSize)}...`;
      
      // Process each URL in the batch
      for (const gscUrl of batch) {
        try {
          // Analyze 404 URL
          const urlAnalysis = urlAnalyzer.analyzeUrl(gscUrl.url);
          
          // Find potential matches using AI
          const matches = await matchingAlgorithm.findMatches(
            urlAnalysis,
            sitemapData,
            apiKey
          );

          // Select best match
          const bestMatch = matches.length > 0 ? matches[0] : null;
          
          const result = {
            sourceUrl: gscUrl.url,
            targetUrl: bestMatch?.url || null,
            confidence: bestMatch?.confidence || 0,
            redirectType: bestMatch ? 301 : 410,
            reasoning: bestMatch?.reasoning || 'No suitable match found',
            manualOverride: false,
            lastCrawled: gscUrl.lastCrawled
          };

          results.push(result);
          processedCount++;

          // Update progress
          const progressPercent = Math.floor((processedCount / totalUrls) * 70) + 20; // 20-90%
          session.progress = progressPercent;
          session.processedCount = processedCount;

          // Rate limiting
          await new Promise(resolve => setTimeout(resolve, 
            parseInt(process.env.API_RATE_LIMIT_MS) || 1000
          ));

        } catch (urlError) {
          console.error(`Error processing URL ${gscUrl.url}:`, urlError);
          
          // Add failed result
          results.push({
            sourceUrl: gscUrl.url,
            targetUrl: null,
            confidence: 0,
            redirectType: 410,
            reasoning: 'Processing failed',
            manualOverride: false,
            lastCrawled: gscUrl.lastCrawled
          });
          
          processedCount++;
          session.processedCount = processedCount;
        }
      }
    }

    // Complete processing
    session.status = 'completed';
    session.progress = 100;
    session.message = 'Processing completed successfully';
    session.results = results;
    session.completedAt = new Date();

    console.log(`Processing completed for session ${session.id}: ${results.length} URLs processed`);

  } catch (error) {
    console.error('Processing error:', error);
    session.status = 'error';
    session.error = error.message || 'Processing failed';
    session.message = 'Processing failed';
  }
}

module.exports = router;