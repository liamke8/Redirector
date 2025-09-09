const csv = require('csv-parser');
const fs = require('fs');
const path = require('path');

class CSVParser {
  /**
   * Parse Google Search Console 404 CSV file
   * Expected columns: URL, Last crawled (or similar variations)
   */
  async parseGSCFile(filePath) {
    return new Promise((resolve, reject) => {
      const results = [];
      const errors = [];

      if (!fs.existsSync(filePath)) {
        return reject(new Error('CSV file not found'));
      }

      fs.createReadStream(filePath)
        .pipe(csv({
          skipEmptyLines: true,
          skipLinesWithError: false
        }))
        .on('data', (row) => {
          try {
            const parsedRow = this.parseGSCRow(row);
            if (parsedRow) {
              results.push(parsedRow);
            }
          } catch (error) {
            errors.push({
              row,
              error: error.message
            });
          }
        })
        .on('end', () => {
          console.log(`CSV parsing completed: ${results.length} valid URLs, ${errors.length} errors`);
          
          if (results.length === 0) {
            return reject(new Error('No valid URLs found in CSV. Please check the file format.'));
          }

          if (errors.length > 0) {
            console.warn(`CSV parsing warnings: ${errors.length} rows had issues`);
          }

          resolve(results);
        })
        .on('error', (error) => {
          console.error('CSV parsing error:', error);
          reject(new Error(`Failed to parse CSV file: ${error.message}`));
        });
    });
  }

  /**
   * Parse individual GSC CSV row
   */
  parseGSCRow(row) {
    // Common column name variations from Google Search Console
    const urlColumns = ['URL', 'url', 'Page', 'page'];
    const dateColumns = ['Last crawled', 'last crawled', 'Last Crawled', 'Date', 'date', 'Crawled'];

    let url = null;
    let lastCrawled = null;

    // Find URL column
    for (const col of urlColumns) {
      if (row[col]) {
        url = row[col].trim();
        break;
      }
    }

    // Find date column
    for (const col of dateColumns) {
      if (row[col]) {
        lastCrawled = this.parseDate(row[col]);
        break;
      }
    }

    if (!url) {
      throw new Error('URL column not found in CSV row');
    }

    // Validate URL format
    if (!this.isValidUrl(url)) {
      throw new Error(`Invalid URL format: ${url}`);
    }

    return {
      url: this.normalizeUrl(url),
      lastCrawled: lastCrawled || new Date().toISOString().split('T')[0]
    };
  }

  /**
   * Validate URL format
   */
  isValidUrl(string) {
    try {
      const url = new URL(string);
      return url.protocol === 'http:' || url.protocol === 'https:';
    } catch (_) {
      return false;
    }
  }

  /**
   * Normalize URL (remove trailing slash, fragments, etc.)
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
      console.warn(`Failed to normalize URL: ${url}`, error);
      return url;
    }
  }

  /**
   * Parse date string to YYYY-MM-DD format
   */
  parseDate(dateString) {
    if (!dateString || typeof dateString !== 'string') {
      return null;
    }

    try {
      const date = new Date(dateString.trim());
      if (isNaN(date.getTime())) {
        return null;
      }
      return date.toISOString().split('T')[0];
    } catch (error) {
      console.warn(`Failed to parse date: ${dateString}`, error);
      return null;
    }
  }

  /**
   * Validate CSV file structure before processing
   */
  async validateCSVStructure(filePath) {
    return new Promise((resolve, reject) => {
      let headerRow = null;
      let rowCount = 0;

      fs.createReadStream(filePath)
        .pipe(csv({
          skipEmptyLines: true
        }))
        .on('headers', (headers) => {
          headerRow = headers;
        })
        .on('data', (row) => {
          rowCount++;
          if (rowCount >= 5) { // Check first 5 rows
            this.pause();
          }
        })
        .on('end', () => {
          const validation = {
            isValid: false,
            headers: headerRow,
            rowCount,
            errors: []
          };

          if (!headerRow || headerRow.length === 0) {
            validation.errors.push('No headers found in CSV file');
            return resolve(validation);
          }

          // Check for required columns
          const urlColumns = ['URL', 'url', 'Page', 'page'];
          const hasUrlColumn = urlColumns.some(col => headerRow.includes(col));

          if (!hasUrlColumn) {
            validation.errors.push('No URL column found. Expected columns: ' + urlColumns.join(', '));
          }

          if (rowCount === 0) {
            validation.errors.push('No data rows found in CSV file');
          }

          validation.isValid = validation.errors.length === 0;
          resolve(validation);
        })
        .on('error', (error) => {
          reject(new Error(`CSV validation failed: ${error.message}`));
        });
    });
  }

  /**
   * Get sample data from CSV file (first few rows)
   */
  async getSampleData(filePath, sampleSize = 5) {
    return new Promise((resolve, reject) => {
      const samples = [];

      fs.createReadStream(filePath)
        .pipe(csv({
          skipEmptyLines: true
        }))
        .on('data', (row) => {
          if (samples.length < sampleSize) {
            try {
              const parsedRow = this.parseGSCRow(row);
              if (parsedRow) {
                samples.push(parsedRow);
              }
            } catch (error) {
              // Skip invalid rows in sample
            }
          }
        })
        .on('end', () => {
          resolve(samples);
        })
        .on('error', (error) => {
          reject(new Error(`Failed to get sample data: ${error.message}`));
        });
    });
  }

  /**
   * Count total URLs in CSV file
   */
  async countUrls(filePath) {
    return new Promise((resolve, reject) => {
      let count = 0;

      fs.createReadStream(filePath)
        .pipe(csv({
          skipEmptyLines: true
        }))
        .on('data', (row) => {
          try {
            const parsedRow = this.parseGSCRow(row);
            if (parsedRow) {
              count++;
            }
          } catch (error) {
            // Skip invalid rows
          }
        })
        .on('end', () => {
          resolve(count);
        })
        .on('error', (error) => {
          reject(new Error(`Failed to count URLs: ${error.message}`));
        });
    });
  }
}

module.exports = new CSVParser();