const { URL } = require('url');

class UrlAnalyzer {
  /**
   * Analyze a URL to extract meaningful components for matching
   */
  analyzeUrl(urlString) {
    try {
      const url = new URL(urlString);
      
      const analysis = {
        original: urlString,
        normalized: this.normalizeUrl(urlString),
        domain: url.hostname,
        path: url.pathname,
        pathSegments: this.extractPathSegments(url.pathname),
        slug: this.extractSlug(url.pathname),
        keywords: this.extractKeywords(url.pathname),
        fileExtension: this.extractFileExtension(url.pathname),
        depth: this.calculatePathDepth(url.pathname),
        category: this.inferCategory(url.pathname),
        parameters: this.extractParameters(url.searchParams),
        language: this.detectLanguage(url.pathname),
        contentType: this.inferContentType(url.pathname),
        dateInfo: this.extractDateInfo(url.pathname)
      };

      // Add semantic analysis
      analysis.semantics = this.performSemanticAnalysis(analysis);
      
      return analysis;

    } catch (error) {
      console.error('URL analysis error:', error);
      return {
        original: urlString,
        error: error.message,
        keywords: [],
        pathSegments: [],
        depth: 0
      };
    }
  }

  /**
   * Normalize URL for consistent comparison
   */
  normalizeUrl(urlString) {
    try {
      const url = new URL(urlString);
      
      // Remove fragment
      url.hash = '';
      
      // Remove common tracking parameters
      const trackingParams = [
        'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term',
        'fbclid', 'gclid', 'msclkid', 'ref', 'source'
      ];
      
      trackingParams.forEach(param => {
        url.searchParams.delete(param);
      });

      let normalized = url.toString();
      
      // Remove trailing slash unless it's root
      if (normalized.endsWith('/') && normalized.length > url.origin.length + 1) {
        normalized = normalized.slice(0, -1);
      }

      return normalized;
    } catch (error) {
      return urlString;
    }
  }

  /**
   * Extract path segments for analysis
   */
  extractPathSegments(pathname) {
    return pathname
      .split('/')
      .filter(segment => segment.length > 0)
      .map(segment => decodeURIComponent(segment))
      .map(segment => segment.replace(/\.(html|php|aspx?)$/i, ''));
  }

  /**
   * Extract the final slug/identifier from URL
   */
  extractSlug(pathname) {
    const segments = this.extractPathSegments(pathname);
    return segments.length > 0 ? segments[segments.length - 1] : '';
  }

  /**
   * Extract keywords from URL path
   */
  extractKeywords(pathname) {
    const segments = this.extractPathSegments(pathname);
    const keywords = new Set();

    segments.forEach(segment => {
      // Split on common separators
      const words = segment
        .split(/[-_\s\.]+/)
        .filter(word => word.length > 2) // Filter short words
        .map(word => word.toLowerCase())
        .filter(word => !this.isStopWord(word))
        .filter(word => !this.isNumeric(word));

      words.forEach(word => keywords.add(word));
    });

    return Array.from(keywords).slice(0, 15); // Limit to 15 keywords
  }

  /**
   * Extract file extension
   */
  extractFileExtension(pathname) {
    const match = pathname.match(/\.([a-zA-Z0-9]+)$/);
    return match ? match[1].toLowerCase() : null;
  }

  /**
   * Calculate path depth
   */
  calculatePathDepth(pathname) {
    return this.extractPathSegments(pathname).length;
  }

  /**
   * Infer content category from URL structure
   */
  inferCategory(pathname) {
    const segments = this.extractPathSegments(pathname);
    if (segments.length === 0) return 'homepage';

    const firstSegment = segments[0].toLowerCase();
    
    // Common category mappings
    const categoryMap = {
      'blog': 'blog',
      'post': 'blog', 
      'posts': 'blog',
      'article': 'blog',
      'articles': 'blog',
      'news': 'news',
      'product': 'product',
      'products': 'product',
      'shop': 'product',
      'store': 'product',
      'category': 'category',
      'categories': 'category',
      'tag': 'tag',
      'tags': 'tag',
      'page': 'page',
      'pages': 'page',
      'about': 'page',
      'contact': 'page',
      'service': 'service',
      'services': 'service',
      'portfolio': 'portfolio',
      'gallery': 'gallery',
      'event': 'event',
      'events': 'event',
      'download': 'download',
      'downloads': 'download',
      'documentation': 'docs',
      'docs': 'docs',
      'help': 'help',
      'support': 'help',
      'faq': 'help',
      'user': 'user',
      'profile': 'user',
      'account': 'user'
    };

    return categoryMap[firstSegment] || 'content';
  }

  /**
   * Extract URL parameters
   */
  extractParameters(searchParams) {
    const params = {};
    for (const [key, value] of searchParams.entries()) {
      params[key] = value;
    }
    return params;
  }

