const urlAnalyzer = require('./urlAnalyzer');
const geminiService = require('../services/gemini');

class MatchingAlgorithm {
  constructor() {
    this.defaultOptions = {
      minConfidence: 0.4,
      maxMatches: 3,
      useAI: true,
      fallbackToRulesBased: true,
      sitemapBatchSize: 50
    };
  }

  /**
   * Find matches for a 404 URL using AI and rule-based approaches
   */
  async findMatches(urlAnalysis, sitemapUrls, apiKey, options = {}) {
    const opts = { ...this.defaultOptions, ...options };
    
    try {
      // Initialize Gemini service
      if (opts.useAI && apiKey) {
        geminiService.initialize(apiKey);
      }

      let matches = [];

      // First, try AI-powered matching if enabled
      if (opts.useAI && apiKey) {
        try {
          matches = await this.findAIMatches(urlAnalysis, sitemapUrls, opts);
        } catch (aiError) {
          console.warn('AI matching failed, falling back to rule-based:', aiError.message);
          if (opts.fallbackToRulesBased) {
            matches = await this.findRuleBasedMatches(urlAnalysis, sitemapUrls, opts);
          }
        }
      } else if (opts.fallbackToRulesBased) {
        // Use rule-based matching as primary method
        matches = await this.findRuleBasedMatches(urlAnalysis, sitemapUrls, opts);
      }

      // Filter by minimum confidence
      matches = matches.filter(match => match.confidence >= opts.minConfidence);

      // Limit results
      matches = matches.slice(0, opts.maxMatches);

      return matches;

    } catch (error) {
      console.error('Matching algorithm error:', error);
      return [];
    }
  }

  /**
   * AI-powered matching using Gemini
   */
  async findAIMatches(urlAnalysis, sitemapUrls, options) {
    const batchSize = options.sitemapBatchSize;
    
    // Pre-filter sitemap URLs to most relevant candidates
    const candidates = this.preFilterCandidates(urlAnalysis, sitemapUrls, batchSize * 2);
    
    // Use AI to find matches
    const aiResult = await geminiService.findRedirectMatches(
      urlAnalysis.original,
      candidates.slice(0, batchSize),
      { maxUrls: batchSize }
    );

    // Convert AI results to standard format
    return aiResult.matches.map(match => ({
      ...match,
      source: 'ai',
      analysis: aiResult.analysis
    }));
  }

  /**
   * Rule-based matching using similarity algorithms
   */
  async findRuleBasedMatches(urlAnalysis, sitemapUrls, options) {
    const matches = [];
    
    // Pre-filter candidates
    const candidates = this.preFilterCandidates(urlAnalysis, sitemapUrls, 200);
    
    // Calculate similarity scores for each candidate
    for (const sitemapUrl of candidates) {
      const sitemapAnalysis = urlAnalyzer.analyzeUrl(sitemapUrl.url);
      const similarity = this.calculateSimilarity(urlAnalysis, sitemapAnalysis, sitemapUrl);
      
      if (similarity.score > 0) {
        matches.push({
          url: sitemapUrl.url,
          confidence: similarity.score,
          reasoning: similarity.reasoning,
          source: 'rules',
          title: sitemapUrl.title,
          keywords: sitemapUrl.keywords,
          lastModified: sitemapUrl.lastModified,
          priority: sitemapUrl.priority,
          matchFactors: similarity.factors
        });
      }
    }

    // Sort by confidence descending
    matches.sort((a, b) => b.confidence - a.confidence);
    
    return matches;
  }

  /**
   * Pre-filter sitemap URLs to most relevant candidates
   */
  preFilterCandidates(urlAnalysis, sitemapUrls, maxCandidates = 100) {
    const candidates = [];
    
    for (const sitemapUrl of sitemapUrls) {
      const score = this.quickRelevanceScore(urlAnalysis, sitemapUrl);
      
      if (score > 0) {
        candidates.push({
          ...sitemapUrl,
          relevanceScore: score
        });
      }
    }

    // Sort by relevance and limit
    candidates.sort((a, b) => b.relevanceScore - a.relevanceScore);
    
    return candidates.slice(0, maxCandidates);
  }

  /**
   * Quick relevance scoring for pre-filtering
   */
  quickRelevanceScore(urlAnalysis, sitemapUrl) {
    let score = 0;

    // Domain must match
    try {
      const url404 = new URL(urlAnalysis.original);
      const urlSitemap = new URL(sitemapUrl.url);
      
      if (url404.hostname !== urlSitemap.hostname) {
        return 0; // Different domains get 0 score
      }
    } catch (error) {
      return 0;
    }

    // Keywords overlap
    const keywords404 = new Set(urlAnalysis.keywords);
    const keywordsSitemap = new Set(sitemapUrl.keywords || []);
    const keywordOverlap = [...keywords404].filter(k => keywordsSitemap.has(k)).length;
    
    if (keywordOverlap > 0) {
      score += keywordOverlap * 0.3;
    }

    // URL slug similarity
    if (urlAnalysis.slug && sitemapUrl.slug) {
      const slugSimilarity = this.stringSimilarity(urlAnalysis.slug, sitemapUrl.slug);
      score += slugSimilarity * 0.4;
    }

    // Path similarity
    const pathSimilarity = this.pathSimilarity(urlAnalysis.pathSegments, 
      this.extractPathSegments(sitemapUrl.url));
    score += pathSimilarity * 0.3;

    return Math.min(score, 1); // Cap at 1
  }

