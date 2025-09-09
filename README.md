# 404 Redirect Automation Web App

A powerful web application that automates the process of converting Google Search Console 404 reports into redirect files for Yoast SEO Premium and .htaccess implementation. Uses Google Gemini AI 2.5 Pro to intelligently match 404 URLs to appropriate existing pages from your website's sitemap.

## Features

### Core Functionality
- **GSC 404 Upload**: Process CSV files from Google Search Console
- **Sitemap Integration**: Automatically fetch and parse XML sitemaps
- **AI-Powered Matching**: Use Google Gemini AI for intelligent URL matching
- **Multiple Export Formats**: Generate Yoast CSV, .htaccess, Nginx, and mod_rewrite rules
- **Batch Processing**: Handle large datasets efficiently
- **Manual Override**: Review and adjust AI suggestions

### Technical Features
- **Responsive Web Interface**: Works on desktop and mobile
- **Real-time Progress**: Live updates during processing
- **Confidence Scoring**: AI provides confidence scores for each match
- **Security Hardened**: Input validation, rate limiting, XSS protection
- **Containerized**: Ready for Docker deployment
- **Memory Efficient**: Handles large files with streaming

## Quick Start

### Prerequisites
- Node.js 18+ 
- Google Gemini API key
- Domain access to target website's sitemap

### Installation

1. **Clone and setup**:
   ```bash
   git clone <repository>
   cd 404-redirect-automation
   npm install
   ```

2. **Configure environment**:
   ```bash
   cp .env.example .env
   # Edit .env with your settings
   ```

3. **Set required environment variables**:
   ```bash
   GOOGLE_GEMINI_API_KEY=your_api_key_here
   PORT=3000
   ```

4. **Start the application**:
   ```bash
   npm start
   ```

5. **Open browser**: Navigate to `http://localhost:3000`

### Docker Deployment

```bash
# Build image
docker build -t redirect-automation .

# Run container
docker run -p 3000:3000 -e GOOGLE_GEMINI_API_KEY=your_key redirect-automation
```

## Usage Guide

### Step 1: Upload GSC 404 Report
1. Download 404 report CSV from Google Search Console
2. Drag & drop or select the CSV file in the upload area
3. Ensure CSV contains columns: `URL`, `Last crawled`

### Step 2: Configure Sitemap
1. Enter your website's sitemap URL (e.g., `https://example.com/sitemap.xml`)
2. Click "Validate" to verify the sitemap is accessible
3. The system will automatically fetch and parse all URLs

### Step 3: Setup AI Integration  
1. Enter your Google Gemini API key
2. Click "Test" to verify the key works
3. The system will use AI to match 404 URLs to sitemap URLs

### Step 4: Process & Review
1. Click "Start Processing" to begin AI analysis
2. Monitor progress as URLs are analyzed in batches
3. Review results showing confidence scores and suggested matches
4. Edit any matches manually if needed

### Step 5: Export Redirects
- **Yoast SEO**: Download CSV for import into Yoast SEO Premium
- **.htaccess**: Copy redirect rules to clipboard for Apache servers
- **Preview**: View generated rules before implementing

## Configuration

### Environment Variables

```bash
# Required
GOOGLE_GEMINI_API_KEY=your_gemini_api_key

# Optional
PORT=3000
NODE_ENV=production
MAX_FILE_SIZE=10MB
UPLOAD_DIR=./uploads
BATCH_SIZE=50
API_RATE_LIMIT_MS=1000
```

### Processing Options
- **Batch Size**: Number of URLs processed simultaneously (default: 50)
- **Rate Limiting**: Delay between API calls (default: 1000ms)
- **Confidence Threshold**: Minimum confidence for matches (default: 0.4)
- **Max File Size**: Upload limit (default: 10MB)

## API Endpoints

### Upload & Session Management
- `POST /api/upload` - Upload GSC 404 CSV file
- `GET /api/upload/session/:id` - Get session information
- `DELETE /api/upload/session/:id` - Clean up session

### Processing
- `POST /api/process/validate-sitemap` - Validate sitemap URL
- `POST /api/process/test-api` - Test Gemini API key
- `POST /api/process` - Start redirect processing
- `GET /api/process/results/:sessionId` - Get processing results

### Export
- `POST /api/export/yoast` - Generate Yoast CSV download
- `POST /api/export/htaccess` - Generate .htaccess rules
- `POST /api/export/preview` - Preview export in different formats

### Monitoring
- `GET /health` - Health check endpoint

## Output Formats

### Yoast SEO CSV
```csv
Origin,Target,Type,Format
"/old-page","/new-page","301","plain"
"/missing-page","","410","plain"
```

