import { readFile, readFileSync, fs, path, fileURLToPath } from './imports.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const fromHere = (...parts) => path.resolve(__dirname, ...parts);

const hCodeText = fs.readFileSync(
	fromHere('../../data/hCodeMap.json'),
	'utf-8',
);
const nonHCodeText = readFileSync(
	fromHere('../../data/non_hCodeMap.json'),
	'utf-8',
);
const hCodeMap = JSON.parse(hCodeText);
const nonHCodeMap = JSON.parse(nonHCodeText);

export function findHCodes(hazardArray) {
	console.log('Hazards Array:', hazardArray);

	//if no hazards exist, return instantly with 'none' values
	if (hazardArray.length === 1 && hazardArray[0] === '') {
		return {
			allHazardStatements: 'None Identified',
			allPictograms: '',
			allPictogramCodes: '',
			signalWord: 'None',
		};
	}
	//initialize variables
	const allResults = [];
	const pictogramSet = new Set();
	const pictogramCodeSet = new Set();
	const hazardSet = new Set();
	const hCodeSet = new Set();
	const errors = [];

	for (const hazard of hazardArray) {
		console.log('Current Hazard -->', hazard);

		//converting pdf to text sometimes has weird formatting that includes "Category" or "Specific organ toxicity", which is not actually a hazard statement, remove it
		if (
			hazard.toLowerCase().includes('category') ||
			hazard.toLowerCase().includes('specific')
		) {
			continue;
		}

		//normalize hazard statements and convert them to tokens for searching
		const wordArray = normalizeHazardStatement(hazard);
		console.log('Tokens -->', wordArray);

		//=========CHECK 1: Compare hazard to all H Codes in JSON file===============
		console.log('1.) Checking against all known hazard statements');
		const data = hCodeLookup(hazard, wordArray);

		console.log('data', data);

		// some hazard statements have mulitple H Codes, which is formated in JSON Object as things like "H300+H310", we separate them out
		if (data.bestHCode && data.bestHCode.includes('+')) {
			data.bestHCode = data.bestHCode.split(/\+/);
		} else {
			//maintain array formating
			data.bestHCode = [data.bestHCode];
		}

		//if percent match is greater than 75% match, we assume we found correct statement and add to our return Object
		if (checkPercentMatch(data) === true) {
			allResults.push(data);
		} else {
			//===========Check 2: Compare against a few niche cases that arent typical hazard statements (rare)
			console.log('2.) Checking against a few non-H Code statements');
			const nonHCodeData = nonHCodeLookup(wordArray);

			//if percent match is greater than 75% match, we assume we found correct statement and add to our return Object
			if (checkPercentMatch(nonHCodeData) === true) {
				allResults.push(nonHCodeData);
			} else {
				//otherwise return what we put in
				console.log('NO CONFIDENT MATCHES FOUND FOR: ', hazard);
				errors.push(`ERROR matching this hazard statement: ${hazard}`);
				allResults.push({
					bestMatch: hazard,
					bestHCode: 'None',
					pictogram: '',
					pictogramCode: '',
					signalWord: 'Not Found',
					percentMatch: 'No match found',
				});
			}
		}
	}

	//========= Organize and return data collected =========

	for (const result of allResults) {
		hazardSet.add(result.bestMatch);
		//Add pictograms
		if (result.pictogram !== '') {
			pictogramSet.add(result.pictogram);
		}
		//Add pictogram codes
		if (result.pictogramCode !== '') {
			pictogramCodeSet.add(result.pictogramCode);
		}
		//Add HCodes
		console.log(result.bestHCode);
		for (const hCode of result.bestHCode) {
			if (result.bestHCode !== 'None') {
				hCodeSet.add(hCode);
			}
		}
	}

	let allHazardStatements = [...hazardSet];
	let allPictograms = [...pictogramSet];
	let allPictogramCodes = [...pictogramCodeSet];
	const allHCodes = [...hCodeSet]; // not currently being returned

	//if no pictograms exist, return an arr to not break formatting
	if (allPictograms.length === 0) {
		allPictograms = [' '];
	}
	if (allPictogramCodes.length === 0) {
		allPictogramCodes = [' '];
	}

	//determine signal word to be returned: Danger > Warning > None
	const signalWord = determineSignalWord(allResults);

	console.log('===================');
	console.log('hazards:', allHazardStatements);
	console.log('pictograms:', allPictograms);
	console.log('pictogram codes:', allPictogramCodes);
	console.log('HCodes: ', allHCodes);
	console.log(signalWord);
	console.log('===================');

	return {
		allHazardStatements,
		allPictograms,
		allPictogramCodes,
		signalWord,
	};
}

