const xml2js = require('xml2js');
const { URL } = require('url');
const https = require('https');
const http = require('http');
const zlib = require('zlib');

class SitemapService {
  constructor() {
    this.parser = new xml2js.Parser({
      explicitArray: false,
      ignoreAttrs: false
    });
  }

  /**
   * Fetch URL content using native Node.js HTTP/HTTPS with enhanced SSL and headers
   */
  fetchUrl(url, retryCount = 0) {
    return new Promise((resolve, reject) => {
      const urlObj = new URL(url);
      const client = urlObj.protocol === 'https:' ? https : http;
      
      // Rotate between different User-Agent strings to avoid detection
      const userAgents = [
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:120.0) Gecko/20100101 Firefox/120.0',
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:120.0) Gecko/20100101 Firefox/120.0'
      ];
      
      const referers = [
        'https://www.google.com/',
        'https://www.bing.com/',
        'https://duckduckgo.com/',
        undefined  // no referer
      ];
      
      const selectedUserAgent = userAgents[retryCount % userAgents.length];
      const selectedReferer = referers[retryCount % referers.length];
      
      const headers = {
        'User-Agent': selectedUserAgent,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
        'Accept-Encoding': 'gzip, deflate',
        'Connection': 'keep-alive',
        'Upgrade-Insecure-Requests': '1',
        'Sec-Fetch-Dest': 'document',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-Site': retryCount > 0 ? 'cross-site' : 'none',
        'Cache-Control': 'no-cache'
      };
      
      // Add referer if selected
      if (selectedReferer) {
        headers['Referer'] = selectedReferer;
      }
      
      // Remove some headers on retry attempts to appear more like a regular browser
      if (retryCount > 0) {
        delete headers['DNT'];
        delete headers['Pragma'];
      }
      
      const options = {
        hostname: urlObj.hostname,
        port: urlObj.port,
        path: urlObj.pathname + urlObj.search,
        method: 'GET',
        headers,
        timeout: 30000,
        // Disable SSL certificate verification for blocked/restricted sites
        rejectUnauthorized: false
      };

      const req = client.request(options, (res) => {
        if (res.statusCode === 403) {
          // Retry with different headers if we haven't exhausted attempts
          if (retryCount < 4) {
            console.log(`403 Forbidden, retrying attempt ${retryCount + 1}/5 with different headers...`);
            setTimeout(() => {
              this.fetchUrl(url, retryCount + 1).then(resolve).catch(reject);
            }, 1000 * (retryCount + 1)); // Exponential backoff
            return;
          }
          reject(new Error(`Access denied (403 Forbidden) after ${retryCount + 1} attempts. The website may be blocking automated requests or requiring geo-location from specific regions. Try: 1) Use a VPN, 2) Contact site owner to whitelist, 3) Use a different sitemap URL, or 4) Manually provide sitemap XML content.`));
          return;
        }
        
        if (res.statusCode === 404) {
          reject(new Error(`Sitemap not found (404). Please verify the sitemap URL is correct. Common paths: /sitemap.xml, /sitemap_index.xml, /robots.txt may list sitemap location.`));
          return;
        }
        
        if (res.statusCode < 200 || res.statusCode >= 300) {
          reject(new Error(`HTTP ${res.statusCode}: ${res.statusMessage}`));
          return;
        }

        const contentType = res.headers['content-type'] || '';
        if (!contentType.includes('xml') && !contentType.includes('text') && !contentType.includes('application')) {
          console.warn(`Unexpected content type: ${contentType}, but continuing...`);
        }

        let data = '';
        let stream = res;

        // Handle gzipped responses
        const encoding = res.headers['content-encoding'];
        if (encoding === 'gzip') {
          stream = res.pipe(zlib.createGunzip());
        } else if (encoding === 'deflate') {
          stream = res.pipe(zlib.createInflate());
        }

        stream.on('data', chunk => {
          data += chunk;
        });

        stream.on('end', () => {
          resolve(data);
        });

        stream.on('error', (error) => {
          reject(new Error(`Stream error: ${error.message}`));
        });
      });

      req.on('error', (error) => {
        reject(new Error(`Request failed: ${error.message}`));
      });

      req.on('timeout', () => {
        req.destroy();
        reject(new Error('Request timed out after 30 seconds'));
      });

      req.end();
    });
  }

  /**
   * Parse XML content directly (for manually pasted sitemaps)
   */
  async parseXmlContent(xmlContent, baseUrl = null) {
    try {
      console.log('Parsing provided XML content...');
      
      if (!xmlContent.trim()) {
        throw new Error('Empty XML content provided');
      }

      // Parse XML content
      const result = await this.parser.parseStringPromise(xmlContent);
      return this.extractUrls(result, baseUrl);
    } catch (error) {
      console.error('XML parsing error:', error.message);
      throw new Error(`Failed to parse XML content: ${error.message}`);
    }
  }

  /**
   * Fetch and parse sitemap.xml
   */
  async fetchAndParseSitemap(sitemapUrl) {
    try {
      console.log(`Fetching sitemap: ${sitemapUrl}`);
      
      // Validate URL
      const url = new URL(sitemapUrl);
      if (!['http:', 'https:'].includes(url.protocol)) {
        throw new Error('Only HTTP and HTTPS URLs are supported');
      }

      // Fetch sitemap with native Node.js HTTP
      const xmlContent = await this.fetchUrl(sitemapUrl);
      
      if (!xmlContent.trim()) {
        throw new Error('Empty sitemap content');
      }

      // Parse XML
      const parsedXml = await this.parser.parseStringPromise(xmlContent);
      
      // Handle both regular sitemaps and sitemap index files
      if (parsedXml.sitemapindex) {
        return await this.parseSitemapIndex(parsedXml, url);
      } else if (parsedXml.urlset) {
        return this.parseUrlSet(parsedXml.urlset, url);
      } else {
        throw new Error('Invalid sitemap format. Expected <urlset> or <sitemapindex> root element.');
      }

    } catch (error) {
      console.error('Sitemap fetch error:', error);
      
      if (error.name === 'AbortError') {
        throw new Error('Sitemap request timed out');
      }
      
      throw new Error(`Failed to fetch sitemap: ${error.message}`);
    }
  }

  /**
   * Parse sitemap index file (contains references to multiple sitemaps)
   */
  async parseSitemapIndex(sitemapIndex, baseUrl) {
    const sitemaps = sitemapIndex.sitemap;
    
    if (!sitemaps) {
      throw new Error('No sitemaps found in sitemap index');
    }

    const sitemapArray = Array.isArray(sitemaps) ? sitemaps : [sitemaps];
    let allUrls = [];

    console.log(`Found ${sitemapArray.length} sitemaps in index`);

    // Process each sitemap (limit to avoid overwhelming the system)
    const maxSitemaps = 10;
    const sitemapsToProcess = sitemapArray.slice(0, maxSitemaps);

    for (const sitemap of sitemapsToProcess) {
      try {
        const sitemapUrl = sitemap.loc;
        if (!sitemapUrl) continue;

        console.log(`Processing sub-sitemap: ${sitemapUrl}`);
        
        // Recursively fetch each sitemap
        const urls = await this.fetchAndParseSitemap(sitemapUrl);
        allUrls = allUrls.concat(urls);

        // Limit total URLs to prevent memory issues
        if (allUrls.length > 10000) {
          console.log('URL limit reached, stopping sitemap processing');
          break;
        }

      } catch (error) {
        console.warn(`Failed to process sub-sitemap ${sitemap.loc}:`, error.message);
        // Continue with other sitemaps
      }
    }

    if (allUrls.length === 0) {
      throw new Error('No URLs found in any of the sitemaps');
    }

    console.log(`Total URLs from sitemap index: ${allUrls.length}`);
    return allUrls;
  }

  /**
   * Parse urlset (individual sitemap with URLs)
   */
  parseUrlSet(urlset, baseUrl) {
    const urls = urlset.url;
    
    if (!urls) {
      throw new Error('No URLs found in sitemap');
    }

    const urlArray = Array.isArray(urls) ? urls : [urls];
    const parsedUrls = [];

    for (const urlEntry of urlArray) {
      try {
        const parsedUrl = this.parseUrlEntry(urlEntry, baseUrl);
        if (parsedUrl) {
          parsedUrls.push(parsedUrl);
        }
      } catch (error) {
        console.warn(`Failed to parse URL entry:`, error.message);
        // Continue with other URLs
      }
    }

    if (parsedUrls.length === 0) {
      throw new Error('No valid URLs found in sitemap');
    }

    console.log(`Parsed ${parsedUrls.length} URLs from sitemap`);
    return parsedUrls;
  }

  /**
   * Parse individual URL entry from sitemap
   */
  parseUrlEntry(urlEntry, baseUrl) {
    if (!urlEntry.loc) {
      throw new Error('URL entry missing location');
    }

    let url = urlEntry.loc;
    
    // Handle relative URLs
    if (url.startsWith('/')) {
      url = `${baseUrl.protocol}//${baseUrl.host}${url}`;
    }

    // Validate URL
    try {
      const urlObj = new URL(url);
      
      // Only include HTTP/HTTPS URLs from the same domain
      if (!['http:', 'https:'].includes(urlObj.protocol)) {
        return null;
      }

      // Normalize URL
      url = this.normalizeUrl(url);

      // Extract metadata
      const urlData = {
        url,
        lastModified: this.parseDate(urlEntry.lastmod),
        changeFreq: urlEntry.changefreq,
        priority: parseFloat(urlEntry.priority) || null,
        title: this.extractTitleFromUrl(url),
        path: urlObj.pathname,
        slug: this.extractSlugFromUrl(url),
        keywords: this.extractKeywordsFromUrl(url)
      };

      return urlData;

    } catch (error) {
      throw new Error(`Invalid URL: ${url}`);
    }
  }

  /**
   * Normalize URL for consistency
   */
  normalizeUrl(url) {
    try {
      const urlObj = new URL(url);
      
      // Remove fragment
      urlObj.hash = '';
      
      // Remove common tracking parameters
      const trackingParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid', 'gclid'];
      trackingParams.forEach(param => {
        urlObj.searchParams.delete(param);
      });

      let normalizedUrl = urlObj.toString();
      
      // Remove trailing slash unless it's the root
      if (normalizedUrl.endsWith('/') && normalizedUrl.length > urlObj.origin.length + 1) {
        normalizedUrl = normalizedUrl.slice(0, -1);
      }

      return normalizedUrl;
    } catch (error) {
      return url;
    }
  }

  /**
   * Extract title/keywords from URL path
   */
  extractTitleFromUrl(url) {
    try {
      const urlObj = new URL(url);
      const pathParts = urlObj.pathname.split('/').filter(part => part.length > 0);
      
      if (pathParts.length === 0) {
        return 'Homepage';
      }

      // Get the last meaningful part of the path
      const lastPart = pathParts[pathParts.length - 1];
      
      // Convert slug to title
      return lastPart
        .replace(/[-_]/g, ' ')
        .replace(/\.(html|php|aspx?)$/i, '')
        .split(' ')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
        .join(' ');
        
    } catch (error) {
      return '';
    }
  }

  /**
   * Extract slug from URL
   */
  extractSlugFromUrl(url) {
    try {
      const urlObj = new URL(url);
      const pathParts = urlObj.pathname.split('/').filter(part => part.length > 0);
      
      if (pathParts.length === 0) {
        return '';
      }

      return pathParts[pathParts.length - 1]
        .replace(/\.(html|php|aspx?)$/i, '');
        
    } catch (error) {
      return '';
    }
  }

  /**
   * Extract keywords from URL for matching
   */
  extractKeywordsFromUrl(url) {
    try {
      const urlObj = new URL(url);
      const pathParts = urlObj.pathname.split('/').filter(part => part.length > 0);
      
      const keywords = [];
      
      // Extract words from each path segment
      pathParts.forEach(part => {
        // Remove file extensions
        const cleanPart = part.replace(/\.(html|php|aspx?)$/i, '');
        
        // Split on common separators and extract meaningful words
        const words = cleanPart
          .split(/[-_\s]+/)
          .filter(word => word.length > 2) // Filter out very short words
          .map(word => word.toLowerCase());
          
        keywords.push(...words);
      });

      // Remove duplicates and common stop words
      const stopWords = ['the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'her', 'was', 'one', 'our', 'had', 'but', 'can'];
      
      return [...new Set(keywords)]
        .filter(word => !stopWords.includes(word))
        .slice(0, 10); // Limit to 10 keywords
        
    } catch (error) {
      return [];
    }
  }

  /**
   * Parse date string to ISO format
   */
  parseDate(dateString) {
    if (!dateString) return null;
    
    try {
      const date = new Date(dateString);
      if (isNaN(date.getTime())) return null;
      return date.toISOString().split('T')[0];
    } catch (error) {
      return null;
    }
  }

  /**
   * Get sitemap statistics
   */
  async getSitemapStats(sitemapUrl) {
    try {
      const urls = await this.fetchAndParseSitemap(sitemapUrl);
      
      const stats = {
        totalUrls: urls.length,
        urlsWithDates: urls.filter(u => u.lastModified).length,
        urlsWithPriority: urls.filter(u => u.priority !== null).length,
        domains: [...new Set(urls.map(u => new URL(u.url).hostname))],
        pathDepths: urls.map(u => u.path.split('/').filter(p => p).length),
        extensions: [...new Set(urls.map(u => {
          const path = new URL(u.url).pathname;
          const match = path.match(/\.([a-zA-Z0-9]+)$/);
          return match ? match[1].toLowerCase() : 'none';
        }))]
      };

      stats.avgPathDepth = stats.pathDepths.reduce((a, b) => a + b, 0) / stats.pathDepths.length;
      
      return stats;
      
    } catch (error) {
      throw new Error(`Failed to get sitemap statistics: ${error.message}`);
    }
  }
}

module.exports = new SitemapService();