import {
	scrapeFisherSDS,
	parsePubChemData,
	fetchFromPubChem,
	buildChemicalData,
	formatChemicalData,
} from '../utils/imports.js';

export async function casSearch(item, browser, page, cookieString) {
	let chemicalData = buildChemicalData({}, item);

	// const name = item.name;
	// const casNumber = item.casNumber;

	const name = chemicalData.name;
	const casNumber = chemicalData.casNumber;

	const errorStatements = [];

	//call pubChem API
	let pubChemSuccess = false;

	console.log('CALLING PUBCHEM API');
	const apiRawData = await fetchFromPubChem(casNumber); //grab raw data, format/search after
	if (!apiRawData) {
		console.warn(
			`Pubchem Error: ${casNumber} — no data returned from API - Unable to validate an SDS, skipping entry`,
		);
		errorStatements.push(
			`Pubchem Error: ${casNumber} — no data returned from API - Unable to validate an SDS, skipping entry`,
		);
		chemicalData = formatChemicalData(chemicalData);
		console.log(errorStatements);
		chemicalData.errorStatements = errorStatements;
		return chemicalData;
	} else {
		console.log('Data retrieved from PubChem API');

		//fill in what we got from the raw data to our return object
		chemicalData = buildChemicalData(chemicalData, apiRawData);

		console.log(`Parsing PubChem API data for ${casNumber}...`);

		const parsedData = await parsePubChemData(apiRawData);

		if (!parsedData) {
			console.warn(
				`PubChem Error: ${casNumber} - could not parse API data.`,
			);
			errorStatements.push(
				`PubChem Error: ${casNumber} - could not parse API data.`,
			);
		} else {
			console.log(`Successfully parsed data for ${casNumber}`);
			//fill in what we got for the return object
			chemicalData = buildChemicalData(chemicalData, parsedData);

			//add any errors we encountered

			if (parsedData?.errorStatements?.length) {
				for (const error of parsedData.errorStatements) {
					errorStatements.push(error);
				}
			}
			pubChemSuccess = true;
		}
	}
	//====================
	//Scrape FisherSci website for SDS sheets
	//====================

	//skip entry if we don't get a pubChem response --> cannot verify an sds
	if (pubChemSuccess !== true) {
		return { chemicalData, errorStatements };
	}

	console.log('Attempting to find an SDS sheet');

	const sdsData = await scrapeFisherSDS(chemicalData, page, cookieString);

	//add our SDS data to our return object
	chemicalData = buildChemicalData(chemicalData, sdsData);

	//add any errors
	if (sdsData?.errorCode?.length) {
		for (const error of sdsData.errorCode) {
			errorStatements.push(error);
		}
	}

	//format our data block for return
	chemicalData = formatChemicalData(chemicalData);

	return { chemicalData, errorStatements };
}
