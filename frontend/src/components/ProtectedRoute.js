import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { isTokenValid, clearAuth } from '../utils/auth';
import api, { usesNetlifyBackend } from '../config/api';

function IdentityRoute({ children }) {
  const [status, setStatus] = useState('pending');

  useEffect(() => {
    const controller = new AbortController();
    api.get('/admin-session', { signal: controller.signal })
      .then(() => setStatus('allowed'))
      .catch(error => {
        if (!controller.signal.aborted) {
          setStatus([401, 403].includes(error.response?.status) ? 'denied' : 'unavailable');
        }
      });
    return () => controller.abort();
  }, []);

  if (status === 'denied') return <Navigate to="/admin/login" replace />;
  if (status === 'unavailable') return <p role="alert">Could not verify your session. Refresh the page to try again.</p>;
  if (status === 'pending') return <p role="status">Checking admin session…</p>;
  return children;
}

function ProtectedRoute({ children }) {
  if (usesNetlifyBackend) return <IdentityRoute>{children}</IdentityRoute>;

  const token = localStorage.getItem('token');

  if (!token || !isTokenValid(token)) {
    clearAuth();
    return <Navigate to="/admin/login" replace />;
  }

  return children;
}

export default ProtectedRoute;
