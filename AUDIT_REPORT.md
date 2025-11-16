# Audit zpráva - Fyziognomic Invest aplikace

**Datum auditu:** 2025-01-27  
**Verze aplikace:** Aktuální stav

---

## 📋 Přehled aplikace

Aplikace umožňuje uživatelům investovat nebo shortovat akcie na základě vzhledu CEO. Porovnává výkonnost uživatelských rozhodnutí s indexem.

---

## 🔴 Kritické problémy

### 1. **Chybějící DOM elementy v HTML**
**Problém:** `app.js` odkazuje na DOM elementy, které neexistují v `index.html`:
- `ceo-name` (řádek 10)
- `company-name` (řádek 11)  
- `ceo-period` (řádek 12)

**Dopad:** Aplikace bude házet `TypeError: Cannot read property 'textContent' of null` při pokusu o zobrazení těchto elementů.

**Řešení:** Buď:
- Odstranit tyto reference z `app.js` (pokud se nepoužívají)
- Nebo přidat tyto elementy do HTML (pokud mají být zobrazeny)

**Kód:**
```javascript
// app.js řádky 10-12
const ceoName = document.getElementById('ceo-name');        // ❌ Neexistuje
const companyName = document.getElementById('company-name'); // ❌ Neexistuje
const ceoPeriod = document.getElementById('ceo-period');     // ❌ Neexistuje
```

---

### 2. **Nesprávné parsování CSV**
**Problém:** CSV parser používá jednoduchý `split(',')`, který selže na hodnotách obsahujících čárky nebo speciální znaky.

**Příklad:** `"Procter & Gamble"` v CSV může způsobit problémy, pokud je hodnota v uvozovkách nebo obsahuje čárky.

**Dopad:** Nesprávné parsování dat CEO, chybějící nebo rozdělené hodnoty.

**Řešení:** Použít správný CSV parser, např.:
```javascript
// Místo:
line.split(',').map(item => item.trim())

// Použít:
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
```

Nebo použít knihovnu jako `PapaParse` nebo `csv-parse`.

---

### 3. **Nesoulad mezi daty a fotografiemi**
**Problém:** 
- CSV obsahuje **73 CEO** (74 řádků - 1 header)
- Složka `ceo_photos/` obsahuje pouze **18 fotografií** (01.png - 18.png)
- Kód předpokládá, že foto číslo odpovídá řádku v CSV (`index + 1`)

**Dopad:** 
- Většina CEO nebude mít fotografie
- `filterCEOsWithPhotos()` vyfiltruje většinu CEO
- Aplikace bude fungovat pouze s ~18 CEO místo 73

**Řešení:**
- Zkontrolovat, které CEO skutečně mají fotografie
- Upravit mapování mezi CSV a fotografiemi (možná použít jiný systém pojmenování)
- Nebo doplnit chybějící fotografie

---

### 4. **Logická chyba v kalkulaci SHORT pozice**
**Problém:** Výpočet výnosu při SHORT pozici je matematicky nesprávný.

**Současný kód (řádek 408-409):**
```javascript
// SHORT CEO = opposite of CEO return + index return
userTotalAnnualizedReturn += (-annualizedCeoReturn + annualizedIndexReturn);
```

**Problém:** Při shortování by měl být výnos:
- Pokud akcie klesne o 10%, short pozice vydělá +10%
- Pokud akcie stoupne o 10%, short pozice ztratí -10%
- **ALE:** Proč se přidává index return? To nedává smysl pro short pozici.

**Správná logika:**
```javascript
// SHORT = zisk/ztráta z opačného pohybu akcie
userTotalAnnualizedReturn += -annualizedCeoReturn;
```

Index return by se měl počítat pouze pro srovnání, ne přidávat k short výnosu.

**Alternativa (pokud je záměr jiný):**
Pokud je záměr "short CEO a investovat do indexu", pak:
```javascript
userTotalAnnualizedReturn += (-annualizedCeoReturn + annualizedIndexReturn);
```
Ale pak by to mělo být jasně zdokumentováno.

