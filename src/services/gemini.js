const { GoogleGenerativeAI } = require('@google/generative-ai');

class GeminiService {
  constructor() {
    this.genAI = null;
    this.model = null;
  }

  /**
   * Initialize Gemini API client
   */
  initialize(apiKey) {
    if (!apiKey) {
      throw new Error('API key is required');
    }

    this.genAI = new GoogleGenerativeAI(apiKey);
    this.model = this.genAI.getGenerativeModel({ model: 'gemini-2.5-pro' });
  }

  /**
   * Test API key validity
   */
  async testApiKey(apiKey) {
    try {
      this.initialize(apiKey);
      
      // Simple test prompt
      const result = await this.model.generateContent('Test connection. Respond with "OK"');
      const response = await result.response;
      const text = response.text();
      
      return text.toLowerCase().includes('ok');
    } catch (error) {
      console.error('API test error:', error);
      return false;
    }
  }

  /**
   * Find best redirect matches using AI
   */
  async findRedirectMatches(source404Url, sitemapUrls, options = {}) {
    if (!this.model) {
      throw new Error('Gemini API not initialized');
    }

    try {
      const prompt = this.buildMatchingPrompt(source404Url, sitemapUrls, options);
      
      const result = await this.model.generateContent(prompt);
      const response = await result.response;
      const text = response.text();

      return this.parseMatchingResponse(text, sitemapUrls);
    } catch (error) {
      console.error('Gemini matching error:', error);
      throw new Error(`AI matching failed: ${error.message}`);
    }
  }

  /**
   * Build prompt for URL matching
   */
  buildMatchingPrompt(source404Url, sitemapUrls, options = {}) {
    const maxUrls = options.maxUrls || 50;
    const urlsToAnalyze = sitemapUrls.slice(0, maxUrls);

    return `You are an SEO expert analyzing a 404 URL to find the best redirect target.

TASK: Find the best redirect target for this 404 URL: ${source404Url}

AVAILABLE REDIRECT TARGETS:
${urlsToAnalyze.map((url, index) => `${index + 1}. ${url.url} (Title: ${url.title}, Keywords: ${url.keywords?.join(', ') || 'none'})`).join('\n')}

INSTRUCTIONS:
1. Analyze the 404 URL structure, path segments, and likely content topic
2. Compare with available URLs based on:
   - URL path similarity
   - Keyword relevance
   - Content topic alignment
   - Semantic meaning
3. Score each potential match from 0.0 to 1.0 (1.0 = perfect match)
4. Return top 3 matches or fewer if confidence is low

RESPONSE FORMAT (JSON only):
{
  "matches": [
    {
      "url": "exact_url_from_list",
      "confidence": 0.85,
      "reasoning": "Brief explanation of why this is a good match"
    }
  ],
  "analysis": {
    "source_topic": "inferred topic/category of 404 URL",
    "source_keywords": ["key", "words", "extracted"],
    "matching_strategy": "brief description of matching approach used"
  }
}

IMPORTANT:
- Only return matches with confidence > 0.4
- Be conservative - it's better to return no match than a poor match
- Consider semantic similarity, not just exact keyword matches
- If no good match exists, return empty matches array
- Ensure all URLs in response exactly match those provided in the list`;
  }

  /**
   * Parse AI response into structured matches
   */
  parseMatchingResponse(responseText, sitemapUrls) {
    try {
      // Extract JSON from response (handle potential markdown formatting)
      const jsonMatch = responseText.match(/```(?:json)?\s*([\s\S]*?)\s*```/) || 
                       responseText.match(/\{[\s\S]*\}/);
      
      if (!jsonMatch) {
        throw new Error('No JSON found in AI response');
      }

      const jsonText = jsonMatch[1] || jsonMatch[0];
      const parsed = JSON.parse(jsonText);

      if (!parsed.matches || !Array.isArray(parsed.matches)) {
        throw new Error('Invalid response format: matches array missing');
      }

      // Validate and enrich matches
      const validMatches = parsed.matches
        .filter(match => {
          // Validate match structure
          if (!match.url || typeof match.confidence !== 'number') {
            return false;
          }

          // Ensure URL exists in sitemap
          return sitemapUrls.some(sitemapUrl => sitemapUrl.url === match.url);
        })
        .map(match => {
          // Find full URL data from sitemap
          const sitemapUrl = sitemapUrls.find(u => u.url === match.url);
          
          return {
            url: match.url,
            confidence: Math.min(Math.max(match.confidence, 0), 1), // Clamp between 0 and 1
            reasoning: match.reasoning || 'AI suggested match',
            title: sitemapUrl?.title || '',
            keywords: sitemapUrl?.keywords || [],
            lastModified: sitemapUrl?.lastModified,
            priority: sitemapUrl?.priority
          };
        })
        .sort((a, b) => b.confidence - a.confidence) // Sort by confidence descending
        .slice(0, 3); // Top 3 matches

      return {
        matches: validMatches,
        analysis: parsed.analysis || {
          source_topic: 'unknown',
          source_keywords: [],
          matching_strategy: 'AI analysis'
        }
      };

    } catch (error) {
      console.error('Failed to parse AI response:', error);
      console.log('Raw response:', responseText);
      
      // Return empty result on parsing error
      return {
        matches: [],
        analysis: {
          source_topic: 'parsing_failed',
          source_keywords: [],
          matching_strategy: 'error',
          error: error.message
        }
      };
    }
  }

