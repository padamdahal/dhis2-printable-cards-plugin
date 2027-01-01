let queryString = '';
try {
	const hash = window.top.location.hash || '';
	const queryIndex = hash.indexOf('?');
	queryString = queryIndex >= 0 ? hash.substring(queryIndex + 1) : window.location.search.substring(1);
} catch (e) {
	queryString = window.location.search.substring(1);
}
const params = new URLSearchParams(queryString);

const teiId = params.get('teiId');
const enrollmentId = params.get('enrollmentId');
const programId = params.get('programId');
const orgUnitId = params.get('orgUnitId');
const eventId = params.get('eventId');

/*
console.log('TEI ID =>'+teiId);
console.log('ENROLLMENT ID =>'+enrollmentId);
console.log('PROGRAM ID =>'+programId);
console.log('ORG UNIT ID =>'+orgUnitId);
*/

let iframe = null;
try {
	iframe = window.frameElement;
} catch (e) {
	iframe = null;
}

function buildQueryParams(cardKey) {
	const query = new URLSearchParams();
	if (cardKey) query.set('cardId', cardKey);
	if (teiId) query.set('teiId', teiId);
	if (enrollmentId) query.set('enrollmentId', enrollmentId);
	if (programId) query.set('programId', programId);
	if (orgUnitId) query.set('orgUnitId', orgUnitId);
	if (eventId) query.set('eventId', eventId);
	return query.toString();
}

function buildCardUrl(entry) {
	const key = entry.key;
	const rawPath = (typeof entry.path === 'string') ? entry.path.trim() : '';
	const qs = buildQueryParams(key);

	if (rawPath) {
		let baseUrl;
		if (/^https?:\/\//i.test(rawPath)) {
			baseUrl = rawPath;
		} else {
			let targetPath = rawPath.replace(/^\/+/, '');
			if (!targetPath.includes('/') && !['index.html', 'card.html', 'plugin.html', 'readme.html'].includes(targetPath)) {
				targetPath = 'custom/' + targetPath;
			}
			baseUrl = '../../../api/apps/patient-cards/' + targetPath;
		}
		if (!qs) return baseUrl;
		return baseUrl + (baseUrl.includes('?') ? '&' : '?') + qs;
	}

	return '../../../api/apps/patient-cards/card.html' + (qs ? '?' + qs : '');
}

window.addEventListener('load', function() {
	resizeIframe();
	fetch('../../../api/dataStore/cardDesigner?fields=name,path&paging=false&includeAll=true')
	.then(response => {
		if (!response.ok) {
			throw new Error('HTTP ' + response.status);
		}
		return response.json();
	})
	.then(data => {
		let entries = [];
		if (data && Array.isArray(data.entries)) {
			entries = data.entries;
		} else if (Array.isArray(data)) {
			entries = data.map(item => (
				typeof item === 'string'
					? { key: item, name: item, path: null }
					: item
			));
		}

		const list = document.getElementById("card-list");
		if (!list) return;

		entries.forEach(entry => {
			if (!entry || !entry.key) return;
			const label = (typeof entry.name === 'string' && entry.name.trim()) ? entry.name.trim() : entry.key;
			const a = document.createElement('a');
			a.textContent = label;
			a.title = label;
			a.target = "_blank";
			a.href = buildCardUrl(entry);
			list.appendChild(a);
		});
		resizeIframe();
	}).catch(error => {
		console.error('Error fetching JSON:', error);
		if (!iframe) {
			const list = document.getElementById("card-list");
			if (list && !list.children.length) {
				list.style.color = '#666';
				list.style.fontSize = '90%';
				list.textContent = 'No cards loaded. Open this plugin inside a DHIS2 enrollment dashboard to list cards from /api/dataStore/cardDesigner.';
			}
		}
	});
});

function resizeIframe() {
	if (!iframe) return;
	const body = document.body;
	const html = document.documentElement;
	const height = Math.max(
		body.scrollHeight,
		body.offsetHeight,
		html.clientHeight,
		html.scrollHeight,
		html.offsetHeight
	);

	iframe.style.height = (height) + "px";
	iframe.style.border = "1px solid #d4d4d4";
	iframe.style.borderRadius = "5px";
	iframe.style.background = "#fff";
}