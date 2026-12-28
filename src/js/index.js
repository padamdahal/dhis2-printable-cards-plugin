(function () {
  'use strict';

  const adminLink = document.getElementById('admin-sync-link');
  if (!adminLink) return;

  function hasAdminAccess(me) {
    if (!me || typeof me !== 'object') return false;

    const directAuthorities = Array.isArray(me.authorities) ? me.authorities : [];
    if (directAuthorities.includes('ALL')) return true;

    const roles = Array.isArray(me.userRoles) ? me.userRoles : [];
    for (let i = 0; i < roles.length; i++) {
      const role = roles[i] || {};
      const roleAuths = Array.isArray(role.authorities) ? role.authorities : [];
      if (roleAuths.includes('ALL')) return true;
      if (typeof role.name === 'string' && /\b(super\s*user|admin(istrator)?)\b/i.test(role.name)) {
        return true;
      }
    }
    return false;
  }

  fetch('../../../api/me.json?fields=authorities,userRoles[name,authorities]', {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' }
  })
    .then(function (res) {
      if (!res.ok) return null;
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) return null;
      return res.json();
    })
    .then(function (me) {
      if (hasAdminAccess(me)) {
        adminLink.classList.remove('hidden');
      }
    })
    .catch(function () {
      // Keep admin link hidden when not inside an authenticated DHIS2 session
    });
})();