  /**
   * Batch process multiple 404 URLs
   */
  async batchFindMatches(source404Urls, sitemapUrls, options = {}) {
    const batchSize = options.batchSize || 5;
    const results = [];

    // Process in batches to avoid rate limiting
    for (let i = 0; i < source404Urls.length; i += batchSize) {
      const batch = source404Urls.slice(i, i + batchSize);
      
      const batchPromises = batch.map(async (url404) => {
        try {
          const matchResult = await this.findRedirectMatches(url404, sitemapUrls, options);
          return {
            sourceUrl: url404,
            ...matchResult
          };
        } catch (error) {
          console.error(`Batch processing error for ${url404}:`, error);
          return {
            sourceUrl: url404,
            matches: [],
            analysis: {
              error: error.message
            }
          };
        }
      });

      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults);

      // Rate limiting delay between batches
      if (i + batchSize < source404Urls.length) {
        const delay = options.delayMs || 2000;
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }

    return results;
  }

  /**
   * Generate redirect reasoning/explanation
   */
  async generateRedirectReasoning(sourceUrl, targetUrl, confidence) {
    if (!this.model) {
      throw new Error('Gemini API not initialized');
    }

    try {
      const prompt = `Explain why this redirect makes sense for SEO:

Source (404): ${sourceUrl}
Target: ${targetUrl}
Confidence: ${(confidence * 100).toFixed(0)}%

Provide a brief, professional explanation (1-2 sentences) for why this redirect preserves user intent and SEO value.`;

      const result = await this.model.generateContent(prompt);
      const response = await result.response;
      
      return response.text().trim();
    } catch (error) {
      console.error('Failed to generate reasoning:', error);
      return `Redirects ${sourceUrl} to ${targetUrl} based on content similarity analysis.`;
    }
  }

  /**
   * Analyze URL patterns for bulk processing insights
   */
  async analyzeUrlPatterns(urls404, sitemapUrls) {
    if (!this.model) {
      throw new Error('Gemini API not initialized');
    }

    try {
      const sample404 = urls404.slice(0, 10);
      const sampleSitemap = sitemapUrls.slice(0, 20);

      const prompt = `Analyze these URL patterns to identify redirect optimization opportunities:

404 URLS:
${sample404.map((url, i) => `${i + 1}. ${url}`).join('\n')}

SITEMAP URLS:
${sampleSitemap.map((url, i) => `${i + 1}. ${url.url} (${url.title})`).join('\n')}

Identify:
1. Common patterns in 404 URLs (URL structures, categories)
2. Potential systematic redirects (many-to-one mappings)
3. Missing content categories that might need new pages
4. SEO opportunities

Respond in JSON format:
{
  "patterns": {
    "common_404_patterns": ["pattern1", "pattern2"],
    "sitemap_categories": ["category1", "category2"],
    "potential_bulk_redirects": [
      {"pattern": "old_pattern", "target": "new_pattern", "count_estimate": 5}
    ]
  },
  "recommendations": ["recommendation1", "recommendation2"]
}`;

      const result = await this.model.generateContent(prompt);
      const response = await result.response;
      const text = response.text();

      // Parse JSON response
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }

      throw new Error('Invalid analysis response format');
    } catch (error) {
      console.error('Pattern analysis error:', error);
      return {
        patterns: {
          common_404_patterns: [],
          sitemap_categories: [],
          potential_bulk_redirects: []
        },
        recommendations: ['Failed to analyze patterns'],
        error: error.message
      };
    }
  }
}

module.exports = new GeminiService();