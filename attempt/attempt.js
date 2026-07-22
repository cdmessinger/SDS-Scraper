import { importExcel } from './importExcel.js';
import {
	puppeteer,
	fetch,
	fs,
	fsp,
	stat,
	path,
	resourceLimits,
	pdfjsLib,
	text,
	exec,
	fileURLToPath,
	readFile,
	readFileSync,
	//
	fetchFromPubChem,
	parsePubChemData,
	scrapeFisherSDS,
	sleep,
	pdfParse,
	buildChemicalData,
	formatChemicalData,
	chemicalLookup,
	cleanUpText,
	splitBySections,
	removeNameAndRevisionDate,
	cleanHazardBlock,
	findHCodes,
	openBrowser,
	closeBrowser,
	casSearch,
	generateConfidenceScore,
} from '../src/utils/imports.js';
import { build } from 'pdfjs-dist';

const filePath = './attempt/NJG_Inventory.xlsx';
const _filename = fileURLToPath(import.meta.url);
const _dirname = path.dirname(_filename);
const fromHere = (...p) => path.resolve(_dirname, ...p);

async function attemptSDSScrape(importData) {
	//import data
	const chemicalList = await importExcel(importData);

	console.log('IMPORT LIST:', chemicalList);

	const allRecords = [];

	const { browser, page, cookieString } = await openBrowser();

	for (let i = 0; i < chemicalList.length; i++) {
		const currItem = chemicalList[i];
		console.log(chemicalList[i]);

		let chemicalData = buildChemicalData({}, currItem);
		const name = chemicalData.name;
		const casNumber = chemicalData.casNumber;
		const errorStatements = [];

		const sdsData = await lookupSDS(currItem, page, cookieString);
		console.log('SDS DATA:', sdsData);

		chemicalData = buildChemicalData(chemicalData, sdsData);

		if (sdsData?.errorCode?.length) {
			for (const error of sdsData.errorCode) {
				errorStatements.push(error);
			}
		}

		chemicalData = formatChemicalData(chemicalData);
		chemicalData.errorStatements = errorStatements;

		allRecords.push(chemicalData);
		await sleep();
	}
	console.log('ALL RECORDS:', allRecords);

	//run sds Lookup on each link

	//run sds Scrape on every sds

	//export the data to excel
	// exportToExcel(fullData, 'chemical_database.xlsx', dataSummary)
}

attemptSDSScrape(filePath);

async function lookupSDS(chemicalData, page, cookieString) {
	const link = chemicalData.sdsLink;
	let textPath = await pdfExtract(link, cookieString);

	if (textPath) {
		let sdsData = pdfParse(chemicalData, textPath);
		return sdsData;
	}

	return null;
}

async function pdfExtract(currLink, cookieString) {
	try {
		console.log('Trying to get a pdf for current SDS:');
		console.log('currLink:', currLink);

		const headers = {
			'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
			Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
			Referer: 'https://www.google.com/',
			'Accept-Language': 'en-US,en;q=0.9',
			Cookie: cookieString || '',
		};

		const saveDir = fromHere('../data/temp_pdf');
		if (!fs.existsSync(saveDir)) fs.mkdirSync(saveDir, { recursive: true });

		const stamp = Date.now();
		const pdfPath = path.join(saveDir, `temp-${stamp}.pdf`);
		const textPath = path.join(saveDir, `temp-${stamp}.txt`);

		console.log('saveDir:', saveDir);
		console.log('pdfPath:', pdfPath);

		const res = await fetch(currLink, { headers });
		console.log('status:', res.status);
		console.log('content-type:', res.headers.get('content-type'));

		if (!res.ok) throw new Error(`Failed to fetch ${res.status}`);

		const arrayBuffer = await res.arrayBuffer();
		const buffer = Buffer.from(arrayBuffer);

		fs.writeFileSync(pdfPath, buffer);
		console.log('PDF saved.');

		const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buffer) })
			.promise;

		let rawText = '';
		for (let i = 1; i <= pdf.numPages; i++) {
			const currPage = await pdf.getPage(i);
			const content = await currPage.getTextContent();
			rawText += content.items.map((item) => item.str).join(' ') + '\n';
		}

		let cleanText = cleanUpText(rawText);
		cleanText = splitBySections(cleanText);

		fs.writeFileSync(textPath, cleanText, 'utf-8');
		console.log('TXT saved.');

		return textPath;
	} catch (err) {
		console.error('Error in pdfExtract:', err);
		return null;
	}
}