  /**
   * Calculate comprehensive similarity between URLs
   */
  calculateSimilarity(urlAnalysis, sitemapAnalysis, sitemapUrl) {
    const factors = {};
    let totalScore = 0;
    let totalWeight = 0;

    // 1. Keywords similarity (40% weight)
    const keywordSimilarity = this.keywordSimilarity(urlAnalysis.keywords, sitemapAnalysis.keywords);
    factors.keywords = keywordSimilarity;
    totalScore += keywordSimilarity * 0.4;
    totalWeight += 0.4;

    // 2. Path structure similarity (25% weight)
    const pathSimilarity = this.pathSimilarity(urlAnalysis.pathSegments, sitemapAnalysis.pathSegments);
    factors.path = pathSimilarity;
    totalScore += pathSimilarity * 0.25;
    totalWeight += 0.25;

    // 3. URL slug similarity (20% weight)
    const slugSimilarity = urlAnalysis.slug && sitemapAnalysis.slug 
      ? this.stringSimilarity(urlAnalysis.slug, sitemapAnalysis.slug)
      : 0;
    factors.slug = slugSimilarity;
    totalScore += slugSimilarity * 0.2;
    totalWeight += 0.2;

    // 4. Category similarity (10% weight)
    const categorySimilarity = urlAnalysis.category === sitemapAnalysis.category ? 1 : 0;
    factors.category = categorySimilarity;
    totalScore += categorySimilarity * 0.1;
    totalWeight += 0.1;

    // 5. Semantic topic similarity (5% weight)
    const topicSimilarity = urlAnalysis.semantics?.topic === sitemapAnalysis.semantics?.topic ? 1 : 0;
    factors.topic = topicSimilarity;
    totalScore += topicSimilarity * 0.05;
    totalWeight += 0.05;

    // Normalize score
    const finalScore = totalWeight > 0 ? totalScore / totalWeight : 0;

    // Generate reasoning
    const reasoning = this.generateReasoning(factors, urlAnalysis, sitemapAnalysis);

    return {
      score: Math.min(Math.max(finalScore, 0), 1), // Clamp between 0 and 1
      factors,
      reasoning
    };
  }

  /**
   * Calculate keyword similarity using Jaccard index
   */
  keywordSimilarity(keywords1, keywords2) {
    if (!keywords1 || !keywords2 || keywords1.length === 0 || keywords2.length === 0) {
      return 0;
    }

    const set1 = new Set(keywords1.map(k => k.toLowerCase()));
    const set2 = new Set(keywords2.map(k => k.toLowerCase()));
    
    const intersection = new Set([...set1].filter(k => set2.has(k)));
    const union = new Set([...set1, ...set2]);
    
    return union.size > 0 ? intersection.size / union.size : 0;
  }

  /**
   * Calculate path similarity
   */
  pathSimilarity(pathSegments1, pathSegments2) {
    if (!pathSegments1 || !pathSegments2) return 0;
    if (pathSegments1.length === 0 && pathSegments2.length === 0) return 1;
    if (pathSegments1.length === 0 || pathSegments2.length === 0) return 0;

    const maxLength = Math.max(pathSegments1.length, pathSegments2.length);
    let matches = 0;

    // Check for exact matches in corresponding positions
    const minLength = Math.min(pathSegments1.length, pathSegments2.length);
    for (let i = 0; i < minLength; i++) {
      if (pathSegments1[i].toLowerCase() === pathSegments2[i].toLowerCase()) {
        matches++;
      } else {
        // Partial string similarity for segments
        const segmentSimilarity = this.stringSimilarity(pathSegments1[i], pathSegments2[i]);
        if (segmentSimilarity > 0.7) {
          matches += segmentSimilarity;
        }
      }
    }

    // Check for any segment appearing anywhere in the other path
    for (const segment1 of pathSegments1) {
      for (const segment2 of pathSegments2) {
        if (segment1.toLowerCase() === segment2.toLowerCase() && matches < maxLength) {
          matches += 0.3; // Bonus for any matching segment
          break;
        }
      }
    }

    return Math.min(matches / maxLength, 1);
  }

