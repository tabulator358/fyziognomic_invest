// Global state
let ceos = [];
let currentIndex = 0;
let userDecisions = [];
let dailyPrices = {}; // Will store {ticker: {date: price}}

// DOM elements
const ceoCard = document.getElementById('ceo-card');
const ceoPhoto = document.getElementById('ceo-photo');
const currentCeoSpan = document.getElementById('current-ceo');
const totalCeosSpan = document.getElementById('total-ceos');

const btnShort = document.getElementById('btn-short');
const btnInvest = document.getElementById('btn-invest');
const btnRestart = document.getElementById('btn-restart');
const btnEvaluate = document.getElementById('btn-evaluate');
const btnStart = document.getElementById('btn-start');

const landingScreen = document.getElementById('landing-screen');
const gameScreen = document.getElementById('game-screen');
const resultsScreen = document.getElementById('results-screen');
const loadingScreen = document.getElementById('loading-screen');
const header = document.querySelector('header');

// Touch/Mouse events for swipe
let startX = 0;
let currentX = 0;
let isDragging = false;

// Initialize app
async function init() {
    // Hide header initially
    header.classList.add('hidden');

    // Setup start button
    btnStart.addEventListener('click', startGame);

    // Preload data in background
    loadingScreen.classList.remove('hidden');
    await loadCEOData();
    await filterCEOsWithPhotos();
    await loadDailyPrices();
    loadingScreen.classList.add('hidden');
}

// Start the game
function startGame() {
    // Randomize CEO order
    shuffleArray(ceos);

    landingScreen.classList.add('hidden');
    header.classList.remove('hidden');
    gameScreen.classList.remove('hidden');
    displayCurrentCEO();
    setupEventListeners();
}

// Fisher-Yates shuffle algorithm
function shuffleArray(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
}

// Filter CEOs to only include those with existing photos
async function filterCEOsWithPhotos() {
    // Parallel check of all photos
    const checkPhotoPromises = ceos.map(async (ceo) => {
        try {
            const response = await fetch(ceo.photoPath, { method: 'HEAD' });
            if (response.ok) {
                return ceo;
            }
            return null;
        } catch (error) {
            // Photo doesn't exist, skip this CEO
            console.log(`Skipping ${ceo.name} - no photo found: ${error.message}`);
            return null;
        }
    });
    
    const results = await Promise.all(checkPhotoPromises);
    ceos = results.filter(ceo => ceo !== null);
    totalCeosSpan.textContent = ceos.length;
    console.log(`✓ Filtered to ${ceos.length} CEOs with photos`);
}

// Parse CSV line handling quoted values
function parseCSVLine(line) {
    const result = [];
    let current = '';
    let inQuotes = false;
    
    for (let i = 0; i < line.length; i++) {
        const char = line[i];
        const nextChar = line[i + 1];
        
        if (char === '"') {
            if (inQuotes && nextChar === '"') {
                // Escaped quote
                current += '"';
                i++; // Skip next quote
            } else {
                // Toggle quote state
                inQuotes = !inQuotes;
            }
        } else if (char === ',' && !inQuotes) {
            // Field separator
            result.push(current.trim());
            current = '';
        } else {
            current += char;
        }
    }
    // Add last field
    result.push(current.trim());
    return result;
}

// Load CEO data from CSV
async function loadCEOData() {
    try {
        const response = await fetch('ceos_data.csv');
        const csvText = await response.text();
        const lines = csvText.split('\n').slice(1); // Skip header

        ceos = lines
            .filter(line => line.trim())
            .map((line, index) => {
                const fields = parseCSVLine(line);
                
                if (fields.length < 8) {
                    console.warn(`Invalid CSV line ${index + 1}: insufficient fields`, fields);
                    return null;
                }
                
                const [name, company, ticker, startDate, endDate, sector, wikipedia, photoNotes] = fields;

                // Photos are named 01.png, 02.png, etc.
                const photoNumber = String(index + 1).padStart(2, '0');

                return {
                    name,
                    company,
                    ticker,
                    startDate,
                    endDate,
                    sector,
                    wikipedia,
                    photoNotes,
                    photoPath: `ceo_photos/${photoNumber}.png`
                };
            })
            .filter(ceo => ceo !== null); // Remove invalid entries

        totalCeosSpan.textContent = ceos.length;
        console.log(`✓ Loaded ${ceos.length} CEOs from CSV`);
    } catch (error) {
        console.error('Error loading CEO data:', error);
        alert('Chyba při načítání dat CEO');
    }
}

