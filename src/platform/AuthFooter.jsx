import React from 'react';

// Legal links at the bottom of the standalone pages (login, sign-up, notices,
// 404, crash screen). Plain links so it also works outside the router.
export default function AuthFooter() {
  return (
    <footer className="cc-auth__legal">
      <a href="/">cadetcadre.com</a>
      <a href="/terms">Terms</a>
      <a href="/privacy">Privacy</a>
      <a href="/contact">Contact</a>
      <span>© {new Date().getFullYear()} Cadet Cadre</span>
    </footer>
  );
}