  /**
   * Detect language from URL path
   */
  detectLanguage(pathname) {
    const segments = this.extractPathSegments(pathname);
    if (segments.length === 0) return null;

    const firstSegment = segments[0].toLowerCase();
    
    // Common language codes
    const languageCodes = {
      'en': 'english',
      'es': 'spanish',
      'fr': 'french',
      'de': 'german',
      'it': 'italian',
      'pt': 'portuguese',
      'ru': 'russian',
      'ja': 'japanese',
      'ko': 'korean',
      'zh': 'chinese',
      'ar': 'arabic',
      'hi': 'hindi',
      'nl': 'dutch',
      'sv': 'swedish',
      'da': 'danish',
      'no': 'norwegian',
      'fi': 'finnish',
      'pl': 'polish',
      'tr': 'turkish'
    };

    return languageCodes[firstSegment] || null;
  }

  /**
   * Infer content type from URL structure
   */
  inferContentType(pathname) {
    const extension = this.extractFileExtension(pathname);
    const segments = this.extractPathSegments(pathname);

    // File extension mapping
    if (extension) {
      const typeMap = {
        'html': 'page',
        'php': 'page',
        'aspx': 'page',
        'jsp': 'page',
        'pdf': 'document',
        'doc': 'document',
        'docx': 'document',
        'xls': 'document',
        'xlsx': 'document',
        'ppt': 'document',
        'pptx': 'document',
        'jpg': 'image',
        'jpeg': 'image',
        'png': 'image',
        'gif': 'image',
        'svg': 'image',
        'mp4': 'video',
        'avi': 'video',
        'mov': 'video',
        'mp3': 'audio',
        'wav': 'audio',
        'zip': 'archive',
        'rar': 'archive',
        'tar': 'archive',
        'gz': 'archive'
      };

      return typeMap[extension] || 'file';
    }

    // Path-based content type inference
    if (segments.some(s => /^\d{4}$/.test(s))) return 'dated_content';
    if (segments.some(s => ['admin', 'dashboard', 'manage'].includes(s))) return 'admin';
    if (segments.some(s => ['api', 'ajax', 'json'].includes(s))) return 'api';
    
    return 'page';
  }

  /**
   * Extract date information from URL
   */
  extractDateInfo(pathname) {
    const segments = this.extractPathSegments(pathname);
    const dateInfo = {
      hasDate: false,
      year: null,
      month: null,
      day: null,
      format: null
    };

    // Look for date patterns in path segments
    for (let i = 0; i < segments.length - 2; i++) {
      const year = segments[i];
      const month = segments[i + 1];
      const day = segments[i + 2];

      // YYYY/MM/DD format
      if (/^\d{4}$/.test(year) && /^\d{1,2}$/.test(month) && /^\d{1,2}$/.test(day)) {
        const yearNum = parseInt(year);
        const monthNum = parseInt(month);
        const dayNum = parseInt(day);

        if (yearNum >= 2000 && yearNum <= 2030 && monthNum >= 1 && monthNum <= 12 && dayNum >= 1 && dayNum <= 31) {
          dateInfo.hasDate = true;
          dateInfo.year = yearNum;
          dateInfo.month = monthNum;
          dateInfo.day = dayNum;
          dateInfo.format = 'yyyy/mm/dd';
          break;
        }
      }
    }

    // Look for YYYY/MM format
    if (!dateInfo.hasDate) {
      for (let i = 0; i < segments.length - 1; i++) {
        const year = segments[i];
        const month = segments[i + 1];

        if (/^\d{4}$/.test(year) && /^\d{1,2}$/.test(month)) {
          const yearNum = parseInt(year);
          const monthNum = parseInt(month);

          if (yearNum >= 2000 && yearNum <= 2030 && monthNum >= 1 && monthNum <= 12) {
            dateInfo.hasDate = true;
            dateInfo.year = yearNum;
            dateInfo.month = monthNum;
            dateInfo.format = 'yyyy/mm';
            break;
          }
        }
      }
    }

    return dateInfo;
  }

  /**
   * Perform semantic analysis of the URL
   */
  performSemanticAnalysis(analysis) {
    const semantics = {
      intent: this.inferUserIntent(analysis),
      topic: this.inferTopic(analysis.keywords),
      importance: this.calculateImportance(analysis),
      matchability: this.assessMatchability(analysis)
    };

    return semantics;
  }

  /**
   * Infer user intent from URL structure
   */
  inferUserIntent(analysis) {
    const { pathSegments, category, keywords } = analysis;

    // Navigational intent
    if (pathSegments.length <= 2 && category === 'page') {
      return 'navigational';
    }

    // Transactional intent
    if (keywords.some(k => ['buy', 'purchase', 'order', 'cart', 'checkout', 'shop'].includes(k))) {
      return 'transactional';
    }

    // Informational intent
    if (category === 'blog' || keywords.some(k => ['how', 'what', 'why', 'guide', 'tutorial'].includes(k))) {
      return 'informational';
    }

    return 'navigational';
  }

