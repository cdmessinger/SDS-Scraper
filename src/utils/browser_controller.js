import { puppeteer } from './imports.js';

export async function openBrowser() {
	const browser = await puppeteer.launch({ headless: true });
	const page = await browser.newPage();

	//Go to fisher to generate fresh cookies
	await page.goto('https://www.fishersci.com', {
		waitUntil: 'domcontentloaded',
	});

	const cookies = await page.cookies();
	const cookieString = cookies.map((c) => `${c.name}=${c.value}`).join('; ');

	console.log('==============================');
	console.log('		Browser initialized');
	console.log('==============================');

	return { browser, page, cookieString };
}

export async function closeBrowser(browser) {
	await browser.close();
	console.log('==============================');
	console.log('		Browser Closed');
	console.log('==============================');
}
