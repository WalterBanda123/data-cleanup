import fs from 'fs';
import path from 'path';
import { parse } from 'csv-parse/sync';
import OpenAI from 'openai';
import { json2csv } from 'json-2-csv';
import dotenv from 'dotenv';

dotenv.config();

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
});

interface CleanedRecord {
    Name: string;
    Category: string;
    Phone: string;
    WhatsApp: string;
    Email: string;
    Website: string;
    City: string;
    Area: string;
    Address: string;
    Country: string;
    Description: string;
    Specialties: string;
    'Service Area': string;
    'Years in Business': number | null;
    'Business Hours': string;
    Rating: number | null;
    'Review Count': number | null;
    Verified: string;
    Contacted: string;
    'Contacted At': string;
    'Created At': string;
}

async function processCSVFile(filePath: string): Promise<CleanedRecord[]> {
    const fileContent = fs.readFileSync(filePath, 'utf-8');
    const records = parse(fileContent, { columns: true, skip_empty_lines: true });
    const fileName = path.basename(filePath, '.csv');

    console.log(`\n📂 Processing "${fileName}" (${records.length} records)...`);
    const cleanedRecords: CleanedRecord[] = [];

    for (let i = 0; i < records.length; i++) {
        const record = records[i];
        const prompt = `
You are a data extraction expert. Extract clean, structured data from this messy web-scraped row.

Raw Data: ${JSON.stringify(record)}

Return ONLY a JSON object with these exact keys (case-sensitive):
- Name: Company/business name (string)
- Category: Business type/category without the leading dot (string)
- Phone: Phone number in format "+263771234567" or similar (string, empty if not found)
- WhatsApp: WhatsApp number, usually same as phone (string, empty if not found)
- Email: Email address if available (string, empty if not found)
- Website: Website URL if available (string, empty if not found)
- City: City name like "Harare", "Bulawayo" etc. (string)
- Area: Area/suburb name within the city (string, empty if not found)
- Address: Full street address (string, empty if not found)
- Country: "Zimbabwe" (string)
- Description: Business description or services offered (string, empty if not found)
- Specialties: Specific specialties or services (string, empty if not found)
- "Service Area": Geographic service coverage (string, empty if not found)
- "Years in Business": Just the number of years (number or null if not found)
- "Business Hours": Business hours like "Open 24 hours", "8am-5pm", etc. (string, empty if not found)
- Rating: Star rating as a number (number or null if not found)
- "Review Count": Number of reviews as a number (number or null if not found)
- Verified: "Yes" or "No" (string, default "No")
- Contacted: "Yes" or "No" (string, default "No")
- "Contacted At": ISO date string when contacted (string, empty)
- "Created At": Current ISO date string (string)
`;

        try {
            const completion = await openai.chat.completions.create({
                model: "gpt-4o-mini",
                messages: [{ role: "user", content: prompt }],
                response_format: { type: "json_object" },
            });

            const cleanJson = JSON.parse(completion.choices[0].message.content || '{}') as CleanedRecord;

            // Ensure all required fields are present with defaults
            const completeRecord: CleanedRecord = {
                Name: cleanJson.Name || '',
                Category: cleanJson.Category || '',
                Phone: cleanJson.Phone || '',
                WhatsApp: cleanJson.WhatsApp || cleanJson.Phone || '',
                Email: cleanJson.Email || '',
                Website: cleanJson.Website || '',
                City: cleanJson.City || '',
                Area: cleanJson.Area || '',
                Address: cleanJson.Address || '',
                Country: cleanJson.Country || 'Zimbabwe',
                Description: cleanJson.Description || '',
                Specialties: cleanJson.Specialties || '',
                'Service Area': cleanJson['Service Area'] || '',
                'Years in Business': cleanJson['Years in Business'] || null,
                'Business Hours': cleanJson['Business Hours'] || '',
                Rating: cleanJson.Rating || null,
                'Review Count': cleanJson['Review Count'] || null,
                Verified: cleanJson.Verified || 'No',
                Contacted: cleanJson.Contacted || 'No',
                'Contacted At': cleanJson['Contacted At'] || '',
                'Created At': new Date().toISOString()
            };

            cleanedRecords.push(completeRecord);
            console.log(`  ✅ ${i + 1}/${records.length}: ${completeRecord.Name}`);
        } catch (error) {
            console.error(`  ❌ Error on row ${i + 1}:`, error);
        }
    }

    return cleanedRecords;
}

async function main() {
    const mockDir = './mock';
    const outputDir = './output';

    // Create output directory if it doesn't exist
    if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
    }

    const csvFiles = fs.readdirSync(mockDir).filter(f => f.endsWith('.csv'));
    console.log(`Found ${csvFiles.length} CSV files to process\n`);

    const allRecords: CleanedRecord[] = [];

    for (const file of csvFiles) {
        const filePath = path.join(mockDir, file);
        const cleaned = await processCSVFile(filePath);
        allRecords.push(...cleaned);

        // Save individual JSON file for each category
        const baseName = path.basename(file, '.csv');
        const jsonPath = path.join(outputDir, `${baseName}.json`);
        fs.writeFileSync(jsonPath, JSON.stringify(cleaned, null, 2));
        console.log(`  💾 Saved: ${jsonPath}`);
    }

    // Save combined outputs
    const combinedJsonPath = path.join(outputDir, 'all_records.json');
    fs.writeFileSync(combinedJsonPath, JSON.stringify(allRecords, null, 2));
    console.log(`\n📦 Combined JSON: ${combinedJsonPath}`);

    // Save as CSV for Excel
    const csvOutput = json2csv(allRecords);
    const combinedCsvPath = path.join(outputDir, 'all_records.csv');
    fs.writeFileSync(combinedCsvPath, csvOutput);
    console.log(`📊 Combined CSV (for Excel): ${combinedCsvPath}`);

    console.log(`\n✨ Done! Processed ${allRecords.length} total records.`);
}

main();
