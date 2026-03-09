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
	casSearch,
} from '../src/utils/imports.js';

export async function run(chemicalList) {
	console.log('IMPORT LIST: ', chemicalList);

	const allRecords = [];
	const errorStatements = [];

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
	const { browser, page, cookieString } = await openBrowser();

	//=============================================================================
	//start searching chemicals (starting only with cas numbers, can add bio later)
	//=============================================================================

	for (let i = 0; i < chemicalList.length; i++) {
		// try {
		//initialize our variables
		const name = chemicalList[i].name;
		const casNumber = chemicalList[i].casNumber;
		const errorStatements = [];

		//===========================================================================
		//TO DO: ID if its chem or bio chemical (cas vs catalog, then pick a pathway)
		//===========================================================================

		// if (name && !casNumber) {
		// 	//if name is present and no casNumber --> try and get a casNumber
		// }

		//===========CAS PATHWAY==============
		const chemicalData = await casSearch(
			chemicalList[i],
			browser,
			page,
			cookieString,
		);

		//update total validation numbers in runtime
		if (chemicalData.errorStatements.length !== 0) {
			//errors
			dataSummary.errors += 1;
		}
		//confidence scoring
		if (chemicalData.confidenceScore >= 70) {
			dataSummary.passedSDSCount += 1;
		} else if (chemicalData.confidenceScore < 40) {
			dataSummary.sdsFailed.name = {
				name: name,
				casNumber: casNumber,
				confidenceScore: chemicalData.confidenceScore,
				index: i,
			};

			dataSummary.failedSDSCount += 1;
		} else {
			dataSummary.sdsToReview.name = {
				name: name,
				casNumber: casNumber,
				confidenceScore: chemicalData.confidenceScore,
				index: i,
			};
			dataSummary.reviewSDSCount += 1;
		}

		chemicalData.errorStatements = errorStatements;

		//add data to our record
		allRecords.push(chemicalData);

		console.log('==============================');
		console.log(`Chemical ${i + 1} / ${chemicalList.length} completed.`);
		console.log('==============================');

		//sleep to avoid IP bans
		if (i + 1 !== chemicalList.length) {
			await sleep();
		}
		// } catch (err) {
		// 	console.error(
		// 		`Unexpected error processing ${chemicalList[i].name}, ${chemicalList[i].casNumber}: ${err.message}`,
		// 	);
		// 	errorStatements.push(
		// 		`Unexpected error processing chemical ${i},${chemicalList[i].name}, ${chemicalList[i].casNumber}: ${err.message}`,
		// 	);
		// }
	}

	await closeBrowser(browser);

	console.log(allRecords);
	return { allRecords, dataSummary };
}
