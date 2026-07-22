import {
	puppeteer,
	fs,
	path,
	fileURLToPath,
	pdfjsLib,
	pdfParse,
	fetch,
	text,
	sleep,
	cleanUpText,
	splitBySections,
	generateConfidenceScore,
} from '../../utils/imports.js';

const _filename = fileURLToPath(import.meta.url);
const _dirname = path.dirname(_filename);
const fromHere = (...p) => path.resolve(_dirname, ...p);

export async function scrapeFisherSDS(chemicalData, page, cookieString) {
	const name = chemicalData.name;
	const casNumber = chemicalData.casNumber;
	const linkSet = new Set();

	//search name
	const nameSearchLinks =
		(await searchFisher(name, page, cookieString)) || [];
	const casSearchLinks =
		(await searchFisher(casNumber, page, cookieString)) || [];

	const maxLength = Math.max(nameSearchLinks.length, casSearchLinks.length);

	for (let i = 0; i < maxLength; i++) {
		if (nameSearchLinks[i]) {
			linkSet.add(nameSearchLinks[i]);
		}

		if (casSearchLinks[i]) {
			linkSet.add(casSearchLinks[i]);
		}
	}

	const allLinks = [...linkSet];

	if (allLinks.length) {
		//search for an SDS sheet via cas number
		const bestSDS = await findBestSDS(
			allLinks,
			chemicalData,
			page,
			cookieString,
		);
		return bestSDS;
	}
}

async function pdfExtract(currLink, cookieString) {
	try {
		console.log(`Trying to get a pdf for current SDS:`);

		const headers = {
			'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
			Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
			Referer: 'https://www.fishersci.com/',
			'Accept-Language': 'en-US,en;q=0.9',
			Cookie: cookieString || '', // pass in fresh cookies if needed
		};

		//save a path to file
		const saveDir = fromHere('../../../data/temp_pdf');
		if (!fs.existsSync(saveDir)) fs.mkdirSync(saveDir, { recursive: true });

		const pdfPath = path.join(saveDir, 'temp.pdf');
		const textPath = path.join(saveDir, 'temp.txt');

		const res = await fetch(currLink, { headers });
		if (!res.ok) throw new Error(`Failed to fetch ${res.status}`);
		const buffer = await res.buffer();

		fs.writeFileSync(pdfPath, buffer);

		console.log('Parsing SDS PDF...');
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

		return textPath;
	} catch (err) {
		console.error('Error:', err.message);
		return;
	}
}

async function searchFisher(searchTerm, page, cookieString) {
	if (!searchTerm) return [];

	const searchUrl = `https://www.fishersci.com/us/en/catalog/search/sds?selectLang=EN&store=&msdsKeyword=${encodeURIComponent(
		searchTerm,
	)}`;

	console.log('Searching:', searchUrl);

	for (let attempt = 1; attempt <= 3; attempt++) {
		try {
			await page.goto(searchUrl, {
				waitUntil: 'networkidle2',
				timeout: 45000,
			});

			await page.waitForSelector('a', { timeout: 10000 }).catch(() => {});

			const sdsLinks = await page.evaluate(() => {
				return Array.from(document.querySelectorAll('a'))
					.map((a) => a.href)
					.filter(
						(href) =>
							href && href.toLowerCase().includes('partnumber'),
					)
					.slice(0, 3);
			});

			if (!sdsLinks.length) {
				console.log('No SDS links found');
				return [];
			}

			return sdsLinks;
		} catch (err) {
			console.error(
				`Fisher search failed attempt ${attempt}:`,
				err.message,
			);

			if (
				err.message.includes('detached Frame') ||
				err.message.includes('Execution context was destroyed') ||
				err.message.includes('Cannot find context')
			) {
				await sleep();
				continue;
			}

			return [];
		}
	}

	return [];
}

async function findBestSDS(sdsLinks, chemicalData, page, cookieString) {
	console.log('RUNNING BEST SDS SCRIPT');
	console.log(sdsLinks);
	//search, parse, and validate our sds links
	let bestSDS = {};
	for (const link of sdsLinks) {
		let textPath = await pdfExtract(link, cookieString);

		if (textPath) {
			let sdsData = pdfParse(chemicalData, textPath);

			//compare data and get a confidence score
			sdsData = generateConfidenceScore(chemicalData, sdsData);

			//if confidence score is higher than previous score, update it
			if (
				!bestSDS.confidenceScore ||
				(sdsData.confidenceScore &&
					sdsData.confidenceScore > bestSDS.confidenceScore)
			) {
				console.log('New Best SDS found');
				bestSDS = sdsData;
				bestSDS.sdsLink = link;
			}

			//if confidence score is over 70, it passes, else we check the next sds
			if (bestSDS.confidenceScore >= 70) {
				console.log('SDS sheet passes validation --> returning');
				return bestSDS;
			} else {
				console.log('==============================');
				console.log('Checking next SDS for better confidence score');
				console.log('==============================');

				//sleep to avoid IP bans/rate limiting
				await sleep();
			}
		}
	}
	return bestSDS;
}
