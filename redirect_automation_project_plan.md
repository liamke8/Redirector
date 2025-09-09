# 404 Redirect Automation Web App - Project Plan

## Project Overview
Create a web application that automates the process of converting Google Search Console 404 reports into redirect files for Yoast SEO Premium and .htaccess implementation. The app uses AI (Google Gemini API 2.5 Pro) to intelligently match 404 URLs to appropriate existing pages from the website's sitemap.

## Tech Stack
- **Frontend**: HTML5, CSS3, JavaScript (vanilla or lightweight framework)
- **Backend**: Node.js with Express.js
- **File Processing**: CSV parsing and generation
- **AI Integration**: Google Gemini API 2.5 Pro
- **Sitemap Processing**: XML sitemap parsing
- **Deployment**: Company server ready (containerized with Docker)

## Core Features

### 1. File Upload System
- **GSC 404 Upload**: Accept CSV files from Google Search Console with columns: `URL`, `Last crawled`
- **Sitemap URL Input**: Text field for website sitemap URL (e.g., `https://example.com/sitemap.xml`)
- **File validation**: Ensure CSV format matches expected GSC structure

### 2. Sitemap Processing
- **XML Parsing**: Fetch and parse sitemap.xml files
- **URL Extraction**: Extract all URLs with metadata (lastmod, priority if available)
- **Content Analysis**: Extract page titles, meta descriptions, and URL slugs for matching context

### 3. AI-Powered URL Matching
- **Google Gemini Integration**: 
  - API Key configuration (environment variable)
  - Intelligent content matching between 404 URLs and sitemap URLs
  - Context analysis using URL structure, keywords, and semantic similarity
- **Matching Logic**:
  - Extract keywords/topics from 404 URL paths
  - Analyze sitemap URLs for semantic relevance
  - Rank potential matches by relevance score
  - Select best match or mark as "no suitable match found"

### 4. Redirect Generation
- **Multiple Output Formats**:
  - **Yoast SEO Format**: CSV with columns: `Origin`, `Target`, `Type`, `Format`
  - **.htaccess Format**: Standard Apache redirect rules
- **Redirect Types**:
  - 301 (Permanent) for good matches
  - 410 (Gone) for URLs with no suitable matches
- **Quality Control**: Manual review interface for AI suggestions

### 5. User Interface
- **Upload Interface**: Drag-and-drop or file picker for CSV uploads
- **Configuration Panel**: Sitemap URL input, API key management
- **Processing Status**: Progress indicator for batch processing
- **Results Display**: 
  - Tabular view of 404 URLs with suggested redirects
  - Confidence scores for each match
  - Manual override capabilities
- **Export Options**: 
  - Copy-to-clipboard for .htaccess rules
  - Download CSV for Yoast import
  - Preview before export

## Project Structure
```
404-redirect-automation/
├── package.json
├── server.js
├── .env.example
├── Dockerfile
├── public/
│   ├── index.html
│   ├── style.css
│   ├── script.js
│   └── assets/
├── src/
│   ├── routes/
│   │   ├── upload.js
│   │   ├── process.js
│   │   └── export.js
│   ├── services/
│   │   ├── gemini.js
│   │   ├── sitemap.js
│   │   ├── csvParser.js
│   │   └── redirectGenerator.js
│   ├── utils/
│   │   ├── urlAnalyzer.js
│   │   └── matchingAlgorithm.js
│   └── config/
│       └── database.js (if needed for session storage)
└── uploads/ (temporary file storage)
```

## Implementation Steps

### Phase 1: Basic Infrastructure (Days 1-2)
1. Set up Node.js/Express server
2. Create basic HTML interface with file upload
3. Implement CSV parsing for GSC 404 reports
4. Set up sitemap fetching and XML parsing
5. Create basic routing structure

### Phase 2: AI Integration (Days 3-4)
1. Configure Google Gemini API client
2. Implement URL analysis and keyword extraction
3. Create semantic matching algorithm using Gemini
4. Build confidence scoring system
5. Add batch processing capabilities