function normalizeHazardStatement(hazard) {
	const returnedArray = [];

	//split words on whitespace
	let words = hazard.split(/\s+/);

	//normalize
	for (let word of words) {
		word = word
			.toLowerCase()
			.trim()
			.replace(/[.,:;!?()]/g, '');

		if (word.length > 0) {
			returnedArray.push(word);
		}
	}
	return returnedArray;
}

function hCodeLookup(hazard, wordArray) {
	let bestMatchScore = 0;
	let bestMatch = null;
	let percentMatch = 0;
	let bestHCode = null;
	let pictogram = '';
	let pictogramCode = '';
	let signalWord = '';

	//loop over all known H Codes
	for (const [hCode, hCodeData] of Object.entries(hCodeMap)) {
		const currLookupStatement = hCodeData.statement;
		const tokens = hCodeData.tokens;
		const totalWords = tokens.length;
		let wordMatches = totalWords; //score starts max and substracts on mismatches

		//if amount of words is +/- 3 to our word count in H Code statement, we check it, otherwise we skip
		//this avoids invalid matches when H Codes sometimes stack on each other (i.e 'Toxic if swallowed' versus 'Toxic if swallowed, in contact with skin, or if inhaled')
		if (
			wordArray.length + 3 >= totalWords &&
			wordArray.length - 3 <= totalWords
		) {
			for (const word of wordArray) {
				if (!tokens.includes(word)) {
					wordMatches -= 1;
				}
			}

			if (wordMatches === totalWords) {
				//perfect match, return immediately

				bestMatch = currLookupStatement;
				bestHCode = hCode;
				pictogram = hCodeData.pictogram;
				pictogramCode = hCodeData.pictogramCode;
				signalWord = hCodeData.signalWord;
				console.log('Perfect Match Found: ');
				console.log('match: ', currLookupStatement);
				console.log('input:', hazard);
				percentMatch = 100;

				return {
					bestMatch,
					bestHCode,
					pictogram,
					pictogramCode,
					percentMatch,
					signalWord,
				};
			}

			//track a best partial match
			if (!bestMatch || bestMatchScore < wordMatches) {
				bestMatch = currLookupStatement;
				bestHCode = hCode;
				pictogram = hCodeData.pictogram;
				pictogramCode = hCodeData.pictogramCode;
				signalWord = hCodeData.signalWord;
				bestMatchScore = wordMatches;
				percentMatch = Math.round((bestMatchScore / totalWords) * 100);
			}
		}
	}

	//returning closest match found
	console.log('No perfect match found, returning best avaliable match:');
	console.log(bestMatch, bestHCode, pictogram, pictogramCode, percentMatch);

	return {
		bestMatch,
		bestHCode,
		pictogram,
		pictogramCode,
		signalWord,
		percentMatch,
	};
}

function checkPercentMatch(data) {
	const percentMatch = data.percentMatch;

	if (data && percentMatch >= 75) {
		return true;
	} else {
		return false;
	}
}

function nonHCodeLookup(wordArray) {
	//we input wordArray --> check against every phrase in non-hcode map

	let bestMatchScore = 0;
	let bestMatch = null;
	let percentMatch = 0;

	for (const [statement, tokens] of Object.entries(nonHCodeMap)) {
		// console.log(statement, tokens);
		const totalWords = tokens.length;
		let wordMatches = totalWords; //score starts full and subtracts for every mismatch
		//for return formating
		const capitalizedStatement =
			statement.charAt(0).toUpperCase() +
			statement.slice(1).toLowerCase();

		for (const word of wordArray) {
			if (!tokens.includes(word)) {
				wordMatches -= 1;
			}
		}
		if (wordMatches === totalWords) {
			//perfect match --> return immediately

			bestMatch = capitalizedStatement;

			// console.log('non-h-Code perfect match found');
			percentMatch = 100;

			return {
				bestMatch,
				bestHCode: '',
				pictogram: '',
				pictogramCode: '',
				percentMatch,
				signalWord: 'None',
			};
		}

		//tracks best partial match
		if (!bestMatch || bestMatchScore < wordMatches) {
			bestMatch = capitalizedStatement;
			bestMatchScore = wordMatches;
			percentMatch = Math.round((bestMatchScore / totalWords) * 100);
		}
	}
	//return best partial match if no perfect match found
	return {
		bestMatch,
		bestHCode: '',
		pictogram: '',
		pictogramCode: '',
		percentMatch,
		signalWord: 'None',
	};
}

function determineSignalWord(allResults) {
	//initialize as "none", if we don't match any signal words we return it as 'none'
	let result = 'None';

	for (const hazard of allResults) {
		if (!hazard.signalWord) continue;

		const curr = hazard.signalWord.toLowerCase();

		if (curr === 'danger') return 'Danger';
		if (curr === 'warning') result = 'Warning';
	}

	return result;
}
