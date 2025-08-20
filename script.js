// DOM Elements
const dropArea = document.getElementById('dropArea');
const fileInput = document.getElementById('fileInput');
const selectFilesBtn = document.getElementById('selectFilesBtn');
const progressContainer = document.getElementById('progressContainer');
const progressGrid = document.getElementById('progressGrid');
const resultsContainer = document.getElementById('resultsContainer');
const resultsGrid = document.getElementById('resultsGrid');
const downloadAllBtn = document.getElementById('downloadAllBtn');
const overlay = document.getElementById('overlay');
const apiSelect = document.getElementById('apiSelect');
const apiKeyContainer = document.getElementById('apiKeyContainer');
const apiKeyInput = document.getElementById('apiKey');

// Global variables
const MAX_FILES = 20;
let filesToProcess = [];
let processingQueue = [];
let processingInProgress = false;
let results = [];

// Event Listeners
selectFilesBtn.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', handleFileSelect);
dropArea.addEventListener('dragover', handleDragOver);
dropArea.addEventListener('dragleave', handleDragLeave);
dropArea.addEventListener('drop', handleDrop);
downloadAllBtn.addEventListener('click', downloadAllText);
apiSelect.addEventListener('change', toggleApiKeyField);

// Initialize
function init() {
    // Check if Tesseract is loaded
    if (typeof Tesseract === 'undefined') {
        console.error('Tesseract.js not loaded');
        alert('Error: Tesseract.js library failed to load. Please refresh the page.');
    }
}

// Toggle API key field based on selected OCR engine
function toggleApiKeyField() {
    if (apiSelect.value === 'ocrspace') {
        apiKeyContainer.style.display = 'block';
    } else {
        apiKeyContainer.style.display = 'none';
    }
}

// Handle file selection via input
function handleFileSelect(e) {
    const files = Array.from(e.target.files);
    prepareFiles(files);
}

// Handle drag over
function handleDragOver(e) {
    e.preventDefault();
    e.stopPropagation();
    dropArea.classList.add('dragover');
}

// Handle drag leave
function handleDragLeave(e) {
    e.preventDefault();
    e.stopPropagation();
    dropArea.classList.remove('dragover');
}

// Handle drop
function handleDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    dropArea.classList.remove('dragover');
    
    const files = Array.from(e.dataTransfer.files);
    prepareFiles(files);
}

// Prepare files for processing
function prepareFiles(files) {
    // Filter out non-image files
    const imageFiles = files.filter(file => file.type.startsWith('image/'));
    
    if (imageFiles.length === 0) {
        alert('Please select image files only (JPG, PNG, BMP, GIF)');
        return;
    }
    
    // Check if total files exceed limit
    if (filesToProcess.length + imageFiles.length > MAX_FILES) {
        alert(`You can upload a maximum of ${MAX_FILES} images at once.`);
        return;
    }
    
    // Add new files to the queue
    filesToProcess = [...filesToProcess, ...imageFiles];
    
    // Update UI
    updateProgressUI();
    
    // If not already processing, start
    if (!processingInProgress) {
        processFiles();
    }
}

// Update progress UI
function updateProgressUI() {
    // Clear previous progress items
    progressGrid.innerHTML = '';
    
    // Add progress items for each file
    filesToProcess.forEach((file, index) => {
        const progressItem = document.createElement('div');
        progressItem.className = 'progress-item';
        
        // Create thumbnail
        const img = document.createElement('img');
        img.src = URL.createObjectURL(file);
        
        // Create progress info
        const progressInfo = document.createElement('div');
        progressInfo.className = 'progress-info';
        
        const fileName = document.createElement('p');
        fileName.textContent = file.name.length > 20 
            ? file.name.substring(0, 17) + '...' 
            : file.name;
        
        const status = document.createElement('p');
        status.textContent = 'Waiting...';
        status.id = `status-${index}`;
        
        const progressBar = document.createElement('div');
        progressBar.className = 'progress-bar';
        
        const progressBarFill = document.createElement('div');
        progressBarFill.className = 'progress-bar-fill';
        progressBarFill.id = `progress-${index}`;
        
        progressBar.appendChild(progressBarFill);
        
        progressInfo.appendChild(fileName);
        progressInfo.appendChild(status);
        progressInfo.appendChild(progressBar);
        
        progressItem.appendChild(img);
        progressItem.appendChild(progressInfo);
        
        progressGrid.appendChild(progressItem);
    });
    
    // Show progress container
    progressContainer.style.display = 'block';
}

// Process files in the queue
async function processFiles() {
    if (filesToProcess.length === 0 || processingInProgress) return;
    
    processingInProgress = true;
    overlay.style.display = 'flex';
    
    try {
        // Process each file sequentially
        for (let i = 0; i < filesToProcess.length; i++) {
            const file = filesToProcess[i];
            await processSingleFile(file, i);
        }
        
        // Show results when all files are processed
        showResults();
    } catch (error) {
        console.error('Error processing files:', error);
        alert('An error occurred while processing files. Please try again.');
    } finally {
        processingInProgress = false;
        overlay.style.display = 'none';
        filesToProcess = [];
    }
}