  /**
   * Infer main topic from keywords
   */
  inferTopic(keywords) {
    if (keywords.length === 0) return 'general';

    // Simple topic clustering based on common themes
    const topicKeywords = {
      'technology': ['tech', 'software', 'app', 'digital', 'computer', 'web', 'mobile'],
      'business': ['business', 'company', 'corporate', 'enterprise', 'professional', 'commercial'],
      'health': ['health', 'medical', 'doctor', 'healthcare', 'wellness', 'fitness'],
      'education': ['education', 'school', 'university', 'course', 'training', 'learning'],
      'travel': ['travel', 'vacation', 'hotel', 'destination', 'trip', 'tourism'],
      'food': ['food', 'restaurant', 'recipe', 'cooking', 'cuisine', 'dining'],
      'sports': ['sport', 'game', 'team', 'player', 'match', 'tournament'],
      'entertainment': ['entertainment', 'movie', 'music', 'game', 'show', 'celebrity']
    };

    let bestTopic = 'general';
    let maxScore = 0;

    for (const [topic, topicWords] of Object.entries(topicKeywords)) {
      const score = keywords.filter(k => topicWords.includes(k)).length;
      if (score > maxScore) {
        maxScore = score;
        bestTopic = topic;
      }
    }

    return bestTopic;
  }

  /**
   * Calculate URL importance for matching priority
   */
  calculateImportance(analysis) {
    let score = 0;

    // Shorter URLs are generally more important
    score += Math.max(0, 5 - analysis.depth);

    // Certain categories are more important
    if (analysis.category === 'homepage') score += 10;
    if (analysis.category === 'product') score += 5;
    if (analysis.category === 'page') score += 3;

    // URLs with more keywords might be more specific
    score += Math.min(analysis.keywords.length, 5);

    return Math.min(score, 10); // Cap at 10
  }

  /**
   * Assess how matchable this URL is
   */
  assessMatchability(analysis) {
    let score = 5; // Start with medium matchability

    // URLs with keywords are more matchable
    if (analysis.keywords.length > 2) score += 2;
    if (analysis.keywords.length > 5) score += 1;

    // Clear category makes matching easier
    if (analysis.category !== 'content') score += 1;

    // Very deep URLs might be hard to match
    if (analysis.depth > 5) score -= 2;

    // URLs with dates might be time-sensitive
    if (analysis.dateInfo.hasDate) score += 1;

    return Math.max(1, Math.min(score, 10)); // Clamp between 1-10
  }

  /**
   * Check if word is a stop word
   */
  isStopWord(word) {
    const stopWords = [
      'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by',
      'from', 'up', 'about', 'into', 'through', 'during', 'before', 'after', 'above',
      'below', 'between', 'among', 'throughout', 'despite', 'towards', 'upon', 'concerning',
      'a', 'an', 'as', 'are', 'was', 'were', 'been', 'be', 'have', 'has', 'had', 'do',
      'does', 'did', 'will', 'would', 'could', 'should', 'may', 'might', 'must', 'shall',
      'can', 'this', 'that', 'these', 'those', 'i', 'you', 'he', 'she', 'it', 'we', 'they'
    ];
    
    return stopWords.includes(word.toLowerCase());
  }

  /**
   * Check if word is purely numeric
   */
  isNumeric(word) {
    return /^\d+$/.test(word);
  }

  /**
   * Compare two URLs for similarity
   */
  calculateSimilarity(analysis1, analysis2) {
    if (!analysis1 || !analysis2) return 0;

    let similarity = 0;
    let factors = 0;

    // Domain similarity (exact match gives high score)
    if (analysis1.domain === analysis2.domain) {
      similarity += 0.3;
    }
    factors += 0.3;

    // Category similarity
    if (analysis1.category === analysis2.category) {
      similarity += 0.2;
    }
    factors += 0.2;

    // Keywords similarity (Jaccard index)
    const keywords1 = new Set(analysis1.keywords);
    const keywords2 = new Set(analysis2.keywords);
    const intersection = new Set([...keywords1].filter(k => keywords2.has(k)));
    const union = new Set([...keywords1, ...keywords2]);
    
    if (union.size > 0) {
      const keywordSimilarity = intersection.size / union.size;
      similarity += keywordSimilarity * 0.4;
    }
    factors += 0.4;

    // Path depth similarity (closer depths are more similar)
    const depthDiff = Math.abs(analysis1.depth - analysis2.depth);
    const depthSimilarity = Math.max(0, 1 - depthDiff / 5); // Normalize by max expected depth
    similarity += depthSimilarity * 0.1;
    factors += 0.1;

    return factors > 0 ? similarity / factors : 0;
  }
}

module.exports = new UrlAnalyzer();