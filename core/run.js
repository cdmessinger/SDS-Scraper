import {
	openBrowser,
	closeBrowser,
	fsp,
	path,
	sleep,
	scrapeFisherSDS,
	parsePubChemData,
	fetchFromPubChem,
	buildChemicalData,
	formatChemicalData,
	casSearch,
} from '../src/utils/imports.js';

export async function chemicalLookup(chemicalList) {
	console.log('IMPORT LIST: ', chemicalList);

	const startTime = Date.now();

	const allRecords = [];

	//Data summary information
	const dataSummary = {
		totalSearches: chemicalList.length,
		sdsToReview: {}, //for recording the names of mismatches
		sdsFailed: {},
		passedSDSCount: 0,
		reviewSDSCount: 0,
		failedSDSCount: 0,
		errorsEncountered: 0,
	};

	//=============================================================================
	// start the websession in puppeteer
	//=============================================================================
	let { browser, page, cookieString } = await openBrowser();

	//=============================================================================
	//start searching chemicals (starting only with cas numbers, can add bio later)
	//=============================================================================

	for (let i = 0; i < chemicalList.length; i++) {
		//initialize our variables
		const name = chemicalList[i].name;
		const casNumber = chemicalList[i].casNumber;
		const errorStatements = [];

		try {
			//===========================================================================
			//TO DO: ID if its chem or bio chemical (cas vs catalog, then pick a pathway)
			//===========================================================================

			//refresh puppeteer page every 75 chemicals
			if (i !== 0 && i % 75 === 0) {
				await page.close();
				page = await browser.newPage();
			}

			// if (name && !casNumber) {
			// 	//if name is present and no casNumber --> try and get a casNumber
			// }

			//===========CAS PATHWAY==============
			const { chemicalData, errors } = await casSearch(
				chemicalList[i],
				browser,
				page,
				cookieString,
			);

			//add any errors we encountered

			if (errors?.length) {
				for (const error of errors) {
					errorStatements.push(error);
				}
			}
			chemicalData.errorStatements = errorStatements;

			//update total validation numbers in runtime
			if (chemicalData.errorStatements.length !== 0) {
				//errors
				dataSummary.errorsEncountered += 1;
			}
			//confidence scoring
			if (chemicalData.confidenceScore >= 70) {
				dataSummary.passedSDSCount += 1;
			} else if (
				chemicalData.confidenceScore < 70 &&
				chemicalData.confidenceScore > 40
			) {
				dataSummary.sdsToReview[name] = {
					name: name,
					casNumber: casNumber,
					confidenceScore: chemicalData.confidenceScore,
					index: i,
				};
				dataSummary.reviewSDSCount += 1;
			} else {
				dataSummary.sdsFailed[name] = {
					name: name,
					casNumber: casNumber,
					confidenceScore: chemicalData.confidenceScore,
					index: i,
				};

				dataSummary.failedSDSCount += 1;
			}

			//add data to our record
			allRecords.push(chemicalData);

			console.log('==============================');
			console.log(
				`Chemical ${i + 1} / ${chemicalList.length} completed.`,
			);
			console.log('==============================');

			//sleep to avoid IP bans
			if (i + 1 !== chemicalList.length) {
				await sleep();
			}
		} catch (err) {
			console.error(
				`Unexpected error processing ${chemicalList[i].name}, ${chemicalList[i].casNumber}: ${err.message}`,
			);
			errorStatements.push(
				`Unexpected error processing chemical ${i},${chemicalList[i].name}, ${chemicalList[i].casNumber}: ${err.message}`,
			);
			let chemicalData = buildChemicalData({}, chemicalList[i]);
			chemicalData = formatChemicalData(chemicalData);
			chemicalData.errorStatements = errorStatements;
			allRecords.push(chemicalData);
		}
	}

	await closeBrowser(browser);

	const endTime = Date.now();

	let runTime = '';
	const totalSeconds = (endTime - startTime) / 1000;
	const minutes = Math.floor(totalSeconds / 60);
	const seconds = (totalSeconds % 60).toFixed(1);
	if (minutes !== 0) {
		runTime = `${minutes}minutes, ${seconds}seconds.`;
	} else {
		runTime = `${seconds}seconds`;
	}

	//add runTime and date to dataSummary
	dataSummary.runTime = runTime;
	dataSummary.runDate = new Date(endTime).toLocaleString();

	console.log(dataSummary);

	return { allRecords, dataSummary };
}

//if you want to remove temp files, add this
async function cleanTempFiles() {
	const files = ['./data/temp_pdf/temp.pdf', './data/temp_pdf/temp.txt'];

	for (const file of files) {
		try {
			await fsp.access(file);
			await fsp.unlink(file);
			console.log(`Deleted ${file}`);
		} catch (err) {
			if (err.code === 'ENOENT') {
				console.log(`File not found, skipped: ${file}`);
			} else {
				console.error(`Failed to delete ${file}:`, err);
			}
		}
	}
}