// Process a single file
async function processSingleFile(file, index) {
    return new Promise(async (resolve) => {
        try {
            // Update status to processing
            const statusElement = document.getElementById(`status-${index}`);
            const progressElement = document.getElementById(`progress-${index}`);
            
            statusElement.textContent = 'Processing...';
            
            let text = '';
            const selectedApi = apiSelect.value;
            
            if (selectedApi === 'tesseract') {
                // Use Tesseract.js
                text = await processWithTesseract(file, progressElement);
            } else if (selectedApi === 'ocrspace') {
                // Use OCR.space API
                text = await processWithOcrSpace(file, progressElement);
            }
            
            // Store result
            results.push({
                fileName: file.name,
                fileUrl: URL.createObjectURL(file),
                text: text
            });
            
            // Update status to completed
            statusElement.textContent = 'Completed';
            progressElement.style.width = '100%';
            
            resolve();
        } catch (error) {
            console.error(`Error processing file ${file.name}:`, error);
            
            // Update status to error
            const statusElement = document.getElementById(`status-${index}`);
            statusElement.textContent = 'Error';
            statusElement.style.color = 'var(--error-color)';
            
            // Store result with error message
            results.push({
                fileName: file.name,
                fileUrl: URL.createObjectURL(file),
                text: `Error extracting text: ${error.message}`
            });
            
            resolve();
        }
    });
}

// Process image with Tesseract.js
async function processWithTesseract(file, progressElement) {
    return new Promise((resolve, reject) => {
        Tesseract.recognize(
            file,
            'eng', // Language (English)
            {
                logger: m => {
                    if (m.status === 'recognizing text') {
                        const progress = Math.round(m.progress * 100);
                        progressElement.style.width = `${progress}%`;
                    }
                }
            }
        ).then(({ data: { text } }) => {
            resolve(text);
        }).catch(err => {
            reject(err);
        });
    });
}

// Process image with OCR.space API
async function processWithOcrSpace(file, progressElement) {
    const apiKey = apiKeyInput.value.trim();
    
    if (!apiKey) {
        throw new Error('Please enter your OCR.space API key');
    }
    
    const formData = new FormData();
    formData.append('file', file);
    formData.append('language', 'eng');
    formData.append('isOverlayRequired', 'false');
    formData.append('OCREngine', '2'); // Engine 2 is more accurate
    
    // Show progress (OCR.space doesn't provide detailed progress)
    let progress = 0;
    const interval = setInterval(() => {
        progress += 5;
        if (progress >= 95) progress = 95;
        progressElement.style.width = `${progress}%`;
    }, 200);
    
    try {
        const response = await fetch('https://api.ocr.space/parse/image', {
            method: 'POST',
            headers: {
                'apikey': apiKey
            },
            body: formData
        });
        
        clearInterval(interval);
        progressElement.style.width = '100%';
        
        const data = await response.json();
        
        if (!response.ok || !data.IsErroredOnProcessing) {
            throw new Error(data.ErrorMessage || 'Failed to process image');
        }
        
        if (data.ParsedResults && data.ParsedResults.length > 0) {
            return data.ParsedResults[0].ParsedText;
        } else {
            throw new Error('No text found in image');
        }
    } catch (error) {
        clearInterval(interval);
        throw error;
    }
}

// Show results in the UI
function showResults() {
    // Clear previous results
    resultsGrid.innerHTML = '';
    
    // Add result cards for each processed file
    results.forEach((result, index) => {
        const resultCard = document.createElement('div');
        resultCard.className = 'result-card';
        
        // Image
        const img = document.createElement('img');
        img.src = result.fileUrl;
        img.alt = result.fileName;
        img.className = 'result-image';
        
        // Text content
        const textContent = document.createElement('div');
        textContent.className = 'result-text';
        textContent.textContent = result.text || 'No text extracted';
        
        // Actions
        const actions = document.createElement('div');
        actions.className = 'result-actions';
        
        const copyBtn = document.createElement('button');
        copyBtn.className = 'btn copy-btn';
        copyBtn.innerHTML = '<i class="fas fa-copy"></i> Copy Text';
        copyBtn.addEventListener('click', () => {
            navigator.clipboard.writeText(result.text)
                .then(() => {
                    const originalText = copyBtn.innerHTML;
                    copyBtn.innerHTML = '<i class="fas fa-check"></i> Copied!';
                    setTimeout(() => {
                        copyBtn.innerHTML = originalText;
                    }, 2000);
                })
                .catch(err => {
                    console.error('Failed to copy text:', err);
                });
        });
        
        const downloadBtn = document.createElement('button');
        downloadBtn.className = 'btn download-btn';
        downloadBtn.innerHTML = '<i class="fas fa-download"></i> Download';
        downloadBtn.addEventListener('click', () => {
            downloadText(result.text, result.fileName.replace(/\.[^/.]+$/, '') + '.txt');
        });
        
        actions.appendChild(copyBtn);
        actions.appendChild(downloadBtn);
        
        resultCard.appendChild(img);
        resultCard.appendChild(textContent);
        resultCard.appendChild(actions);
        
        resultsGrid.appendChild(resultCard);
    });
    
    // Show results container
    resultsContainer.style.display = 'block';
}

// Download all extracted text as a single file
function downloadAllText() {
    if (results.length === 0) {
        alert('No results to download');
        return;
    }
    
    let allText = '';
    
    results.forEach(result => {
        allText += `=== ${result.fileName} ===\n\n`;
        allText += result.text + '\n\n\n';
    });
    
    downloadText(allText, 'extracted_texts.txt');
}

// Helper function to download text as file
function downloadText(text, filename) {
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    
    setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }, 100);
}

// Initialize the app
init();