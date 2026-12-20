import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../../config/api';
import './Login.css';

function Login() {
  const [credentials, setCredentials] = useState({ username: '', password: '' });
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberUsername, setRememberUsername] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const rememberedUsername = localStorage.getItem('remembered_admin_username');
    if (rememberedUsername) {
      setCredentials((current) => ({ ...current, username: rememberedUsername }));
      setRememberUsername(true);
    }
  }, []);

  const handleChange = (event) => {
    setCredentials((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    if (!credentials.username.trim() || !credentials.password) {
      setError('Please enter both username and password');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await api.post('/auth/login', {
        username: credentials.username.trim(),
        password: credentials.password,
      });
      localStorage.setItem('token', response.data.token);
      localStorage.setItem('user', JSON.stringify(response.data.user));
      localStorage.removeItem('admin_password');

      if (rememberUsername) {
        localStorage.setItem('remembered_admin_username', credentials.username.trim());
      } else {
        localStorage.removeItem('remembered_admin_username');
      }
      navigate('/admin/dashboard');
    } catch (requestError) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      localStorage.removeItem('admin_password');
      setError(requestError.response?.data?.message || 'Unable to reach the backend. Start it and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="login-page">
      <main className="login-container">
        <div className="login-brand" aria-hidden="true">DP</div>
        <h1>Welcome back</h1>
        <p>Sign in to manage your portfolio.</p>
        <form onSubmit={handleSubmit} className="login-form">
          <div className="form-group login-username">
            <input
              type="text"
              name="username"
              placeholder=" "
              value={credentials.username}
              onChange={handleChange}
              autoComplete="username"
              aria-label="Username"
              required
            />
            <label>Username</label>
          </div>

          <div className="form-group login-password">
            <div className="password-field">
              <input
                type={showPassword ? 'text' : 'password'}
                name="password"
                placeholder=" "
                value={credentials.password}
                onChange={handleChange}
                autoComplete="current-password"
                aria-label="Password"
                required
              />
              <label>Password</label>
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          <label className="remember-option">
            <input
              type="checkbox"
              checked={rememberUsername}
              onChange={(event) => setRememberUsername(event.target.checked)}
            />
            <span>Remember username</span>
          </label>

          {error && <p className="error-message" role="alert">{error}</p>}

          <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
            {isSubmitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <div className="back-to-home">
          <Link to="/">← Back to Portfolio</Link>
        </div>
      </main>
    </div>
  );
}

export default Login;
