import {
	puppeteer,
	fs,
	stat,
	path,
	pdfjsLib,
	fetch,
	resourceLimits,
	removeNameAndRevisionDate,
	cleanHazardBlock,
	findHCodes,
} from '../../utils/imports.js';

export function pdfParse(chemicalData, textPath) {
	const text = fs.readFileSync(textPath, 'utf-8');
	const sdsData = { errorCode: [] };
	const searchedCAS = chemicalData.searchQuery;
	let sdsNormalizedDate = null;

	try {
		// Grab revision date
		const revision = text.match(
			/Revision Date[:\s]*([\s\S]*?)(?=Revision Number|Product Name|$)/i,
		);

		if (revision && revision[1]) {
			let rawDate = revision[1].trim();

			// Strictly match only the date (e.g., "14-Nov-2014")
			const dateMatch = rawDate.match(/(\d{2})-(\w{3})-(\d{4})/);

			if (dateMatch) {
				const [, day, month, year] = dateMatch;
				const months = {
					Jan: '01',
					Feb: '02',
					Mar: '03',
					Apr: '04',
					May: '05',
					Jun: '06',
					Jul: '07',
					Aug: '08',
					Sep: '09',
					Oct: '10',
					Nov: '11',
					Dec: '12',
				};

				const formattedDate = `${year}-${months[month]}-${day}`;
				const parsedDate = new Date(formattedDate);

				if (!isNaN(parsedDate.getTime())) {
					sdsData.sdsRevisionDate = dateMatch[0]; // Original format
					sdsData.sdsNormalizedDate = formattedDate; // ISO format
				} else {
					sdsData.sdsRevisionDate = `Invalid Date Format: ${rawDate}`;
					sdsData.errorCode.push(
						'Could not check Revision Date Automatically',
					);
					sdsData.sdsNormalizedDate = null;
				}
			} else {
				sdsData.sdsRevisionDate = `Invalid or missing date: ${rawDate}`;
				sdsData.errorCode.push('Could not find valid Revision Date');
				sdsData.sdsNormalizedDate = null;
			}
		} else {
			sdsData.sdsRevisionDate = 'Revision date not found';
			sdsData.errorCode.push('Error: could not retrieve revision date');
			sdsData.sdsNormalizedDate = null;
		}

		//Grab Product Name
		const productName = text.match(/Product Name[:\s]*([\s\S]*?)(?=Cat)/i); //stops at "cat" for catalog number. If chemical contains "cat" it will break, unlikely.
		if (productName && productName[1]) {
			sdsData.sdsProductName = productName[1].trim();
		} else {
			sdsData.sdsProductName = 'Product name not found';
			sdsData.errorCode.push(
				'Error: could not retrieve product name from SDS',
			);
		}

		//Try two ways at getting a cas Number

		let casNumber;

		casNumber = text.match(/CAS[\s\-]*No\.?[:\s]*([\d\s\-]+)/i);
		if (casNumber && casNumber[1]) {
			sdsData.sdsCASNumber = casNumber[1].trim();
			console.log('First Attempt successful at finding a cas Number');
		}

		//grab CAS Numbers and all components from section 3
		let section3Match = text.match(
			/<<<SECTION_3_START>>>([\s\S]*?)<<<SECTION_4_START>>>/,
		);

		let section3 = section3Match ? section3Match[1] : '';

		const chemicals = [];
		const regex =
			/([A-Za-z][A-Za-z0-9().,\-\/\s]+?)\s+(\d{2,7}-\d{2}-\d)\s+((?:[<>]=?\s*)?\d+(?:\.\d+)?(?:\s*(?:-|–|—)\s*\d+(?:\.\d+)?)?)/g;

		let m;
		while ((m = regex.exec(section3)) !== null) {
			chemicals.push({
				name: m[1]
					.replace(/^\s*\d+\s*/, '')
					.replace(/\s+/g, ' ')
					.trim(),
				casNumber: m[2],
				weightPercent: (m[3] || '').replace(/\s+/g, ' ').trim(),
			});
		}

		if (chemicals.length > 0) {
			sdsData.sdsComponents = chemicals;

			const searchTokens = chemicalData.name
				.toLowerCase()
				.split(/\s+/)
				.filter(Boolean);

			//Find the correct casNumber for what we are searching 2 ways:

			if (!sdsData.casNumber) {
				for (const chemical of chemicals) {
					//1.) if we searched with a casNumber, see if we find it
					if (chemicalData.casNumber) {
						if (chemical.casNumber === chemicalData.casNumber) {
							sdsData.sdsCASNumber = chemical.casNumber;
							break;
						}
					}

					//2.) convert the name into tokens and check for a match on the component name
					const componentTokens = chemical.name
						.toLowerCase()
						.split(/\s+/)
						.filter(Boolean);

					const isMatch = searchTokens.every((token) =>
						componentTokens.includes(token),
					);

					if (isMatch) {
						sdsData.sdsCASNumber = chemical.casNumber;
						console.log(
							'Second Attempt succesful at finding a cas Number',
						);
						break;
					}
				}

				if (!sdsData.sdsCASNumber) {
					sdsData.sdsCASNumber = chemicals[0].casNumber;
					sdsData.errorCode.push(
						'ERROR: found components in SDS, but none matched, returned first avaliable cas Number',
					);
				}
			} else {
				sdsData.sdsCASNumber = 'CAS Number not found in SDS';
				sdsData.errorCode.push(
					'Error: could not retrieve CAS number from SDS',
				);
			}
		}

		//Remove page headers - Fisher has page breaks with name/revision date headers, we want to filter out all of these to not get parsing issues.
		const cleanedText = removeNameAndRevisionDate(
			sdsData.sdsProductName,
			sdsData.sdsRevisionDate,
			text,
		);

		//Grab Synonyms
		const synonyms = cleanedText.match(
			/Synonyms[:\s]*([\s\S]*?)(?=Recommended)/i,
		); //stops at "recommended" which is next section
		if (synonyms && synonyms[1]) {
			sdsData.sdsSynonyms = synonyms[1]
				.split(';')
				.map((s) => s.trim())
				.filter((s) => s.length > 0);
		} else {
			sdsData.sdsSynonyms = 'Synonyms not found';
			sdsData.errorCode.push(
				'Error: could not retrieve synonyms from SDS',
			);
		}

		//Grab Hazard Statements and separate them for csv exporter later
		let unfilteredHazards = cleanedText.match(
			/<<<SECTION_2_START>>>([\s\S]*?)<<<SECTION_3_START>>>/,
		);

		if (unfilteredHazards && unfilteredHazards[1]) {
			let hazardBlock = unfilteredHazards[1];

			const cleanedHazardBlock = cleanHazardBlock(hazardBlock);
			const hazardArray = cleanedHazardBlock.split('\n');

			const uniqueHazards = [];
			const seen = new Set();

			for (const line of hazardArray) {
				const normalized = line
					.trim()
					.toLowerCase()
					.replace(/([a-z]{3,})s\b/, '$1'); // removes trailing plural

				if (!seen.has(normalized)) {
					seen.add(normalized);
					uniqueHazards.push(line); // keep the original version (correct casing, punctuation)
				}
			}

			//attempt to map hazards to actual H Code statements
			const {
				allHazardStatements,
				allPictograms,
				allPictogramCodes,
				signalWord,
			} = findHCodes(uniqueHazards);

			sdsData.sdsHazardStatements = allHazardStatements;
			sdsData.sdsPictograms = allPictograms;
			sdsData.sdsPictogramCodes = allPictogramCodes;
			sdsData.sdsSignalWord = signalWord;
		} else {
			sdsData.sdsHazardStatements = 'Hazard Statements not found';
			sdsData.sdsPictograms = 'Pictograms not found';
			sdsData.sdsPictogramCodes = 'Pictogram codes not found';
			sdsData.sdsSignalWord = 'Signal Word could not be found';

			sdsData.errorCode.push(
				'"Error: could not retrieve Hazard Statements or pictograms from SDS"',
			);
		}

		// //Grab Signal Word
		// const signalWord = cleanedText.match(
		// 	/Signal Word[:\s]*([\s\S]*?)(?=Hazard)/i,
		// );
		// if (signalWord && signalWord[1]) {
		// 	if (signalWord[1].includes('Danger')) {
		// 		sdsData.sdsSignalWord = 'Danger';
		// 	} else if (signalWord[1].includes('Warning')) {
		// 		sdsData.sdsSignalWord = 'Warning';
		// 	} else {
		// 		sdsData.sdsSignalWord = 'Not Found';
		// 	}
		// } else {
		// 	sdsData.sdsSignalWord =
		// 		'Signal word not found - nothing found from PDF';
		// 	sdsData.errorCode.push(
		// 		'Error: could not retrieve Signal Word from SDS, might not exist',
		// 	);
		// }

		//Grab Storage Notes
		let storageMatch = cleanedText.match(
			/<<<SECTION_7_START>>>([\s\S]*?)<<<SECTION_8_START>>>/,
		);
		let storageSection = storageMatch ? storageMatch[1] : '';

		const storageNotes = storageSection.match(
			/[Ss]torage\s*[.:–-]*\s*([\s\S]*)/i,
		);
		if (storageNotes && storageNotes[1]) {
			sdsData.sdsStorageNotes = storageNotes[1].trim();
		} else {
			sdsData.sdsStorageNotes = '';
			sdsData.errorCode.push('Error: No Storage Notes Found from SDS');
		}

		//Grab molecular formula
		const molecularFormulaRegex =
			/Molecular Formula[:\s]*([A-Za-z0-9·\-\+\(\)\.\s]+?)(?=\r?\n|$|Molecular Weight|MolecularWeight|Component|CAS|Section|\d+\s*mg)/;

		const molecularFormula = text.match(molecularFormulaRegex);

		if (molecularFormula && molecularFormula[1]) {
			sdsData.sdsMolecularFormula = molecularFormula[1]
				.trim()
				.replace(/\s+/g, '');
		} else {
			sdsData.sdsMolecularFormula = 'Molecular Formula not found';
			sdsData.errorCode.push(
				'Error: could not retrieve molecular formula from SDS',
			);
		}

		//Grab molecular Weight
		const molecularWeight = text.match(
			/Molecular\s*Weight[:\s]*([0-9.,]+\s*(?:g\/mol)?)/i,
		);
		if (molecularWeight && molecularWeight[1]) {
			sdsData.sdsMolecularWeight = molecularWeight[1].trim();
		} else {
			sdsData.sdsMolecularWeight = 'Molecular Formula not found';
			sdsData.errorCode.push(
				'Error: could not retrieve molecular weight from SDS',
			);
		}

		const classification = generateClassification(chemicalData, sdsData);
		if (classification) {
			sdsData.classification = classification;
		} else {
			sdsData.classification = 'Classification not found';
			sdsData.errorCode.push(
				'Error: could not classify chemical via name/formula',
			);
		}
	} catch (err) {
		console.error('Error parsing SDS data:', err.message);
		console.log('partial SDS info:', sdsData);
		sdsData.errorCode.push(
			`ERROR parsing ALL sds information. ${err.message}`,
		);
	}
	return sdsData;
}

