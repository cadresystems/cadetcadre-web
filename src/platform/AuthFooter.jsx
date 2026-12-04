import React from 'react';
import { BRAND } from './brand';

// Legal links at the bottom of the standalone pages (login, sign-up, notices,
// 404, crash screen). Plain links so it also works outside the router.
export default function AuthFooter() {
  return (
    <footer className="cc-auth__legal">
      <a href="/">{BRAND.domain}</a>
      <a href="/terms">Terms</a>
      <a href="/privacy">Privacy</a>
      <a href="/contact">Contact</a>
      <span>A {BRAND.company} product · © {new Date().getFullYear()}</span>
    </footer>
  );
}
