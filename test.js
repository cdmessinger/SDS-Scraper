import { chemicalLookup } from './src/utils/imports.js';

const chemicalList = [
	{
		name: 'nitric acid',
		casNumber: '7697-37-2',
	},
];

const result = await chemicalLookup(chemicalList);

console.log(result.allRecords[0]);
