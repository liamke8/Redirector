class RedirectAutomation {
    constructor() {
        this.gscFile = null;
        this.sitemapUrl = '';
        this.apiKey = '';
        this.processedResults = [];
        this.sessionId = null;
        
        this.initializeEventListeners();
        this.setupDragAndDrop();
    }

    initializeEventListeners() {
        // File upload
        document.getElementById('gsc-file').addEventListener('change', (e) => this.handleFileSelect(e));
        
        // Sitemap validation
        document.getElementById('validate-sitemap').addEventListener('click', () => this.validateSitemap());
        document.getElementById('sitemap-url').addEventListener('input', (e) => {
            this.sitemapUrl = e.target.value.trim();
            console.log('Sitemap URL updated:', this.sitemapUrl);
        });
        
        // XML parsing
        document.getElementById('parse-xml').addEventListener('click', () => this.parseXml());
        document.getElementById('sitemap-xml').addEventListener('input', (e) => {
            this.sitemapXml = e.target.value.trim();
        });
        
        // API testing
        document.getElementById('test-api').addEventListener('click', () => this.testAPI());
        document.getElementById('api-key').addEventListener('input', (e) => this.apiKey = e.target.value);
        
        // Processing
        document.getElementById('process-btn').addEventListener('click', () => this.startProcessing());
        
        // Export functions
        document.getElementById('export-yoast').addEventListener('click', () => this.exportYoast());
        document.getElementById('export-htaccess').addEventListener('click', () => this.exportHtaccess());
        document.getElementById('preview-export').addEventListener('click', () => this.previewExport());
        document.getElementById('copy-preview').addEventListener('click', () => this.copyToClipboard());
        
        // Modal controls
        document.getElementById('preview-modal').addEventListener('click', (e) => {
            if (e.target.id === 'preview-modal') this.closePreviewModal();
        });
    }

    setupDragAndDrop() {
        const uploadArea = document.getElementById('gsc-upload');
        
        ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
            uploadArea.addEventListener(eventName, this.preventDefaults, false);
        });
        
        ['dragenter', 'dragover'].forEach(eventName => {
            uploadArea.addEventListener(eventName, () => uploadArea.classList.add('dragover'), false);
        });
        
        ['dragleave', 'drop'].forEach(eventName => {
            uploadArea.addEventListener(eventName, () => uploadArea.classList.remove('dragover'), false);
        });
        
        uploadArea.addEventListener('drop', (e) => this.handleDrop(e), false);
        uploadArea.addEventListener('click', () => document.getElementById('gsc-file').click());
    }

    preventDefaults(e) {
        e.preventDefault();
        e.stopPropagation();
    }

    handleDrop(e) {
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            this.handleFile(files[0]);
        }
    }

    handleFileSelect(e) {
        const file = e.target.files[0];
        if (file) {
            this.handleFile(file);
        }
    }

    handleFile(file) {
        if (!file.name.toLowerCase().endsWith('.csv')) {
            this.showError('Please select a CSV file.');
            return;
        }

        if (file.size > 10 * 1024 * 1024) { // 10MB limit
            this.showError('File size must be less than 10MB.');
            return;
        }

        this.gscFile = file;
        this.showFileInfo(file);
        this.checkReadiness();
    }

    showFileInfo(file) {
        const uploadContent = document.querySelector('#gsc-upload .upload-content');
        const fileInfo = document.getElementById('gsc-file-info');
        const fileName = fileInfo.querySelector('.file-name');
        
        uploadContent.style.display = 'none';
        fileName.textContent = `${file.name} (${this.formatFileSize(file.size)})`;
        fileInfo.style.display = 'flex';
    }

    removeGSCFile() {
        this.gscFile = null;
        document.getElementById('gsc-file').value = '';
        document.querySelector('#gsc-upload .upload-content').style.display = 'block';
        document.getElementById('gsc-file-info').style.display = 'none';
        this.checkReadiness();
    }

    async validateSitemap() {
        // Get the current value from the input field directly
        const sitemapInput = document.getElementById('sitemap-url');
        const currentUrl = sitemapInput.value.trim();
        
        console.log('Validating sitemap - this.sitemapUrl:', this.sitemapUrl);
        console.log('Validating sitemap - input value:', currentUrl);
        
        if (!currentUrl) {
            this.showSitemapStatus('Please enter a sitemap URL.', 'error');
            return;
        }
        
        // Update the internal URL to match the input
        this.sitemapUrl = currentUrl;

        const button = document.getElementById('validate-sitemap');
        const originalText = button.textContent;
        button.textContent = 'Validating...';
        button.disabled = true;

        try {
            const response = await fetch('/api/process/validate-sitemap', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ sitemapUrl: this.sitemapUrl })
            });

            const result = await response.json();

            if (response.ok) {
                this.showSitemapStatus(`Valid sitemap found with ${result.urlCount} URLs.`, 'success');
            } else {
                this.showSitemapStatus(result.error || 'Invalid sitemap URL.', 'error');
            }
        } catch (error) {
            this.showSitemapStatus('Failed to validate sitemap. Please check the URL.', 'error');
        } finally {
            button.textContent = originalText;
            button.disabled = false;
            this.checkReadiness();
        }
    }

    async parseXml() {
        if (!this.sitemapXml) {
            this.showSitemapStatus('Please paste XML content.', 'error');
            return;
        }

        const button = document.getElementById('parse-xml');
        const originalText = button.textContent;
        button.textContent = 'Parsing...';
        button.disabled = true;

        try {
            const baseUrl = document.getElementById('base-url').value.trim() || null;
            
            const response = await fetch('/api/upload/sitemap-xml', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    xmlContent: this.sitemapXml,
                    baseUrl: baseUrl
                })
            });

            const result = await response.json();

            if (response.ok) {
                this.sitemapSessionId = result.sessionId;
                const domains = result.stats?.domains || [];
                const domainText = domains.length > 0 ? ` (Domains: ${domains.join(', ')})` : '';
                this.showSitemapStatus(`Valid XML parsed with ${result.urlCount} URLs${domainText}.`, 'success');
                console.log('XML parsed successfully:', result);
            } else {
                this.showSitemapStatus(result.error || 'Invalid XML content.', 'error');
            }
        } catch (error) {
            console.error('XML parsing error:', error);
            this.showSitemapStatus('Failed to parse XML. Please check the content.', 'error');
        } finally {
            button.textContent = originalText;
            button.disabled = false;
            this.checkReadiness();
        }
    }

    async testAPI() {
        if (!this.apiKey) {
            this.showAPIStatus('Please enter an API key.', 'error');
            return;
        }

        const button = document.getElementById('test-api');
        const originalText = button.textContent;
        button.textContent = 'Testing...';
        button.disabled = true;

        try {
            const response = await fetch('/api/process/test-api', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ apiKey: this.apiKey })
            });

            const result = await response.json();

            if (response.ok) {
                this.showAPIStatus('API key is valid and working.', 'success');
            } else {
                this.showAPIStatus(result.error || 'Invalid API key.', 'error');
            }
        } catch (error) {
            this.showAPIStatus('Failed to test API key.', 'error');
        } finally {
            button.textContent = originalText;
            button.disabled = false;
            this.checkReadiness();
        }
    }

    async startProcessing() {
        const hasSitemapData = this.sitemapSessionId || this.sitemapUrl;
        if (!this.gscFile || !hasSitemapData || !this.apiKey) {
            this.showError('Please complete all required fields before processing.');
            return;
        }

        // Show processing section
        document.getElementById('process-section').style.display = 'block';
        document.getElementById('process-btn').disabled = true;
        
        // Scroll to processing section
        document.getElementById('process-section').scrollIntoView({ behavior: 'smooth' });

        try {
            // Upload file
            await this.uploadFile();
            
            // Start processing
            await this.processRedirects();
            
            // Show results
            this.showResults();
            
        } catch (error) {
            console.error('Processing error:', error);
            this.showError('Processing failed. Please try again.');
            document.getElementById('process-btn').disabled = false;
        }
    }

    async uploadFile() {
        const formData = new FormData();
        formData.append('gscFile', this.gscFile);
        formData.append('sitemapUrl', this.sitemapUrl);
        formData.append('apiKey', this.apiKey);

        this.updateProgress(10, 'Uploading file...');

        const response = await fetch('/api/upload', {
            method: 'POST',
            body: formData
        });

        const result = await response.json();
        
        if (!response.ok) {
            throw new Error(result.error || 'Upload failed');
        }

        this.sessionId = result.sessionId;
        this.updateProgress(20, 'File uploaded successfully.');
    }

    async processRedirects() {
        this.updateProgress(30, 'Starting AI processing...');

        const response = await fetch('/api/process', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                sessionId: this.sessionId,
                sitemapUrl: this.sitemapUrl,
                apiKey: this.apiKey
            })
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Processing failed');
        }

        // Poll for results
        await this.pollForResults();
    }

    async pollForResults() {
        const pollInterval = 2000; // 2 seconds
        let progress = 30;

        const poll = async () => {
            try {
                const response = await fetch(`/api/process/results/${this.sessionId}`);
                const result = await response.json();

                if (response.ok) {
                    if (result.status === 'completed') {
                        this.processedResults = result.results;
                        this.updateProgress(100, 'Processing completed successfully!');
                        return;
                    } else if (result.status === 'processing') {
                        progress = Math.min(progress + 10, 90);
                        this.updateProgress(progress, result.message || 'Processing...');
                        setTimeout(poll, pollInterval);
                    } else if (result.status === 'error') {
                        throw new Error(result.error || 'Processing failed');
                    }
                } else {
                    throw new Error(result.error || 'Failed to get results');
                }
            } catch (error) {
                console.error('Polling error:', error);
                throw error;
            }
        };

        await poll();
    }

    showResults() {
        // Hide processing, show results
        document.getElementById('results-section').style.display = 'block';
        document.getElementById('results-section').scrollIntoView({ behavior: 'smooth' });

        // Update summary
        const summary = this.generateSummary();
        document.getElementById('results-summary').innerHTML = summary;

        // Populate results table
        this.populateResultsTable();
    }

    generateSummary() {
        const total = this.processedResults.length;
        const redirects = this.processedResults.filter(r => r.redirectType === 301).length;
        const gone = this.processedResults.filter(r => r.redirectType === 410).length;
        const avgConfidence = total > 0 ? 
            (this.processedResults.reduce((sum, r) => sum + r.confidence, 0) / total * 100).toFixed(1) : 0;

        return `
            <div class="summary-item">
                <span class="summary-number">${total}</span>
                <span class="summary-label">Total URLs</span>
            </div>
            <div class="summary-item">
                <span class="summary-number">${redirects}</span>
                <span class="summary-label">Redirects (301)</span>
            </div>
            <div class="summary-item">
                <span class="summary-number">${gone}</span>
                <span class="summary-label">Gone (410)</span>
            </div>
            <div class="summary-item">
                <span class="summary-number">${avgConfidence}%</span>
                <span class="summary-label">Avg Confidence</span>
            </div>
        `;
    }

    populateResultsTable() {
        const tbody = document.getElementById('results-tbody');
        tbody.innerHTML = '';

        this.processedResults.forEach((result, index) => {
            const row = document.createElement('tr');
            const confidence = (result.confidence * 100).toFixed(0);
            const confidenceClass = confidence >= 80 ? 'high' : confidence >= 60 ? 'medium' : 'low';
            
            row.innerHTML = `
                <td title="${result.sourceUrl}">${this.truncateUrl(result.sourceUrl)}</td>
                <td title="${result.targetUrl || 'No suitable match'}">${this.truncateUrl(result.targetUrl || 'No suitable match')}</td>
                <td><span class="confidence-score confidence-${confidenceClass}">${confidence}%</span></td>
                <td><span class="redirect-type type-${result.redirectType}">${result.redirectType}</span></td>
                <td><button class="action-btn" onclick="app.editRedirect(${index})">Edit</button></td>
            `;
            
            tbody.appendChild(row);
        });
    }

    async exportYoast() {
        try {
            const response = await fetch('/api/export/yoast', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ results: this.processedResults })
            });

            if (response.ok) {
                const blob = await response.blob();
                this.downloadFile(blob, 'yoast-redirects.csv');
            } else {
                const error = await response.json();
                this.showError(error.error || 'Export failed');
            }
        } catch (error) {
            this.showError('Export failed');
        }
    }

    async exportHtaccess() {
        try {
            const response = await fetch('/api/export/htaccess', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ results: this.processedResults })
            });

            const result = await response.json();

            if (response.ok) {
                await navigator.clipboard.writeText(result.htaccess);
                this.showSuccess('.htaccess rules copied to clipboard!');
            } else {
                this.showError(result.error || 'Export failed');
            }
        } catch (error) {
            this.showError('Export failed');
        }
    }

    async previewExport() {
        try {
            const response = await fetch('/api/export/htaccess', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ results: this.processedResults })
            });

            const result = await response.json();

            if (response.ok) {
                document.getElementById('preview-content').textContent = result.htaccess;
                document.getElementById('preview-modal').style.display = 'flex';
            } else {
                this.showError(result.error || 'Preview failed');
            }
        } catch (error) {
            this.showError('Preview failed');
        }
    }

    async copyToClipboard() {
        const content = document.getElementById('preview-content').textContent;
        try {
            await navigator.clipboard.writeText(content);
            this.showSuccess('Content copied to clipboard!');
            this.closePreviewModal();
        } catch (error) {
            this.showError('Failed to copy to clipboard');
        }
    }

    closePreviewModal() {
        document.getElementById('preview-modal').style.display = 'none';
    }

    editRedirect(index) {
        const result = this.processedResults[index];
        const newTarget = prompt(`Edit redirect target for:\n${result.sourceUrl}\n\nCurrent target:`, result.targetUrl || '');
        
        if (newTarget !== null) {
            this.processedResults[index].targetUrl = newTarget;
            this.processedResults[index].redirectType = newTarget ? 301 : 410;
            this.processedResults[index].manualOverride = true;
            this.populateResultsTable();
        }
    }

    // Utility functions
    checkReadiness() {
        const hasFile = !!this.gscFile;
        const sitemapStatus = document.getElementById('sitemap-status');
        const hasSitemap = sitemapStatus && sitemapStatus.classList.contains('success');
        const hasAPI = !!this.apiKey && document.getElementById('api-status').classList.contains('success');
        
        document.getElementById('process-btn').disabled = !(hasFile && hasSitemap && hasAPI);
    }

    updateProgress(percent, message) {
        document.getElementById('progress-fill').style.width = `${percent}%`;
        document.getElementById('progress-text').textContent = `${percent}% Complete`;
        document.getElementById('processing-status').textContent = message;
    }

    showSitemapStatus(message, type) {
        const status = document.getElementById('sitemap-status');
        status.textContent = message;
        status.className = `sitemap-status ${type}`;
        status.style.display = 'block';
    }

    showAPIStatus(message, type) {
        const status = document.getElementById('api-status');
        status.textContent = message;
        status.className = `api-status ${type}`;
        status.style.display = 'block';
    }

    showError(message) {
        alert(`Error: ${message}`);
    }

    showSuccess(message) {
        alert(`Success: ${message}`);
    }

    formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    truncateUrl(url, maxLength = 50) {
        if (!url || url.length <= maxLength) return url;
        return url.substring(0, maxLength - 3) + '...';
    }

    downloadFile(blob, filename) {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
    }
}