// Load daily prices from CSV
async function loadDailyPrices() {
    try {
        const response = await fetch('daily_prices_2000_2015.csv');
        const csvText = await response.text();
        const lines = csvText.split('\n');

        // Parse header (tickers)
        const headers = lines[0].split(',').map(h => h.trim());
        const tickers = headers.slice(1); // Skip first column (Date)

        // Initialize dailyPrices structure
        tickers.forEach(ticker => {
            dailyPrices[ticker] = {};
        });

        // Parse data rows
        for (let i = 1; i < lines.length; i++) {
            const line = lines[i].trim();
            if (!line) continue;

            const values = line.split(',');
            const dateStr = values[0];

            // Parse date (format: YYYY-MM-DD HH:MM:SS+TZ or YYYY-MM-DD)
            let date;
            try {
                // Try to parse as Date first, then extract YYYY-MM-DD
                const dateObj = new Date(dateStr);
                if (isNaN(dateObj.getTime())) {
                    // Fallback to simple split if Date parsing fails
                    date = dateStr.split(' ')[0];
                } else {
                    date = dateObj.toISOString().split('T')[0];
                }
            } catch (e) {
                // Fallback to simple split
                date = dateStr.split(' ')[0];
            }

            // Store prices for each ticker
            for (let j = 1; j < values.length; j++) {
                const ticker = tickers[j - 1];
                const price = parseFloat(values[j]);

                if (!isNaN(price) && ticker) {
                    dailyPrices[ticker][date] = price;
                }
            }
        }

        console.log(`✓ Loaded daily prices for ${tickers.length} tickers`);
        if (tickers.length > 0 && dailyPrices[tickers[0]]) {
            console.log(`✓ Date range: ${Object.keys(dailyPrices[tickers[0]]).length} days`);
        }

    } catch (error) {
        console.error('Error loading daily prices:', error);
        alert('Chyba při načítání denních cen akcií');
    }
}

// Get price for a specific date (or closest available date)
function getPriceForDate(ticker, targetDate) {
    if (!dailyPrices[ticker]) {
        return null;
    }

    const dateStr = formatDateForLookup(targetDate);
    const tickerPrices = dailyPrices[ticker];

    // Try exact date first
    if (tickerPrices[dateStr]) {
        return tickerPrices[dateStr];
    }

    // Find closest date within 30 days
    const targetTime = new Date(dateStr).getTime();
    let closestDate = null;
    let minDiff = Infinity;

    Object.keys(tickerPrices).forEach(date => {
        const dateTime = new Date(date).getTime();
        const diff = Math.abs(dateTime - targetTime);

        if (diff < minDiff && diff < 30 * 24 * 60 * 60 * 1000) { // Within 30 days
            minDiff = diff;
            closestDate = date;
        }
    });

    return closestDate ? tickerPrices[closestDate] : null;
}