function generateClassification(chemicalData, sdsData) {
	let n = (sdsData.sdsProductName || chemicalData.pubChemProductName || '')
		.toLowerCase()
		.trim(); //name
	let f = (
		sdsData.sdsMolecularFormula !== 'Molecular Formula not found'
			? sdsData.sdsMolecularFormula
			: chemicalData.pubChemMolecularFormula || ''
	)
		.toUpperCase()
		.trim(); //formula
	f = f.replace(/[·\*]\s*\d*H2O/i, ''); //remove hydrate reclassification

	const metals = /(na|k|mg|ca|fe|cu|zn|al|ba|pb|ag|ni|co|mn|cr)/i;

	const classificationRules = [
		{
			test: (n, f) =>
				/^(Na|K|Fe|Cu|Zn|Al|Mg|Ca|Ag|Au|Pb|Ni|Co|Mn|Cr)$/i.test(f),
			result: 'Metal (elemental)',
		},
		{
			test: (n, f) => metals.test(f),
			result: 'Metal-containing compound',
		},
		{
			test: (n, f) => n.includes('acid') || f.startsWith('H'),
			result: 'Inorganic acid',
		},
		{
			test: (n, f) => n.includes('hydroxide') || f.endsWith('OH'),
			result: 'Base',
		},
		{
			test: (n, f) => /acetone|ethanol|hexane|methanol|toluene/i.test(n),
			result: 'Solvent',
		},
		{
			test: (n, f) =>
				f.includes('C') && f.includes('H') && n.includes('acid'),
			result: 'Organic acid',
		},
		{
			test: (n, f) =>
				f.includes('C') && f.includes('H') && !metals.test(f),
			result: 'Organic compound',
		},
		{
			test: (n, f) => n.includes('peroxide') || f.includes('O-O'),
			result: 'Oxidizer',
		},
		{
			test: (n, f) =>
				/(nitrate|sulfate|chloride|carbonate|phosphate|bromide|iodide|fluoride|acetate|permanganate|chromate)/i.test(
					n,
				) ||
				/(NO3|SO4|CL|BR|I|F|CO3|PO4|MNO4|CRO4|CH3COO|C2H3O2)/i.test(f),
			result: 'Inorganic salt',
		},
		{
			test: (n, f) => !f.includes('C'),
			result: 'Inorganic (other)',
		},
	];

	//check each rule
	for (const rule of classificationRules) {
		if (rule.test(n, f)) {
			return rule.result;
		}
	}
	return 'Unknown';
}
