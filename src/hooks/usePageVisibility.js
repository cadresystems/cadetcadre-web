// src/hooks/usePageVisibility.js
//
// Reads the settings/pageVisibility doc from Firestore so admins can
// hide nav links for pages that are under construction or not relevant.
// Defaults every page to visible so a missing doc doesn't break the nav.

import { useState, useEffect } from 'react';
import { liveSetting } from '../lib/db';

export const DEFAULT_VISIBILITY = {
  about:             true,
  'cadet-info':      true,
  'promotion-board': true,
  'winning-colors':  true,
  uniform:           false,
  documents:         true,
  announcements:     true,
  newsletter:        true,
  teams:             true,
  leadership:        true,
  photos:            true,
  events:            true,
  quizzes:           true,
};

export function usePageVisibility() {
  const [visibility, setVisibility] = useState(DEFAULT_VISIBILITY);

  useEffect(() => {
    const unsub = liveSetting(
      'pageVisibility',
      (value) => {
        if (value) setVisibility({ ...DEFAULT_VISIBILITY, ...value });
        else setVisibility(DEFAULT_VISIBILITY);
      },
      () => setVisibility(DEFAULT_VISIBILITY)
    );
    return () => unsub();
  }, []);

  return visibility;
}
