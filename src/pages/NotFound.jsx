import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { usePageMeta } from '../hooks/usePageMeta';
import StatusPage from '../platform/StatusPage';

const NotFound = () => {
  usePageMeta({
    title: 'Page not found',
    description: 'The page you are looking for could not be found.',
  });

  return (
    <StatusPage
      code="404"
      title="Page not found"
      actions={<Link to="/" className="cc-btn cc-btn--primary"><ArrowLeft size={16} /> Back to home</Link>}
    >
      <p>The page you're looking for doesn't exist or has moved. Check the address and try again.</p>
    </StatusPage>
  );
};

export default NotFound;