### Phase 3: Redirect Generation (Days 5-6)
1. Create Yoast CSV export functionality
2. Implement .htaccess rule generation
3. Add manual review/override interface
4. Implement quality control features
5. Create export download system

### Phase 4: UI/UX Enhancement (Days 7-8)
1. Improve frontend styling and responsiveness
2. Add progress indicators and status updates
3. Implement drag-and-drop file uploads
4. Create results preview interface
5. Add copy-to-clipboard functionality

### Phase 5: Testing & Deployment (Days 9-10)
1. Comprehensive testing with sample data
2. Performance optimization for large datasets
3. Security hardening and input validation
4. Docker containerization
5. Deployment configuration and documentation

## Technical Requirements

### Environment Variables
```bash
GOOGLE_GEMINI_API_KEY=your_api_key_here
PORT=3000
NODE_ENV=production
MAX_FILE_SIZE=10MB
UPLOAD_DIR=./uploads
```

### Dependencies (package.json)
```json
{
  "dependencies": {
    "express": "^4.18.0",
    "multer": "^1.4.5",
    "csv-parser": "^3.0.0",
    "csv-writer": "^1.6.0",
    "xml2js": "^0.6.0",
    "@google/generative-ai": "^0.1.0",
    "node-fetch": "^3.3.0",
    "helmet": "^6.0.0",
    "cors": "^2.8.5",
    "dotenv": "^16.0.0"
  }
}
```

### API Endpoints
- `POST /upload` - Handle GSC 404 CSV upload
- `POST /process` - Process URLs with sitemap and AI matching
- `GET /results/:sessionId` - Retrieve processing results
- `POST /export/yoast` - Generate Yoast CSV download
- `POST /export/htaccess` - Generate .htaccess rules
- `GET /health` - Health check endpoint

### Data Models

#### GSC 404 Entry
```javascript
{
  url: "https://example.com/old-page",
  lastCrawled: "2025-05-25"
}
```

#### Sitemap Entry
```javascript
{
  url: "https://example.com/new-page",
  title: "Page Title",
  description: "Meta description",
  keywords: ["keyword1", "keyword2"],
  lastModified: "2025-01-15"
}
```

#### Redirect Match
```javascript
{
  sourceUrl: "https://example.com/old-page",
  targetUrl: "https://example.com/new-page",
  confidence: 0.85,
  redirectType: 301,
  reasoning: "AI explanation of match",
  manualOverride: false
}
```

### Output Formats

#### Yoast SEO CSV Format
```csv
Origin,Target,Type,Format
"/old-page","/new-page","301","plain"
"/missing-page","/","410","plain"
```

#### .htaccess Format
```apache
# Generated redirects
Redirect 301 /old-page /new-page
Redirect 410 /missing-page
```

## Security Considerations
- Input validation for uploaded CSV files
- File size limits and type restrictions
- API key protection and rate limiting
- XSS prevention in user interface
- CSRF protection for form submissions
- Temporary file cleanup after processing

## Performance Optimization
- Batch processing for large datasets (chunks of 50-100 URLs)
- Caching of sitemap data during session
- Async processing with progress updates
- Memory management for large file uploads
- Rate limiting for Gemini API calls

## Error Handling
- Invalid CSV format detection
- Sitemap fetch failures
- API rate limit management
- Network timeout handling
- Graceful degradation for AI failures

## Success Metrics
- Processing time < 30 seconds for 100 URLs
- AI matching accuracy > 80%
- Support for CSV files up to 10MB
- Zero security vulnerabilities
- Mobile-responsive interface

## Deployment Instructions
1. Clone repository to company server
2. Set environment variables in `.env`
3. Install dependencies: `npm install`
4. Build Docker image: `docker build -t redirect-automation .`
5. Run container: `docker run -p 3000:3000 redirect-automation`
6. Configure reverse proxy (nginx) if needed
7. Set up SSL certificate for production

## Future Enhancements (Post-MVP)
- User authentication and session management
- Processing history and saved results
- Bulk sitemap processing for large sites
- Custom matching rules and preferences
- Integration with other SEO tools
- Scheduled processing capabilities
- Advanced analytics and reporting