### Apache .htaccess
```apache
# 301 Permanent Redirects
Redirect 301 /old-page /new-page

# 410 Gone
Redirect 410 /missing-page
```

### Nginx
```nginx
# 301 Permanent Redirects
rewrite ^/old-page$ /new-page permanent;

# 410 Gone
location = /missing-page { return 410; }
```

## Architecture

### Project Structure
```
404-redirect-automation/
├── server.js              # Express server
├── package.json           # Dependencies
├── Dockerfile             # Container config
├── public/                # Frontend assets
│   ├── index.html         # Main UI
│   ├── style.css          # Styling
│   └── script.js          # Client-side logic
├── src/
│   ├── routes/            # API endpoints
│   │   ├── upload.js      # File upload handling
│   │   ├── process.js     # URL processing
│   │   └── export.js      # Export generation
│   ├── services/          # Core services
│   │   ├── gemini.js      # AI integration
│   │   ├── sitemap.js     # Sitemap processing
│   │   ├── csvParser.js   # CSV parsing
│   │   └── redirectGenerator.js # Export generation
│   └── utils/             # Utilities
│       ├── urlAnalyzer.js # URL analysis
│       └── matchingAlgorithm.js # Matching logic
└── uploads/               # Temporary storage
```

### Data Flow
1. **Upload**: CSV parsed → URLs extracted → Session created
2. **Analysis**: Sitemap fetched → URLs analyzed → Semantic data extracted  
3. **Matching**: AI compares 404s to sitemap → Confidence scores generated
4. **Export**: Results formatted → Multiple output formats generated

## Security Features

- **Input Validation**: CSV structure validation, URL format checking
- **File Security**: Size limits, type restrictions, automatic cleanup
- **API Protection**: Rate limiting, API key validation
- **XSS Prevention**: Input sanitization, Content Security Policy
- **Container Security**: Non-root user, minimal attack surface

## Performance Optimization

- **Streaming Processing**: Large files processed without loading entirely into memory
- **Batch Processing**: URLs processed in configurable batches
- **Caching**: Sitemap data cached during processing session
- **Rate Limiting**: Respects API limits to avoid throttling
- **Memory Management**: Automatic cleanup of temporary files and sessions

## Troubleshooting

### Common Issues

**"No valid URLs found in CSV"**
- Ensure CSV has `URL` column header
- Check that URLs are properly formatted (http/https)
- Verify file is not corrupted

**"Failed to fetch sitemap"**
- Verify sitemap URL is publicly accessible
- Check for proper XML formatting
- Ensure no authentication required

**"API key invalid"**
- Verify Gemini API key is correct
- Check that billing is enabled on Google Cloud
- Ensure Generative AI API is enabled

**"Processing timed out"**
- Reduce batch size in environment variables
- Check internet connectivity
- Verify API rate limits not exceeded

### Performance Tuning

For large datasets (1000+ URLs):
```bash
# Increase batch size for faster processing
BATCH_SIZE=100

# Reduce rate limiting if API allows
API_RATE_LIMIT_MS=500

# Increase memory limit if needed
NODE_OPTIONS="--max-old-space-size=4096"
```

## Development

### Running in Development
```bash
npm run dev
```

### Project Dependencies
- **Backend**: Express.js, Multer, CSV-Parser
- **AI Integration**: Google Generative AI SDK
- **XML Processing**: xml2js
- **Security**: Helmet, CORS
- **Utilities**: UUID, Node-Fetch

### Contributing
1. Fork the repository
2. Create feature branch
3. Make changes with tests
4. Submit pull request

## Deployment

### Production Checklist
- [ ] Set `NODE_ENV=production`
- [ ] Configure proper API keys
- [ ] Set up reverse proxy (nginx)
- [ ] Configure SSL certificate
- [ ] Set up monitoring
- [ ] Configure log rotation
- [ ] Set up automated backups

### Docker Production
```bash
# Build production image
docker build -t redirect-automation:prod .

# Run with production settings
docker run -d \
  --name redirect-app \
  -p 3000:3000 \
  -e NODE_ENV=production \
  -e GOOGLE_GEMINI_API_KEY=your_key \
  --restart unless-stopped \
  redirect-automation:prod
```

### Monitoring
- Health check endpoint: `/health`
- Logs include processing statistics
- Memory usage tracked for optimization
- API rate limiting prevents overuse

## Support

For issues and feature requests, please use the GitHub issue tracker.

## License

ISC License - see LICENSE file for details.

---

**Built with ❤️ for SEO professionals**