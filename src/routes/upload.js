const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
const csvParser = require('../services/csvParser');
const { v4: uuidv4 } = require('uuid');

const router = express.Router();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = process.env.UPLOAD_DIR || './uploads';
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${uuidv4()}-${Date.now()}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE?.replace('MB', '')) * 1024 * 1024 || 10 * 1024 * 1024, // Default 10MB
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'text/csv' || path.extname(file.originalname).toLowerCase() === '.csv') {
      cb(null, true);
    } else {
      cb(new Error('Only CSV files are allowed'));
    }
  }
});

// In-memory session storage (in production, use Redis or database)
const sessions = new Map();

// POST /api/upload - Handle GSC 404 CSV upload
router.post('/', upload.single('gscFile'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const { sitemapUrl, apiKey } = req.body;

    if (!sitemapUrl || !apiKey) {
      // Clean up uploaded file
      await fs.unlink(req.file.path).catch(console.error);
      return res.status(400).json({ error: 'Sitemap URL and API key are required' });
    }

    // Validate and parse CSV
    const gsc404Data = await csvParser.parseGSCFile(req.file.path);

    if (!gsc404Data || gsc404Data.length === 0) {
      // Clean up uploaded file
      await fs.unlink(req.file.path).catch(console.error);
      return res.status(400).json({ error: 'No valid 404 URLs found in CSV file' });
    }

    // Create session
    const sessionId = uuidv4();
    sessions.set(sessionId, {
      id: sessionId,
      filePath: req.file.path,
      fileName: req.file.originalname,
      sitemapUrl,
      apiKey,
      gsc404Data,
      status: 'uploaded',
      createdAt: new Date(),
      results: []
    });

    // Clean up old sessions (older than 1 hour)
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    for (const [id, session] of sessions.entries()) {
      if (session.createdAt < oneHourAgo) {
        // Clean up file if exists
        if (session.filePath) {
          await fs.unlink(session.filePath).catch(console.error);
        }
        sessions.delete(id);
      }
    }

    console.log(`File uploaded successfully: ${req.file.originalname} (${gsc404Data.length} URLs)`);

    res.json({
      success: true,
      sessionId,
      message: 'File uploaded and parsed successfully',
      urlCount: gsc404Data.length,
      sampleUrls: gsc404Data.slice(0, 5).map(item => item.url) // First 5 URLs for preview
    });

  } catch (error) {
    console.error('Upload error:', error);
    
    // Clean up file on error
    if (req.file && req.file.path) {
      await fs.unlink(req.file.path).catch(console.error);
    }

    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'File size exceeds limit' });
    }

    if (error.message.includes('CSV')) {
      return res.status(400).json({ error: error.message });
    }

    res.status(500).json({ error: 'File upload failed' });
  }
});

// GET /api/upload/session/:id - Get session info
router.get('/session/:id', (req, res) => {
  const session = sessions.get(req.params.id);
  
  if (!session) {
    return res.status(404).json({ error: 'Session not found' });
  }

  // Don't return sensitive data
  const { apiKey, ...sessionInfo } = session;
  
  res.json({
    success: true,
    session: {
      ...sessionInfo,
      hasApiKey: !!apiKey
    }
  });
});

// DELETE /api/upload/session/:id - Clean up session
router.delete('/session/:id', async (req, res) => {
  const session = sessions.get(req.params.id);
  
  if (!session) {
    return res.status(404).json({ error: 'Session not found' });
  }

  // Clean up file
  if (session.filePath) {
    await fs.unlink(session.filePath).catch(console.error);
  }

  sessions.delete(req.params.id);

  res.json({
    success: true,
    message: 'Session cleaned up successfully'
  });
});

// POST /api/upload/sitemap-xml - Parse manually pasted sitemap XML
router.post('/sitemap-xml', async (req, res) => {
  try {
    const { xmlContent, baseUrl } = req.body;
    
    if (!xmlContent || !xmlContent.trim()) {
      return res.status(400).json({ error: 'XML content is required' });
    }

    // Import sitemap service
    const SitemapService = require('../services/sitemap');
    const sitemapService = new SitemapService();

    console.log(`Processing manually provided sitemap XML (${xmlContent.length} characters)`);
    
    // Parse the XML content
    const urls = await sitemapService.parseXmlContent(xmlContent, baseUrl);
    
    // Create session to store results
    const sessionId = uuidv4();
    const gsc404Data = urls.map(urlData => ({
      url: urlData.url,
      lastModified: urlData.lastModified,
      priority: urlData.priority,
      changeFreq: urlData.changeFreq
    }));

    sessions.set(sessionId, {
      sessionId,
      gsc404Data,
      createdAt: new Date(),
      source: 'manual-sitemap-xml',
      baseUrl: baseUrl || 'unknown'
    });

    // Clean up old sessions (same logic as file upload)
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    for (const [id, session] of sessions.entries()) {
      if (session.createdAt < oneHourAgo) {
        sessions.delete(id);
      }
    }

    console.log(`Sitemap XML processed successfully: ${gsc404Data.length} URLs found`);

    res.json({
      success: true,
      sessionId,
      message: 'Sitemap XML processed successfully',
      urlCount: gsc404Data.length,
      sampleUrls: gsc404Data.slice(0, 5).map(item => item.url), // First 5 URLs for preview
      stats: {
        totalUrls: urls.length,
        urlsWithDates: urls.filter(u => u.lastModified).length,
        urlsWithPriority: urls.filter(u => u.priority !== null).length,
        domains: [...new Set(urls.map(u => {
          try { return new URL(u.url).hostname; } catch { return 'unknown'; }
        }))],
      }
    });

  } catch (error) {
    console.error('Sitemap XML processing error:', error);
    
    if (error.message.includes('parse') || error.message.includes('XML')) {
      return res.status(400).json({ 
        error: 'Invalid XML format. Please check your sitemap XML content.',
        details: error.message 
      });
    }

    res.status(500).json({ error: 'Sitemap processing failed' });
  }
});

// Export sessions for use in other routes
router.sessions = sessions;

module.exports = router;