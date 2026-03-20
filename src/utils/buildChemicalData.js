const keyMap = {
	// input values
	name: { key: 'name', default: 'Missing' },
	casNumber: { key: 'casNumber', default: 'Missing' },

	// Validation Values
	confidenceScore: { key: 'confidenceScore', default: 'Not Found' },
	confidenceInfo: { key: 'confidenceInfo', default: [] },
	statusCode: { key: 'statusCode', default: 'Not Found' },
	linkToSDS: { key: 'sdsLink', default: 'Not Found' },
	errorStatements: { key: 'errorStatements', default: [] },

	// PubChem API Values 1
	pubChemCidNumber: { key: 'cidNumber', default: 'Not Found' },
	pubChemProductName: { key: 'pubChemProductName', default: 'Not Found' },
	pubChemSynonyms: { key: 'pubChemSynonyms', default: [] },

	// PubChem API Values 2
	pubChemCASNumbers: { key: 'pubChemCASNumbers', default: [] },
	pubChemMolecularFormula: {
		key: 'pubChemMolecularFormula',
		default: 'Not Found',
	},
	pubChemMolecularWeight: {
		key: 'pubChemMolecularWeight',
		default: 'Not Found',
	},
	pubChemSignalWord: { key: 'pubChemSignalWord', default: 'Not Found' },
	pubChemPictograms: { key: 'pubChemPictograms', default: [] },
	pubChemPictogramCodes: { key: 'pubChemPictogramCodes', default: [] },
	pubChemHazardStatements: { key: 'pubChemHazardStatements', default: [] },

	// SDS Parser Values
	sdsRevisionDate: { key: 'sdsRevisionDate', default: 'Not Found' },
	sdsProductName: { key: 'sdsProductName', default: 'Not Found' },
	sdsCASNumber: { key: 'sdsCASNumber', default: 'Not Found' },
	sdsComponents: { key: 'sdsComponents', default: [] },
	sdsSynonyms: { key: 'sdsSynonyms', default: [] },
	sdsSignalWord: { key: 'sdsSignalWord', default: 'Not Found' },
	sdsHazardStatements: { key: 'sdsHazardStatements', default: [] },
	sdsClassification: { key: 'classification', default: 'Not Found' },
	sdsMolecularFormula: { key: 'sdsMolecularFormula', default: 'Not Found' },
	sdsMolecularWeight: { key: 'sdsMolecularWeight', default: 'Not Found' },
	sdsStorageNotes: { key: 'sdsStorageNotes', default: 'Not Found' },
	sdsPictograms: { key: 'sdsPictograms', default: 'Not Found' },
	sdsPictogramCodes: { key: 'sdsPictogramCodes', default: 'Not Found' },
};

export function buildChemicalData(chemicalData, sourceData) {
	if (!sourceData || !keyMap) {
		console.error('buildChemicalData called with bad arguments:', {
			chemicalData,
			sourceData,
			keyMap,
		});
		return chemicalData;
	}

	for (const [targetKey, { key, default: defVal }] of Object.entries(
		keyMap,
	)) {
		const value = sourceData[key];
		if (value !== undefined && value !== null) {
			chemicalData[targetKey] = value;
		} else if (chemicalData[targetKey] === undefined) {
			chemicalData[targetKey] = defVal;
		}
	}

	return chemicalData;
}	

export function formatChemicalData(chemicalData) {
	const formatted = {};
	const pubChemData = {};
	const sdsData = {};
	const confidenceScoring = {};

	for (const [key, value] of Object.entries(chemicalData)) {
		if (key.startsWith('pubChem')) {
			pubChemData[key] = value;
		} else if (key.startsWith('sds')) {
			sdsData[key] = value;
		} else {
			formatted[key] = value;
		}
	}

	if (Object.keys(pubChemData).length)
		formatted.pubChemData = { data: pubChemData };

	if (Object.keys(sdsData).length) formatted.sdsData = { data: sdsData };

	return formatted;
}