// Global functions for HTML event handlers
function removeGSCFile() {
    app.removeGSCFile();
}

function resetForm() {
    location.reload();
}

function closePreviewModal() {
    app.closePreviewModal();
}

function switchSitemapTab(tabType) {
    console.log('Switching to tab:', tabType);
    
    // Update tab buttons
    const buttons = document.querySelectorAll('.tab-button');
    console.log('Found buttons:', buttons.length);
    buttons.forEach(button => button.classList.remove('active'));
    
    // Update tab content
    const urlTab = document.getElementById('sitemap-url-tab');
    const xmlTab = document.getElementById('sitemap-xml-tab');
    
    console.log('URL tab element:', urlTab);
    console.log('XML tab element:', xmlTab);
    
    // Hide both tabs first
    if (urlTab) urlTab.classList.add('hidden');
    if (xmlTab) xmlTab.classList.add('hidden');
    
    if (tabType === 'url') {
        // Find and activate the URL tab button
        buttons.forEach(button => {
            if (button.textContent.includes('Sitemap URL')) {
                button.classList.add('active');
                console.log('Activated URL button');
            }
        });
        if (urlTab) {
            urlTab.classList.remove('hidden');
            console.log('Showed URL tab');
        }
    } else if (tabType === 'xml') {
        // Find and activate the XML tab button
        buttons.forEach(button => {
            if (button.textContent.includes('Paste XML')) {
                button.classList.add('active');
                console.log('Activated XML button');
            }
        });
        if (xmlTab) {
            xmlTab.classList.remove('hidden');
            console.log('Showed XML tab');
        }
    }
    
    // Clear sitemap status when switching tabs
    const statusElement = document.getElementById('sitemap-status');
    if (statusElement) {
        statusElement.innerHTML = '';
    }
}

// Initialize application
const app = new RedirectAutomation();