// Format date as YYYY-MM-DD for lookup
function formatDateForLookup(date) {
    const d = new Date(date);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

// Calculate return for a ticker between two dates
function calculateReturn(ticker, startDate, endDate) {
    const startPrice = getPriceForDate(ticker, startDate);
    const endPrice = getPriceForDate(ticker, endDate);

    if (!startPrice || !endPrice) {
        console.warn(`Missing price data for ${ticker}: start=${startPrice}, end=${endPrice}`);
        return null;
    }
    
    // Validate price values
    if (startPrice <= 0 || endPrice <= 0 || !isFinite(startPrice) || !isFinite(endPrice)) {
        console.error(`Invalid price data for ${ticker}: start=${startPrice}, end=${endPrice}`);
        return null;
    }

    const returnValue = ((endPrice - startPrice) / startPrice) * 100;
    
    // Validate return value
    if (!isFinite(returnValue)) {
        console.error(`Invalid return calculation for ${ticker}: ${returnValue}`);
        return null;
    }
    
    return returnValue;
}

// Display current CEO
function displayCurrentCEO() {
    if (currentIndex >= ceos.length) {
        showResults();
        return;
    }

    const ceo = ceos[currentIndex];

    ceoPhoto.src = ceo.photoPath;
    ceoPhoto.alt = 'CEO Photo';

    currentCeoSpan.textContent = currentIndex + 1;

    // Reset card position
    ceoCard.style.transform = '';
    ceoCard.style.opacity = '1';
    ceoCard.classList.remove('swiped-left', 'swiped-right', 'tilting-left', 'tilting-right');
}

// Setup event listeners
function setupEventListeners() {
    // Button clicks
    btnShort.addEventListener('click', () => makeDecision('short'));
    btnInvest.addEventListener('click', () => makeDecision('invest'));
    btnRestart.addEventListener('click', restartGame);
    btnEvaluate.addEventListener('click', () => {
        if (userDecisions.length > 0) {
            showResults();
        } else {
            alert('Musíte udělat alespoň jedno rozhodnutí před ukončením!');
        }
    });

    // Touch/Mouse events for swipe
    ceoCard.addEventListener('mousedown', handleDragStart);
    ceoCard.addEventListener('touchstart', handleDragStart);

    document.addEventListener('mousemove', handleDragMove);
    document.addEventListener('touchmove', handleDragMove);

    document.addEventListener('mouseup', handleDragEnd);
    document.addEventListener('touchend', handleDragEnd);
}

// Drag handlers
function handleDragStart(e) {
    isDragging = true;
    ceoCard.classList.add('dragging');

    const clientX = e.type === 'touchstart' ? e.touches[0].clientX : e.clientX;
    startX = clientX;
    currentX = clientX;
}

function handleDragMove(e) {
    if (!isDragging) return;

    e.preventDefault();
    const clientX = e.type === 'touchmove' ? e.touches[0].clientX : e.clientX;
    currentX = clientX;

    const deltaX = currentX - startX;
    const rotation = deltaX / 20;

    ceoCard.style.transform = `translateX(${deltaX}px) rotate(${rotation}deg)`;

    // Show indicators
    if (deltaX < -50) {
        ceoCard.classList.add('tilting-left');
        ceoCard.classList.remove('tilting-right');
    } else if (deltaX > 50) {
        ceoCard.classList.add('tilting-right');
        ceoCard.classList.remove('tilting-left');
    } else {
        ceoCard.classList.remove('tilting-left', 'tilting-right');
    }
}

function handleDragEnd(e) {
    if (!isDragging) return;

    isDragging = false;
    ceoCard.classList.remove('dragging');

    const deltaX = currentX - startX;

    if (deltaX < -100) {
        // Swiped left - SHORT
        ceoCard.classList.add('swiped-left');
        setTimeout(() => makeDecision('short'), 300);
    } else if (deltaX > 100) {
        // Swiped right - INVEST
        ceoCard.classList.add('swiped-right');
        setTimeout(() => makeDecision('invest'), 300);
    } else {
        // Reset position
        ceoCard.style.transform = '';
        ceoCard.classList.remove('tilting-left', 'tilting-right');
    }
}

// Make decision
function makeDecision(action) {
    const ceo = ceos[currentIndex];

    // Calculate performance using daily prices
    const startDate = new Date(ceo.startDate);
    const endDate = new Date(ceo.endDate);

    // Clamp to 2000-2015
    const actualStart = startDate < new Date('2000-01-01') ? new Date('2000-01-01') : startDate;
    const actualEnd = endDate > new Date('2015-12-31') ? new Date('2015-12-31') : endDate;

    const performance = calculateReturn(ceo.ticker, actualStart, actualEnd);

    // Handle missing price data
    if (performance === null) {
        console.warn(`No price data for ${ceo.ticker} (${ceo.name}) - skipping this CEO`);
        // Skip this CEO and move to next
        currentIndex++;
        setTimeout(() => {
            displayCurrentCEO();
        }, 300);
        return;
    }

    userDecisions.push({
        ceo,
        action,
        performance,
        startDate: actualStart,
        endDate: actualEnd
    });

    currentIndex++;

    setTimeout(() => {
        displayCurrentCEO();
    }, 300);
}

// Helper function to annualize return
function annualizeReturn(totalReturn, startDate, endDate) {
    const years = (endDate - startDate) / (365.25 * 24 * 60 * 60 * 1000);
    if (years <= 0) return 0;
    // Convert total return to annualized: (1 + total)^(1/years) - 1
    return (Math.pow(1 + totalReturn / 100, 1 / years) - 1) * 100;
}

// Calculate index return for a specific period (equal-weighted)
function calculateIndexReturn(startDate, endDate, excludeTicker = null) {
    const allTickers = Object.keys(dailyPrices);
    let totalReturn = 0;
    let validCount = 0;

    allTickers.forEach(ticker => {
        if (ticker === excludeTicker) return; // Skip the CEO's own company

        const tickerReturn = calculateReturn(ticker, startDate, endDate);
        if (tickerReturn !== null) {
            totalReturn += tickerReturn;
            validCount++;
        }
    });

    if (validCount === 0) {
        console.warn(`No valid tickers for index calculation (period: ${startDate.toISOString().split('T')[0]} to ${endDate.toISOString().split('T')[0]})`);
        return 0;
    }

    const avgReturn = totalReturn / validCount;
    console.log(`Index return calculated from ${validCount}/${allTickers.length} tickers: ${avgReturn.toFixed(2)}%`);
    return avgReturn;
}

// Show results
function showResults() {
    gameScreen.classList.add('hidden');
    resultsScreen.classList.remove('hidden');

    // Check if we have any decisions
    if (userDecisions.length === 0) {
        console.error('No decisions to show results for');
        alert('Chyba: Žádná rozhodnutí k zobrazení');
        return;
    }

    // Calculate user performance and index as average of per-investment annualized returns:
    // - For each investment: perYear = return / durationYears
    // - Final value = average(perYear across all investments)
    let sumUserPerYear = 0;
    let sumIndexPerYear = 0;
    let counted = 0;

    userDecisions.forEach(decision => {
        const ceoPerformance = decision.performance; // total return (%) over the CEO period
        const actualStart = decision.startDate;
        const actualEnd = decision.endDate;

        // Duration in years for this decision
        const durationYears = (actualEnd - actualStart) / (365.25 * 24 * 60 * 60 * 1000);
        if (durationYears <= 0) {
            return;
        }

        // Index return for this CEO's exact period (excluding the CEO's company)
        const ceoIndexReturn = calculateIndexReturn(actualStart, actualEnd, decision.ceo.ticker);

        // User investment return for this decision (not annualized)
        let userInvestmentReturn;
        if (decision.action === 'invest') {
            userInvestmentReturn = ceoPerformance;
        } else {
            userInvestmentReturn = -ceoPerformance + ceoIndexReturn;
        }
        // Convert both to per-annum style by dividing by duration
        sumUserPerYear += (userInvestmentReturn / durationYears);
        sumIndexPerYear += (ceoIndexReturn / durationYears);
        counted += 1;
    });

    const userAvgReturn = counted > 0 ? (sumUserPerYear / counted) : 0;
    const indexAvgReturn = counted > 0 ? (sumIndexPerYear / counted) : 0;

    // Calculate difference
    const difference = userAvgReturn - indexAvgReturn;

    // Display results
    document.getElementById('user-return').textContent = formatPercent(userAvgReturn) + ' p.a.';
    document.getElementById('index-return').textContent = formatPercent(indexAvgReturn) + ' p.a.';
    document.getElementById('difference').textContent = formatPercent(difference);

    // Color difference based on positive/negative
    const diffElement = document.getElementById('difference');
    diffElement.style.color = difference >= 0 ? '#00d084' : '#ff4458';

    // Display decisions
    const decisionsList = document.getElementById('decisions-list');
    decisionsList.innerHTML = '';

    userDecisions.forEach(decision => {
        const item = document.createElement('div');
        item.className = `decision-item ${decision.action}`;

        const ceoPerformance = decision.performance; // CEO's stock performance

        // Calculate index performance for THIS CEO's exact time period
        const actualStart = decision.startDate;
        const actualEnd = decision.endDate;

        const ceoIndexReturn = calculateIndexReturn(actualStart, actualEnd, decision.ceo.ticker);

        // Calculate what user made on this investment
        let userInvestmentReturn;
        if (decision.action === 'invest') {
            // If invested in CEO, return = CEO stock performance
            userInvestmentReturn = ceoPerformance;
        } else {
            // If shorted CEO, return = opposite of CEO + index
            userInvestmentReturn = -ceoPerformance + ceoIndexReturn;
        }

        // Format dates for display
        const startYear = actualStart.getFullYear();
        const endYear = actualEnd.getFullYear();
        const periodText = `${startYear} - ${endYear}`;

        item.innerHTML = `
            <img src="${decision.ceo.photoPath}" alt="${decision.ceo.name}" class="decision-photo">
            <div class="decision-info">
                <div class="name">
                    ${decision.ceo.name}
                    <a href="${decision.ceo.wikipedia}" target="_blank" class="wiki-link" title="Zobrazit na Wikipedii">🔗</a>
                </div>
                <div class="company">${decision.ceo.company}</div>
                <div class="period">${periodText}</div>
                <div class="stats">
                    <div class="stat-row">
                        <span class="stat-label">Výnos CEO:</span>
                        <span class="stat-value ${ceoPerformance >= 0 ? 'positive' : 'negative'}">${formatPercent(ceoPerformance)}</span>
                    </div>
                    <div class="stat-row">
                        <span class="stat-label">Index za dobu:</span>
                        <span class="stat-value ${ceoIndexReturn >= 0 ? 'positive' : 'negative'}">${formatPercent(ceoIndexReturn)}</span>
                    </div>
                    <div class="stat-row">
                        <span class="stat-label">CEO vs Index:</span>
                        <span class="stat-value ${(ceoPerformance - ceoIndexReturn) >= 0 ? 'positive' : 'negative'}">${formatPercent(ceoPerformance - ceoIndexReturn)}</span>
                    </div>
                </div>
            </div>
            <div class="decision-result">
                <div class="action ${decision.action}">
                    ${decision.action === 'invest' ? 'INVEST' : 'SHORT'}
                </div>
                <div class="performance ${userInvestmentReturn >= 0 ? 'positive' : 'negative'}">
                    ${formatPercent(userInvestmentReturn)}
                </div>
            </div>
        `;

        decisionsList.appendChild(item);
    });
}

// Format percentage
function formatPercent(value) {
    const sign = value >= 0 ? '+' : '';
    return `${sign}${value.toFixed(2)}%`;
}

// Restart game
function restartGame() {
    currentIndex = 0;
    userDecisions = [];

    resultsScreen.classList.add('hidden');
    header.classList.add('hidden');
    landingScreen.classList.remove('hidden');
}

// Start the app when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    // DOM is already ready
    init();
}