  /**
   * Calculate string similarity using Levenshtein distance
   */
  stringSimilarity(str1, str2) {
    if (!str1 || !str2) return 0;
    if (str1 === str2) return 1;
    
    const s1 = str1.toLowerCase();
    const s2 = str2.toLowerCase();
    
    if (s1 === s2) return 1;
    
    // Quick check for substring
    if (s1.includes(s2) || s2.includes(s1)) {
      return Math.max(s2.length / s1.length, s1.length / s2.length) * 0.8;
    }

    // Levenshtein distance
    const matrix = [];
    const len1 = s1.length;
    const len2 = s2.length;

    for (let i = 0; i <= len2; i++) {
      matrix[i] = [i];
    }

    for (let j = 0; j <= len1; j++) {
      matrix[0][j] = j;
    }

    for (let i = 1; i <= len2; i++) {
      for (let j = 1; j <= len1; j++) {
        if (s2.charAt(i - 1) === s1.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1, // substitution
            matrix[i][j - 1] + 1,     // insertion
            matrix[i - 1][j] + 1      // deletion
          );
        }
      }
    }

    const distance = matrix[len2][len1];
    const maxLength = Math.max(len1, len2);
    
    return maxLength > 0 ? 1 - (distance / maxLength) : 0;
  }

  /**
   * Extract path segments from URL
   */
  extractPathSegments(url) {
    try {
      const urlObj = new URL(url);
      return urlObj.pathname
        .split('/')
        .filter(segment => segment.length > 0)
        .map(segment => decodeURIComponent(segment))
        .map(segment => segment.replace(/\.(html|php|aspx?)$/i, ''));
    } catch (error) {
      return [];
    }
  }

  /**
   * Generate human-readable reasoning for the match
   */
  generateReasoning(factors, urlAnalysis, sitemapAnalysis) {
    const reasons = [];

    if (factors.keywords > 0.7) {
      reasons.push('Strong keyword overlap');
    } else if (factors.keywords > 0.3) {
      reasons.push('Some keyword similarity');
    }

    if (factors.path > 0.8) {
      reasons.push('Very similar URL structure');
    } else if (factors.path > 0.4) {
      reasons.push('Related URL path');
    }

    if (factors.slug > 0.8) {
      reasons.push('Nearly identical page identifier');
    } else if (factors.slug > 0.5) {
      reasons.push('Similar page name');
    }

    if (factors.category > 0) {
      reasons.push(`Same content category (${urlAnalysis.category})`);
    }

    if (factors.topic > 0) {
      reasons.push(`Related topic (${urlAnalysis.semantics?.topic})`);
    }

    if (reasons.length === 0) {
      return 'Potential match based on general similarity';
    }

    return reasons.join(', ');
  }

  /**
   * Batch process multiple URLs
   */
  async batchFindMatches(urlAnalyses, sitemapUrls, apiKey, options = {}) {
    const results = [];
    const batchSize = options.batchSize || 10;

    for (let i = 0; i < urlAnalyses.length; i += batchSize) {
      const batch = urlAnalyses.slice(i, i + batchSize);
      
      const batchPromises = batch.map(async (urlAnalysis) => {
        try {
          const matches = await this.findMatches(urlAnalysis, sitemapUrls, apiKey, options);
          return {
            sourceUrl: urlAnalysis.original,
            matches,
            analysis: urlAnalysis
          };
        } catch (error) {
          console.error(`Error processing ${urlAnalysis.original}:`, error);
          return {
            sourceUrl: urlAnalysis.original,
            matches: [],
            error: error.message
          };
        }
      });

      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults);

      // Rate limiting delay between batches
      if (i + batchSize < urlAnalyses.length && options.delayMs) {
        await new Promise(resolve => setTimeout(resolve, options.delayMs));
      }
    }

    return results;
  }

  /**
   * Get matching statistics
   */
  getMatchingStats(results) {
    const stats = {
      totalUrls: results.length,
      withMatches: 0,
      withoutMatches: 0,
      averageConfidence: 0,
      highConfidenceMatches: 0, // > 0.8
      mediumConfidenceMatches: 0, // 0.4 - 0.8
      matchSources: { ai: 0, rules: 0 },
      topCategories: {},
      commonFailures: []
    };

    let totalConfidence = 0;
    let matchCount = 0;

    for (const result of results) {
      if (result.matches && result.matches.length > 0) {
        stats.withMatches++;
        const bestMatch = result.matches[0];
        
        totalConfidence += bestMatch.confidence;
        matchCount++;

        if (bestMatch.confidence > 0.8) {
          stats.highConfidenceMatches++;
        } else {
          stats.mediumConfidenceMatches++;
        }

        // Track match sources
        if (bestMatch.source) {
          stats.matchSources[bestMatch.source] = (stats.matchSources[bestMatch.source] || 0) + 1;
        }

        // Track categories
        if (result.analysis?.category) {
          const category = result.analysis.category;
          stats.topCategories[category] = (stats.topCategories[category] || 0) + 1;
        }
      } else {
        stats.withoutMatches++;
        
        // Track common failure patterns
        if (result.error) {
          stats.commonFailures.push(result.error);
        }
      }
    }

    stats.averageConfidence = matchCount > 0 ? totalConfidence / matchCount : 0;

    return stats;
  }
}

module.exports = new MatchingAlgorithm();