---

## ⚠️ Střední priority

### 5. **Chybějící validace dat**
**Problém:** Aplikace nekontroluje:
- Zda existují ceny pro všechny tickery
- Zda jsou datumy v platném formátu
- Zda jsou ceny v rozsahu 2000-2015

**Dopad:** Aplikace může spadnout nebo zobrazit nesprávné výsledky.

**Řešení:**
```javascript
function calculateReturn(ticker, startDate, endDate) {
    const startPrice = getPriceForDate(ticker, startDate);
    const endPrice = getPriceForDate(ticker, endDate);

    if (!startPrice || !endPrice) {
        console.warn(`Missing price data for ${ticker}`);
        return null; // nebo 0, nebo vyhodit chybu
    }
    
    // Validace dat
    if (startPrice <= 0 || endPrice <= 0) {
        console.error(`Invalid price data for ${ticker}`);
        return null;
    }

    return ((endPrice - startPrice) / startPrice) * 100;
}
```

---

### 6. **Nekonzistentní ošetření chybějících dat**
**Problém:** 
- `getPriceForDate()` vrací `null` při chybějících datech
- `calculateReturn()` vrací `null` při chybějících cenách
- Ale v `calculateIndexReturn()` se `null` ignoruje, což může vést k nesprávným průměrům

**Dopad:** Index return může být vypočítán z menšího počtu tickerů, než je očekáváno.

**Řešení:** Logovat, kolik tickerů bylo použito pro výpočet indexu.

---

### 7. **Problém s časovými zónami v datech**
**Problém:** CSV s denními cenami obsahuje datumy s časovými zónami:
```
2000-01-03 00:00:00-05:00
```

Ale kód parsuje pouze část před mezerou:
```javascript
const date = dateStr.split(' ')[0]; // Get just YYYY-MM-DD part
```

**Dopad:** Může fungovat, ale není to robustní řešení.

**Řešení:** Použít správný parser datumů:
```javascript
const date = new Date(dateStr).toISOString().split('T')[0];
```

---

### 8. **Chybějící error handling při načítání dat**
**Problém:** `filterCEOsWithPhotos()` používá `fetch()` s `HEAD` requestem, ale:
- Nekontroluje HTTP status kódy (pouze `response.ok`)
- Nekontroluje CORS problémy
- Nekontroluje síťové chyby

**Dopad:** Aplikace může selhat tiše nebo zobrazit nesprávné chybové hlášky.

---

### 9. **Nekonzistentní zobrazení výsledků**
**Problém:** 
- V `showResults()` se zobrazují annualizované výnosy (p.a.)
- Ale v detailním seznamu rozhodnutí se zobrazují celkové výnosy (ne annualizované)

**Dopad:** Uživatel může být zmatený, proč se čísla neshodují.

**Řešení:** Buď zobrazit oba (celkový i annualizovaný), nebo použít konzistentní formát.

---

## 💡 Nízké priority / Vylepšení

### 10. **Performance optimalizace**
- `filterCEOsWithPhotos()` dělá synchronní HTTP requesty v cyklu - pomalé
- Mělo by se použít `Promise.all()` pro paralelní načítání

**Řešení:**
```javascript
async function filterCEOsWithPhotos() {
    const checkPhotoPromises = ceos.map(async (ceo) => {
        try {
            const response = await fetch(ceo.photoPath, { method: 'HEAD' });
            return response.ok ? ceo : null;
        } catch (error) {
            return null;
        }
    });
    
    const results = await Promise.all(checkPhotoPromises);
    ceos = results.filter(ceo => ceo !== null);
    totalCeosSpan.textContent = ceos.length;
}
```

---

### 11. **Chybějící loading indikátor pro fotografie**
**Problém:** Při načítání fotografií není indikátor načítání.

**Dopad:** Uživatel neví, zda se fotografie načítá nebo je chyba.

---

