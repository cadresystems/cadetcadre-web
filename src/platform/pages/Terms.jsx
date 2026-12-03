import React from 'react';
import LegalPage from './LegalPage';
import { TERMS } from '../legal/terms';

export default function Terms() {
  return <LegalPage doc={TERMS} />;
}
