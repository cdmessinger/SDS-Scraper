//Third party imports
import puppeteer from 'puppeteer';
import fetch from 'node-fetch';
import fs, { stat, readFile, readFileSync } from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { resourceLimits } from 'worker_threads';
import { fileURLToPath } from 'url';

import * as pdfjsLibRaw from 'pdfjs-dist/legacy/build/pdf.mjs';
const pdfjsLib = pdfjsLibRaw.default || pdfjsLibRaw; // harmless to keep

import { text } from 'stream/consumers';
import { exec } from 'child_process';

//My Utilities
import { fetchFromPubChem } from '../casSearch/apiCaller/api_requestor.js';
import { parsePubChemData } from '../casSearch/apiCaller/data_parser.js';
import { scrapeFisherSDS } from '..//casSearch/sdsScraper/scrapeFisherSDS.js';
import { sleep } from './sleep.js';
import { pdfParse } from '../casSearch/sdsScraper/pdfparser.js';
import { buildChemicalData, formatChemicalData } from './buildChemicalData.js';
import { chemicalLookup } from '../../core/run.js';
import {
	cleanUpText,
	splitBySections,
	removeNameAndRevisionDate,
	cleanHazardBlock,
} from './textCleanup.js';
import { findHCodes } from './hazardMapper.js';
import { openBrowser, closeBrowser } from './browser_controller.js';
import { casSearch } from '../casSearch/casSearch.js';
import { generateConfidenceScore } from '../casSearch/sdsScraper/generateConfidenceScore.js';

//exports
export {
	puppeteer,
	fetch,
	fs,
	fsp,
	stat,
	path,
	resourceLimits,
	pdfjsLib,
	text,
	exec,
	fileURLToPath,
	readFile,
	readFileSync,
	//
	fetchFromPubChem,
	parsePubChemData,
	scrapeFisherSDS,
	sleep,
	pdfParse,
	buildChemicalData,
	formatChemicalData,
	chemicalLookup,
	cleanUpText,
	splitBySections,
	removeNameAndRevisionDate,
	cleanHazardBlock,
	findHCodes,
	openBrowser,
	closeBrowser,
	casSearch,
	generateConfidenceScore,
};