### 12. **Chybějící validace vstupních dat**
**Problém:** CSV data nejsou validována:
- Zda jsou datumy v správném formátu
- Zda jsou tickery platné
- Zda jsou URL platné

---

### 13. **Hardcoded hodnoty**
**Problém:** 
- Rozsah dat je hardcoded: `2000-01-01` až `2015-12-31`
- Počet CEO je hardcoded v HTML: `75` (ale skutečnost je jiná)

**Dopad:** Těžko se mění konfigurace.

**Řešení:** Přesunout do konfiguračního objektu.

---

### 14. **Chybějící dokumentace**
**Problém:** 
- Žádný README
- Žádné komentáře k složitým výpočtům
- Nejasná logika short pozice

---

### 15. **Bezpečnost**
**Problém:** 
- Žádná validace URL v CSV (možná XSS při kliknutí na Wikipedia link)
- Žádná sanitizace vstupních dat

**Řešení:** Validovat a sanitizovat URL před zobrazením.

---

## 📊 Kontrola dat

### Statistiky:
- **CEO v CSV:** 73 (74 řádků - 1 header)
- **Fotografie:** 18 souborů (01.png - 18.png)
- **Tickerů v CEO data:** 47 unikátních
- **Tickerů v daily prices:** 40 (z hlavičky CSV)

### Potenciální problémy:
1. **Nesoulad tickerů:** Některé tickery z CEO data nemusí být v daily prices CSV
2. **Chybějící fotografie:** 55 CEO nemá fotografie (75% dat)

### Chybějící tickery v daily prices CSV:
Následující tickery jsou v CEO data, ale **CHYBÍ** v daily prices CSV:
- **AMR** (American Airlines) - 1 CEO
- **AVP** (Avon Products) - 2 CEO
- **CBS** (CBS Corporation) - 1 CEO
- **CHK** (Chesapeake Energy) - 1 CEO
- **DELL** (Dell) - 2 CEO
- **FRX** (Forest Laboratories) - 1 CEO
- **YHOO** (Yahoo) - 3 CEO

**Celkem:** 11 CEO nemá dostupná cenová data v daily prices CSV.

**Dopad:** Pro tyto CEO bude `calculateReturn()` vracet `null`, což způsobí:
- `performance` bude `null` v `userDecisions`
- Výpočet výsledků může selhat nebo zobrazit `NaN`
- Index return pro tyto období bude vypočítán bez těchto tickerů

---

## ✅ Doporučení prioritně

### Okamžité opravy (kritické):
1. ✅ Opravit chybějící DOM elementy nebo odstranit reference
2. ✅ Opravit CSV parsing (použít správný parser)
3. ✅ Opravit logiku short pozice
4. ✅ Zkontrolovat a opravit mapování fotografií

### Krátkodobé (1-2 týdny):
5. ✅ Přidat error handling a validaci dat
6. ✅ Opravit annualizaci výnosů (konzistence)
7. ✅ Optimalizovat načítání fotografií
8. ✅ Přidat loading indikátory

### Dlouhodobé (měsíc+):
9. ✅ Přidat dokumentaci
10. ✅ Refaktorovat hardcoded hodnoty
11. ✅ Přidat unit testy
12. ✅ Zlepšit UX (loading states, error messages)

---

## 🔍 Testování doporučení

Před nasazením doporučuji otestovat:
1. Načtení všech CEO s fotografiemi
2. Výpočet výnosů pro různé scénáře (invest, short)
3. Zobrazení výsledků s různými daty
4. Edge cases (chybějící data, neplatné datumy)

---

## 📝 Závěr

Aplikace má solidní základ, ale obsahuje několik kritických chyb, které brání správnému fungování. Hlavní problémy jsou:
1. Chybějící DOM elementy
2. Nesprávné parsování CSV
3. Nesoulad mezi daty a fotografiemi
4. Logická chyba v kalkulaci short pozice

Po opravě těchto problémů by aplikace měla fungovat správně.

---

**Audit provedl:** AI Assistant  
**Kontakt pro dotazy:** Vytvořte issue v projektu

