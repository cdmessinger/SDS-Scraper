export function generateConfidenceScore(chemicalData, sdsData) {
	let confidenceScore = 100;
	let statusCode = '';
	const confidenceScoreInfo = [];
	const sdsNormalizedDate = new Date(sdsData.sdsNormalizedDate);
	const cutoffDate = new Date('2020-01-01');

	//check CAS Numbers
	console.log('sdsDATA', sdsData);
	console.log('sds data cas -->', sdsData.sdsCASNumber);
	console.log('chemical data cas number -->', chemicalData.casNumber);
	console.log('pubChemCasNumbers ==>', chemicalData.pubChemCASNumbers);
	if (sdsData.sdsCASNumber !== chemicalData.casNumber) {
		console.log('CAS does not match searchQuery, checking PubChem numbers');

		const matchInPubChem = chemicalData.pubChemCASNumbers.includes(
			sdsData.sdsCASNumber,
		);

		if (matchInPubChem) {
			confidenceScore -= 20;
			console.log(
				`SDS CAS (${sdsData.sdsCASNumber}) matches a PubChem CAS number (${chemicalData.pubChemCASNumbers}) but not searchQuery(${chemicalData.casNumber}), -20`,
				confidenceScore,
			);
			confidenceScoreInfo.push(
				`SDS CAS (${sdsData.sdsCASNumber}) matches a PubChem CAS number (${chemicalData.pubChemCASNumbers}) but not searchQuery(${chemicalData.casNumber}), -20`,
			);
			confidenceScoreInfo.push({
				message:
					'SDS CAS number matches a pubchem CAS number but not searched CAS',
				sdsValue: sdsData.sdsCASNumber,
				pubChemValue: chemicalData.casNumber,
				penalty: '-20',
			});
		} else {
			confidenceScore -= 40;
			console.log(
				`SDS CAS (${sdsData.sdsCASNumber}) does not match PubChem CAS numbers (${chemicalData.pubChemCASNumbers}) or searchQuery (${chemicalData.casNumber}), -40`,
				confidenceScore,
			);
			confidenceScoreInfo.push({
				message:
					'SDS CAS number does not match seached CAS OR a PubChem CAS number',
				sdsValue: sdsData.sdsCASNumber,
				pubChemValue: chemicalData.pubChemCASNumbers,
				penalty: '-40',
			});
		}
	}

	//check Name (filtered)
	const normalizedSDSName = normalizeChemicalName(
		sdsData.sdsProductName || '',
	);
	const normalizedPubChemName = normalizeChemicalName(
		chemicalData.pubChemProductName || '',
	);

	if (!normalizedSDSName || !normalizedPubChemName) {
		confidenceScore -= 5;
		confidenceScoreInfo.push({
			message: 'Missing chemical name from SDS or Pubchem',
			sdsValue: normalizedSDSName,
			pubChemValue: normalizedPubChemName,
			penalty: '-5',
		});
	} else if (
		normalizedSDSName.includes(normalizedPubChemName) ||
		normalizedPubChemName.includes(normalizedSDSName)
	) {
		console.log(
			`Chemical names (normalized) loosely match, -0, SDS: ${normalizedSDSName}, PubChem: ${normalizedPubChemName}`,
			`Confidence Score: ${confidenceScore}`,
		);
	} else {
		confidenceScore -= 5;
		console.log(
			`Chemical names (normalized) do not match, -0, SDS: ${normalizedSDSName}, PubChem: ${normalizedPubChemName}, -5`,
			`Confidence Score: ${confidenceScore}`,
		);
		confidenceScoreInfo.push({
			message: 'Chemical Names (normalized) do not match',
			sdsValue: normalizedSDSName,
			pubChemValue: normalizedPubChemName,
			penalty: '-5',
		});
	}

	//check signal word
	if (
		chemicalData.pubChemSignalWord.toLowerCase().trim() ===
		sdsData.sdsSignalWord.toLowerCase().trim()
	) {
		console.log(
			`Signal words match, SDS: ${sdsData.sdsSignalWord}, PubChem: ${chemicalData.pubChemSignalWord} -0`,
			`Confidence Score: ${confidenceScore}`,
		);
	} else {
		confidenceScore -= 5;
		console.log(
			`Signal words do not match, SDS: ${sdsData.sdsSignalWord}, PubChem: ${chemicalData.pubChemSignalWord} -5`,
			`Confidence Score: ${confidenceScore}`,
		);
		confidenceScoreInfo.push({
			message: 'Signal words do not match',
			sdsValue: sdsData.sdsSignalWord,
			pubChemValue: chemicalData.pubChemSignalWord,
			penalty: '-5',
		});
	}

	//check molecular formula (filtered)
	const normalizedSDSFormula = normalizeMolecularFormula(
		sdsData.sdsMolecularFormula,
	);
	const normalizedPubChemFormula = normalizeMolecularFormula(
		chemicalData.pubChemMolecularFormula,
	);

	if (normalizedSDSFormula === normalizedPubChemFormula) {
		console.log(
			`SDS Formula (normalized: ${normalizedSDSFormula}) matches Pubchem Formula (normalized: ${normalizedPubChemFormula}), -0`,
			`Confidence Score: ${confidenceScore}`,
		);
	} else {
		confidenceScore -= 10;
		console.log(
			`SDS Formula (normalized: ${normalizedSDSFormula}) DOES NOT match Pubchem Formula (normalized: ${normalizedPubChemFormula}), -10`,
			`Confidence Score: ${confidenceScore}`,
		);
		confidenceScoreInfo.push({
			message: 'Molecular Formulas (normalized) do not match',
			sdsValue: normalizedSDSFormula,
			pubChemValue: normalizedPubChemFormula,
			penalty: '-10',
		});
	}

	//check molecular weight
	const sdsMW = Number(sdsData.sdsMolecularWeight);
	const pubchemMW = Number(chemicalData.pubChemMolecularWeight);

	if (isNaN(sdsMW)) {
		confidenceScore -= 20;
		confidenceScoreInfo.push('No molecular weight found in SDS (-20)');
		console.log(
			'No molecular weight found in SDS (-20)',
			`Confidence Score: ${confidenceScore}`,
		);
	} else if (!isNaN(pubchemMW)) {
		if (sdsMW >= pubchemMW - 1 && sdsMW <= pubchemMW + 1) {
			console.log(
				`Molecular weight within +/- 1 g/mol, SDS: ${sdsMW}, PubChem: ${pubchemMW}`,
				`Confidence Score: ${confidenceScore}`,
			);
		} else {
			confidenceScore -= 20;
			console.log(
				`Molecular weight NOT within +/- 1 g/mol`,
				`Confidence Score: ${confidenceScore}`,
			);
			confidenceScoreInfo.push({
				message: 'Molecular Weight NOT within +/- 1 g/mol',
				sdsValue: sdsMW,
				pubChemValue: pubchemMW,
				penalty: '-20',
			});
		}
	}

	//check revision date

	if (sdsNormalizedDate && sdsNormalizedDate > cutoffDate) {
		console.log(
			`SDS revision date (${
				sdsNormalizedDate.toISOString().split('T')[0]
			}) is after cutoff: (${
				cutoffDate.toISOString().split('T')[0]
			}), -0`,
			`Confidence Score: ${confidenceScore}`,
		);
	} else {
		confidenceScore -= 40;
		console.log(
			`SDS revision date (${
				sdsNormalizedDate.toISOString().split('T')[0]
			}) is BEFORE cutoff: (${
				cutoffDate.toISOString().split('T')[0]
			}), -40`,
			`Confidence Score: ${confidenceScore}`,
		);
		confidenceScoreInfo.push(
			`SDS revision date (${
				sdsNormalizedDate.toISOString().split('T')[0]
			}) is BEFORE cutoff: (${
				cutoffDate.toISOString().split('T')[0]
			}), -40`,
		);
		confidenceScoreInfo.push({
			message: 'SDS Revision Date is before Cutoff Date',
			sdsValue: sdsNormalizedDate.toISOString().split('T')[0],
			pubChemValue: cutoffDate.toISOString().split('T')[0],
			penalty: '-40',
		});
	}

	//Confidence Scoring
	if (confidenceScore >= 85) {
		statusCode = '✅✅ Extremely Confident';
	} else if (confidenceScore >= 70 && confidenceScore <= 84) {
		statusCode = '✅ Pass';
	} else if (confidenceScore > 40 && confidenceScore <= 69) {
		statusCode = '⚠️  Needs Review';
	} else {
		statusCode = '❌ Fail';
	}
	if (confidenceScore < 0) {
		confidenceScore = 0;
	}

	sdsData.statusCode = statusCode;
	sdsData.confidenceScore = confidenceScore;
	sdsData.confidenceInfo = confidenceScoreInfo;

	return sdsData;
}

function normalizeChemicalName(name) {
	if (!name) return '';

	return name
		.toLowerCase() // lowercase everything
		.replace(/[^a-z0-9]/gi, ' ') // remove all non-alphanumeric characters
		.replace(/\s+/g, ' ') // collapse multiple spaces into one
		.trim(); // trim leading and trailing spaces
}

function normalizeMolecularFormula(formula) {
	if (!formula) return '';

	return formula
		.toUpperCase() // standardize casing (C not c)
		.replace(/\s+/g, '') // remove spaces
		.trim();
}
