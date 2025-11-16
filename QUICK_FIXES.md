# Rychlé opravy - Fyziognomic Invest

## 🔧 Okamžité opravy (5-10 minut)

### 1. Odstranit neexistující DOM reference

**Soubor:** `app.js`  
**Řádky:** 10-12

```javascript
// ODSTRANIT tyto řádky (nebo přidat elementy do HTML):
const ceoName = document.getElementById('ceo-name');
const companyName = document.getElementById('company-name');
const ceoPeriod = document.getElementById('ceo-period');
```

Tyto proměnné se nikde nepoužívají, takže je bezpečné je odstranit.

---

### 2. Opravit logiku SHORT pozice

**Soubor:** `app.js`  
**Řádek:** 408-409

**Současný kód:**
```javascript
} else {
    // SHORT CEO = opposite of CEO return + index return
    userTotalAnnualizedReturn += (-annualizedCeoReturn + annualizedIndexReturn);
}
```

**Opravený kód:**
```javascript
} else {
    // SHORT = zisk z opačného pohybu akcie
    userTotalAnnualizedReturn += -annualizedCeoReturn;
}
```

**Poznámka:** Pokud je záměr "short CEO a investovat do indexu současně", pak současný kód je správný, ale měl by být lépe zdokumentován.

---

### 3. Přidat error handling pro chybějící data

**Soubor:** `app.js`  
**Funkce:** `makeDecision()` (řádek 328)

**Přidat po řádku 339:**
```javascript
if (performance === null) {
    console.warn(`No price data for ${ceo.ticker} (${ceo.name})`);
    // Možnosti:
    // 1. Přeskočit tohoto CEO
    // 2. Zobrazit varování uživateli
    // 3. Použít výchozí hodnotu (0%)
    alert(`Varování: Pro ${ceo.name} (${ceo.company}) nejsou dostupná cenová data.`);
    return; // Přeskočit
}
```

---

## 🛠️ Střední opravy (30-60 minut)

### 4. Opravit CSV parsing

**Soubor:** `app.js`  
**Funkce:** `loadCEOData()` (řádek 90)

**Nahradit řádky 99-100:**

**Současný kód:**
```javascript
const [name, company, ticker, startDate, endDate, sector, wikipedia, photoNotes] =
    line.split(',').map(item => item.trim());
```

**Opravený kód (použít knihovnu nebo vlastní parser):**

**Možnost A:** Použít knihovnu PapaParse (doporučeno)
```html
<!-- Přidat do index.html před </head> -->
<script src="https://cdn.jsdelivr.net/npm/papaparse@5.4.1/papaparse.min.js"></script>
```

```javascript
async function loadCEOData() {
    try {
        const response = await fetch('ceos_data.csv');
        const csvText = await response.text();
        
        const parsed = Papa.parse(csvText, {
            header: true,
            skipEmptyLines: true,
            transformHeader: (header) => header.trim()
        });
        
        ceos = parsed.data.map((row, index) => {
            const photoNumber = String(index + 1).padStart(2, '0');
            return {
                name: row['CEO Name'],
                company: row['Company'],
                ticker: row['Ticker'],
                startDate: row['Start Date'],
                endDate: row['End Date'],
                sector: row['Sector'],
                wikipedia: row['Wikipedia Link'],
                photoNotes: row['Photo Notes'],
                photoPath: `ceo_photos/${photoNumber}.png`
            };
        });
        
        totalCeosSpan.textContent = ceos.length;
    } catch (error) {
        console.error('Error loading CEO data:', error);
        alert('Chyba při načítání dat CEO');
    }
}
```

**Možnost B:** Vlastní jednoduchý parser (pokud nechcete přidávat knihovnu)
```javascript
function parseCSVLine(line) {
    const result = [];
    let current = '';
    let inQuotes = false;
    
    for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
            inQuotes = !inQuotes;
        } else if (char === ',' && !inQuotes) {
            result.push(current.trim());
            current = '';
        } else {
            current += char;
        }
    }
    result.push(current.trim());
    return result;
}

// Pak použít:
const fields = parseCSVLine(line);
const [name, company, ticker, startDate, endDate, sector, wikipedia, photoNotes] = fields;
```

---

### 5. Optimalizovat načítání fotografií

**Soubor:** `app.js`  
**Funkce:** `filterCEOsWithPhotos()` (řádek 70)

**Nahradit celou funkci:**

```javascript
async function filterCEOsWithPhotos() {
    // Paralelní kontrola všech fotografií
    const checkPhotoPromises = ceos.map(async (ceo) => {
        try {
            const response = await fetch(ceo.photoPath, { method: 'HEAD' });
            return response.ok ? ceo : null;
        } catch (error) {
            console.log(`Skipping ${ceo.name} - no photo found: ${error.message}`);
            return null;
        }
    });
    
    const results = await Promise.all(checkPhotoPromises);
    ceos = results.filter(ceo => ceo !== null);
    totalCeosSpan.textContent = ceos.length;
    
    console.log(`✓ Filtered to ${ceos.length} CEOs with photos`);
}
```

---

### 6. Přidat validaci při výpočtu výnosů

**Soubor:** `app.js`  
**Funkce:** `calculateReturn()` (řádek 213)

**Přidat validaci:**

```javascript
function calculateReturn(ticker, startDate, endDate) {
    const startPrice = getPriceForDate(ticker, startDate);
    const endPrice = getPriceForDate(ticker, endDate);

    if (!startPrice || !endPrice) {
        console.warn(`Missing price data for ${ticker}: start=${startPrice}, end=${endPrice}`);
        return null;
    }
    
    // Validace hodnot
    if (startPrice <= 0 || endPrice <= 0 || !isFinite(startPrice) || !isFinite(endPrice)) {
        console.error(`Invalid price data for ${ticker}: start=${startPrice}, end=${endPrice}`);
        return null;
    }

    const returnValue = ((endPrice - startPrice) / startPrice) * 100;
    
    // Validace výsledku
    if (!isFinite(returnValue)) {
        console.error(`Invalid return calculation for ${ticker}: ${returnValue}`);
        return null;
    }
    
    return returnValue;
}
```

---

## 📝 Poznámky k datům

### Chybějící tickery
Pro následující tickery nejsou data v `daily_prices_2000_2015.csv`:
- AMR, AVP, CBS, CHK, DELL, FRX, YHOO

**Možnosti:**
1. Přeskočit tyto CEO při filtrování
2. Stáhnout chybějící data pomocí `fetch_daily_prices.py`
3. Zobrazit varování uživateli

### Chybějící fotografie
Pouze 18 z 73 CEO má fotografie. Zvažte:
1. Doplnit chybějící fotografie
2. Nebo upravit mapování (možná fotografie neodpovídají pořadí v CSV)

---

## ✅ Checklist před nasazením

- [ ] Odstranit neexistující DOM reference
- [ ] Opravit logiku SHORT pozice (nebo zdokumentovat)
- [ ] Přidat error handling pro chybějící data
- [ ] Opravit CSV parsing
- [ ] Optimalizovat načítání fotografií
- [ ] Přidat validaci výnosů
- [ ] Otestovat s různými daty
- [ ] Zkontrolovat konzoli pro chyby

---

**Doporučení:** Začněte s rychlými opravami (1-3), pak pokračujte se středními (4-6).

