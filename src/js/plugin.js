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

window.addEventListener('load', function() {
	resizeIframe();
	fetch('../../../api/dataStore/cardDesigner')
	.then(response => {
		if (!response.ok) {
			throw new Error('HTTP ' + response.status);
		}
		return response.json();
	})
	.then(data => {
		if (!Array.isArray(data)) return;
		data.forEach(card => {
			//let path = (card.path) ? card.path : 'card.html';
			let a = document.createElement('a');
			let link = document.createTextNode(card);
			a.appendChild(link);
			a.title = card;
			a.target = "_blank";
			a.href = '../../../api/apps/patient-cards/card.html?cardId='+encodeURIComponent(card)+'&teiId='+teiId+'&enrollmentId='+enrollmentId+'&programId='+programId+'&orgUnitId='+orgUnitId;
			document.getElementById("card-list").appendChild(a);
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