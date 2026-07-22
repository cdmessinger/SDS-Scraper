import { chemicalLookup } from './src/utils/imports.js';

const chemicalList = [
	{
		name: 'cyclohexane',
		casNumber: '110-82-7',
	},
];

const result = await chemicalLookup(chemicalList);

console.log(result.allRecords[0]);
