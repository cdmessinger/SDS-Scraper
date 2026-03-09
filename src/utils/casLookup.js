async function getCASFromName(name) {
	try {
		const casList = await casLookup(name);
		console.log(casList);

		//pubChem lookup returns a list of numbers, some being not CAS numbers --> check them for valid cas Numbers and return ONE cas number
		for (const cas of casList) {
			if (isValidCas(cas) === true) {
				return cas;
			}
		}
		return null;
	} catch {
		console.error(
			`ERROR searching for casNumber for ${name}, check spelling.`,
		);
		return null;
	}
}

async function casLookup(name) {
	const url = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(name)}/xrefs/RN/JSON`;

	const res = await fetch(url);
	const data = await res.json();

	return data?.InformationList?.Information[0]?.RN || null;
}

function isValidCas(cas) {
	if (!/^\d{2,7}-\d{2}-\d$/.test(cas)) return false;

	const digits = cas.replace(/-/g, '');
	const check = Number(digits[digits.length - 1]);
	const body = digits.slice(0, -1);

	let sum = 0;
	// multiply from rightmost going left: 1,2,3,...
	for (let i = 0; i < body.length; i++) {
		const d = Number(body[body.length - 1 - i]);
		sum += d * (i + 1);
	}
	return sum % 10 === check;
}

const casNumber = await getCASFromName('ether');
console.log(casNumber);
