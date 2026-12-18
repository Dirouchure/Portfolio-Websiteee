import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { acceptInvite, login, logout } from '@netlify/identity';
import api, { usesNetlifyBackend } from '../../config/api';
import './Login.css';

function Login() {
  const [credentials, setCredentials] = useState(() => ({
    username: usesNetlifyBackend ? '' : 'admin',
    password: '',
  }));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [invite, setInvite] = useState(() => usesNetlifyBackend
    ? new URLSearchParams(window.location.hash.slice(1)).get('invite_token') : null);
  const [notice, setNotice] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    if (invite) window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
  }, [invite]);

  const handleChange = (e) => {
    setCredentials({
      ...credentials,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if ((!invite && !credentials.username.trim()) || !credentials.password) {
      setError(usesNetlifyBackend ? 'Enter your email and password.' : 'Enter your username and password.');
      return;
    }

    setBusy(true);
    try {
      if (usesNetlifyBackend) {
        if (invite) {
          const user = await acceptInvite(invite, credentials.password);
          await logout().catch(() => {});
          setCredentials({ username: user.email, password: '' });
          setInvite(null);
          setNotice('Invitation accepted. Sign in after the site owner assigns your account the admin role.');
          return;
        }
        const user = await login(credentials.username.trim(), credentials.password);
        if (!user.roles?.includes('admin')) {
          await logout();
          setError('This account does not have the admin role.');
          return;
        }
        await api.get('/admin-session');
        navigate('/admin/dashboard', { replace: true });
        return;
      }
      const response = await api.post('/auth/login', credentials);
      localStorage.setItem('token', response.data.token);
      localStorage.setItem('user', JSON.stringify(response.data.user));
      localStorage.removeItem('admin_password');
      navigate('/admin/dashboard');
    } catch (error) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      localStorage.removeItem('admin_password');
      const status = error.response?.status ?? error.status ?? error.cause?.status;
      const errorMessage = error.response?.data?.message || (usesNetlifyBackend
        ? (invite ? 'Could not accept the invitation. Check the password or use a fresh invite link.'
          : [400, 401, 422].includes(status) ? 'Could not sign in. Check your email and password.'
          : status === 429 ? 'Too many sign-in attempts. Try again later.'
          : 'Sign-in is temporarily unavailable. Try again shortly.')
        : 'Unable to reach the backend. Start it and try again.');
      setError(errorMessage);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-container">
        <h1>{invite ? 'Accept Admin Invitation' : 'Admin Login'}</h1>
        <p>{invite ? 'Set a password for your invited account.' : 'Welcome back! Please sign in to continue.'}</p>
        {notice && <p role="status">{notice}</p>}
        <form onSubmit={handleSubmit} className="login-form">
          {!invite && <div className="form-group">
            <input
              id="admin-username"
              type={usesNetlifyBackend ? 'email' : 'text'}
              name="username"
              autoComplete="username"
              placeholder=" "
              value={credentials.username}
              onChange={handleChange}
              required
            />
            <label htmlFor="admin-username">{usesNetlifyBackend ? 'Email' : 'Username'}</label>
          </div>}

          <div className="form-group">
            <input
              type="password"
              id="admin-password"
              name="password"
              autoComplete={invite ? 'new-password' : 'current-password'}
              minLength={invite ? 8 : undefined}
              placeholder=" "
              value={credentials.password}
              onChange={handleChange}
              required
            />
            <label htmlFor="admin-password">Password</label>
          </div>

          {error && <p className="error-message" role="alert">{error}</p>}

          <button type="submit" className="btn btn-primary" disabled={busy}>{invite ? 'Accept invitation' : 'Sign in'}</button>
        </form>
        
        <div className="back-to-home">
          <Link to="/">← Back to Portfolio</Link>
        </div>
      </div>
    </div>
  );
}

export default Login;
