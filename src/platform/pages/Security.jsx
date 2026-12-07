import React from 'react';
import LegalPage from './LegalPage';
import { SECURITY_POLICY } from '../legal/security';

export default function Security() {
  return <LegalPage doc={SECURITY_POLICY} />;
}
